/**
 * 治丝三维场景
 *
 * 坐标：X 由左（煮茧锅）到右（丝架 / 经耙），Y 向上，Z 为前后。
 * 主线：锅中煮茧 → 蚕茧上的细丝在锅上汇成一绪 → 送丝钩 → 大关车（缫车）
 *       → 丝卷 → 丝架 → 后方的经耙（牵经）。
 *
 * 视觉核心：
 *   · 缸里的茧数随「投茧数」实时变化；每枚茧拉出细线，在锅上方汇成一绪。
 *   · 缫车大轮与丝卷用 sim.theta 转动，丝的落点沿丝卷表面移动。
 *   · 炭火盆对应原文的「出水干」，由「炭火」开关控制。
 *   · 蒸汽与水滴用 Points 粒子表示。
 *
 * 画面是教学缩样：木架、轮径、丝长都不是涂本尺寸，见 data.js 的 E 级标注。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture, makeCanvas,
  box, cyl,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const C = CONST.scene;
  const pot = C.pot;
  const reel = C.reel;
  const guide = C.guide;
  const gather = C.gather;
  const brazier = C.brazier;
  const skein = C.skein;
  const warp = C.warp;

  /* ================= 贴图与材质 ================= */

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texBamboo = woodTexture('#b89a52', '#8a7038');
  const texStone = stoneTexture();
  const texGround = groundTexture();

  function silkTexture() {
    const c = makeCanvas(128);
    const g = c.getContext('2d');
    g.fillStyle = '#efe3c4'; g.fillRect(0, 0, 128, 128);
    for (let i = -128; i < 256; i += 8) {
      g.strokeStyle = 'rgba(180,153,103,0.55)';
      g.lineWidth = 1.3;
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 2);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  function dotTexture() {
    const c = makeCanvas(64);
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.4, 'rgba(255,255,255,0.6)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  const MAT = {
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    bamboo: new THREE.MeshStandardMaterial({ map: texBamboo, roughness: 0.8, metalness: 0.02 }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.95, metalness: 0 }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStone, color: 0x9b9488, roughness: 0.96 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.55, metalness: 0.75 }),
    pot: new THREE.MeshStandardMaterial({ color: 0x443a32, roughness: 0.62, metalness: 0.38, side: THREE.DoubleSide }),
    water: new THREE.MeshStandardMaterial({ color: 0x99774f, roughness: 0.34, metalness: 0.1, transparent: true, opacity: 0.8 }),
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1.0 }),
    cocoon: new THREE.MeshStandardMaterial({ color: 0xf1e3c2, roughness: 0.88, metalness: 0.02 }),
    bead: new THREE.MeshStandardMaterial({ color: 0xf8f1de, roughness: 0.72, metalness: 0.02 }),
    skein: new THREE.MeshStandardMaterial({ color: 0xeadfc2, roughness: 0.78, metalness: 0.03 }),
    spool: new THREE.MeshStandardMaterial({ map: silkTexture(), roughness: 0.78, metalness: 0.03 }),
    ember: new THREE.MeshStandardMaterial({ color: 0x2b1a12, emissive: 0xff4a12, emissiveIntensity: 1.35, roughness: 0.9 }),
    flame: new THREE.MeshBasicMaterial({ color: 0xff9838, transparent: true, opacity: 0.78, depthWrite: false }),
    stoveGlow: new THREE.MeshBasicMaterial({ color: 0xff6a1a }),
    hotspot: new THREE.MeshBasicMaterial({ color: 0xe0b060, transparent: true, opacity: 0.78, depthTest: false }),
    silkLine: new THREE.LineBasicMaterial({ color: 0xf3ead2, transparent: true, opacity: 0.95 }),
    threadLine: new THREE.LineBasicMaterial({ color: 0xfaf4e2, transparent: true, opacity: 1 }),
    warpLine: new THREE.LineBasicMaterial({ color: 0xeadfc2, transparent: true, opacity: 0.9 }),
  };

  const clipMats = [];
  const reg = (m) => { clipMats.push(m); return m; };
  for (const k of [
    'wood', 'woodDark', 'bamboo', 'stone', 'stoneDark', 'iron', 'pot', 'water',
    'ground', 'cocoon', 'bead', 'skein', 'spool', 'ember', 'flame', 'stoveGlow',
    'silkLine', 'threadLine', 'warpLine',
  ]) reg(MAT[k]);

  /* ================= 小工具 ================= */

  function addBox(parent, w, h, d, mat, x, y, z, cast = true) {
    const m = new THREE.Mesh(box(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function addCylZ(parent, r, len, mat, x, y, z, seg = 12) {
    const m = new THREE.Mesh(cyl(r, r, len, seg), mat);
    m.rotation.x = Math.PI / 2;
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function addCylX(parent, r, len, mat, x, y, z, seg = 12) {
    const m = new THREE.Mesh(cyl(r, r, len, seg), mat);
    m.rotation.z = Math.PI / 2;
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  /** 在两点之间架一根圆柱（杆、腿、斜撑）。 */
  function addBeam(parent, a, b, r, mat, seg = 8) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const m = new THREE.Mesh(cyl(r, r, len, seg), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  /* ================= 地面 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(44, 44), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  root.add(ground);

  /* ================= 煮茧锅与灶 ================= */

  const stove = addBox(root, C.stove.w, C.stove.h, C.stove.d, MAT.stone, pot.x, C.stove.h / 2, pot.z);
  stove.receiveShadow = true;
  // 灶口（火膛）
  addBox(root, 0.56, 0.3, 0.04, MAT.stoneDark, pot.x, 0.27, pot.z + C.stove.d / 2 + 0.02);
  const stoveGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.2), MAT.stoveGlow);
  stoveGlow.position.set(pot.x, 0.27, pot.z + C.stove.d / 2 + 0.045);
  root.add(stoveGlow);

  // 锅身（开口圆柱）与锅底
  const potH = pot.height;
  const potWall = new THREE.Mesh(new THREE.CylinderGeometry(pot.rTop, pot.rBottom, potH, 28, 1, true), MAT.pot);
  potWall.position.set(pot.x, pot.baseY + potH / 2, pot.z);
  potWall.castShadow = true;
  potWall.receiveShadow = true;
  root.add(potWall);
  const potBottom = new THREE.Mesh(new THREE.CircleGeometry(pot.rBottom, 28), MAT.pot);
  potBottom.rotation.x = -Math.PI / 2;
  potBottom.position.set(pot.x, pot.baseY + 0.005, pot.z);
  root.add(potBottom);
  // 锅沿
  const potRim = new THREE.Mesh(new THREE.TorusGeometry(pot.rTop, 0.035, 8, 32), MAT.iron);
  potRim.rotation.x = Math.PI / 2;
  potRim.position.set(pot.x, pot.rimY, pot.z);
  potRim.castShadow = true;
  root.add(potRim);

  // 汤面
  const water = new THREE.Mesh(new THREE.CircleGeometry(pot.rTop * 0.93, 28), MAT.water);
  water.rotation.x = -Math.PI / 2;
  water.position.set(pot.x, pot.waterY, pot.z);
  root.add(water);

  /* ================= 蚕茧（InstancedMesh）与丝绪线 ================= */

  const cocoonGeo = new THREE.SphereGeometry(0.05, 10, 8);
  const cocoonMesh = new THREE.InstancedMesh(cocoonGeo, MAT.cocoon, C.maxCocoons);
  cocoonMesh.castShadow = true;
  cocoonMesh.receiveShadow = true;
  cocoonMesh.frustumCulled = false;
  root.add(cocoonMesh);

  const maxFil = C.maxCocoons;
  const filamentPos = new Float32Array(maxFil * 2 * 3);
  const filamentGeo = new THREE.BufferGeometry();
  filamentGeo.setAttribute('position', new THREE.BufferAttribute(filamentPos, 3));
  filamentGeo.setDrawRange(0, 0);
  const filamentLines = new THREE.LineSegments(filamentGeo, MAT.silkLine);
  filamentLines.frustumCulled = false;
  root.add(filamentLines);

  // 合并后的主丝：汇合点 → 送丝钩 → 丝卷
  const threadPos = new Float32Array(3 * 3);
  const threadGeo = new THREE.BufferGeometry();
  threadGeo.setAttribute('position', new THREE.BufferAttribute(threadPos, 3));
  const threadLine = new THREE.Line(threadGeo, MAT.threadLine);
  threadLine.frustumCulled = false;
  root.add(threadLine);

  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), MAT.bead);
  bead.position.set(gather.x, gather.y, gather.z);
  bead.castShadow = true;
  root.add(bead);

  const cocoonPositions = [];
  const cocoonTmp = new THREE.Object3D();
  let lastCocoons = -1;

  function rebuildCocoons(count) {
    const n = Math.min(Math.max(0, count), C.maxCocoons);
    cocoonMesh.count = n;
    cocoonPositions.length = 0;

    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n;
      const r = 0.13 + 0.29 * Math.sqrt(f);
      const a = i * 2.399963 + 0.57;
      const x = pot.x + Math.cos(a) * r;
      const z = pot.z + Math.sin(a) * r;
      const y = pot.waterY + 0.038;
      cocoonPositions.push({ x, y, z });

      cocoonTmp.position.set(x, y, z);
      cocoonTmp.rotation.set(
        0.2 * Math.sin(i * 1.7),
        a * 1.6,
        0.18 * Math.cos(i * 1.3),
      );
      cocoonTmp.scale.set(1.06, 0.64, 0.84);
      cocoonTmp.updateMatrix();
      cocoonMesh.setMatrixAt(i, cocoonTmp.matrix);
    }
    cocoonMesh.instanceMatrix.needsUpdate = true;

    // 每枚茧一根细线，拉到锅上方的汇合点
    for (let i = 0; i < n; i++) {
      const p = cocoonPositions[i];
      const o = i * 6;
      filamentPos[o + 0] = p.x;
      filamentPos[o + 1] = p.y + 0.025;
      filamentPos[o + 2] = p.z;
      filamentPos[o + 3] = gather.x;
      filamentPos[o + 4] = gather.y;
      filamentPos[o + 5] = gather.z;
    }
    filamentGeo.attributes.position.needsUpdate = true;
    filamentGeo.setDrawRange(0, n * 2);
    filamentLines.visible = n > 0;
    bead.visible = n > 0;
  }

  /* ================= 送丝钩与磨木 ================= */

  const guideG = new THREE.Group();
  root.add(guideG);
  for (const z of [-0.34, 0.34]) {
    addBox(guideG, 0.085, 1.58, 0.085, MAT.wood, guide.x, 0.79, z);
  }
  addCylZ(guideG, 0.045, 0.78, MAT.bamboo, guide.x, 1.56, 0);
  // 磨木：横向木条，让丝排匀
  addCylZ(guideG, 0.04, 0.82, MAT.bamboo, guide.x + 0.2, guide.y - 0.13, 0);
  // 悬下的送丝小环（孔轴沿 X，丝从中间穿过）
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 8, 18), MAT.iron);
  eye.rotation.y = Math.PI / 2;
  eye.position.set(guide.x, guide.y, guide.z);
  guideG.add(eye);
  // 星丁头（竹针眼/绕线柱）的示意
  addCylZ(guideG, 0.03, 0.12, MAT.bamboo, guide.x - 0.16, guide.y + 0.02, 0, 8);

  /* ================= 缫车（大关车） ================= */

  // 两组脚架
  for (const z of reel.supportZ) {
    addBeam(root,
      new THREE.Vector3(reel.x - 0.38, 0.02, z),
      new THREE.Vector3(reel.x, reel.y - 0.04, z),
      0.055, MAT.woodDark);
    addBeam(root,
      new THREE.Vector3(reel.x + 0.38, 0.02, z),
      new THREE.Vector3(reel.x, reel.y - 0.04, z),
      0.055, MAT.woodDark);
    addBox(root, 0.16, 0.14, 0.14, MAT.wood, reel.x, reel.y + 0.01, z);
  }
  // 下横枋与中横枋
  addCylZ(root, 0.05, 1.46, MAT.woodDark, reel.x, 0.08, 0);
  addCylZ(root, 0.045, 1.4, MAT.wood, reel.x, 1.02, 0);

  const reelSpin = new THREE.Group();
  reelSpin.position.set(reel.x, reel.y, 0);
  root.add(reelSpin);

  // 横轴
  addCylZ(reelSpin, 0.055, 1.32, MAT.woodDark, 0, 0, 0, 10);
  // 大轮
  const wheelR = reel.wheelR;
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(wheelR, 0.055, 8, 40), MAT.woodDark);
  wheelRim.position.z = reel.wheelZ;
  wheelRim.castShadow = true;
  reelSpin.add(wheelRim);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    addBeam(reelSpin,
      new THREE.Vector3(0, 0, reel.wheelZ),
      new THREE.Vector3(Math.cos(a) * wheelR * 0.96, Math.sin(a) * wheelR * 0.96, reel.wheelZ),
      0.032, i % 2 ? MAT.wood : MAT.woodDark);
  }
  addCylZ(reelSpin, 0.11, 0.18, MAT.woodDark, 0, 0, reel.wheelZ, 14);

  // 丝卷（带绕丝纹）
  const spool = new THREE.Mesh(new THREE.CylinderGeometry(reel.spoolR, reel.spoolR, reel.spoolLen, 28, 1), MAT.spool);
  spool.rotation.x = Math.PI / 2;
  spool.position.set(0, 0, reel.spoolZ);
  spool.castShadow = true;
  reelSpin.add(spool);
  for (const zz of [-1, 1]) {
    addCylZ(reelSpin, reel.spoolR + 0.05, 0.035, MAT.wood, 0, 0, reel.spoolZ + zz * (reel.spoolLen / 2 + 0.02), 20);
  }

  // 丝卷端面的小标记，转起来更容易看出绕丝（随 reelSpin 一起转）
  const spoolMark = new THREE.Mesh(new THREE.BoxGeometry(0.018, reel.spoolR * 1.5, 0.02), MAT.bead);
  spoolMark.position.set(reel.spoolR + 0.035, 0, reel.spoolZ + reel.spoolLen / 2 + 0.05);
  reelSpin.add(spoolMark);

  /* ================= 炭火盆（出水干） ================= */

  // 盆
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(brazier.r, brazier.r * 0.7, 0.3, 20, 1, true), MAT.iron);
  bowl.position.set(brazier.x, brazier.y + 0.2, brazier.z);
  bowl.castShadow = true;
  root.add(bowl);
  const bowlBottom = new THREE.Mesh(new THREE.CircleGeometry(brazier.r * 0.7, 20), MAT.iron);
  bowlBottom.rotation.x = -Math.PI / 2;
  bowlBottom.position.set(brazier.x, brazier.y + 0.06, brazier.z);
  root.add(bowlBottom);
  const bowlRim = new THREE.Mesh(new THREE.TorusGeometry(brazier.r, 0.025, 6, 24), MAT.iron);
  bowlRim.rotation.x = Math.PI / 2;
  bowlRim.position.set(brazier.x, brazier.y + 0.35, brazier.z);
  root.add(bowlRim);

  const fireVisual = new THREE.Group();
  fireVisual.position.set(brazier.x, brazier.y, brazier.z);
  root.add(fireVisual);

  const embers = new THREE.Mesh(new THREE.CircleGeometry(brazier.r * 0.82, 18), MAT.ember);
  embers.rotation.x = -Math.PI / 2;
  embers.position.y = 0.285;
  fireVisual.add(embers);

  const flames = [];
  for (let i = 0; i < 4; i++) {
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.18, 8), MAT.flame);
    fl.position.set(
      Math.cos(i * 1.7) * 0.1,
      0.38,
      Math.sin(i * 1.7) * 0.1,
    );
    fireVisual.add(fl);
    flames.push(fl);
  }
  const fireLight = new THREE.PointLight(0xff7a2a, 1.0, 3.0, 2);
  fireLight.position.set(0, 0.52, 0);
  fireVisual.add(fireLight);

  /* ================= 丝架（调丝 / 络丝） ================= */

  const skeinG = new THREE.Group();
  root.add(skeinG);
  for (const z of [skein.z - 0.46, skein.z + 0.46]) {
    addBox(skeinG, 0.085, 1.75, 0.085, MAT.wood, skein.x, 0.875, z);
  }
  addCylZ(skeinG, 0.05, 1.0, MAT.woodDark, skein.x, 1.62, skein.z);
  for (let i = 0; i < skein.count; i++) {
    const z = skein.z + (i - (skein.count - 1) / 2) * 0.28;
    const loop = new THREE.Mesh(new THREE.TorusGeometry(skein.r, 0.035, 8, 24), MAT.skein);
    loop.position.set(skein.x, skein.y, z);
    loop.scale.y = 1.25;
    loop.castShadow = true;
    skeinG.add(loop);
    // 挂绳
    addBeam(skeinG,
      new THREE.Vector3(skein.x, skein.y + skein.r * 1.25 + 0.01, z),
      new THREE.Vector3(skein.x, 1.62, z),
      0.008, MAT.bead, 6);
  }

  /* ================= 经耙（牵经） ================= */

  const warpG = new THREE.Group();
  root.add(warpG);
  for (const sx of [-1, 1]) {
    addBox(warpG, 0.085, warp.topY - warp.bottomY + 0.35, 0.085,
      MAT.wood, warp.x + sx * warp.halfW, (warp.topY + warp.bottomY) / 2, warp.z);
  }
  addCylX(warpG, 0.04, warp.halfW * 2 + 0.12, MAT.woodDark, warp.x, warp.topY, warp.z);
  addCylX(warpG, 0.04, warp.halfW * 2 + 0.12, MAT.woodDark, warp.x, warp.bottomY, warp.z);
  // 溜眼横木
  addCylX(warpG, 0.035, warp.halfW * 2 + 0.05, MAT.bamboo, warp.x, warp.topY - 0.22, warp.z + 0.04);
  addCylX(warpG, 0.035, warp.halfW * 2 + 0.05, MAT.bamboo, warp.x, warp.bottomY + 0.18, warp.z + 0.04);

  const warpThreadCount = Math.max(2, warp.threads);
  const warpPos = new Float32Array(warpThreadCount * 2 * 3);
  for (let i = 0; i < warpThreadCount; i++) {
    const x = warp.x - warp.halfW + 0.06 + (i / (warpThreadCount - 1)) * (warp.halfW * 2 - 0.12);
    const o = i * 6;
    warpPos[o + 0] = x; warpPos[o + 1] = warp.topY - 0.02; warpPos[o + 2] = warp.z;
    warpPos[o + 3] = x; warpPos[o + 4] = warp.bottomY + 0.02; warpPos[o + 5] = warp.z;
  }
  const warpGeo = new THREE.BufferGeometry();
  warpGeo.setAttribute('position', new THREE.BufferAttribute(warpPos, 3));
  const warpLines = new THREE.LineSegments(warpGeo, MAT.warpLine);
  warpLines.frustumCulled = false;
  warpG.add(warpLines);

  /* ================= 蒸汽与水滴粒子 ================= */

  const dotTex = dotTexture();
  let rndSeed = 20260317;
  const rnd = () => {
    rndSeed = (rndSeed * 1664525 + 1013904223) >>> 0;
    return rndSeed / 4294967296;
  };

  // 蒸汽
  const STEAM_N = 80;
  const steamPos = new Float32Array(STEAM_N * 3);
  const steamSeeds = [];
  for (let i = 0; i < STEAM_N; i++) {
    steamSeeds.push({
      x: (rnd() - 0.5) * 1.0,
      z: (rnd() - 0.5) * 1.0,
      phase: rnd(),
      speed: 0.6 + rnd() * 0.6,
      wob: rnd() * TAU,
    });
  }
  const steamGeo = new THREE.BufferGeometry();
  steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPos, 3));
  const steamMat = new THREE.PointsMaterial({
    map: dotTex, color: 0xf4f1e8, size: 0.24, transparent: true, opacity: 0.22,
    depthWrite: false, sizeAttenuation: true,
  });
  const steamPoints = new THREE.Points(steamGeo, steamMat);
  steamPoints.frustumCulled = false;
  root.add(steamPoints);

  // 水滴
  const DROP_N = 64;
  const dropPos = new Float32Array(DROP_N * 3);
  const dropSeeds = [];
  for (let i = 0; i < DROP_N; i++) {
    const a = rnd() * TAU;
    const r = 0.43 + rnd() * 0.18;
    dropSeeds.push({
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      phase: rnd(),
      speed: 0.35 + rnd() * 0.35,
    });
  }
  const dropGeo = new THREE.BufferGeometry();
  dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3));
  const dropMat = new THREE.PointsMaterial({
    map: dotTex, color: 0xcfe8f0, size: 0.045, transparent: true, opacity: 0.62,
    depthWrite: false, sizeAttenuation: true,
  });
  const dropPoints = new THREE.Points(dropGeo, dropMat);
  dropPoints.frustumCulled = false;
  root.add(dropPoints);

  let effectTime = 0;

  /* ================= 热点 ================= */

  const hotspotGeo = new THREE.SphereGeometry(0.045, 14, 10);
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
    cocoon: addHotspot('cocoon', pot.x + 0.12, pot.waterY + 0.22, pot.z + 0.28),
    pot: addHotspot('pot', pot.x + 0.46, pot.rimY + 0.12, pot.z + 0.42),
    silk: addHotspot('silk', gather.x, gather.y + 0.1, gather.z),
    guide: addHotspot('guide', guide.x, guide.y + 0.26, guide.z),
    fire: addHotspot('fire', brazier.x, brazier.y + 0.62, brazier.z),
    reel: addHotspot('reel', reel.x, reel.y + reel.wheelR + 0.14, reel.wheelZ),
    skein: addHotspot('skein', skein.x, skein.y + 0.48, skein.z),
    warp: addHotspot('warp', warp.x, warp.topY + 0.08, warp.z),
    frame: addHotspot('frame', reel.x - 0.42, 0.42, reel.supportZ[1]),
  };

  /* ================= 剖切 ================= */

  // 沿 Z 切：法向 (0,0,−1)，常数 = 切面 z；切掉 z > 切面 的前半。
  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
  function setClipping(on, zPos) {
    clipPlane.constant = zPos;
    for (const m of clipMats) {
      m.clippingPlanes = on ? [clipPlane] : null;
      m.clipShadows = on;
      m.needsUpdate = true;
    }
  }

  /* ================= 参数同步 ================= */

  let lastFire = null;

  function sync(d) {
    if (d.cocoons !== lastCocoons) {
      lastCocoons = d.cocoons;
      rebuildCocoons(d.cocoons);
    }
    const fireOn = !!d.fire;
    if (fireOn !== lastFire) {
      lastFire = fireOn;
      fireVisual.visible = fireOn;
    }
  }

  function updateThread(simTheta) {
    const a = simTheta;
    const r = reel.spoolR + 0.03;
    const sx = reel.x + Math.cos(a) * r;
    const sy = reel.y + Math.sin(a) * r;
    const sz = reel.spoolZ + 0.02;
    threadPos[0] = gather.x; threadPos[1] = gather.y; threadPos[2] = gather.z;
    threadPos[3] = guide.x;  threadPos[4] = guide.y;  threadPos[5] = guide.z;
    threadPos[6] = sx;       threadPos[7] = sy;       threadPos[8] = sz;
    threadGeo.attributes.position.needsUpdate = true;
  }

  function updateEffects(dt, d) {
    effectTime += dt;

    // 蒸汽：从汤面升起，越高越散
    const tempWarmth = clamp((d.temp - 50) / 50, 0, 1);
    steamMat.opacity = 0.11 + 0.13 * tempWarmth;
    for (let i = 0; i < STEAM_N; i++) {
      const s = steamSeeds[i];
      const life = (effectTime * 0.22 * s.speed + s.phase) % 1;
      const spread = 0.05 + 0.14 * life;
      const o = i * 3;
      steamPos[o + 0] = pot.x + s.x + Math.sin(effectTime * 0.8 + s.wob) * spread;
      steamPos[o + 1] = pot.waterY + 0.05 + life * 1.15;
      steamPos[o + 2] = pot.z + s.z + Math.cos(effectTime * 0.7 + s.wob) * spread;
    }
    steamGeo.attributes.position.needsUpdate = true;

    // 水滴：沿锅沿下落
    for (let i = 0; i < DROP_N; i++) {
      const s = dropSeeds[i];
      const life = (effectTime * 0.55 * s.speed + s.phase) % 1;
      const o = i * 3;
      dropPos[o + 0] = pot.x + s.x;
      dropPos[o + 1] = pot.rimY + 0.12 - life * 0.3;
      dropPos[o + 2] = pot.z + s.z;
    }
    dropGeo.attributes.position.needsUpdate = true;

    // 火焰抖动
    if (fireVisual.visible) {
      for (let i = 0; i < flames.length; i++) {
        const f = 0.85 + 0.2 * Math.sin(effectTime * 9 + i * 2.1);
        flames[i].scale.y = f;
        flames[i].position.y = 0.37 + 0.02 * Math.sin(effectTime * 7 + i * 1.4);
      }
      fireLight.intensity = 0.9 + 0.14 * Math.sin(effectTime * 8.3);
    }
  }

  /* ================= 每帧更新 ================= */

  function update(dt, d) {
    sync(d);
    reelSpin.rotation.z = sim.theta;
    updateThread(sim.theta);
    updateEffects(dt, d);
  }

  function onParam() {
    sync(sim.derive());
  }

  // 初始化：先按当前参数搭好茧数、丝线、炭火。
  sync(sim.derive());
  reelSpin.rotation.z = sim.theta;
  updateThread(sim.theta);
  updateEffects(0, sim.derive());

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam,
  };
}
