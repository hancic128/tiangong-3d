/**
 * 蚕桑三维场景
 *
 * 坐标：X 由左（蚕种、桑叶）到右（蚕茧），Y 向上，Z 为前后。
 * 主线：蚕种纸 → 桑叶 → 蚕架上的蚕 → 茧堆 → 丝（缫丝）。
 *
 * 视觉核心：
 *   · 蚕架三层竹箔，蚕（InstancedMesh）在桑叶上；数量随卵量、成活率、
 *     龄期与结茧进度变化，体量与龄期一起变。
 *   · 桑叶（InstancedMesh）随桑叶满足度变少；右侧茧数随结茧率变化。
 *   · 蚕种纸上的卵粒数随卵量变化；纸随 sim.theta 轻轻摆动。
 *   · 炭火盆对应原文「炭火助暖」与结茧用火；房间顶部敞开，对应
 *     「其茧室不宜楼板遮盖，下欲火而上欲风凉也」。
 *   · 水汽与尘用 Points 粒子表示。
 *
 * 画面为教学缩样：蚕架、竹箔、蚕种纸、茧堆的尺寸都是 E 级复原。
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
  const rack = C.rack;
  const room = C.room;
  const seed = C.seed;
  const leafPile = C.leafPile;
  const cocoonPile = C.cocoonPile;
  const fire = C.fire;

  /* ---------------- 贴图 ---------------- */

  function leafTexture() {
    const c = makeCanvas(128);
    const g = c.getContext('2d');
    g.clearRect(0, 0, 128, 128);
    const grad = g.createLinearGradient(20, 10, 110, 118);
    grad.addColorStop(0, '#9bc05c');
    grad.addColorStop(1, '#628d36');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(64, 6);
    g.bezierCurveTo(102, 18, 126, 62, 64, 122);
    g.bezierCurveTo(2, 62, 26, 18, 64, 6);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(232, 244, 198, 0.58)';
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(64, 12); g.lineTo(64, 112); g.stroke();
    for (let i = 1; i <= 5; i++) {
      const y = 18 + i * 16;
      g.beginPath();
      g.moveTo(64, y); g.lineTo(22 + i * 4, y - 13);
      g.moveTo(64, y); g.lineTo(106 - i * 4, y - 13);
      g.stroke();
    }
    g.strokeStyle = '#6d7d40';
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(64, 112); g.lineTo(64, 127); g.stroke();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  function paperTexture() {
    const c = makeCanvas(128);
    const g = c.getContext('2d');
    g.fillStyle = '#f0e3c3';
    g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 160; i++) {
      g.strokeStyle = i % 3 ? 'rgba(158,132,84,0.12)' : 'rgba(255,250,230,0.20)';
      g.lineWidth = 0.6;
      const x = Math.random() * 128;
      const y = Math.random() * 128;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 8 + Math.random() * 18, y + (Math.random() - 0.5) * 4); g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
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
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texBamboo = woodTexture('#b89a52', '#8a7038');
  const texStone = stoneTexture();
  const texGround = groundTexture();
  const texLeaf = leafTexture();
  const texPaper = paperTexture();
  const dotTex = dotTexture();

  /* ---------------- 材质 ---------------- */

  const MAT = {
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    bamboo: new THREE.MeshStandardMaterial({ map: texBamboo, roughness: 0.8, metalness: 0.02 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.55, metalness: 0.75 }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, color: 0xc5bdab, roughness: 0.96 }),
    wall: new THREE.MeshStandardMaterial({ map: texStone, color: 0xd3cab4, roughness: 0.98 }),
    mat: new THREE.MeshStandardMaterial({ map: woodTexture('#6f5c3b', '#4d3e28'), color: 0xa89770, roughness: 0.98 }),
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1.0 }),
    paper: new THREE.MeshStandardMaterial({ map: texPaper, side: THREE.DoubleSide, roughness: 0.92 }),
    leaf: new THREE.MeshStandardMaterial({ map: texLeaf, side: THREE.DoubleSide, alphaTest: 0.45, roughness: 0.86 }),
    worm: new THREE.MeshStandardMaterial({ color: 0xf4ecd9, roughness: 0.72, metalness: 0.01 }),
    cocoon: new THREE.MeshStandardMaterial({ color: 0xf3e5c3, roughness: 0.88, metalness: 0.02 }),
    egg: new THREE.MeshStandardMaterial({ color: 0x4a3924, roughness: 0.92 }),
    ember: new THREE.MeshStandardMaterial({ color: 0x2b1a12, emissive: 0xff4a12, emissiveIntensity: 1.25, roughness: 0.9 }),
    flame: new THREE.MeshBasicMaterial({ color: 0xff9838, transparent: true, opacity: 0.78, depthWrite: false }),
    window: new THREE.MeshStandardMaterial({ color: 0x24353b, roughness: 0.9, metalness: 0.02 }),
    rope: new THREE.MeshStandardMaterial({ color: 0x8a7442, roughness: 0.92 }),
    hotspot: new THREE.MeshBasicMaterial({ color: 0xe0b060, transparent: true, opacity: 0.78, depthTest: false }),
  };

  const clipMats = Object.values(MAT);
  function setClipping(on, zPos) {
    clipPlane.constant = zPos;
    for (const m of clipMats) {
      m.clippingPlanes = on ? [clipPlane] : null;
      m.clipShadows = on;
      m.needsUpdate = true;
    }
  }

  /* ---------------- 小工具 ---------------- */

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

  /* ================= 地面与蚕房 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(C.groundSize, C.groundSize), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  root.add(ground);

  // 竹席（地垫）
  const floorMat = addBox(root, 6.9, 0.025, 4.2, MAT.mat, 0, 0.018, 0.15, false);
  floorMat.receiveShadow = true;

  // 后墙与左墙（右侧敞开，便于观察）
  addBox(root, room.backW, room.wallH, room.wallT, MAT.wall, 0, room.wallH / 2, room.backZ);
  addBox(root, room.wallT, room.wallH, room.sideD, MAT.wall, room.leftX, room.wallH / 2, room.sideZ);

  // 顶部横梁：不设楼板，对应「下欲火而上欲风凉」
  for (const z of [-1.35, 0.15, 1.65]) {
    addBox(root, room.backW, 0.14, 0.14, MAT.woodDark, 0, room.wallH - 0.14, z);
  }
  addBox(root, 0.14, 0.14, 3.5, MAT.woodDark, -3.68, room.wallH - 0.14, 0.15);

  // 后墙窗：通风口（暗面 + 木格）
  {
    const w = room.window;
    addBox(root, w.w, w.h, 0.03, MAT.window, w.x, w.y, room.backZ + room.wallT / 2 + 0.02, false);
    const fw = 0.07;
    for (const sx of [-1, 1]) {
      addBox(root, fw, w.h + 0.22, fw, MAT.woodDark, w.x + sx * (w.w / 2 + 0.06), w.y, room.backZ + room.wallT / 2 + 0.05);
    }
    for (const sy of [-1, 1]) {
      addBox(root, w.w + 0.22, fw, fw, MAT.woodDark, w.x, w.y + sy * (w.h / 2 + 0.06), room.backZ + room.wallT / 2 + 0.05);
    }
    for (const lx of [-0.28, 0.0, 0.28]) {
      addBox(root, 0.035, w.h, 0.035, MAT.bamboo, w.x + lx, w.y, room.backZ + room.wallT / 2 + 0.06);
    }
    for (const ly of [-0.22, 0.22]) {
      addBox(root, w.w, 0.035, 0.035, MAT.bamboo, w.x, w.y + ly, room.backZ + room.wallT / 2 + 0.06);
    }
  }

  /* ================= 蚕架（三层竹箔） ================= */

  const rackG = new THREE.Group();
  root.add(rackG);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox(rackG, 0.09, rack.postH, 0.09, MAT.woodDark,
        rack.x + sx * rack.postX, rack.postH / 2, rack.z + sz * rack.postZ);
    }
  }

  // 顶部横枋
  for (const sz of [-1, 1]) {
    addBox(rackG, rack.trayW + 0.2, 0.09, 0.09, MAT.woodDark,
      rack.x, rack.postH - 0.06, rack.z + sz * rack.postZ);
  }
  for (const sx of [-1, 1]) {
    addBox(rackG, 0.09, 0.09, rack.trayD + 0.18, MAT.woodDark,
      rack.x + sx * rack.postX, rack.postH - 0.06, rack.z);
  }

  for (const level of rack.levels) {
    // 托盘
    addBox(rackG, rack.trayW, 0.08, rack.trayD, MAT.bamboo, rack.x, level - 0.04, rack.z);
    // 四边挡边
    for (const sx of [-1, 1]) {
      addBox(rackG, 0.07, 0.15, rack.trayD, MAT.bamboo,
        rack.x + sx * (rack.trayW / 2), level + 0.035, rack.z);
    }
    for (const sz of [-1, 1]) {
      addBox(rackG, rack.trayW, 0.15, 0.07, MAT.bamboo,
        rack.x, level + 0.035, rack.z + sz * (rack.trayD / 2));
    }
    // 托枋
    for (const sz of [-1, 1]) {
      addBox(rackG, rack.trayW + 0.24, 0.07, 0.08, MAT.woodDark,
        rack.x, level - 0.12, rack.z + sz * rack.postZ);
    }
  }

  /* ================= 蚕种纸（可摆动） ================= */

  const seedG = new THREE.Group();
  seedG.position.set(seed.x, seed.y + seed.h / 2, seed.z);
  root.add(seedG);

  // 纸：挂在方架里
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(seed.w, seed.h), MAT.paper);
  paper.position.set(0, -seed.h / 2, 0);
  paper.castShadow = true;
  seedG.add(paper);

  const frameW = seed.w + 0.18;
  addBox(seedG, frameW, 0.07, 0.07, MAT.bamboo, 0, 0.02, 0);
  addBox(seedG, frameW, 0.07, 0.07, MAT.bamboo, 0, -seed.h - 0.04, 0);
  for (const sx of [-1, 1]) {
    addBox(seedG, 0.07, seed.h + 0.18, 0.07, MAT.bamboo, sx * (seed.w / 2 + 0.055), -seed.h / 2, 0);
  }
  // 悬挂的绳子与横杆
  addBox(root, 1.7, 0.08, 0.08, MAT.woodDark, seed.x, 2.83, seed.z);
  for (const sx of [-1, 1]) {
    addBeam(root,
      new THREE.Vector3(seed.x + sx * (seed.w / 2 + 0.055), seed.y + seed.h / 2 + 0.08, seed.z),
      new THREE.Vector3(seed.x + sx * (seed.w / 2 + 0.055), 2.79, seed.z),
      0.006, MAT.rope, 6);
  }

  // 卵粒（InstancedMesh）
  const maxEggDots = C.maxEggDots;
  const eggGeo = new THREE.SphereGeometry(0.0075, 6, 4);
  const eggMesh = new THREE.InstancedMesh(eggGeo, MAT.egg, maxEggDots);
  eggMesh.frustumCulled = false;
  eggMesh.castShadow = false;
  seedG.add(eggMesh);
  const eggPositions = [];
  {
    const cols = 30, rows = 20;
    const raw = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        raw.push({
          x: -seed.w / 2 + 0.08 + (c / (cols - 1)) * (seed.w - 0.16),
          y: -seed.h / 2 + 0.08 + (r / (rows - 1)) * (seed.h - 0.16),
          z: 0.012 + (c % 2) * 0.002,
        });
      }
    }
    // 用确定性乱序，让「卵量少」时也均匀铺在纸上
    let s = 20260401;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = raw.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = raw[i]; raw[i] = raw[j]; raw[j] = t;
    }
    eggPositions.push(...raw);
  }
  const eggTmp = new THREE.Object3D();

  /* ================= 桑叶（蚕架上的叶 + 左边叶堆） ================= */

  const leafGeo = new THREE.PlaneGeometry(0.30, 0.20);
  leafGeo.rotateX(-Math.PI / 2);
  const maxTrayLeaves = C.maxTrayLeaves;
  const leafSpots = [];
  {
    let s = 20260320;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    const levels = rack.levels;
    for (let i = 0; i < maxTrayLeaves; i++) {
      const level = levels[i % levels.length];
      const r = Math.sqrt(rnd());
      const a = rnd() * TAU;
      leafSpots.push({
        x: rack.x + Math.cos(a) * r * (rack.trayW / 2 - 0.18),
        y: level + 0.02,
        z: rack.z + Math.sin(a) * r * (rack.trayD / 2 - 0.15),
        yaw: rnd() * TAU,
        scale: 0.82 + 0.34 * rnd(),
      });
    }
  }
  const leafMesh = new THREE.InstancedMesh(leafGeo, MAT.leaf, maxTrayLeaves);
  leafMesh.frustumCulled = false;
  leafMesh.castShadow = true;
  leafMesh.receiveShadow = true;
  root.add(leafMesh);
  const leafTmp = new THREE.Object3D();

  // 左边桑叶堆
  const leafPileG = new THREE.Group();
  leafPileG.position.set(leafPile.x, leafPile.y, leafPile.z);
  root.add(leafPileG);

  {
    // 浅竹匾
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(leafPile.r, leafPile.r * 0.86, 0.26, 28, 1, true), MAT.bamboo);
    basket.position.y = 0.13;
    basket.castShadow = true;
    leafPileG.add(basket);
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(leafPile.r * 0.86, 28), MAT.bamboo);
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.y = 0.005;
    leafPileG.add(bottom);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(leafPile.r, 0.035, 8, 32), MAT.bamboo);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.25;
    rim.castShadow = true;
    leafPileG.add(rim);
  }

  const pileLeafGeo = new THREE.PlaneGeometry(0.30, 0.20);
  pileLeafGeo.rotateX(-Math.PI / 2);
  const pileLeafMesh = new THREE.InstancedMesh(pileLeafGeo, MAT.leaf, C.maxPileLeaves);
  pileLeafMesh.frustumCulled = false;
  pileLeafMesh.castShadow = true;
  leafPileG.add(pileLeafMesh);
  const pileLeafSpots = [];
  {
    let s = 20260402;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < C.maxPileLeaves; i++) {
      const r = Math.sqrt(rnd()) * leafPile.r * 0.86;
      const a = rnd() * TAU;
      const mound = (1 - r / (leafPile.r * 0.86)) * 0.22;
      pileLeafSpots.push({
        x: Math.cos(a) * r,
        y: 0.30 + mound + rnd() * 0.05,
        z: Math.sin(a) * r,
        yaw: rnd() * TAU,
        scale: 0.82 + 0.36 * rnd(),
      });
    }
  }
  const pileLeafTmp = new THREE.Object3D();

  /* ================= 蚕（InstancedMesh，随参数变化数量与体量） ================= */

  const wormGeo = new THREE.SphereGeometry(0.045, 8, 6);
  const wormMesh = new THREE.InstancedMesh(wormGeo, MAT.worm, C.maxWorms);
  wormMesh.frustumCulled = false;
  wormMesh.castShadow = false;
  wormMesh.receiveShadow = false;
  wormMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(wormMesh);

  const wormTmp = new THREE.Object3D();
  let wormBase = [];
  let wormCountNow = 0;

  function rebuildWormBase(count, leafCount, instar) {
    wormBase = [];
    if (count <= 0 || leafCount <= 0) return;
    const size = 0.55 + 0.45 * (Math.max(1, instar) / 5);
    for (let i = 0; i < count; i++) {
      const li = (i * 7919 + 13) % leafCount;
      const spot = leafSpots[li];
      const a = (i * 2.399963) % TAU;
      const rad = 0.025 + 0.055 * ((i * 0.6180339887) % 1);
      wormBase.push({
        x: spot.x + Math.cos(a) * rad,
        y: spot.y + 0.05,
        z: spot.z + Math.sin(a) * rad,
        yaw: spot.yaw + 0.35 * Math.sin(i * 1.3),
        phase: i * 1.7,
        size,
      });
    }
  }

  function writeWorms(theta) {
    if (!wormMesh) return;
    if (wormCountNow <= 0) { wormMesh.visible = false; return; }
    wormMesh.visible = true;
    for (let i = 0; i < wormCountNow; i++) {
      const w = wormBase[i];
      // 贴着叶面的轻微扭动：用 sim.theta，暂停时自然停住
      wormTmp.position.set(
        w.x + Math.sin(theta * 1.3 + w.phase) * 0.004,
        w.y + Math.sin(theta * 1.7 + w.phase) * 0.004,
        w.z + Math.cos(theta * 1.1 + w.phase) * 0.003,
      );
      wormTmp.rotation.set(0, w.yaw + 0.18 * Math.sin(theta + w.phase), 0.10 * Math.sin(theta * 0.9 + w.phase));
      wormTmp.scale.set(1.55 * w.size, 0.62 * w.size, 0.86 * w.size);
      wormTmp.updateMatrix();
      wormMesh.setMatrixAt(i, wormTmp.matrix);
    }
    wormMesh.instanceMatrix.needsUpdate = true;
    wormMesh.count = wormCountNow;
  }

  /* ================= 蚕茧（蚕架顶层 + 右侧茧堆） ================= */

  const cocoonGeo = new THREE.SphereGeometry(0.05, 10, 8);
  const cocoonRackMesh = new THREE.InstancedMesh(cocoonGeo, MAT.cocoon, C.maxCocoonsRack);
  cocoonRackMesh.frustumCulled = false;
  cocoonRackMesh.castShadow = true;
  root.add(cocoonRackMesh);

  const cocoonPileMesh = new THREE.InstancedMesh(cocoonGeo, MAT.cocoon, C.maxCocoonsPile);
  cocoonPileMesh.frustumCulled = false;
  cocoonPileMesh.castShadow = true;

  const cocoonRackPositions = [];
  {
    let s = 20260403;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    const top = rack.levels[rack.levels.length - 1] + 0.075;
    for (let i = 0; i < C.maxCocoonsRack; i++) {
      const r = Math.sqrt(rnd());
      const a = rnd() * TAU;
      cocoonRackPositions.push({
        x: rack.x + Math.cos(a) * r * (rack.trayW / 2 - 0.18),
        y: top + rnd() * 0.025,
        z: rack.z + Math.sin(a) * r * (rack.trayD / 2 - 0.16),
        rx: 0.08 * Math.sin(i * 1.7),
        ry: rnd() * TAU,
        rz: 0.08 * Math.cos(i * 1.3),
        scale: 0.86 + 0.2 * rnd(),
      });
    }
  }

  const cocoonPileG = new THREE.Group();
  cocoonPileG.position.set(cocoonPile.x, cocoonPile.y, cocoonPile.z);
  root.add(cocoonPileG);
  cocoonPileG.add(cocoonPileMesh);

  {
    // 矮木案（案面略低于竹匾底）
    addBox(root, 1.5, 0.08, 1.25, MAT.wood, cocoonPile.x, cocoonPile.y - 0.04, cocoonPile.z);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(root, 0.09, cocoonPile.y - 0.08, 0.09, MAT.woodDark,
          cocoonPile.x + sx * 0.62, (cocoonPile.y - 0.08) / 2, cocoonPile.z + sz * 0.49);
      }
    }
    // 竹匾
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(cocoonPile.r, cocoonPile.r * 0.84, 0.24, 28, 1, true), MAT.bamboo);
    basket.position.y = 0.12;
    basket.castShadow = true;
    cocoonPileG.add(basket);
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(cocoonPile.r * 0.84, 28), MAT.bamboo);
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.y = 0.005;
    cocoonPileG.add(bottom);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(cocoonPile.r, 0.032, 8, 32), MAT.bamboo);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.24;
    cocoonPileG.add(rim);
  }

  const cocoonPilePositions = [];
  {
    let s = 20260404;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < C.maxCocoonsPile; i++) {
      const rr = Math.sqrt(rnd()) * cocoonPile.r * 0.9;
      const a = rnd() * TAU;
      const mound = (1 - rr / (cocoonPile.r * 0.9)) * 0.23;
      cocoonPilePositions.push({
        x: Math.cos(a) * rr,
        y: 0.27 + mound + rnd() * 0.045,
        z: Math.sin(a) * rr,
        rx: 0.1 * Math.sin(i * 1.1),
        ry: rnd() * TAU,
        rz: 0.1 * Math.cos(i * 1.4),
        scale: 0.86 + 0.2 * rnd(),
      });
    }
  }
  const cocoonTmp = new THREE.Object3D();

  /* ================= 炭火盆 ================= */

  const fireG = new THREE.Group();
  fireG.position.set(fire.x, fire.y, fire.z);
  root.add(fireG);

  // 低石座，让火盆落地
  addBox(fireG, 0.56, 0.06, 0.56, MAT.stone, 0, 0.03, 0);

  // 盆
  {
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(fire.r, fire.r * 0.7, 0.3, 20, 1, true), MAT.iron);
    bowl.position.y = 0.2;
    bowl.castShadow = true;
    fireG.add(bowl);
    const bowlBottom = new THREE.Mesh(new THREE.CircleGeometry(fire.r * 0.7, 20), MAT.iron);
    bowlBottom.rotation.x = -Math.PI / 2;
    bowlBottom.position.y = 0.06;
    fireG.add(bowlBottom);
    const bowlRim = new THREE.Mesh(new THREE.TorusGeometry(fire.r, 0.025, 6, 24), MAT.iron);
    bowlRim.rotation.x = Math.PI / 2;
    bowlRim.position.y = 0.35;
    fireG.add(bowlRim);
  }

  const fireVisual = new THREE.Group();
  fireG.add(fireVisual);

  const embers = new THREE.Mesh(new THREE.CircleGeometry(fire.r * 0.82, 18), MAT.ember);
  embers.rotation.x = -Math.PI / 2;
  embers.position.y = 0.285;
  fireVisual.add(embers);

  const flames = [];
  for (let i = 0; i < 5; i++) {
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.19, 8), MAT.flame);
    fl.position.set(Math.cos(i * 1.7) * 0.12, 0.39, Math.sin(i * 1.7) * 0.12);
    fireVisual.add(fl);
    flames.push(fl);
  }
  const fireLight = new THREE.PointLight(0xff7a2a, 0.9, 3.2, 2);
  fireLight.position.set(0, 0.5, 0);
  fireVisual.add(fireLight);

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
  addHotspot('seed', seed.x, seed.y + seed.h / 2 + 0.16, seed.z);
  addHotspot('mulberry', leafPile.x, leafPile.y + 0.92, leafPile.z);
  addHotspot('worm', rack.x + 0.4, rack.levels[1] + 0.34, rack.z + 0.12);
  addHotspot('rack', rack.x + rack.postX, rack.postH - 0.18, rack.z + rack.postZ);
  addHotspot('cocoon', cocoonPile.x, cocoonPile.y + 0.62, cocoonPile.z);
  addHotspot('fire', fire.x, fire.y + 0.68, fire.z);
  addHotspot('room', room.window.x, room.window.y + 0.78, room.backZ + 0.28);

  /* ================= 尘与水汽（Points） ================= */

  let rndSeed = 20260405;
  const rnd = () => {
    rndSeed = (rndSeed * 1664525 + 1013904223) >>> 0;
    return rndSeed / 4294967296;
  };

  const DUST_N = 80;
  const dustPos = new Float32Array(DUST_N * 3);
  const dustSeeds = [];
  for (let i = 0; i < DUST_N; i++) {
    dustSeeds.push({
      x: -3.4 + rnd() * 6.9,
      y: 0.35 + rnd() * 2.25,
      z: -1.55 + rnd() * 3.1,
      phase: rnd(),
      speed: 0.25 + rnd() * 0.5,
      wob: rnd() * TAU,
    });
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    map: dotTex, color: 0xfff2d6, size: 0.035, transparent: true, opacity: 0.32,
    depthWrite: false, sizeAttenuation: true,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.frustumCulled = false;
  root.add(dustPoints);

  const VAPOR_N = 60;
  const vaporPos = new Float32Array(VAPOR_N * 3);
  const vaporSeeds = [];
  for (let i = 0; i < VAPOR_N; i++) {
    vaporSeeds.push({
      x: leafPile.x + (rnd() - 0.5) * 1.2,
      z: leafPile.z + (rnd() - 0.5) * 1.0,
      phase: rnd(),
      speed: 0.18 + rnd() * 0.25,
      wob: rnd() * TAU,
    });
  }
  const vaporGeo = new THREE.BufferGeometry();
  vaporGeo.setAttribute('position', new THREE.BufferAttribute(vaporPos, 3));
  const vaporMat = new THREE.PointsMaterial({
    map: dotTex, color: 0xe2ece8, size: 0.13, transparent: true, opacity: 0.12,
    depthWrite: false, sizeAttenuation: true,
  });
  const vaporPoints = new THREE.Points(vaporGeo, vaporMat);
  vaporPoints.frustumCulled = false;
  root.add(vaporPoints);

  // 剪裁也要作用到粒子材质
  clipMats.push(dustMat, vaporMat);

  /* ================= 剖切 ================= */

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);

  /* ================= 数量同步 ================= */

  let lastKey = '';

  function sync(d) {
    const eggCount = Math.round(C.maxEggDots * clamp(d.eggs / C.referenceEggs, 0, 1));
    const leafCount = Math.round(C.maxTrayLeaves * clamp(d.leafFactor, 0, 1));
    const pileCount = Math.round(C.maxPileLeaves * clamp(d.leaf / C.referenceLeafKg, 0, 1));
    const cocoonTotal = Math.round((C.maxCocoonsRack + C.maxCocoonsPile) * clamp(d.cocoons / C.referenceEggs, 0, 1));
    const rackCocoons = Math.min(C.maxCocoonsRack, Math.round(cocoonTotal * 0.35));
    const pileCocoons = Math.min(C.maxCocoonsPile, cocoonTotal - rackCocoons);
    let wormCount = Math.round(C.maxWorms * clamp((d.larvae * (1 - d.spin)) / C.referenceEggs, 0, 1));
    if (leafCount <= 0) wormCount = 0;

    const key = [eggCount, leafCount, pileCount, wormCount, rackCocoons, pileCocoons, d.instar].join('|');
    if (key !== lastKey) {
      lastKey = key;

      // 卵
      eggMesh.count = eggCount;
      eggMesh.visible = eggCount > 0;
      for (let i = 0; i < eggCount; i++) {
        const e = eggPositions[i];
        eggTmp.position.set(e.x, e.y, e.z);
        eggTmp.rotation.set(0, 0, 0);
        eggTmp.scale.set(1, 1, 1);
        eggTmp.updateMatrix();
        eggMesh.setMatrixAt(i, eggTmp.matrix);
      }
      eggMesh.instanceMatrix.needsUpdate = true;

      // 托盘上的桑叶
      leafMesh.count = leafCount;
      leafMesh.visible = leafCount > 0;
      for (let i = 0; i < leafCount; i++) {
        const p = leafSpots[i];
        leafTmp.position.set(p.x, p.y, p.z);
        leafTmp.rotation.set(0, p.yaw, 0);
        leafTmp.scale.set(p.scale, 1, p.scale);
        leafTmp.updateMatrix();
        leafMesh.setMatrixAt(i, leafTmp.matrix);
      }
      leafMesh.instanceMatrix.needsUpdate = true;

      // 叶堆
      pileLeafMesh.count = pileCount;
      pileLeafMesh.visible = pileCount > 0;
      for (let i = 0; i < pileCount; i++) {
        const p = pileLeafSpots[i];
        pileLeafTmp.position.set(p.x, p.y, p.z);
        pileLeafTmp.rotation.set(0, p.yaw, 0);
        pileLeafTmp.scale.set(p.scale, 1, p.scale);
        pileLeafTmp.updateMatrix();
        pileLeafMesh.setMatrixAt(i, pileLeafTmp.matrix);
      }
      pileLeafMesh.instanceMatrix.needsUpdate = true;

      // 蚕架上的茧
      cocoonRackMesh.count = rackCocoons;
      cocoonRackMesh.visible = rackCocoons > 0;
      for (let i = 0; i < rackCocoons; i++) {
        const p = cocoonRackPositions[i];
        cocoonTmp.position.set(p.x, p.y, p.z);
        cocoonTmp.rotation.set(p.rx, p.ry, p.rz);
        cocoonTmp.scale.set(0.86 * p.scale, 1.05 * p.scale, 0.82 * p.scale);
        cocoonTmp.updateMatrix();
        cocoonRackMesh.setMatrixAt(i, cocoonTmp.matrix);
      }
      cocoonRackMesh.instanceMatrix.needsUpdate = true;

      // 茧堆
      cocoonPileMesh.count = pileCocoons;
      cocoonPileMesh.visible = pileCocoons > 0;
      for (let i = 0; i < pileCocoons; i++) {
        const p = cocoonPilePositions[i];
        cocoonTmp.position.set(p.x, p.y, p.z);
        cocoonTmp.rotation.set(p.rx, p.ry, p.rz);
        cocoonTmp.scale.set(0.86 * p.scale, 1.05 * p.scale, 0.82 * p.scale);
        cocoonTmp.updateMatrix();
        cocoonPileMesh.setMatrixAt(i, cocoonTmp.matrix);
      }
      cocoonPileMesh.instanceMatrix.needsUpdate = true;

      // 蚕
      wormCountNow = wormCount;
      wormMesh.count = wormCount;
      wormMesh.visible = wormCount > 0;
      rebuildWormBase(wormCount, leafCount, d.instar);
      writeWorms(sim.theta);
    }

    // 材质颜色：湿叶更深，病征高时蚕体发黄
    const wet = !!d.wetLeaf;
    MAT.leaf.color.setHex(wet ? 0x9aad86 : 0xffffff);
    const sick = clamp(d.diseaseRisk / 0.35, 0, 1);
    MAT.worm.color.setRGB(0.96 - 0.06 * sick, 0.92 - 0.13 * sick, 0.85 - 0.26 * sick);

    // 火：炭火助暖或正在结茧（需要烘干）时可见
    const fireOn = !!d.warm || d.spin > 0.05;
    fireVisual.visible = fireOn;

    // 水汽：湿度越高，叶堆上方越明显
    vaporMat.opacity = 0.03 + 0.26 * clamp((d.humidity - 45) / 50, 0, 1);
    dustMat.opacity = 0.22 + 0.12 * clamp((d.humidity - 40) / 55, 0, 1);
  }

  /* ================= 每帧更新 ================= */

  let effectTime = 0;

  function updateEffects(dt, d) {
    effectTime += dt;

    for (let i = 0; i < DUST_N; i++) {
      const s = dustSeeds[i];
      const o = i * 3;
      dustPos[o + 0] = s.x + Math.sin(effectTime * 0.22 * s.speed + s.wob) * 0.35;
      dustPos[o + 1] = s.y + Math.sin(effectTime * 0.18 * s.speed + s.wob * 1.7) * 0.16;
      dustPos[o + 2] = s.z + Math.cos(effectTime * 0.19 * s.speed + s.wob) * 0.30;
    }
    dustGeo.attributes.position.needsUpdate = true;

    for (let i = 0; i < VAPOR_N; i++) {
      const s = vaporSeeds[i];
      const life = (effectTime * 0.15 * s.speed + s.phase) % 1;
      const spread = 0.08 + 0.38 * life;
      const o = i * 3;
      vaporPos[o + 0] = s.x + Math.sin(effectTime * 0.4 + s.wob) * spread;
      vaporPos[o + 1] = leafPile.y + 0.38 + life * 1.25;
      vaporPos[o + 2] = s.z + Math.cos(effectTime * 0.37 + s.wob) * spread;
    }
    vaporGeo.attributes.position.needsUpdate = true;

    if (fireVisual.visible) {
      const base = 0.9 + (d.warm ? 0.18 : 0);
      for (let i = 0; i < flames.length; i++) {
        const f = base + 0.18 * Math.sin(effectTime * 9 + i * 2.1);
        flames[i].scale.y = f;
        flames[i].position.y = 0.38 + 0.02 * Math.sin(effectTime * 7 + i * 1.4);
      }
      fireLight.intensity = 0.8 + 0.16 * Math.sin(effectTime * 8.3) + (d.warm ? 0.15 : 0);
    }
  }

  function update(dt, d) {
    sync(d);
    seedG.rotation.z = 0.022 * Math.sin(sim.theta * 0.9);
    seedG.rotation.x = 0.008 * Math.sin(sim.theta * 0.7 + 1.1);

    // 只有角度变化时才重写蚕体矩阵；暂停时 sim.theta 不动
    if (wormCountNow > 0) writeWorms(sim.theta);

    updateEffects(dt, d);
  }

  function onParam() {
    sync(sim.derive());
  }

  /* ================= 初始化 ================= */

  sync(sim.derive());
  seedG.rotation.z = 0.022 * Math.sin(sim.theta * 0.9);
  seedG.rotation.x = 0.008 * Math.sin(sim.theta * 0.7 + 1.1);
  updateEffects(0, sim.derive());

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam,
  };
}
