/**
 * 水排三维场景
 *
 * 坐标：X 为河宽方向（岸在 +X），Y 向上，Z 为水流方向（水自 +Z 流向 −Z）。
 * 水轮在 YZ 平面内绕 X 轴转；轴沿 X 伸到岸上；岸上的星形凸轮把旋转变成
 * 推杆沿 Z 的往复，推杆带动木扇（箱式风箱），风经风管送入炼铁炉。
 *
 * 几何自洽：轴高、轮半径、凸轮半径、风箱截面、风管与炉的位置都从 CONST 推出。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture, makeWater,
  box, cyl, radialBar,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const L = CONST.layout;
  const bankY = L.bankY;
  const shaftY = CONST.shaftY;
  const camX = L.camX;
  const camZ = L.camZ;
  const zBack = camZ - L.bellowsBackGap;
  const zFront = zBack - (CONST.bellows.stroke + CONST.bellows.deadLen);
  const zPiston0 = zBack - L.bellowsPistonInset;
  const zContact0 = camZ - CONST.bellows.camMinRadius;

  /* ================= 材质与贴图 ================= */

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texBamboo = woodTexture('#b89a52', '#8a7038');
  const texStone = stoneTexture();
  const texClay = stoneTexture('#8a6a4c', '#5a412e');
  const texGround = groundTexture();

  const MAT = {
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    bamboo: new THREE.MeshStandardMaterial({ map: texBamboo, roughness: 0.8, metalness: 0.02 }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.94, metalness: 0 }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStone, color: 0xb6b1a6, roughness: 0.95 }),
    clay: new THREE.MeshStandardMaterial({ map: texClay, color: 0xc49a78, roughness: 0.95 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.55, metalness: 0.75 }),
    leather: new THREE.MeshStandardMaterial({ color: 0x5c3d26, roughness: 0.88, metalness: 0.02 }),
    panel: new THREE.MeshStandardMaterial({
      color: 0x9fb9b3, roughness: 0.25, metalness: 0.05,
      transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide,
    }),
    pipe: new THREE.MeshStandardMaterial({
      color: 0xa8876a, roughness: 0.9, metalness: 0.05,
      transparent: true, opacity: 0.65, depthWrite: false, side: THREE.DoubleSide,
    }),
    char: new THREE.MeshStandardMaterial({ color: 0x241c16, roughness: 1 }),
    glow: new THREE.MeshBasicMaterial({ color: 0xff7a2a }),
    smoke: new THREE.MeshBasicMaterial({ color: 0x8e8e8a, transparent: true, opacity: 0.16, depthWrite: false }),
    air: new THREE.MeshBasicMaterial({ color: 0xc8ecff, transparent: true, opacity: 0.85, depthWrite: false }),
    hotspot: new THREE.MeshBasicMaterial({ color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false }),
  };
  MAT.furnaceInner = new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 1.0, side: THREE.BackSide });
  MAT.ground = new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1.0 });
  MAT.bank = new THREE.MeshStandardMaterial({ map: texGround, color: 0xb8a688, roughness: 1.0 });
  MAT.rock = new THREE.MeshStandardMaterial({ map: texStone, color: 0x9b9488, roughness: 0.98 });
  MAT.grass = new THREE.MeshStandardMaterial({ color: 0x6e7a4a, roughness: 1, side: THREE.DoubleSide });

  const clipMats = [];
  const reg = (m) => { clipMats.push(m); return m; };
  for (const k of ['wood', 'woodDark', 'bamboo', 'stone', 'stoneDark', 'clay', 'iron', 'leather', 'panel', 'pipe', 'char', 'glow', 'furnaceInner']) reg(MAT[k]);

  /* ================= 河道与岸 ================= */

  const CH = { x0: -L.channelHalf, x1: L.channelHalf, z0: -7, z1: 7 };
  const WY = CONST.waterSurface;

  const groundFar = new THREE.Mesh(new THREE.PlaneGeometry(8, 14), MAT.bank);
  groundFar.rotation.x = -Math.PI / 2;
  groundFar.position.set(-5, bankY, 0);
  groundFar.receiveShadow = true;
  root.add(groundFar);

  const groundNear = new THREE.Mesh(new THREE.PlaneGeometry(8, 14), MAT.bank);
  groundNear.rotation.x = -Math.PI / 2;
  groundNear.position.set(5, bankY, 0);
  groundNear.receiveShadow = true;
  root.add(groundNear);

  const bed = new THREE.Mesh(box(2.0, 0.2, 14), MAT.stoneDark);
  bed.position.set(0, L.bedY - 0.1, 0);
  bed.receiveShadow = true;
  root.add(bed);

  for (const x of [CH.x0, CH.x1]) {
    const wall = new THREE.Mesh(box(0.12, 1.15, 14), MAT.stone);
    wall.position.set(x, (bankY + L.bedY) / 2, 0);
    wall.receiveShadow = true;
    wall.castShadow = true;
    root.add(wall);
  }

  /* ================= 水面 ================= */

  const { material: waterMat, uniforms: waterU } = makeWater();
  const water = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 14, 24, 80), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, WY, 0);
  root.add(water);

  /* ================= 堰闸 ================= */

  const weir = new THREE.Group();
  root.add(weir);
  {
    const sill = new THREE.Mesh(box(2.0, 0.5, 0.36), MAT.stone);
    sill.position.set(0, 0.15, L.weirZ);
    sill.castShadow = true; sill.receiveShadow = true;
    weir.add(sill);

    for (const sx of [-0.68, 0.68]) {
      const pier = new THREE.Mesh(box(0.34, 1.95, 0.42), MAT.stone);
      pier.position.set(sx, 0.375, L.weirZ);
      pier.castShadow = true; pier.receiveShadow = true;
      weir.add(pier);
    }
    const beam = new THREE.Mesh(box(1.72, 0.12, 0.28), MAT.stone);
    beam.position.set(0, 1.25, L.weirZ);
    beam.castShadow = true;
    weir.add(beam);

    const windlass = new THREE.Mesh(cyl(0.06, 0.06, 1.35, 10), MAT.woodDark);
    windlass.rotation.z = Math.PI / 2;
    windlass.position.set(0, 1.38, L.weirZ);
    windlass.castShadow = true;
    weir.add(windlass);
  }

  const gateBoard = new THREE.Mesh(box(0.86, 0.58, 0.07), MAT.wood);
  gateBoard.position.set(0, 0.86, L.weirZ - 0.09);
  gateBoard.castShadow = true; gateBoard.receiveShadow = true;
  root.add(gateBoard);
  let gateY = sim.p.sluice ? 0.86 : 0.02;

  /* ================= 轴与支架 ================= */

  const shaft = new THREE.Mesh(cyl(0.075, 0.075, L.shaftX[1] - L.shaftX[0], 10), MAT.woodDark);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.set((L.shaftX[0] + L.shaftX[1]) / 2, shaftY, 0);
  shaft.castShadow = true;
  root.add(shaft);

  for (const bx of L.supportX) {
    const g = new THREE.Group();
    g.position.x = bx;
    const legLen = Math.hypot(shaftY - bankY, 0.55);
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(cyl(0.06, 0.08, legLen, 10), MAT.woodDark);
      leg.position.set(0, (shaftY + bankY) / 2, sz * 0.275);
      leg.rotation.x = -sz * Math.atan2(0.55, shaftY - bankY);
      leg.castShadow = true; leg.receiveShadow = true;
      g.add(leg);
    }
    const cap = new THREE.Mesh(box(0.16, 0.13, 1.25), MAT.wood);
    cap.position.set(0, shaftY, 0);
    cap.castShadow = true;
    g.add(cap);
    root.add(g);
  }

  /* ================= 水轮（随 R 重建） ================= */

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
    const width = CONST.wheel.width;

    for (const sx of [-width / 2, width / 2]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.055, 8, 48), MAT.wood);
      rim.rotation.y = Math.PI / 2;
      rim.position.x = sx;
      rim.castShadow = true; rim.receiveShadow = true;
      wheel.add(rim);
    }

    const innerR = new THREE.Mesh(new THREE.TorusGeometry(R * 0.42, 0.04, 8, 32), MAT.wood);
    innerR.rotation.y = Math.PI / 2;
    innerR.castShadow = true;
    wheel.add(innerR);

    const hub = new THREE.Mesh(cyl(0.14, 0.14, width + 0.16, 12), MAT.woodDark);
    hub.rotation.z = Math.PI / 2;
    hub.castShadow = true;
    wheel.add(hub);

    const nSpokes = 10;
    for (let i = 0; i < nSpokes; i++) {
      const sp = radialBar(R - 0.1, 0.065, 0.065, MAT.wood);
      sp.rotation.x = (i / nSpokes) * TAU;
      sp.position.x = i % 2 === 0 ? -0.15 : 0.15;
      wheel.add(sp);
    }

    const nBlades = 16;
    for (let i = 0; i < nBlades; i++) {
      const g = new THREE.Group();
      g.rotation.x = (i / nBlades) * TAU;
      const blade = new THREE.Mesh(box(width * 0.92, 0.34, 0.045), MAT.wood);
      blade.position.set(0, R - 0.17, 0);
      blade.castShadow = true; blade.receiveShadow = true;
      g.add(blade);
      wheel.add(g);
    }
  }
  rebuildWheel();

  /* ================= 星形凸轮（随 nCams 重建） ================= */

  const camGroup = new THREE.Group();
  camGroup.position.set(camX, shaftY, camZ);
  root.add(camGroup);

  let camMesh = null;
  function rebuildCam() {
    if (camMesh) { camGroup.remove(camMesh); disposeGroup(camMesh); }
    camMesh = new THREE.Group();
    camGroup.add(camMesh);

    const nCams = Math.max(1, sim.p.nCams | 0);
    const rMin = CONST.bellows.camMinRadius;
    const stroke = CONST.bellows.stroke;
    const depth = CONST.bellows.camThickness;
    const N = Math.max(96, nCams * 48);

    // 在局部 XY 平面画 nCams 瓣轮廓：φ=0 处半径最小；
    // 旋转后局部 +X 对应世界 −Z，也就是推杆接触凸轮的那一侧。
    const shape = new THREE.Shape();
    for (let i = 0; i < N; i++) {
      const phi = (i / N) * TAU;
      const r = rMin + stroke * 0.5 * (1 - Math.cos(nCams * phi));
      const x = r * Math.cos(phi);
      const y = r * Math.sin(phi);
      if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    }
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth, bevelEnabled: false, curveSegments: 1, steps: 1,
    });
    geo.rotateY(Math.PI / 2);
    geo.translate(-depth / 2, 0, 0);
    const star = new THREE.Mesh(geo, MAT.wood);
    star.castShadow = true; star.receiveShadow = true;
    camMesh.add(star);

    const hub = new THREE.Mesh(cyl(0.10, 0.10, depth + 0.08, 12), MAT.iron);
    hub.rotation.z = Math.PI / 2;
    hub.castShadow = true;
    camMesh.add(hub);
  }
  rebuildCam();

  /* ================= 风箱（随 Vair 重建） ================= */

  let bellowsStatic = null;
  let followerGroup = null;
  let springMesh = null;
  let springAnchor = null;

  function rebuildBellows() {
    if (bellowsStatic) { root.remove(bellowsStatic); disposeGroup(bellowsStatic); }
    if (followerGroup) { root.remove(followerGroup); disposeGroup(followerGroup); }
    if (springMesh) { root.remove(springMesh); springMesh.geometry.dispose(); springMesh = null; }

    const side = Math.sqrt((sim.p.Vair / 1000) / CONST.bellows.stroke);
    const length = CONST.bellows.stroke + CONST.bellows.deadLen;
    const zMid = (zBack + zFront) / 2;
    const bottomY = shaftY - side / 2;

    bellowsStatic = new THREE.Group();
    root.add(bellowsStatic);

    // 木箱：上/下/后/前/−X 侧为木板，+X 侧为透明观察板。
    const top = new THREE.Mesh(box(side, 0.045, length), MAT.wood);
    top.position.set(camX, shaftY + side / 2, zMid);
    top.castShadow = true; top.receiveShadow = true;
    bellowsStatic.add(top);

    const bottom = new THREE.Mesh(box(side, 0.045, length), MAT.wood);
    bottom.position.set(camX, shaftY - side / 2, zMid);
    bottom.castShadow = true; bottom.receiveShadow = true;
    bellowsStatic.add(bottom);

    const back = new THREE.Mesh(box(side, side, 0.045), MAT.woodDark);
    back.position.set(camX, shaftY, zBack);
    back.castShadow = true; back.receiveShadow = true;
    bellowsStatic.add(back);

    const front = new THREE.Mesh(box(side, side, 0.045), MAT.woodDark);
    front.position.set(camX, shaftY, zFront);
    front.castShadow = true; front.receiveShadow = true;
    bellowsStatic.add(front);

    const sideMinus = new THREE.Mesh(box(0.045, side, length), MAT.wood);
    sideMinus.position.set(camX - side / 2, shaftY, zMid);
    sideMinus.castShadow = true; sideMinus.receiveShadow = true;
    bellowsStatic.add(sideMinus);

    const panel = new THREE.Mesh(box(0.018, side - 0.05, length - 0.04), MAT.panel);
    panel.position.set(camX + side / 2 + 0.008, shaftY, zMid);
    bellowsStatic.add(panel);

    // 风箱支腿与横梁
    for (const sx of [-1, 1]) {
      for (const zz of [zBack - 0.06, zFront + 0.06]) {
        const leg = new THREE.Mesh(box(0.08, bottomY - bankY, 0.08), MAT.woodDark);
        leg.position.set(camX + sx * (side / 2 + 0.06), (bottomY + bankY) / 2, zz);
        leg.castShadow = true; leg.receiveShadow = true;
        bellowsStatic.add(leg);
      }
      const beam = new THREE.Mesh(box(0.08, 0.08, length + 0.2), MAT.woodDark);
      beam.position.set(camX + sx * (side / 2 + 0.06), bottomY - 0.045, zMid);
      beam.castShadow = true;
      bellowsStatic.add(beam);
    }

    // 出风嘴
    const nozzle = new THREE.Mesh(cyl(0.105, 0.105, 0.12, 14), MAT.pipe);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(camX, shaftY, zFront - 0.08);
    bellowsStatic.add(nozzle);

    followerGroup = new THREE.Group();
    root.add(followerGroup);

    // 活塞板
    const piston = new THREE.Mesh(box(side - 0.05, side - 0.05, 0.055), MAT.wood);
    piston.position.set(camX, shaftY, zPiston0);
    piston.castShadow = true; piston.receiveShadow = true;
    followerGroup.add(piston);
    const pistonCore = new THREE.Mesh(box(side * 0.45, side * 0.45, 0.02), MAT.woodDark);
    pistonCore.position.set(camX, shaftY, zPiston0 + 0.04);
    followerGroup.add(pistonCore);

    // 推杆：从活塞板伸到凸轮接触点
    const rodLen = zPiston0 - zContact0;
    const rod = new THREE.Mesh(cyl(0.035, 0.035, rodLen, 10), MAT.woodDark);
    rod.rotation.x = Math.PI / 2;
    rod.position.set(camX, shaftY, (zPiston0 + zContact0) / 2);
    rod.castShadow = true;
    followerGroup.add(rod);

    // 推杆头（压在凸轮上）
    const shoe = new THREE.Mesh(box(0.14, 0.12, 0.07), MAT.iron);
    shoe.position.set(camX, shaftY, zContact0 + 0.035);
    shoe.castShadow = true;
    followerGroup.add(shoe);

    // 劲竹（回位弹簧）：上端固定在风箱上方，下端拉在推杆上。
    springMesh = new THREE.Mesh(cyl(0.022, 0.022, 1, 8), MAT.bamboo);
    springMesh.castShadow = true;
    root.add(springMesh);
    springAnchor = new THREE.Vector3(camX, shaftY + side / 2 + 0.28, zBack + 0.15);
  }
  rebuildBellows();

  const Y_AXIS = new THREE.Vector3(0, 1, 0);
  function setBar(mesh, a, b) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = Math.max(1e-4, dir.length());
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(Y_AXIS, dir.normalize());
    mesh.scale.set(1, len, 1);
  }

  // 风箱离合手柄
  const clutchG = new THREE.Group();
  clutchG.position.set(camX + 0.32, shaftY + 0.38, camZ + 0.16);
  root.add(clutchG);
  {
    const post = new THREE.Mesh(cyl(0.03, 0.03, 0.34, 8), MAT.iron);
    post.position.y = -0.14;
    clutchG.add(post);
    const lever = new THREE.Mesh(box(0.34, 0.05, 0.06), MAT.woodDark);
    lever.position.x = 0.12;
    lever.castShadow = true;
    clutchG.add(lever);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), MAT.iron);
    knob.position.x = 0.3;
    clutchG.add(knob);
  }

  /* ================= 风管 ================= */

  const pipeG = new THREE.Group();
  root.add(pipeG);
  const PIPE_R = 0.10;
  const zPipeStart = zFront - 0.14;
  const zCorner = -1.72;
  const yFurnaceTuyere = 0.98;
  const zFurnaceEntry = L.furnaceZ + (L.furnaceRBottom * 0.86);

  {
    const hLen = zPipeStart - zCorner;
    const h1 = new THREE.Mesh(cyl(PIPE_R, PIPE_R, hLen, 14), MAT.pipe);
    h1.rotation.x = Math.PI / 2;
    h1.position.set(camX, shaftY, (zPipeStart + zCorner) / 2);
    pipeG.add(h1);

    const vLen = shaftY - yFurnaceTuyere;
    const v1 = new THREE.Mesh(cyl(PIPE_R, PIPE_R, vLen, 14), MAT.pipe);
    v1.position.set(camX, (shaftY + yFurnaceTuyere) / 2, zCorner);
    pipeG.add(v1);

    const h2Len = zCorner - zFurnaceEntry;
    const h2 = new THREE.Mesh(cyl(PIPE_R, PIPE_R, h2Len, 14), MAT.pipe);
    h2.rotation.x = Math.PI / 2;
    h2.position.set(camX, yFurnaceTuyere, (zCorner + zFurnaceEntry) / 2);
    pipeG.add(h2);

    const elbowMat = MAT.clay;
    for (const p of [[camX, shaftY, zCorner], [camX, yFurnaceTuyere, zCorner]]) {
      const elbow = new THREE.Mesh(new THREE.SphereGeometry(PIPE_R * 1.04, 12, 9), elbowMat);
      elbow.position.set(...p);
      pipeG.add(elbow);
    }
  }

  /* ================= 炼铁炉 ================= */

  const furnaceG = new THREE.Group();
  furnaceG.position.set(L.furnaceX, 0, L.furnaceZ);
  root.add(furnaceG);

  const H_FUR = L.furnaceHeight;
  const Y_FUR_BASE = L.furnaceBaseY;
  const R_B = L.furnaceRBottom;
  const R_T = L.furnaceRTop;
  const furnaceLight = new THREE.PointLight(0xff7a2a, 0, 7, 2);
  furnaceLight.position.set(0, 1.1, 0.35);
  furnaceG.add(furnaceLight);

  {
    const plinth = new THREE.Mesh(box(1.3, 0.15, 1.3), MAT.stone);
    plinth.position.set(0, bankY + 0.075, 0);
    plinth.castShadow = true; plinth.receiveShadow = true;
    furnaceG.add(plinth);

    const body = new THREE.Mesh(new THREE.CylinderGeometry(R_T, R_B, H_FUR, 22, 1, true), MAT.clay);
    body.position.y = Y_FUR_BASE + H_FUR / 2;
    body.castShadow = true; body.receiveShadow = true;
    furnaceG.add(body);

    const inner = new THREE.Mesh(new THREE.CylinderGeometry(R_T - 0.055, R_B - 0.055, H_FUR - 0.04, 20, 1, true), MAT.furnaceInner);
    inner.position.y = Y_FUR_BASE + H_FUR / 2;
    furnaceG.add(inner);

    const innerBottom = new THREE.Mesh(cyl(R_B - 0.1, R_B - 0.1, 0.06, 20), MAT.char);
    innerBottom.position.y = Y_FUR_BASE + 0.09;
    furnaceG.add(innerBottom);

    for (const [yy, rr] of [[Y_FUR_BASE + 0.3, 0.475], [Y_FUR_BASE + 0.85, 0.435]]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.026, 8, 32), MAT.iron);
      band.rotation.x = Math.PI / 2;
      band.position.y = yy;
      band.castShadow = true;
      furnaceG.add(band);
    }

    const rim = new THREE.Mesh(new THREE.TorusGeometry(R_T, 0.05, 8, 32), MAT.stoneDark);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = Y_FUR_BASE + H_FUR;
    furnaceG.add(rim);

    const charge = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.2, 10), MAT.char);
    charge.position.y = Y_FUR_BASE + H_FUR + 0.06;
    furnaceG.add(charge);

    // 炉腰出铁口（+Z 侧，面向镜头）
    const tapRing = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.035, 8, 18), MAT.clay);
    tapRing.rotation.z = 0;
    tapRing.position.set(0.2, 0.82, 0.47);
    tapRing.scale.set(1, 1, 0.7);
    furnaceG.add(tapRing);

    const tap = new THREE.Mesh(box(0.15, 0.12, 0.06), MAT.glow);
    tap.position.set(0.2, 0.82, 0.49);
    furnaceG.add(tap);

    const trough = new THREE.Mesh(box(0.34, 0.07, 0.5), MAT.clay);
    trough.position.set(0.2, 0.7, 0.8);
    trough.castShadow = true;
    furnaceG.add(trough);

    const ironStream = new THREE.Mesh(box(0.1, 0.025, 0.42), MAT.glow);
    ironStream.position.set(0.2, 0.75, 0.8);
    furnaceG.add(ironStream);
    ironStream.name = 'ironStream';

    // 进风口（风管入口）
    const tuyere = new THREE.Mesh(cyl(0.135, 0.135, 0.05, 16), MAT.char);
    tuyere.rotation.x = Math.PI / 2;
    tuyere.position.set(0, yFurnaceTuyere, 0.44);
    furnaceG.add(tuyere);

    // 炭火亮口
    const ember = new THREE.Mesh(cyl(R_B - 0.14, R_B - 0.14, 0.05, 18), MAT.glow);
    ember.position.set(0, Y_FUR_BASE + 0.14, 0);
    furnaceG.add(ember);
    ember.name = 'ember';
  }

  // 烟
  const smoke = [];
  {
    const sGeo = new THREE.SphereGeometry(0.18, 10, 8);
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(sGeo, MAT.smoke);
      m.position.set(0, Y_FUR_BASE + H_FUR + 0.18 + i * 0.16, 0);
      m.userData.phase = i / 7;
      furnaceG.add(m);
      smoke.push(m);
    }
  }

  /* ================= 风管内空气粒子 ================= */

  const airGroup = new THREE.Group();
  root.add(airGroup);
  const airPoints = [];
  {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(camX, shaftY, zPipeStart),
      new THREE.Vector3(camX, shaftY, zCorner),
      new THREE.Vector3(camX, yFurnaceTuyere, zCorner),
      new THREE.Vector3(camX, yFurnaceTuyere, zFurnaceEntry - 0.04),
    ]);
    const g = new THREE.SphereGeometry(0.035, 8, 6);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(g, MAT.air);
      m.userData.phase = i / 8;
      m.userData.curve = curve;
      airGroup.add(m);
      airPoints.push(m);
    }
    airGroup.userData.curve = curve;
  }

  /* ================= 岸边散置 ================= */

  {
    const rockGeo = new THREE.IcosahedronGeometry(0.22, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, MAT.rock, 62);
    rocks.castShadow = true; rocks.receiveShadow = true;
    const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion();
    const e = new THREE.Euler(); const v = new THREE.Vector3(); const sc = new THREE.Vector3();
    let seed = 771;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let i = 0; i < 62; i++) {
      const near = rnd() < 0.5;
      const x = near ? 1.6 + rnd() * 7.0 : -(1.6 + rnd() * 7.0);
      const z = -6.5 + rnd() * 13;
      const s = 0.35 + rnd() * 0.75;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3); q.setFromEuler(e);
      v.set(x, bankY + s * 0.08, z); sc.set(s, s * (0.5 + rnd() * 0.5), s);
      m4.compose(v, q, sc); rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    root.add(rocks);
  }
  {
    const grassGeo = new THREE.ConeGeometry(0.045, 0.28, 4);
    const grass = new THREE.InstancedMesh(grassGeo, MAT.grass, 150);
    const m4 = new THREE.Matrix4();
    let seed = 913;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let i = 0; i < 150; i++) {
      const near = rnd() < 0.55;
      const x = near ? 1.3 + rnd() * 7.2 : -(1.3 + rnd() * 7.2);
      const z = -6.6 + rnd() * 13.2;
      m4.makeTranslation(x, bankY + 0.14, z);
      grass.setMatrixAt(i, m4);
    }
    grass.instanceMatrix.needsUpdate = true;
    root.add(grass);
  }

  /* ================= 热点 ================= */

  const hotspotGeo = new THREE.SphereGeometry(0.06, 16, 12);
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
    stream: addHotspot('stream', 0, 0.55, 5.1),
    sluice: addHotspot('sluice', 0, 1.42, L.weirZ),
    wheel: addHotspot('wheel', 0.42, shaftY, -sim.p.R * 0.55),
    cam: addHotspot('cam', camX, shaftY + 0.68, camZ),
    bellows: addHotspot('bellows', camX, shaftY + 0.58, -0.86),
    pipe: addHotspot('pipe', camX, 1.29, zCorner),
    furnace: addHotspot('furnace', L.furnaceX, 1.58, L.furnaceZ + 0.2),
    frame: addHotspot('frame', L.supportX[1], shaftY + 0.2, 0),
    clutch: addHotspot('clutch', camX + 0.5, shaftY + 0.44, camZ + 0.16),
  };

  /* ================= 剖切 ================= */

  // 沿 x 切：法向 (−1,0,0)，常数 = 切面 x。切掉 x > 切面 的一侧。
  const clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 1.75);
  function setClipping(on, xPos) {
    clipPlane.constant = xPos;
    for (const m of clipMats) {
      m.clippingPlanes = on ? [clipPlane] : null;
      m.clipShadows = on;
      m.needsUpdate = true;
    }
  }

  /* ================= 每帧更新 ================= */

  let camTheta = 0;
  let airPhase = 0;

  function update(dt, d) {
    // 水轮与凸轮
    rotor.rotation.x = sim.theta;
    if (sim.p.clutch) camTheta = sim.theta;
    camGroup.rotation.x = camTheta;
    const u = 0.5 * (1 - Math.cos(Math.max(1, sim.p.nCams | 0) * camTheta));
    if (followerGroup) followerGroup.position.z = -CONST.bellows.stroke * u;

    // 离合手柄
    clutchG.rotation.z = sim.p.clutch ? 0 : -0.6;

    // 水面
    waterU.uTime.value = sim.time;
    waterU.uFlow.value = Math.min(1, d.Q / CONST.Qmax);

    // 堰闸
    const targetGateY = sim.p.sluice ? 0.86 : 0.02;
    gateY += (targetGateY - gateY) * Math.min(1, dt * 6);
    gateBoard.position.y = gateY;

    // 劲竹回位弹簧
    if (springMesh && followerGroup) {
      const b = new THREE.Vector3(camX, shaftY + 0.06, zPiston0 + 0.25 - CONST.bellows.stroke * u);
      setBar(springMesh, springAnchor, b);
    }

    // 空气粒子
    const hasAir = d.qAir > 1e-4;
    airGroup.visible = hasAir;
    if (hasAir && airGroup.userData.curve) {
      airPhase = (airPhase + dt * (0.35 + 0.7 * Math.min(1, d.qAir / 2.5))) % 1;
      for (const p of airPoints) {
        const t = (airPhase + p.userData.phase) % 1;
        p.position.copy(p.userData.curve.getPointAt(t));
      }
    }

    // 炉火
    const heat = Math.max(0, Math.min(1, (d.furnaceT - 300) / (CONST.furnace.Tmelt + 180 - 300)));
    furnaceLight.intensity = 0.15 + 2.4 * heat;
    MAT.glow.color.setRGB(1, 0.25 + 0.35 * heat, 0.06 + 0.1 * heat);

    const ironOn = d.ironPerDay > 1e-6;
    const ironStream = furnaceG.getObjectByName('ironStream');
    if (ironStream) ironStream.visible = ironOn;

    // 烟
    const smokeOn = heat > 0.05;
    for (const m of smoke) {
      m.visible = smokeOn;
      if (smokeOn) {
        const t = (sim.time * 0.16 + m.userData.phase) % 1;
        m.position.y = Y_FUR_BASE + H_FUR + 0.16 + t * 1.15;
        m.position.x = Math.sin(t * 7 + m.userData.phase * 20) * 0.18;
        m.position.z = Math.cos(t * 5 + m.userData.phase * 14) * 0.14;
        const sc = 0.55 + t * 1.1;
        m.scale.set(sc, sc, sc);
      }
    }
    MAT.smoke.opacity = 0.06 + 0.14 * heat;

    // 热点
    hs.wheel.position.set(0.42, shaftY, -sim.p.R * 0.55);
  }

  return {
    root, rotor, hotspots, update, setClipping,
    onParam(id) {
      if (id === 'R') rebuildWheel();
      else if (id === 'nCams') rebuildCam();
      else if (id === 'Vair') rebuildBellows();
    },
  };
}
