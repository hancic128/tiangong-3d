/**
 * 珠玉三维场景
 *
 * 坐标：X 从左（珠池、河蚌）到右（玉璧、铁刀、水盆、宝井），Y 向上，Z 为前后。
 * 叙事线：珠池里的蚌 → 珠层（中央展示珠的同心层）→ 珠；玉璧 → 铁刀划刻 →
 *         水盆浮沉/掂重 → 宝井中的宝石。
 *
 * 视觉核心：
 *   · 展示珠按「育珠年数」缩放，珠层同心球表示层数；材质用
 *     MeshPhysicalMaterial 的 iridescence（薄膜近似）表现光泽，剖视时露出同心环。
 *   · 玉璧随「真玉/仿玉」切换材质；仿玉时，铁刀位置出现一条刻痕。
 *   · 水盆、池塘用共享的 makeWater；水盆里放同体积的样品，让「都沉下去」可见。
 *
 * 所有几何位置取自 data.js 的 CONST.scene；画面是教学缩样，不是文物实测尺寸。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture, makeWater, makeCanvas,
  box, cyl,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** 小型确定性随机数，避免每次刷新纹理/散石的差异太大。 */
function makeRand(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

/** 玉的斑驳纹理（E：纯装饰，不是某块玉的实测花纹）。 */
function jadeTexture(rand) {
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#5f9569');
  grad.addColorStop(0.5, '#4d865b');
  grad.addColorStop(1, '#6a9d72');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 34; i++) {
    const x0 = rand() * 256;
    const y0 = rand() * 256;
    g.strokeStyle = rand() > 0.5 ? 'rgba(190,220,180,0.16)' : 'rgba(28,70,45,0.16)';
    g.lineWidth = 1 + rand() * 2.2;
    g.beginPath();
    g.moveTo(x0, y0);
    g.bezierCurveTo(x0 + 30 + rand() * 30, y0 - 25, x0 + 60, y0 + 35, x0 + 90 + rand() * 50, y0 + 10);
    g.stroke();
  }
  for (let i = 0; i < 900; i++) {
    g.fillStyle = rand() > 0.5 ? 'rgba(220,235,210,0.10)' : 'rgba(30,70,45,0.10)';
    g.beginPath();
    g.arc(rand() * 256, rand() * 256, rand() * 2 + 0.4, 0, TAU);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const C = CONST.scene;
  const J = CONST.jade;
  const rand = makeRand(20260418);

  /* ================= 贴图与材质 ================= */

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texStone = stoneTexture();
  const texGround = groundTexture();

  const MAT = {
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.92, metalness: 0 }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStone, color: 0x9b9488, roughness: 0.96 }),
    rock: new THREE.MeshStandardMaterial({ map: texStone, color: 0x9c9588, roughness: 0.98 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.5, metalness: 0.78 }),
    brass: new THREE.MeshStandardMaterial({ color: 0x9a7a3a, roughness: 0.45, metalness: 0.65 }),
    shellOuter: new THREE.MeshStandardMaterial({ color: 0xa89770, roughness: 0.78, metalness: 0.02, side: THREE.DoubleSide }),
    shellSmall: new THREE.MeshStandardMaterial({ color: 0x8f8468, roughness: 0.86, metalness: 0.02 }),
    mantle: new THREE.MeshStandardMaterial({ color: 0xcb9b82, roughness: 0.62, metalness: 0.02 }),
    reed: new THREE.MeshStandardMaterial({ color: 0x6e7a4a, roughness: 1, side: THREE.DoubleSide }),
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1 }),
    pondBed: new THREE.MeshStandardMaterial({ color: 0x4f5a50, roughness: 0.95 }),
    basinWater: new THREE.MeshPhysicalMaterial({ color: 0x6a9aa2, roughness: 0.1, metalness: 0.02, transparent: true, opacity: 0.62 }),
    wellDark: new THREE.MeshBasicMaterial({ color: 0x18211f }),
    gemCloth: new THREE.MeshStandardMaterial({ color: 0x4b2b2f, roughness: 0.95 }),
  };

  // 展示珠的内层材质（未注册剪切，让剖视时的同心环永远可见）
  const layerColors = [0xe7dac0, 0xf3ddd5, 0xe3edf0, 0xf4e8cd, 0xfff8ee];
  const layerMats = layerColors.map((color) => new THREE.MeshStandardMaterial({
    color, roughness: 0.58, metalness: 0.02, side: THREE.DoubleSide,
  }));

  const nacreMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.18,
    metalness: 0.0,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
    iridescence: 0.9,
    iridescenceIOR: 1.53,
    iridescenceThicknessRange: [260, 480],
    side: THREE.DoubleSide,
  });

  const shellNacreMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbf3e6,
    roughness: 0.26,
    metalness: 0.0,
    clearcoat: 0.6,
    clearcoatRoughness: 0.2,
    iridescence: 0.55,
    iridescenceIOR: 1.53,
    iridescenceThicknessRange: [260, 440],
    side: THREE.BackSide,
  });

  const jadeMat = new THREE.MeshPhysicalMaterial({
    map: jadeTexture(rand),
    color: 0xffffff,
    roughness: J.trueRoughness,
    metalness: 0.0,
    clearcoat: 0.5,
    clearcoatRoughness: 0.3,
    sheen: 0.35,
    sheenColor: 0x9fd0a0,
  });

  const fakeJadeMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8ede7,
    roughness: J.fakeRoughness,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    transparent: true,
    opacity: 0.68,
    side: THREE.FrontSide,
  });

  // 剪切材质集合（剖视用）
  const clipMats = [];
  const reg = (m) => { clipMats.push(m); return m; };
  for (const k of ['ground', 'wood', 'woodDark', 'stone', 'stoneDark', 'rock', 'iron', 'brass',
    'shellOuter', 'shellSmall', 'mantle']) {
    reg(MAT[k]);
  }
  for (const m of layerMats) reg(m);
  reg(shellNacreMat);
  reg(nacreMat);
  reg(jadeMat);
  reg(fakeJadeMat);

  /* ================= 小工具 ================= */

  function addMesh(parent, geo, mat, x, y, z, cast = true, receive = true) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = receive;
    parent.add(m);
    return m;
  }

  function addBeam(parent, a, b, r, mat, seg = 8) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = Math.max(1e-4, dir.length());
    const m = new THREE.Mesh(cyl(r, r, len, seg), mat);
    m.position.copy(a).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  /* ================= 地面与路径 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(52, 52), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  root.add(ground);

  // 一条浅浅的卵石路，把珠池与中央展示台连起来
  {
    const geo = new THREE.CircleGeometry(0.34, 7);
    const mat = MAT.stoneDark;
    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      const px = -1.55 + t * 1.15;
      const pz = 0.75 + Math.sin(t * Math.PI) * 0.22;
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = rand() * TAU;
      m.position.set(px, 0.012, pz);
      m.scale.set(1, 0.75 + rand() * 0.35, 1);
      m.receiveShadow = true;
      root.add(m);
    }
  }

  /* ================= 珠池 ================= */

  const pond = C.pond;

  // 池底
  {
    const bed = new THREE.Mesh(new THREE.CircleGeometry(1, 56), MAT.pondBed);
    bed.rotation.x = -Math.PI / 2;
    bed.position.set(pond.x, 0.02, pond.z);
    bed.scale.set(pond.rx, pond.rz, 1);
    bed.receiveShadow = true;
    root.add(bed);
  }

  // 水面（椭圆：CircleGeometry 在 XZ 平面缩放）
  const { material: pondWaterMat, uniforms: pondWaterU } = makeWater({
    color: 0x3f6f7a, foam: 0xd8e6e3,
  });
  {
    const water = new THREE.Mesh(new THREE.CircleGeometry(1, 64), pondWaterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(pond.x, pond.waterY, pond.z);
    water.scale.set(pond.rx, pond.rz, 1);
    root.add(water);
  }

  // 池岸石块（实例化）
  {
    const count = 28;
    const geo = new THREE.IcosahedronGeometry(0.18, 0);
    const rocks = new THREE.InstancedMesh(geo, MAT.rock, count);
    const o = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + rand() * 0.09;
      const s = 0.55 + rand() * 0.75;
      o.position.set(
        pond.x + Math.cos(a) * pond.rx * (1.02 + rand() * 0.05),
        0.05 + rand() * 0.05,
        pond.z + Math.sin(a) * pond.rz * (1.02 + rand() * 0.05),
      );
      o.rotation.set(rand() * 2, rand() * 2, rand() * 2);
      o.scale.set(s, s * (0.55 + rand() * 0.35), s * (0.8 + rand() * 0.3));
      o.updateMatrix();
      rocks.setMatrixAt(i, o.matrix);
    }
    rocks.instanceMatrix.needsUpdate = true;
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    root.add(rocks);
  }

  // 池边芦苇（实例化小锥）
  {
    const count = 26;
    const geo = new THREE.ConeGeometry(0.016, 0.52, 4);
    const reeds = new THREE.InstancedMesh(geo, MAT.reed, count);
    const o = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const side = rand() > 0.55 ? 1 : -1;
      const a = side > 0 ? -0.15 + rand() * 1.1 : Math.PI - 0.15 + rand() * 1.1;
      const x = pond.x + Math.cos(a) * pond.rx * (0.88 + rand() * 0.16);
      const z = pond.z + Math.sin(a) * pond.rz * (0.88 + rand() * 0.16);
      const h = 0.65 + rand() * 0.55;
      o.position.set(x, 0.06 + 0.26 * h, z);
      o.rotation.set(0, rand() * TAU, (rand() - 0.5) * 0.18);
      o.scale.set(1, h, 1);
      o.updateMatrix();
      reeds.setMatrixAt(i, o.matrix);
    }
    reeds.instanceMatrix.needsUpdate = true;
    reeds.castShadow = true;
    root.add(reeds);
  }

  // 池中散置的小蚌（闭合，实例化）
  {
    const count = C.musselSmall.count;
    const geo = new THREE.SphereGeometry(1, 12, 8);
    const mussels = new THREE.InstancedMesh(geo, MAT.shellSmall, count);
    const o = new THREE.Object3D();
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < 200) {
      guard++;
      const a = rand() * TAU;
      const r = Math.sqrt(rand()) * 0.78;
      const x = pond.x + Math.cos(a) * pond.rx * r;
      const z = pond.z + Math.sin(a) * pond.rz * r;
      if (Math.hypot(x - C.heroMussel.x, z - C.heroMussel.z) < 0.85) continue;
      const s = 0.65 + rand() * 0.6;
      o.position.set(x, pond.waterY - 0.035, z);
      o.rotation.set(0.06, rand() * TAU, (rand() - 0.5) * 0.2);
      o.scale.set(0.15 * s, 0.065 * s, 0.12 * s);
      o.updateMatrix();
      mussels.setMatrixAt(placed, o.matrix);
      placed++;
    }
    mussels.count = placed;
    mussels.instanceMatrix.needsUpdate = true;
    mussels.castShadow = true;
    mussels.receiveShadow = true;
    root.add(mussels);
  }

  /* ================= 主蚌（打开的两片壳） ================= */

  const hero = C.heroMussel;
  const musselG = new THREE.Group();
  musselG.position.set(hero.x, hero.y, hero.z);
  musselG.rotation.y = 0.2;
  root.add(musselG);

  const shellR = hero.shellR;
  const topGeo = new THREE.SphereGeometry(shellR, 36, 18, 0, TAU, 0, Math.PI / 2);
  const bottomGeo = new THREE.SphereGeometry(shellR, 36, 18, 0, TAU, Math.PI / 2, Math.PI / 2);
  const topInnerGeo = new THREE.SphereGeometry(shellR * 0.965, 36, 18, 0, TAU, 0, Math.PI / 2);
  const bottomInnerGeo = new THREE.SphereGeometry(shellR * 0.965, 36, 18, 0, TAU, Math.PI / 2, Math.PI / 2);

  // 下壳
  addMesh(musselG, bottomGeo, MAT.shellOuter, 0, 0, 0);
  addMesh(musselG, bottomInnerGeo, shellNacreMat, 0, 0, 0, false);
  // 铰链在壳后缘
  addMesh(musselG, cyl(0.045, 0.045, shellR * 0.5, 10), MAT.shellOuter, 0, 0, -shellR).rotation.z = Math.PI / 2;

  // 外套膜与壳内珍珠
  {
    const mantle = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), MAT.mantle);
    mantle.scale.set(shellR * 0.76, shellR * 0.20, shellR * 0.68);
    mantle.position.set(0, -shellR * 0.14, shellR * 0.08);
    mantle.castShadow = true;
    mantle.receiveShadow = true;
    musselG.add(mantle);
  }

  const heroPearl = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), nacreMat);
  heroPearl.position.set(0, -shellR * 0.08, shellR * 0.12);
  heroPearl.castShadow = true;
  musselG.add(heroPearl);

  // 上壳：绕后缘铰链打开（局部 +Z 朝前）
  const topValve = new THREE.Group();
  topValve.position.set(0, 0, -shellR);
  musselG.add(topValve);
  {
    addMesh(topValve, topGeo, MAT.shellOuter, 0, 0, shellR);
    addMesh(topValve, topInnerGeo, shellNacreMat, 0, 0, shellR, false);
    topValve.rotation.x = -hero.open;
  }

  /* ================= 中央展示珠 ================= */

  const disp = C.pearlDisplay;
  const ped = new THREE.Group();
  ped.position.set(disp.x, 0, disp.z);
  root.add(ped);
  // 石座、木柱、托盘
  addMesh(ped, new THREE.CylinderGeometry(0.55, 0.7, 0.16, 28), MAT.stoneDark, 0, 0.08, 0);
  addMesh(ped, new THREE.CylinderGeometry(0.11, 0.16, disp.pedestalH - 0.2, 14), MAT.woodDark, 0, (disp.pedestalH + 0.16) / 2, 0);
  addMesh(ped, new THREE.CylinderGeometry(0.34, 0.28, 0.09, 28), MAT.wood, 0, disp.pedestalH - 0.01, 0);
  addMesh(ped, new THREE.TorusGeometry(0.38, 0.025, 8, 36), MAT.brass, 0, disp.pedestalH + 0.03, 0)
    .rotation.x = Math.PI / 2;

  const pearlSpin = new THREE.Group();
  pearlSpin.position.set(disp.x, disp.y, disp.z);
  root.add(pearlSpin);

  // 展示珠的同心层：0–1 比例
  const layerFracs = [0.28, 0.50, 0.70, 0.88, 1.0];
  const layerGeo = new THREE.SphereGeometry(1, 48, 32);
  const pearlLayers = [];
  layerFracs.forEach((frac, i) => {
    const mat = i === layerFracs.length - 1 ? nacreMat : layerMats[i];
    const mesh = new THREE.Mesh(layerGeo, mat);
    mesh.castShadow = i === layerFracs.length - 1;
    mesh.receiveShadow = true;
    pearlSpin.add(mesh);
    pearlLayers.push({ mesh, frac });
  });

  // 让展示珠有一圈小托爪，避免它看起来悬空
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.45;
    const x = Math.cos(a) * 0.24;
    const z = Math.sin(a) * 0.24;
    addBeam(ped,
      new THREE.Vector3(x, disp.pedestalH + 0.02, z),
      new THREE.Vector3(x * 1.4, disp.y - 0.30, z * 1.4),
      0.018, MAT.brass, 6);
  }

  // 一盏小点光，突出珍珠的虹彩
  const pearlLight = new THREE.PointLight(0xfff1dc, 0.65, 4.2, 2);
  pearlLight.position.set(disp.x + 0.4, disp.y + 1.0, disp.z + 1.0);
  root.add(pearlLight);

  /* ================= 玉璧 ================= */

  const jadeC = C.jade;
  const jadeG = new THREE.Group();
  jadeG.position.set(jadeC.x, jadeC.y, jadeC.z);
  root.add(jadeG);

  // 玉璧：带孔的扁圆，挤出一个厚度
  const jadeShape = new THREE.Shape();
  jadeShape.absarc(0, 0, jadeC.outerR, 0, TAU, false);
  const jadeHole = new THREE.Path();
  jadeHole.absarc(0, 0, jadeC.innerR, 0, TAU, true);
  jadeShape.holes.push(jadeHole);
  const jadeGeo = new THREE.ExtrudeGeometry(jadeShape, {
    depth: jadeC.thickness, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02,
    bevelSegments: 2, curveSegments: 48, steps: 1,
  });
  jadeGeo.translate(0, 0, -jadeC.thickness / 2);

  const jadeMesh = new THREE.Mesh(jadeGeo, jadeMat);
  jadeMesh.castShadow = true;
  jadeMesh.receiveShadow = true;
  jadeG.add(jadeMesh);

  // 玉璧下的石座
  addMesh(root, new THREE.CylinderGeometry(0.66, 0.78, 0.18, 28), MAT.stoneDark, jadeC.x, 0.09, jadeC.z);
  addMesh(root, new THREE.CylinderGeometry(0.40, 0.48, 0.56, 20), MAT.stone, jadeC.x, 0.46, jadeC.z);
  addMesh(root, new THREE.CylinderGeometry(0.50, 0.42, 0.09, 24), MAT.stoneDark, jadeC.x, 0.74, jadeC.z);

  // 刻痕（只在仿玉上出现）
  const scratchMat = new THREE.MeshBasicMaterial({ color: 0x1a1b1c });
  const scratch = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.018, 0.007), scratchMat);
  scratch.position.set(0.31, -0.47, jadeC.thickness / 2 + 0.028);
  scratch.rotation.z = 0.61;
  scratch.visible = false;
  jadeG.add(scratch);

  /* ================= 铁刀 ================= */

  const knifeC = C.knife;
  const knifeG = new THREE.Group();
  knifeG.position.set(knifeC.tip.x, knifeC.tip.y, knifeC.tip.z);
  root.add(knifeG);

  const knifeBaseZ = -0.62;
  // 刀身从刀尖（group 原点）向上伸出
  addMesh(knifeG, box(0.065, 0.56, 0.022), MAT.iron, 0, 0.28, 0);
  // 刀尖小三角（做一个扁锥，视觉上收尖）
  const tipCone = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.12, 4), MAT.iron);
  tipCone.rotation.x = Math.PI;
  tipCone.position.set(0, -0.045, 0);
  tipCone.scale.z = 0.18;
  tipCone.castShadow = true;
  knifeG.add(tipCone);
  // 护手与木柄
  addMesh(knifeG, box(0.16, 0.035, 0.04), MAT.brass, 0, 0.58, 0);
  addMesh(knifeG, cyl(0.038, 0.045, 0.30, 10), MAT.woodDark, 0, 0.75, 0);
  knifeG.rotation.z = knifeBaseZ;

  /* ================= 水盆（浮沉 / 掂重） ================= */

  const basin = C.basin;
  const basinG = new THREE.Group();
  basinG.position.set(basin.x, 0, basin.z);
  root.add(basinG);
  {
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(basin.r, basin.r * 0.9, 0.40, 30, 1, true), MAT.stone);
    wall.position.y = 0.24;
    wall.castShadow = true;
    wall.receiveShadow = true;
    basinG.add(wall);
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(basin.r * 0.89, 30), MAT.stoneDark);
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.y = 0.045;
    bottom.receiveShadow = true;
    basinG.add(bottom);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(basin.r, 0.04, 8, 32), MAT.stoneDark);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.44;
    basinG.add(rim);
  }
  const { material: basinWaterMat, uniforms: basinWaterU } = makeWater({
    color: 0x4f858f, foam: 0xdbe8e6,
  });
  {
    const bw = new THREE.Mesh(new THREE.CircleGeometry(basin.r * 0.86, 32), basinWaterMat);
    bw.rotation.x = -Math.PI / 2;
    bw.position.set(basin.x, 0.30, basin.z);
    root.add(bw);
  }

  // 同体积的样品块（该切换材质的那一块）
  const sampleCube = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.17, 0.17), jadeMat);
  sampleCube.position.set(basin.x + 0.10, 0.155, basin.z + 0.05);
  sampleCube.rotation.y = 0.45;
  sampleCube.castShadow = true;
  root.add(sampleCube);

  // 一块固定的石英岩对照样（C：常见「石」；只作视觉对照，不参与读数）
  const quartzMat = new THREE.MeshStandardMaterial({ color: 0x8e9288, roughness: 0.9, metalness: 0 });
  const quartz = new THREE.Mesh(new THREE.DodecahedronGeometry(0.085, 0), quartzMat);
  quartz.position.set(basin.x - 0.18, 0.125, basin.z - 0.10);
  quartz.rotation.set(0.4, 0.8, 0.2);
  quartz.castShadow = true;
  root.add(quartz);

  /* ================= 宝井与宝石 ================= */

  const well = C.gemWell;
  const wellG = new THREE.Group();
  wellG.position.set(well.x, 0, well.z);
  root.add(wellG);
  {
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(well.r, well.r * 1.08, well.h, 20, 1, true), MAT.stone);
    wall.position.y = well.h / 2 + 0.01;
    wall.castShadow = true;
    wall.receiveShadow = true;
    wellG.add(wall);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(well.r, 0.045, 8, 24), MAT.stoneDark);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = well.h + 0.02;
    wellG.add(rim);
    const dark = new THREE.Mesh(new THREE.CircleGeometry(well.r * 0.86, 24), MAT.wellDark);
    dark.rotation.x = -Math.PI / 2;
    dark.position.y = well.h + 0.015;
    wellG.add(dark);
    // 井口一块暗红垫布，上面摆宝石
    const cloth = new THREE.Mesh(new THREE.CircleGeometry(0.62, 28), MAT.gemCloth);
    cloth.rotation.x = -Math.PI / 2;
    cloth.position.set(0.25, 0.031, -0.38);
    cloth.receiveShadow = true;
    wellG.add(cloth);
  }

  const gemColors = [0xb4263a, 0xd9b43a, 0x2f8f5a, 0x2f5fa8, 0x3da7a4, 0x7a3f9a];
  const gemGeo = new THREE.OctahedronGeometry(0.075, 0);
  for (let i = 0; i < C.gemWell.gemCount; i++) {
    const a = (i / C.gemWell.gemCount) * TAU + 0.35;
    const r = i < 4 ? 0.58 : 0.32;
    const mat = new THREE.MeshStandardMaterial({
      color: gemColors[i % gemColors.length],
      roughness: 0.16, metalness: 0.05,
      emissive: gemColors[i % gemColors.length],
      emissiveIntensity: 0.08,
    });
    const gem = new THREE.Mesh(gemGeo, mat);
    if (i < 4) {
      gem.position.set(Math.cos(a) * r, 0.44, Math.sin(a) * r);
    } else {
      gem.position.set(0.25 + (i - 4) * 0.13, 0.14, -0.38 + (i % 2) * 0.12);
    }
    gem.rotation.set(rand() * 1.2, rand() * TAU, rand() * 1.2);
    gem.castShadow = true;
    wellG.add(gem);
  }

  /* ================= 边地散石 ================= */

  {
    const count = 46;
    const geo = new THREE.IcosahedronGeometry(0.22, 0);
    const rocks = new THREE.InstancedMesh(geo, MAT.rock, count);
    const o = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      let x; let z;
      do {
        x = -7 + rand() * 14;
        z = -5 + rand() * 10;
      } while (Math.abs(x) < 1.8 && Math.abs(z) < 1.5);
      const s = 0.3 + rand() * 0.9;
      o.position.set(x, 0.02 + s * 0.08, z);
      o.rotation.set(rand() * 2, rand() * 3, rand() * 2);
      o.scale.set(s, s * (0.35 + rand() * 0.35), s);
      o.updateMatrix();
      rocks.setMatrixAt(i, o.matrix);
    }
    rocks.instanceMatrix.needsUpdate = true;
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    root.add(rocks);
  }

  /* ================= 剖视：展示珠的同心环截面 ================= */

  const sectionFace = new THREE.Group();
  sectionFace.position.set(disp.x, disp.y, 0.005);
  root.add(sectionFace);
  {
    const bands = [
      [0.0, 0.28], [0.28, 0.50], [0.50, 0.70], [0.70, 0.88], [0.88, 1.0],
    ];
    const colors = [0xeee2c8, 0xf7e1d9, 0xe5eef1, 0xf5ead0, 0xfffaf2];
    bands.forEach(([a, b], i) => {
      const geo = new THREE.RingGeometry(Math.max(a, 0.0001), b, 64);
      const mat = new THREE.MeshStandardMaterial({
        color: colors[i], roughness: 0.7, metalness: 0.02, side: THREE.DoubleSide,
      });
      const band = new THREE.Mesh(geo, mat);
      sectionFace.add(band);
    });
  }
  sectionFace.visible = false;

  /* ================= 热点 ================= */

  const hotspotGeo = new THREE.SphereGeometry(0.065, 16, 12);
  const hotspotMat = new THREE.MeshBasicMaterial({
    color: 0xe0b060, transparent: true, opacity: 0.88, depthTest: false,
  });
  const hotspots = [];
  function addHotspot(id, x, y, z) {
    const m = new THREE.Mesh(hotspotGeo, hotspotMat);
    m.position.set(x, y, z);
    m.renderOrder = 999;
    m.userData.hotspot = id;
    root.add(m);
    hotspots.push(m);
    return m;
  }
  const hs = {
    mussel: addHotspot('mussel', hero.x - 0.05, hero.y + 0.55, hero.z - 0.2),
    pond: addHotspot('pond', pond.x - 1.15, 0.35, pond.z + 0.9),
    nacre: addHotspot('nacre', disp.x + 0.24, disp.y + 0.33, disp.z + 0.14),
    pearl: addHotspot('pearl', disp.x, disp.y + 0.55, disp.z),
    jade: addHotspot('jade', jadeC.x, jadeC.y + 0.92, jadeC.z),
    knife: addHotspot('knife', knifeC.tip.x + 0.33, knifeC.tip.y + 0.63, knifeC.tip.z + 0.04),
    basin: addHotspot('basin', basin.x, 0.62, basin.z),
    gem: addHotspot('gem', well.x + 0.58, 0.58, well.z - 0.38),
  };

  /* ================= 剖切 ================= */

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.0);
  let clipOn = false;
  let clipZ = 0.0;
  let lastD = null;

  function sectionRadiusAt(pearlR, z) {
    if (pearlR <= 0) return 0;
    const dz = z - disp.z;
    const r2 = pearlR * pearlR - dz * dz;
    return r2 > 0 ? Math.sqrt(r2) : 0;
  }

  function updateSectionFace() {
    if (!lastD) {
      sectionFace.visible = false;
      return;
    }
    const pearlR = lastD.diameter * disp.radiusPerMm;
    const r = sectionRadiusAt(pearlR, clipZ);
    sectionFace.position.set(disp.x, disp.y, clipZ + 0.004);
    sectionFace.scale.setScalar(Math.max(r, 0.0001));
    sectionFace.visible = clipOn && r > 0.01;
  }

  function setClipping(on, zPos) {
    clipOn = !!on;
    clipZ = Number.isFinite(Number(zPos)) ? Number(zPos) : 0;
    clipPlane.constant = clipZ;
    for (const m of clipMats) {
      if (!m) continue;
      m.clippingPlanes = clipOn ? [clipPlane] : null;
      m.clipShadows = clipOn;
      m.needsUpdate = true;
    }
    updateSectionFace();
  }

  /* ================= 每帧更新 ================= */

  function sync(d) {
    lastD = d;
    const pearlR = d.diameter * disp.radiusPerMm;

    // 展示珠：同心层缩放；外壳同时给出视觉半径
    for (const l of pearlLayers) l.mesh.scale.setScalar(Math.max(0.0001, pearlR * l.frac));

    // 壳内珍珠
    heroPearl.scale.setScalar(Math.max(0.0001, pearlR * 0.96));

    // 光泽与干涉色 → 3D 材质
    nacreMat.roughness = clamp(0.38 - 0.27 * d.luster01, 0.05, 0.6);
    nacreMat.clearcoat = 0.45 + 0.55 * d.luster01;
    nacreMat.iridescence = clamp(0.25 + 0.75 * d.luster01, 0.1, 1.0);
    nacreMat.iridescenceThicknessRange = [d.hue * 0.55, d.hue * 1.05];
    nacreMat.color.setHSL(clamp(d.hueDeg / 360, 0, 1), 0.12, 0.94);

    shellNacreMat.iridescence = clamp(0.3 + 0.45 * d.luster01, 0.2, 0.85);
    shellNacreMat.iridescenceThicknessRange = [d.hue * 0.5, d.hue * 0.98];

    pearlLight.intensity = 0.4 + 0.5 * d.luster01;

    // 玉：真玉 / 仿玉
    jadeMesh.material = d.genuine ? jadeMat : fakeJadeMat;
    sampleCube.material = d.genuine ? jadeMat : fakeJadeMat;
    scratch.visible = !d.genuine;

    updateSectionFace();
  }

  function update(dt, d) {
    sync(d);

    // 展示珠缓慢旋转，让虹彩随视角变化
    pearlSpin.rotation.y = sim.theta;

    // 蚌壳轻微开合
    topValve.rotation.x = -(hero.open + Math.sin(sim.time * 0.62) * 0.035);

    // 铁刀轻轻来回（只动姿态，不动刀尖）
    knifeG.rotation.z = knifeBaseZ + Math.sin(sim.time * 0.9) * 0.012;

    // 水面
    pondWaterU.uTime.value = sim.time;
    pondWaterU.uFlow.value = 0.35 + 0.1 * Math.sin(sim.time * 0.2);
    basinWaterU.uTime.value = sim.time;
    basinWaterU.uFlow.value = 0.35;
  }

  function onParam() {
    sync(sim.derive());
  }

  // 初始化
  sync(sim.derive());
  update(0, sim.derive());

  return {
    root, hotspots, update, setClipping, onParam,
  };
}
