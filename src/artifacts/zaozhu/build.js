/**
 * 造竹纸三维场景
 *
 * 坐标：X 自左向右为工序方向（竹料 → 漂塘 → 煮楻 → 舂臼/纸浆槽 →
 * 抄纸帘床 → 压榨架 → 焙墙），Y 向上，Z 为横向；焙墙立在后方（−Z），
 * 正面朝 +Z，台前抄纸、煮料、漂塘依次排开。
 *
 * 几何自洽：纸幅、槽、帘、焙墙挂点均从 CONST.sheet / CONST.layout 推出；
 * 抄纸帘的升降由 sim.theta 驱动，纸页按 sim.sheetCount 累加到压榨垛与焙墙。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture, makeWater,
  box, cyl, makeCanvas,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const Y_AXIS = new THREE.Vector3(0, 1, 0);

/** 把一根「高度为 1」的圆柱/杆件摆到两点之间。 */
function setBar(mesh, a, b) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(1e-4, dir.length());
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(Y_AXIS, dir.normalize());
  mesh.scale.set(1, len, 1);
}

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 土砖夹巷的砖纹（程序化，局部使用）。 */
function brickTexture() {
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  g.fillStyle = '#c9b79f';
  g.fillRect(0, 0, 256, 256);
  const rowH = 32;
  const brickW = 64;
  for (let r = 0; r < 8; r++) {
    const y = r * rowH;
    const off = (r % 2) * (brickW / 2);
    for (let col = -1; col < 5; col++) {
      const x = col * brickW + off;
      const v = 0.82 + ((r * 7 + col * 13) % 11) / 55;
      g.fillStyle = `rgb(${Math.round(154 * v)},${Math.round(112 * v)},${Math.round(84 * v)})`;
      g.fillRect(x + 2, y + 2, brickW - 4, rowH - 4);
    }
  }
  g.strokeStyle = '#d9c9b2';
  g.lineWidth = 2;
  for (let r = 0; r <= 8; r++) {
    g.beginPath();
    g.moveTo(0, r * rowH);
    g.lineTo(256, r * rowH);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 抄纸帘的细竹丝纹理。 */
function screenTexture() {
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  g.fillStyle = '#c8b67e';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#8f7d4e';
  g.lineWidth = 1;
  for (let i = 0; i <= 32; i++) {
    const p = (i / 32) * 256;
    g.globalAlpha = 0.55;
    g.beginPath(); g.moveTo(p, 0); g.lineTo(p, 256); g.stroke();
    g.beginPath(); g.moveTo(0, p); g.lineTo(256, p); g.stroke();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const L = CONST.layout;
  const S = CONST.sheet;

  /* ================= 材质 ================= */

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texBamboo = woodTexture('#b89a52', '#8a7038');
  const texStone = stoneTexture();
  const texStoneDark = stoneTexture('#77726a', '#4c4842');
  const texGround = groundTexture();
  const texBrick = brickTexture();
  const texScreen = screenTexture();

  const MAT = {
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    tub: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02, side: THREE.DoubleSide }),
    bamboo: new THREE.MeshStandardMaterial({ map: texBamboo, roughness: 0.8, metalness: 0.02 }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.94, metalness: 0 }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStoneDark, roughness: 0.95, metalness: 0 }),
    brick: new THREE.MeshStandardMaterial({ map: texBrick, roughness: 0.95, metalness: 0 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.55, metalness: 0.75 }),
    char: new THREE.MeshStandardMaterial({ color: 0x231b15, roughness: 1 }),
    paper: new THREE.MeshStandardMaterial({ color: 0xf1e8d2, roughness: 0.96, side: THREE.DoubleSide }),
    wetPaper: new THREE.MeshStandardMaterial({
      color: 0xd3caae, roughness: 0.62, transparent: true, opacity: 0.93, side: THREE.DoubleSide,
    }),
    screen: new THREE.MeshStandardMaterial({
      map: texScreen, roughness: 0.8, metalness: 0.02, side: THREE.DoubleSide,
    }),
    pulp: new THREE.MeshStandardMaterial({ color: 0xd8cda9, roughness: 0.85, side: THREE.DoubleSide }),
    pulpLiquid: new THREE.MeshStandardMaterial({
      color: 0xcfc295, roughness: 0.28, transparent: true, opacity: 0.88, side: THREE.DoubleSide,
    }),
    broth: new THREE.MeshStandardMaterial({ color: 0x8d7a4d, roughness: 0.25, metalness: 0.02 }),
    lime: new THREE.MeshStandardMaterial({ color: 0xf4f1e6, roughness: 1 }),
    fire: new THREE.MeshBasicMaterial({ color: 0xff7a2a }),
    ember: new THREE.MeshBasicMaterial({ color: 0xffb04a }),
    steam: new THREE.MeshBasicMaterial({
      color: 0xe8e3d2, transparent: true, opacity: 0.15, depthWrite: false,
    }),
    drop: new THREE.MeshStandardMaterial({
      color: 0x9fc4cf, roughness: 0.1, metalness: 0.05, transparent: true, opacity: 0.85,
    }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x5d7a3a, roughness: 1 }),
    grass: new THREE.MeshStandardMaterial({ color: 0x6e7a4a, roughness: 1, side: THREE.DoubleSide }),
    rock: new THREE.MeshStandardMaterial({ map: texStone, color: 0x9b9488, roughness: 0.98 }),
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1.0 }),
    hotspot: new THREE.MeshBasicMaterial({
      color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false,
    }),
  };

  const clipMats = [];
  const reg = (m) => { if (m && !clipMats.includes(m)) clipMats.push(m); return m; };
  for (const k of [
    'wood', 'woodDark', 'tub', 'bamboo', 'stone', 'stoneDark', 'brick', 'iron', 'char',
    'paper', 'wetPaper', 'screen', 'pulp', 'pulpLiquid', 'broth', 'lime', 'fire', 'ember',
  ]) reg(MAT[k]);

  /* ================= 地面 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 26), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  root.add(ground);

  /* ================= 竹料：竹林与砍下的竹段 ================= */

  {
    const rnd = seeded(3137);
    const culmGeo = new THREE.CylinderGeometry(0.045, 0.055, 1, 6);
    const culms = new THREE.InstancedMesh(culmGeo, MAT.bamboo, 34);
    const leafGeo = new THREE.ConeGeometry(0.075, 0.42, 5);
    const leaves = new THREE.InstancedMesh(leafGeo, MAT.leaf, 90);
    culms.castShadow = true; culms.receiveShadow = true;
    leaves.castShadow = true; leaves.receiveShadow = true;

    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    let leafN = 0;
    for (let i = 0; i < 34; i++) {
      const x = L.bamboo.x + (rnd() - 0.5) * L.bamboo.spreadX;
      const z = L.bamboo.z + (rnd() - 0.5) * L.bamboo.spreadZ;
      const h = 2.1 + rnd() * 2.3;
      e.set((rnd() - 0.5) * 0.08, rnd() * TAU, (rnd() - 0.5) * 0.08);
      q.setFromEuler(e);
      v.set(x, h / 2, z);
      sc.set(1, h, 1);
      m4.compose(v, q, sc);
      culms.setMatrixAt(i, m4);

      for (let k = 0; k < 3 && leafN < 90; k++) {
        const lx = x + (rnd() - 0.5) * 0.55;
        const ly = h - 0.15 - rnd() * 0.75;
        const lz = z + (rnd() - 0.5) * 0.55;
        e.set((rnd() - 0.5) * 1.2, rnd() * TAU, (rnd() - 0.5) * 1.2);
        q.setFromEuler(e);
        v.set(lx, ly, lz);
        sc.set(0.7 + rnd() * 0.7, 0.75 + rnd() * 0.7, 0.7 + rnd() * 0.7);
        m4.compose(v, q, sc);
        leaves.setMatrixAt(leafN++, m4);
      }
    }
    for (; leafN < 90; leafN++) {
      m4.makeTranslation(L.bamboo.x + (rnd() - 0.5) * 2, 2.2 + rnd(), L.bamboo.z + (rnd() - 0.5) * 3);
      leaves.setMatrixAt(leafN, m4);
    }
    culms.instanceMatrix.needsUpdate = true;
    leaves.instanceMatrix.needsUpdate = true;
    root.add(culms, leaves);
  }

  // 砍下、截好的竹段（五、七尺长）
  {
    const rnd = seeded(977);
    const segGeo = cyl(0.055, 0.06, 1, 7);
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(segGeo, MAT.bamboo);
      const z = -1.55 + rnd() * 3.1;
      const x = -4.85 + rnd() * 0.55;
      const len = 0.85 + rnd() * 0.75;
      setBar(m, new THREE.Vector3(x, 0.06 + (i % 2) * 0.05, z),
        new THREE.Vector3(x + len, 0.1 + (i % 2) * 0.05, z + (rnd() - 0.5) * 0.25));
      m.castShadow = true; m.receiveShadow = true;
      root.add(m);
    }
  }

  /* ================= 漂塘 ================= */

  const pond = L.pond;
  {
    const floor = new THREE.Mesh(box(pond.w, 0.08, pond.d), MAT.stoneDark);
    floor.position.set(pond.x, 0.05, pond.z);
    floor.receiveShadow = true;
    root.add(floor);

    const rim = 0.18;
    const rimMeshes = [
      [pond.w + rim * 2, rim * 2, pond.x, pond.z + pond.d / 2 + rim / 2],
      [pond.w + rim * 2, rim * 2, pond.x, pond.z - pond.d / 2 - rim / 2],
      [rim * 2, pond.d, pond.x + pond.w / 2 + rim / 2, pond.z],
      [rim * 2, pond.d, pond.x - pond.w / 2 - rim / 2, pond.z],
    ];
    for (const [w, d, x, z] of rimMeshes) {
      const m = new THREE.Mesh(box(w, pond.rimH, d), MAT.stone);
      m.position.set(x, pond.rimH / 2, z);
      m.castShadow = true; m.receiveShadow = true;
      root.add(m);
    }
  }

  const { material: pondWaterMat, uniforms: pondWaterU } = makeWater({
    color: 0x587f78, foam: 0xcbd6c9,
  });
  const pondWater = new THREE.Mesh(
    new THREE.PlaneGeometry(pond.w - 0.18, pond.d - 0.18, 20, 20),
    pondWaterMat,
  );
  pondWater.rotation.x = -Math.PI / 2;
  pondWater.position.set(pond.x, pond.waterY, pond.z);
  root.add(pondWater);

  // 塘中泡着的竹段（会微微浮动）
  const pondBamboo = [];
  {
    const rnd = seeded(425);
    const geo = cyl(0.05, 0.055, 1, 7);
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(geo, MAT.bamboo);
      const x = pond.x + (rnd() - 0.5) * (pond.w - 0.75);
      const z = pond.z + (rnd() - 0.5) * (pond.d - 0.65);
      const len = 0.75 + rnd() * 0.65;
      const y = pond.waterY + 0.015;
      const rotX = (rnd() - 0.5) * 0.25;
      m.position.set(x, y, z);
      m.rotation.set(rotX, rnd() * TAU, Math.PI / 2 + (rnd() - 0.5) * 0.12);
      m.scale.y = len;  // 沿圆柱轴（原 Y）拉长；旋转后就是竹段的长度
      m.castShadow = true;
      root.add(m);
      pondBamboo.push({
        mesh: m, baseX: x, baseY: y, baseZ: z, phase: rnd() * TAU,
      });
    }
  }

  // 竹枧：引瀑流注入漂塘
  {
    const flume = new THREE.Mesh(cyl(0.065, 0.075, 1, 9), MAT.bamboo);
    setBar(flume,
      new THREE.Vector3(...L.flume.from),
      new THREE.Vector3(...L.flume.to));
    flume.castShadow = true;
    root.add(flume);
  }
  const pondDrops = [];
  {
    const geo = new THREE.SphereGeometry(0.024, 7, 5);
    const rnd = seeded(52);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(geo, MAT.drop);
      m.userData.phase = i / 8;
      m.userData.x = L.flume.to[0] + (rnd() - 0.5) * 0.03;
      m.userData.z = L.flume.to[2] + (rnd() - 0.5) * 0.03;
      m.userData.y0 = L.flume.to[1] - 0.04;
      root.add(m);
      pondDrops.push(m);
    }
  }

  /* ================= 煮楻与灶 ================= */

  const vat = L.vat;
  let vatLight;
  {
    const stove = new THREE.Mesh(cyl(L.stove.r - 0.06, L.stove.r, L.stove.h, 20), MAT.stone);
    stove.position.set(L.stove.x, L.stove.h / 2, L.stove.z);
    stove.castShadow = true; stove.receiveShadow = true;
    root.add(stove);

    const firebox = new THREE.Mesh(box(0.52, 0.28, 0.22), MAT.char);
    firebox.position.set(L.stove.x, 0.2, L.stove.z + L.stove.r - 0.05);
    root.add(firebox);
    const ember = new THREE.Mesh(box(0.34, 0.12, 0.03), MAT.ember);
    ember.position.set(L.stove.x, 0.18, L.stove.z + L.stove.r + 0.08);
    root.add(ember);

    const pot = new THREE.Mesh(cyl(0.55, 0.5, 0.2, 20), MAT.iron);
    pot.position.set(vat.x, 0.52, vat.z);
    pot.castShadow = true;
    root.add(pot);
    const broth = new THREE.Mesh(cyl(0.49, 0.49, 0.025, 20), MAT.broth);
    broth.position.set(vat.x, 0.63, vat.z);
    root.add(broth);

    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(vat.r, vat.r + 0.04, vat.h, 26, 1, true),
      MAT.tub,
    );
    barrel.position.set(vat.x, vat.baseY + vat.h / 2, vat.z);
    barrel.castShadow = true;
    root.add(barrel);

    const bottom = new THREE.Mesh(cyl(vat.r, vat.r, 0.04, 24), MAT.woodDark);
    bottom.position.set(vat.x, vat.baseY + 0.02, vat.z);
    root.add(bottom);

    for (let i = 0; i < 3; i++) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(vat.r + 0.015, 0.022, 6, 32), MAT.iron);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.set(vat.x, vat.baseY + 0.18 + i * 0.32, vat.z);
      root.add(hoop);
    }

    vatLight = new THREE.PointLight(0xff8a3c, 0.8, 4.2, 2);
    vatLight.position.set(L.stove.x, 0.45, L.stove.z + L.stove.r + 0.25);
    root.add(vatLight);
  }

  // 蒸汽（从楻桶口上升）
  const steamParticles = [];
  {
    const geo = new THREE.SphereGeometry(0.16, 8, 6);
    const rnd = seeded(63);
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(geo, MAT.steam);
      m.userData.phase = i / 12;
      m.userData.dx = (rnd() - 0.5) * 0.22;
      m.userData.dz = (rnd() - 0.5) * 0.2;
      m.userData.baseX = vat.x + m.userData.dx;
      m.userData.baseZ = vat.z + m.userData.dz;
      m.position.set(m.userData.baseX, 1.65, m.userData.baseZ);
      root.add(m);
      steamParticles.push(m);
    }
  }

  // 石灰筐（可开关）
  const limeG = new THREE.Group();
  {
    const basket = new THREE.Mesh(cyl(0.23, 0.19, 0.17, 14), MAT.wood);
    basket.position.y = 0.085;
    basket.castShadow = true;
    limeG.add(basket);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.025, 6, 20), MAT.woodDark);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.17;
    limeG.add(rim);
    const heap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.2, 14), MAT.lime);
    heap.position.y = 0.25;
    heap.castShadow = true;
    limeG.add(heap);
    const dust = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), MAT.lime);
    dust.position.set(0.28, 0.01, 0.18);
    limeG.add(dust);
    limeG.position.set(L.lime.x, 0, L.lime.z);
    limeG.visible = !!sim.p.lime;
    root.add(limeG);
  }

  // 舂臼（臼杵动作由 sim.theta 驱动）
  let pestleG;
  {
    const mortarG = new THREE.Group();
    mortarG.position.set(L.mortar.x, 0, L.mortar.z);
    const body = new THREE.Mesh(cyl(0.23, 0.27, 0.26, 18), MAT.stone);
    body.position.y = 0.13;
    body.castShadow = true; body.receiveShadow = true;
    mortarG.add(body);
    const hollow = new THREE.Mesh(cyl(0.17, 0.17, 0.03, 18), MAT.char);
    hollow.position.y = 0.255;
    mortarG.add(hollow);
    const mash = new THREE.Mesh(cyl(0.15, 0.15, 0.02, 18), MAT.pulp);
    mash.position.y = 0.258;
    mortarG.add(mash);
    root.add(mortarG);

    pestleG = new THREE.Group();
    pestleG.position.set(L.mortar.x, 0.38, L.mortar.z);
    const shaft = new THREE.Mesh(cyl(0.045, 0.05, 0.88, 10), MAT.wood);
    shaft.position.y = 0.44;
    shaft.rotation.z = 0.12;
    shaft.castShadow = true;
    pestleG.add(shaft);
    const head = new THREE.Mesh(cyl(0.1, 0.11, 0.16, 12), MAT.woodDark);
    head.position.set(-0.05, 0.08, 0);
    head.castShadow = true;
    pestleG.add(head);
    root.add(pestleG);
  }

  /* ================= 纸浆槽 ================= */

  const pulp = L.pulp;
  const pulpLumps = [];
  let pulpTankLiquid;
  {
    const g = new THREE.Group();
    g.position.set(pulp.x, 0, pulp.z);
    const t = 0.08;
    const bottom = new THREE.Mesh(box(pulp.w, t, pulp.d), MAT.wood);
    bottom.position.y = t / 2;
    bottom.castShadow = true; bottom.receiveShadow = true;
    g.add(bottom);
    for (const [w, h, d, x, z] of [
      [pulp.w, pulp.h, t, 0, pulp.d / 2],
      [pulp.w, pulp.h, t, 0, -pulp.d / 2],
      [t, pulp.h, pulp.d, pulp.w / 2, 0],
      [t, pulp.h, pulp.d, -pulp.w / 2, 0],
    ]) {
      const wall = new THREE.Mesh(box(w, h, d), MAT.wood);
      wall.position.set(x, h / 2, z);
      wall.castShadow = true; wall.receiveShadow = true;
      g.add(wall);
    }
    pulpTankLiquid = new THREE.Mesh(
      new THREE.PlaneGeometry(pulp.w - 0.2, pulp.d - 0.2),
      MAT.pulpLiquid,
    );
    pulpTankLiquid.rotation.x = -Math.PI / 2;
    pulpTankLiquid.position.y = pulp.h - 0.09;
    g.add(pulpTankLiquid);
    root.add(g);

    const rnd = seeded(829);
    const lumpGeo = new THREE.SphereGeometry(0.055, 7, 5);
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(lumpGeo, MAT.pulp);
      const x = (rnd() - 0.5) * (pulp.w - 0.35);
      const z = (rnd() - 0.5) * (pulp.d - 0.35);
      m.position.set(pulp.x + x, pulp.h - 0.06, pulp.z + z);
      m.userData.baseX = pulp.x + x;
      m.userData.phase = rnd() * TAU;
      m.scale.setScalar(0.6 + rnd() * 0.8);
      root.add(m);
      pulpLumps.push(m);
    }
  }

  /* ================= 抄纸槽与抄纸帘 ================= */

  const sv = L.screenVat;
  let screenG;
  let screenSheet;
  let screenDrips = [];
  {
    const g = new THREE.Group();
    g.position.set(sv.x, 0, sv.z);
    const t = 0.075;
    const bottom = new THREE.Mesh(box(sv.w, t, sv.d), MAT.wood);
    bottom.position.y = t / 2;
    bottom.castShadow = true; bottom.receiveShadow = true;
    g.add(bottom);
    for (const [w, h, d, x, z] of [
      [sv.w, sv.h, t, 0, sv.d / 2],
      [sv.w, sv.h, t, 0, -sv.d / 2],
      [t, sv.h, sv.d, sv.w / 2, 0],
      [t, sv.h, sv.d, -sv.w / 2, 0],
    ]) {
      const wall = new THREE.Mesh(box(w, h, d), MAT.wood);
      wall.position.set(x, h / 2, z);
      wall.castShadow = true; wall.receiveShadow = true;
      g.add(wall);
    }
    const liquid = new THREE.Mesh(
      new THREE.PlaneGeometry(sv.w - 0.2, sv.d - 0.2),
      MAT.pulpLiquid,
    );
    liquid.rotation.x = -Math.PI / 2;
    liquid.position.y = sv.h - 0.09;
    g.add(liquid);
    root.add(g);
  }

  {
    const frameW = S.width + 0.14;
    const frameD = S.height + 0.14;
    screenG = new THREE.Group();
    screenG.position.set(sv.x, L.screen.yLow, sv.z);
    root.add(screenG);

    const rail = (w, h, d, x, y, z) => {
      const m = new THREE.Mesh(box(w, h, d), MAT.woodDark);
      m.position.set(x, y, z);
      m.castShadow = true; m.receiveShadow = true;
      screenG.add(m);
    };
    rail(frameW, 0.045, 0.05, 0, 0.02, frameD / 2 - 0.025);
    rail(frameW, 0.045, 0.05, 0, 0.02, -frameD / 2 + 0.025);
    rail(0.05, 0.045, frameD, frameW / 2 - 0.025, 0.02, 0);
    rail(0.05, 0.045, frameD, -frameW / 2 + 0.025, 0.02, 0);

    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(S.width, S.height), MAT.screen);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.012;
    screenG.add(mesh);

    screenSheet = new THREE.Mesh(new THREE.PlaneGeometry(S.width, S.height), MAT.wetPaper);
    screenSheet.rotation.x = -Math.PI / 2;
    screenSheet.position.y = 0.035;
    screenSheet.visible = false;
    screenG.add(screenSheet);

    for (const sx of [-1, 1]) {
      const handle = new THREE.Mesh(cyl(0.028, 0.028, 0.22, 8), MAT.wood);
      handle.rotation.z = Math.PI / 2;
      handle.position.set(sx * (frameW / 2 + 0.12), 0.08, 0);
      screenG.add(handle);
    }
  }

  {
    const dripGeo = new THREE.SphereGeometry(0.022, 7, 5);
    const rnd = seeded(418);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(dripGeo, MAT.drop);
      m.userData.phase = i / 8;
      m.userData.x = sv.x + (rnd() - 0.5) * 0.65;
      m.userData.z = sv.z + (rnd() - 0.5) * 0.7;
      m.userData.y0 = L.screen.yHigh - 0.05 - rnd() * 0.08;
      root.add(m);
      screenDrips.push(m);
    }
  }

  /* ================= 压榨架 ================= */

  const pr = L.press;
  let stackBlock;
  let pressPlate;
  let pressScrew;
  {
    const base = new THREE.Mesh(box(pr.w, 0.12, pr.d), MAT.wood);
    base.position.set(pr.x, 0.06, pr.z);
    base.castShadow = true; base.receiveShadow = true;
    root.add(base);

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(box(0.07, 1.16, 0.07), MAT.woodDark);
        post.position.set(pr.x + sx * 0.43, 0.58, pr.z + sz * 0.35);
        post.castShadow = true; post.receiveShadow = true;
        root.add(post);
      }
    }
    for (const sz of [-1, 1]) {
      const beam = new THREE.Mesh(box(1.0, 0.08, 0.1), MAT.woodDark);
      beam.position.set(pr.x, 1.18, pr.z + sz * 0.35);
      beam.castShadow = true;
      root.add(beam);
    }
    for (const sx of [-1, 1]) {
      const beam = new THREE.Mesh(box(0.1, 0.08, 0.82), MAT.woodDark);
      beam.position.set(pr.x + sx * 0.43, 1.18, pr.z);
      beam.castShadow = true;
      root.add(beam);
    }

    stackBlock = new THREE.Mesh(box(S.width, 1, S.height), MAT.paper);
    stackBlock.position.set(pr.x, 0.12, pr.z);
    stackBlock.visible = false;
    stackBlock.castShadow = true;
    root.add(stackBlock);

    pressPlate = new THREE.Mesh(box(S.width + 0.1, 0.08, S.height + 0.1), MAT.woodDark);
    pressPlate.position.set(pr.x, 1.08, pr.z);
    pressPlate.castShadow = true; pressPlate.receiveShadow = true;
    root.add(pressPlate);

    pressScrew = new THREE.Mesh(cyl(0.042, 0.042, 1, 8), MAT.iron);
    root.add(pressScrew);
  }

  /* ================= 焙墙 ================= */

  const wall = L.wall;
  const wallPapers = [];
  const fireFlames = [];
  let fireLight;
  {
    const wallMesh = new THREE.Mesh(box(wall.w, wall.h, wall.t), MAT.brick);
    wallMesh.position.set(wall.x, wall.h / 2, wall.z);
    wallMesh.castShadow = true; wallMesh.receiveShadow = true;
    root.add(wallMesh);

    const plinth = new THREE.Mesh(box(wall.w + 0.2, 0.35, wall.t + 0.14), MAT.stone);
    plinth.position.set(wall.x, 0.175, wall.z + 0.03);
    plinth.castShadow = true; plinth.receiveShadow = true;
    root.add(plinth);

    const cap = new THREE.Mesh(box(wall.w + 0.16, 0.12, wall.t + 0.12), MAT.stoneDark);
    cap.position.set(wall.x, wall.h + 0.06, wall.z);
    cap.castShadow = true;
    root.add(cap);

    for (let row = 0; row < L.wallRows; row++) {
      for (let col = 0; col < L.wallCols; col++) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(S.width, S.height), MAT.paper);
        const x = wall.x + (col - (L.wallCols - 1) / 2) * (S.width + 0.02);
        const y = L.wallPaperY0 + row * L.wallPaperStepY;
        m.position.set(x, y, wall.z + wall.t / 2 + 0.016);
        m.visible = false;
        m.userData.born = 0;
        m.userData.row = row;
        m.userData.col = col;
        root.add(m);
        wallPapers.push(m);
      }
    }

    // 夹巷火道（砖隙透热）
    const trench = new THREE.Mesh(box(wall.w - 0.5, 0.16, 0.24), MAT.char);
    trench.position.set(wall.x, 0.2, wall.z + wall.t / 2 + 0.17);
    root.add(trench);
    const glow = new THREE.Mesh(box(wall.w - 0.9, 0.08, 0.05), MAT.ember);
    glow.position.set(wall.x, 0.2, wall.z + wall.t / 2 + 0.3);
    root.add(glow);

    const flameGeo = new THREE.ConeGeometry(0.075, 0.3, 6);
    for (let i = 0; i < 9; i++) {
      const f = new THREE.Mesh(flameGeo, MAT.fire);
      const x = wall.x + (i - 4) * 0.42;
      f.position.set(x, 0.31, wall.z + wall.t / 2 + 0.3);
      f.userData.baseY = 0.31;
      f.castShadow = false;
      root.add(f);
      fireFlames.push(f);
    }

    fireLight = new THREE.PointLight(0xff7c32, 1.3, 8, 2);
    fireLight.position.set(wall.x, 0.75, wall.z + wall.t / 2 + 0.7);
    root.add(fireLight);

    // 已焙干的纸垛
    for (let i = 0; i < 3; i++) {
      const pile = new THREE.Mesh(box(S.width, 0.08, S.height), MAT.paper);
      pile.position.set(wall.x + 1.35, 0.05 + i * 0.085, wall.z + wall.t / 2 + 0.95);
      pile.rotation.y = (i - 1) * 0.04;
      pile.castShadow = true; pile.receiveShadow = true;
      root.add(pile);
    }
  }

  /* ================= 散置的石块与草 ================= */

  {
    const rnd = seeded(2024);
    const rockGeo = new THREE.IcosahedronGeometry(0.22, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, MAT.rock, 62);
    const grassGeo = new THREE.ConeGeometry(0.045, 0.28, 4);
    const grass = new THREE.InstancedMesh(grassGeo, MAT.grass, 130);
    rocks.castShadow = true; rocks.receiveShadow = true;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < 62; i++) {
      let x, z;
      do {
        x = -9 + rnd() * 18;
        z = -4.2 + rnd() * 9.2;
      } while (x > -4.6 && x < 6.7 && z > -2.5 && z < 1.8);
      const s = 0.35 + rnd() * 0.85;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3); q.setFromEuler(e);
      v.set(x, s * 0.08, z); sc.set(s, s * (0.5 + rnd() * 0.5), s);
      m4.compose(v, q, sc);
      rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    root.add(rocks);

    for (let i = 0; i < 130; i++) {
      let x, z;
      do {
        x = -9 + rnd() * 18;
        z = -4.2 + rnd() * 9.2;
      } while (x > -4.6 && x < 6.7 && z > -2.5 && z < 1.8);
      m4.makeTranslation(x, 0.14, z);
      grass.setMatrixAt(i, m4);
    }
    grass.instanceMatrix.needsUpdate = true;
    root.add(grass);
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
  const hs = {
    bamboo: addHotspot('bamboo', L.bamboo.x + 0.55, 1.55, 0.0),
    pond: addHotspot('pond', pond.x, 0.95, pond.z),
    lime: addHotspot('lime', L.lime.x, 0.75, L.lime.z),
    vat: addHotspot('vat', vat.x, 1.75, vat.z),
    mortar: addHotspot('mortar', L.mortar.x, 0.9, L.mortar.z),
    pulp: addHotspot('pulp', pulp.x, 0.92, pulp.z),
    screen: addHotspot('screen', sv.x, 1.55, sv.z),
    press: addHotspot('press', pr.x, 1.48, pr.z),
    wall: addHotspot('wall', wall.x, 2.35, wall.z + wall.t / 2 + 0.2),
  };

  /* ================= 剖切 ================= */

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.45);
  function setClipping(on, zPos) {
    clipPlane.constant = zPos;
    for (const m of clipMats) {
      m.clippingPlanes = on ? [clipPlane] : null;
      m.clipShadows = on;
      m.needsUpdate = true;
    }
  }

  /* ================= 阴影 ================= */

  root.traverse((o) => {
    if (o.isMesh && o !== ground && !o.material.transparent) {
      o.receiveShadow = true;
      if (o.material !== MAT.hotspot && o.material !== MAT.fire && o.material !== MAT.ember) {
        o.castShadow = true;
      }
    }
  });
  ground.castShadow = false;

  /* ================= 每帧更新 ================= */

  let lastSheetCount = sim.sheetCount;
  let wallCount = 0;
  let wetStackCount = 0;
  let pressActive = false;
  let pressPhase = 0;

  const v3a = new THREE.Vector3();
  const v3b = new THREE.Vector3();

  function update(dt, d) {
    const time = sim.time;

    // 漂塘水面
    pondWaterU.uTime.value = time;
    pondWaterU.uFlow.value = 0.5 + 0.3 * clamp((d.sheetsPerDay || 0) / 1600, 0, 1);

    // 塘中竹段微微起伏、缓缓漂移（竹料粒子）
    for (const b of pondBamboo) {
      b.mesh.position.x = b.baseX + Math.sin(time * 0.24 + b.phase) * 0.05;
      b.mesh.position.y = b.baseY + Math.sin(time * 0.8 + b.phase) * 0.012;
      b.mesh.position.z = b.baseZ + Math.cos(time * 0.2 + b.phase) * 0.04;
    }

    // 竹枧落水珠
    for (const m of pondDrops) {
      const t = (time * 1.15 + m.userData.phase) % 1;
      m.position.set(
        m.userData.x,
        m.userData.y0 - t * (m.userData.y0 - pond.waterY),
        m.userData.z,
      );
    }

    // 蒸汽
    for (const m of steamParticles) {
      const t = (time * 0.22 + m.userData.phase) % 1;
      m.position.set(
        m.userData.baseX + Math.sin(t * 7 + m.userData.phase * 20) * 0.16,
        1.65 + t * 1.15,
        m.userData.baseZ + Math.cos(t * 5 + m.userData.phase * 14) * 0.13,
      );
      const s = 0.55 + t * 1.15;
      m.scale.set(s, s, s);
    }

    // 纸浆槽里的浆团
    for (const m of pulpLumps) {
      m.position.y = pulp.h - 0.06 + Math.sin(time * 1.3 + m.userData.phase) * 0.012;
    }

    // 舂臼：臼杵上下
    if (pestleG) {
      pestleG.position.y = 0.38 + Math.abs(Math.sin(sim.theta * 1.5)) * 0.14;
      pestleG.rotation.z = Math.sin(sim.theta * 1.5) * 0.04;
    }

    // 抄纸帘：根据 theta 相位升降；每转一圈 = 一张
    const phase = sim.theta / TAU;
    const lift = smooth(0.08, 0.36, phase) * (1 - smooth(0.78, 0.97, phase));
    screenG.position.y = L.screen.yLow + (L.screen.yHigh - L.screen.yLow) * lift;
    screenG.rotation.x = -0.14 * lift;
    screenSheet.visible = lift > 0.72 && phase > 0.3 && phase < 0.87;

    // 帘上滴水
    for (const m of screenDrips) {
      const on = lift > 0.35;
      m.visible = on;
      if (on) {
        const t = (time * 1.1 + m.userData.phase) % 1;
        m.position.set(
          m.userData.x,
          m.userData.y0 - t * (m.userData.y0 - (sv.h - 0.08)),
          m.userData.z,
        );
      }
    }

    // 新纸：sim.sheetCount 每增加 1，压榨垛加一层、焙墙添一张
    let delta = sim.sheetCount - lastSheetCount;
    if (delta < 0) delta = 0;
    if (delta > 0) {
      lastSheetCount = sim.sheetCount;
      for (let k = 0; k < Math.min(delta, 16); k++) {
        wetStackCount = Math.min(8, wetStackCount + 1);
        if (sim.p.fire && wallCount < wallPapers.length) {
          const paper = wallPapers[wallCount];
          paper.visible = true;
          paper.userData.born = sim.sheetCount;
          wallCount++;
        }
      }
    }

    // 焙墙纸页：新贴的湿润，过几轮变干
    for (let i = 0; i < wallPapers.length; i++) {
      const m = wallPapers[i];
      m.visible = i < wallCount;
      if (m.visible) {
        const age = sim.sheetCount - (m.userData.born || 0);
        m.material = (sim.p.fire && age <= 2) ? MAT.wetPaper : MAT.paper;
      }
    }

    // 压榨垛
    const stackH = wetStackCount * 0.016 * (d.grammage / CONST.sheet.refGrammage);
    stackBlock.visible = wetStackCount > 0;
    stackBlock.scale.y = Math.max(0.001, stackH);
    stackBlock.position.y = 0.13 + stackH / 2;

    // 压榨：垛满 8 张，压板下压再抬起
    if (!pressActive && wetStackCount >= 8) {
      pressActive = true;
      pressPhase = 0;
    }
    let plateY = 1.08;
    if (pressActive) {
      pressPhase += dt / 1.5;
      const k = Math.min(1, pressPhase);
      const down = Math.sin(k * Math.PI);
      const lowY = 0.17 + stackH + 0.05;
      plateY = 1.08 - (1.08 - lowY) * down;
      if (k >= 1) {
        pressActive = false;
        wetStackCount = 0;
      }
    }
    pressPlate.position.y = plateY;
    v3a.set(pr.x, plateY + 0.045, pr.z);
    v3b.set(pr.x, 1.2, pr.z);
    setBar(pressScrew, v3a, v3b);

    // 焙火
    const fireOn = !!sim.p.fire;
    fireLight.intensity = fireOn ? 1.35 + 0.35 * Math.sin(time * 8) : 0;
    for (let i = 0; i < fireFlames.length; i++) {
      const f = fireFlames[i];
      f.visible = fireOn;
      if (fireOn) {
        const k = 0.75 + 0.35 * Math.abs(Math.sin(time * 5.5 + i * 1.7));
        f.scale.y = k;
        f.position.y = f.userData.baseY + 0.03 * Math.sin(time * 7 + i);
      }
    }
    vatLight.intensity = 0.55 + 0.25 * Math.sin(time * 6.5);

    // 石灰开关
    limeG.visible = !!sim.p.lime;

    // 热点：抄纸帘升降时，屏幕上的标签跟着动
    hs.screen.position.y = L.screen.yLow + (L.screen.yHigh - L.screen.yLow) * lift + 0.3;
  }

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam(id) {
      if (id === 'lime') limeG.visible = !!sim.p.lime;
      // fire / dips / cookDays 由 update 每帧读取 sim.p 与 derive 结果
    },
  };
}
