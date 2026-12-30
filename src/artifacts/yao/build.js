/**
 * 窑（陶埏）三维场景
 *
 * 坐标：X 自左向右为工序列（瓷土 → 拉坯/画坯 → 施釉 → 窑 → 烟），
 * Y 向上，Z 为前后；窑在右侧（+X），正面窑门朝 +Z，烟囱在窑顶。
 * 剖切面沿 X 切：保留 x < 切面 的左半边，从 +X 看进去可见窑内多层坯件。
 *
 * 几何自洽：窑的半径、窑壁高、穹顶高、架层与坯件位置都从 CONST.layout 推出；
 * 坯件颜色由 glazeSwatch(当前窑温, 气氛) 动态给出；火焰/烟/火星由 sim.time 驱动。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import { glazeSwatch } from './sim.js';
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

/** 窑壁上带烟熏的砖纹。 */
function kilnTexture() {
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  g.fillStyle = '#8a725c';
  g.fillRect(0, 0, 256, 256);
  const rowH = 32;
  const brickW = 58;
  for (let r = 0; r < 8; r++) {
    const y = r * rowH;
    const off = (r % 2) * (brickW / 2);
    for (let col = -1; col < 6; col++) {
      const x = col * brickW + off;
      const v = 0.82 + ((r * 11 + col * 17) % 13) / 60;
      g.fillStyle = `rgb(${Math.round(150 * v)},${Math.round(114 * v)},${Math.round(88 * v)})`;
      g.fillRect(x + 2, y + 2, brickW - 4, rowH - 4);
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
  // 烟熏
  const grad = g.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0, 'rgba(30,24,20,0.36)');
  grad.addColorStop(0.55, 'rgba(30,24,20,0.06)');
  grad.addColorStop(1, 'rgba(30,24,20,0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 釉面细斑（白底，供 material.color 相乘着色）。 */
function glazeTexture() {
  const c = makeCanvas(128);
  const g = c.getContext('2d');
  g.fillStyle = '#f7f3e8';
  g.fillRect(0, 0, 128, 128);
  const rnd = seeded(1637);
  for (let i = 0; i < 420; i++) {
    const v = rnd() > 0.5 ? 255 : 190;
    g.globalAlpha = 0.05 + rnd() * 0.10;
    g.fillStyle = `rgb(${v},${v},${Math.max(100, v - 24)})`;
    g.beginPath();
    g.arc(rnd() * 128, rnd() * 128, 0.4 + rnd() * 2.2, 0, TAU);
    g.fill();
  }
  for (let i = 0; i < 22; i++) {
    g.globalAlpha = 0.05 + rnd() * 0.08;
    g.strokeStyle = '#6f6655';
    g.lineWidth = 0.8 + rnd() * 2;
    g.beginPath();
    g.moveTo(rnd() * 128, 0);
    g.bezierCurveTo(rnd() * 128, 42, rnd() * 128, 86, rnd() * 128, 128);
    g.stroke();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function latheGeometry(points) {
  return new THREE.LatheGeometry(
    points.map(([x, y]) => new THREE.Vector2(x, y)),
    20,
  );
}

function makeWareGeometries() {
  return {
    bowl: latheGeometry([
      [0, 0], [0.16, 0], [0.25, 0.09], [0.30, 0.17],
      [0.27, 0.20], [0.22, 0.13], [0, 0.10],
    ]),
    jar: latheGeometry([
      [0, 0], [0.14, 0], [0.19, 0.05], [0.22, 0.20],
      [0.21, 0.30], [0.15, 0.38], [0.11, 0.43], [0.09, 0.45],
    ]),
    vase: latheGeometry([
      [0, 0], [0.10, 0], [0.13, 0.05], [0.17, 0.22],
      [0.19, 0.30], [0.14, 0.38], [0.09, 0.44],
      [0.11, 0.48], [0.09, 0.51],
    ]),
  };
}

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const L = CONST.layout;
  const K = L.kiln;

  /* ================= 材质 ================= */

  const texKiln = kilnTexture();
  const texGlaze = glazeTexture();
  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texStone = stoneTexture();
  const texGround = groundTexture();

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
    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.95 }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStone, color: 0x8b8376, roughness: 0.98 }),
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.88, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.55, metalness: 0.75 }),
    clay: new THREE.MeshStandardMaterial({ color: 0xd8d0bd, roughness: 1 }),
    shelf: new THREE.MeshStandardMaterial({ color: 0x6f5d49, roughness: 1, side: THREE.DoubleSide }),
    sagger: new THREE.MeshStandardMaterial({ color: 0xa9977f, roughness: 1, side: THREE.DoubleSide }),
    blank: new THREE.MeshStandardMaterial({
      map: texGlaze, color: 0xd6ccb8, roughness: 0.95, side: THREE.DoubleSide,
    }),
    ware: new THREE.MeshStandardMaterial({
      map: texGlaze, color: 0xffffff, roughness: 0.34, metalness: 0.02,
      emissive: 0xff7a2a, emissiveIntensity: 0, side: THREE.DoubleSide,
    }),
    fire: new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.93 }),
    ember: new THREE.MeshBasicMaterial({ color: 0xffb04a }),
    smoke: new THREE.MeshBasicMaterial({
      color: 0x74706a, transparent: true, opacity: 0.16, depthWrite: false,
    }),
    glazeLiquid: new THREE.MeshStandardMaterial({
      color: 0x6d6f4f, roughness: 0.25, metalness: 0.02,
    }),
    grass: new THREE.MeshStandardMaterial({ color: 0x6e7a4a, roughness: 1, side: THREE.DoubleSide }),
    rock: new THREE.MeshStandardMaterial({ map: texStone, color: 0x9b9488, roughness: 0.98 }),
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1.0 }),
    hotspot: new THREE.MeshBasicMaterial({
      color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false,
    }),
  };
  MAT.spark = new THREE.PointsMaterial({
    color: 0xffb04a, size: 0.075, sizeAttenuation: true, transparent: true,
    opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending,
  });

  const clipMats = [];
  const reg = (m) => { if (m && !clipMats.includes(m)) clipMats.push(m); return m; };
  for (const k of [
    'kiln', 'kilnDome', 'kilnInner', 'stone', 'stoneDark', 'wood', 'woodDark',
    'iron', 'clay', 'shelf', 'sagger', 'blank', 'ware', 'glazeLiquid',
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
    rocks.castShadow = true; rocks.receiveShadow = true;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < 46; i++) {
      let x, z;
      do {
        x = -9 + rnd() * 18;
        z = -4.3 + rnd() * 9.5;
      } while (x > -5.4 && x < 4.2 && z > -2.2 && z < 2.2);
      const s = 0.35 + rnd() * 0.85;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3); q.setFromEuler(e);
      v.set(x, s * 0.08, z); sc.set(s, s * (0.5 + rnd() * 0.5), s);
      m4.compose(v, q, sc);
      rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    root.add(rocks);
    for (let i = 0; i < 90; i++) {
      let x, z;
      do {
        x = -9 + rnd() * 18;
        z = -4.3 + rnd() * 9.5;
      } while (x > -5.4 && x < 4.2 && z > -2.2 && z < 2.2);
      m4.makeTranslation(x, 0.14, z);
      grass.setMatrixAt(i, m4);
    }
    grass.instanceMatrix.needsUpdate = true;
    root.add(grass);
  }

  /* ================= 窑体：圆顶窑 ================= */

  const baseRing = new THREE.Mesh(cyl(K.r * 1.05, K.r * 1.08, 0.18, 40), MAT.stone);
  baseRing.position.set(K.x, 0.09, K.z);
  baseRing.castShadow = true; baseRing.receiveShadow = true;
  root.add(baseRing);

  const kilnWall = new THREE.Mesh(
    new THREE.CylinderGeometry(K.r, K.r * 1.02, K.wallH, 40, 1, true),
    MAT.kiln,
  );
  kilnWall.position.set(K.x, 0.18 + K.wallH / 2, K.z);
  kilnWall.castShadow = true; kilnWall.receiveShadow = true;
  root.add(kilnWall);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(K.r * 0.99, 40, 20, 0, TAU, 0, Math.PI / 2),
    MAT.kilnDome,
  );
  dome.position.set(K.x, 0.18 + K.wallH, K.z);
  dome.scale.y = K.domeH / K.r;
  dome.castShadow = true; dome.receiveShadow = true;
  root.add(dome);

  const wallBand = new THREE.Mesh(
    new THREE.TorusGeometry(K.r * 0.995, 0.055, 8, 44),
    MAT.stoneDark,
  );
  wallBand.rotation.x = Math.PI / 2;
  wallBand.position.set(K.x, 0.18 + K.wallH, K.z);
  root.add(wallBand);

  // 窑内地面
  const kilnFloor = new THREE.Mesh(cyl(K.r * 0.94, K.r * 0.94, 0.08, 36), MAT.kilnInner);
  kilnFloor.position.set(K.x, 0.14, K.z);
  kilnFloor.receiveShadow = true;
  root.add(kilnFloor);

  // 窑门、门拱与火膛
  const doorZ = K.z + K.r * 0.99;
  const doorHole = new THREE.Mesh(box(0.64, 0.80, 0.10), MAT.kilnInner);
  doorHole.position.set(K.x, 0.45, doorZ + 0.005);
  root.add(doorHole);

  const doorArch = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.075, 8, 20, Math.PI),
    MAT.stoneDark,
  );
  doorArch.position.set(K.x, 0.46, doorZ + 0.06);
  root.add(doorArch);

  for (const sx of [-1, 1]) {
    const jamb = new THREE.Mesh(box(0.10, 0.46, 0.16), MAT.stoneDark);
    jamb.position.set(K.x + sx * 0.42, 0.23, doorZ + 0.05);
    jamb.castShadow = true; jamb.receiveShadow = true;
    root.add(jamb);
  }
  const sill = new THREE.Mesh(box(1.0, 0.12, 0.28), MAT.stone);
  sill.position.set(K.x, 0.06, doorZ + 0.10);
  sill.receiveShadow = true;
  root.add(sill);

  // 火膛前的柴堆
  {
    const rnd = seeded(2025);
    const logGeo = cyl(0.055, 0.07, 1, 7);
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(logGeo, MAT.woodDark);
      m.rotation.z = Math.PI / 2;
      m.rotation.y = (rnd() - 0.5) * 0.8;
      m.position.set(K.x - 0.55 + i * 0.18, 0.16 + (i % 2) * 0.09, L.firebox.z + 0.48 + rnd() * 0.14);
      m.castShadow = true; m.receiveShadow = true;
      root.add(m);
    }
  }

  // 烟囱（对应原文「天窗」「烟窗」）
  const topY = 0.18 + K.wallH + K.domeH;
  const chimney = new THREE.Mesh(cyl(0.20, 0.27, 0.62, 20), MAT.kilnDome);
  chimney.position.set(K.x, topY + 0.14, K.z);
  chimney.castShadow = true; chimney.receiveShadow = true;
  root.add(chimney);
  const chimneyMouth = new THREE.Mesh(cyl(0.15, 0.15, 0.024, 20), MAT.kilnInner);
  chimneyMouth.position.set(K.x, topY + 0.455, K.z);
  root.add(chimneyMouth);

  /* ================= 窑内架层、坯件与匣钵 ================= */

  for (const shelf of L.shelves) {
    const disk = new THREE.Mesh(cyl(shelf.r, shelf.r, 0.055, 32), MAT.shelf);
    disk.position.set(K.x, shelf.y, K.z);
    disk.castShadow = true; disk.receiveShadow = true;
    root.add(disk);
  }
  const centerPost = new THREE.Mesh(cyl(0.06, 0.09, 1.72, 12), MAT.woodDark);
  centerPost.position.set(K.x, 1.0, K.z);
  centerPost.castShadow = true;
  root.add(centerPost);

  const wareGeos = makeWareGeometries();
  const wares = [];
  for (const w of L.wares) {
    const m = new THREE.Mesh(wareGeos[w.kind], MAT.ware);
    m.position.set(w.x, w.y + 0.032, w.z);
    m.scale.setScalar(w.s);
    m.castShadow = true; m.receiveShadow = true;
    root.add(m);
    wares.push(m);
  }

  // 装窑顺序：小器在低层、大器在高层（原文以龙窑低窑/高窑分段，此为圆顶窑的示意）
  {
    const s = L.saggers;
    for (let i = 0; i < 2; i++) {
      const shell = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.31, 0.34, 20, 1, true),
        MAT.sagger,
      );
      shell.position.set(s.x, 0.19 + i * 0.32, s.z);
      shell.castShadow = true; shell.receiveShadow = true;
      root.add(shell);
      const bottom = new THREE.Mesh(cyl(0.27, 0.27, 0.025, 20), MAT.stoneDark);
      bottom.position.set(s.x, 0.045 + i * 0.32, s.z);
      root.add(bottom);
    }
  }

  /* ================= 坯场：瓷土、陶车、画坯桌、釉缸 ================= */

  // 瓷土堆
  {
    const rnd = seeded(1037);
    const lumpGeo = new THREE.IcosahedronGeometry(0.22, 1);
    const lumps = new THREE.InstancedMesh(lumpGeo, MAT.clay, 8);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 8; i++) {
      const x = L.clay.x + (rnd() - 0.5) * L.clay.spreadX;
      const z = L.clay.z + (rnd() - 0.5) * L.clay.spreadZ;
      const s = 0.55 + rnd() * 0.5;
      m4.makeScale(s, s * 0.65, s);
      m4.setPosition(x, 0.1, z);
      lumps.setMatrixAt(i, m4);
    }
    lumps.instanceMatrix.needsUpdate = true;
    lumps.castShadow = true; lumps.receiveShadow = true;
    root.add(lumps);
    // 已经淘澄、切成方块的瓷土
    for (let i = 0; i < 3; i++) {
      const block = new THREE.Mesh(box(0.30, 0.22, 0.22), MAT.clay);
      block.position.set(L.clay.x + 0.55, 0.14 + i * 0.22, L.clay.z + 0.35);
      block.rotation.y = i * 0.18;
      block.castShadow = true; block.receiveShadow = true;
      root.add(block);
    }
  }

  // 陶车
  let wheelHead = null;
  {
    const w = L.wheel;
    const base = new THREE.Mesh(cyl(0.38, 0.42, 0.09, 20), MAT.stoneDark);
    base.position.set(w.x, 0.045, w.z);
    base.receiveShadow = true;
    root.add(base);
    const shaft = new THREE.Mesh(cyl(0.045, 0.055, 0.70, 10), MAT.woodDark);
    shaft.position.set(w.x, 0.40, w.z);
    shaft.castShadow = true;
    root.add(shaft);
    const flywheel = new THREE.Mesh(cyl(w.r, w.r, 0.07, 24), MAT.wood);
    flywheel.position.set(w.x, 0.34, w.z);
    flywheel.castShadow = true;
    root.add(flywheel);

    wheelHead = new THREE.Group();
    wheelHead.position.set(w.x, w.headY, w.z);
    const head = new THREE.Mesh(cyl(0.23, 0.25, 0.09, 24), MAT.woodDark);
    head.castShadow = true; head.receiveShadow = true;
    wheelHead.add(head);
    const blank = new THREE.Mesh(wareGeos.bowl, MAT.blank);
    blank.position.y = 0.05;
    blank.scale.setScalar(0.85);
    blank.castShadow = true;
    wheelHead.add(blank);
    root.add(wheelHead);
  }

  // 画坯桌与桌上的坯
  {
    const t = L.table;
    const top = new THREE.Mesh(box(t.w, 0.08, t.d), MAT.wood);
    top.position.set(t.x, t.h, t.z);
    top.castShadow = true; top.receiveShadow = true;
    root.add(top);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(box(0.08, t.h, 0.08), MAT.woodDark);
        leg.position.set(t.x + sx * (t.w / 2 - 0.11), t.h / 2, t.z + sz * (t.d / 2 - 0.10));
        leg.castShadow = true; leg.receiveShadow = true;
        root.add(leg);
      }
    }
    const blanks = [
      [t.x - 0.34, t.z - 0.05, 0.95],
      [t.x + 0.02, t.z + 0.12, 0.90],
      [t.x + 0.38, t.z - 0.10, 0.85],
    ];
    for (const [x, z, s] of blanks) {
      const b = new THREE.Mesh(wareGeos.bowl, MAT.blank);
      b.position.set(x, t.h + 0.05, z);
      b.scale.setScalar(s);
      b.castShadow = true;
      root.add(b);
    }
    // 画笔（青花料的意思由旁注说明）
    const brush = new THREE.Mesh(cyl(0.012, 0.016, 0.30, 8), MAT.woodDark);
    brush.position.set(t.x + 0.16, t.h + 0.13, t.z + 0.20);
    brush.rotation.z = 0.55;
    root.add(brush);
  }

  // 釉缸
  {
    const v = L.glazeVat;
    const vat = new THREE.Mesh(
      new THREE.CylinderGeometry(v.r, v.r * 0.86, v.h, 24, 1, true),
      MAT.sagger,
    );
    vat.position.set(v.x, v.h / 2 + 0.04, v.z);
    vat.material = MAT.sagger;
    vat.castShadow = true; vat.receiveShadow = true;
    root.add(vat);
    const liquid = new THREE.Mesh(cyl(v.r * 0.86, v.r * 0.86, 0.035, 24), MAT.glazeLiquid);
    liquid.position.set(v.x, v.h - 0.06, v.z);
    root.add(liquid);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(v.r, 0.045, 8, 24), MAT.stoneDark);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(v.x, v.h + 0.04, v.z);
    root.add(rim);
  }

  /* ================= 火、烟、火星 ================= */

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
      const baseY = 0.27 + rnd() * 0.20;
      f.position.set(
        K.x + gx * 0.14 + (rnd() - 0.5) * 0.06,
        baseY,
        doorZ + 0.06 + gz * 0.10 + (rnd() - 0.5) * 0.04,
      );
      f.userData.baseY = baseY;
      f.userData.phase = rnd() * TAU;
      fireGroup.add(f);
      fireFlames.push(f);
    }
  }

  const fireLight = new THREE.PointLight(0xff7c32, 1.2, 8, 2);
  fireLight.position.set(K.x, 0.78, doorZ + 0.6);
  root.add(fireLight);

  const kilnLight = new THREE.PointLight(0xff6a2a, 0, 7, 2);
  kilnLight.position.set(K.x, 1.0, K.z);
  root.add(kilnLight);

  // 烟：自窑顶烟囱升起
  const smoke = [];
  {
    const sGeo = new THREE.SphereGeometry(0.18, 10, 8);
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(sGeo, MAT.smoke);
      m.position.set(K.x, topY + 0.5 + i * 0.16, K.z);
      m.userData.phase = i / 9;
      root.add(m);
      smoke.push(m);
    }
  }

  // 火星：一点 Points，沿火膛上升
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
        z: (rnd() - 0.5) * 0.28,
        speed: 0.5 + rnd() * 0.6,
      });
    }
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    const sparks = new THREE.Points(sparkGeo, MAT.spark);
    sparks.frustumCulled = false;
    root.add(sparks);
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
  const w3 = L.wares[3];
  const hs = {
    clay: addHotspot('clay', L.clay.x, 0.72, L.clay.z),
    blank: addHotspot('blank', L.wheel.x, L.wheel.headY + 0.52, L.wheel.z),
    glaze: addHotspot('glaze', L.glazeVat.x, L.glazeVat.h + 0.32, L.glazeVat.z),
    sagger: addHotspot('sagger', L.saggers.x, 0.92, L.saggers.z),
    kiln: addHotspot('kiln', K.x, 0.18 + K.wallH + K.domeH * 0.62, K.z + K.r * 0.62),
    fire: addHotspot('fire', L.firebox.x, 0.96, L.firebox.z),
    flue: addHotspot('flue', L.flue.x, L.flue.y, L.flue.z),
    ware: addHotspot('ware', w3.x, w3.y + 0.62, w3.z + 0.18),
  };

  /* ================= 剖切 ================= */

  // 沿 X 切：法向 (−1, 0, 0)，常数 = 切面 x；保留 x < 切面的一侧。
  const clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 1.05);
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
    if (o.material.transparent) return;
    o.receiveShadow = true;
    if (o.material !== MAT.hotspot && o.material !== MAT.fire && o.material !== MAT.ember) {
      o.castShadow = true;
    }
  });
  ground.castShadow = false;

  /* ================= 每帧更新 ================= */

  const tmpColor = new THREE.Color();
  function applyAtmosphere() {
    const reduce = !!sim.p.atmosphere;
    if (reduce) {
      MAT.fire.color.setRGB(1.0, 0.42, 0.10);
      MAT.ember.color.setRGB(1.0, 0.55, 0.18);
      MAT.smoke.color.setRGB(0.26, 0.24, 0.22);
    } else {
      MAT.fire.color.setRGB(1.0, 0.64, 0.24);
      MAT.ember.color.setRGB(1.0, 0.72, 0.36);
      MAT.smoke.color.setRGB(0.48, 0.47, 0.43);
    }
  }
  applyAtmosphere();

  function update(dt, d) {
    const time = sim.time;
    const T = d.kilnTemp || CONST.ambientT;
    const reduce = !!sim.p.atmosphere;

    // 坯件颜色：当前窑温 + 气氛（动态）
    const sw = glazeSwatch(T, reduce);
    tmpColor.setRGB(sw.r, sw.g, sw.b, THREE.SRGBColorSpace);
    MAT.ware.color.copy(tmpColor);
    MAT.ware.emissiveIntensity = 0.45 * clamp((T - 800) / 600, 0, 1);

    // 陶车转动
    if (wheelHead) wheelHead.rotation.y = time * 0.65;

    // 火：升温/保温段可见，冷却段熄火；停火开关直接控制
    const fireOn = !!sim.p.fire && !!d.combustionOn && d.phaseName !== 'cooling';
    fireGroup.visible = fireOn;
    for (let i = 0; i < fireFlames.length; i++) {
      const f = fireFlames[i];
      if (!fireOn) continue;
      const k = 0.72 + 0.34 * Math.abs(Math.sin(time * 5.8 + f.userData.phase));
      f.scale.y = k;
      f.position.y = f.userData.baseY + 0.03 * Math.sin(time * 7.2 + f.userData.phase);
      f.material.opacity = 0.82 + 0.14 * Math.abs(Math.sin(time * 6.1 + f.userData.phase));
    }
    fireLight.intensity = fireOn ? 1.15 + 0.35 * Math.sin(time * 8.0) : 0;
    kilnLight.intensity = 2.1 * clamp((T - 200) / 1200, 0, 1);

    // 烟：随窑温升高
    const smokeOn = !!sim.p.fire && !!d.combustionOn && T > 120;
    for (const m of smoke) {
      m.visible = smokeOn;
      if (!smokeOn) continue;
      const t = (time * 0.13 + m.userData.phase) % 1;
      m.position.set(
        K.x + Math.sin(t * 6 + m.userData.phase * 20) * 0.20,
        topY + 0.46 + t * 1.65,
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
        sparkPos[i * 3] = K.x + s.x + Math.sin(t * 9 + s.phase * 30) * 0.05;
        sparkPos[i * 3 + 1] = 0.28 + t * 1.15;
        sparkPos[i * 3 + 2] = L.firebox.z + s.z + 0.10;
      }
      sparksAttr.needsUpdate = true;
    }
    MAT.spark.opacity = fireOn ? 0.9 : 0;
  }

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam(id) {
      if (id === 'atmosphere') applyAtmosphere();
      if (id === 'fire') fireGroup.visible = !!sim.p.fire;
    },
  };
}
