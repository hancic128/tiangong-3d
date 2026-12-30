/**
 * 水碓三维场景构建
 *
 * 几何反推（全部自洽，见 data.js CONST）：
 *   轴心高 1.55 m，拨板尖端半径 0.58 m → 拨板转到最低点时 y = 0.97 m
 *   碓杆尾端台面静止时 y = 0.97 + 0.225 = 1.195 m  ← 压下行程 0.225 m
 *   尾端受力点距铰点 0.80 m，头端（杵端）距铰点 2.20 m
 *   → 尾端压下 0.225 m 时头端抬起 0.225 × 2.2/0.8 = 0.6188 m
 *   → 石臼口 y = 1.195 − 0.895（杵总下垂）= 0.30 m
 *
 * 坐标：X 沿碓轴，Y 向上，Z 为水流方向（水自 +Z 流向下游 −Z）。
 */

import * as THREE from 'three';
import { CONST } from './data.js';

const { wheel, shaft, cam, beam, pestle, mortar } = CONST;

/* ---------- 程序化贴图 ---------- */

function makeCanvas(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

function woodTexture(base = '#6b4a2c', dark = '#4a321c') {
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 220; i++) {
    g.strokeStyle = dark;
    g.globalAlpha = 0.05 + Math.random() * 0.14;
    g.lineWidth = 0.6 + Math.random() * 2.4;
    const x = Math.random() * 256;
    g.beginPath();
    g.moveTo(x, 0);
    for (let y = 0; y <= 256; y += 16) {
      g.lineTo(x + Math.sin(y * 0.05 + i) * 3.5, y);
    }
    g.stroke();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function stoneTexture(base = '#8b8880', dark = '#5f5d57') {
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = Math.random() > 0.5 ? dark : '#a8a49a';
    g.globalAlpha = 0.06 + Math.random() * 0.18;
    const r = Math.random() * 3.2 + 0.4;
    g.beginPath();
    g.arc(Math.random() * 256, Math.random() * 256, r, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function groundTexture() {
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  g.fillStyle = '#6b6355';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) {
    const v = 90 + Math.random() * 70;
    g.fillStyle = `rgb(${v},${v - 6},${v - 18})`;
    g.globalAlpha = 0.10 + Math.random() * 0.22;
    g.beginPath();
    g.arc(Math.random() * 256, Math.random() * 256, Math.random() * 2.6, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 6);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---------- 几何辅助 ---------- */

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, seg = 16) => new THREE.CylinderGeometry(rt, rb, h, seg);

/** 沿 Y 轴的杆件，长度 len，中心在 (0, len/2, 0) —— 便于绕轴旋转布置。 */
function radialBar(len, w, t, mat) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(box(w, len, t), mat);
  m.position.y = len / 2;
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  return g;
}

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texStone = stoneTexture();
  const texGround = groundTexture();

  const MAT = {
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    beam: new THREE.MeshStandardMaterial({ map: texWood, color: 0xcbb08a, roughness: 0.8 }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.94, metalness: 0.0 }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStone, color: 0xb6b1a6, roughness: 0.95 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.55, metalness: 0.75 }),
    rope: new THREE.MeshStandardMaterial({ color: 0x8a7448, roughness: 0.95 }),
    rice: new THREE.MeshStandardMaterial({ color: 0xd9b56a, roughness: 0.7 }),
    husk: new THREE.MeshStandardMaterial({ color: 0xc9a24e, roughness: 0.8 }),
  };
  MAT.ground = new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1.0 });
  MAT.tile = new THREE.MeshStandardMaterial({ color: 0x4a4a4d, roughness: 0.9 });
  MAT.paper = new THREE.MeshStandardMaterial({ color: 0xd8cbb0, roughness: 0.95 });
  // 引水槽、闸板、堰属于「环境设施」，剖切时保留，否则纵剖会连水源一起切掉
  MAT.envWood = new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 });
  MAT.envStone = new THREE.MeshStandardMaterial({ map: texStone, color: 0x9d968a, roughness: 0.97 });

  // 只有「机器本体」的材质参与剖切；水、岸、地、草木不剖，
  // 否则纵剖时连水源一起切掉，就看不到水怎么冲轮了。
  const clipMats = [];
  const reg = (m) => { clipMats.push(m); return m; };
  for (const k of ['wood', 'woodDark', 'beam', 'stone', 'stoneDark', 'iron', 'rope', 'rice', 'tile']) reg(MAT[k]);

  /* ================= 地面与河道 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  root.add(ground);

  // 河道：x ∈ [-1.35, 1.35]，z ∈ [-1.9, 8]
  const CH = { x0: -1.35, x1: 1.35, z0: -1.9, z1: 8.0, floorY: 0.0, topY: 0.32 };
  const bankMat = MAT.envStone;

  // 河床
  const bed = new THREE.Mesh(box(CH.x1 - CH.x0 + 1.2, 0.2, CH.z1 - CH.z0), MAT.envStone);
  bed.position.set((CH.x0 + CH.x1) / 2, -0.1, (CH.z0 + CH.z1) / 2);
  bed.receiveShadow = true;
  root.add(bed);

  // 两岸
  for (const [sx, w] of [[-1, 2.6], [1, 2.6]]) {
    const bank = new THREE.Mesh(box(w, 0.55, CH.z1 - CH.z0), bankMat);
    bank.position.set(sx > 0 ? CH.x1 + w / 2 : CH.x0 - w / 2, 0.1, (CH.z0 + CH.z1) / 2);
    bank.receiveShadow = true;
    bank.castShadow = true;
    root.add(bank);
  }

  /* ================= 岸边散置：石块与草丛 ================= */

  const rockMat = new THREE.MeshStandardMaterial({ map: texStone, color: 0x9b9488, roughness: 0.98 });
  const rockGeo = new THREE.IcosahedronGeometry(0.22, 0);
  const ROCKS = 90;
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, ROCKS);
  rocks.castShadow = true; rocks.receiveShadow = true;
  {
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    let seed = 20240612;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let i = 0; i < ROCKS; i++) {
      const side = rnd() < 0.5 ? -1 : 1;
      const x = side * (CH.x1 + 0.25 + rnd() * 4.2);
      const z = -4.5 + rnd() * 13.0;
      if (x > 1.1 && x < 6.2 && z > -4.4 && z < 1.4) continue;  // 让开碓棚
      const s = 0.45 + rnd() * 1.5;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3);
      q.setFromEuler(e);
      v.set(x, 0.02 + s * 0.1, z);
      sc.set(s, s * (0.5 + rnd() * 0.5), s);
      m4.compose(v, q, sc);
      rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
  }
  root.add(rocks);

  const grassMat = new THREE.MeshStandardMaterial({ color: 0x6e7a4a, roughness: 1, side: THREE.DoubleSide });
  const grassGeo = new THREE.ConeGeometry(0.05, 0.42, 4);
  const GRASS = 260;
  const grass = new THREE.InstancedMesh(grassGeo, grassMat, GRASS);
  {
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    let seed = 77771;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let i = 0; i < GRASS; i++) {
      const side = rnd() < 0.5 ? -1 : 1;
      const x = side * (CH.x1 + 0.1 + rnd() * 4.5);
      const z = -4.5 + rnd() * 13.5;
      if (x > 1.1 && x < 6.2 && z > -4.4 && z < 1.4) continue;
      const s = 0.6 + rnd() * 0.9;
      e.set((rnd() - 0.5) * 0.3, rnd() * 3.2, (rnd() - 0.5) * 0.3);
      q.setFromEuler(e);
      v.set(x, 0.18 * s, z);
      sc.set(s, s, s);
      m4.compose(v, q, sc);
      grass.setMatrixAt(i, m4);
    }
    grass.instanceMatrix.needsUpdate = true;
  }
  root.add(grass);

  /* ================= 水面 ================= */

  const waterUniforms = {
    uTime: { value: 0 },
    uFlow: { value: 0.3 },
    uColor: { value: new THREE.Color(0x4d7f8c) },
    uFoam: { value: new THREE.Color(0xdfe9e6) },
  };
  const waterMat = new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv; varying vec3 vW;
      uniform float uTime; uniform float uFlow;
      void main(){
        vUv = uv;
        vec3 p = position;
        float w = sin(p.z * 3.1 - uTime * 6.0 * (0.3 + uFlow)) * 0.012
                + sin(p.x * 5.7 + uTime * 3.4) * 0.006;
        p.y += w;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      varying vec2 vUv; varying vec3 vW;
      uniform float uTime; uniform float uFlow; uniform vec3 uColor; uniform vec3 uFoam;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
                   mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
      }
      void main(){
        vec2 p = vW.xz;
        float flow = uTime * (0.6 + 2.4 * uFlow);
        float n = noise(p * 2.2 - vec2(0.0, flow)) * 0.6 + noise(p * 5.5 - vec2(0.0, flow * 1.7)) * 0.4;
        float streak = smoothstep(0.55, 0.95, noise(p * vec2(3.0, 0.7) - vec2(0.0, flow * 1.2)));
        vec3 col = mix(uColor, uColor * 1.5, n);
        col = mix(col, uFoam, streak * 0.35 * uFlow);
        float a = 0.80 + 0.18 * n;
        gl_FragColor = vec4(col, a);
      }`,
  });

  const waterGeo = new THREE.PlaneGeometry(CH.x1 - CH.x0, CH.z1 - CH.z0, 40, 60);
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set((CH.x0 + CH.x1) / 2, CH.topY, (CH.z0 + CH.z1) / 2);
  root.add(water);

  /* ================= 堰与闸板 ================= */

  const WEIR_Z = 1.55;
  const weir = new THREE.Mesh(box(CH.x1 - CH.x0 + 0.5, 0.55, 0.45), MAT.envStone);
  weir.position.set((CH.x0 + CH.x1) / 2, 0.2, WEIR_Z);
  weir.castShadow = true; weir.receiveShadow = true;
  root.add(weir);

  // 闸门：木闸板 + 两侧导槽
  const gateGroup = new THREE.Group();
  gateGroup.position.set(0, 0, WEIR_Z);
  root.add(gateGroup);
  const gateBoard = new THREE.Mesh(box(1.5, 0.62, 0.09), MAT.envWood);
  gateBoard.position.set(0, 0.28, 0);
  gateBoard.castShadow = true;
  gateGroup.add(gateBoard);
  for (const sx of [-0.82, 0.82]) {
    const groove = new THREE.Mesh(box(0.12, 1.0, 0.22), MAT.envWood);
    groove.position.set(sx, 0.45, 0);
    groove.castShadow = true;
    gateGroup.add(groove);
  }
  const gateBeam = new THREE.Mesh(box(1.9, 0.12, 0.14), MAT.envWood);
  gateBeam.position.set(0, 0.6, 0);
  gateGroup.add(gateBeam);

  /* ================= 引水槽（把水送到轮下） ================= */

  const flume = new THREE.Group();
  root.add(flume);
  const FL_Z0 = WEIR_Z - 0.15, FL_Z1 = 0.42;
  const flumeLen = FL_Z0 - FL_Z1;
  const flumeMat = MAT.envWood;
  // 底
  const flumeBottom = new THREE.Mesh(box(1.1, 0.07, flumeLen), flumeMat);
  flumeBottom.position.set(0, 0.46, (FL_Z0 + FL_Z1) / 2);
  flumeBottom.castShadow = true; flumeBottom.receiveShadow = true;
  flume.add(flumeBottom);
  // 侧板
  for (const sx of [-0.55, 0.55]) {
    const side = new THREE.Mesh(box(0.07, 0.34, flumeLen), flumeMat);
    side.position.set(sx, 0.63, (FL_Z0 + FL_Z1) / 2);
    side.castShadow = true; side.receiveShadow = true;
    flume.add(side);
  }
  // 槽内水
  const flumeWater = new THREE.Mesh(
    new THREE.PlaneGeometry(1.0, flumeLen),
    new THREE.MeshStandardMaterial({
      color: 0x5d90a0, transparent: true, opacity: 0.72, roughness: 0.15, metalness: 0.1,
    })
  );
  flumeWater.rotation.x = -Math.PI / 2;
  flumeWater.position.set(0, 0.52, (FL_Z0 + FL_Z1) / 2);
  flume.add(flumeWater);

  // 槽中水流（沿槽向下）
  const jetMat = new THREE.MeshStandardMaterial({
    color: 0xbcd8dd, transparent: true, opacity: 0.5, roughness: 0.1,
  });
  const jet = new THREE.Mesh(box(0.95, 0.06, flumeLen + 0.55), jetMat);
  jet.position.set(0, 0.5, (FL_Z0 + FL_Z1) / 2 - 0.22);
  flume.add(jet);

  /* ================= 转子：水轮 + 碓轴 + 拨板 ================= */

  const rotor = new THREE.Group();
  rotor.position.set(0, shaft.y, 0);
  root.add(rotor);

  // 立式水轮
  const wheelGroup = new THREE.Group();
  rotor.add(wheelGroup);

  const R = wheel.R, W = wheel.width;
  for (const sx of [-W / 2, W / 2]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.055, 10, 44), MAT.wood);
    rim.rotation.y = Math.PI / 2;
    rim.position.x = sx;
    rim.castShadow = true; rim.receiveShadow = true;
    wheelGroup.add(rim);
  }
  // 内圈
  const innerRim = new THREE.Mesh(new THREE.TorusGeometry(R * 0.42, 0.045, 8, 32), MAT.wood);
  innerRim.rotation.y = Math.PI / 2;
  innerRim.castShadow = true;
  wheelGroup.add(innerRim);
  // 轮毂
  const hub = new THREE.Mesh(cyl(0.16, 0.16, W + 0.16, 12), MAT.woodDark);
  hub.rotation.z = Math.PI / 2;
  hub.castShadow = true;
  wheelGroup.add(hub);
  // 辐条
  for (let i = 0; i < wheel.spokes; i++) {
    const a = (i / wheel.spokes) * Math.PI * 2;
    const spoke = radialBar(R - 0.12, 0.07, 0.07, MAT.wood);
    spoke.rotation.x = a;
    spoke.position.x = (i % 2 === 0 ? -0.18 : 0.18);
    wheelGroup.add(spoke);
  }
  // 叶片（下击式：板面法向沿 Z，迎向水流）
  for (let i = 0; i < wheel.blades; i++) {
    const a = (i / wheel.blades) * Math.PI * 2;
    const bladeG = new THREE.Group();
    bladeG.rotation.x = a;
    const blade = new THREE.Mesh(box(W * 0.94, 0.54, 0.035), MAT.wood);
    blade.position.y = R - 0.18;
    blade.castShadow = true; blade.receiveShadow = true;
    bladeG.add(blade);
    // 板底加强条
    const rib = new THREE.Mesh(box(W * 0.94, 0.06, 0.09), MAT.woodDark);
    rib.position.y = R - 0.42;
    bladeG.add(rib);
    wheelGroup.add(bladeG);
  }

  // 碓轴（八棱）
  const shaftMesh = new THREE.Mesh(cyl(shaft.r, shaft.r, shaft.x1 - shaft.x0 + 0.7, 8), MAT.woodDark);
  shaftMesh.rotation.z = Math.PI / 2;
  shaftMesh.position.x = (shaft.x0 + shaft.x1) / 2;
  shaftMesh.castShadow = true; shaftMesh.receiveShadow = true;
  rotor.add(shaftMesh);

  // 拨板（凸轮）—— 随参数重建
  const camGroup = new THREE.Group();
  rotor.add(camGroup);
  let camMeshes = [];
  function rebuildCams() {
    camMeshes.forEach((m) => { camGroup.remove(m); m.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); });
    camMeshes = [];
    const groups = sim.camAngles();
    for (let j = 0; j < groups.length; j++) {
      for (const a of groups[j]) {
        const g = new THREE.Group();
        g.rotation.x = a;
        const bar = new THREE.Mesh(box(cam.width, cam.length, cam.thick), MAT.iron);
        bar.position.y = 0.09 + cam.length / 2;
        bar.castShadow = true;
        g.add(bar);
        // 尖端扁刮板，用来兜住碓杆尾端台面
        const tip = new THREE.Mesh(box(cam.width + 0.04, 0.05, 0.30), MAT.iron);
        tip.position.set(0, 0.09 + cam.length - 0.02, -0.06);
        tip.castShadow = true;
        g.add(tip);
        camGroup.add(g);
        camMeshes.push(g);
      }
    }
  }
  rebuildCams();

  /* ================= 每副碓 ================= */

  const PESTLE_GROUPS = [];
  const pivotZ = -beam.L_tail;          // 铰点在轴心下游 0.8 m
  const ledgeY = shaft.y - cam.length + sim.p.s; // 尾端台面静止高度（= 1.195）

  function buildPestle(j, x) {
    const g = new THREE.Group();
    g.position.set(x, 0, 0);
    root.add(g);

    // 铰柱
    const post = new THREE.Mesh(box(0.17, ledgeY, 0.17), MAT.woodDark);
    post.position.set(0, ledgeY / 2, pivotZ);
    post.castShadow = true; post.receiveShadow = true;
    g.add(post);
    // 柱顶叉架
    for (const sx of [-0.09, 0.09]) {
      const ear = new THREE.Mesh(box(0.05, 0.16, 0.2), MAT.woodDark);
      ear.position.set(sx, ledgeY + 0.04, pivotZ);
      ear.castShadow = true;
      g.add(ear);
    }
    const pin = new THREE.Mesh(cyl(0.035, 0.035, 0.3, 10), MAT.iron);
    pin.rotation.z = Math.PI / 2;
    pin.position.set(0, ledgeY, pivotZ);
    g.add(pin);

    // 碓杆（可转动组）
    const beamG = new THREE.Group();
    beamG.position.set(0, ledgeY, pivotZ);
    g.add(beamG);

    const seg = 0.5;
    const total = beam.L_head + beam.L_tail;
    const nSeg = Math.max(2, Math.round(total / seg));
    const segLen = total / nSeg;
    for (let i = 0; i < nSeg; i++) {
      const zLocal = beam.L_tail - segLen * (i + 0.5);   // 由尾向头
      const segMesh = new THREE.Mesh(cyl(beam.section / 2, beam.section / 2, segLen * 1.02, 10), MAT.beam);
      segMesh.rotation.x = Math.PI / 2;
      segMesh.position.set(0, beam.section / 2, zLocal);
      segMesh.castShadow = true; segMesh.receiveShadow = true;
      beamG.add(segMesh);
    }
    // 尾端台面（拨板压这里）
    const ledge = new THREE.Mesh(box(0.30, 0.07, 0.46), MAT.beam);
    ledge.position.set(0, 0.035, beam.L_tail - 0.23 + 0.0);
    ledge.castShadow = true; ledge.receiveShadow = true;
    beamG.add(ledge);
    // 尾端挡肩（拨板刮板脱开的位置）
    const shoulder = new THREE.Mesh(box(0.30, 0.14, 0.06), MAT.woodDark);
    shoulder.position.set(0, 0.10, beam.L_tail - 0.44);
    shoulder.castShadow = true;
    beamG.add(shoulder);
    // 尾端配重与拉索
    const counter = new THREE.Mesh(box(0.16, 0.16, 0.20), MAT.woodDark);
    counter.position.set(0, beam.section / 2 + 0.05, beam.L_tail + 0.06);
    beamG.add(counter);

    // 杵（挂在头端，保持竖直）
    const pestleG = new THREE.Group();
    pestleG.position.set(0, 0, -beam.L_head);
    beamG.add(pestleG);

    const hangWood = pestle.hangWood;
    const stoneLen = 0.45;
    const wood = new THREE.Mesh(cyl(0.085, 0.10, hangWood, 12), MAT.woodDark);
    wood.position.y = -(hangWood / 2);
    wood.castShadow = true;
    pestleG.add(wood);
    const stone = new THREE.Mesh(cyl(pestle.r, pestle.r * 1.04, stoneLen, 16), MAT.stoneDark);
    // 杵底落在 y = 1.195 - (hangWood + 0.03) - stoneLen/2 + stoneLen/2 = 0.42，略低于臼口 0.45
    stone.position.y = -hangWood - 0.03;
    stone.castShadow = true; stone.receiveShadow = true;
    pestleG.add(stone);
    const band = new THREE.Mesh(new THREE.TorusGeometry(pestle.r * 1.03, 0.018, 6, 20), MAT.iron);
    band.rotation.x = Math.PI / 2;
    band.position.y = -hangWood + 0.17;
    pestleG.add(band);
    // 提绳
    const rope = new THREE.Mesh(cyl(0.012, 0.012, 0.22, 6), MAT.rope);
    rope.position.y = -hangWood * 0.35;
    pestleG.add(rope);

    // 石臼
    const mG = new THREE.Group();
    mG.position.set(0, 0, pivotZ - beam.L_head);
    g.add(mG);
    const profile = [];
    profile.push(new THREE.Vector2(0.0, 0));
    profile.push(new THREE.Vector2(mortar.outerR * 0.92, 0));
    profile.push(new THREE.Vector2(mortar.outerR, 0.06));
    profile.push(new THREE.Vector2(mortar.outerR, mortar.h - 0.05));
    profile.push(new THREE.Vector2(mortar.outerR - 0.04, mortar.h));
    profile.push(new THREE.Vector2(mortar.innerR, mortar.h));
    profile.push(new THREE.Vector2(mortar.innerR - 0.03, mortar.h - 0.12));
    profile.push(new THREE.Vector2(mortar.innerR - 0.03, 0.10));
    profile.push(new THREE.Vector2(0.0, 0.10));
    const mMesh = new THREE.Mesh(new THREE.LatheGeometry(profile, 24), MAT.stone);
    mMesh.castShadow = true; mMesh.receiveShadow = true;
    mG.add(mMesh);
    // 臼中谷堆
    const grainGeo = new THREE.CircleGeometry(mortar.innerR - 0.05, 24);
    const pos = grainGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      pos.setZ(i, Math.hypot(x, y) * 0.14 + Math.random() * 0.012);
    }
    grainGeo.computeVertexNormals();
    const grain = new THREE.Mesh(grainGeo, MAT.rice);
    grain.rotation.x = -Math.PI / 2;
    grain.position.y = mortar.h - 0.14;
    mG.add(grain);

    return { group: g, beamG, pestleG, mG, grain };
  }

  function rebuildPestles() {
    PESTLE_GROUPS.forEach((p) => root.remove(p.group));
    PESTLE_GROUPS.length = 0;
    const N = sim.p.N;
    const x0 = 1.95, gap = 0.92;
    for (let j = 0; j < N; j++) {
      PESTLE_GROUPS.push(buildPestle(j, x0 + j * gap));
    }
    rebuildShelter();
  }

  /* ================= 碓棚与挂钩 ================= */

  let shelterGroup = null;
  let roofParts = [];
  function rebuildShelter() {
    if (shelterGroup) { root.remove(shelterGroup); shelterGroup.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    shelterGroup = new THREE.Group();
    root.add(shelterGroup);
    roofParts = [];
    const N = sim.p.N;
    const x0 = 1.95, gap = 0.92;
    const xa = x0 - 0.55, xb = x0 + (N - 1) * gap + 0.55;
    const zf = -3.95, zb = -1.05;
    const roofY = 3.00;

    // 立柱
    for (const px of [xa, xb]) {
      for (const pz of [zf, zb]) {
        const post = new THREE.Mesh(cyl(0.09, 0.10, roofY, 10), MAT.woodDark);
        post.position.set(px, roofY / 2, pz);
        post.castShadow = true; post.receiveShadow = true;
        shelterGroup.add(post);
      }
    }
    // 纵向檐梁
    for (const pz of [zf, zb]) {
      const beamM = new THREE.Mesh(box(xb - xa, 0.13, 0.14), MAT.wood);
      beamM.position.set((xa + xb) / 2, roofY, pz);
      beamM.castShadow = true;
      shelterGroup.add(beamM);
    }
    // 屋顶（两坡，脊沿 X 方向）
    const mid = (zf + zb) / 2;
    const halfDepth = (zb - zf) / 2;
    const rise = 0.66;
    const slopeLen = Math.hypot(halfDepth, rise);
    const phi = Math.atan2(rise, halfDepth);
    for (const s of [-1, 1]) {
      const roof = new THREE.Mesh(box(xb - xa + 0.4, 0.06, slopeLen), MAT.tile);
      roof.position.set((xa + xb) / 2, roofY + rise / 2, mid + s * halfDepth / 2);
      roof.rotation.x = s * phi;
      roof.castShadow = true; roof.receiveShadow = true;
      shelterGroup.add(roof);
      roofParts.push(roof);
    }
    // 正脊
    const ridge = new THREE.Mesh(box(xb - xa + 0.5, 0.12, 0.14), MAT.woodDark);
    ridge.position.set((xa + xb) / 2, roofY + rise, mid);
    ridge.castShadow = true;
    shelterGroup.add(ridge);
    roofParts.push(ridge);
    // 挂杵梁 + S 形挂钩（瑶里水碓：每副碓杆配一只悬于屋梁的 S 形木钩，停机时把杵吊起）
    const hangZ = -2.55;
    const hangBeam = new THREE.Mesh(box(xb - xa - 0.4, 0.11, 0.12), MAT.wood);
    hangBeam.position.set((xa + xb) / 2, roofY - 0.55, hangZ);
    hangBeam.castShadow = true;
    shelterGroup.add(hangBeam);
    for (let j = 0; j < N; j++) {
      const hx = x0 + j * gap;
      const hookG = new THREE.Group();
      hookG.position.set(hx, roofY - 0.60, hangZ);
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.016, 6, 16, Math.PI * 1.4), MAT.iron);
      hook.rotation.y = Math.PI / 2;
      hook.position.y = -0.06;
      hookG.add(hook);
      const shaftH = new THREE.Mesh(cyl(0.014, 0.014, 0.12, 6), MAT.iron);
      shaftH.position.y = 0.03;
      hookG.add(shaftH);
      shelterGroup.add(hookG);
    }
  }

  /* ================= 碓轴 V 形支架 ================= */

  const vFrames = new THREE.Group();
  root.add(vFrames);
  for (const vx of [0.62, 3.4]) {
    const g = new THREE.Group();
    g.position.set(vx, 0, 0);
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(cyl(0.07, 0.09, Math.hypot(shaft.y, 0.85), 10), MAT.woodDark);
      leg.position.set(0, shaft.y / 2, sz * 0.42);
      leg.rotation.x = -sz * Math.atan2(0.42, shaft.y);
      leg.castShadow = true; leg.receiveShadow = true;
      g.add(leg);
    }
    const cross = new THREE.Mesh(box(0.16, 0.12, 1.0), MAT.wood);
    cross.position.set(0, shaft.y - 0.22, 0);
    cross.castShadow = true;
    g.add(cross);
    vFrames.add(g);
  }

  /* ================= 水花 ================= */

  const splashCount = 220;
  const splashGeo = new THREE.BufferGeometry();
  const splashPos = new Float32Array(splashCount * 3);
  const splashVel = new Float32Array(splashCount * 3);
  for (let i = 0; i < splashCount; i++) {
    splashPos[i * 3] = (Math.random() - 0.5) * 1.0;
    splashPos[i * 3 + 1] = 0.3 + Math.random() * 0.2;
    splashPos[i * 3 + 2] = (Math.random() - 0.5) * 0.6;
    splashVel[i * 3] = (Math.random() - 0.5) * 0.6;
    splashVel[i * 3 + 1] = 0.6 + Math.random() * 1.4;
    splashVel[i * 3 + 2] = -0.4 - Math.random() * 1.2;
  }
  splashGeo.setAttribute('position', new THREE.BufferAttribute(splashPos, 3));
  const splashMat = new THREE.PointsMaterial({
    color: 0xd7ecef, size: 0.045, transparent: true, opacity: 0.8, depthWrite: false,
  });
  const splash = new THREE.Points(splashGeo, splashMat);
  splash.position.set(0, 0, 0.1);
  root.add(splash);

  /* ================= 谷壳飞溅 ================= */

  const huskCount = 120;
  const huskGeo = new THREE.BufferGeometry();
  const huskPos = new Float32Array(huskCount * 3);
  const huskVel = new Float32Array(huskCount * 3);
  const huskLife = new Float32Array(huskCount);
  for (let i = 0; i < huskCount; i++) { huskLife[i] = -1; huskPos[i * 3 + 1] = -50; }
  huskGeo.setAttribute('position', new THREE.BufferAttribute(huskPos, 3));
  const huskMat = new THREE.PointsMaterial({
    color: 0xd6b262, size: 0.03, transparent: true, opacity: 0.95,
  });
  const husks = new THREE.Points(huskGeo, huskMat);
  root.add(husks);
  let huskCursor = 0;

  /* ================= 剖切 ================= */

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.02);
  const clipEnabled = { value: false };

  /* ================= 热点标记 ================= */

  const hotspots = [];
  const hotspotMat = new THREE.MeshBasicMaterial({
    color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false,
  });
  reg(hotspotMat);
  const hotspotGeo = new THREE.SphereGeometry(0.055, 16, 12);

  function addHotspot(id, pos) {
    const m = new THREE.Mesh(hotspotGeo, hotspotMat);
    m.position.copy(pos);
    m.renderOrder = 999;
    m.userData.hotspot = id;
    root.add(m);
    hotspots.push(m);
    return m;
  }

  addHotspot('flume', new THREE.Vector3(0, 0.72, 1.0));
  addHotspot('wheel', new THREE.Vector3(0.0, 2.25, -0.95));
  addHotspot('shaft', new THREE.Vector3(3.2, 1.55, 0));
  addHotspot('cam', new THREE.Vector3(1.95, 1.55 - 0.5, 0));
  addHotspot('beam', new THREE.Vector3(1.95 + 0.8, 1.20, -0.80));
  addHotspot('pestle', new THREE.Vector3(1.95, 0.6, -3.0));
  addHotspot('mortar', new THREE.Vector3(1.95, 0.36, -3.0));
  addHotspot('pivot', new THREE.Vector3(1.95, 0.6, -0.80));
  addHotspot('shelter', new THREE.Vector3(1.95, 2.45, 0.5));
  addHotspot('grain', new THREE.Vector3(1.95, 0.33, -2.78));

  /* ================= 每帧更新 ================= */

  let splashT = 0;
  const tmpColor = new THREE.Color();

  function setClipping(on, zPos) {
    clipEnabled.value = on;
    clipPlane.constant = zPos;
    for (const m of clipMats) {
      m.clippingPlanes = on ? [clipPlane] : null;
      m.clipShadows = on;
      m.needsUpdate = true;
    }
  }

  function update(dt, derived) {
    // 转子
    rotor.rotation.x = sim.theta;

    // 水位 / 闸板
    const gf = sim.p.gate / 100;
    gateGroup.position.y = gf * 0.42;
    gateBoard.visible = gf > 0.02;
    waterUniforms.uTime.value = sim.time;
    waterUniforms.uFlow.value = Math.min(1, derived.Q / 0.25);
    jetMat.opacity = 0.15 + 0.45 * Math.min(1, derived.Q / 0.2);
    flumeWater.visible = derived.Q > 0.005;

    // 各副碓
    for (let j = 0; j < PESTLE_GROUPS.length; j++) {
      const p = PESTLE_GROUPS[j];
      const st = sim.pestles[j];
      if (!st) continue;
      const beta = Math.asin(Math.min(0.999, (st.height / derived.ratio) / beam.L_tail));
      p.beamG.rotation.x = beta;
      p.pestleG.rotation.x = -beta;   // 杵保持竖直
    }

    // 水花
    splashT += dt;
    if (splashT > 0.016) {
      splashT = 0;
      const sp = splash.geometry.attributes.position.array;
      for (let i = 0; i < splashCount; i++) {
        sp[i * 3] += splashVel[i * 3] * 0.05;
        sp[i * 3 + 1] += splashVel[i * 3 + 1] * 0.05;
        sp[i * 3 + 2] += splashVel[i * 3 + 2] * 0.05;
        splashVel[i * 3 + 1] -= 1.6 * 0.05;
        if (sp[i * 3 + 1] < 0.26) {
          sp[i * 3] = (Math.random() - 0.5) * 1.1;
          sp[i * 3 + 1] = 0.34 + Math.random() * 0.1;
          sp[i * 3 + 2] = (Math.random() - 0.5) * 0.5;
          splashVel[i * 3] = (Math.random() - 0.5) * 0.8;
          splashVel[i * 3 + 1] = 0.5 + Math.random() * 1.6;
          splashVel[i * 3 + 2] = -0.3 - Math.random() * 1.3;
        }
      }
      splash.geometry.attributes.position.needsUpdate = true;
    }

    // 谷壳
    const hp = huskGeo.attributes.position.array;
    let anyHusk = false;
    for (let i = 0; i < huskCount; i++) {
      if (huskLife[i] <= 0) continue;
      anyHusk = true;
      huskLife[i] -= dt;
      hp[i * 3] += huskVel[i * 3] * dt;
      hp[i * 3 + 1] += huskVel[i * 3 + 1] * dt;
      hp[i * 3 + 2] += huskVel[i * 3 + 2] * dt;
      huskVel[i * 3 + 1] -= 7.0 * dt;
      if (huskLife[i] <= 0) hp[i * 3 + 1] = -50;
    }
    if (anyHusk) huskGeo.attributes.position.needsUpdate = true;
  }

  /** 在某副碓的臼口上方炸开一团谷壳。 */
  function burstHusks(pestleIndex) {
    const p = PESTLE_GROUPS[pestleIndex];
    if (!p) return;
    const hp = huskGeo.attributes.position.array;
    const mG = p.mG;
    for (let k = 0; k < 26; k++) {
      const i = huskCursor % huskCount;
      huskCursor++;
      hp[i * 3] = mG.position.x + (Math.random() - 0.5) * 0.3;
      hp[i * 3 + 1] = mortar.h - 0.05;
      hp[i * 3 + 2] = mG.position.z + (Math.random() - 0.5) * 0.3;
      huskVel[i * 3] = (Math.random() - 0.5) * 1.6;
      huskVel[i * 3 + 1] = 1.0 + Math.random() * 2.2;
      huskVel[i * 3 + 2] = (Math.random() - 0.5) * 1.6;
      huskLife[i] = 1.2 + Math.random() * 0.8;
    }
  }

  rebuildPestles();

  function setRoofVisible(v) { roofParts.forEach((m) => { m.visible = v; }); }

  return {
    root, rotor, camGroup, rebuildCams, rebuildPestles, setRoofVisible,
    PESTLE_GROUPS, hotspots, hotspotGeo, hotspotMat,
    setClipping, update, burstHusks,
    get shelter() { return shelterGroup; },
  };
}
