/**
 * 造皮纸三维场景
 *
 * 坐标：X 自左向右为工序方向（皮竹料 → 蒸煮锅 → 沤洗池 → 石臼/打浆 →
 * 抄纸槽与巨帘 → 压榨架 → 焙墙），Y 向上，Z 为横向；焙墙立在后方（−Z），
 * 正面朝 +Z。
 *
 * 几何自洽：纸幅、槽、帘、压榨、焙墙挂点均从 CONST.sheet / CONST.layout 推出。
 * 原料堆由两种 InstancedMesh 组成：楮皮条按 sim.p.bastShare 显示，嫩竹麻显示其余；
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

/** 土砖夹巷的砖纹（程序化）。 */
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
  const C = CONST;

  /* ================= 材质 ================= */

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texBark = woodTexture('#80603f', '#583d27');
  const texBamboo = woodTexture('#b79a52', '#8a7038');
  const texStone = stoneTexture();
  const texStoneDark = stoneTexture('#77726a', '#4c4842');
  const texGround = groundTexture();
  const texBrick = brickTexture();
  const texScreen = screenTexture();

  const MAT = {
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    tub: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02, side: THREE.DoubleSide }),
    bark: new THREE.MeshStandardMaterial({ map: texBark, roughness: 0.92, metalness: 0.01 }),
    bambooSliver: new THREE.MeshStandardMaterial({ map: texBamboo, roughness: 0.82, metalness: 0.02 }),
    bambooCulm: new THREE.MeshStandardMaterial({ map: texBamboo, roughness: 0.82, metalness: 0.02 }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.94, metalness: 0 }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStoneDark, roughness: 0.95, metalness: 0 }),
    brick: new THREE.MeshStandardMaterial({ map: texBrick, roughness: 0.95, metalness: 0 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.55, metalness: 0.75 }),
    ironDs: new THREE.MeshStandardMaterial({
      color: 0x3a3a3e, roughness: 0.55, metalness: 0.75, side: THREE.DoubleSide,
    }),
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
    'wood', 'woodDark', 'tub', 'bark', 'bambooSliver', 'bambooCulm', 'stone', 'stoneDark',
    'brick', 'iron', 'ironDs', 'char', 'paper', 'wetPaper', 'screen', 'pulp', 'pulpLiquid',
    'broth', 'lime', 'fire', 'ember',
  ]) reg(MAT[k]);

  /* ================= 地面 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(38, 24), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  root.add(ground);

  /* ================= 皮竹料堆 ================= */

  const fiberL = L.fiber;
  const fiberTotal = 56;
  let barkMesh;
  let bambooMesh;
  {
    const rnd = seeded(5201);
    const slots = [];
    const maxR = Math.min(fiberL.spreadX, fiberL.spreadZ) / 2;
    for (let i = 0; i < fiberTotal; i++) {
      const r = Math.sqrt(rnd()) * 0.98;
      const ang = rnd() * TAU;
      const x = fiberL.x + Math.cos(ang) * r * maxR * 0.98;
      const z = fiberL.z + Math.sin(ang) * r * maxR * 0.92;
      const y = 0.18 + (1 - r) * 0.62 + (rnd() - 0.5) * 0.12;
      const len = 0.62 + rnd() * 0.62;
      const e = new THREE.Euler(
        (rnd() - 0.5) * 0.36,
        rnd() * TAU,
        (rnd() - 0.5) * 0.36,
      );
      slots.push({
        pos: new THREE.Vector3(x, y, z),
        quat: new THREE.Quaternion().setFromEuler(e),
        scale: new THREE.Vector3(0.8 + rnd() * 0.6, 0.7 + rnd() * 0.6, len),
      });
    }

    const barkGeo = box(0.2, 0.045, 1);
    const bambooGeo = cyl(0.045, 0.055, 1, 6);
    bambooGeo.rotateX(Math.PI / 2); // 让竹段的长度也沿 Z，便于共用槽位
    barkMesh = new THREE.InstancedMesh(barkGeo, MAT.bark, fiberTotal);
    bambooMesh = new THREE.InstancedMesh(bambooGeo, MAT.bambooSliver, fiberTotal);
    barkMesh.castShadow = true; barkMesh.receiveShadow = true;
    bambooMesh.castShadow = true; bambooMesh.receiveShadow = true;

    const m4 = new THREE.Matrix4();
    // 楮皮：槽位 0..k-1；嫩竹麻：槽位反向排列，count 显示剩余的槽位。
    for (let i = 0; i < fiberTotal; i++) {
      const s = slots[i];
      m4.compose(s.pos, s.quat, s.scale);
      barkMesh.setMatrixAt(i, m4);
      const s2 = slots[fiberTotal - 1 - i];
      m4.compose(s2.pos, s2.quat, s2.scale);
      bambooMesh.setMatrixAt(i, m4);
    }
    barkMesh.instanceMatrix.needsUpdate = true;
    bambooMesh.instanceMatrix.needsUpdate = true;
    root.add(barkMesh, bambooMesh);
  }

  // 原料堆旁的一块木托盘，暗示「收料—称料」
  {
    const pallet = new THREE.Mesh(box(1.6, 0.08, 0.75), MAT.woodDark);
    pallet.position.set(fiberL.x + 1.0, 0.05, fiberL.z + 1.35);
    pallet.rotation.y = -0.12;
    pallet.castShadow = true; pallet.receiveShadow = true;
    root.add(pallet);
  }

  /* ================= 蒸煮锅 ================= */

  const pot = L.pot;
  const stove = L.stove;
  let potLight;
  let potEmber;
  const steamParticles = [];
  const potFlames = [];
  {
    const body = new THREE.Mesh(cyl(stove.r, stove.r - 0.12, stove.h, 22), MAT.stone);
    body.position.set(stove.x, stove.h / 2, stove.z);
    body.castShadow = true; body.receiveShadow = true;
    root.add(body);

    // 锅座
    const ring = new THREE.Mesh(cyl(0.66, 0.66, 0.1, 22), MAT.stoneDark);
    ring.position.set(pot.x, 0.54, pot.z);
    ring.castShadow = true;
    root.add(ring);

    // 釜（开口铁锅）
    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(pot.r, pot.r * 0.72, pot.h, 28, 1, true),
      MAT.ironDs,
    );
    shell.position.set(pot.x, pot.baseY + pot.h / 2, pot.z);
    shell.castShadow = true;
    root.add(shell);

    const bottom = new THREE.Mesh(cyl(pot.r * 0.72, pot.r * 0.72, 0.04, 28), MAT.iron);
    bottom.position.set(pot.x, pot.baseY + 0.02, pot.z);
    root.add(bottom);

    const broth = new THREE.Mesh(cyl(pot.r * 0.86, pot.r * 0.86, 0.025, 28), MAT.broth);
    broth.position.set(pot.x, pot.baseY + pot.h - 0.1, pot.z);
    root.add(broth);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(pot.r, 0.035, 6, 32), MAT.iron);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(pot.x, pot.baseY + pot.h, pot.z);
    root.add(rim);

    for (let i = 0; i < 2; i++) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.73 + i * 0.03, 0.022, 6, 30), MAT.iron);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.set(pot.x, pot.baseY + 0.16 + i * 0.2, pot.z);
      root.add(hoop);
    }

    // 灶口与火
    const firebox = new THREE.Mesh(box(0.56, 0.28, 0.2), MAT.char);
    firebox.position.set(stove.x, 0.2, stove.z + stove.r - 0.06);
    root.add(firebox);

    potEmber = new THREE.Mesh(box(0.36, 0.11, 0.03), MAT.ember);
    potEmber.position.set(stove.x, 0.18, stove.z + stove.r + 0.06);
    root.add(potEmber);

    const flameGeo = new THREE.ConeGeometry(0.065, 0.28, 6);
    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(flameGeo, MAT.fire);
      f.position.set(stove.x - 0.2 + i * 0.2, 0.29, stove.z + stove.r + 0.07);
      f.userData.baseY = 0.29;
      root.add(f);
      potFlames.push(f);
    }

    // 石灰筐（原文「石灰浆涂」）
    {
      const g = new THREE.Group();
      g.position.set(pot.x - 1.02, 0, pot.z + 0.95);
      const basket = new THREE.Mesh(cyl(0.2, 0.17, 0.16, 14), MAT.wood);
      basket.position.y = 0.08;
      basket.castShadow = true;
      g.add(basket);
      const rimLime = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.022, 6, 20), MAT.woodDark);
      rimLime.rotation.x = Math.PI / 2;
      rimLime.position.y = 0.16;
      g.add(rimLime);
      const heap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.18, 14), MAT.lime);
      heap.position.y = 0.24;
      heap.castShadow = true;
      g.add(heap);
      root.add(g);
    }

    // 搅拌用的木耙，靠在锅边
    {
      const paddle = new THREE.Mesh(cyl(0.028, 0.032, 1, 8), MAT.wood);
      setBar(paddle,
        new THREE.Vector3(pot.x + 0.55, 0.18, pot.z + 0.78),
        new THREE.Vector3(pot.x + 0.15, 1.28, pot.z + 0.25));
      paddle.castShadow = true;
      root.add(paddle);
    }

    potLight = new THREE.PointLight(0xff8a3c, 0.9, 4.6, 2);
    potLight.position.set(stove.x, 0.48, stove.z + stove.r + 0.3);
    root.add(potLight);
  }

  // 锅中蒸汽
  {
    const geo = new THREE.SphereGeometry(0.16, 8, 6);
    const rnd = seeded(63);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(geo, MAT.steam);
      m.userData.phase = i / 14;
      m.userData.baseX = pot.x + (rnd() - 0.5) * 0.42;
      m.userData.baseZ = pot.z + (rnd() - 0.5) * 0.36;
      m.userData.dx = (rnd() - 0.5) * 0.24;
      m.userData.dz = (rnd() - 0.5) * 0.22;
      m.position.set(m.userData.baseX, 1.1, m.userData.baseZ);
      root.add(m);
      steamParticles.push(m);
    }
  }

  /* ================= 沤洗池 ================= */

  const wash = L.wash;
  const washStrips = [];
  const washDrops = [];
  {
    const floor = new THREE.Mesh(box(wash.w, 0.08, wash.d), MAT.stoneDark);
    floor.position.set(wash.x, 0.05, wash.z);
    floor.receiveShadow = true;
    root.add(floor);

    const rim = 0.18;
    for (const [w, d, x, z] of [
      [wash.w + rim * 2, rim * 2, wash.x, wash.z + wash.d / 2 + rim / 2],
      [wash.w + rim * 2, rim * 2, wash.x, wash.z - wash.d / 2 - rim / 2],
      [rim * 2, wash.d, wash.x + wash.w / 2 + rim / 2, wash.z],
      [rim * 2, wash.d, wash.x - wash.w / 2 - rim / 2, wash.z],
    ]) {
      const m = new THREE.Mesh(box(w, wash.rimH, d), MAT.stone);
      m.position.set(x, wash.rimH / 2, z);
      m.castShadow = true; m.receiveShadow = true;
      root.add(m);
    }
  }

  const { material: washWaterMat, uniforms: washWaterU } = makeWater({
    color: 0x587f78, foam: 0xcbd6c9,
  });
  {
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(wash.w - 0.18, wash.d - 0.18, 20, 20),
      washWaterMat,
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(wash.x, wash.waterY, wash.z);
    root.add(water);
  }

  // 池中浸着的皮竹料
  {
    const rnd = seeded(425);
    const geo = box(0.14, 0.035, 0.58);
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(geo, i % 3 === 0 ? MAT.bambooSliver : MAT.bark);
      const x = wash.x + (rnd() - 0.5) * (wash.w - 0.6);
      const z = wash.z + (rnd() - 0.5) * (wash.d - 0.5);
      m.position.set(x, wash.waterY + 0.02, z);
      m.rotation.set((rnd() - 0.5) * 0.15, rnd() * TAU, (rnd() - 0.5) * 0.12);
      m.scale.z = 0.75 + rnd() * 0.6;
      m.castShadow = true;
      root.add(m);
      washStrips.push({
        mesh: m, baseX: x, baseZ: z, phase: rnd() * TAU,
      });
    }
  }

  // 竹枧把水引入池中
  {
    const flume = new THREE.Mesh(cyl(0.06, 0.07, 1, 9), MAT.bambooCulm);
    setBar(flume,
      new THREE.Vector3(...L.washFlume.from),
      new THREE.Vector3(...L.washFlume.to));
    flume.castShadow = true;
    root.add(flume);
  }
  {
    const geo = new THREE.SphereGeometry(0.024, 7, 5);
    const rnd = seeded(52);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(geo, MAT.drop);
      m.userData.phase = i / 8;
      m.userData.x = L.washFlume.to[0] + (rnd() - 0.5) * 0.03;
      m.userData.z = L.washFlume.to[2] + (rnd() - 0.5) * 0.03;
      m.userData.y0 = L.washFlume.to[1] - 0.03;
      root.add(m);
      washDrops.push(m);
    }
  }

  /* ================= 石臼与打浆 ================= */

  let pestleG;
  const pulpLumps = [];
  {
    const g = new THREE.Group();
    g.position.set(L.mortar.x, 0, L.mortar.z);
    const body = new THREE.Mesh(cyl(0.25, 0.3, 0.28, 18), MAT.stone);
    body.position.y = 0.14;
    body.castShadow = true; body.receiveShadow = true;
    g.add(body);
    const hollow = new THREE.Mesh(cyl(0.18, 0.18, 0.03, 18), MAT.char);
    hollow.position.y = 0.275;
    g.add(hollow);
    const mash = new THREE.Mesh(cyl(0.16, 0.16, 0.02, 18), MAT.pulp);
    mash.position.y = 0.282;
    g.add(mash);
    root.add(g);

    // 臼边的木托与一团团湿浆
    const tray = new THREE.Mesh(box(0.62, 0.07, 0.42), MAT.wood);
    tray.position.set(L.mortar.x + 0.55, 0.035, L.mortar.z - 0.25);
    tray.castShadow = true; tray.receiveShadow = true;
    root.add(tray);
    const rnd = seeded(831);
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.06, 7, 5), MAT.pulp);
      m.position.set(
        L.mortar.x + 0.42 + rnd() * 0.26,
        0.095,
        L.mortar.z - 0.4 + rnd() * 0.3,
      );
      m.scale.setScalar(0.65 + rnd() * 0.7);
      m.castShadow = true;
      root.add(m);
      pulpLumps.push(m);
    }

    pestleG = new THREE.Group();
    pestleG.position.set(L.mortar.x, 0.38, L.mortar.z);
    const shaft = new THREE.Mesh(cyl(0.045, 0.05, 0.9, 10), MAT.wood);
    shaft.position.y = 0.45;
    shaft.rotation.z = 0.12;
    shaft.castShadow = true;
    pestleG.add(shaft);
    const head = new THREE.Mesh(cyl(0.1, 0.11, 0.16, 12), MAT.woodDark);
    head.position.set(-0.05, 0.08, 0);
    head.castShadow = true;
    pestleG.add(head);
    root.add(pestleG);
  }

  /* ================= 抄纸槽与巨帘 ================= */

  const vat = L.vat;
  let screenG;
  let screenSheet;
  const screenDrips = [];
  {
    const g = new THREE.Group();
    g.position.set(vat.x, 0, vat.z);
    const t = 0.08;
    const bottom = new THREE.Mesh(box(vat.w, t, vat.d), MAT.wood);
    bottom.position.y = t / 2;
    bottom.castShadow = true; bottom.receiveShadow = true;
    g.add(bottom);
    for (const [w, h, d, x, z] of [
      [vat.w, vat.h, t, 0, vat.d / 2],
      [vat.w, vat.h, t, 0, -vat.d / 2],
      [t, vat.h, vat.d, vat.w / 2, 0],
      [t, vat.h, vat.d, -vat.w / 2, 0],
    ]) {
      const wall = new THREE.Mesh(box(w, h, d), MAT.wood);
      wall.position.set(x, h / 2, z);
      wall.castShadow = true; wall.receiveShadow = true;
      g.add(wall);
    }
    const liquid = new THREE.Mesh(
      new THREE.PlaneGeometry(vat.w - 0.22, vat.d - 0.22),
      MAT.pulpLiquid,
    );
    liquid.rotation.x = -Math.PI / 2;
    liquid.position.y = vat.h - 0.1;
    g.add(liquid);
    root.add(g);
  }

  {
    const frameW = S.width + 0.16;
    const frameD = S.height + 0.16;
    screenG = new THREE.Group();
    screenG.position.set(vat.x, L.screen.yLow, vat.z);
    root.add(screenG);

    const rail = (w, h, d, x, y, z) => {
      const m = new THREE.Mesh(box(w, h, d), MAT.woodDark);
      m.position.set(x, y, z);
      m.castShadow = true; m.receiveShadow = true;
      screenG.add(m);
    };
    rail(frameW, 0.05, 0.055, 0, 0.025, frameD / 2 - 0.028);
    rail(frameW, 0.05, 0.055, 0, 0.025, -frameD / 2 + 0.028);
    rail(0.055, 0.05, frameD, frameW / 2 - 0.028, 0.025, 0);
    rail(0.055, 0.05, frameD, -frameW / 2 + 0.028, 0.025, 0);

    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(S.width, S.height), MAT.screen);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.014;
    screenG.add(mesh);

    screenSheet = new THREE.Mesh(new THREE.PlaneGeometry(S.width, S.height), MAT.wetPaper);
    screenSheet.rotation.x = -Math.PI / 2;
    screenSheet.position.y = 0.038;
    screenSheet.visible = false;
    screenG.add(screenSheet);

    for (const sx of [-1, 1]) {
      const handle = new THREE.Mesh(cyl(0.03, 0.03, 0.26, 8), MAT.wood);
      handle.rotation.z = Math.PI / 2;
      handle.position.set(sx * (frameW / 2 + 0.16), 0.09, 0);
      screenG.add(handle);
    }
  }

  {
    const dripGeo = new THREE.SphereGeometry(0.022, 7, 5);
    const rnd = seeded(418);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(dripGeo, MAT.drop);
      m.userData.phase = i / 8;
      m.userData.x = vat.x + (rnd() - 0.5) * 0.7;
      m.userData.z = vat.z + (rnd() - 0.5) * 0.95;
      m.userData.y0 = L.screen.yHigh - 0.04 - rnd() * 0.08;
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
        const post = new THREE.Mesh(box(0.075, 1.46, 0.075), MAT.woodDark);
        post.position.set(pr.x + sx * 0.45, 0.73, pr.z + sz * 0.7);
        post.castShadow = true; post.receiveShadow = true;
        root.add(post);
      }
    }
    for (const sz of [-1, 1]) {
      const beam = new THREE.Mesh(box(1.0, 0.085, 0.11), MAT.woodDark);
      beam.position.set(pr.x, 1.46, pr.z + sz * 0.7);
      beam.castShadow = true;
      root.add(beam);
    }
    for (const sx of [-1, 1]) {
      const beam = new THREE.Mesh(box(0.11, 0.085, 1.48), MAT.woodDark);
      beam.position.set(pr.x + sx * 0.45, 1.46, pr.z);
      beam.castShadow = true;
      root.add(beam);
    }

    stackBlock = new THREE.Mesh(box(S.width, 1, S.height), MAT.wetPaper);
    stackBlock.position.set(pr.x, 0.13, pr.z);
    stackBlock.visible = false;
    stackBlock.castShadow = true;
    root.add(stackBlock);

    pressPlate = new THREE.Mesh(box(S.width + 0.12, 0.085, S.height + 0.12), MAT.woodDark);
    pressPlate.position.set(pr.x, 1.36, pr.z);
    pressPlate.castShadow = true; pressPlate.receiveShadow = true;
    root.add(pressPlate);

    pressScrew = new THREE.Mesh(cyl(0.045, 0.045, 1, 8), MAT.iron);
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

    const flameGeo = new THREE.ConeGeometry(0.075, 0.30, 6);
    for (let i = 0; i < 10; i++) {
      const f = new THREE.Mesh(flameGeo, MAT.fire);
      const x = wall.x + (i - 4.5) * 0.39;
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
      pile.position.set(wall.x + 1.2, 0.05 + i * 0.085, wall.z + wall.t / 2 + 0.95);
      pile.rotation.y = (i - 1) * 0.04;
      pile.castShadow = true; pile.receiveShadow = true;
      root.add(pile);
    }
  }

  /* ================= 散置的石块与草 ================= */

  {
    const rnd = seeded(2025);
    const rockGeo = new THREE.IcosahedronGeometry(0.22, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, MAT.rock, 54);
    const grassGeo = new THREE.ConeGeometry(0.045, 0.28, 4);
    const grass = new THREE.InstancedMesh(grassGeo, MAT.grass, 120);
    rocks.castShadow = true; rocks.receiveShadow = true;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < 54; i++) {
      let x, z;
      do {
        x = -10 + rnd() * 20;
        z = -5 + rnd() * 10.5;
      } while (x > -8.4 && x < 7.0 && z > -2.6 && z < 1.8);
      const s = 0.35 + rnd() * 0.85;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3); q.setFromEuler(e);
      v.set(x, s * 0.08, z); sc.set(s, s * (0.5 + rnd() * 0.5), s);
      m4.compose(v, q, sc);
      rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    root.add(rocks);

    for (let i = 0; i < 120; i++) {
      let x, z;
      do {
        x = -10 + rnd() * 20;
        z = -5 + rnd() * 10.5;
      } while (x > -8.4 && x < 7.0 && z > -2.6 && z < 1.8);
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
    fiber: addHotspot('fiber', fiberL.x + 0.55, 1.36, fiberL.z),
    pot: addHotspot('pot', pot.x, 1.78, pot.z),
    wash: addHotspot('wash', wash.x, 1.02, wash.z),
    mortar: addHotspot('mortar', L.mortar.x, 1.0, L.mortar.z),
    vat: addHotspot('vat', vat.x, 1.0, vat.z),
    screen: addHotspot('screen', vat.x, L.screen.yLow + 0.32, vat.z),
    press: addHotspot('press', pr.x, 1.64, pr.z),
    wall: addHotspot('wall', wall.x, 2.62, wall.z + wall.t / 2 + 0.2),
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

  /* ================= 开关的即时同步 ================= */

  let lastShare = -1;
  function syncPile() {
    const pct = Math.round(clamp(Number(sim.p.bastShare) || 0, 0, 100));
    if (pct === lastShare) return;
    const k = Math.round(fiberTotal * pct / 100);
    barkMesh.count = k;
    bambooMesh.count = fiberTotal - k;
    lastShare = pct;
  }
  function syncPot() {
    const on = !!sim.p.boil;
    for (const m of steamParticles) m.visible = on;
    for (const f of potFlames) f.visible = on;
    potEmber.visible = on;
    potLight.intensity = on ? 0.85 : 0;
  }
  function syncWallFire() {
    const on = !!sim.p.fire;
    for (const f of fireFlames) f.visible = on;
    fireLight.intensity = on ? 1.3 : 0;
  }
  syncPile();
  syncPot();
  syncWallFire();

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

    // 原料堆：楮皮占比
    syncPile();

    // 沤洗池水面
    washWaterU.uTime.value = time;
    washWaterU.uFlow.value = 0.3 + 0.45 * clamp((d.pulpYield || 0) / 0.45, 0, 1);

    for (const s of washStrips) {
      s.mesh.position.x = s.baseX + Math.sin(time * 0.24 + s.phase) * 0.04;
      s.mesh.position.y = wash.waterY + 0.02 + Math.sin(time * 0.9 + s.phase) * 0.012;
      s.mesh.position.z = s.baseZ + Math.cos(time * 0.2 + s.phase) * 0.035;
    }
    for (const m of washDrops) {
      const t = (time * 1.1 + m.userData.phase) % 1;
      m.position.set(
        m.userData.x,
        m.userData.y0 - t * (m.userData.y0 - wash.waterY),
        m.userData.z,
      );
    }

    // 蒸汽
    const boil = !!sim.p.boil;
    for (const m of steamParticles) {
      m.visible = boil;
      if (!boil) continue;
      const t = (time * 0.22 + m.userData.phase) % 1;
      m.position.set(
        m.userData.baseX + m.userData.dx * Math.sin(t * 6 + m.userData.phase * 20) +
          Math.sin(t * 7 + m.userData.phase * 20) * 0.16,
        1.1 + t * 1.25,
        m.userData.baseZ + m.userData.dz * Math.cos(t * 5 + m.userData.phase * 14) +
          Math.cos(t * 5 + m.userData.phase * 14) * 0.13,
      );
      const s = 0.55 + t * 1.15;
      m.scale.set(s, s, s);
    }

    // 灶火
    for (let i = 0; i < potFlames.length; i++) {
      const f = potFlames[i];
      f.visible = boil;
      if (boil) {
        const k = 0.75 + 0.35 * Math.abs(Math.sin(time * 5.2 + i * 1.7));
        f.scale.y = k;
        f.position.y = f.userData.baseY + 0.03 * Math.sin(time * 7 + i);
      }
    }
    potEmber.visible = boil;
    potLight.intensity = boil
      ? 0.65 + 0.3 * Math.sin(time * 6.5)
      : 0;

    // 石臼：舂捣频率随打浆度略增
    if (pestleG) {
      const speed = 1.4 + 1.6 * clamp((sim.p.beat || 0) / 100, 0, 1);
      pestleG.position.y = 0.38 + Math.abs(Math.sin(time * speed)) * 0.14;
      pestleG.rotation.z = Math.sin(time * speed) * 0.04;
    }

    // 抄纸帘：根据 theta 相位升降；每转一圈 = 一张
    const phase = sim.theta / TAU;
    const lift = smooth(0.08, 0.36, phase) * (1 - smooth(0.78, 0.97, phase));
    screenG.position.y = L.screen.yLow + (L.screen.yHigh - L.screen.yLow) * lift;
    screenG.rotation.x = -0.14 * lift;
    screenSheet.visible = lift > 0.72 && phase > 0.3 && phase < 0.87;

    for (const m of screenDrips) {
      const on = lift > 0.35;
      m.visible = on;
      if (on) {
        const t = (time * 1.1 + m.userData.phase) % 1;
        m.position.set(
          m.userData.x,
          m.userData.y0 - t * (m.userData.y0 - (vat.h - 0.08)),
          m.userData.z,
        );
      }
    }

    // 新纸：sim.sheetCount 每增加 1，压榨垛加一层、焙墙添一张
    let delta = sim.sheetCount - lastSheetCount;
    if (delta < 0) delta = 0;
    if (delta > 0) {
      lastSheetCount = sim.sheetCount;
      for (let k = 0; k < Math.min(delta, 110); k++) {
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
    const stackH = wetStackCount * 0.018 * ((d.grammage || 0) / C.sheet.refGrammage);
    stackBlock.visible = wetStackCount > 0;
    stackBlock.scale.y = Math.max(0.001, stackH);
    stackBlock.position.y = 0.13 + stackH / 2;

    // 压榨：垛满 8 张，压板下压再抬起
    if (!pressActive && wetStackCount >= 8) {
      pressActive = true;
      pressPhase = 0;
    }
    let plateY = 1.36;
    if (pressActive) {
      pressPhase += dt / 1.5;
      const k = Math.min(1, pressPhase);
      const down = Math.sin(k * Math.PI);
      const lowY = 0.17 + stackH + 0.05;
      plateY = 1.36 - (1.36 - lowY) * down;
      if (k >= 1) {
        pressActive = false;
        wetStackCount = 0;
      }
    }
    pressPlate.position.y = plateY;
    v3a.set(pr.x, plateY + 0.045, pr.z);
    v3b.set(pr.x, 1.48, pr.z);
    setBar(pressScrew, v3a, v3b);

    // 焙墙火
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

    // 热点：抄纸帘升降时，屏幕上的标签跟着动
    hs.screen.position.y = L.screen.yLow +
      (L.screen.yHigh - L.screen.yLow) * lift + 0.3;
  }

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam(id, value) {
      if (value !== undefined) sim.p[id] = value;
      if (id === 'boil') syncPot();
      if (id === 'fire') syncWallFire();
      if (id === 'bastShare') syncPile();
      // 其余参数由 update 每帧读取 sim.p 与 derive 结果
    },
  };
}
