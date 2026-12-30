/**
 * 朱（朱砂）三维场景
 *
 * 坐标：X 自左向右为工艺链（矿脉/矿石堆 → 铁碾槽 → 水飞缸 → 澄浸别缸 →
 * 成朱），Y 向上，Z 为横向；银朱支线在右后侧。
 *
 * 几何自洽：
 *   · 矿堆、碾槽、碾轮、水飞缸、澄浸缸、收粉台、银朱罐的位置与尺寸
 *     全部来自 CONST.layout；
 *   · 碾轮来回滚动、搅拌桨、滴水管、倒水弧线与粒子由 sim.theta/time 驱动；
 *   · 滤掉的是「细度—纯度—产量」的读数，画面只是把它们摆出来。
 *
 * 粒子：碾槽朱砂尘、水飞缸悬浮颗粒、澄浸缸细粒、竹管水滴、银朱罐蒸气。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture,
  box, cyl, makeCanvas,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const Y_AXIS = new THREE.Vector3(0, 1, 0);

/** 把高度为 1 的杆件摆到两点之间。 */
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

/** 圆形点粒子贴图。 */
function dotTexture() {
  const c = makeCanvas(64);
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.75)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 朱粉颗粒贴图（红底 + 深浅斑点）。 */
function pigmentTexture() {
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  g.fillStyle = '#b3261e';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const v = 0.55 + Math.random() * 0.7;
    g.fillStyle = `rgb(${Math.round(172 * v)},${Math.round(42 * v)},${Math.round(30 * v)})`;
    g.globalAlpha = 0.05 + Math.random() * 0.28;
    const r = Math.random() * 2.4 + 0.3;
    g.beginPath();
    g.arc(Math.random() * 256, Math.random() * 256, r, 0, TAU);
    g.fill();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 朱砂悬浊液贴图（红褐底 + 流纹）。 */
function suspensionTexture() {
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  g.fillStyle = '#7e3329';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 130; i++) {
    g.strokeStyle = i % 3 === 0 ? 'rgba(214,112,88,0.12)' : 'rgba(58,18,14,0.10)';
    g.lineWidth = 0.7 + Math.random() * 2.4;
    g.beginPath();
    const x0 = Math.random() * 256;
    g.moveTo(x0, 0);
    for (let y = 0; y <= 256; y += 12) {
      g.lineTo(x0 + Math.sin(y * 0.045 + i) * 11, y);
    }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1.3, 1.3);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 纸面贴图（米色底 + 纤维）。 */
function paperTexture() {
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  g.fillStyle = '#e8dcc0';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 700; i++) {
    g.strokeStyle = i % 2 ? 'rgba(170,150,110,0.18)' : 'rgba(255,250,235,0.35)';
    g.lineWidth = 0.4 + Math.random();
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (Math.random() - 0.5) * 28, y + (Math.random() - 0.5) * 10);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const C = CONST;
  const L = C.layout;
  const rnd = seeded(1637);
  const prnd = seeded(2024);

  /* ================= 贴图与材质 ================= */

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texBamboo = woodTexture('#b89a52', '#8a7038');
  const texStone = stoneTexture();
  const texStoneDark = stoneTexture('#77726a', '#4c4842');
  const texClay = stoneTexture('#8a6248', '#5a3d2b');
  const texGround = groundTexture();
  const texDot = dotTexture();
  const texPigment = pigmentTexture();
  const texSusp = suspensionTexture();
  const texPaper = paperTexture();

  const MAT = {
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    woodDS: new THREE.MeshStandardMaterial({
      map: texWoodDark, roughness: 0.9, metalness: 0.02, side: THREE.DoubleSide,
    }),
    bamboo: new THREE.MeshStandardMaterial({ map: texBamboo, roughness: 0.8, metalness: 0.02 }),
    rope: new THREE.MeshStandardMaterial({ color: 0xb49a6a, roughness: 0.96, metalness: 0 }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.94, metalness: 0 }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStoneDark, roughness: 0.95, metalness: 0 }),
    rock: new THREE.MeshStandardMaterial({ map: texStone, color: 0x9b9488, roughness: 0.98 }),
    cliff: new THREE.MeshStandardMaterial({ map: texStone, color: 0x6f6a60, roughness: 1 }),
    clay: new THREE.MeshStandardMaterial({
      map: texClay, color: 0xb07a58, roughness: 0.9, metalness: 0.02, side: THREE.DoubleSide,
    }),
    clayDark: new THREE.MeshStandardMaterial({
      map: texClay, color: 0x86563c, roughness: 0.92, metalness: 0.02, side: THREE.DoubleSide,
    }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.55, metalness: 0.75 }),
    ore: new THREE.MeshStandardMaterial({ map: texStone, color: 0x6d3528, roughness: 0.98 }),
    cinnabar: new THREE.MeshStandardMaterial({ color: 0xa52a1e, roughness: 0.85 }),
    pigment: new THREE.MeshStandardMaterial({ color: 0xb3261e, roughness: 0.92 }),
    pigmentPile: new THREE.MeshStandardMaterial({ map: texPigment, roughness: 0.95 }),
    pigmentPileDry: new THREE.MeshStandardMaterial({
      map: texPigment, color: 0x9a8a78, roughness: 1,
    }),
    sediment: new THREE.MeshStandardMaterial({ color: 0x7a1f18, roughness: 1 }),
    suspension: new THREE.MeshStandardMaterial({
      map: texSusp, transparent: true, opacity: 0.78, roughness: 0.2,
      side: THREE.DoubleSide, depthWrite: false,
    }),
    suspensionFine: new THREE.MeshStandardMaterial({
      map: texSusp, color: 0xffb0a0, transparent: true, opacity: 0.86,
      roughness: 0.2, side: THREE.DoubleSide, depthWrite: false,
    }),
    paper: new THREE.MeshStandardMaterial({
      map: texPaper, roughness: 0.95, metalness: 0, side: THREE.DoubleSide,
    }),
    white: new THREE.MeshStandardMaterial({ color: 0xe8e0ce, roughness: 0.75 }),
    mercury: new THREE.MeshStandardMaterial({ color: 0xc7c7cc, roughness: 0.12, metalness: 0.95 }),
    sulfur: new THREE.MeshStandardMaterial({ color: 0xd8b53c, roughness: 0.9 }),
    fire: new THREE.MeshBasicMaterial({ color: 0xff7a2a }),
    ember: new THREE.MeshBasicMaterial({ color: 0xffb04a }),
    glow: new THREE.MeshBasicMaterial({
      color: 0xff5a3a, transparent: true, opacity: 0.25, depthWrite: false,
    }),
    dark: new THREE.MeshStandardMaterial({ color: 0x15110f, roughness: 1 }),
    mineDark: new THREE.MeshBasicMaterial({ color: 0x0c0a09 }),
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1 }),
    hotspot: new THREE.MeshBasicMaterial({
      color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false,
    }),
  };

  const clipMats = [];
  const reg = (m) => { if (m && !clipMats.includes(m)) clipMats.push(m); return m; };
  for (const k of [
    'wood', 'woodDark', 'woodDS', 'bamboo', 'rope', 'stone', 'stoneDark', 'rock',
    'cliff', 'clay', 'clayDark', 'iron', 'ore', 'cinnabar', 'pigment',
    'pigmentPile', 'pigmentPileDry', 'sediment', 'suspension', 'suspensionFine',
    'paper', 'white', 'mercury', 'sulfur', 'fire', 'ember', 'glow', 'dark',
  ]) reg(MAT[k]);

  /* ================= 小工具 ================= */

  function add(parent, geo, mat, x = 0, y = 0, z = 0, solid = true) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (solid) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
    parent.add(m);
    return m;
  }

  function bar(parent, mat, a, b, r = 0.04) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 8), mat);
    setBar(m, new THREE.Vector3(...a), new THREE.Vector3(...b));
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  /* ================= 地面 ================= */

  {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(44, 28), MAT.ground);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    ground.receiveShadow = true;
    root.add(ground);
  }

  /* ================= 后景竹篱 ================= */

  {
    const F = L.fence;
    const postGeo = new THREE.CylinderGeometry(0.035, 0.045, 0.95, 5);
    const fence = new THREE.InstancedMesh(postGeo, MAT.bamboo, F.n);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < F.n; i++) {
      const x = F.x0 + ((F.x1 - F.x0) * i) / (F.n - 1);
      m4.makeTranslation(x, 0.47, F.z);
      fence.setMatrixAt(i, m4);
    }
    fence.instanceMatrix.needsUpdate = true;
    fence.castShadow = true;
    root.add(fence);
    for (const y of [0.42, 0.76]) {
      add(root, box(F.x1 - F.x0, 0.05, 0.05), MAT.bamboo, (F.x0 + F.x1) / 2, y, F.z);
    }
  }

  /* ================= 矿脉、矿洞与矿堆 ================= */

  const cliffGroup = new THREE.Group();
  root.add(cliffGroup);
  {
    const rockGeo = new THREE.IcosahedronGeometry(1, 0);
    const rocks = [
      [-0.2, 0.90, 0.0, 1.55, 1.25, 1.25],
      [-1.65, 0.75, 0.15, 1.25, 1.00, 1.15],
      [1.40, 0.80, 0.05, 1.35, 1.10, 1.20],
      [-0.70, 1.85, 0.0, 1.15, 0.95, 0.95],
      [0.85, 1.95, 0.0, 1.05, 0.90, 0.95],
      [-2.30, 0.45, 0.10, 0.90, 0.70, 0.80],
      [2.00, 0.50, 0.10, 0.90, 0.75, 0.85],
    ];
    for (const [dx, y, dz, sx, sy, sz] of rocks) {
      const m = add(
        cliffGroup, rockGeo, MAT.cliff,
        L.cliff.x + dx, y, L.cliff.z + dz,
      );
      m.scale.set(sx, sy, sz);
      m.rotation.set((rnd() - 0.5) * 0.35, (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.35);
    }

    // 岩壁上的朱红矿脉
    const veinGeo = box(0.055, 1, 0.035);
    for (let i = 0; i < 9; i++) {
      const v = add(
        cliffGroup, veinGeo, MAT.cinnabar,
        L.cliff.x + (rnd() - 0.5) * 4.2,
        0.65 + rnd() * 2.05,
        L.cliff.z + 1.26 + rnd() * 0.08,
      );
      v.scale.y = 0.35 + rnd() * 0.85;
      v.rotation.z = (rnd() - 0.5) * 0.9;
    }

    // 矿洞：暗口 + 木框
    const MINE = L.mine;
    const mineGroup = new THREE.Group();
    mineGroup.position.set(MINE.x, 0, MINE.z);
    root.add(mineGroup);
    add(mineGroup, box(MINE.w, MINE.h, 0.16), MAT.mineDark, 0, MINE.y, 0, false);
    const postH = MINE.h + 0.16;
    add(mineGroup, box(0.12, postH, 0.12), MAT.woodDark, -MINE.w / 2, postH / 2, 0.12);
    add(mineGroup, box(0.12, postH, 0.12), MAT.woodDark, MINE.w / 2, postH / 2, 0.12);
    add(mineGroup, box(MINE.w + 0.30, 0.14, 0.14), MAT.woodDark, 0, postH + 0.02, 0.12);

    // 远处散石
    const bgGeo = new THREE.IcosahedronGeometry(1, 0);
    const bg = new THREE.InstancedMesh(bgGeo, MAT.rock, 14);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < 14; i++) {
      const s = 0.18 + rnd() * 0.4;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3);
      q.setFromEuler(e);
      v.set(-6.0 + rnd() * 12.5, s * 0.45, -2.0 - rnd() * 1.1);
      sc.set(s, s * (0.5 + rnd() * 0.4), s);
      m4.compose(v, q, sc);
      bg.setMatrixAt(i, m4);
    }
    bg.instanceMatrix.needsUpdate = true;
    bg.castShadow = true;
    bg.receiveShadow = true;
    root.add(bg);
  }

  // 矿石堆（次砂）
  const O = L.orePile;
  {
    const mound = add(
      root,
      new THREE.SphereGeometry(1, 22, 8, 0, TAU, 0, Math.PI / 2),
      MAT.ore, O.x, 0.02, O.z,
    );
    mound.scale.set(O.r, O.h, O.r);

    const chunkGeo = new THREE.IcosahedronGeometry(1, 0);
    const scatter = (mat, count) => {
      const inst = new THREE.InstancedMesh(chunkGeo, mat, count);
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      const v = new THREE.Vector3();
      const sc = new THREE.Vector3();
      for (let i = 0; i < count; i++) {
        const ang = rnd() * TAU;
        const rad = Math.sqrt(rnd()) * O.r * 0.92;
        const dome = Math.sqrt(Math.max(0, 1 - (rad / O.r) ** 2));
        const s = 0.05 + rnd() * 0.11;
        e.set(rnd() * 3, rnd() * 3, rnd() * 3);
        q.setFromEuler(e);
        v.set(O.x + Math.cos(ang) * rad, 0.06 + dome * O.h * 0.78 + rnd() * 0.10, O.z + Math.sin(ang) * rad);
        sc.set(s, s * (0.6 + rnd() * 0.5), s);
        m4.compose(v, q, sc);
        inst.setMatrixAt(i, m4);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.castShadow = true;
      inst.receiveShadow = true;
      root.add(inst);
      return inst;
    };
    scatter(MAT.ore, 22);
    scatter(MAT.cinnabar, 26);
  }

  /* ================= 巨铁碾槽与碾轮 ================= */

  const T = L.trough;
  {
    add(root, box(T.length + 0.6, T.plinthH, T.width + 0.45), MAT.stone, T.x, T.plinthH / 2, T.z);
    add(root, box(T.length, 0.12, T.width), MAT.iron, T.x, T.plinthH + 0.06, T.z);
    const wallY = T.baseTop + T.wallH / 2;
    add(root, box(T.length, T.wallH, 0.08), MAT.iron, T.x, wallY, T.z - T.width / 2 + 0.04);
    add(root, box(T.length, T.wallH, 0.08), MAT.iron, T.x, wallY, T.z + T.width / 2 - 0.04);
    add(root, box(0.08, T.wallH, T.width), MAT.iron, T.x - T.length / 2 + 0.04, wallY, T.z);
    add(root, box(0.08, T.wallH, T.width), MAT.iron, T.x + T.length / 2 - 0.04, wallY, T.z);
  }

  const roller = new THREE.Group();
  const wheelSpin = new THREE.Group();
  let rollerHotspot = null;
  {
    const R = L.roller;
    roller.position.set(T.x, T.baseTop + R.r, T.z);
    root.add(roller);
    roller.add(wheelSpin);

    const wheel = new THREE.Mesh(
      new THREE.CylinderGeometry(R.r, R.r, R.thickness, 24),
      MAT.iron,
    );
    wheel.rotation.x = Math.PI / 2;
    wheel.castShadow = true;
    wheel.receiveShadow = true;
    wheelSpin.add(wheel);

    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.10, 0.10, R.thickness + 0.10, 12),
      MAT.iron,
    );
    hub.rotation.x = Math.PI / 2;
    hub.castShadow = true;
    wheelSpin.add(hub);

    const axle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, T.width + 0.55, 10),
      MAT.woodDark,
    );
    axle.rotation.x = Math.PI / 2;
    axle.castShadow = true;
    roller.add(axle);

    const postH = 1.00;
    for (const dz of [-1, 1]) {
      add(
        roller, box(0.08, postH, 0.08), MAT.woodDark,
        0, -0.03, dz * (T.width / 2 + 0.18),
      );
    }
    add(roller, box(0.09, 0.09, T.width + 0.55), MAT.woodDark, 0, 0.47, 0);
  }

  /* ================= 水飞缸 ================= */

  const V = L.bigVat;
  const bigVatGroup = new THREE.Group();
  bigVatGroup.position.set(V.x, 0, V.z);
  root.add(bigVatGroup);
  const bigWaterGroup = new THREE.Group();
  let bigStir = null;
  {
    const wall = add(
      bigVatGroup,
      new THREE.CylinderGeometry(V.rTop, V.rBottom, V.h, 32, 1, true),
      MAT.clay, 0, V.baseY + V.h / 2, 0,
    );
    wall.castShadow = true;

    const bottom = add(
      bigVatGroup, new THREE.CircleGeometry(V.rBottom * 0.95, 32),
      MAT.clay, 0, V.baseY + 0.005, 0, false,
    );
    bottom.rotation.x = -Math.PI / 2;
    bottom.receiveShadow = true;

    const rim = add(
      bigVatGroup, new THREE.TorusGeometry(V.rTop, 0.07, 8, 40),
      MAT.clayDark, 0, V.baseY + V.h, 0,
    );
    rim.rotation.x = Math.PI / 2;

    for (const f of [0.35, 0.68]) {
      const y = V.baseY + V.h * f;
      const rr = V.rBottom + (V.rTop - V.rBottom) * f;
      const hoop = add(
        bigVatGroup, new THREE.TorusGeometry(rr, 0.025, 6, 32),
        MAT.rope, 0, y, 0, false,
      );
      hoop.rotation.x = Math.PI / 2;
    }

    // 水 + 朱砂悬浊 + 底部沉料
    bigVatGroup.add(bigWaterGroup);
    const waterBottom = V.baseY + 0.14;
    const waterH = V.waterY - waterBottom;
    add(
      bigWaterGroup,
      new THREE.CylinderGeometry(V.rTop * 0.90, V.rBottom * 0.90, waterH, 32, 1, true),
      MAT.suspension, 0, waterBottom + waterH / 2, 0, false,
    );
    const top = add(
      bigWaterGroup, new THREE.CircleGeometry(V.rTop * 0.90, 32),
      MAT.suspension, 0, V.waterY, 0, false,
    );
    top.rotation.x = -Math.PI / 2;
    add(
      bigWaterGroup,
      new THREE.CylinderGeometry(V.rBottom * 0.90, V.rBottom * 0.90, 0.12, 28),
      MAT.sediment, 0, V.baseY + 0.08, 0, false,
    );

    bigStir = new THREE.Group();
    bigStir.position.set(V.x, 0, V.z);
    root.add(bigStir);
    add(bigStir, cyl(0.035, 0.035, 1.15, 8), MAT.woodDark, 0, 0.95, 0);
    add(bigStir, box(0.70, 0.06, 0.10), MAT.wood, 0, 0.48, 0);
    add(bigStir, box(0.10, 0.06, 0.70), MAT.wood, 0, 0.48, 0);
    add(bigStir, box(0.50, 0.05, 0.06), MAT.woodDark, 0, 1.52, 0);
  }

  /* ================= 注水管 ================= */

  const WP = L.waterPipe;
  {
    add(root, box(0.10, WP.standH, 0.10), MAT.woodDark, WP.standX, WP.standH / 2, WP.standZ);
    add(
      root, box(0.92, 0.07, 0.07), MAT.woodDark,
      WP.standX + 0.28, WP.standH - 0.10, WP.standZ,
    );
    bar(root, MAT.bamboo, WP.from, WP.to, 0.045);
    // 竹管末端的小箍
    const joint = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.12, 10),
      MAT.bamboo,
    );
    joint.position.set(WP.tip[0], WP.tip[1], WP.tip[2]);
    joint.rotation.z = Math.PI / 2 - 0.5;
    joint.castShadow = true;
    root.add(joint);
  }

  /* ================= 倒水弧线与舀勺 ================= */

  const pourGroup = new THREE.Group();
  root.add(pourGroup);
  {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(...L.pour.from),
      new THREE.Vector3(...L.pour.ctrl),
      new THREE.Vector3(...L.pour.to),
    );
    const stream = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 28, 0.040, 7, false),
      MAT.suspensionFine,
    );
    stream.receiveShadow = false;
    pourGroup.add(stream);

    const ladle = new THREE.Group();
    ladle.position.set(...L.pour.from);
    pourGroup.add(ladle);
    const bowl = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 14, 8, 0, TAU, Math.PI / 2, Math.PI / 2),
      MAT.clay,
    );
    bowl.castShadow = true;
    ladle.add(bowl);
    add(ladle, box(0.52, 0.035, 0.035), MAT.woodDark, -0.24, 0.06, 0);
    ladle.rotation.z = -0.18;
  }

  /* ================= 澄浸别缸 ================= */

  const V2 = L.smallVat;
  const smallVatGroup = new THREE.Group();
  smallVatGroup.position.set(V2.x, 0, V2.z);
  root.add(smallVatGroup);
  const smallWaterGroup = new THREE.Group();
  {
    add(
      smallVatGroup,
      new THREE.CylinderGeometry(V2.rTop, V2.rBottom, V2.h, 28, 1, true),
      MAT.clay, 0, V2.baseY + V2.h / 2, 0,
    );
    const bottom = add(
      smallVatGroup, new THREE.CircleGeometry(V2.rBottom * 0.95, 28),
      MAT.clay, 0, V2.baseY + 0.005, 0, false,
    );
    bottom.rotation.x = -Math.PI / 2;
    bottom.receiveShadow = true;
    const rim = add(
      smallVatGroup, new THREE.TorusGeometry(V2.rTop, 0.055, 8, 32),
      MAT.clayDark, 0, V2.baseY + V2.h, 0,
    );
    rim.rotation.x = Math.PI / 2;

    smallVatGroup.add(smallWaterGroup);
    const waterBottom = V2.baseY + 0.12;
    const waterH = Math.max(0.08, V2.waterY - waterBottom);
    add(
      smallWaterGroup,
      new THREE.CylinderGeometry(V2.rTop * 0.90, V2.rBottom * 0.90, waterH, 28, 1, true),
      MAT.suspensionFine, 0, waterBottom + waterH / 2, 0, false,
    );
    const top = add(
      smallWaterGroup, new THREE.CircleGeometry(V2.rTop * 0.90, 28),
      MAT.suspensionFine, 0, V2.waterY, 0, false,
    );
    top.rotation.x = -Math.PI / 2;
    add(
      smallWaterGroup,
      new THREE.CylinderGeometry(V2.rBottom * 0.90, V2.rBottom * 0.90, 0.09, 24),
      MAT.sediment, 0, V2.baseY + 0.06, 0, false,
    );
  }

  /* ================= 头朱（沉料）木盘 ================= */

  const H = L.headTray;
  let headPile = null;
  {
    add(root, box(H.w, 0.06, H.d), MAT.wood, H.x, H.trayTop - 0.03, H.z);
    add(root, box(H.w, 0.10, 0.05), MAT.woodDark, H.x, H.trayTop + 0.02, H.z - H.d / 2 + 0.025);
    add(root, box(H.w, 0.10, 0.05), MAT.woodDark, H.x, H.trayTop + 0.02, H.z + H.d / 2 - 0.025);
    add(root, box(0.05, 0.10, H.d), MAT.woodDark, H.x - H.w / 2 + 0.025, H.trayTop + 0.02, H.z);
    add(root, box(0.05, 0.10, H.d), MAT.woodDark, H.x + H.w / 2 - 0.025, H.trayTop + 0.02, H.z);

    headPile = new THREE.Group();
    headPile.position.set(H.x, H.trayTop, H.z);
    root.add(headPile);
    const mound = new THREE.Mesh(
      new THREE.ConeGeometry(0.30, 0.20, 20),
      MAT.sediment,
    );
    mound.position.y = 0.10;
    mound.castShadow = true;
    headPile.add(mound);
  }

  /* ================= 成朱台 ================= */

  const P = L.pigmentTray;
  let pigmentPile = null;
  let pigmentCone = null;
  {
    for (const [dx, dz] of [[-0.65, -0.45], [0.65, -0.45], [-0.65, 0.45], [0.65, 0.45]]) {
      add(root, box(0.08, 0.33, 0.08), MAT.woodDark, P.x + dx, 0.165, P.z + dz);
    }
    add(root, box(1.65, 0.06, 1.25), MAT.wood, P.x, 0.33, P.z);

    const trayTop = P.trayTop + 0.06;
    add(root, cyl(P.r * 0.82, P.r * 0.82, 0.06, 32), MAT.bamboo, P.x, P.trayTop + 0.03, P.z);
    const rim = add(
      root, new THREE.TorusGeometry(P.r * 0.82, 0.035, 6, 40),
      MAT.bamboo, P.x, trayTop, P.z, false,
    );
    rim.rotation.x = Math.PI / 2;

    pigmentPile = new THREE.Group();
    pigmentPile.position.set(P.x, trayTop, P.z);
    root.add(pigmentPile);
    pigmentCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.62, 0.34, 28),
      MAT.pigmentPile,
    );
    pigmentCone.position.y = 0.17;
    pigmentCone.castShadow = true;
    pigmentPile.add(pigmentCone);

    // 胶成条块（原文「文房胶成条块」）
    const stickGeo = box(0.28, 0.055, 0.085);
    const sticks = [
      [0.52, 0.44, 0.18, 0.35],
      [0.58, 0.46, -0.30, -0.42],
      [-0.58, 0.42, 0.28, 0.64],
      [-0.50, 0.45, -0.34, -0.22],
    ];
    for (const [dx, y, dz, ry] of sticks) {
      const s = add(root, stickGeo, MAT.pigment, P.x + dx, y, P.z + dz);
      s.rotation.y = ry;
    }

    // 一张试色纸与朱色试样
    const paper = add(
      root, box(0.72, 0.012, 0.46), MAT.paper,
      P.x + 0.22, trayTop + 0.010, P.z + 0.68, false,
    );
    paper.rotation.y = 0.10;
    const swatch = add(
      root, box(0.32, 0.008, 0.20), MAT.pigment,
      P.x + 0.18, trayTop + 0.022, P.z + 0.66, false,
    );
    swatch.rotation.y = 0.16;

    // 一支笔
    const brush = new THREE.Group();
    brush.position.set(P.x + 0.68, trayTop + 0.05, P.z - 0.50);
    root.add(brush);
    add(brush, cyl(0.012, 0.012, 0.46, 8), MAT.bamboo, 0, 0, 0);
    add(brush, new THREE.ConeGeometry(0.025, 0.11, 8), MAT.dark, 0, -0.285, 0);
    brush.rotation.z = 1.15;
  }

  /* ================= 银朱支线 ================= */

  const S = L.silver;
  const silverGroup = new THREE.Group();
  silverGroup.position.set(S.x, 0, S.z);
  root.add(silverGroup);
  let silverFire = null;
  let silverPile = null;
  {
    // 三钉鼎足
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * TAU + 0.5;
      add(
        silverGroup, cyl(0.028, 0.028, 0.12, 6), MAT.iron,
        Math.cos(ang) * 0.27, 0.06, Math.sin(ang) * 0.27,
      );
    }

    // 泥罐
    add(
      silverGroup,
      new THREE.CylinderGeometry(S.potR, S.potR * 0.76, S.potH, 22, 1, true),
      MAT.clay, 0, 0.10 + S.potH / 2, 0,
    );
    const bottom = add(
      silverGroup, new THREE.CircleGeometry(S.potR * 0.78, 22),
      MAT.clay, 0, 0.10, 0, false,
    );
    bottom.rotation.x = -Math.PI / 2;
    // 铁盏、铁尺
    add(
      silverGroup, cyl(S.lidR, S.lidR, 0.055, 24), MAT.iron,
      0, 0.10 + S.potH + 0.03, 0,
    );
    add(
      silverGroup, box(0.62, 0.045, 0.075), MAT.iron,
      0, 0.10 + S.potH + 0.08, 0,
    );
    // 罐口一圈盐泥
    const seal = add(
      silverGroup, new THREE.TorusGeometry(S.potR * 0.96, 0.035, 6, 28),
      MAT.clayDark, 0, 0.10 + S.potH - 0.02, 0, false,
    );
    seal.rotation.x = Math.PI / 2;

    // 罐下火
    silverFire = new THREE.Group();
    silverGroup.add(silverFire);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * TAU;
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.075, 0.16 + (i % 2) * 0.06, 7),
        i % 2 ? MAT.ember : MAT.fire,
      );
      flame.position.set(Math.cos(ang) * 0.36, 0.06, Math.sin(ang) * 0.36);
      silverFire.add(flame);
    }

    // 水银小罐与石亭脂
    const mercuryJar = new THREE.Group();
    mercuryJar.position.set(-0.82, 0, 0.30);
    silverGroup.add(mercuryJar);
    add(mercuryJar, cyl(0.14, 0.11, 0.30, 14), MAT.clay, 0, 0.15, 0);
    for (let i = 0; i < 3; i++) {
      const drop = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 12, 8),
        MAT.mercury,
      );
      drop.position.set((i - 1) * 0.055, 0.32 + (i % 2) * 0.025, (i % 2 ? 1 : -1) * 0.03);
      mercuryJar.add(drop);
    }
    add(
      silverGroup, new THREE.ConeGeometry(0.15, 0.16, 14), MAT.sulfur,
      -0.82, 0.08, -0.38,
    );

    // 小碟里的银朱
    const dish = add(
      root, cyl(0.28, 0.24, 0.06, 18), MAT.white,
      S.trayX, 0.12, S.trayZ,
    );
    dish.castShadow = true;
    silverPile = new THREE.Group();
    silverPile.position.set(S.trayX, 0.15, S.trayZ);
    root.add(silverPile);
    const pile = new THREE.Mesh(
      new THREE.ConeGeometry(0.20, 0.16, 18),
      MAT.pigment,
    );
    pile.position.y = 0.08;
    pile.castShadow = true;
    silverPile.add(pile);
  }

  /* ================= 粒子 ================= */

  function makePoints(n, color, size, opacity) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color, size, map: texDot, transparent: true, opacity,
      depthWrite: false, sizeAttenuation: true, alphaTest: 0.01,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    root.add(pts);
    return { geo, pos, mat, pts };
  }

  const dustP = makePoints(120, 0x8a3a2a, 0.032, 0.42);
  const suspP = makePoints(180, 0xd05a48, 0.036, 0.80);
  const settleP = makePoints(110, 0xc24a3a, 0.032, 0.72);
  const dropP = makePoints(64, 0x9fc4cf, 0.050, 0.80);
  const vaporP = makePoints(86, 0xffb08a, 0.080, 0.34);

  const dustStates = [];
  for (let i = 0; i < 120; i++) {
    dustStates.push({
      x: T.x + (prnd() - 0.5) * 2.8,
      y: 0.45 + prnd() * 0.85,
      z: T.z + (prnd() - 0.5) * 0.75,
      phase: prnd() * TAU,
      amp: 0.03 + prnd() * 0.07,
    });
  }
  const suspStates = [];
  for (let i = 0; i < 180; i++) {
    suspStates.push({
      angle: prnd() * TAU,
      r: 0.18 + prnd() * 0.62,
      y: 0.20 + prnd() * 0.64,
      speed: 0.10 + prnd() * 0.30,
      phase: prnd() * TAU,
    });
  }
  const settleStates = [];
  for (let i = 0; i < 110; i++) {
    settleStates.push({
      angle: prnd() * TAU,
      r: 0.08 + prnd() * 0.44,
      y: 0.16 + prnd() * 0.39,
      speed: 0.08 + prnd() * 0.24,
      phase: prnd() * TAU,
    });
  }
  const dropStates = [];
  for (let i = 0; i < 64; i++) {
    dropStates.push({
      u: prnd(),
      jx: (prnd() - 0.5) * 0.045,
      jz: (prnd() - 0.5) * 0.045,
      speed: 0.55 + prnd() * 0.35,
    });
  }
  const vaporStates = [];
  for (let i = 0; i < 86; i++) {
    vaporStates.push({
      u: prnd(),
      r: 0.07 + prnd() * 0.20,
      angle: prnd() * TAU,
      speed: 0.18 + prnd() * 0.18,
    });
  }

  /* ================= 热点 ================= */

  const hotspotGeo = new THREE.SphereGeometry(0.06, 16, 12);
  const hotspots = [];
  function addHotspot(id) {
    const pos = L.hotspot[id];
    const m = new THREE.Mesh(hotspotGeo, MAT.hotspot);
    m.position.set(pos[0], pos[1], pos[2]);
    m.renderOrder = 999;
    m.userData.hotspot = id;
    root.add(m);
    hotspots.push(m);
    return m;
  }
  const hotspotRefs = {};
  for (const id of ['ore', 'vein', 'trough', 'roller', 'vat', 'fine', 'settle', 'head', 'pigment', 'silver']) {
    hotspotRefs[id] = addHotspot(id);
  }
  rollerHotspot = hotspotRefs.roller;

  /* ================= 剖切 ================= */

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.35);
  function setClipping(on, zPos) {
    clipPlane.constant = zPos;
    for (const m of clipMats) {
      m.clippingPlanes = on ? [clipPlane] : null;
      m.clipShadows = on;
      m.needsUpdate = true;
    }
  }

  /* ================= 显示状态 ================= */

  let lastWet = null;
  let lastSilver = null;
  function applyWet(wet) {
    bigWaterGroup.visible = wet;
    smallWaterGroup.visible = wet;
    pourGroup.visible = wet;
    suspP.pts.visible = wet;
    settleP.pts.visible = wet;
    dropP.pts.visible = wet;
    if (headPile) headPile.visible = wet;
    pigmentCone.material = wet ? MAT.pigmentPile : MAT.pigmentPileDry;
  }
  function applySilver(on) {
    silverFire.visible = on;
    silverPile.visible = on;
    vaporP.pts.visible = on;
  }
  applyWet(!!Number(sim.p.wet));
  applySilver(!!Number(sim.p.silver));
  lastWet = !!Number(sim.p.wet);
  lastSilver = !!Number(sim.p.silver);

  function onParam(id, value) {
    if (id === 'wet') {
      applyWet(!!value);
      lastWet = !!value;
    } else if (id === 'silver') {
      applySilver(!!value);
      lastSilver = !!value;
    }
  }

  /* ================= 每帧更新 ================= */

  const waterTip = new THREE.Vector3(...WP.tip);
  const tipY = waterTip.y;
  const silverVaporY = 0.10 + S.potH + 0.12;
  const brightRed = new THREE.Color(0xffd8c8);
  const darkRed = new THREE.Color(0x8a3a2e);

  function update(dt, d) {
    const dd = d || sim.derive();
    const t = sim.time;
    const th = sim.theta;

    const wet = dd.wet != null ? !!dd.wet : !!Number(sim.p.wet);
    const silverOn = dd.silverOn != null ? !!dd.silverOn : !!Number(sim.p.silver);
    if (wet !== lastWet) { applyWet(wet); lastWet = wet; }
    if (silverOn !== lastSilver) { applySilver(silverOn); lastSilver = silverOn; }

    // 碾轮：来回滚动、绕轴旋转
    const rx = T.x + L.roller.amp * Math.sin(th);
    roller.position.x = rx;
    wheelSpin.rotation.z = -(rx - T.x) / L.roller.r;
    if (rollerHotspot) rollerHotspot.position.x = rx;

    // 搅拌桨
    if (bigStir) bigStir.rotation.y = th * 0.62;

    // 成朱堆随日产缩放；朱色随评分变化
    const prod = Number.isFinite(dd.pigmentPerDay) ? dd.pigmentPerDay : 0;
    const ps = clamp(0.55 + 0.32 * Math.sqrt(Math.max(0, prod)), 0.50, 1.35);
    pigmentPile.scale.set(ps, ps, ps);
    if (wet) {
      const q = clamp((dd.colorScore || 0) / 100, 0, 1);
      MAT.pigmentPile.color.copy(darkRed).lerp(brightRed, q);
    }
    if (headPile) {
      const hr = Number.isFinite(dd.headRed) ? dd.headRed : 0;
      const hs = clamp(0.55 + 0.20 * Math.log10(1 + Math.max(0, hr)), 0.50, 1.30);
      headPile.scale.set(hs, hs, hs);
    }

    // 银朱小碟
    if (silverPile) {
      const sr = Number.isFinite(dd.silverRed) ? dd.silverRed : 0;
      const ss = clamp(0.55 + 0.30 * Math.sqrt(Math.max(0, sr)), 0.50, 1.25);
      silverPile.scale.set(ss, ss, ss);
    }

    // 粒子：碾槽尘
    for (let i = 0; i < 120; i++) {
      const st = dustStates[i];
      dustP.pos[i * 3] = st.x + st.amp * Math.sin(t * 0.55 + st.phase);
      dustP.pos[i * 3 + 1] = st.y + 0.50 * st.amp * Math.sin(t * 0.82 + st.phase * 1.3);
      dustP.pos[i * 3 + 2] = st.z + st.amp * Math.cos(t * 0.47 + st.phase * 0.7);
    }
    dustP.geo.attributes.position.needsUpdate = true;

    // 粒子：水飞缸悬浮
    for (let i = 0; i < 180; i++) {
      const st = suspStates[i];
      const ang = st.angle + t * st.speed;
      const rr = st.r + 0.035 * Math.sin(t * 0.6 + st.phase);
      suspP.pos[i * 3] = V.x + Math.cos(ang) * rr;
      suspP.pos[i * 3 + 1] = st.y + 0.025 * Math.sin(t * 0.8 + st.phase);
      suspP.pos[i * 3 + 2] = V.z + Math.sin(ang) * rr;
    }
    suspP.geo.attributes.position.needsUpdate = true;

    // 粒子：澄浸缸细粒
    for (let i = 0; i < 110; i++) {
      const st = settleStates[i];
      const ang = st.angle + t * st.speed;
      const rr = st.r + 0.025 * Math.sin(t * 0.5 + st.phase);
      settleP.pos[i * 3] = V2.x + Math.cos(ang) * rr;
      settleP.pos[i * 3 + 1] = st.y + 0.018 * Math.sin(t * 0.7 + st.phase);
      settleP.pos[i * 3 + 2] = V2.z + Math.sin(ang) * rr;
    }
    settleP.geo.attributes.position.needsUpdate = true;

    // 粒子：竹管水滴
    for (let i = 0; i < 64; i++) {
      const st = dropStates[i];
      st.u += dt * st.speed;
      if (st.u > 1) {
        st.u -= 1;
        st.jx = (prnd() - 0.5) * 0.045;
        st.jz = (prnd() - 0.5) * 0.045;
      }
      dropP.pos[i * 3] = waterTip.x + st.jx;
      dropP.pos[i * 3 + 1] = tipY - st.u * (tipY - V.waterY);
      dropP.pos[i * 3 + 2] = waterTip.z + st.jz;
    }
    dropP.geo.attributes.position.needsUpdate = true;

    // 粒子：银朱罐蒸气
    for (let i = 0; i < 86; i++) {
      const st = vaporStates[i];
      st.u += dt * st.speed;
      if (st.u > 1) {
        st.u -= 1;
        st.angle = prnd() * TAU;
        st.r = 0.07 + prnd() * 0.20;
      }
      const ang = st.angle + st.u * 0.8;
      vaporP.pos[i * 3] = S.x + Math.cos(ang) * st.r;
      vaporP.pos[i * 3 + 1] = silverVaporY + st.u * 1.15;
      vaporP.pos[i * 3 + 2] = S.z + Math.sin(ang) * st.r;
    }
    vaporP.geo.attributes.position.needsUpdate = true;
  }

  return {
    root, hotspots, update, setClipping, onParam,
    // 调试 / 测试用
    roller, bigStir, pigmentPile, pigmentCone, headPile, silverPile,
    particles: {
      dust: dustP.pts, suspension: suspP.pts, settle: settleP.pts,
      drops: dropP.pts, vapor: vaporP.pts,
    },
    groups: { bigWaterGroup, smallWaterGroup, pourGroup, silverFire },
  };
}
