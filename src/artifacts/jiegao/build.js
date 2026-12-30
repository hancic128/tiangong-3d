/**
 * 桔槔三维场景
 *
 * 坐标：X 向右（桶在 +X，田在更右），Y 向上，Z 为井、渠、田的横向。
 * 杠杆在 XY 平面内摆动：横杆摆角 phi = amp·sin(sim.theta)。
 *
 * 几何自洽（全部从 params 与 CONST.geom 推出）：
 *   stroke = H + dip                                桶底从入水到出水位的行程
 *   amp    = asin(stroke / (2·Lb))                  横杆最大摆角
 *   井位 x = Lb·cos(amp)                            桶在最高/最低时都在井口上方
 *   桶挂点高 = pivotY ± stroke/2
 *   桶绳长   = (pivotY + stroke/2) − (dischargeY + bucketH)
 *   水面 y   = dischargeY − H
 * 所以换 H、Lb 时，井、绳、水面都跟着重算，不是贴图式假动画。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture, makeWater, makeCanvas,
  box, cyl,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const C = CONST;
  const G = C.geom;
  const PIVOT_Y = G.pivotY;
  const DISCHARGE_Y = G.dischargeY;
  const BUCKET_H = G.bucketH;
  const BUCKET_RT = G.bucketRTop;
  const BUCKET_RB = G.bucketRBot;
  const STONE_ROPE = 0.55;

  /* ================= 贴图与材质 ================= */

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#4d3722', '#2e2012');
  const texStone = stoneTexture();
  const texGround = groundTexture();
  texGround.repeat.set(0.18, 0.18);

  const MAT = {
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.94, metalness: 0 }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStone, color: 0xb5b2aa, roughness: 0.95 }),
    wellStone: new THREE.MeshStandardMaterial({ map: texStone, color: 0x9a968c, roughness: 0.97, side: THREE.DoubleSide }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.55, metalness: 0.75 }),
    rope: new THREE.MeshStandardMaterial({ color: 0x8a7448, roughness: 0.95 }),
    bucket: new THREE.MeshStandardMaterial({ map: texWood, color: 0xb98b55, roughness: 0.84, side: THREE.DoubleSide }),
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xa8a089, roughness: 1.0 }),
    field: new THREE.MeshStandardMaterial({ color: 0x5f7a3c, roughness: 1.0 }),
    fieldSide: new THREE.MeshStandardMaterial({ map: texStone, color: 0x7d7565, roughness: 1 }),
    crop: new THREE.MeshStandardMaterial({ color: 0x7a9a45, roughness: 1 }),
    rock: new THREE.MeshStandardMaterial({ map: texStone, color: 0x9b9488, roughness: 0.98 }),
    paddy: new THREE.MeshStandardMaterial({
      color: 0x5d90a0, roughness: 0.18, transparent: true, opacity: 0.22, depthWrite: false,
    }),
    channel: new THREE.MeshStandardMaterial({ map: texWoodDark, color: 0x8e7650, roughness: 0.92 }),
    waterFall: new THREE.MeshStandardMaterial({
      color: 0x9fd2dd, transparent: true, opacity: 0.6, roughness: 0.1, depthWrite: false,
    }),
  };

  const clipMats = [];
  const reg = (m) => { clipMats.push(m); return m; };
  for (const k of ['wood', 'woodDark', 'stone', 'stoneDark', 'wellStone', 'iron', 'rope', 'bucket', 'channel']) {
    reg(MAT[k]);
  }

  const mesh = (geo, mat, cast = true, receive = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast; m.receiveShadow = receive;
    return m;
  };

  /* ================= 地面（带井口） ================= */

  let groundMesh = null;
  let groundWellX = null;
  function rebuildGround(wellX) {
    const shape = new THREE.Shape();
    shape.moveTo(-15, -10);
    shape.lineTo(17, -10);
    shape.lineTo(17, 10);
    shape.lineTo(-15, 10);
    shape.closePath();
    const hole = new THREE.Path();
    hole.absarc(wellX, 0, G.wellR + 0.02, 0, TAU, true);
    shape.holes.push(hole);

    const geo = new THREE.ShapeGeometry(shape, 48);
    if (groundMesh) {
      root.remove(groundMesh);
      groundMesh.geometry.dispose();
    }
    groundMesh = mesh(geo, MAT.ground, false, true);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.y = 0;
    root.add(groundMesh);
    groundWellX = wellX;
  }

  /* ================= 井 ================= */

  const wellG = new THREE.Group();
  root.add(wellG);

  const shaftTop = G.rimY;
  const shaftH = shaftTop - G.shaftBottom;
  const shaft = mesh(
    new THREE.CylinderGeometry(G.wellR, G.wellR, shaftH, 32, 1, true),
    MAT.wellStone, false, true,
  );
  shaft.position.y = (shaftTop + G.shaftBottom) / 2;
  wellG.add(shaft);

  const wellBottom = mesh(new THREE.CircleGeometry(G.wellR, 32), MAT.stoneDark, false, true);
  wellBottom.rotation.x = -Math.PI / 2;
  wellBottom.position.y = G.shaftBottom + 0.015;
  wellG.add(wellBottom);

  const wellRim = mesh(new THREE.TorusGeometry(G.wellR + 0.13, 0.12, 10, 40), MAT.stone, true, true);
  wellRim.rotation.x = Math.PI / 2;
  wellRim.position.y = G.rimY;
  wellG.add(wellRim);

  const { material: wellWaterMat, uniforms: wellU } = makeWater({ color: 0x426f7a, foam: 0xd6e5e2 });
  const wellWater = new THREE.Mesh(new THREE.CircleGeometry(G.wellR - 0.015, 40), wellWaterMat);
  wellWater.rotation.x = -Math.PI / 2;
  wellG.add(wellWater);

  /* ================= 立柱与支点 ================= */

  const postG = new THREE.Group();
  root.add(postG);

  const postBase = mesh(box(0.72, 0.22, 0.8), MAT.stoneDark, true, true);
  postBase.position.y = 0.11;
  postG.add(postBase);

  for (const sz of [-0.14, 0.14]) {
    const leg = mesh(box(0.16, PIVOT_Y + 0.28, 0.09), MAT.woodDark, true, true);
    leg.position.set(0, (PIVOT_Y + 0.28) / 2, sz);
    postG.add(leg);
  }
  const postCross = mesh(box(0.13, 0.13, 0.38), MAT.woodDark, true, true);
  postCross.position.y = PIVOT_Y * 0.55;
  postG.add(postCross);

  const pin = mesh(cyl(0.04, 0.04, 0.46, 12), MAT.iron, true, true);
  pin.rotation.x = Math.PI / 2;
  pin.position.y = PIVOT_Y;
  postG.add(pin);

  /* ================= 横杆 ================= */

  const beamG = new THREE.Group();
  beamG.position.set(0, PIVOT_Y, 0);
  root.add(beamG);

  const beamBar = mesh(box(1, 0.14, 0.16), MAT.woodDark, true, true);
  beamBar.position.y = 0;
  beamG.add(beamBar);

  const beamBandA = mesh(box(0.09, 0.18, 0.2), MAT.iron, false, true);
  beamBandA.position.y = 0;
  beamG.add(beamBandA);
  const beamBandB = mesh(box(0.09, 0.18, 0.2), MAT.iron, false, true);
  beamBandB.position.y = 0;
  beamG.add(beamBandB);

  const pivotCollar = mesh(cyl(0.13, 0.13, 0.2, 16), MAT.wood, true, true);
  pivotCollar.rotation.x = Math.PI / 2;
  pivotCollar.position.y = PIVOT_Y;
  root.add(pivotCollar);

  /* ================= 配重石 ================= */

  const stoneG = new THREE.Group();
  root.add(stoneG);
  const stoneMesh = mesh(new THREE.IcosahedronGeometry(1, 1), MAT.stone, true, true);
  stoneG.add(stoneMesh);
  const stoneBand = mesh(new THREE.TorusGeometry(0.42, 0.06, 8, 28), MAT.rope, true, true);
  stoneBand.rotation.x = Math.PI / 2;
  stoneBand.scale.set(0.82, 0.82, 0.82);
  stoneG.add(stoneBand);
  const stoneRope = mesh(cyl(0.018, 0.018, 1, 8), MAT.rope, false, false);
  root.add(stoneRope);

  /* ================= 水桶 ================= */

  const bucketG = new THREE.Group();       // 原点是桶口吊点
  root.add(bucketG);

  const bucketBody = mesh(
    new THREE.CylinderGeometry(BUCKET_RT, BUCKET_RB, BUCKET_H, 22, 1, true),
    MAT.bucket, true, true,
  );
  bucketBody.position.y = -BUCKET_H / 2;
  bucketG.add(bucketBody);

  const bucketBottom = mesh(cyl(BUCKET_RB, BUCKET_RB, 0.035, 22), MAT.wood, true, true);
  bucketBottom.position.y = -BUCKET_H + 0.0175;
  bucketG.add(bucketBottom);

  for (const y of [-BUCKET_H + 0.075, -BUCKET_H + 0.2]) {
    const hoop = mesh(new THREE.TorusGeometry(0.168, 0.016, 6, 24), MAT.iron, false, true);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = y;
    bucketG.add(hoop);
  }

  const bucketHandle = mesh(box(0.3, 0.035, 0.035), MAT.wood, true, true);
  bucketHandle.position.y = 0.01;
  bucketG.add(bucketHandle);

  const bucketWaterMat = new THREE.MeshStandardMaterial({
    color: 0x5d90a0, roughness: 0.15, transparent: true, opacity: 0.82, depthWrite: false,
  });
  const bucketWater = mesh(
    new THREE.CylinderGeometry(BUCKET_RT - 0.025, BUCKET_RB - 0.02, BUCKET_H * 0.62, 18),
    bucketWaterMat, false, false,
  );
  bucketWater.position.y = -BUCKET_H * 0.55;
  bucketG.add(bucketWater);

  const bucketRope = mesh(cyl(0.016, 0.016, 1, 8), MAT.rope, false, false);
  root.add(bucketRope);

  /* ================= 水渠 ================= */

  const channelG = new THREE.Group();
  root.add(channelG);

  const channelBottom = mesh(box(1, 0.045, 0.34), MAT.channel, true, true);
  channelG.add(channelBottom);
  const channelSideA = mesh(box(1, 0.16, 0.035), MAT.channel, true, true);
  channelG.add(channelSideA);
  const channelSideB = mesh(box(1, 0.16, 0.035), MAT.channel, true, true);
  channelG.add(channelSideB);
  const channelWaterMat = new THREE.MeshStandardMaterial({
    color: 0x5f93a1, roughness: 0.14, transparent: true, opacity: 0.7, depthWrite: false,
  });
  const channelWater = mesh(box(1, 0.03, 0.25), channelWaterMat, false, false);
  channelG.add(channelWater);

  const channelFall = mesh(box(0.09, 1, 0.09), MAT.waterFall, false, false);
  root.add(channelFall);

  const pourStream = mesh(box(0.07, 1, 0.07), MAT.waterFall, false, false);
  root.add(pourStream);

  /* ================= 田 ================= */

  const fieldW = G.fieldX1 - G.fieldEdgeX;
  const fieldD = G.fieldHalfZ * 2;
  const fieldCX = (G.fieldEdgeX + G.fieldX1) / 2;

  const fieldBody = mesh(box(fieldW, 0.16, fieldD), MAT.fieldSide, false, true);
  fieldBody.position.set(fieldCX, G.fieldY - 0.08, 0);
  root.add(fieldBody);

  const fieldTop = mesh(new THREE.PlaneGeometry(fieldW, fieldD), MAT.field, false, true);
  fieldTop.rotation.x = -Math.PI / 2;
  fieldTop.position.set(fieldCX, G.fieldY + 0.005, 0);
  root.add(fieldTop);

  const paddy = mesh(new THREE.PlaneGeometry(fieldW - 0.16, fieldD - 0.16), MAT.paddy, false, false);
  paddy.rotation.x = -Math.PI / 2;
  paddy.position.set(fieldCX, G.fieldY + 0.012, 0);
  root.add(paddy);

  // 田垄
  for (const [w, d, x, z] of [
    [fieldW, 0.14, fieldCX, G.fieldHalfZ],
    [fieldW, 0.14, fieldCX, -G.fieldHalfZ],
    [0.14, fieldD, G.fieldX1, 0],
    [0.14, fieldD, G.fieldEdgeX, 0],
  ]) {
    const ridge = mesh(box(w, 0.2, d), MAT.fieldSide, false, true);
    ridge.position.set(x, G.fieldY + 0.04, z);
    root.add(ridge);
  }

  // 稻株（实例化）
  {
    const geo = new THREE.ConeGeometry(0.045, 0.28, 4);
    const crops = new THREE.InstancedMesh(geo, MAT.crop, 260);
    const m4 = new THREE.Matrix4();
    const v = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3(1, 1, 1);
    let n = 0;
    for (let iz = 0; iz < 13 && n < 260; iz++) {
      for (let ix = 0; ix < 20 && n < 260; ix++) {
        const x = G.fieldEdgeX + 0.28 + ix * 0.24;
        const z = -2.8 + iz * 0.46;
        v.set(x + (iz % 2) * 0.07, G.fieldY + 0.16, z);
        m4.compose(v, q, s);
        crops.setMatrixAt(n++, m4);
      }
    }
    crops.instanceMatrix.needsUpdate = true;
    crops.castShadow = true;
    crops.receiveShadow = true;
    root.add(crops);
  }

  /* ================= 井边散石 ================= */

  {
    const rockGeo = new THREE.IcosahedronGeometry(0.22, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, MAT.rock, 22);
    const m4 = new THREE.Matrix4();
    const v = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const s = new THREE.Vector3();
    let seed = 431;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let i = 0; i < 22; i++) {
      const x = -6 + rnd() * 12;
      const z = -4.5 + rnd() * 9;
      if (Math.abs(x) < 0.8 && Math.abs(z) < 0.8) { // 避开井和支点
        e.set(rnd() * 3, rnd() * 3, rnd() * 3); q.setFromEuler(e);
        v.set(x + 2, 0.05, z); s.set(0.5, 0.4, 0.5);
      } else {
        e.set(rnd() * 3, rnd() * 3, rnd() * 3); q.setFromEuler(e);
        const sc = 0.4 + rnd() * 0.8;
        v.set(x, 0.04 + sc * 0.05, z); s.set(sc, sc * 0.6, sc);
      }
      m4.compose(v, q, s);
      rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    root.add(rocks);
  }

  /* ================= 水花粒子 ================= */

  const DROP_N = 150;
  const dropPos = new Float32Array(DROP_N * 3);
  const dropVel = new Float32Array(DROP_N * 3);
  const dropLife = new Float32Array(DROP_N);
  const dropFloor = new Float32Array(DROP_N);
  for (let i = 0; i < DROP_N; i++) dropPos[i * 3 + 1] = -999;
  const dropGeo = new THREE.BufferGeometry();
  dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3));

  const dropCanvas = makeCanvas(32);
  {
    const g = dropCanvas.getContext('2d');
    const grd = g.createRadialGradient(16, 16, 0, 16, 16, 15);
    grd.addColorStop(0, 'rgba(230,248,252,1)');
    grd.addColorStop(0.55, 'rgba(160,214,224,0.9)');
    grd.addColorStop(1, 'rgba(120,180,195,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 32, 32);
  }
  const dropTex = new THREE.CanvasTexture(dropCanvas);
  dropTex.colorSpace = THREE.SRGBColorSpace;
  const dropMat = new THREE.PointsMaterial({
    map: dropTex, color: 0xd7eef3, size: 0.075, transparent: true,
    opacity: 0.9, depthWrite: false, alphaTest: 0.02, sizeAttenuation: true,
  });
  const drops = new THREE.Points(dropGeo, dropMat);
  drops.frustumCulled = false;
  root.add(drops);
  let dropCursor = 0;
  let dropAccum = 0;

  function spawnDrop(x, y, z, vx, vy, vz, life, floorY) {
    const i = dropCursor;
    dropCursor = (dropCursor + 1) % DROP_N;
    dropPos[i * 3] = x;
    dropPos[i * 3 + 1] = y;
    dropPos[i * 3 + 2] = z;
    dropVel[i * 3] = vx;
    dropVel[i * 3 + 1] = vy;
    dropVel[i * 3 + 2] = vz;
    dropLife[i] = life;
    dropFloor[i] = floorY;
  }

  function updateDrops(dt, pour, splash, flowing, src) {
    const rate = (flowing ? (pour * 105 + splash * 30) : 0);
    dropAccum += rate * dt;
    let guard = 0;
    while (dropAccum >= 1 && guard++ < 30) {
      dropAccum -= 1;
      if (pour > 0.02) {
        spawnDrop(
          src.pourX + (Math.random() - 0.5) * 0.16,
          src.pourY + (Math.random() - 0.5) * 0.08,
          0.04 * (Math.random() - 0.5),
          0.2 + Math.random() * 0.45, -0.15 - Math.random() * 0.25, (Math.random() - 0.5) * 0.25,
          0.55 + Math.random() * 0.35, src.channelY,
        );
      } else {
        spawnDrop(
          src.wellX + (Math.random() - 0.5) * 0.5,
          src.waterY + 0.01,
          (Math.random() - 0.5) * 0.4,
          (Math.random() - 0.5) * 0.55, 0.7 + Math.random() * 0.9, (Math.random() - 0.5) * 0.5,
          0.4 + Math.random() * 0.3, src.waterY,
        );
      }
    }

    for (let i = 0; i < DROP_N; i++) {
      if (dropLife[i] <= 0) continue;
      dropLife[i] -= dt;
      if (dropLife[i] <= 0) { dropPos[i * 3 + 1] = -999; continue; }
      dropVel[i * 3 + 1] -= 9.81 * dt;
      dropPos[i * 3] += dropVel[i * 3] * dt;
      dropPos[i * 3 + 1] += dropVel[i * 3 + 1] * dt;
      dropPos[i * 3 + 2] += dropVel[i * 3 + 2] * dt;
      if (dropPos[i * 3 + 1] < dropFloor[i]) {
        dropLife[i] = 0;
        dropPos[i * 3 + 1] = -999;
      }
    }
    dropGeo.attributes.position.needsUpdate = true;
  }

  /* ================= 热点 ================= */

  const hotspotGeo = new THREE.SphereGeometry(0.065, 16, 12);
  const hotspotMat = new THREE.MeshBasicMaterial({ color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false });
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
    stone: addHotspot('stone', -1.0, 1.5, 0.2),
    beam: addHotspot('beam', 1.0, PIVOT_Y, 0.2),
    post: addHotspot('post', 0, PIVOT_Y * 0.6, 0.35),
    bucket: addHotspot('bucket', 2.8, 0.5, 0.35),
    rope: addHotspot('rope', 2.8, 1.8, 0.25),
    well: addHotspot('well', 2.8, -0.8, 0.3),
    channel: addHotspot('channel', 3.8, 0.45, 0.3),
    field: addHotspot('field', 7.2, G.fieldY + 0.5, 0.5),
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

  /* ================= 初始化 ================= */

  const d0 = sim.derive();
  rebuildGround(d0.wellX);
  root.updateMatrixWorld(true);

  /* ================= 每帧更新 ================= */

  function setRope(m, top, bottom) {
    const h = Math.max(0.001, top.y - bottom.y);
    m.position.set((top.x + bottom.x) / 2, (top.y + bottom.y) / 2, 0);
    m.scale.y = h;
  }

  function update(dt, d) {
    const p = sim.p;
    const H = p.H;
    const Lb = p.Lb;
    const Ls = p.Ls;
    const stroke = d.stroke ?? (H + G.dip);
    const amp = d.amplitude ?? 0;
    const wellX = d.wellX ?? (Lb * Math.cos(amp));
    const waterY = DISCHARGE_Y - H;

    const theta = sim.theta;
    const phi = amp * Math.sin(theta);
    const cosPhi = Math.cos(phi);
    const sinPhi = Math.sin(phi);

    // 横杆
    beamG.rotation.z = phi;
    beamBar.scale.x = Math.max(0.1, Ls + Lb);
    beamBar.position.x = (Lb - Ls) / 2;
    beamBandA.position.x = -Ls;
    beamBandB.position.x = Lb;

    const beamEnd = { x: Lb * cosPhi, y: PIVOT_Y + Lb * sinPhi };
    const stoneEnd = { x: -Ls * cosPhi, y: PIVOT_Y - Ls * sinPhi };

    // 桶绳长度（几何由 H 决定；换 H 时绳子会换长）
    const attachHighY = PIVOT_Y + stroke / 2;
    const ropeLen = Math.max(0.15, attachHighY - (DISCHARGE_Y + BUCKET_H));
    const bucketTop = { x: beamEnd.x, y: beamEnd.y - ropeLen };
    bucketG.position.set(bucketTop.x, bucketTop.y, 0);
    setRope(bucketRope, beamEnd, bucketTop);

    // 桶内水 / 倾桶
    const distTop = Math.abs(Math.atan2(
      Math.sin(theta - Math.PI / 2),
      Math.cos(theta - Math.PI / 2),
    ));
    const pour = smooth(0.55, 0.15, distTop);
    const upstroke = Math.cos(theta) > 0;
    const flowing = d.qLiftH > 0.005;

    bucketG.rotation.z = -pour * 1.02;
    bucketWater.visible = upstroke && flowing;
    bucketWater.scale.y = 1;
    bucketWaterMat.opacity = 0.78;

    // 配重石
    const mStone = p.counterweight ? Math.max(0, p.mStone) : 0;
    const stoneOn = mStone > 0.05;
    stoneG.visible = stoneOn;
    stoneRope.visible = stoneOn;
    let stoneCenter = { x: stoneEnd.x, y: stoneEnd.y - STONE_ROPE };
    if (stoneOn) {
      const sc = Math.cbrt(mStone / 30);
      stoneMesh.scale.set(0.33 * sc, 0.27 * sc, 0.29 * sc);
      stoneBand.scale.set(0.82 * sc, 0.82 * sc, 0.82 * sc);
      stoneCenter = {
        x: stoneEnd.x,
        y: stoneEnd.y - STONE_ROPE - 0.27 * sc,
      };
      stoneMesh.position.set(stoneCenter.x, stoneCenter.y, 0);
      stoneMesh.rotation.set(0.35, 0.6, 0.2);
      stoneBand.position.copy(stoneMesh.position);
      stoneBand.rotation.set(Math.PI / 2, 0, 0.15);
      setRope(stoneRope, stoneEnd, { x: stoneEnd.x, y: stoneEnd.y - STONE_ROPE });
    }

    // 井：随 Lb / H 移动
    wellG.position.x = wellX;
    wellWater.position.y = waterY;
    wellU.uTime.value = sim.time;
    wellU.uFlow.value = 0.08;
    if (groundWellX == null || Math.abs(groundWellX - wellX) > 1.5e-2) rebuildGround(wellX);

    // 水渠：从桶的右侧开始，到田边
    const channelStart = wellX + 0.25;
    const channelEnd = G.fieldEdgeX;
    const channelLen = Math.max(0.15, channelEnd - channelStart);
    const channelCX = channelStart + channelLen / 2;
    channelBottom.scale.x = channelLen;
    channelBottom.position.set(channelCX, G.channelY, 0);
    channelSideA.scale.x = channelLen;
    channelSideA.position.set(channelCX, G.channelY + 0.1, G.channelHalfZ + 0.015);
    channelSideB.scale.x = channelLen;
    channelSideB.position.set(channelCX, G.channelY + 0.1, -G.channelHalfZ - 0.015);
    channelWater.visible = flowing;
    channelWater.scale.x = Math.max(0.1, channelLen - 0.08);
    channelWater.position.set(channelCX, G.channelY + 0.035, 0);
    channelWaterMat.opacity = flowing ? 0.55 + 0.2 * Math.min(1, d.fActual / 20) : 0;

    // 渠末端落水
    channelFall.visible = flowing;
    if (flowing) {
      const fallH = Math.max(0.05, G.channelY - G.fieldY);
      channelFall.scale.set(1, fallH, 1);
      channelFall.position.set(G.fieldEdgeX + 0.02, G.fieldY + fallH / 2, 0);
      MAT.waterFall.opacity = 0.5;
    }

    // 桶口向渠的落水柱
    pourStream.visible = flowing && pour > 0.02;
    if (pourStream.visible) {
      const topY = bucketTop.y - 0.04;
      const bottomY = G.channelY;
      const h = Math.max(0.04, topY - bottomY);
      pourStream.scale.set(1, h, 1);
      pourStream.position.set(wellX + 0.31, bottomY + h / 2, 0);
    }

    // 田面水色：水多时更亮
    MAT.paddy.opacity = flowing ? 0.14 + 0.12 * Math.min(1, d.coverage) : 0.1;

    // 热点
    hs.stone.position.set(stoneOn ? stoneCenter.x : stoneEnd.x, stoneCenter.y, 0.25);
    const bx = Lb * 0.55 * cosPhi;
    const by = PIVOT_Y + Lb * 0.55 * sinPhi;
    hs.beam.position.set(bx, by, 0.25);
    hs.post.position.set(0, PIVOT_Y * 0.6, 0.38);
    hs.bucket.position.set(bucketTop.x, bucketTop.y - BUCKET_H * 0.5, 0.38);
    hs.rope.position.set(beamEnd.x, (beamEnd.y + bucketTop.y) / 2, 0.28);
    hs.well.position.set(wellX, waterY + 0.3, 0.35);
    hs.channel.position.set(channelCX, G.channelY + 0.25, 0.35);
    hs.field.position.set(fieldCX, G.fieldY + 0.55, 0.6);

    // 水花
    const splash = smooth(0.6, 0.2, Math.abs(Math.atan2(
      Math.sin(theta + Math.PI / 2),
      Math.cos(theta + Math.PI / 2),
    )));
    updateDrops(dt, pour, splash, flowing, {
      pourX: wellX + 0.3,
      pourY: bucketTop.y - 0.12,
      wellX,
      waterY,
      channelY: G.channelY,
    });
  }

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam(id) {
      if (id === 'counterweight' || id === 'mStone') {
        const on = !!sim.p.counterweight && sim.p.mStone > 0.05;
        stoneG.visible = on;
        stoneRope.visible = on;
      }
    },
    // 调试 / 自检出口
    beamG, bucketG, stoneG, wellG, wellWater, channelWater, pourStream,
  };
}
