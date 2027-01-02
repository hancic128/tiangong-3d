/**
 * 矾（明矾 / 皂矾）三维场景
 *
 * 坐标：X 向右（煤 → 矿石 → 炉 → 釜 → 澄缸），Y 向上，Z 为横向。
 * 三只主要器皿（炉、釜、澄缸）都摆在 z = 0 的同一断面上，剖切时一刀切开。
 *
 * 几何自洽（全部从 CONST.geom 与 sim.p / derive() 的读数推出）：
 *   矿石堆    每块石头尺寸 ∝ cbrt(矿石品位 / 67)，可见块数 ∝ 品位
 *   煤饼堆    饼的可见块数 ∝ 煤矿比，饼径 ∝ cbrt(煤矿比)
 *   炉        层叠高度固定，煤层厚度 ∝ 煤矿比，矿层厚度 ∝ 品位
 *   炉孔      孔口火焰高度与光色 ∝ 炉温；孔上矾滓盖厚度 ∝ 煅烧日数
 *   炉墙      黄矾层高度 ∝ 煅烧日数（霜降立冬才爆出）
 *   煅石堆    可见块数 ∝ 煅烧充分度
 *   釜        汤面高度 ∝ 釜中余水；汤色随饱和度变深；泡沫 ∝ 蒸发速率
 *   澄缸      液面高度 ∝ 缸中汤量；缸矾层 ∝ 缸矾质量；吊矾层 ∝ 吊矾质量
 *   矾滓堆    可见块数 ∝ 矾滓质量
 *   矾红      堆高 ∝ 矾红质量
 *   胆矾      绿色晶簇，尺寸 ∝ 矿石品位（天然结晶，品质随矿脉）
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture, makeCanvas,
  box, cyl,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** 固定种子随机，保证每次刷新堆形一致。 */
function makeRnd(seed = 20240101) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

/** 一组粒子：给位置、速度、寿命，支持重力与落地面。 */
function makeParticles(count, color, size) {
  const c = makeCanvas(32);
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(16, 16, 0, 16, 16, 15);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.72)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  const pos = new Float32Array(count * 3);
  const vel = new Float32Array(count * 3);
  const life = new Float32Array(count);
  for (let i = 0; i < count; i++) pos[i * 3 + 1] = -999;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    map: tex, color, size, transparent: true, opacity: 0.92,
    depthWrite: false, sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  let cursor = 0;
  return {
    points, pos, vel, life, count,
    spawn(x, y, z, vx, vy, vz, l) {
      const i = cursor;
      cursor = (cursor + 1) % count;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
      life[i] = l;
    },
    step(dt, gravity, floorY) {
      for (let i = 0; i < count; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt;
        if (life[i] <= 0) { pos[i * 3 + 1] = -999; continue; }
        vel[i * 3 + 1] -= gravity * dt;
        pos[i * 3] += vel[i * 3] * dt;
        pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
        pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        if (floorY != null && pos[i * 3 + 1] < floorY) {
          life[i] = 0;
          pos[i * 3 + 1] = -999;
        }
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}

/** 圆环墙：一圈砌块（砖）。 */
function makeRingWall(radius, height, thick, blockW, mat, seed = 7) {
  const rnd = makeRnd(seed);
  const perRing = Math.max(10, Math.round((TAU * radius) / (blockW * 1.06)));
  const rows = Math.max(2, Math.round(height / 0.22));
  const rowH = height / rows;
  const geo = box(blockW, rowH * 0.94, thick);
  const m = new THREE.InstancedMesh(geo, mat, perRing * rows);
  const m4 = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const s = new THREE.Vector3();
  let i = 0;
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < perRing; k++) {
      const a = ((k + (r % 2) * 0.5) / perRing) * TAU;
      e.set(0, -a, (rnd() - 0.5) * 0.05);
      q.setFromEuler(e);
      v.set(Math.cos(a) * radius, rowH * (r + 0.5), Math.sin(a) * radius);
      s.set(1, 1, 0.92 + rnd() * 0.16);
      m4.compose(v, q, s);
      m.setMatrixAt(i++, m4);
    }
  }
  m.instanceMatrix.needsUpdate = true;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** 一圈盘绕的煤饼／矿石（层叠煅烧用）。 */
function makeLayerRing(count, radius, y, thick, geo, mat, seed = 11) {
  const rnd = makeRnd(seed);
  const m = new THREE.InstancedMesh(geo, mat, count);
  const m4 = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const s = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const a = ((i + rnd() * 0.4) / count) * TAU;
    e.set((rnd() - 0.5) * 0.4, -a + (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.4);
    q.setFromEuler(e);
    v.set(Math.cos(a) * radius, y + (rnd() - 0.5) * 0.02, Math.sin(a) * radius);
    const sc = 0.86 + rnd() * 0.28;
    s.set(sc, 1, sc);
    m4.compose(v, q, s);
    m.setMatrixAt(i, m4);
  }
  m.instanceMatrix.needsUpdate = true;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const C = CONST;
  const G = C.geom;

  /* ================= 贴图与材质 ================= */

  const texStone = stoneTexture();
  const texWood = woodTexture('#7a5a34', '#4b3520');
  const texGround = groundTexture();
  texGround.repeat.set(0.16, 0.16);

  const MAT = {
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0x9c9584, roughness: 1 }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, color: 0x9b958a, roughness: 0.95 }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStone, color: 0x6f6a60, roughness: 0.97 }),
    kilnWall: new THREE.MeshStandardMaterial({ map: texStone, color: 0xa8a093, roughness: 0.93 }),
    ore: new THREE.MeshStandardMaterial({ map: texStone, color: 0x8d7f6b, roughness: 0.98 }),
    coal: new THREE.MeshStandardMaterial({ color: 0x2c2a28, roughness: 0.96 }),
    calcined: new THREE.MeshStandardMaterial({ map: texStone, color: 0xd8d4c8, roughness: 0.9 }),
    slag: new THREE.MeshStandardMaterial({ map: texStone, color: 0x6a5f52, roughness: 0.98 }),
    red: new THREE.MeshStandardMaterial({ color: 0xa8402c, roughness: 0.95 }),
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.88 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3c3c40, roughness: 0.52, metalness: 0.72 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xb08542, roughness: 0.42, metalness: 0.8 }),
    yellow: new THREE.MeshStandardMaterial({
      color: 0xd9a83a, roughness: 0.72, transparent: true, opacity: 0.9,
    }),
    danAlum: new THREE.MeshStandardMaterial({
      color: 0x2f9e7a, roughness: 0.24, metalness: 0.1,
      transparent: true, opacity: 0.92,
    }),
    white: new THREE.MeshStandardMaterial({
      color: 0xf2f0e8, roughness: 0.55, transparent: true, opacity: 0.88,
    }),
    liquor: new THREE.MeshStandardMaterial({
      color: 0x7d9c86, roughness: 0.16, transparent: true, opacity: 0.85, depthWrite: false,
    }),
    panSoup: new THREE.MeshStandardMaterial({
      color: 0x8f8a63, roughness: 0.14, transparent: true, opacity: 0.9, depthWrite: false,
    }),
    flame: new THREE.MeshBasicMaterial({
      color: 0xffb347, transparent: true, opacity: 0.85, depthWrite: false,
    }),
  };

  const clipMats = [];
  for (const k of ['stone', 'stoneDark', 'kilnWall', 'ore', 'coal', 'calcined', 'slag', 'red', 'wood', 'iron', 'brass', 'yellow', 'danAlum', 'white']) {
    clipMats.push(MAT[k]);
  }

  const mesh = (geo, mat, cast = true, receive = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast; m.receiveShadow = receive;
    return m;
  };

  /* ================= 地面 ================= */

  const ground = mesh(
    new THREE.PlaneGeometry(G.ground.x1 - G.ground.x0, G.ground.z1 - G.ground.z0),
    MAT.ground, false, true,
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set((G.ground.x0 + G.ground.x1) / 2, 0, (G.ground.z0 + G.ground.z1) / 2);
  root.add(ground);

  /* ================= 矿石堆（铜炭） ================= */

  const oreGroup = new THREE.Group();
  oreGroup.position.set(G.ore.x, 0, G.ore.z);
  root.add(oreGroup);
  const oreMesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(G.ore.r, 0), MAT.ore, G.ore.n,
  );
  oreMesh.castShadow = true; oreMesh.receiveShadow = true;
  oreGroup.add(oreMesh);
  {
    const rnd = makeRnd(31);
    const m4 = new THREE.Matrix4();
    const v = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const s = new THREE.Vector3();
    for (let i = 0; i < G.ore.n; i++) {
      const a = rnd() * TAU;
      const rr = Math.sqrt(rnd());
      const x = Math.cos(a) * rr * G.ore.spreadX;
      const z = Math.sin(a) * rr * G.ore.spreadZ;
      const sc = 0.55 + rnd() * 0.75;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3);
      q.setFromEuler(e);
      v.set(x, sc * G.ore.r * 0.72, z);
      s.set(sc, sc * 0.72, sc);
      m4.compose(v, q, s);
      oreMesh.setMatrixAt(i, m4);
    }
    oreMesh.instanceMatrix.needsUpdate = true;
  }

  /* ================= 煤饼堆 ================= */

  const coalGroup = new THREE.Group();
  coalGroup.position.set(G.coal.x, 0, G.coal.z);
  root.add(coalGroup);
  const coalMesh = new THREE.InstancedMesh(
    cyl(G.coal.r, G.coal.r * 0.94, 0.09, 14), MAT.coal, G.coal.n,
  );
  coalMesh.castShadow = true; coalMesh.receiveShadow = true;
  coalGroup.add(coalMesh);
  {
    const rnd = makeRnd(53);
    const m4 = new THREE.Matrix4();
    const v = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const s = new THREE.Vector3();
    for (let i = 0; i < G.coal.n; i++) {
      const a = rnd() * TAU;
      const rr = Math.sqrt(rnd());
      const x = Math.cos(a) * rr * G.coal.spreadX;
      const z = Math.sin(a) * rr * G.coal.spreadZ;
      const sc = 0.72 + rnd() * 0.5;
      e.set((rnd() - 0.5) * 0.16, rnd() * TAU, (rnd() - 0.5) * 0.16);
      q.setFromEuler(e);
      v.set(x, 0.045 + Math.floor(i / 6) * 0.075, z);
      s.set(sc, 1, sc);
      m4.compose(v, q, s);
      coalMesh.setMatrixAt(i, m4);
    }
    coalMesh.instanceMatrix.needsUpdate = true;
  }

  /* ================= 矾石炉 ================= */

  const kilnGroup = new THREE.Group();
  kilnGroup.position.set(G.kiln.x, 0, G.kiln.z);
  root.add(kilnGroup);

  const kR = G.kiln.r;
  const kInner = kR - G.kiln.wallT;

  const kilnOuter = mesh(
    new THREE.CylinderGeometry(kR, kR * 1.04, G.kiln.wallH, 36, 1, true), MAT.kilnWall, true, true,
  );
  kilnOuter.position.y = G.kiln.wallH / 2;
  kilnGroup.add(kilnOuter);

  const kilnInner = mesh(
    new THREE.CylinderGeometry(kInner, kInner * 1.04, G.kiln.wallH, 36, 1, true),
    MAT.stoneDark, false, true,
  );
  kilnInner.position.y = G.kiln.wallH / 2;
  kilnGroup.add(kilnInner);

  // 炉底：从底发火
  const kilnFloor = mesh(cyl(kInner * 1.04, kInner * 1.04, 0.09, 36), MAT.stoneDark, false, true);
  kilnFloor.position.y = 0.045;
  kilnGroup.add(kilnFloor);

  // 炉顶：中央留一圆孔（如茶碗口大）
  {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, kR, 0, TAU, false);
    const open = new THREE.Path();
    open.absarc(0, 0, kInner, 0, TAU, true);
    shape.holes.push(open);
    const hole = new THREE.Path();
    hole.absarc(0, 0, G.kiln.holeR, 0, TAU, true);
    shape.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.14, bevelEnabled: false, curveSegments: 40, steps: 1,
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, G.kiln.holeTop, 0);
    const top = mesh(geo, MAT.kilnWall, true, true);
    kilnGroup.add(top);
  }

  // 孔口：矾滓厚罨（旧滓盖，新炉不成）
  const slagCap = mesh(
    new THREE.TorusGeometry(G.kiln.holeR * 1.5, 0.07, 8, 22), MAT.slag, true, true,
  );
  slagCap.rotation.x = Math.PI / 2;
  slagCap.position.y = G.kiln.holeTop + 0.07;
  kilnGroup.add(slagCap);

  // 炉内层叠：煤饼层与矿层相间
  const layerBase = 0.10;
  const layerH = 0.155;
  const LAYERS = 4;
  const coalLayers = [];
  const oreLayers = [];
  for (let i = 0; i < LAYERS; i++) {
    const y = layerBase + i * layerH * 2;
    const c = makeLayerRing(9, kInner * 0.62, y, 0.08, cyl(0.17, 0.16, 0.075, 12), MAT.coal, 100 + i);
    const o = makeLayerRing(8, kInner * 0.58, y + layerH, 0.1, new THREE.IcosahedronGeometry(0.15, 0), MAT.ore, 200 + i);
    kilnGroup.add(c, o);
    coalLayers.push(c);
    oreLayers.push(o);
  }

  // 底火
  const kilnFire = new THREE.Group();
  kilnFire.position.y = 0.02;
  kilnGroup.add(kilnFire);
  const flameMeshes = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    const f = mesh(new THREE.ConeGeometry(0.14, 0.34, 8), MAT.flame.clone(), false, false);
    f.position.set(Math.cos(a) * kInner * 0.4, 0.17, Math.sin(a) * kInner * 0.4);
    kilnFire.add(f);
    flameMeshes.push(f);
  }

  // 炉孔火焰与金光
  const flueFlame = mesh(new THREE.ConeGeometry(G.kiln.holeR * 1.5, 0.5, 12), MAT.flame.clone(), false, false);
  flueFlame.position.y = G.kiln.holeTop + 0.3;
  kilnGroup.add(flueFlame);

  const flueLight = new THREE.PointLight(0xffb054, 0.6, 6.5, 2);
  flueLight.position.set(G.kiln.x, G.kiln.holeTop + 0.35, G.kiln.z);
  root.add(flueLight);

  /* ================= 炉侧土墙（黄矾母墙） ================= */

  const wallGroup = new THREE.Group();
  wallGroup.position.set(G.kiln.x, 0, G.kiln.z);
  root.add(wallGroup);
  const earthWall = makeRingWall(G.wall.rOut, G.wall.h, G.wall.t, 0.34, MAT.stone, 77);
  wallGroup.add(earthWall);

  // 墙内侧的黄矾层：春夏受火石精气，秋冬之交爆出
  const yellowCrust = mesh(
    new THREE.CylinderGeometry(G.wall.rOut - G.wall.t - 0.01, G.wall.rOut - G.wall.t - 0.01,
      1, 40, 1, true),
    MAT.yellow, true, true,
  );
  yellowCrust.position.y = 0.5;
  yellowCrust.visible = false;
  wallGroup.add(yellowCrust);

  /* ================= 煅石堆与时矾 ================= */

  const calcGroup = new THREE.Group();
  calcGroup.position.set(G.calcined.x, 0, G.calcined.z);
  root.add(calcGroup);
  const calcMesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(G.calcined.r, 0), MAT.calcined, G.calcined.n,
  );
  calcMesh.castShadow = true; calcMesh.receiveShadow = true;
  calcGroup.add(calcMesh);
  const calcXf = [];
  {
    const rnd = makeRnd(97);
    const m4 = new THREE.Matrix4();
    const v = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const s = new THREE.Vector3();
    for (let i = 0; i < G.calcined.n; i++) {
      const a = rnd() * TAU;
      const rr = Math.sqrt(rnd());
      const x = Math.cos(a) * rr * G.calcined.spreadX;
      const z = Math.sin(a) * rr * G.calcined.spreadZ;
      const sc = 0.6 + rnd() * 0.6;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3);
      q.setFromEuler(e);
      v.set(x, sc * G.calcined.r * 0.7, z);
      s.set(sc, sc * 0.68, sc);
      m4.compose(v, q, s);
      calcMesh.setMatrixAt(i, m4);
      calcXf.push({ m4: m4.clone(), sc });
    }
    calcMesh.instanceMatrix.needsUpdate = true;
  }

  // 时矾（半酥杂碎）：一堆碎渣
  const timeGroup = new THREE.Group();
  timeGroup.position.set(G.calcined.x + 0.95, 0, G.calcined.z - 0.55);
  root.add(timeGroup);
  const timeMesh = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.085, 0), MAT.slag, 18,
  );
  timeMesh.castShadow = true;
  timeGroup.add(timeMesh);
  {
    const rnd = makeRnd(131);
    const m4 = new THREE.Matrix4();
    const v = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const s = new THREE.Vector3();
    for (let i = 0; i < 18; i++) {
      const a = rnd() * TAU;
      const rr = Math.sqrt(rnd());
      const sc = 0.6 + rnd() * 0.6;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3);
      q.setFromEuler(e);
      v.set(Math.cos(a) * rr * 0.34, sc * 0.05, Math.sin(a) * rr * 0.26);
      s.set(sc, sc * 0.8, sc);
      m4.compose(v, q, s);
      timeMesh.setMatrixAt(i, m4);
    }
    timeMesh.instanceMatrix.needsUpdate = true;
  }

  /* ================= 矾红 ================= */

  const redPile = mesh(new THREE.ConeGeometry(G.red.r, 0.3, 20), MAT.red, true, true);
  redPile.position.set(G.red.x, 0.15, G.red.z);
  root.add(redPile);

  /* ================= 矾滓堆 ================= */

  const slagGroup = new THREE.Group();
  slagGroup.position.set(G.slag.x, 0, G.slag.z);
  root.add(slagGroup);
  const slagMesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(G.slag.r, 0), MAT.slag, G.slag.n,
  );
  slagMesh.castShadow = true; slagMesh.receiveShadow = true;
  slagGroup.add(slagMesh);
  {
    const rnd = makeRnd(173);
    const m4 = new THREE.Matrix4();
    const v = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const s = new THREE.Vector3();
    for (let i = 0; i < G.slag.n; i++) {
      const a = rnd() * TAU;
      const rr = Math.sqrt(rnd());
      const sc = 0.55 + rnd() * 0.65;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3);
      q.setFromEuler(e);
      v.set(Math.cos(a) * rr * G.slag.spreadX, sc * G.slag.r * 0.6, Math.sin(a) * rr * G.slag.spreadZ);
      s.set(sc, sc * 0.62, sc);
      m4.compose(v, q, s);
      slagMesh.setMatrixAt(i, m4);
    }
    slagMesh.instanceMatrix.needsUpdate = true;
  }

  /* ================= 釜（煎炼） ================= */

  const panGroup = new THREE.Group();
  panGroup.position.set(G.cauldron.x, 0, G.cauldron.z);
  root.add(panGroup);

  const panBody = mesh(
    new THREE.CylinderGeometry(G.cauldron.r, G.cauldron.r * 0.82, G.cauldron.h, 30, 1, true),
    MAT.iron, true, true,
  );
  panBody.position.y = G.cauldron.legH + G.cauldron.h / 2;
  panGroup.add(panBody);

  const panBottom = mesh(cyl(G.cauldron.r * 0.82, G.cauldron.r * 0.82, 0.05, 30), MAT.iron, true, true);
  panBottom.position.y = G.cauldron.legH + 0.025;
  panGroup.add(panBottom);

  const panRim = mesh(new THREE.TorusGeometry(G.cauldron.r, 0.035, 8, 30), MAT.brass, true, true);
  panRim.rotation.x = Math.PI / 2;
  panRim.position.y = G.cauldron.legH + G.cauldron.h;
  panGroup.add(panRim);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.78;
    const leg = mesh(box(0.09, G.cauldron.legH, 0.09), MAT.iron, true, true);
    leg.position.set(Math.cos(a) * G.cauldron.r * 0.7, G.cauldron.legH / 2, Math.sin(a) * G.cauldron.r * 0.7);
    panGroup.add(leg);
  }

  // 釜下火膛
  const firebox = mesh(
    new THREE.CylinderGeometry(G.firebox.r, G.firebox.r * 1.1, G.firebox.h, 22),
    MAT.stoneDark, true, true,
  );
  firebox.position.y = G.firebox.h / 2;
  panGroup.add(firebox);

  const panFlames = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    const f = mesh(new THREE.ConeGeometry(0.11, 0.26, 8), MAT.flame.clone(), false, false);
    f.position.set(Math.cos(a) * 0.16, G.firebox.h + 0.12, Math.sin(a) * 0.16);
    panGroup.add(f);
    panFlames.push(f);
  }

  // 釜中汤
  const panSoup = mesh(
    new THREE.CylinderGeometry(G.cauldron.r * 0.94, G.cauldron.r * 0.78, 1, 28),
    MAT.panSoup, false, false,
  );
  panGroup.add(panSoup);

  /* ================= 澄缸 ================= */

  const vatGroup = new THREE.Group();
  vatGroup.position.set(G.vat.x, 0, G.vat.z);
  root.add(vatGroup);

  const vatWall = mesh(
    new THREE.CylinderGeometry(G.vat.r, G.vat.r * 0.9, G.vat.h, 32, 1, true),
    MAT.wood, true, true,
  );
  vatWall.position.y = G.vat.h / 2;
  vatGroup.add(vatWall);

  const vatFloor = mesh(cyl(G.vat.r * 0.9, G.vat.r * 0.9, 0.06, 32), MAT.wood, true, true);
  vatFloor.position.y = 0.03;
  vatGroup.add(vatFloor);

  for (const y of [G.vat.h * 0.22, G.vat.h * 0.62, G.vat.h * 0.96]) {
    const hoop = mesh(new THREE.TorusGeometry(G.vat.r * (0.92 + 0.08 * (1 - y / G.vat.h)), 0.028, 6, 30), MAT.iron, false, true);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = y;
    vatGroup.add(hoop);
  }

  // 缸中汤
  const vatSoup = mesh(
    new THREE.CylinderGeometry(G.vat.r * 0.93, G.vat.r * 0.86, 1, 30),
    MAT.liquor, false, false,
  );
  vatGroup.add(vatSoup);

  // 缸矾（沉在下面）
  const gangLayer = mesh(cyl(G.vat.r * 0.84, G.vat.r * 0.8, 1, 28), MAT.white, true, true);
  gangLayer.position.y = 0.06;
  vatGroup.add(gangLayer);

  // 吊矾（上隆结，洁白异常）
  const diaoLayer = mesh(cyl(G.vat.r * 0.8, G.vat.r * 0.72, 1, 28), MAT.white, false, false);
  vatGroup.add(diaoLayer);

  // 柳絮矾：轻虚如棉絮
  const liuLayer = mesh(new THREE.IcosahedronGeometry(0.2, 1), MAT.white, false, false);
  vatGroup.add(liuLayer);

  /* ================= 胆矾（天然结晶） ================= */

  const danGroup = new THREE.Group();
  danGroup.position.set(G.dan.x, 0, G.dan.z);
  root.add(danGroup);
  const danRock = mesh(new THREE.IcosahedronGeometry(0.5, 1), MAT.stoneDark, true, true);
  danRock.position.y = 0.18;
  danGroup.add(danRock);
  const danCrystals = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const cr = mesh(new THREE.OctahedronGeometry(0.13, 0), MAT.danAlum, true, true);
    cr.position.set(Math.cos(a) * 0.26, 0.42 + (i % 3) * 0.08, Math.sin(a) * 0.22);
    cr.rotation.set(0.3 * i, 0.7 * i, 0.2 * i);
    danGroup.add(cr);
    danCrystals.push(cr);
  }

  /* ================= 粒子 ================= */

  const plume = makeParticles(160, 0xffb347, 0.13);       // 炉孔火焰与烟
  root.add(plume.points);
  const steam = makeParticles(140, 0xe9eef0, 0.20);       // 釜上蒸汽
  root.add(steam.points);
  const spatter = makeParticles(120, 0xfff3d0, 0.10);     // 蝴蝶矾
  root.add(spatter.points);
  const bubbles = makeParticles(90, 0xf2f6f2, 0.075);     // 釜中沸泡
  root.add(bubbles.points);

  /* ================= 热点 ================= */

  const hotspotGeo = new THREE.SphereGeometry(0.07, 16, 12);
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
    ore: addHotspot('ore', G.ore.x, 0.55, G.ore.z),
    coal: addHotspot('coal', G.coal.x, 0.4, G.coal.z),
    kiln: addHotspot('kiln', G.kiln.x - G.kiln.r, G.kiln.wallH * 0.6, G.kiln.z),
    flue: addHotspot('flue', G.kiln.x, G.kiln.holeTop + 0.45, G.kiln.z),
    wall: addHotspot('wall', G.kiln.x + G.wall.rOut, G.wall.h * 0.6, G.kiln.z),
    calcined: addHotspot('calcined', G.calcined.x, 0.5, G.calcined.z),
    vat: addHotspot('vat', G.vat.x - G.vat.r, G.vat.h * 0.6, G.vat.z),
    cauldron: addHotspot('cauldron', G.cauldron.x + G.cauldron.r, G.cauldron.legH + G.cauldron.h * 0.6, G.cauldron.z),
    crystal: addHotspot('crystal', G.vat.x + G.vat.r * 0.55, G.vat.h * 0.72, G.vat.z),
    slag: addHotspot('slag', G.slag.x, 0.4, G.slag.z),
    redAlum: addHotspot('redAlum', G.red.x, 0.4, G.red.z),
    danAlum: addHotspot('danAlum', G.dan.x, 0.6, G.dan.z),
  };

  /* ================= 剖切 ================= */

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.02);
  function setClipping(on, zPos) {
    clipPlane.constant = zPos;
    for (const m of clipMats) {
      m.clippingPlanes = on ? [clipPlane] : null;
      m.clipShadows = true;
      m.needsUpdate = true;
    }
  }

  /* ================= 每帧更新 ================= */

  let plumeAcc = 0;
  let steamAcc = 0;
  let spatterAcc = 0;
  let bubbleAcc = 0;

  function update(dt, d) {
    const p = sim.p;
    const t = sim.time;

    /* 矿石堆：块数与块径随品位变 */
    const grade = clamp(p.oreGrade / 100, 0, 1);
    const oreScale = Math.cbrt(Math.max(grade, 0.02) / 0.67);
    const oreVisible = Math.round(clamp(grade / 0.67, 0, 1) * G.ore.n);
    oreGroup.scale.setScalar(clamp(oreScale, 0.35, 1.35));
    oreMesh.count = oreVisible;

    /* 煤饼堆：块数随煤矿比变 */
    const cr = clamp(p.coalRatio / 2.2, 0, 1.9);
    coalMesh.count = Math.round(clamp(cr, 0, 1) * G.coal.n);
    coalGroup.scale.setScalar(clamp(Math.cbrt(cr), 0.5, 1.4));

    /* 炉温 → 火焰与光色 */
    const T = d.kilnTemp;
    const tNorm = clamp((T - 100) / 800, 0, 1);
    const fireOn = p.fire ? 1 : 0;
    const flick = 0.82 + 0.18 * Math.sin(t * 11.3) + 0.08 * Math.sin(t * 23.7);
    for (const f of flameMeshes) {
      f.visible = fireOn > 0;
      const s = (0.35 + tNorm * 1.25) * flick;
      f.scale.set(0.7 + tNorm * 0.5, s, 0.7 + tNorm * 0.5);
      f.position.y = 0.17 + s * 0.1;
      f.material.opacity = 0.35 + tNorm * 0.55;
      f.material.color.setHSL(0.09 - tNorm * 0.045, 0.92, 0.5 + tNorm * 0.12);
    }
    flueFlame.visible = fireOn > 0 && T > 300;
    flueFlame.scale.set(0.8 + tNorm * 0.8, (0.4 + tNorm * 2.4) * flick, 0.8 + tNorm * 0.8);
    flueFlame.position.y = G.kiln.holeTop + 0.18 + tNorm * 0.55;
    flueFlame.material.color.setHSL(0.1 - tNorm * 0.05, 0.95, 0.55);
    flueLight.intensity = fireOn * (0.25 + tNorm * 1.9) * flick;
    flueLight.color.setHSL(0.1 - tNorm * 0.05, 0.85, 0.55);

    /* 炉内层叠：煤层厚 ∝ 煤矿比，矿层厚 ∝ 品位 */
    for (let i = 0; i < coalLayers.length; i++) {
      const y = layerBase + i * layerH * 2;
      coalLayers[i].scale.set(1, clamp(cr * 0.9, 0.5, 2.0), 1);
      coalLayers[i].position.y = y + clamp(cr * 0.9, 0.5, 2.0) * 0.035 - 0.035;
      oreLayers[i].scale.setScalar(clamp(0.55 + grade * 0.7, 0.4, 1.3));
    }

    /* 孔上矾滓盖：煅烧越久盖得越厚 */
    slagCap.scale.setScalar(clamp(0.6 + (d.roastX || 0) * 0.9, 0.5, 1.6));

    /* 炉墙上的黄矾：霜降立冬才爆出，与煅烧日数相关 */
    const yellowH = clamp((p.burnDays - 3) / 12, 0, 1);
    yellowCrust.visible = yellowH > 0.02;
    yellowCrust.scale.set(1, Math.max(0.02, yellowH * 0.8), 1);
    yellowCrust.position.y = Math.max(0.02, yellowH * 0.8) * 0.5;

    /* 煅石堆：随煅烧充分度出现 */
    const calcN = Math.round(clamp(d.roastX || 0, 0, 1) * G.calcined.n);
    calcMesh.count = calcN;
    const over = clamp((T - 640) / 180, 0, 1);
    MAT.calcined.color.setRGB(0.85 - over * 0.35, 0.83 - over * 0.30, 0.78 - over * 0.28);

    /* 时矾堆与矾红堆 */
    timeGroup.visible = (d.timeAlum || 0) > 0.05;
    const redScale = clamp(Math.cbrt((d.redAlum || 0) / 4.7), 0.2, 1.5);
    redPile.scale.set(redScale, redScale, redScale);
    redPile.visible = (d.redAlum || 0) > 0.05;

    /* 矾滓堆 */
    const slagN = Math.round(clamp((d.residue || 0) / 220, 0, 1) * G.slag.n);
    slagMesh.count = slagN;

    /* 釜中汤：液面随余水下降，汤色随饱和度变深 */
    const panWater = d.panWater != null ? d.panWater : 0;
    const panFull = Math.max(0.05, C.A.batchOre * Math.max(p.waterRatio, 0.01));
    const panH = clamp(panWater / panFull, 0.02, 1) * (G.cauldron.h * 0.86);
    panSoup.scale.y = panH;
    panSoup.position.y = G.cauldron.legH + 0.06 + panH / 2;
    panSoup.visible = panWater > 0.05;
    const sigma = clamp(d.boilSigma || 0, 0, 2.4);
    MAT.panSoup.color.setHSL(0.13 - clamp(sigma / 2.4, 0, 1) * 0.05, 0.32, 0.42 + clamp(sigma / 2.4, 0, 1) * 0.14);

    /* 釜下火：火力越大火越旺 */
    const heat = clamp(p.boilHeat / 100, 0, 1);
    for (const f of panFlames) {
      f.visible = heat > 0.05;
      const s = (0.3 + heat * 1.1) * flick;
      f.scale.set(0.75 + heat * 0.4, s, 0.75 + heat * 0.4);
      f.position.y = G.firebox.h + 0.1 + s * 0.08;
      f.material.opacity = 0.4 + heat * 0.5;
    }

    /* 澄缸：液面、缸矾、吊矾、柳絮矾 */
    const vatMass = (d.panWater != null ? d.panWater : 0) + (d.vatAlum != null ? d.vatAlum : 0);
    const vatH = clamp(vatMass / 1400, 0.03, 1) * (G.vat.h * 0.84);
    vatSoup.scale.y = vatH;
    vatSoup.position.y = 0.06 + vatH / 2;
    MAT.liquor.color.setHSL(0.36 - clamp((d.crystRate || 0), 0, 1) * 0.06, 0.22, 0.42 + clamp(d.crystRate || 0, 0, 1) * 0.16);

    const gangH = clamp((d.gangfan || 0) / 120, 0, 1) * 0.22 + 0.01;
    gangLayer.scale.y = gangH;
    gangLayer.position.y = 0.06 + gangH / 2;
    gangLayer.visible = (d.gangfan || 0) > 0.05;

    const diaoH = clamp((d.diaofan || 0) / 90, 0, 1) * 0.16 + 0.005;
    diaoLayer.scale.y = diaoH;
    diaoLayer.position.y = 0.06 + gangH + vatH + diaoH / 2 - 0.05;
    diaoLayer.visible = (d.diaofan || 0) > 0.05;
    MAT.white.color.setRGB(
      0.92 + (d.whiteness || 0) * 0.08,
      0.91 + (d.whiteness || 0) * 0.09,
      0.86 + (d.whiteness || 0) * 0.12,
    );

    liuLayer.position.set(G.vat.r * 0.34, 0.3, G.vat.r * 0.22);
    liuLayer.scale.setScalar(clamp((d.gangfan || 0) / 90, 0.05, 1.2));
    liuLayer.visible = (d.gangfan || 0) > 8;

    /* 胆矾：天然结晶，尺寸随矿石品位 */
    danCrystals.forEach((cr2, i) => {
      const s = clamp(0.6 + grade * 0.7, 0.4, 1.4);
      cr2.scale.setScalar(s * (0.8 + (i % 3) * 0.2));
      cr2.rotation.y = t * 0.12 + i;
    });

    /* ---------- 粒子 ---------- */

    // 炉孔火焰与烟
    plumeAcc += (fireOn ? 8 + tNorm * 60 : 0) * dt;
    while (plumeAcc >= 1) {
      plumeAcc -= 1;
      plume.spawn(
        G.kiln.x + (Math.random() - 0.5) * 0.09,
        G.kiln.holeTop + 0.16,
        G.kiln.z + (Math.random() - 0.5) * 0.09,
        (Math.random() - 0.5) * 0.12,
        0.55 + tNorm * 1.5,
        (Math.random() - 0.5) * 0.12,
        0.8 + tNorm * 1.4,
      );
    }
    plume.step(dt, -0.35, null);

    // 釜上蒸汽：随蒸发速率
    steamAcc += clamp((d.evapRate || 0) / 12, 0, 30) * dt;
    while (steamAcc >= 1) {
      steamAcc -= 1;
      steam.spawn(
        G.cauldron.x + (Math.random() - 0.5) * G.cauldron.r * 0.9,
        G.cauldron.legH + G.cauldron.h * 0.9,
        G.cauldron.z + (Math.random() - 0.5) * G.cauldron.r * 0.9,
        (Math.random() - 0.5) * 0.18,
        0.35 + Math.random() * 0.4,
        (Math.random() - 0.5) * 0.18,
        1.0 + Math.random() * 0.8,
      );
    }
    steam.step(dt, 0.25, null);

    // 蝴蝶矾：火太旺时从盘里溅出
    spatterAcc += clamp((d.butterfly || 0) * 1.6, 0, 40) * dt;
    while (spatterAcc >= 1) {
      spatterAcc -= 1;
      const a = Math.random() * TAU;
      spatter.spawn(
        G.cauldron.x + Math.cos(a) * G.cauldron.r * 0.6,
        G.cauldron.legH + G.cauldron.h * 0.92,
        G.cauldron.z + Math.sin(a) * G.cauldron.r * 0.6,
        Math.cos(a) * (0.5 + Math.random() * 0.7),
        0.9 + Math.random() * 0.8,
        Math.sin(a) * (0.5 + Math.random() * 0.7),
        0.7 + Math.random() * 0.5,
      );
    }
    spatter.step(dt, 3.6, 0.02);

    // 釜中沸泡
    bubbleAcc += clamp(heat * 26, 0, 40) * dt;
    while (bubbleAcc >= 1) {
      bubbleAcc -= 1;
      const a = Math.random() * TAU;
      const rr = Math.random() * G.cauldron.r * 0.7;
      bubbles.spawn(
        G.cauldron.x + Math.cos(a) * rr,
        G.cauldron.legH + 0.12,
        G.cauldron.z + Math.sin(a) * rr,
        (Math.random() - 0.5) * 0.06,
        0.28 + Math.random() * 0.25,
        (Math.random() - 0.5) * 0.06,
        0.5 + Math.random() * 0.4,
      );
    }
    bubbles.step(dt, -0.6, G.cauldron.legH + 0.1);

    /* 热点跟随 */
    hs.ore.position.set(G.ore.x, 0.55 * oreScale, G.ore.z);
    hs.coal.position.set(G.coal.x, 0.4, G.coal.z);
    hs.flue.position.set(G.kiln.x, G.kiln.holeTop + 0.4 + tNorm * 0.6, G.kiln.z);
    hs.calcined.position.set(G.calcined.x, 0.5, G.calcined.z);
    hs.redAlum.position.set(G.red.x, 0.4 * redScale, G.red.z);
    hs.crystal.position.set(G.vat.x + G.vat.r * 0.55, 0.3 + gangH + diaoH, G.vat.z);
  }

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam(id) {
      if (id === 'fire') {
        const on = !!sim.p.fire;
        for (const f of flameMeshes) f.visible = on;
        flueFlame.visible = on;
      }
    },
    // 调试 / 自检出口
    kilnGroup, vatGroup, panGroup, oreMesh, coalMesh, calcMesh, slagMesh,
    diaoLayer, gangLayer, panSoup, vatSoup, plume, steam, spatter, bubbles,
  };
}
