/**
 * 火药（《天工开物·佳兵第十五》火药料/硝石/硫黄）三维场景
 *
 * 布局沿 +X 展开：
 *   硝石堆（左）→ 提纯（缸 / 釜 / 结晶）→ 硫黄堆 / 木炭堆 →
 *   配比秤与三堆 → 火药堆 → 引线 → 燃爆示意（右）
 *
 * 画面与数值的关系：
 *   · 配比台上的三堆按 derive() 的 niterPct / sulfurPct / charcoalPct 缩放；
 *   · 任何一味为 0 时，火药堆、引线与燃爆样品藏起（d.power = 0）；
 *   · 提纯结晶托盘随 refined / purity 显隐；
 *   · ignite 开关只驱动粒子，不改变化学读数。
 *
 * 物理数字在 data.js / sim.js，3D 只做「物料链 + 参数因果」。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture, makeCanvas, box, cyl,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// 各工位坐标（场景单位；场景横轴就是工艺流）
const POS = {
  niter: new THREE.Vector3(-6.2, 0, 2.6),
  purify: new THREE.Vector3(-3.7, 0, 0),
  sulfur: new THREE.Vector3(-0.8, 0, 2.8),
  charcoal: new THREE.Vector3(-0.8, 0, -2.6),
  ratio: new THREE.Vector3(2.0, 0, 0),
  powder: new THREE.Vector3(4.6, 0, 0),
  blast: new THREE.Vector3(6.8, 0, 0),
};

const BLAST_ORIGIN = new THREE.Vector3(POS.blast.x, 0.38, POS.blast.z);

function seededRandom(seed0) {
  let seed = seed0 >>> 0;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function makeLabelSprite(text, w = 1.6, h = 0.4) {
  const c = makeCanvas(512);
  c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 512, 128);
  g.fillStyle = 'rgba(24,19,12,0.66)';
  g.fillRect(6, 22, 500, 84);
  g.strokeStyle = 'rgba(224,176,96,0.75)';
  g.lineWidth = 3;
  g.strokeRect(6, 22, 500, 84);
  g.fillStyle = '#f1e4c4';
  const fontSize = Math.min(56, Math.max(26, Math.floor(470 / Math.max(1, text.length))));
  g.font = `600 ${fontSize}px "Noto Serif SC", "Songti SC", "SimSun", "WenQuanYi Zen Hei", serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false, depthTest: false,
  });
  const spr = new THREE.Sprite(mat);
  spr.scale.set(w, h, 1);
  spr.renderOrder = 20;
  return spr;
}

function makeBrickTexture() {
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  g.fillStyle = '#6f4a35'; g.fillRect(0, 0, 256, 256);
  const rows = 6;
  const rh = 256 / rows;
  g.strokeStyle = '#3b281c';
  g.lineWidth = 4;
  for (let r = 0; r < rows; r++) {
    g.beginPath(); g.moveTo(0, r * rh); g.lineTo(256, r * rh); g.stroke();
    const off = (r % 2) * 64;
    for (let x = off; x < 256; x += 128) {
      g.beginPath(); g.moveTo(x, r * rh); g.lineTo(x, (r + 1) * rh); g.stroke();
    }
  }
  let seed = 4242;
  for (let i = 0; i < 600; i++) {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    const x = (seed / 0x7fffffff) * 256;
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    const y = (seed / 0x7fffffff) * 256;
    g.fillStyle = seed % 2 ? 'rgba(40,25,15,0.10)' : 'rgba(200,150,110,0.08)';
    g.beginPath(); g.arc(x, y, 1 + (seed % 3), 0, TAU); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeGlowTexture() {
  const c = makeCanvas(128);
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.75)');
  grad.addColorStop(0.7, 'rgba(255,255,255,0.22)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeFuseCurve() {
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(POS.powder.x, 0.74, 0),
    new THREE.Vector3(POS.powder.x + 0.55, 0.52, 0.10),
    new THREE.Vector3(POS.powder.x + 1.15, 0.26, -0.04),
    new THREE.Vector3(POS.powder.x + 1.65, 0.16, 0),
    new THREE.Vector3(POS.blast.x, 0.30, 0),
  ]);
}

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texStone = stoneTexture();
  const texGround = groundTexture();
  const texBrick = makeBrickTexture();
  const glowTex = makeGlowTexture();

  const clipSet = new Set();
  const reg = (m) => { if (m) clipSet.add(m); return m; };

  const MAT = {
    wood: reg(new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 })),
    woodDark: reg(new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 })),
    stone: reg(new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.94, metalness: 0 })),
    earth: reg(new THREE.MeshStandardMaterial({ map: texStone, color: 0x8d8370, roughness: 1 })),
    brick: reg(new THREE.MeshStandardMaterial({ map: texBrick, roughness: 0.96 })),
    iron: reg(new THREE.MeshStandardMaterial({ color: 0x3a3a40, roughness: 0.55, metalness: 0.6 })),
    clay: reg(new THREE.MeshStandardMaterial({ color: 0x8f5d3b, roughness: 0.94 })),
    water: reg(new THREE.MeshStandardMaterial({
      color: 0x5f8c92, roughness: 0.22, metalness: 0.05, transparent: true, opacity: 0.6,
    })),
    niter: reg(new THREE.MeshStandardMaterial({ color: 0xf2efe4, roughness: 0.58, metalness: 0.04 })),
    sulfur: reg(new THREE.MeshStandardMaterial({ color: 0xdcc23e, roughness: 0.86 })),
    charcoal: reg(new THREE.MeshStandardMaterial({ color: 0x27231f, roughness: 1 })),
    powder: reg(new THREE.MeshStandardMaterial({ color: 0x3c3832, roughness: 1 })),
    fuse: reg(new THREE.MeshStandardMaterial({ color: 0x9a8661, roughness: 0.92 })),
    ember: reg(new THREE.MeshBasicMaterial({ color: 0xff7b33, transparent: true, opacity: 0.85 })),
    scrap: reg(new THREE.MeshStandardMaterial({ color: 0x6f6658, roughness: 1 })),
  };

  /* ================= 地面与路径 ================= */

  const groundGroup = new THREE.Group();
  root.add(groundGroup);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(32, 18),
    new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.02, 0);
  ground.receiveShadow = true;
  groundGroup.add(ground);

  const path = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 1.3),
    new THREE.MeshStandardMaterial({ color: 0xb7a173, roughness: 1 }),
  );
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, 0.004, 0.1);
  path.receiveShadow = true;
  groundGroup.add(path);

  {
    const rnd = seededRandom(991);
    const soil = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.16, 0),
      new THREE.MeshStandardMaterial({ map: texStone, color: 0x9b9488, roughness: 1 }),
      30,
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 30; i++) {
      const x = -12 + rnd() * 24;
      const side = rnd() < 0.5 ? -1 : 1;
      const z = side * (4.0 + rnd() * 4.0);
      const s = 0.6 + rnd() * 1.6;
      dummy.position.set(x, 0.08 * s, z);
      dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      dummy.scale.set(s, s * (0.55 + rnd() * 0.4), s);
      dummy.updateMatrix();
      soil.setMatrixAt(i, dummy.matrix);
    }
    soil.instanceMatrix.needsUpdate = true;
    soil.castShadow = true;
    soil.receiveShadow = true;
    soil.frustumCulled = false;
    groundGroup.add(soil);
  }

  const apparatus = new THREE.Group();
  root.add(apparatus);

  /* ================= 硝石堆 ================= */

  const niterBase = new THREE.Mesh(new THREE.ConeGeometry(2.1, 0.6, 26), MAT.earth);
  niterBase.position.set(POS.niter.x, 0.3, POS.niter.z);
  niterBase.castShadow = true; niterBase.receiveShadow = true;
  apparatus.add(niterBase);

  {
    const rnd = seededRandom(101);
    const geo = new THREE.IcosahedronGeometry(0.16, 0);
    const crystals = new THREE.InstancedMesh(geo, MAT.niter, 46);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 46; i++) {
      const r = Math.sqrt(rnd()) * 1.55;
      const a = rnd() * TAU;
      const y = 0.6 * (1 - r / 2.1) + 0.10 + rnd() * 0.10;
      const s = 0.65 + rnd() * 1.25;
      dummy.position.set(POS.niter.x + Math.cos(a) * r, y, POS.niter.z + Math.sin(a) * r);
      dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      dummy.scale.set(s, s * (0.8 + rnd() * 0.5), s);
      dummy.updateMatrix();
      crystals.setMatrixAt(i, dummy.matrix);
    }
    crystals.instanceMatrix.needsUpdate = true;
    crystals.castShadow = true; crystals.receiveShadow = true;
    crystals.frustumCulled = false;
    apparatus.add(crystals);
  }

  /* ================= 硫黄堆 ================= */

  const sulfurBase = new THREE.Mesh(new THREE.ConeGeometry(1.65, 0.48, 24), MAT.earth);
  sulfurBase.position.set(POS.sulfur.x, 0.24, POS.sulfur.z);
  sulfurBase.castShadow = true; sulfurBase.receiveShadow = true;
  apparatus.add(sulfurBase);

  {
    const rnd = seededRandom(202);
    const geo = new THREE.DodecahedronGeometry(0.17, 0);
    const chunks = new THREE.InstancedMesh(geo, MAT.sulfur, 38);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 38; i++) {
      const r = Math.sqrt(rnd()) * 1.2;
      const a = rnd() * TAU;
      const y = 0.48 * (1 - r / 1.65) + 0.08 + rnd() * 0.11;
      const s = 0.6 + rnd() * 1.2;
      dummy.position.set(POS.sulfur.x + Math.cos(a) * r, y, POS.sulfur.z + Math.sin(a) * r);
      dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      dummy.scale.set(s, s * (0.75 + rnd() * 0.4), s);
      dummy.updateMatrix();
      chunks.setMatrixAt(i, dummy.matrix);
    }
    chunks.instanceMatrix.needsUpdate = true;
    chunks.castShadow = true; chunks.receiveShadow = true;
    chunks.frustumCulled = false;
    apparatus.add(chunks);
  }

  /* ================= 木炭堆 ================= */

  const charcoalBase = new THREE.Mesh(new THREE.ConeGeometry(1.8, 0.5, 24), MAT.earth);
  charcoalBase.position.set(POS.charcoal.x, 0.25, POS.charcoal.z);
  charcoalBase.castShadow = true; charcoalBase.receiveShadow = true;
  apparatus.add(charcoalBase);

  {
    const rnd = seededRandom(303);
    const geo = new THREE.CylinderGeometry(0.11, 0.135, 0.64, 6);
    const logs = new THREE.InstancedMesh(geo, MAT.charcoal, 32);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 32; i++) {
      const r = Math.sqrt(rnd()) * 1.3;
      const a = rnd() * TAU;
      const y = 0.46 * (1 - r / 1.8) + 0.16 + rnd() * 0.20;
      dummy.position.set(POS.charcoal.x + Math.cos(a) * r, y, POS.charcoal.z + Math.sin(a) * r);
      dummy.rotation.set(Math.PI / 2 + (rnd() - 0.5) * 0.6, rnd() * TAU, (rnd() - 0.5) * 0.6);
      const s = 0.7 + rnd() * 0.8;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      logs.setMatrixAt(i, dummy.matrix);
    }
    logs.instanceMatrix.needsUpdate = true;
    logs.castShadow = true; logs.receiveShadow = true;
    logs.frustumCulled = false;
    apparatus.add(logs);
  }

  /* ================= 提纯：灶、釜、缸、结晶 ================= */

  const stove = new THREE.Mesh(box(2.4, 0.7, 1.9), MAT.brick);
  stove.position.set(POS.purify.x, 0.35, POS.purify.z);
  stove.castShadow = true; stove.receiveShadow = true;
  apparatus.add(stove);

  const stoveTop = new THREE.Mesh(box(2.52, 0.08, 2.02), MAT.stone);
  stoveTop.position.set(POS.purify.x, 0.73, POS.purify.z);
  stoveTop.castShadow = true; stoveTop.receiveShadow = true;
  apparatus.add(stoveTop);

  const firebox = new THREE.Mesh(
    box(0.68, 0.34, 0.10),
    reg(new THREE.MeshBasicMaterial({ color: 0x1c1510 })),
  );
  firebox.position.set(POS.purify.x, 0.36, POS.purify.z + 0.96);
  apparatus.add(firebox);

  const ember = new THREE.Mesh(box(0.46, 0.15, 0.03), MAT.ember);
  ember.position.set(POS.purify.x, 0.32, POS.purify.z + 1.01);
  apparatus.add(ember);

  // 釜（LatheGeometry 剖面）
  const potProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.60, 0.0),
    new THREE.Vector2(0.78, 0.20),
    new THREE.Vector2(0.87, 0.55),
    new THREE.Vector2(0.90, 0.60),
  ];
  const pot = new THREE.Mesh(new THREE.LatheGeometry(potProfile, 32), MAT.iron);
  pot.position.set(POS.purify.x, 0.78, POS.purify.z);
  pot.castShadow = true; pot.receiveShadow = true;
  apparatus.add(pot);

  const potRim = new THREE.Mesh(new THREE.TorusGeometry(0.90, 0.038, 8, 32), MAT.iron);
  potRim.rotation.x = Math.PI / 2;
  potRim.position.set(POS.purify.x, 1.38, POS.purify.z);
  potRim.castShadow = true;
  apparatus.add(potRim);

  const potLiquid = new THREE.Mesh(new THREE.CircleGeometry(0.79, 32), MAT.water);
  potLiquid.rotation.x = -Math.PI / 2;
  potLiquid.position.set(POS.purify.x, 1.23, POS.purify.z);
  apparatus.add(potLiquid);

  // 缸（水浸一宿）
  const vat = new THREE.Group();
  {
    const x = POS.purify.x - 0.95;
    const z = POS.purify.z + 1.65;
    const side = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.50, 0.95, 24, 1, true), MAT.clay,
    );
    side.position.set(x, 0.555, z);
    side.castShadow = true; side.receiveShadow = true;
    vat.add(side);

    const bottom = new THREE.Mesh(cyl(0.50, 0.50, 0.06, 24), MAT.clay);
    bottom.position.set(x, 0.07, z);
    bottom.castShadow = true; bottom.receiveShadow = true;
    vat.add(bottom);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.04, 8, 28), MAT.clay);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(x, 1.03, z);
    rim.castShadow = true;
    vat.add(rim);

    const water = new THREE.Mesh(new THREE.CircleGeometry(0.56, 28), MAT.water);
    water.rotation.x = -Math.PI / 2;
    water.position.set(x, 0.74, z);
    vat.add(water);
  }
  apparatus.add(vat);

  // 结晶托盘（盆消）
  const crystalTray = new THREE.Group();
  let refinedCrystals;
  {
    const x = POS.purify.x + 1.0;
    const z = POS.purify.z + 1.68;
    const tray = new THREE.Mesh(box(1.30, 0.10, 0.95), MAT.wood);
    tray.position.set(x, 0.06, z);
    tray.castShadow = true; tray.receiveShadow = true;
    crystalTray.add(tray);

    const rnd = seededRandom(404);
    const geo = new THREE.ConeGeometry(0.075, 0.20, 5);
    refinedCrystals = new THREE.InstancedMesh(geo, MAT.niter, 22);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 22; i++) {
      dummy.position.set(x + (rnd() - 0.5) * 1.05, 0.17 + rnd() * 0.05, z + (rnd() - 0.5) * 0.68);
      dummy.rotation.set(rnd() * 0.8, rnd() * TAU, rnd() * 0.8);
      const s = 0.55 + rnd() * 0.9;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      refinedCrystals.setMatrixAt(i, dummy.matrix);
    }
    refinedCrystals.instanceMatrix.needsUpdate = true;
    refinedCrystals.castShadow = true;
    refinedCrystals.frustumCulled = false;
    crystalTray.add(refinedCrystals);
  }
  apparatus.add(crystalTray);

  /* ================= 配比台：三堆 + 秤 ================= */

  const ratioTable = new THREE.Group();
  {
    const top = new THREE.Mesh(box(3.0, 0.14, 1.6), MAT.wood);
    top.position.set(POS.ratio.x + 0.1, 0.85, POS.ratio.z);
    top.castShadow = true; top.receiveShadow = true;
    ratioTable.add(top);
    const legPos = [
      [-1.25, 0.72], [1.25, 0.72], [-1.25, -0.72], [1.25, -0.72],
    ];
    for (const [dx, dz] of legPos) {
      const leg = new THREE.Mesh(box(0.13, 0.85, 0.13), MAT.woodDark);
      leg.position.set(POS.ratio.x + 0.1 + dx, 0.425, POS.ratio.z + dz);
      leg.castShadow = true; leg.receiveShadow = true;
      ratioTable.add(leg);
    }
  }
  apparatus.add(ratioTable);

  const samplePiles = [];
  {
    const defs = [
      { key: 'niterPct', x: POS.ratio.x - 0.85, mat: MAT.niter, label: '硝' },
      { key: 'sulfurPct', x: POS.ratio.x + 0.10, mat: MAT.sulfur, label: '硫' },
      { key: 'charcoalPct', x: POS.ratio.x + 1.05, mat: MAT.charcoal, label: '炭' },
    ];
    for (const s of defs) {
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.20, 0.13, 20), MAT.clay);
      bowl.position.set(s.x, 0.985, POS.ratio.z + 0.38);
      bowl.castShadow = true; bowl.receiveShadow = true;
      apparatus.add(bowl);

      const heap = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.32, 16), s.mat);
      heap.position.set(s.x, 1.18, POS.ratio.z + 0.38);
      heap.castShadow = true;
      apparatus.add(heap);
      samplePiles.push({ heap, key: s.key });

      const label = makeLabelSprite(s.label, 0.42, 0.22);
      label.position.set(s.x, 1.50, POS.ratio.z + 0.38);
      root.add(label);
    }
  }

  // 天平（示意「配比秤」）
  {
    const x0 = POS.ratio.x + 0.10;
    const z0 = POS.ratio.z - 0.45;
    const base = new THREE.Mesh(box(0.62, 0.08, 0.34), MAT.woodDark);
    base.position.set(x0, 0.96, z0);
    base.castShadow = true; base.receiveShadow = true;
    apparatus.add(base);

    const post = new THREE.Mesh(cyl(0.045, 0.055, 1.00, 10), MAT.wood);
    post.position.set(x0, 1.50, z0);
    post.castShadow = true;
    apparatus.add(post);

    const tilt = 0.05;
    const beam = new THREE.Mesh(box(1.72, 0.075, 0.09), MAT.wood);
    beam.position.set(x0, 2.0, z0);
    beam.rotation.z = tilt;
    beam.castShadow = true;
    apparatus.add(beam);

    for (const side of [-1, 1]) {
      const endX = x0 + side * 0.82;
      const endY = 2.0 + side * 0.82 * Math.sin(tilt);
      const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.26, 0.055, 20), MAT.woodDark);
      pan.position.set(endX, 1.44, z0);
      pan.castShadow = true; pan.receiveShadow = true;
      apparatus.add(pan);

      const lineGeo = new THREE.BufferGeometry();
      const pos = [];
      for (const off of [-0.22, 0, 0.22]) {
        pos.push(endX + off, endY, z0 + 0.02);
        pos.push(endX + off * 0.75, 1.47, z0);
      }
      lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      const line = new THREE.LineSegments(
        lineGeo, reg(new THREE.LineBasicMaterial({ color: 0x4a3826 })),
      );
      apparatus.add(line);
    }
  }

  /* ================= 火药堆、引线、燃爆池 ================= */

  const powderStation = new THREE.Group();
  apparatus.add(powderStation);

  {
    const tableTop = new THREE.Mesh(box(1.9, 0.10, 1.45), MAT.wood);
    tableTop.position.set(POS.powder.x, 0.30, POS.powder.z);
    tableTop.castShadow = true; tableTop.receiveShadow = true;
    powderStation.add(tableTop);
    for (const [dx, dz] of [[-0.8, 0.58], [0.8, 0.58], [-0.8, -0.58], [0.8, -0.58]]) {
      const leg = new THREE.Mesh(box(0.10, 0.30, 0.10), MAT.woodDark);
      leg.position.set(POS.powder.x + dx, 0.15, POS.powder.z + dz);
      leg.castShadow = true; leg.receiveShadow = true;
      powderStation.add(leg);
    }
  }

  const powderHeap = new THREE.Mesh(new THREE.ConeGeometry(0.68, 0.58, 28), MAT.powder);
  powderHeap.position.set(POS.powder.x, 0.64, POS.powder.z);
  powderHeap.castShadow = true; powderHeap.receiveShadow = true;
  powderStation.add(powderHeap);

  const fuseCurve = makeFuseCurve();
  const fuse = new THREE.Mesh(new THREE.TubeGeometry(fuseCurve, 64, 0.024, 6), MAT.fuse);
  fuse.castShadow = true;
  apparatus.add(fuse);

  // 燃爆池
  const blastGroup = new THREE.Group();
  {
    const scorch = new THREE.Mesh(
      new THREE.CircleGeometry(0.95, 32),
      reg(new THREE.MeshBasicMaterial({ color: 0x1d1812, transparent: true, opacity: 0.55 })),
    );
    scorch.rotation.x = -Math.PI / 2;
    scorch.position.set(POS.blast.x, 0.004, POS.blast.z);
    blastGroup.add(scorch);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.12, 8, 28), MAT.stone);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(POS.blast.x, 0.14, POS.blast.z);
    ring.castShadow = true; ring.receiveShadow = true;
    blastGroup.add(ring);

    const sample = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.26, 16), MAT.powder);
    sample.position.set(POS.blast.x, 0.31, POS.blast.z);
    sample.castShadow = true;
    blastGroup.add(sample);
    blastGroup.userData.sample = sample;
  }
  apparatus.add(blastGroup);

  /* ================= 粒子 ================= */

  // 径向软粒子贴图
  const softTex = glowTex;

  // 烟
  const SMOKE_N = 72;
  const smokeSeeds = [];
  const smokePos = new Float32Array(SMOKE_N * 3);
  {
    const rnd = seededRandom(505);
    for (let i = 0; i < SMOKE_N; i++) {
      smokeSeeds.push({
        ang: rnd() * TAU,
        r0: 0.12 + rnd() * 0.38,
        speed: 0.32 + rnd() * 0.60,
        rise: 0.22 + rnd() * 0.66,
        birth: CONST.anim.fuseEnd + rnd() * (CONST.anim.burstEnd - CONST.anim.fuseEnd),
        life: 0.34 + rnd() * 0.30,
        wob: rnd() * TAU,
        wobAmp: 0.05 + rnd() * 0.10,
      });
    }
  }
  const smokeGeo = new THREE.BufferGeometry();
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
  const smokeMat = new THREE.PointsMaterial({
    map: softTex, color: 0xbeb5a5, size: 0.72, transparent: true, opacity: 0.42,
    depthWrite: false, sizeAttenuation: true,
  });
  const smokePoints = new THREE.Points(smokeGeo, smokeMat);
  smokePoints.frustumCulled = false;
  smokePoints.visible = false;
  root.add(smokePoints);

  // 火星
  const SPARK_N = 120;
  const sparkSeeds = [];
  const sparkPos = new Float32Array(SPARK_N * 3);
  {
    const rnd = seededRandom(606);
    for (let i = 0; i < SPARK_N; i++) {
      const ang = rnd() * TAU;
      const speed = 0.65 + rnd() * 2.2;
      sparkSeeds.push({
        vx: Math.cos(ang) * speed,
        vz: Math.sin(ang) * speed,
        vy: 0.7 + rnd() * 2.6,
        birth: CONST.anim.fuseEnd + rnd() * 0.035,
        life: 0.16 + rnd() * 0.30,
        jitter: rnd(),
      });
    }
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparkMat = new THREE.PointsMaterial({
    map: softTex, color: 0xffb24a, size: 0.17, transparent: true, opacity: 0.95,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  });
  const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
  sparkPoints.frustumCulled = false;
  sparkPoints.visible = false;
  root.add(sparkPoints);

  // 火药堆上的颗粒（常驻，轻微浮动）
  const PILE_GRAIN_N = 80;
  const pileGrainBase = [];
  const pileGrainPos = new Float32Array(PILE_GRAIN_N * 3);
  {
    const rnd = seededRandom(707);
    for (let i = 0; i < PILE_GRAIN_N; i++) {
      const r = Math.sqrt(rnd()) * 0.62;
      const a = rnd() * TAU;
      const y = 0.64 + 0.55 * (1 - r / 0.68) * 0.55 + rnd() * 0.04;
      pileGrainBase.push({
        x: POS.powder.x + Math.cos(a) * r,
        y,
        z: POS.powder.z + Math.sin(a) * r,
        phase: rnd() * TAU,
      });
    }
  }
  const pileGrainGeo = new THREE.BufferGeometry();
  pileGrainGeo.setAttribute('position', new THREE.BufferAttribute(pileGrainPos, 3));
  const pileGrainMat = new THREE.PointsMaterial({
    map: softTex, color: 0x5a5044, size: 0.075, transparent: true, opacity: 0.85,
    depthWrite: false, sizeAttenuation: true,
  });
  const pileGrains = new THREE.Points(pileGrainGeo, pileGrainMat);
  pileGrains.frustumCulled = false;
  pileGrains.visible = false;
  root.add(pileGrains);

  // 燃爆池的颗粒（爆时飞散）
  const BURST_GRAIN_N = 80;
  const burstGrainSeeds = [];
  const burstGrainPos = new Float32Array(BURST_GRAIN_N * 3);
  {
    const rnd = seededRandom(808);
    for (let i = 0; i < BURST_GRAIN_N; i++) {
      const ang = rnd() * TAU;
      const speed = 0.45 + rnd() * 1.7;
      burstGrainSeeds.push({
        vx: Math.cos(ang) * speed,
        vz: Math.sin(ang) * speed,
        vy: 0.35 + rnd() * 1.25,
        birth: CONST.anim.fuseEnd + rnd() * 0.02,
        life: 0.18 + rnd() * 0.30,
      });
    }
  }
  const burstGrainGeo = new THREE.BufferGeometry();
  burstGrainGeo.setAttribute('position', new THREE.BufferAttribute(burstGrainPos, 3));
  const burstGrainMat = new THREE.PointsMaterial({
    map: softTex, color: 0x4a4138, size: 0.085, transparent: true, opacity: 0.95,
    depthWrite: false, sizeAttenuation: true,
  });
  const burstGrains = new THREE.Points(burstGrainGeo, burstGrainMat);
  burstGrains.frustumCulled = false;
  burstGrains.visible = false;
  root.add(burstGrains);

  // 引线火星
  const fuseSpark = new THREE.Mesh(
    new THREE.SphereGeometry(0.065, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffcf7a }),
  );
  fuseSpark.visible = false;
  fuseSpark.renderOrder = 8;
  root.add(fuseSpark);

  // 火球
  const fireball = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0xffb253, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  fireball.position.copy(BLAST_ORIGIN);
  fireball.scale.set(0, 0, 0);
  fireball.visible = false;
  fireball.renderOrder = 9;
  root.add(fireball);

  /* ================= 标签与热点 ================= */

  const labels = [
    ['硝石 · 土硝', POS.niter.x, 1.75, POS.niter.z, 1.8, 0.38],
    ['提纯 · 浸→煎→结晶', POS.purify.x, 2.15, POS.purify.z, 2.4, 0.38],
    ['硫黄', POS.sulfur.x, 1.55, POS.sulfur.z, 1.2, 0.32],
    ['木炭（草木灰）', POS.charcoal.x, 1.60, POS.charcoal.z, 2.0, 0.34],
    ['配比 · 现代参照 75:10:15', POS.ratio.x + 0.1, 2.45, POS.ratio.z, 2.8, 0.38],
    ['火药', POS.powder.x, 1.55, POS.powder.z, 1.2, 0.32],
    ['燃爆示意（E）', POS.blast.x, 1.75, POS.blast.z, 1.8, 0.34],
  ];
  for (const [text, x, y, z, w, h] of labels) {
    const label = makeLabelSprite(text, w, h);
    label.position.set(x, y, z);
    root.add(label);
  }

  const hotspotGeo = new THREE.SphereGeometry(0.075, 16, 12);
  const hotspotMat = new THREE.MeshBasicMaterial({
    color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false,
  });
  const hotspots = [];
  const HOTSPOTS = [
    ['niter', POS.niter.x, 1.20, POS.niter.z],
    ['purify', POS.purify.x, 1.85, POS.purify.z],
    ['sulfur', POS.sulfur.x, 1.00, POS.sulfur.z],
    ['charcoal', POS.charcoal.x, 1.00, POS.charcoal.z],
    ['ratio', POS.ratio.x, 2.10, POS.ratio.z],
    ['powder', POS.powder.x, 1.20, POS.powder.z],
    ['blast', POS.blast.x, 1.55, POS.blast.z],
  ];
  for (const [id, x, y, z] of HOTSPOTS) {
    const m = new THREE.Mesh(hotspotGeo, hotspotMat);
    m.position.set(x, y, z);
    m.renderOrder = 30;
    m.userData.hotspot = id;
    root.add(m);
    hotspots.push(m);
  }

  /* ================= 剖切 ================= */

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
  function setClipping(on, zPos) {
    clipPlane.constant = zPos;
    for (const m of clipSet) {
      m.clippingPlanes = on ? [clipPlane] : null;
      m.clipShadows = on;
      m.needsUpdate = true;
    }
  }

  /* ================= 每帧更新 ================= */

  let last = null;

  function refresh(d) {
    last = d;
    const powerOn = d.power > 0.5;
    const intensity = clamp(d.power / 100, 0, 1);

    // 三堆按归一化比例缩放；一味为 0 则该堆隐藏
    for (const s of samplePiles) {
      const f = clamp(d[s.key] / 100, 0, 1);
      s.heap.visible = f > 0.001;
      if (f > 0.001) {
        s.heap.scale.set(0.45 + 0.55 * f, 0.25 + 0.95 * f, 0.45 + 0.55 * f);
      }
    }

    // 提纯结晶：只有「已提纯」且纯度足够高才显示
    refinedCrystals.visible = d.refined && d.purity > 75;
    // 未提纯时，结晶盘上仍显示土硝色？用托盘上的父级物件即可；这里保持托盘。

    // 火药堆、引线、燃爆样品：任何一味为 0（威力 0）时产品不成立
    powderHeap.visible = powerOn;
    fuse.visible = powerOn;
    blastGroup.userData.sample.visible = powerOn;
    if (powerOn) {
      const s = 0.55 + 0.55 * intensity;
      powderHeap.scale.set(s, s, s);
      powderHeap.position.y = 0.30 + 0.34 * s;
    }

    // 灶膛里的余火：只做常驻的呼吸
    MAT.ember.opacity = 0.55 + 0.18 * Math.sin(sim.time * 2.8);
  }

  function update(dt, d) {
    const phase = (((sim.theta / TAU) % 1) + 1) % 1;
    const ignite = !!sim.p.ignite && d.power > 0.5;
    const intensity = clamp(d.power / 100, 0, 1);
    const t = sim.time;

    refresh(d);

    // 火药堆颗粒
    pileGrains.visible = d.power > 0.5;
    if (pileGrains.visible) {
      for (let i = 0; i < PILE_GRAIN_N; i++) {
        const b = pileGrainBase[i];
        pileGrainPos[i * 3] = b.x + Math.sin(t * 0.7 + b.phase) * 0.008;
        pileGrainPos[i * 3 + 1] = b.y + Math.sin(t * 1.1 + b.phase) * 0.01;
        pileGrainPos[i * 3 + 2] = b.z + Math.cos(t * 0.6 + b.phase) * 0.008;
      }
      pileGrainGeo.attributes.position.needsUpdate = true;
    }

    // 引线火星
    const fuseOn = ignite && phase < CONST.anim.fuseEnd;
    fuseSpark.visible = fuseOn;
    if (fuseOn) {
      const u = clamp(phase / CONST.anim.fuseEnd, 0, 1);
      const p = fuseCurve.getPointAt(u);
      fuseSpark.position.copy(p);
      fuseSpark.position.y += 0.03;
      const flicker = 0.75 + 0.25 * Math.sin(t * 20);
      fuseSpark.scale.setScalar(flicker);
    }

    // 火球
    const burstOn = ignite && phase >= CONST.anim.fuseEnd && phase < CONST.anim.burstEnd;
    fireball.visible = burstOn;
    if (burstOn) {
      const bt = (phase - CONST.anim.fuseEnd) / (CONST.anim.burstEnd - CONST.anim.fuseEnd);
      const s = (0.55 + 1.75 * bt) * (0.65 + 0.55 * intensity);
      fireball.scale.set(s * 2.8, s * 2.8, 1);
      fireball.material.opacity = (1 - bt) * 0.95;
    }

    // 烟
    smokePoints.visible = ignite;
    if (ignite) {
      for (let i = 0; i < SMOKE_N; i++) {
        const s = smokeSeeds[i];
        let age = phase - s.birth;
        if (age < 0) age += 1;
        if (age > s.life) {
          smokePos[i * 3] = 0; smokePos[i * 3 + 1] = -50; smokePos[i * 3 + 2] = 0;
          continue;
        }
        const tt = age * CONST.anim.period;
        const r = s.r0 + s.speed * tt;
        const wob = Math.sin(tt * 2.2 + s.wob) * s.wobAmp;
        smokePos[i * 3] = BLAST_ORIGIN.x + Math.cos(s.ang) * (r + wob);
        smokePos[i * 3 + 1] = BLAST_ORIGIN.y + 0.15 + s.rise * tt;
        smokePos[i * 3 + 2] = BLAST_ORIGIN.z + Math.sin(s.ang) * (r + wob);
      }
      smokeGeo.attributes.position.needsUpdate = true;
      smokeMat.opacity = 0.24 + 0.26 * intensity;
    }

    // 火星
    sparkPoints.visible = ignite;
    if (ignite) {
      for (let i = 0; i < SPARK_N; i++) {
        const s = sparkSeeds[i];
        let age = phase - s.birth;
        if (age < 0) age += 1;
        const active = age <= s.life && (i / SPARK_N) <= (0.35 + 0.65 * intensity);
        if (!active) {
          sparkPos[i * 3] = 0; sparkPos[i * 3 + 1] = -50; sparkPos[i * 3 + 2] = 0;
          continue;
        }
        const tt = age * CONST.anim.period;
        sparkPos[i * 3] = BLAST_ORIGIN.x + s.vx * tt;
        sparkPos[i * 3 + 1] = BLAST_ORIGIN.y + s.vy * tt - 4.6 * tt * tt;
        sparkPos[i * 3 + 2] = BLAST_ORIGIN.z + s.vz * tt;
        if (sparkPos[i * 3 + 1] < 0.02) sparkPos[i * 3 + 1] = -50;
      }
      sparkGeo.attributes.position.needsUpdate = true;
    }

    // 燃爆颗粒
    burstGrains.visible = ignite;
    if (ignite) {
      for (let i = 0; i < BURST_GRAIN_N; i++) {
        const s = burstGrainSeeds[i];
        let age = phase - s.birth;
        if (age < 0) age += 1;
        if (age > s.life) {
          burstGrainPos[i * 3] = 0; burstGrainPos[i * 3 + 1] = -50; burstGrainPos[i * 3 + 2] = 0;
          continue;
        }
        const tt = age * CONST.anim.period;
        burstGrainPos[i * 3] = BLAST_ORIGIN.x + s.vx * tt;
        burstGrainPos[i * 3 + 1] = BLAST_ORIGIN.y + s.vy * tt - 4.2 * tt * tt;
        burstGrainPos[i * 3 + 2] = BLAST_ORIGIN.z + s.vz * tt;
        if (burstGrainPos[i * 3 + 1] < 0.02) {
          burstGrainPos[i * 3 + 1] = -50;
        }
      }
      burstGrainGeo.attributes.position.needsUpdate = true;
    }
  }

  update(0, sim.derive());

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam() {
      if (last) refresh(sim.derive());
    },
  };
}
