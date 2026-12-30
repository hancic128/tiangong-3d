/**
 * 井盐三维场景
 *
 * 坐标：X 自左向右为工艺链（盐井 → 牛拉盘/卤水缸 → 盐灶 → 盐堆），
 * Y 向上，Z 为横向；井架立在左端，牛拉盘在井架右前方，卤水缸居中，
 * 盐灶在中右，盐堆在最右。
 *
 * 几何自洽：
 *   · 井口、井架、竹筒、绞盘、卤水缸、盐灶、盐堆的位置全部来自 CONST.layout；
 *   · 竹筒容积 bucketL = π·r²·len 与三维筒长、内半径同源；
 *   · 引卤槽的起点由「竹筒举到最高并倾倒时的筒口位置」算出；
 *   · 竹筒每个演示周期升降、倾倒一次；盐堆高度随日盐量缩放。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture,
  box, cyl, makeCanvas,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const Y_AXIS = new THREE.Vector3(0, 1, 0);

/** 把一根「高度为 1」的杆件摆到两点之间。 */
function setBar(mesh, a, b) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(1e-4, dir.length());
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(Y_AXIS, dir.normalize());
  mesh.scale.set(1, len, 1);
}

/** 两点之间的方木/板条。 */
function makeBeam(a, b, w, t, mat) {
  const m = new THREE.Mesh(box(w, 1, t), mat);
  setBar(m, a, b);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 盐灶的砖纹（程序化，局部使用）。 */
function brickTexture() {
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  g.fillStyle = '#b89a7b';
  g.fillRect(0, 0, 256, 256);
  const rowH = 32;
  const brickW = 64;
  for (let r = 0; r < 8; r++) {
    const y = r * rowH;
    const off = (r % 2) * (brickW / 2);
    for (let col = -1; col < 5; col++) {
      const x = col * brickW + off;
      const v = 0.82 + ((r * 5 + col * 11) % 13) / 60;
      g.fillStyle = `rgb(${Math.round(142 * v)},${Math.round(102 * v)},${Math.round(74 * v)})`;
      g.fillRect(x + 2, y + 2, brickW - 4, rowH - 4);
    }
  }
  g.strokeStyle = '#cdb99c';
  g.lineWidth = 2;
  for (let r = 0; r <= 8; r++) {
    g.beginPath();
    g.moveTo(0, r * rowH);
    g.lineTo(256, r * rowH);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 1.4);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const L = CONST.layout;
  const C = CONST;
  const well = L.well;
  const tank = L.tank;
  const stove = L.stove;
  const cap = L.capstan;
  const lift = L.lift;
  const saltL = L.salt;
  const tubeLen = C.tube.len;
  const tubeOuter = C.tube.radius + 0.012;
  const pulleyY = well.derrickH + 0.28;

  /* ================= 材质 ================= */

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texBamboo = woodTexture('#b89a52', '#8a7038');
  const texStone = stoneTexture();
  const texStoneDark = stoneTexture('#77726a', '#4c4842');
  const texGround = groundTexture();
  const texBrick = brickTexture();

  const MAT = {
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    tub: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02, side: THREE.DoubleSide }),
    bamboo: new THREE.MeshStandardMaterial({ map: texBamboo, roughness: 0.8, metalness: 0.02 }),
    bambooDS: new THREE.MeshStandardMaterial({ map: texBamboo, roughness: 0.8, metalness: 0.02, side: THREE.DoubleSide }),
    rope: new THREE.MeshStandardMaterial({ color: 0xb49a6a, roughness: 0.96, metalness: 0 }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.94, metalness: 0 }),
    stoneDS: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.94, metalness: 0, side: THREE.DoubleSide }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStoneDark, roughness: 0.95, metalness: 0 }),
    brick: new THREE.MeshStandardMaterial({ map: texBrick, roughness: 0.95, metalness: 0 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.55, metalness: 0.75 }),
    char: new THREE.MeshStandardMaterial({ color: 0x231b15, roughness: 1 }),
    fire: new THREE.MeshBasicMaterial({ color: 0xff7a2a }),
    ember: new THREE.MeshBasicMaterial({ color: 0xffb04a }),
    steam: new THREE.MeshBasicMaterial({ color: 0xe8e3d2, transparent: true, opacity: 0.15, depthWrite: false }),
    drop: new THREE.MeshStandardMaterial({
      color: 0x9fc4cf, roughness: 0.1, metalness: 0.05, transparent: true, opacity: 0.85,
    }),
    stream: new THREE.MeshStandardMaterial({
      color: 0x8fb7c2, roughness: 0.15, metalness: 0.02, transparent: true, opacity: 0.72, depthWrite: false,
    }),
    brine: new THREE.MeshStandardMaterial({
      color: 0x4f7f8a, roughness: 0.25, metalness: 0.02, transparent: true, opacity: 0.86,
    }),
    salt: new THREE.MeshStandardMaterial({ color: 0xf3f0e7, roughness: 0.96, metalness: 0 }),
    saltBag: new THREE.MeshStandardMaterial({ color: 0xe5decf, roughness: 0.98, metalness: 0 }),
    saltGrain: new THREE.MeshBasicMaterial({ color: 0xfbf8ee }),
    hide: new THREE.MeshStandardMaterial({ color: 0x5b4633, roughness: 0.95, metalness: 0 }),
    horn: new THREE.MeshStandardMaterial({ color: 0xcfc6b0, roughness: 0.8, metalness: 0 }),
    eye: new THREE.MeshBasicMaterial({ color: 0x1a1512 }),
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1.0 }),
    rock: new THREE.MeshStandardMaterial({ map: texStone, color: 0x9b9488, roughness: 0.98 }),
    grass: new THREE.MeshStandardMaterial({ color: 0x6e7a4a, roughness: 1, side: THREE.DoubleSide }),
    hotspot: new THREE.MeshBasicMaterial({ color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false }),
  };

  const clipMats = [];
  const reg = (m) => { if (m && !clipMats.includes(m)) clipMats.push(m); return m; };
  for (const k of [
    'wood', 'woodDark', 'tub', 'bamboo', 'bambooDS', 'rope', 'stone', 'stoneDS', 'stoneDark',
    'brick', 'iron', 'char', 'fire', 'ember', 'stream', 'brine', 'salt', 'saltBag',
    'hide', 'horn', 'eye', 'rock', 'grass',
  ]) reg(MAT[k]);

  /* ================= 地面 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 26), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  root.add(ground);

  /* ================= 盐井：井口、井架、滑轮 ================= */

  // 井口石圈与黑色井口
  {
    const curb = new THREE.Mesh(
      new THREE.CylinderGeometry(well.mouthR, well.mouthR + 0.05, well.curbH, 28, 1, true),
      MAT.stoneDS,
    );
    curb.position.set(well.x, well.curbH / 2, well.z);
    curb.castShadow = true; curb.receiveShadow = true;
    root.add(curb);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(well.mouthR, 0.045, 8, 28), MAT.stone);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(well.x, well.curbH, well.z);
    rim.castShadow = true;
    root.add(rim);

    const hole = new THREE.Mesh(new THREE.CircleGeometry(well.mouthR - 0.03, 28), MAT.char);
    hole.rotation.x = -Math.PI / 2;
    hole.position.set(well.x, well.curbH - 0.015, well.z);
    root.add(hole);
  }

  // 井架
  const derrick = new THREE.Group();
  derrick.position.set(well.x, 0, well.z);
  root.add(derrick);
  {
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (const [sx, sz] of corners) {
      derrick.add(makeBeam(
        new THREE.Vector3(sx * well.baseR, 0.02, sz * well.baseR),
        new THREE.Vector3(sx * well.topR, well.derrickH, sz * well.topR),
        0.1, 0.1, MAT.wood,
      ));
    }
    for (const f of [0.32, 0.62, 0.9]) {
      const half = well.baseR + (well.topR - well.baseR) * f;
      const y = well.derrickH * f;
      for (const sz of [-1, 1]) {
        derrick.add(makeBeam(
          new THREE.Vector3(-half, y, sz * half),
          new THREE.Vector3(half, y, sz * half),
          0.07, 0.07, MAT.woodDark,
        ));
      }
      for (const sx of [-1, 1]) {
        derrick.add(makeBeam(
          new THREE.Vector3(sx * half, y, -half),
          new THREE.Vector3(sx * half, y, half),
          0.07, 0.07, MAT.woodDark,
        ));
      }
    }
    // 顶部横梁
    const topHalf = well.topR;
    for (const sz of [-1, 1]) {
      derrick.add(makeBeam(
        new THREE.Vector3(-topHalf, well.derrickH, sz * topHalf),
        new THREE.Vector3(topHalf, well.derrickH, sz * topHalf),
        0.08, 0.08, MAT.woodDark,
      ));
    }
    for (const sx of [-1, 1]) {
      derrick.add(makeBeam(
        new THREE.Vector3(sx * topHalf, well.derrickH, -topHalf),
        new THREE.Vector3(sx * topHalf, well.derrickH, topHalf),
        0.08, 0.08, MAT.woodDark,
      ));
    }
    // 顶部中间横梁与滑轮支座
    derrick.add(makeBeam(
      new THREE.Vector3(0, well.derrickH, -topHalf),
      new THREE.Vector3(0, well.derrickH, topHalf),
      0.08, 0.08, MAT.woodDark,
    ));
    for (const sz of [-1, 1]) {
      const postTop = pulleyY + 0.14;
      derrick.add(makeBeam(
        new THREE.Vector3(0, well.derrickH, sz * 0.34),
        new THREE.Vector3(0, postTop, sz * 0.34),
        0.07, 0.07, MAT.woodDark,
      ));
    }
    derrick.add(makeBeam(
      new THREE.Vector3(0, pulleyY + 0.08, -0.42),
      new THREE.Vector3(0, pulleyY + 0.08, 0.42),
      0.07, 0.07, MAT.woodDark,
    ));

    // 斜撑：两侧各一根，把视觉上的「高架」撑起来
    for (const sx of [-1, 1]) {
      derrick.add(makeBeam(
        new THREE.Vector3(sx * well.baseR, 0.18, -well.baseR),
        new THREE.Vector3(sx * 0.72, well.derrickH * 0.46, -0.7),
        0.055, 0.055, MAT.woodDark,
      ));
    }
  }

  // 滑轮
  const pulleyG = new THREE.Group();
  pulleyG.position.set(well.x, pulleyY, well.z);
  root.add(pulleyG);
  {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.04, 8, 30), MAT.wood);
    rim.castShadow = true; rim.receiveShadow = true;
    pulleyG.add(rim);
    const hub = new THREE.Mesh(cyl(0.075, 0.075, 0.14, 12), MAT.iron);
    hub.rotation.x = Math.PI / 2;
    pulleyG.add(hub);
    for (let i = 0; i < 2; i++) {
      const sp = new THREE.Mesh(box(0.5, 0.035, 0.05), MAT.woodDark);
      sp.rotation.z = i * Math.PI / 2;
      sp.castShadow = true;
      pulleyG.add(sp);
    }
    const axle = new THREE.Mesh(cyl(0.04, 0.04, 0.92, 10), MAT.iron);
    axle.rotation.x = Math.PI / 2;
    axle.position.set(well.x, pulleyY, well.z);
    axle.castShadow = true;
    root.add(axle);
  }

  /* ================= 竹筒与长绳 ================= */

  const tubeG = new THREE.Group();
  tubeG.position.set(well.x, lift.yLow, well.z);
  root.add(tubeG);
  let tubeWater;
  {
    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(tubeOuter, tubeOuter, tubeLen, 18, 1, true),
      MAT.bambooDS,
    );
    shell.castShadow = true; shell.receiveShadow = true;
    tubeG.add(shell);

    const bottom = new THREE.Mesh(cyl(tubeOuter, tubeOuter, 0.035, 18), MAT.bamboo);
    bottom.position.y = -tubeLen / 2;
    bottom.castShadow = true;
    tubeG.add(bottom);

    const topRim = new THREE.Mesh(new THREE.TorusGeometry(tubeOuter, 0.013, 6, 22), MAT.bamboo);
    topRim.rotation.x = Math.PI / 2;
    topRim.position.y = tubeLen / 2;
    tubeG.add(topRim);

    for (const yy of [-0.42, 0.2, 0.62]) {
      const node = new THREE.Mesh(new THREE.TorusGeometry(tubeOuter + 0.004, 0.011, 6, 20), MAT.bamboo);
      node.rotation.x = Math.PI / 2;
      node.position.y = yy;
      tubeG.add(node);
    }

    // 消息（单向阀）的示意：筒底上方一圈铁箍与深色阀片
    const valveBand = new THREE.Mesh(new THREE.TorusGeometry(tubeOuter + 0.004, 0.012, 6, 20), MAT.iron);
    valveBand.rotation.x = Math.PI / 2;
    valveBand.position.y = -tubeLen / 2 + 0.24;
    tubeG.add(valveBand);

    tubeWater = new THREE.Mesh(new THREE.CircleGeometry(C.tube.radius * 0.92, 18), MAT.brine);
    tubeWater.rotation.x = -Math.PI / 2;
    tubeWater.position.y = tubeLen / 2 - 0.12;
    tubeG.add(tubeWater);
  }

  const ropeGeo = cyl(0.016, 0.016, 1, 6);
  const tubeRope = new THREE.Mesh(ropeGeo, MAT.rope);
  tubeRope.castShadow = true;
  root.add(tubeRope);
  const driveRope = new THREE.Mesh(ropeGeo, MAT.rope);
  setBar(
    driveRope,
    new THREE.Vector3(well.x, pulleyY, well.z),
    new THREE.Vector3(cap.x, cap.drumY + cap.drumH / 2, cap.z),
  );
  driveRope.castShadow = true;
  root.add(driveRope);

  // 倾倒时的卤水流（每帧按筒口位置更新）
  const streamMesh = new THREE.Mesh(cyl(0.028, 0.028, 1, 8), MAT.stream);
  streamMesh.visible = false;
  root.add(streamMesh);

  /* ================= 引卤槽 ================= */

  {
    const a = new THREE.Vector3(...L.trough.from);
    const b = new THREE.Vector3(...L.trough.to);
    const pipe = new THREE.Mesh(cyl(L.trough.radius, L.trough.radius, 1, 10), MAT.bamboo);
    setBar(pipe, a, b);
    pipe.castShadow = true; pipe.receiveShadow = true;
    root.add(pipe);

    // 槽的两根支撑
    for (const t of [0.32, 0.7]) {
      const p = a.clone().lerp(b, t);
      const post = makeBeam(
        new THREE.Vector3(p.x, 0, p.z),
        new THREE.Vector3(p.x, p.y - 0.06, p.z),
        0.055, 0.055, MAT.woodDark,
      );
      root.add(post);
    }
  }

  /* ================= 卤水缸 ================= */

  let tankWaterMesh;
  {
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(tank.r, tank.r + 0.05, tank.h, 28, 1, true),
      MAT.tub,
    );
    wall.position.set(tank.x, tank.h / 2, tank.z);
    wall.castShadow = true; wall.receiveShadow = true;
    root.add(wall);

    const bottom = new THREE.Mesh(cyl(tank.r + 0.02, tank.r + 0.02, 0.06, 28), MAT.woodDark);
    bottom.position.set(tank.x, 0.05, tank.z);
    bottom.castShadow = true; bottom.receiveShadow = true;
    root.add(bottom);

    for (let i = 0; i < 2; i++) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(tank.r + 0.01, 0.022, 6, 30), MAT.iron);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.set(tank.x, tank.h * (0.28 + i * 0.44), tank.z);
      root.add(hoop);
    }

    tankWaterMesh = new THREE.Mesh(new THREE.CircleGeometry(tank.r - 0.06, 28), MAT.brine);
    tankWaterMesh.rotation.x = -Math.PI / 2;
    tankWaterMesh.position.set(tank.x, tank.waterY, tank.z);
    root.add(tankWaterMesh);
  }

  /* ================= 牛拉盘 ================= */

  const capRotor = new THREE.Group();
  capRotor.position.set(cap.x, 0, cap.z);
  root.add(capRotor);
  const oxLegs = [];
  {
    const base = new THREE.Mesh(cyl(0.4, 0.45, 0.12, 20), MAT.stone);
    base.position.set(cap.x, 0.06, cap.z);
    base.castShadow = true; base.receiveShadow = true;
    root.add(base);

    const post = new THREE.Mesh(cyl(cap.postR, cap.postR * 1.12, cap.postH, 12), MAT.woodDark);
    post.position.set(cap.x, cap.postH / 2, cap.z);
    post.castShadow = true; post.receiveShadow = true;
    root.add(post);

    const drum = new THREE.Mesh(cyl(cap.drumR, cap.drumR, cap.drumH, 22), MAT.wood);
    drum.position.y = cap.drumY;
    drum.castShadow = true; drum.receiveShadow = true;
    capRotor.add(drum);

    for (let i = 0; i < 3; i++) {
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(cap.drumR + 0.01, 0.016, 6, 26), MAT.rope);
      wrap.rotation.x = Math.PI / 2;
      wrap.position.y = cap.drumY - 0.2 + i * 0.12;
      capRotor.add(wrap);
    }

    // 「盘」：牛拉的横杆
    const beam = new THREE.Mesh(box(cap.armR + 0.16, 0.1, 0.12), MAT.woodDark);
    beam.position.set((cap.armR + 0.16) / 2, cap.beamY, 0);
    beam.castShadow = true; beam.receiveShadow = true;
    capRotor.add(beam);

    // 牛：绕盘走圈。局部 +Z 为头，故整体转 180° 让它朝行进方向。
    const oxG = new THREE.Group();
    oxG.position.set(cap.armR, 0, 0);
    oxG.rotation.y = Math.PI;
    capRotor.add(oxG);

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 12), MAT.hide);
    body.position.set(0, 0.85, 0);
    body.scale.set(0.78, 0.7, 1.35);
    body.castShadow = true; body.receiveShadow = true;
    oxG.add(body);

    const neck = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), MAT.hide);
    neck.position.set(0, 1.05, 0.55);
    neck.scale.set(0.65, 1.1, 0.8);
    neck.castShadow = true;
    oxG.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 10), MAT.hide);
    head.position.set(0, 1.02, 0.88);
    head.scale.set(0.75, 0.8, 1.2);
    head.castShadow = true;
    oxG.add(head);

    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 5), MAT.hide);
      ear.position.set(sx * 0.2, 1.15, 0.78);
      ear.rotation.z = sx * -0.5;
      oxG.add(ear);

      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.3, 6), MAT.horn);
      horn.position.set(sx * 0.14, 1.3, 0.7);
      horn.rotation.z = sx * 0.5;
      horn.rotation.x = -0.35;
      horn.castShadow = true;
      oxG.add(horn);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), MAT.eye);
      eye.position.set(sx * 0.13, 1.07, 1.0);
      oxG.add(eye);
    }

    // 牛轭
    const yoke = new THREE.Mesh(box(0.9, 0.08, 0.12), MAT.woodDark);
    yoke.position.set(0, 1.18, 0.42);
    yoke.castShadow = true;
    oxG.add(yoke);

    // 四条腿：以髋为轴的组，便于摆动
    const legPos = [
      [-0.24, 0.55, 0.45], [0.24, 0.55, 0.45],
      [-0.24, 0.55, -0.45], [0.24, 0.55, -0.45],
    ];
    const legGeo = cyl(0.055, 0.05, 0.52, 8);
    for (let i = 0; i < legPos.length; i++) {
      const [lx, ly, lz] = legPos[i];
      const leg = new THREE.Group();
      leg.position.set(lx, ly, lz);
      leg.userData.phase = i < 2 ? 0 : Math.PI;
      const bone = new THREE.Mesh(legGeo, MAT.hide);
      bone.position.y = -0.26;
      bone.castShadow = true;
      leg.add(bone);
      const hoof = new THREE.Mesh(cyl(0.065, 0.07, 0.08, 8), MAT.char);
      hoof.position.y = -0.54;
      leg.add(hoof);
      oxG.add(leg);
      oxLegs.push(leg);
    }

    // 尾巴
    const tail = new THREE.Mesh(cyl(0.025, 0.018, 0.55, 6), MAT.hide);
    tail.position.set(0, 0.72, -0.78);
    tail.rotation.x = 0.35;
    tail.castShadow = true;
    oxG.add(tail);
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), MAT.hide);
    tuft.position.set(0, 0.45, -0.87);
    oxG.add(tuft);

    // 牛轭与横杆之间的挽绳/套杆
    const harness = new THREE.Mesh(cyl(0.018, 0.018, 1, 6), MAT.rope);
    setBar(
      harness,
      new THREE.Vector3(cap.armR, cap.beamY - 0.02, 0),
      new THREE.Vector3(cap.armR, 1.18, -0.42),
    );
    capRotor.add(harness);
  }

  /* ================= 盐灶与中釜 ================= */

  const flames = [];
  let fireLight;
  let potBrineMesh;
  {
    // 石基
    const plinth = new THREE.Mesh(box(stove.w + 0.22, 0.16, stove.d + 0.22), MAT.stone);
    plinth.position.set(stove.x, 0.08, stove.z);
    plinth.castShadow = true; plinth.receiveShadow = true;
    root.add(plinth);

    // 砖砌灶身
    const bodyH = stove.hearthH - 0.16;
    const body = new THREE.Mesh(box(stove.w, bodyH, stove.d), MAT.brick);
    body.position.set(stove.x, 0.16 + bodyH / 2, stove.z);
    body.castShadow = true; body.receiveShadow = true;
    root.add(body);

    // 前脸火口
    const mouthY = 0.43;
    const fireMouth = new THREE.Mesh(box(0.74, 0.34, 0.045), MAT.char);
    fireMouth.position.set(stove.x, mouthY, stove.z + stove.d / 2 + 0.02);
    root.add(fireMouth);

    const ember = new THREE.Mesh(box(0.58, 0.1, 0.03), MAT.ember);
    ember.position.set(stove.x, mouthY - 0.11, stove.z + stove.d / 2 + 0.055);
    root.add(ember);

    // 中釜（旋转体）
    const profile = [
      [0.0, 0.0], [0.24, 0.012], [0.48, 0.075], [0.62, 0.17],
      [0.68, 0.28], [0.68, 0.36],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const pot = new THREE.Mesh(
      new THREE.LatheGeometry(profile, 32),
      new THREE.MeshStandardMaterial({
        color: 0x3a3a3e, roughness: 0.55, metalness: 0.75, side: THREE.DoubleSide,
      }),
    );
    pot.position.set(stove.x, stove.hearthH, stove.z);
    pot.castShadow = true; pot.receiveShadow = true;
    root.add(pot);
    reg(pot.material);

    const potRim = new THREE.Mesh(new THREE.TorusGeometry(stove.potR, 0.035, 8, 34), MAT.iron);
    potRim.rotation.x = Math.PI / 2;
    potRim.position.set(stove.x, stove.hearthH + stove.potDepth, stove.z);
    potRim.castShadow = true;
    root.add(potRim);

    // 釜中卤水（沸腾时会轻微起伏）
    potBrineMesh = new THREE.Mesh(new THREE.CircleGeometry(0.6, 32), MAT.brine);
    potBrineMesh.rotation.x = -Math.PI / 2;
    potBrineMesh.position.set(stove.x, stove.brineY, stove.z);
    root.add(potBrineMesh);

    // 灶口火焰
    const flameGeo = new THREE.ConeGeometry(0.08, 0.34, 6);
    for (let i = 0; i < 5; i++) {
      const f = new THREE.Mesh(flameGeo, MAT.fire);
      f.position.set(stove.x + (i - 2) * 0.14, mouthY - 0.02, stove.z + stove.d / 2 + 0.12);
      f.userData.baseY = f.position.y;
      f.userData.phase = i * 1.7;
      root.add(f);
      flames.push(f);
    }

    fireLight = new THREE.PointLight(0xff8a3c, 1.4, 6.5, 2);
    fireLight.position.set(stove.x, 0.55, stove.z + stove.d / 2 + 0.55);
    root.add(fireLight);
  }

  /* ================= 柴垛 ================= */

  {
    const logs = [];
    const rnd = seeded(2024);
    const logGeo = cyl(0.075, 0.085, 0.85, 9);
    for (let i = 0; i < 9; i++) {
      const row = Math.floor(i / 3);
      const col = i % 3;
      const m = new THREE.Mesh(logGeo, MAT.wood);
      m.rotation.z = Math.PI / 2;
      m.rotation.y = 0.12 * (rnd() - 0.5);
      m.position.set(
        L.woodpile.x - 0.42 + col * 0.43,
        0.09 + row * 0.16,
        L.woodpile.z + (rnd() - 0.5) * 0.18,
      );
      m.castShadow = true; m.receiveShadow = true;
      root.add(m);
      logs.push(m);
    }
  }

  /* ================= 盐堆、盐袋与盐粒 ================= */

  const saltPile = new THREE.Group();
  saltPile.position.set(saltL.x, 0, saltL.z);
  root.add(saltPile);
  {
    const mound = new THREE.Mesh(
      new THREE.ConeGeometry(saltL.pileR, saltL.pileH, 24, 3),
      MAT.salt,
    );
    mound.position.y = saltL.pileH / 2;
    mound.castShadow = true; mound.receiveShadow = true;
    saltPile.add(mound);

    const mound2 = new THREE.Mesh(new THREE.ConeGeometry(saltL.pileR * 0.48, saltL.pileH * 0.55, 18, 2), MAT.salt);
    mound2.position.set(0.38, saltL.pileH * 0.28, 0.2);
    mound2.castShadow = true;
    saltPile.add(mound2);

    // 几块盐晶
    const rnd = seeded(77);
    for (let i = 0; i < 8; i++) {
      const c = new THREE.Mesh(new THREE.IcosahedronGeometry(0.055 + rnd() * 0.035, 0), MAT.salt);
      const a = rnd() * TAU;
      const r = saltL.pileR * (0.35 + rnd() * 0.65);
      c.position.set(Math.cos(a) * r, 0.06 + rnd() * 0.05, Math.sin(a) * r * 0.8);
      c.rotation.set(rnd(), rnd() * TAU, rnd());
      root.add(c);
    }
  }

  // 盐袋
  {
    const rnd = seeded(314);
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 8), MAT.saltBag);
      body.scale.set(1.0, 0.62, 1.35);
      body.castShadow = true; body.receiveShadow = true;
      g.add(body);
      const neck = new THREE.Mesh(cyl(0.06, 0.09, 0.16, 8), MAT.saltBag);
      neck.position.set(0, 0.16, 0.24);
      neck.rotation.x = 0.4;
      neck.castShadow = true;
      g.add(neck);
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 5, 12), MAT.rope);
      tie.position.set(0, 0.24, 0.3);
      tie.rotation.x = 0.4;
      g.add(tie);
      g.position.set(
        saltL.x - 1.0 + (i % 3) * 0.5 + (rnd() - 0.5) * 0.12,
        0.16,
        saltL.z + 0.8 + Math.floor(i / 3) * 0.45,
      );
      g.rotation.y = (rnd() - 0.5) * 0.8;
      root.add(g);
    }
  }

  /* ================= 粒子：蒸汽、卤水滴、盐粒 ================= */

  const steamParticles = [];
  {
    const geo = new THREE.SphereGeometry(0.17, 8, 6);
    const rnd = seeded(63);
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(geo, MAT.steam);
      m.userData.phase = i / 16;
      m.userData.baseX = stove.x + (rnd() - 0.5) * 0.85;
      m.userData.baseZ = stove.z + (rnd() - 0.5) * 0.8;
      m.position.set(m.userData.baseX, stove.brineY + 0.1, m.userData.baseZ);
      root.add(m);
      steamParticles.push(m);
    }
  }

  const brineDrops = [];
  {
    const geo = new THREE.SphereGeometry(0.028, 7, 5);
    const rnd = seeded(81);
    const end = new THREE.Vector3(...L.trough.to);
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(geo, MAT.drop);
      m.userData.phase = i / 10;
      m.userData.x = end.x + (rnd() - 0.5) * 0.18;
      m.userData.z = end.z + (rnd() - 0.5) * 0.16;
      m.userData.y0 = end.y - 0.02;
      root.add(m);
      brineDrops.push(m);
    }
  }

  const saltGrains = [];
  {
    const geo = new THREE.SphereGeometry(0.02, 6, 4);
    const rnd = seeded(177);
    for (let i = 0; i < 22; i++) {
      const m = new THREE.Mesh(geo, MAT.saltGrain);
      m.userData.phase = i / 22;
      m.userData.x = saltL.x + (rnd() - 0.5) * saltL.pileR * 1.5;
      m.userData.z = saltL.z + (rnd() - 0.5) * saltL.pileR * 1.2;
      m.userData.y0 = 1.0 + rnd() * 0.25;
      root.add(m);
      saltGrains.push(m);
    }
  }

  /* ================= 环境：石块与草 ================= */

  {
    const rnd = seeded(2025);
    const rockGeo = new THREE.IcosahedronGeometry(0.22, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, MAT.rock, 54);
    const grassGeo = new THREE.ConeGeometry(0.045, 0.28, 4);
    const grass = new THREE.InstancedMesh(grassGeo, MAT.grass, 110);
    rocks.castShadow = true; rocks.receiveShadow = true;

    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const blocked = (x, z) => (x > -5.5 && x < 6.2 && z > -2.6 && z < 4.0);
    for (let i = 0; i < 54; i++) {
      let x, z;
      do { x = -9 + rnd() * 18; z = -5 + rnd() * 11; } while (blocked(x, z));
      const s = 0.35 + rnd() * 0.85;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3); q.setFromEuler(e);
      v.set(x, s * 0.08, z); sc.set(s, s * (0.5 + rnd() * 0.5), s);
      m4.compose(v, q, sc);
      rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    root.add(rocks);

    for (let i = 0; i < 110; i++) {
      let x, z;
      do { x = -9 + rnd() * 18; z = -5 + rnd() * 11; } while (blocked(x, z));
      m4.makeTranslation(x, 0.14, z);
      grass.setMatrixAt(i, m4);
    }
    grass.instanceMatrix.needsUpdate = true;
    root.add(grass);
  }

  /* ================= 铁锥（顿钻工具） ================= */

  {
    const g = new THREE.Group();
    g.position.set(L.chisel.x, 0, L.chisel.z);
    const shaft = new THREE.Mesh(cyl(0.035, 0.045, 1.85, 9), MAT.bamboo);
    shaft.position.y = 1.22;
    shaft.rotation.z = 0.12;
    shaft.castShadow = true;
    g.add(shaft);

    const bit = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.32, 8), MAT.iron);
    bit.position.set(-0.12, 0.18, 0);
    bit.rotation.z = 0.12;
    bit.castShadow = true;
    g.add(bit);

    for (const yy of [0.55, 0.9, 1.4]) {
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.013, 5, 12), MAT.rope);
      wrap.rotation.x = Math.PI / 2;
      wrap.position.set(-0.035 * (yy - 1.2) / 0.6, yy, 0);
      g.add(wrap);
    }

    const peg = new THREE.Mesh(cyl(0.03, 0.03, 0.55, 6), MAT.woodDark);
    peg.position.set(0, 2.15, 0);
    peg.rotation.z = Math.PI / 2;
    g.add(peg);
    g.rotation.y = 0.35;
    root.add(g);
  }

  /* ================= 热点 ================= */

  const hotspotGeo = new THREE.SphereGeometry(0.07, 16, 12);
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
    well: addHotspot('well', well.x - 0.42, 0.58, well.z + 0.26),
    drill: addHotspot('drill', L.chisel.x, 1.4, L.chisel.z),
    derrick: addHotspot('derrick', well.x + 0.1, well.derrickH - 0.35, well.z + 0.35),
    capstan: addHotspot('capstan', cap.x, cap.beamY + 0.3, cap.z),
    tube: addHotspot('tube', well.x + 0.3, lift.yLow + 0.3, well.z + 0.3),
    trough: addHotspot('trough',
      (L.trough.from[0] + L.trough.to[0]) / 2,
      (L.trough.from[1] + L.trough.to[1]) / 2 + 0.18,
      (L.trough.from[2] + L.trough.to[2]) / 2),
    vat: addHotspot('vat', tank.x, tank.h + 0.28, tank.z),
    stove: addHotspot('stove', stove.x, stove.hearthH + 0.75, stove.z),
    salt: addHotspot('salt', saltL.x, saltL.pileH + 0.35, saltL.z),
  };

  /* ================= 剖切（沿 z 切掉靠近镜头的一侧） ================= */

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.4);
  function setClipping(on, zPos) {
    clipPlane.constant = zPos;
    for (const m of clipMats) {
      m.clippingPlanes = on ? [clipPlane] : null;
      m.clipShadows = on;
      m.needsUpdate = true;
    }
  }

  /* ================= 阴影 ================= */

  root.traverse((o) => {
    if (o.isMesh && o !== ground && o.material && !o.material.transparent) {
      o.receiveShadow = true;
      if (o.material !== MAT.hotspot && o.material !== MAT.fire && o.material !== MAT.ember) {
        o.castShadow = true;
      }
    }
    if (o.isInstancedMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  ground.castShadow = false;

  /* ================= 每帧更新 ================= */

  const pulleyPos = new THREE.Vector3(well.x, pulleyY, well.z);
  const troughStart = new THREE.Vector3(...L.trough.from);
  const tubeAttachLocal = new THREE.Vector3(0, tubeLen / 2 - 0.2, 0);
  const tubeMouthLocal = new THREE.Vector3(0, tubeLen / 2, 0);

  function update(dt, d) {
    const time = sim.time;
    const fireOn = !!sim.p.fire;
    const heat = clamp(Number(sim.p.heat) || 0, 0, 100);
    const heatK = heat / 100;
    const brineFlow = (d.brinePerDay || 0) > 1e-9;
    const steamOn = fireOn && (d.boiledPerDay || 0) > 1e-9;

    // 水面：轻微的起伏，代替流动水面着色器（保证剖切时水面的材质也能被切到）
    tankWaterMesh.position.y = tank.waterY + Math.sin(time * 0.8) * 0.006;
    potBrineMesh.position.y = stove.brineY + (fireOn ? Math.sin(time * 3.4) * 0.006 : 0);

    // 灶火
    fireLight.intensity = fireOn ? (0.7 + 2.2 * heatK + 0.25 * Math.sin(time * 8)) : 0;
    for (let i = 0; i < flames.length; i++) {
      const f = flames[i];
      f.visible = fireOn;
      if (fireOn) {
        const big = 0.65 + 0.85 * heatK;
        const k = big * (0.78 + 0.3 * Math.abs(Math.sin(time * 5.5 + f.userData.phase)));
        f.scale.y = k;
        f.position.y = f.userData.baseY + 0.03 * Math.sin(time * 7 + i);
      }
    }

    // 蒸汽
    for (const m of steamParticles) {
      m.visible = steamOn;
      if (steamOn) {
        const t = (time * 0.22 + m.userData.phase) % 1;
        m.position.set(
          m.userData.baseX + Math.sin(t * 7 + m.userData.phase * 20) * 0.16,
          stove.brineY + 0.1 + t * 1.35,
          m.userData.baseZ + Math.cos(t * 5 + m.userData.phase * 14) * 0.13,
        );
        const s = 0.5 + t * 1.1;
        m.scale.set(s, s, s);
      }
    }

    // 竹筒：升—倾—降
    const phase = (sim.theta / TAU) % 1;
    const rise = smooth(0.02, 0.40, phase) * (1 - smooth(0.72, 0.98, phase));
    const pour = smooth(0.44, 0.52, phase) * (1 - smooth(0.58, 0.68, phase));
    const tubeY = lift.yLow + (lift.yHigh - lift.yLow) * rise;
    tubeG.position.set(well.x, tubeY, well.z);
    tubeG.rotation.z = -lift.pourTilt * pour;

    const attach = tubeAttachLocal.clone().applyEuler(tubeG.rotation).add(tubeG.position);
    const mouth = tubeMouthLocal.clone().applyEuler(tubeG.rotation).add(tubeG.position);
    setBar(tubeRope, pulleyPos, attach);
    tubeWater.visible = brineFlow && pour < 0.12 && rise > 0.03;

    // 竹筒倾倒 → 引卤槽
    streamMesh.visible = brineFlow && pour > 0.24;
    if (streamMesh.visible) {
      setBar(streamMesh, mouth, troughStart);
    }

    // 滑轮随绳长转动
    pulleyG.rotation.z = -rise * ((lift.yHigh - lift.yLow) / 0.26);

    // 牛拉盘与牛
    capRotor.rotation.y = sim.theta;
    for (const leg of oxLegs) {
      leg.rotation.x = Math.sin(time * 5.2 + leg.userData.phase) * 0.26;
    }

    // 卤水滴：从引卤槽末端落入缸中
    const endY = L.trough.to[1] - 0.02;
    for (const m of brineDrops) {
      m.visible = brineFlow;
      if (brineFlow) {
        const t = (time * 0.9 + m.userData.phase) % 1;
        m.position.set(
          m.userData.x,
          endY - t * (endY - tank.waterY),
          m.userData.z,
        );
      }
    }

    // 盐堆高度随日盐量缩放（E 级示意）
    const pileK = clamp((d.saltPerDay || 0) / saltL.refKg, 0.18, 1.6);
    saltPile.scale.y = pileK;

    // 盐粒：从盐堆上方缓缓落下，循环
    const pileTop = saltL.pileH * pileK;
    const saltOn = (d.saltPerDay || 0) > 1e-9;
    for (const m of saltGrains) {
      m.visible = saltOn;
      if (saltOn) {
        const t = (time * 0.32 + m.userData.phase) % 1;
        m.position.set(
          m.userData.x,
          pileTop + m.userData.y0 * (1 - t) + 0.05,
          m.userData.z,
        );
      }
    }

    // 热点随竹筒移动
    hs.tube.position.set(
      tubeG.position.x + 0.32,
      tubeG.position.y + 0.15,
      tubeG.position.z + 0.32,
    );
  }

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam(id) {
      // update() 每帧读取 sim.p 与 derive 结果；这里只处理需要在参数切换瞬间
      // 立刻反映的开关，其余交给下一帧。
      if (id === 'fire') {
        const on = !!sim.p.fire;
        for (const f of flames) f.visible = on;
        if (!on) fireLight.intensity = 0;
        for (const m of steamParticles) m.visible = on;
      }
    },
  };
}
