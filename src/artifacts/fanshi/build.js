/**
 * 燔石（石灰窑）三维场景
 *
 * 坐标：X 自左向右为工序列（煤井 → 石料/煤饼 → 石灰窑 → 出灰口/石灰堆），
 * Y 向上，Z 为前后；窑在中间偏右（+X），正面火口与出灰口朝 +Z。
 * 剖切面沿 X 切：保留 x < 切面 的左半边，从 +X 看进去可见煤饼层与石层。
 *
 * 几何自洽：窑的半径、壁高、穹顶、层叠高度、火口与出灰口位置都从 CONST.layout 推出；
 * 石灰堆的颜色由 limeSwatch(反应完全度, 温度窗口, 煅烧温度) 动态给出；
 * 火焰、烟、CO₂ 点与蒸汽由 sim.time 驱动。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import { limeSwatch } from './sim.js';
import {
  woodTexture, stoneTexture, groundTexture,
  box, cyl, makeCanvas,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 窑壁：带烟熏的石块/砖纹。 */
function kilnTexture() {
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  g.fillStyle = '#8a7b64';
  g.fillRect(0, 0, 256, 256);
  const rowH = 32;
  const blockW = 58;
  for (let r = 0; r < 8; r++) {
    const y = r * rowH;
    const off = (r % 2) * (blockW / 2);
    for (let col = -1; col < 6; col++) {
      const x = col * blockW + off;
      const v = 0.82 + ((r * 11 + col * 17) % 13) / 60;
      g.fillStyle = `rgb(${Math.round(150 * v)},${Math.round(114 * v)},${Math.round(88 * v)})`;
      g.fillRect(x + 2, y + 2, blockW - 4, rowH - 4);
    }
  }
  g.strokeStyle = '#b39e86';
  g.lineWidth = 2;
  for (let r = 0; r <= 8; r++) {
    g.beginPath();
    g.moveTo(0, r * rowH);
    g.lineTo(256, r * rowH);
    g.stroke();
  }
  const grad = g.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0, 'rgba(30,24,20,0.42)');
  grad.addColorStop(0.55, 'rgba(30,24,20,0.08)');
  grad.addColorStop(1, 'rgba(30,24,20,0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 煤：黑灰颗粒。 */
function coalTexture() {
  const c = makeCanvas(128);
  const g = c.getContext('2d');
  g.fillStyle = '#211f1d';
  g.fillRect(0, 0, 128, 128);
  const rnd = seeded(404);
  for (let i = 0; i < 700; i++) {
    const v = 28 + rnd() * 44;
    g.fillStyle = `rgb(${Math.round(v)},${Math.round(v - 2)},${Math.max(0, Math.round(v - 6))})`;
    g.globalAlpha = 0.12 + rnd() * 0.24;
    g.beginPath();
    g.arc(rnd() * 128, rnd() * 128, 0.5 + rnd() * 2.2, 0, TAU);
    g.fill();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 石灰：浅底细粒，供 material.color 相乘着色。 */
function limeTexture() {
  const c = makeCanvas(128);
  const g = c.getContext('2d');
  g.fillStyle = '#f3f0e7';
  g.fillRect(0, 0, 128, 128);
  const rnd = seeded(1638);
  for (let i = 0; i < 900; i++) {
    const v = 208 + rnd() * 44;
    g.fillStyle = `rgb(${Math.round(v)},${Math.round(v - 2)},${Math.max(0, Math.round(v - 9))})`;
    g.globalAlpha = 0.07 + rnd() * 0.12;
    g.beginPath();
    g.arc(rnd() * 128, rnd() * 128, 0.4 + rnd() * 2.0, 0, TAU);
    g.fill();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const L = CONST.layout;
  const K = L.kiln;
  const CH = L.charge;

  /* ================= 材质 ================= */

  const texKiln = kilnTexture();
  const texStone = stoneTexture();
  const texGround = groundTexture();
  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texCoal = coalTexture();
  const texLime = limeTexture();

  const MAT = {
    kiln: new THREE.MeshStandardMaterial({
      map: texKiln, color: 0x9a8169, roughness: 0.96, side: THREE.DoubleSide,
    }),
    kilnDome: new THREE.MeshStandardMaterial({
      map: texKiln, color: 0x826b55, roughness: 0.98, side: THREE.DoubleSide,
    }),
    kilnInner: new THREE.MeshStandardMaterial({
      color: 0x241b14, roughness: 1, side: THREE.DoubleSide,
    }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStone, color: 0x8b8376, roughness: 0.98 }),
    stoneRaw: new THREE.MeshStandardMaterial({ map: texStone, color: 0x8f9aa3, roughness: 0.95 }),
    chargeStone: new THREE.MeshStandardMaterial({
      map: texStone, color: 0x9aa3a5, roughness: 0.95,
      emissive: 0xff5a1a, emissiveIntensity: 0,
    }),
    coalPile: new THREE.MeshStandardMaterial({ map: texCoal, color: 0x2a2724, roughness: 0.95 }),
    chargeCoal: new THREE.MeshStandardMaterial({
      map: texCoal, color: 0x1f1d1b, roughness: 0.95,
      emissive: 0x6a2408, emissiveIntensity: 0,
    }),
    lime: new THREE.MeshStandardMaterial({ map: texLime, color: 0xffffff, roughness: 1 }),
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.88, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.55, metalness: 0.75 }),
    water: new THREE.MeshStandardMaterial({ color: 0x4d7f8c, roughness: 0.2, metalness: 0.1 }),
    bamboo: new THREE.MeshStandardMaterial({ color: 0x6f6a3a, roughness: 0.85 }),
    rock: new THREE.MeshStandardMaterial({ map: texStone, color: 0x9b9488, roughness: 0.98 }),
    grass: new THREE.MeshStandardMaterial({ color: 0x6e7a4a, roughness: 1, side: THREE.DoubleSide }),
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1.0 }),
    fire: new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.93 }),
    smoke: new THREE.MeshBasicMaterial({
      color: 0x74706a, transparent: true, opacity: 0.16, depthWrite: false,
    }),
    steam: new THREE.MeshBasicMaterial({
      color: 0xf0f0f0, transparent: true, opacity: 0, depthWrite: false,
    }),
    hotspot: new THREE.MeshBasicMaterial({
      color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false,
    }),
  };
  MAT.spark = new THREE.PointsMaterial({
    color: 0xffb04a, size: 0.075, sizeAttenuation: true, transparent: true,
    opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  MAT.co2 = new THREE.PointsMaterial({
    color: 0xb8c8d0, size: 0.06, sizeAttenuation: true, transparent: true,
    opacity: 0, depthWrite: false,
  });

  const clipMats = [];
  const reg = (m) => { if (m && !clipMats.includes(m)) clipMats.push(m); return m; };
  for (const k of [
    'kiln', 'kilnDome', 'kilnInner', 'stoneDark', 'stoneRaw', 'chargeStone',
    'chargeCoal', 'coalPile', 'lime', 'wood', 'woodDark', 'iron', 'water', 'bamboo',
  ]) reg(MAT[k]);

  /* ================= 地面与环境 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(42, 28), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  root.add(ground);

  {
    const rnd = seeded(715);
    const rockGeo = new THREE.IcosahedronGeometry(0.22, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, MAT.rock, 46);
    const grassGeo = new THREE.ConeGeometry(0.045, 0.28, 4);
    const grass = new THREE.InstancedMesh(grassGeo, MAT.grass, 90);
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const outside = (x, z) => x < -7.8 || x > 5.6 || z < -3.4 || z > 3.2;
    for (let i = 0; i < 46; i++) {
      let x, z;
      do {
        x = -16 + rnd() * 32;
        z = -9 + rnd() * 18;
      } while (!outside(x, z));
      const s = 0.35 + rnd() * 0.85;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3);
      q.setFromEuler(e);
      v.set(x, s * 0.08, z);
      sc.set(s, s * (0.5 + rnd() * 0.5), s);
      m4.compose(v, q, sc);
      rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    root.add(rocks);
    for (let i = 0; i < 90; i++) {
      let x, z;
      do {
        x = -16 + rnd() * 32;
        z = -9 + rnd() * 18;
      } while (!outside(x, z));
      m4.makeTranslation(x, 0.14, z);
      grass.setMatrixAt(i, m4);
    }
    grass.instanceMatrix.needsUpdate = true;
    root.add(grass);
  }

  /* ================= 石灰窑 ================= */

  const baseRing = new THREE.Mesh(cyl(K.r * 1.06, K.r * 1.08, K.baseH, 40), MAT.stoneDark);
  baseRing.position.set(K.x, K.baseH / 2, K.z);
  baseRing.castShadow = true;
  baseRing.receiveShadow = true;
  root.add(baseRing);

  const kilnFloor = new THREE.Mesh(cyl(K.r * 0.94, K.r * 0.94, 0.08, 36), MAT.kilnInner);
  kilnFloor.position.set(K.x, K.baseH * 0.78, K.z);
  kilnFloor.receiveShadow = true;
  root.add(kilnFloor);

  const kilnWall = new THREE.Mesh(
    new THREE.CylinderGeometry(K.r, K.r * 1.02, K.wallH, 40, 1, true),
    MAT.kiln,
  );
  kilnWall.position.set(K.x, K.baseH + K.wallH / 2, K.z);
  kilnWall.castShadow = true;
  kilnWall.receiveShadow = true;
  root.add(kilnWall);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(K.r * 0.99, 40, 20, 0, TAU, 0, Math.PI / 2),
    MAT.kilnDome,
  );
  dome.position.set(K.x, K.baseH + K.wallH, K.z);
  dome.scale.y = K.domeH / K.r;
  dome.castShadow = true;
  dome.receiveShadow = true;
  root.add(dome);

  const wallBand = new THREE.Mesh(
    new THREE.TorusGeometry(K.r * 0.995, 0.055, 8, 44),
    MAT.stoneDark,
  );
  wallBand.rotation.x = Math.PI / 2;
  wallBand.position.set(K.x, K.baseH + K.wallH, K.z);
  root.add(wallBand);

  // 窑顶烟囱
  const topY = K.baseH + K.wallH + K.domeH;
  const chimney = new THREE.Mesh(cyl(0.20, 0.27, L.chimney.h, 20), MAT.kilnDome);
  chimney.position.set(K.x, topY + L.chimney.h / 2 - 0.12, K.z);
  chimney.castShadow = true;
  chimney.receiveShadow = true;
  root.add(chimney);
  const chimneyMouth = new THREE.Mesh(cyl(0.15, 0.15, 0.024, 20), MAT.kilnInner);
  chimneyMouth.position.set(K.x, topY + L.chimney.h - 0.10, K.z);
  root.add(chimneyMouth);

  // 火口与出灰口
  function opening(o, withArch) {
    const hole = new THREE.Mesh(box(o.w, o.h, 0.10), MAT.kilnInner);
    hole.position.set(o.x, o.y, o.z);
    root.add(hole);
    if (withArch) {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(o.w / 2 + 0.03, 0.07, 8, 20, Math.PI),
        MAT.stoneDark,
      );
      arch.position.set(o.x, o.y, o.z + 0.04);
      root.add(arch);
    }
    const jambGeo = box(0.10, o.h * 0.8, 0.16);
    for (const sx of [-1, 1]) {
      const jamb = new THREE.Mesh(jambGeo, MAT.stoneDark);
      jamb.position.set(o.x + sx * (o.w / 2 + 0.05), o.y - o.h * 0.1, o.z + 0.04);
      jamb.castShadow = true;
      jamb.receiveShadow = true;
      root.add(jamb);
    }
    const lintel = new THREE.Mesh(box(o.w + 0.18, 0.09, 0.22), MAT.stoneDark);
    lintel.position.set(o.x, o.y + o.h / 2 + 0.06, o.z + 0.06);
    lintel.castShadow = true;
    lintel.receiveShadow = true;
    root.add(lintel);
    const sill = new THREE.Mesh(box(o.w + 0.18, 0.09, 0.24), MAT.stoneDark);
    sill.position.set(o.x, o.y - o.h / 2 - 0.04, o.z + 0.07);
    sill.castShadow = true;
    sill.receiveShadow = true;
    root.add(sill);
  }
  opening(K.door, true);
  opening(K.draw, false);

  // 出灰斜槽
  const ramp = new THREE.Mesh(box(1.25, 0.08, 0.42), MAT.wood);
  ramp.position.set(L.ramp.x, L.ramp.y, L.ramp.z);
  ramp.rotation.z = -0.10;
  ramp.castShadow = true;
  ramp.receiveShadow = true;
  root.add(ramp);
  for (const sz of [-1, 1]) {
    const rail = new THREE.Mesh(box(1.25, 0.10, 0.05), MAT.woodDark);
    rail.position.set(L.ramp.x, L.ramp.y + 0.06, L.ramp.z + sz * 0.21);
    rail.rotation.z = -0.10;
    rail.castShadow = true;
    root.add(rail);
  }

  /* ================= 窑内煤层与石层（剖视可见） ================= */

  const lumpGeo = new THREE.IcosahedronGeometry(0.16, 0);
  const cakeGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.07, 10);

  function addChargeLayer(y, isCoal, idx) {
    const count = isCoal ? 12 : 16;
    const half = count / 2;
    const mesh = new THREE.InstancedMesh(
      isCoal ? cakeGeo : lumpGeo,
      isCoal ? MAT.chargeCoal : MAT.chargeStone,
      count,
    );
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const rnd = seeded(1000 + idx * 17 + (isCoal ? 7 : 3));
    for (let j = 0; j < count; j++) {
      const ring = j < half ? 0.38 : CH.radius;
      const ang = ((j % half) / half) * TAU + (isCoal ? 0.2 : 0.0) + (rnd() - 0.5) * 0.3;
      const r = ring + (rnd() - 0.5) * 0.16;
      const x = K.x + Math.cos(ang) * r;
      const z = K.z + Math.sin(ang) * r;
      e.set(isCoal ? 0 : rnd() * 0.8, rnd() * TAU, isCoal ? 0 : rnd() * 0.8);
      q.setFromEuler(e);
      const s = isCoal ? 0.70 + rnd() * 0.35 : 0.65 + rnd() * 0.45;
      v.set(x, y, z);
      sc.set(s, isCoal ? s : s * 0.75, s);
      m4.compose(v, q, sc);
      mesh.setMatrixAt(j, m4);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    root.add(mesh);
    return mesh;
  }
  for (let i = 0; i < CH.pairs; i++) {
    addChargeLayer(CH.bottom + i * CH.pairGap, false, i);
    addChargeLayer(CH.bottom + i * CH.pairGap + CH.coalOffset, true, i + 100);
  }

  /* ================= 石料堆 ================= */

  {
    const rnd = seeded(1037);
    const geo = new THREE.IcosahedronGeometry(0.18, 1);
    const count = 18;
    const lumps = new THREE.InstancedMesh(geo, MAT.stoneRaw, count);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const x = L.stone.x + (rnd() - 0.5) * L.stone.spreadX;
      const z = L.stone.z + (rnd() - 0.5) * L.stone.spreadZ;
      const s = 0.55 + rnd() * 0.75;
      e.set(rnd() * 0.7, rnd() * TAU, rnd() * 0.7);
      q.setFromEuler(e);
      v.set(x, 0.11 + rnd() * 0.06, z);
      sc.set(s, s * 0.72, s);
      m4.compose(v, q, sc);
      lumps.setMatrixAt(i, m4);
    }
    lumps.instanceMatrix.needsUpdate = true;
    lumps.castShadow = true;
    lumps.receiveShadow = true;
    root.add(lumps);
    for (let i = 0; i < 3; i++) {
      const block = new THREE.Mesh(box(0.34, 0.22, 0.24), MAT.stoneRaw);
      block.position.set(L.stone.x + 0.65 + i * 0.16, 0.13 + i * 0.20, L.stone.z - 0.45 + i * 0.08);
      block.rotation.y = i * 0.2;
      block.castShadow = true;
      block.receiveShadow = true;
      root.add(block);
    }
  }

  /* ================= 煤堆与煤饼 ================= */

  {
    const rnd = seeded(1274);
    const geo = new THREE.IcosahedronGeometry(0.16, 0);
    const count = 18;
    const lumps = new THREE.InstancedMesh(geo, MAT.coalPile, count);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const x = L.coal.x + (rnd() - 0.5) * L.coal.spreadX;
      const z = L.coal.z + (rnd() - 0.5) * L.coal.spreadZ;
      const s = 0.55 + rnd() * 0.75;
      e.set(rnd() * 0.9, rnd() * TAU, rnd() * 0.9);
      q.setFromEuler(e);
      v.set(x, 0.10 + rnd() * 0.06, z);
      sc.set(s, s * 0.78, s);
      m4.compose(v, q, sc);
      lumps.setMatrixAt(i, m4);
    }
    lumps.instanceMatrix.needsUpdate = true;
    lumps.castShadow = true;
    lumps.receiveShadow = true;
    root.add(lumps);
    // 已经和泥做好的煤饼，摞在煤堆旁边
    for (let i = 0; i < 5; i++) {
      const cake = new THREE.Mesh(cakeGeo, MAT.coalPile);
      cake.position.set(L.coal.x + 0.95, 0.16 + i * 0.075, L.coal.z + 0.55);
      cake.rotation.y = i * 0.35;
      cake.castShadow = true;
      cake.receiveShadow = true;
      root.add(cake);
    }
  }

  /* ================= 石灰堆（颜色随分解率/过火变化） ================= */

  const limeGroup = new THREE.Group();
  limeGroup.position.set(L.lime.x, 0, L.lime.z);
  root.add(limeGroup);
  {
    const rnd = seeded(1663);
    const geo = new THREE.IcosahedronGeometry(0.14, 1);
    const count = 22;
    const lumps = new THREE.InstancedMesh(geo, MAT.lime, count);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const x = (rnd() - 0.5) * L.lime.spreadX;
      const z = (rnd() - 0.5) * L.lime.spreadZ;
      const s = 0.55 + rnd() * 0.8;
      e.set(rnd() * 0.8, rnd() * TAU, rnd() * 0.8);
      q.setFromEuler(e);
      v.set(x, 0.10 + rnd() * 0.07, z);
      sc.set(s, s * 0.72, s);
      m4.compose(v, q, sc);
      lumps.setMatrixAt(i, m4);
    }
    lumps.instanceMatrix.needsUpdate = true;
    lumps.castShadow = true;
    lumps.receiveShadow = true;
    limeGroup.add(lumps);
  }

  /* ================= 淋水缸、工具 ================= */

  {
    const V = L.vat;
    const vat = new THREE.Mesh(
      new THREE.CylinderGeometry(V.r, V.r * 0.86, V.h, 24, 1, true),
      MAT.wood,
    );
    vat.position.set(V.x, V.h / 2 + 0.04, V.z);
    vat.castShadow = true;
    vat.receiveShadow = true;
    root.add(vat);
    const water = new THREE.Mesh(cyl(V.r * 0.86, V.r * 0.86, 0.035, 24), MAT.water);
    water.position.set(V.x, V.h - 0.06, V.z);
    water.receiveShadow = true;
    root.add(water);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(V.r, 0.045, 8, 24), MAT.stoneDark);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(V.x, V.h + 0.04, V.z);
    root.add(rim);
  }
  // 提水的木桶
  {
    const bucket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.17, 0.24, 12, 1, true),
      MAT.wood,
    );
    bucket.position.set(L.vat.x + 0.62, 0.14, L.vat.z + 0.22);
    bucket.castShadow = true;
    bucket.receiveShadow = true;
    root.add(bucket);
    const handle = new THREE.Mesh(
      new THREE.TorusGeometry(0.15, 0.018, 6, 14, Math.PI),
      MAT.woodDark,
    );
    handle.position.set(L.vat.x + 0.62, 0.26, L.vat.z + 0.22);
    root.add(handle);
  }
  // 煤堆旁的一把铁锹
  {
    const handle = new THREE.Mesh(cyl(0.018, 0.022, 0.95, 8), MAT.woodDark);
    handle.position.set(L.coal.x + 0.35, 0.55, L.coal.z + 1.05);
    handle.rotation.z = 0.5;
    root.add(handle);
    const blade = new THREE.Mesh(box(0.18, 0.26, 0.04), MAT.iron);
    blade.position.set(L.coal.x + 0.05, 0.20, L.coal.z + 1.05);
    blade.rotation.z = 0.5;
    blade.castShadow = true;
    root.add(blade);
  }
  // 石灰堆旁的一只竹筐
  {
    const basket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.20, 0.16, 0.30, 14, 1, true),
      MAT.bamboo,
    );
    basket.position.set(L.lime.x + 0.85, 0.17, L.lime.z - 0.55);
    basket.castShadow = true;
    basket.receiveShadow = true;
    root.add(basket);
  }

  /* ================= 煤井（对照「煤」图） ================= */

  {
    const M = L.mine;
    // 井口后的岩堆
    const mound = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 1), MAT.rock);
    mound.position.set(M.x - 0.20, 0.35, M.z - 0.65);
    mound.scale.set(1.9, 1.1, 1.2);
    mound.castShadow = true;
    mound.receiveShadow = true;
    root.add(mound);
    // 井口
    const hole = new THREE.Mesh(box(1.25, 0.95, 0.22), MAT.kilnInner);
    hole.position.set(M.x, 0.55, M.z + 0.95);
    root.add(hole);
    // 木架
    for (const sx of [-0.74, 0.74]) {
      const post = new THREE.Mesh(box(0.10, 1.15, 0.14), MAT.woodDark);
      post.position.set(M.x + sx, 0.58, M.z + 0.95);
      post.castShadow = true;
      root.add(post);
    }
    const lintel = new THREE.Mesh(box(1.72, 0.12, 0.18), MAT.woodDark);
    lintel.position.set(M.x, 1.16, M.z + 0.95);
    lintel.castShadow = true;
    root.add(lintel);
    // 竹筒排毒：一根长竹管从井口斜出
    const pipe = new THREE.Mesh(cyl(0.04, 0.05, 1.8, 8), MAT.bamboo);
    pipe.position.set(M.x + 0.25, 1.40, M.z + 1.20);
    pipe.rotation.z = 0.25;
    pipe.rotation.x = 0.25;
    pipe.castShadow = true;
    root.add(pipe);
    // 井口煤堆
    const rnd = seeded(991);
    const geo = new THREE.IcosahedronGeometry(0.13, 0);
    const coal = new THREE.InstancedMesh(geo, MAT.coalPile, 10);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < 10; i++) {
      const s = 0.55 + rnd() * 0.65;
      e.set(rnd() * 0.9, rnd() * TAU, rnd() * 0.9);
      q.setFromEuler(e);
      v.set(M.x + 1.05 + (rnd() - 0.5) * 0.8, 0.10 + rnd() * 0.05, M.z + 1.35 + (rnd() - 0.5) * 0.55);
      sc.set(s, s * 0.75, s);
      m4.compose(v, q, sc);
      coal.setMatrixAt(i, m4);
    }
    coal.instanceMatrix.needsUpdate = true;
    coal.castShadow = true;
    coal.receiveShadow = true;
    root.add(coal);
  }

  /* ================= 火、烟、火星、CO₂ ================= */

  const fireGroup = new THREE.Group();
  root.add(fireGroup);
  const fireFlames = [];
  {
    const flameGeo = new THREE.ConeGeometry(0.075, 0.30, 6);
    const rnd = seeded(831);
    for (let i = 0; i < 14; i++) {
      const f = new THREE.Mesh(flameGeo, MAT.fire);
      const gx = (i % 5) - 2;
      const gz = Math.floor(i / 5);
      const baseY = 0.24 + rnd() * 0.18;
      f.position.set(
        L.fire.x + gx * 0.13 + (rnd() - 0.5) * 0.05,
        baseY,
        L.fire.z + gz * 0.06 + (rnd() - 0.5) * 0.04,
      );
      f.userData.baseY = baseY;
      f.userData.phase = rnd() * TAU;
      fireGroup.add(f);
      fireFlames.push(f);
    }
  }

  const fireLight = new THREE.PointLight(0xff7c32, 1.2, 8, 2);
  fireLight.position.set(L.fire.x, 0.85, L.fire.z + 0.55);
  root.add(fireLight);
  const kilnLight = new THREE.PointLight(0xff6a2a, 0, 7, 2);
  kilnLight.position.set(K.x, 1.0, K.z);
  root.add(kilnLight);

  const smokeBase = topY + L.chimney.h - 0.02;
  const smoke = [];
  {
    const sGeo = new THREE.SphereGeometry(0.18, 10, 8);
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(sGeo, MAT.smoke);
      m.position.set(K.x, smokeBase + i * 0.16, K.z);
      m.userData.phase = i / 9;
      root.add(m);
      smoke.push(m);
    }
  }

  // 火星
  const SPARK_N = 36;
  const sparkGeo = new THREE.BufferGeometry();
  const sparkPos = new Float32Array(SPARK_N * 3);
  const sparkSeed = [];
  {
    const rnd = seeded(77);
    for (let i = 0; i < SPARK_N; i++) {
      sparkSeed.push({
        phase: rnd(),
        x: (rnd() - 0.5) * 0.72,
        z: (rnd() - 0.5) * 0.24,
        speed: 0.5 + rnd() * 0.6,
      });
    }
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    const sparks = new THREE.Points(sparkGeo, MAT.spark);
    sparks.frustumCulled = false;
    root.add(sparks);
  }

  // CO₂ 点（真实气体无色；此处为教学示意）
  const CO2_N = 18;
  const co2Geo = new THREE.BufferGeometry();
  const co2Pos = new Float32Array(CO2_N * 3);
  const co2Seed = [];
  {
    const rnd = seeded(1637);
    for (let i = 0; i < CO2_N; i++) {
      co2Seed.push({
        phase: rnd(),
        x: (rnd() - 0.5) * 0.50,
        z: (rnd() - 0.5) * 0.36,
        speed: 0.35 + rnd() * 0.4,
      });
    }
    co2Geo.setAttribute('position', new THREE.BufferAttribute(co2Pos, 3));
  }
  const co2Points = new THREE.Points(co2Geo, MAT.co2);
  co2Points.frustumCulled = false;
  co2Points.visible = false;
  root.add(co2Points);

  // 淋水消化的蒸汽
  const steamGroup = new THREE.Group();
  steamGroup.visible = false;
  root.add(steamGroup);
  const steam = [];
  {
    const sGeo = new THREE.SphereGeometry(0.10, 8, 6);
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(sGeo, MAT.steam);
      m.position.set(L.lime.x, 0.4, L.lime.z);
      m.userData.phase = i / 9;
      steamGroup.add(m);
      steam.push(m);
    }
  }

  /* ================= 热点 ================= */

  const hotspotGeo = new THREE.SphereGeometry(0.07, 16, 12);
  const hotspots = [];
  function addHotspot(id, x, y, z) {
    const m = new THREE.Mesh(hotspotGeo, MAT.hotspot);
    m.position.set(x, y, z);
    m.renderOrder = 999;
    m.userData.hotspot = id;
    root.add(m);
    hotspots.push(m);
    return m;
  }
  addHotspot('stone', L.stone.x, 0.85, L.stone.z);
  addHotspot('coal', L.coal.x, 0.75, L.coal.z);
  addHotspot('mine', L.mine.x + 0.2, 1.30, L.mine.z + 1.05);
  addHotspot('kiln', K.x, K.baseH + K.wallH + K.domeH * 0.55, K.z + K.r * 0.55);
  addHotspot('fire', L.fire.x, 0.85, L.fire.z + 0.12);
  addHotspot('ash', K.draw.x, 0.62, K.draw.z + 0.18);
  addHotspot('lime', L.lime.x, 0.95, L.lime.z);
  addHotspot('flue', K.x, topY + L.chimney.h + 0.02, K.z);
  addHotspot('slake', L.vat.x, L.vat.h + 0.30, L.vat.z);

  /* ================= 剖切 ================= */

  // 沿 X 切：法向 (−1, 0, 0)，常数 = 切面 x；保留 x < 切面 的一侧。
  const clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), K.x);
  function setClipping(on, xPos) {
    clipPlane.constant = xPos;
    for (const m of clipMats) {
      m.clippingPlanes = on ? [clipPlane] : null;
      m.clipShadows = on;
      m.needsUpdate = true;
    }
  }

  /* ================= 阴影 ================= */

  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o === ground) { o.castShadow = false; return; }
    if (!o.material || o.material.transparent) return;
    o.receiveShadow = true;
    if (o.material !== MAT.water) o.castShadow = true;
  });
  ground.castShadow = false;

  /* ================= 每帧更新 ================= */

  const tmpColor = new THREE.Color();
  function update(dt, d) {
    if (!d) d = sim.derive();
    const time = sim.time;
    const T = d.kilnTemp;
    const peak = d.peakT;

    // 石灰与窑内石层的颜色：未烧→灰白，过火→褐
    const sw = limeSwatch(d.kinetic, d.tempWindow, peak);
    tmpColor.setRGB(sw.r, sw.g, sw.b, THREE.SRGBColorSpace);
    MAT.lime.color.copy(tmpColor);
    MAT.chargeStone.color.copy(tmpColor);
    MAT.chargeStone.emissiveIntensity = 0.04 * clamp((T - 300) / 900, 0, 1);
    MAT.chargeCoal.emissiveIntensity = 0.25 * clamp((T - 300) / 900, 0, 1);

    // 石灰堆大小随出灰量变化
    const pileScale = clamp(0.50 + 0.50 * (d.limeOut / L.lime.refKg), 0.50, 1.3);
    limeGroup.scale.set(pileScale, pileScale * 0.9, pileScale);

    // 火：升温/煅烧段可见，冷却段熄火；停火开关直接控制
    const fireOn = !!sim.p.fire && !!d.combustionOn && d.phaseName !== 'cooling';
    fireGroup.visible = fireOn;
    if (fireOn) {
      for (let i = 0; i < fireFlames.length; i++) {
        const f = fireFlames[i];
        const k = 0.72 + 0.34 * Math.abs(Math.sin(time * 5.8 + f.userData.phase));
        f.scale.y = k;
        f.position.y = f.userData.baseY + 0.03 * Math.sin(time * 7.2 + f.userData.phase);
        f.material.opacity = 0.82 + 0.14 * Math.abs(Math.sin(time * 6.1 + f.userData.phase));
      }
    }
    fireLight.intensity = fireOn ? 1.0 + 0.30 * Math.sin(time * 8.0) : 0;
    kilnLight.intensity = 0.9 * clamp((T - 200) / 1200, 0, 1);

    // 烟：随窑温升高
    const smokeOn = !!sim.p.fire && !!d.combustionOn && T > 120;
    for (const m of smoke) {
      m.visible = smokeOn;
      if (!smokeOn) continue;
      const t = (time * 0.13 + m.userData.phase) % 1;
      m.position.set(
        K.x + Math.sin(t * 6 + m.userData.phase * 20) * 0.20,
        smokeBase + 0.46 + t * 1.65,
        K.z + Math.cos(t * 5 + m.userData.phase * 14) * 0.16,
      );
      const s = 0.55 + t * 1.15;
      m.scale.set(s, s, s);
    }
    MAT.smoke.opacity = 0.055 + 0.16 * clamp((T - 100) / 1300, 0, 1);

    // 火星
    const sparksAttr = sparkGeo.getAttribute('position');
    if (fireOn) {
      for (let i = 0; i < SPARK_N; i++) {
        const s = sparkSeed[i];
        const t = (time * s.speed + s.phase) % 1;
        sparkPos[i * 3] = L.fire.x + s.x + Math.sin(t * 9 + s.phase * 30) * 0.05;
        sparkPos[i * 3 + 1] = 0.28 + t * 1.05;
        sparkPos[i * 3 + 2] = L.fire.z + s.z + 0.06;
      }
      sparksAttr.needsUpdate = true;
    }
    MAT.spark.opacity = fireOn ? 0.9 : 0;

    // CO₂ 点：燃烧/煅烧时上升，冷却段不显示
    const co2On = !!d.combustionOn && d.kinetic > 0.01 && d.phaseName !== 'cooling';
    co2Points.visible = co2On;
    if (co2On) {
      const co2Attr = co2Geo.getAttribute('position');
      for (let i = 0; i < CO2_N; i++) {
        const s = co2Seed[i];
        const t = (time * 0.09 * s.speed + s.phase) % 1;
        co2Pos[i * 3] = K.x + s.x + Math.sin(t * 5 + s.phase * 20) * 0.08;
        co2Pos[i * 3 + 1] = smokeBase + 0.70 + t * 1.65;
        co2Pos[i * 3 + 2] = K.z + s.z + Math.cos(t * 4 + s.phase * 14) * 0.07;
      }
      co2Attr.needsUpdate = true;
    }
    MAT.co2.opacity = co2On ? 0.45 : 0;

    // 淋水消化：蒸汽从石灰堆上升
    const slakeOn = !!sim.p.slake && d.limeOut > 1;
    steamGroup.visible = slakeOn;
    if (slakeOn) {
      for (const m of steam) {
        const t = (time * 0.22 + m.userData.phase) % 1;
        m.position.set(
          L.lime.x + Math.sin(t * 5 + m.userData.phase * 17) * 0.38,
          0.40 + t * 1.25,
          L.lime.z + Math.cos(t * 4 + m.userData.phase * 13) * 0.30,
        );
        const s = 0.40 + t * 0.70;
        m.scale.set(s, s, s);
      }
    }
    MAT.steam.opacity = slakeOn ? 0.14 : 0;
  }

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam(id) {
      if (id === 'fire') {
        fireGroup.visible = !!sim.p.fire;
        if (!sim.p.fire) fireLight.intensity = 0;
      }
      if (id === 'slake') steamGroup.visible = !!sim.p.slake;
    },
  };
}
