/**
 * 筒车三维场景
 *
 * 坐标：X 沿碓轴（田亩在 +X 一侧），Y 向上，Z 为水流方向（水自 +Z 流向 −Z）。
 * 水轮在 YZ 平面内绕 X 轴转；竹筒沿轮周密排；轮顶的「笕」把水送往 +X 的田亩。
 *
 * 几何自洽：轮半径 R 来自 sim.p.R；提升高度 = 轴心高 + R − 水面高。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture, makeWater,
  box, cyl, radialBar,
} from '../../engine/three-kit.js';

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texBamboo = woodTexture('#b89a52', '#8a7038');
  const texStone = stoneTexture();
  const texGround = groundTexture();

  const MAT = {
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    bamboo: new THREE.MeshStandardMaterial({ map: texBamboo, roughness: 0.8, metalness: 0.02 }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.94, metalness: 0 }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStone, color: 0xb6b1a6, roughness: 0.95 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.55, metalness: 0.75 }),
  };
  MAT.ground = new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1.0 });
  MAT.field = new THREE.MeshStandardMaterial({ color: 0x5f7a3c, roughness: 1.0 });
  MAT.crop = new THREE.MeshStandardMaterial({ color: 0x7a9a45, roughness: 1.0 });
  MAT.envStone = new THREE.MeshStandardMaterial({ map: texStone, color: 0x9d968a, roughness: 0.97 });
  MAT.envWood = new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9 });
  MAT.rock = new THREE.MeshStandardMaterial({ map: texStone, color: 0x9b9488, roughness: 0.98 });
  MAT.grass = new THREE.MeshStandardMaterial({ color: 0x6e7a4a, roughness: 1, side: THREE.DoubleSide });

  const clipMats = [];
  const reg = (m) => { clipMats.push(m); return m; };
  for (const k of ['wood', 'woodDark', 'bamboo', 'stone', 'stoneDark', 'iron']) reg(MAT[k]);

  /* ================= 地面与河道 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(64, 64), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  root.add(ground);

  const CH = { x0: -1.5, x1: 1.5, z0: -2.4, z1: 8.6 };
  const WY = CONST.waterSurface;

  // 河床
  const bed = new THREE.Mesh(box(CH.x1 - CH.x0 + 1.2, 0.2, CH.z1 - CH.z0), MAT.envStone);
  bed.position.set((CH.x0 + CH.x1) / 2, -0.1, (CH.z0 + CH.z1) / 2);
  bed.receiveShadow = true;
  root.add(bed);

  // 两岸
  for (const [sx, w] of [[-1, 2.2], [1, 2.2]]) {
    const bank = new THREE.Mesh(box(w, 0.5, CH.z1 - CH.z0), MAT.envStone);
    bank.position.set(sx > 0 ? CH.x1 + w / 2 : CH.x0 - w / 2, 0.08, (CH.z0 + CH.z1) / 2);
    bank.receiveShadow = true; bank.castShadow = true;
    root.add(bank);
  }

  /* ================= 水面 ================= */

  const { material: waterMat, uniforms: waterU } = makeWater();
  const waterGeo = new THREE.PlaneGeometry(CH.x1 - CH.x0, CH.z1 - CH.z0, 40, 64);
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set((CH.x0 + CH.x1) / 2, WY, (CH.z0 + CH.z1) / 2);
  root.add(water);

  /* ================= 堰陂 ================= */

  const WEIR_Z = 2.0;
  const weir = new THREE.Mesh(box(CH.x1 - CH.x0 + 0.4, 0.42, 0.34), MAT.envStone);
  weir.position.set((CH.x0 + CH.x1) / 2, 0.22, WEIR_Z);
  weir.castShadow = true; weir.receiveShadow = true;
  root.add(weir);
  // 中间留一道低缺口（水从缺口过，绕于轮下）
  const notch = new THREE.Mesh(box(0.9, 0.2, 0.4), MAT.envStone);
  notch.position.set(0, 0.1, WEIR_Z);
  root.add(notch);

  /* ================= 轴与支架 ================= */

  const shaftY = CONST.shaftY;
  const shaftLen = 1.9;
  const shaft = new THREE.Mesh(cyl(0.075, 0.075, shaftLen, 8), MAT.woodDark);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.set(0, shaftY, 0);
  shaft.castShadow = true;
  root.add(shaft);

  // 人字形支架（两端）
  for (const vx of [-0.78, 0.78]) {
    const g = new THREE.Group();
    g.position.set(vx, 0, 0);
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(cyl(0.06, 0.08, Math.hypot(shaftY, 0.72), 10), MAT.woodDark);
      leg.position.set(0, shaftY / 2, sz * 0.36);
      leg.rotation.x = -sz * Math.atan2(0.36, shaftY);
      leg.castShadow = true; leg.receiveShadow = true;
      g.add(leg);
    }
    const cap = new THREE.Mesh(box(0.14, 0.12, 0.9), MAT.wood);
    cap.position.set(0, shaftY, 0);
    cap.castShadow = true;
    g.add(cap);
    root.add(g);
  }

  /* ================= 水轮 + 竹筒（随 R / N 重建） ================= */

  const rotor = new THREE.Group();
  rotor.position.set(0, shaftY, 0);
  root.add(rotor);

  let wheel = null;

  function disposeGroup(g) {
    g.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  }

  function rebuildWheel() {
    if (wheel) { rotor.remove(wheel); disposeGroup(wheel); }
    wheel = new THREE.Group();
    rotor.add(wheel);

    const R = sim.p.R;
    const N = sim.p.N | 0;
    const width = CONST.wheel.width;
    const tubeLen = CONST.tube.len;
    const tubeR = CONST.tube.r;
    const tilt = (CONST.tube.tiltDeg * Math.PI) / 180;

    // 轮圈（两道）
    for (const sx of [-width / 2, width / 2]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.05, 8, 48), MAT.wood);
      rim.rotation.y = Math.PI / 2;
      rim.position.x = sx;
      rim.castShadow = true; rim.receiveShadow = true;
      wheel.add(rim);
    }
    // 内圈 + 轮毂
    const innerR = new THREE.Mesh(new THREE.TorusGeometry(R * 0.4, 0.04, 8, 32), MAT.wood);
    innerR.rotation.y = Math.PI / 2;
    wheel.add(innerR);
    const hub = new THREE.Mesh(cyl(0.13, 0.13, width + 0.14, 12), MAT.woodDark);
    hub.rotation.z = Math.PI / 2;
    hub.castShadow = true;
    wheel.add(hub);
    // 辐条
    const nSpokes = 12;
    for (let i = 0; i < nSpokes; i++) {
      const a = (i / nSpokes) * Math.PI * 2;
      const sp = radialBar(R - 0.1, 0.06, 0.06, MAT.wood);
      sp.rotation.x = a;
      sp.position.x = (i % 2 === 0 ? -0.16 : 0.16);
      wheel.add(sp);
    }

    const tubes = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const g = new THREE.Group();
      g.rotation.x = a;

      // 竹筒（圆筒，上口敞开，下端封底）
      const mesh = new THREE.Mesh(cyl(tubeR, tubeR, tubeLen, 8, 1, true), MAT.bamboo);
      mesh.position.set(0, R - 0.22, 0);
      mesh.rotation.x = tilt;
      mesh.castShadow = true;
      g.add(mesh);
      // 筒底封板
      const bottom = new THREE.Mesh(cyl(tubeR + 0.006, tubeR + 0.006, 0.03, 8), MAT.woodDark);
      bottom.position.set(0, R - 0.22 - tubeLen / 2 * Math.cos(tilt), -tubeLen / 2 * Math.sin(tilt));
      bottom.rotation.x = tilt;
      g.add(bottom);
      // 筒内水（随角度显隐）
      const wMat = new THREE.MeshStandardMaterial({ color: 0x4d8899, roughness: 0.2, transparent: true, opacity: 0.85 });
      const wMesh = new THREE.Mesh(cyl(tubeR - 0.012, tubeR - 0.012, tubeLen * 0.55, 8), wMat);
      wMesh.position.set(0, R - 0.22 - tubeLen * 0.2 * Math.cos(tilt), -tubeLen * 0.2 * Math.sin(tilt));
      wMesh.rotation.x = tilt;
      wMesh.visible = false;
      g.add(wMesh);

      // 叶片（在筒与筒之间，拨水）
      const blade = new THREE.Mesh(box(0.05, 0.42, 0.03), MAT.wood);
      blade.position.set(0, R - 0.12, 0);
      blade.rotation.x = Math.PI / 2;
      blade.castShadow = true;
      g.add(blade);

      wheel.add(g);
      tubes.push({ group: g, angle: a, water: wMesh, mat: wMat });
    }

    wheel.userData.tubes = tubes;
    wheel.userData.R = R;
  }

  rebuildWheel();

  /* ================= 笕（水槽） ================= */

  const troughG = new THREE.Group();
  root.add(troughG);
  const TROUGH_LEN = 3.1;
  const TROUGH_TILT = -0.085;

  const troughMat = MAT.envWood;
  const troughBottom = new THREE.Mesh(box(TROUGH_LEN, 0.06, 0.34), troughMat);
  troughBottom.position.set(TROUGH_LEN / 2, 0, 0);
  troughBottom.castShadow = true; troughBottom.receiveShadow = true;
  troughG.add(troughBottom);
  for (const sz of [-0.17, 0.17]) {
    const side = new THREE.Mesh(box(TROUGH_LEN, 0.2, 0.04), troughMat);
    side.position.set(TROUGH_LEN / 2, 0.1, sz);
    troughG.add(side);
  }
  const troughWaterMat = new THREE.MeshStandardMaterial({ color: 0x5d90a0, roughness: 0.15, transparent: true, opacity: 0.75 });
  const troughWater = new THREE.Mesh(box(TROUGH_LEN - 0.1, 0.03, 0.28), troughWaterMat);
  troughWater.position.set(TROUGH_LEN / 2, 0.07, 0);
  troughG.add(troughWater);

  // 笕口的水落向田里（独立水柱，位置随轮半径更新）
  const fallMat = new THREE.MeshStandardMaterial({ color: 0x7fb0bd, transparent: true, opacity: 0.5, roughness: 0.1 });
  const fall = new THREE.Mesh(box(0.12, 1, 0.12), fallMat);
  root.add(fall);

  /* ================= 田亩 ================= */

  const fieldG = new THREE.Group();
  root.add(fieldG);
  const field = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 5.0), MAT.field);
  field.rotation.x = -Math.PI / 2;
  field.position.set(5.3, 0.03, -0.6);
  field.receiveShadow = true;
  fieldG.add(field);

  // 稻株（实例化小锥）
  {
    const geo = new THREE.ConeGeometry(0.05, 0.3, 4);
    const crops = new THREE.InstancedMesh(geo, MAT.crop, 260);
    const m4 = new THREE.Matrix4();
    let n = 0;
    for (let r = 0; r < 13; r++) {
      for (let c = 0; c < 26; c++) {
        if (n >= 260) break;
        const x = 3.4 + c * 0.18 + (r % 2) * 0.09;
        const z = -2.9 + r * 0.38;
        m4.makeTranslation(x, 0.16, z);
        crops.setMatrixAt(n++, m4);
      }
    }
    crops.instanceMatrix.needsUpdate = true;
    fieldG.add(crops);
  }

  // 田埂（围一圈）
  for (const [w, d, x, z] of [[5.2, 0.12, 5.3, 1.9], [5.2, 0.12, 5.3, -3.1], [0.12, 5.0, 2.7, -0.6], [0.12, 5.0, 7.9, -0.6]]) {
    const ridge = new THREE.Mesh(box(w, 0.14, d), MAT.envStone);
    ridge.position.set(x, 0.07, z);
    fieldG.add(ridge);
  }

  /* ================= 拴木 ================= */

  const stopG = new THREE.Group();
  root.add(stopG);
  const stopPost = new THREE.Mesh(box(0.14, 0.7, 0.14), MAT.envWood);
  stopPost.castShadow = true;
  stopG.add(stopPost);
  const stopArm = new THREE.Mesh(cyl(0.045, 0.045, 0.9, 8), MAT.envWood);
  stopArm.rotation.x = Math.PI / 2;
  stopArm.castShadow = true;
  stopG.add(stopArm);
  const stopShoe = new THREE.Mesh(box(0.2, 0.12, 0.2), MAT.iron);
  stopG.add(stopShoe);

  /* ================= 岸边散置 ================= */

  {
    const rockGeo = new THREE.IcosahedronGeometry(0.22, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, MAT.rock, 70);
    rocks.castShadow = true; rocks.receiveShadow = true;
    const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion();
    const e = new THREE.Euler(); const v = new THREE.Vector3(); const sc = new THREE.Vector3();
    let seed = 771;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let i = 0; i < 70; i++) {
      const side = rnd() < 0.5 ? -1 : 1;
      const x = side * (CH.x1 + 0.4 + rnd() * 2.6);
      const z = -3.5 + rnd() * 12;
      if (side > 0 && x > 2.6 && z > -3.4 && z < 2.2) continue;
      const s = 0.4 + rnd() * 1.2;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3); q.setFromEuler(e);
      v.set(x, 0.02 + s * 0.1, z); sc.set(s, s * (0.5 + rnd() * 0.5), s);
      m4.compose(v, q, sc); rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    root.add(rocks);
  }

  /* ================= 热点 ================= */

  const hotspotGeo = new THREE.SphereGeometry(0.06, 16, 12);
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
    wheel: addHotspot('wheel', 0.1, shaftY, -1.0),
    tube: addHotspot('tube', 0.1, shaftY + 1.3, 0.35),
    weir: addHotspot('weir', 0, 0.5, WEIR_Z),
    trough: addHotspot('trough', 1.7, shaftY + 1.6, 0),
    frame: addHotspot('frame', 0.78, shaftY + 0.05, 0),
    stop: addHotspot('stop', 0, 0.95, 0.7),
    field: addHotspot('field', 5.0, 0.35, -0.8),
    stream: addHotspot('stream', 0, 0.36, 3.6),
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

  const TAU = Math.PI * 2;
  function update(dt, d) {
    const R = sim.p.R;

    // 转子
    rotor.rotation.x = sim.theta;

    // 竹筒内的水：在上升半周显示
    const tubes = wheel.userData.tubes || [];
    for (const t of tubes) {
      let ang = (t.angle + sim.theta) % TAU;
      if (ang < 0) ang += TAU;
      // 世界角 ang：π 在正下，0/2π 在正上；π→2π 为上行的半边
      const rising = ang > Math.PI && ang < TAU - 0.18;
      t.water.visible = rising && d.fill > 0.02;
      if (t.water.visible) t.water.scale.y = Math.max(0.08, d.fill);
      t.mat.opacity = 0.85;
    }

    // 水面流动强度
    waterU.uTime.value = sim.time;
    waterU.uFlow.value = Math.min(1, d.Q / 0.25);

    // 笕：随轮顶高度
    troughG.position.set(0.28, shaftY + R + 0.12, 0);
    troughG.rotation.z = TROUGH_TILT;
    const flowOn = d.qLift > 1e-5;
    troughWater.visible = flowOn;
    fall.visible = flowOn;
    // 笕口落水柱：从笕端垂到田面
    const endX = 0.28 + TROUGH_LEN * Math.cos(TROUGH_TILT);
    const endY = shaftY + R + 0.12 - TROUGH_LEN * Math.sin(TROUGH_TILT);
    const fallH = Math.max(0.2, endY - 0.05);
    fall.scale.y = fallH;
    fall.position.set(endX, 0.05 + fallH / 2, 0);
    troughWaterMat.opacity = flowOn ? 0.45 + 0.4 * Math.min(1, d.fill) : 0;
    fallMat.opacity = flowOn ? 0.3 + 0.35 * Math.min(1, d.fill) : 0;

    // 拴木：刹车时贴近轮缘
    const pegY = shaftY - 0.35 * R;
    const rimZ = Math.sqrt(Math.max(0.01, R * R - Math.pow(pegY - shaftY, 2)));
    const zShoe = rimZ + (sim.p.brake ? 0.06 : 0.45);
    stopShoe.position.set(0, pegY, zShoe);
    stopArm.position.set(0, pegY, zShoe + 0.45);
    stopPost.position.set(0, pegY - 0.35, zShoe + 0.45);
    hs.stop.position.set(0, pegY + 0.12, zShoe + 0.6);

    // 热点随 R 移动
    hs.wheel.position.set(0.1, shaftY, -R * 0.62);
    hs.tube.position.set(0.1, shaftY + R - 0.25, 0.32);
    hs.trough.position.set(1.7, shaftY + R + 0.12, 0);
  }

  return {
    root, rotor, hotspots, update, setClipping,
    onParam(id) {
      if (id === 'R' || id === 'N') rebuildWheel();
    },
  };
}
