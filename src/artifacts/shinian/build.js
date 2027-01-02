/**
 * 石碾三维场景
 *
 * 坐标：原点在碾盘中心，X/Z 水平，Y 向上。
 * 牛挽着碾轴绕盘心走圈（转角 = sim.theta），转轮一边绕盘心公转、一边绕自己的轴自转。
 *
 * 几何自洽（全部从 data.js 的 CONST.geom 与 sim.p 推出）：
 *   承藉内径 Rpan = Dpan/2                → 盘面半径
 *   转轮半径  rRoll = Droll/2
 *   转轮公转轨道半径 Robit = Rpan − rRoll   → 辊面正好贴着盘壁内缘
 *   辊面离盘底  gap = gap（mm）/1000
 *   转轮中心高  yc = 盘面高 + gap + rRoll
 *   辊面线速度  v = ω·rRoll（sim.derive().vRoll）
 *   自转角      spin = theta · Robit/rRoll（纯滚动）
 *   牛走弧长    = theta · rArm
 * 改 Dpan / Droll / gap / rArm 时，盘、辊、轴、牛全都跟着重算。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture, box, cyl,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const G = CONST.geom;

  /* ================= 材质 ================= */

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#4d3722', '#2e2012');
  const texStone = stoneTexture();
  const texGround = groundTexture();
  texGround.repeat.set(0.16, 0.16);

  const MAT = {
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.94 }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStone, color: 0xb5b2aa, roughness: 0.95 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.55, metalness: 0.75 }),
    rope: new THREE.MeshStandardMaterial({ color: 0x8a7448, roughness: 0.95 }),
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xa8a089, roughness: 1.0 }),
    grain: new THREE.MeshStandardMaterial({ color: 0xd8b45a, roughness: 0.92 }),
    rice: new THREE.MeshStandardMaterial({ color: 0xf0e7cf, roughness: 0.9 }),
    bran: new THREE.MeshStandardMaterial({ color: 0xa98245, roughness: 0.97 }),
    ox: new THREE.MeshStandardMaterial({ map: texWood, color: 0x8a6a4a, roughness: 0.95 }),
    oxHorn: new THREE.MeshStandardMaterial({ color: 0xd8cdb4, roughness: 0.8 }),
    sieve: new THREE.MeshStandardMaterial({ map: texWood, color: 0xb48f56, roughness: 0.9, side: THREE.DoubleSide }),
    path: new THREE.MeshStandardMaterial({ color: 0x8e7f61, roughness: 1.0 }),
  };

  // 剖切：凡是「机器自己」的材质都登记，地面不剖
  const clipMats = [];
  const reg = (m) => { clipMats.push(m); return m; };
  for (const k of ['wood', 'woodDark', 'stone', 'stoneDark', 'iron', 'ox', 'oxHorn', 'sieve']) reg(MAT[k]);

  const mesh = (geo, mat, cast = true, receive = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast; m.receiveShadow = receive;
    return m;
  };

  /* ================= 地面 ================= */

  const ground = mesh(new THREE.PlaneGeometry(40, 40), MAT.ground, false, true);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  root.add(ground);

  // 牛走出来的环形土痕
  const pathRing = mesh(new THREE.RingGeometry(1.0, 2.9, 64), MAT.path, false, true);
  pathRing.rotation.x = -Math.PI / 2;
  pathRing.position.y = 0.004;
  root.add(pathRing);

  /* ================= 石砌基座 ================= */

  const baseG = new THREE.Group();
  root.add(baseG);
  const baseT = G.baseH;
  const base = mesh(
    new THREE.CylinderGeometry(1.0, 1.0, baseT, 48).translate(0, 0, 0),
    MAT.stoneDark, true, true,
  );
  base.position.y = baseT / 2;
  baseG.add(base);
  const baseTrim = mesh(new THREE.TorusGeometry(1.0, 0.06, 8, 48), MAT.stone, true, true);
  baseTrim.rotation.x = Math.PI / 2;
  baseTrim.position.y = baseT - 0.02;
  baseG.add(baseTrim);

  /* ================= 承藉碾盘 ================= */

  const panG = new THREE.Group();
  root.add(panG);

  let Rpan = sim.p.Dpan / 2;
  const panFloorTop0 = baseT + G.panFloorT;

  // 盘底（会随 Dpan 变半径）
  let panFloor = null;
  function rebuildPan(radius) {
    if (panFloor) {
      panG.remove(panFloor);
      panFloor.geometry.dispose();
    }
    panFloor = mesh(new THREE.CylinderGeometry(radius, radius, G.panFloorT, 64), MAT.stone, true, true);
    panFloor.position.y = baseT + G.panFloorT / 2;
    panG.add(panFloor);
  }
  rebuildPan(Rpan);
  const panFloorTop = baseT + G.panFloorT;

  // 盘壁（挡墙）
  let panWall = null;
  function rebuildWall(radius) {
    if (panWall) {
      panG.remove(panWall);
      panWall.geometry.dispose();
    }
    panWall = mesh(
      new THREE.CylinderGeometry(radius + 0.04, radius + 0.04, G.panWallH, 64, 1, true),
      MAT.stone, true, true,
    );
    panWall.position.y = panFloorTop + G.panWallH / 2;
    panWall.material.side = THREE.DoubleSide;
    panG.add(panWall);
  }
  rebuildWall(Rpan);

  /* ================= 碾轴 ================= */

  const shaft = mesh(cyl(G.shaftR, G.shaftR, G.shaftTopY - panFloorTop, 20), MAT.woodDark, true, true);
  shaft.position.y = panFloorTop + (G.shaftTopY - panFloorTop) / 2;
  root.add(shaft);

  const shaftCap = mesh(cyl(G.shaftR * 1.35, G.shaftR * 1.25, 0.08, 20), MAT.iron, true, true);
  shaftCap.position.y = G.shaftTopY + 0.02;
  root.add(shaftCap);

  /* ================= 随 theta 转的整套 ================= */

  const sweepG = new THREE.Group();   // 绕 Y 轴转：arm、roller、ox 都在里面
  root.add(sweepG);

  // 挽盘（通往牛的长杆）
  const armBeam = mesh(box(1, G.armH, G.armW), MAT.woodDark, true, true);
  armBeam.position.set(0, G.armY, 0);
  sweepG.add(armBeam);

  // 挽盘端头的牛轭立杆
  const yokePost = mesh(box(0.12, G.yokeH, 0.12), MAT.wood, true, true);
  sweepG.add(yokePost);

  // 转轮横臂（比挽盘低，在辊心上）
  const rollerArm = mesh(box(1, 0.09, 0.12), MAT.woodDark, true, true);
  sweepG.add(rollerArm);

  /* ================= 转轮（石辊） ================= */

  const rollerG = new THREE.Group();      // 绕盘心公转
  sweepG.add(rollerG);

  const rollerPivot = new THREE.Group();  // 辊心：本地 Y 轴 → 世界 X（径向）
  rollerPivot.rotation.z = Math.PI / 2;
  rollerG.add(rollerPivot);

  const rollerMesh = mesh(new THREE.CylinderGeometry(1, 1, 1, 36), MAT.stone, true, true);
  rollerPivot.add(rollerMesh);

  // 辊心轴（铁轴穿过辊心）
  const rollerAxle = mesh(cyl(0.055, 0.055, 1, 12), MAT.iron, true, true);
  rollerAxle.rotation.z = Math.PI / 2;
  rollerG.add(rollerAxle);

  /* ================= 谷层 ================= */

  const grainLayer = mesh(new THREE.RingGeometry(0.05, 1, 72, 1), MAT.grain, false, true);
  grainLayer.rotation.x = -Math.PI / 2;
  root.add(grainLayer);

  /* ================= 牛 ================= */

  const oxG = new THREE.Group();
  sweepG.add(oxG);

  // 牛身（长轴沿 Z）
  const oxBodyLen = G.oxLen * 0.72;
  const oxBody = mesh(box(G.oxBodyW, G.oxBodyH, oxBodyLen), MAT.ox, true, true);
  oxBody.position.set(0, G.oxLegH + G.oxBodyH / 2, 0);
  oxG.add(oxBody);

  const oxNeck = mesh(box(G.oxBodyW * 0.78, 0.46, 0.52), MAT.ox, true, true);
  oxNeck.position.set(0, G.oxLegH + G.oxBodyH * 0.78, -oxBodyLen * 0.5 - 0.12);
  oxG.add(oxNeck);

  const oxHead = mesh(box(0.40, 0.36, 0.56), MAT.ox, true, true);
  oxHead.position.set(0, G.oxLegH + G.oxBodyH * 0.62, -oxBodyLen * 0.5 - 0.48);
  oxG.add(oxHead);

  for (const sx of [-1, 1]) {
    const horn = mesh(cyl(0.02, 0.05, 0.3, 8), MAT.oxHorn, true, true);
    horn.position.set(sx * 0.19, G.oxLegH + G.oxBodyH * 0.66 + 0.24, -oxBodyLen * 0.5 - 0.42);
    horn.rotation.x = -0.5;
    horn.rotation.z = sx * 0.4;
    oxG.add(horn);
  }

  // 四条腿
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = mesh(box(0.14, G.oxLegH, 0.14), MAT.ox, true, true);
      leg.position.set(sx * 0.2, G.oxLegH / 2, sz * oxBodyLen * 0.34);
      oxG.add(leg);
    }
  }

  // 尾巴
  const tail = mesh(cyl(0.018, 0.012, 0.6, 6), MAT.rope, false, false);
  tail.position.set(0, G.oxLegH + G.oxBodyH * 0.75, oxBodyLen * 0.5 + 0.08);
  tail.rotation.x = 0.25;
  oxG.add(tail);

  // 牛轭（横在牛肩上的木条）
  const oxYoke = mesh(box(G.oxYokeW + 0.3, 0.09, 0.1), MAT.wood, true, true);
  oxYoke.position.set(0, G.oxLegH + G.oxBodyH * 0.9, -oxBodyLen * 0.32);
  oxG.add(oxYoke);

  /* ================= 谷堆 / 落糠口 / 筛 ================= */

  const pileG = new THREE.Group();
  root.add(pileG);
  const grainPile = mesh(new THREE.ConeGeometry(G.pile.r, G.pile.h, 24), MAT.grain, true, true);
  grainPile.position.set(G.pile.x, G.pile.h / 2, G.pile.z);
  pileG.add(grainPile);
  const grainPileBase = mesh(new THREE.CylinderGeometry(G.pile.r * 1.05, G.pile.r * 1.05, 0.04, 24), MAT.grain, false, true);
  grainPileBase.position.set(G.pile.x, 0.02, G.pile.z);
  pileG.add(grainPileBase);

  // 落糠口（盘壁豁口 + 斜槽）
  const outletG = new THREE.Group();
  const oa = G.outlet.ang;
  outletG.position.set(Math.cos(oa) * (Rpan + 0.2), 0, Math.sin(oa) * (Rpan + 0.2));
  outletG.rotation.y = -oa;
  root.add(outletG);
  const chute = mesh(box(G.outlet.len, 0.07, G.outlet.w), MAT.wood, true, true);
  chute.position.set(G.outlet.len / 2, panFloorTop - 0.02, 0);
  chute.rotation.z = -0.22;
  outletG.add(chute);
  const chuteSideA = mesh(box(G.outlet.len, 0.16, 0.05), MAT.wood, true, true);
  chuteSideA.position.set(G.outlet.len / 2, panFloorTop + 0.05, G.outlet.w / 2);
  chuteSideA.rotation.z = -0.22;
  outletG.add(chuteSideA);
  const chuteSideB = chuteSideA.clone();
  chuteSideB.position.z = -G.outlet.w / 2;
  outletG.add(chuteSideB);

  // 筛（下游对照）
  const sieveG = new THREE.Group();
  sieveG.position.set(G.sieve.x, G.sieve.y, G.sieve.z);
  root.add(sieveG);
  const sieveBottom = mesh(new THREE.CircleGeometry(G.sieve.r, 24), MAT.sieve, false, true);
  sieveBottom.rotation.x = -Math.PI / 2;
  sieveG.add(sieveBottom);
  const sieveWall = mesh(
    new THREE.CylinderGeometry(G.sieve.r, G.sieve.r * 0.92, G.sieve.h, 28, 1, true),
    MAT.sieve, true, true,
  );
  sieveWall.position.y = G.sieve.h / 2;
  sieveG.add(sieveWall);
  const sieveRim = mesh(new THREE.TorusGeometry(G.sieve.r, 0.03, 6, 28), MAT.wood, true, true);
  sieveRim.rotation.x = Math.PI / 2;
  sieveRim.position.y = G.sieve.h;
  sieveG.add(sieveRim);

  // 米堆与糠堆（随得米率与排糠率改变大小）
  const ricePile = mesh(new THREE.ConeGeometry(0.34, 0.22, 20), MAT.rice, true, true);
  ricePile.position.set(2.35, 0.11, 2.05);
  root.add(ricePile);
  const branPile = mesh(new THREE.ConeGeometry(0.34, 0.16, 20), MAT.bran, true, true);
  branPile.position.set(3.2, 0.08, 2.35);
  root.add(branPile);

  /* ================= 细部：谷粒、蹄、耳、眼、箍 ================= */

  // 盘面上的谷粒（实例化；只做视觉，不参与仿真）
  {
    const g = new THREE.SphereGeometry(0.018, 6, 5);
    const inst = new THREE.InstancedMesh(g, MAT.grain, 260);
    inst.castShadow = false;
    inst.receiveShadow = true;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    let seed = 20250;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let i = 0; i < 260; i++) {
      const a = rnd() * TAU;
      const rr = 0.2 + rnd() * 0.9;
      v.set(Math.cos(a) * rr, panFloorTop + 0.02, Math.sin(a) * rr);
      sc.set(1, 0.55, 1.5);
      m4.compose(v, q, sc);
      inst.setMatrixAt(i, m4);
    }
    inst.instanceMatrix.needsUpdate = true;
    root.add(inst);
    grainLayer.userData.kernels = inst;
  }

  // 牛蹄
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const hoof = mesh(box(0.16, 0.07, 0.16), MAT.stoneDark, false, true);
      hoof.position.set(sx * 0.2, 0.035, sz * oxBodyLen * 0.34);
      oxG.add(hoof);
    }
  }
  // 牛耳
  for (const sx of [-1, 1]) {
    const ear = mesh(box(0.10, 0.16, 0.05), MAT.ox, false, true);
    ear.position.set(sx * 0.22, G.oxLegH + G.oxBodyH * 0.70, -oxBodyLen * 0.5 - 0.36);
    ear.rotation.z = sx * 0.5;
    oxG.add(ear);
  }
  // 牛眼
  for (const sx of [-1, 1]) {
    const eye = mesh(new THREE.SphereGeometry(0.035, 8, 6), MAT.iron, false, false);
    eye.position.set(sx * 0.17, G.oxLegH + G.oxBodyH * 0.66, -oxBodyLen * 0.5 - 0.62);
    oxG.add(eye);
  }

  // 碾轴上的铁箍 + 盘沿的石榫
  const shaftBand = mesh(new THREE.TorusGeometry(G.shaftR + 0.02, 0.025, 6, 20), MAT.iron, false, true);
  shaftBand.rotation.x = Math.PI / 2;
  shaftBand.position.y = panFloorTop + 0.22;
  root.add(shaftBand);

  const rimBand = mesh(new THREE.TorusGeometry(1, 0.045, 6, 40), MAT.stoneDark, false, true);
  rimBand.rotation.x = Math.PI / 2;
  root.add(rimBand);

  // 井边散石（点缀地面）
  {
    const rockGeo = new THREE.IcosahedronGeometry(0.16, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, MAT.stoneDark, 16);
    const m4 = new THREE.Matrix4();
    const v = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const sc = new THREE.Vector3();
    let seed = 771;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let i = 0; i < 16; i++) {
      const a = rnd() * TAU;
      const rr = 3.1 + rnd() * 1.6;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3);
      q.setFromEuler(e);
      v.set(Math.cos(a) * rr, 0.06, Math.sin(a) * rr);
      const k = 0.5 + rnd() * 0.7;
      sc.set(k, k * 0.6, k);
      m4.compose(v, q, sc);
      rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    root.add(rocks);
  }

  /* ================= 热点 ================= */

  const hotspotGeo = new THREE.SphereGeometry(0.065, 16, 12);
  const hotspotMat = new THREE.MeshBasicMaterial({
    color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false,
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
    pan: addHotspot('pan', Rpan * 0.82, panFloorTop + 0.14, -Rpan * 0.5),
    roller: addHotspot('roller', 0, 1.1, 0),
    shaft: addHotspot('shaft', 0, G.shaftTopY + 0.12, 0.2),
    yoke: addHotspot('yoke', 1.4, G.armY + 0.15, 0.2),
    layer: addHotspot('layer', Rpan * 0.5, panFloorTop + 0.06, 0.55),
    grain: addHotspot('grain', G.pile.x, G.pile.h + 0.2, G.pile.z),
    rice: addHotspot('rice', 2.35, 0.35, 2.05),
    bran: addHotspot('bran', 3.2, 0.3, 2.35),
    outlet: addHotspot('outlet', Math.cos(oa) * (Rpan + 0.55), panFloorTop + 0.25, Math.sin(oa) * (Rpan + 0.55)),
    sieve: addHotspot('sieve', G.sieve.x, G.sieve.y + G.sieve.h + 0.2, G.sieve.z),
    base: addHotspot('base', -0.95, baseT * 0.6, 0.6),
  };

  /* ================= 剖切 ================= */

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.02);
  function setClipping(on, zPos) {
    clipPlane.constant = zPos;
    for (const m of clipMats) {
      m.clippingPlanes = on ? [clipPlane] : null;
      m.clipShadows = on;
      m.needsUpdate = true;
    }
  }

  /* ================= 每帧更新 ================= */

  let lastPanR = 0;

  function update(dt, d) {
    const p = sim.p;
    const R = p.Dpan / 2;
    const r = p.Droll / 2;
    const gapM = p.gap / 1000;
    const loadM = p.load / 1000;
    const orbit = Math.max(0.05, R - r);           // 转轮公转轨道
    const theta = sim.theta;

    // —— 盘随 Dpan 变 ——
    if (Math.abs(R - lastPanR) > 1e-4) {
      rebuildPan(R);
      rebuildWall(R);
      lastPanR = R;
    }
    // 基座大小（随盘径）
    const baseR = R + G.baseOver;
    base.scale.set(baseR, 1, baseR);
    baseTrim.scale.set(baseR, baseR, baseR);
    baseTrim.position.y = baseT - 0.02;

    // —— 轴 / 挽盘 ——
    armBeam.scale.x = Math.max(0.1, p.rArm);
    armBeam.position.x = p.rArm / 2;
    armBeam.position.y = G.armY;

    yokePost.position.set(p.rArm, G.armY - G.yokeH / 2, 0);

    // —— 转轮 ——
    const yc = panFloorTop + gapM + r;             // 辊心高
    rollerG.position.set(0, 0, 0);
    rollerPivot.position.set(orbit, yc, 0);
    rollerMesh.scale.set(r, p.wRoll, r);           // CylinderGeometry(1,1,1) → 直径 2r、高 wRoll
    rollerAxle.scale.y = Math.max(0.12, p.wRoll + 0.16);
    rollerAxle.position.set(orbit, yc, 0);
    rollerArm.scale.x = Math.max(0.1, orbit);
    rollerArm.position.set(orbit / 2, yc - 0.02, 0);
    // 纯滚动自转角
    rollerMesh.rotation.y = -theta * orbit / Math.max(r, 0.01);

    // —— 整套随 theta 转 ——
    sweepG.rotation.y = theta;

    // —— 牛在挽盘端头 ——
    oxG.position.set(p.rArm, 0, 0);
    // 牛身长轴在本地 Z（= 世界 Z = 切向），牛头朝 -Z，不用再转

    // —— 谷层 ——
    const layerR = Math.max(0.15, R - 0.02);
    grainLayer.geometry.dispose();
    grainLayer.geometry = new THREE.RingGeometry(0.06, layerR, 72, 1);
    grainLayer.position.y = panFloorTop + Math.max(0.004, loadM);
    const on = d.qIn > 0.001;
    grainLayer.visible = on;
    MAT.grain.opacity = 0.95;

    // —— 米堆 / 糠堆：随得米率与排糠率变 ——
    const riceScale = clamp(d.dayRice / 220, 0.25, 2.2);
    ricePile.scale.set(riceScale, riceScale, riceScale);
    ricePile.visible = d.dayRice > 1;
    const branScale = clamp(d.dayBran / 60, 0.2, 2.4);
    branPile.scale.set(branScale, branScale, branScale);
    branPile.visible = d.dayBran > 0.5;

    // —— 热点跟随 ——
    hs.roller.position.set(orbit, yc + r + 0.16, 0);
    hs.pan.position.set(R * 0.82, panFloorTop + 0.16, -R * 0.5);
    hs.layer.position.set(Math.min(R * 0.5, orbit), panFloorTop + 0.07, 0.6);
    hs.yoke.position.set(p.rArm * 0.78, G.armY + 0.16, 0.2);
    hs.outlet.position.set(Math.cos(oa) * (R + 0.55), panFloorTop + 0.3, Math.sin(oa) * (R + 0.55));
    hs.base.position.set(-(R * 0.82), baseT * 0.6, 0.6);
    rimBand.scale.set(R + 0.04, R + 0.04, R + 0.04);
    rimBand.position.y = panFloorTop + G.panWallH - 0.02;

    // —— 牛腿摆动：以 theta 的相位驱动，速度高则快 ——
    const sway = Math.sin(theta * 8) * 0.05;
    oxG.rotation.z = 0; // 保持
  }

  /* ================= 初始化 ================= */

  const d0 = sim.derive();
  rolloutHelpers(d0);

  function rolloutHelpers(d) {
    // 首次按当前参数把几何摆好
    lastPanR = 0;
    update(0, d);
  }

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam() {},
  };
}
