/**
 * 龙骨水车三维场景
 *
 * 坐标：X 沿车槽方向（池在 −X，田在 +X），Y 向上，Z 为槽的横向。
 * 车槽以角度 α = atan2(rise, horizontal) 斜架；链轮轴沿 Z。
 *
 * 几何自洽（全部从 data.js 的 CONST 推出）：
 *   outletY / inletTopY = outletY − rise / outletX
 *   HORIZ = √(len² − rise²)
 *   lowerCenter = 槽顶入水点 + R_sprocket·(sinα, −cosα)   （链轮中心在槽顶下方）
 *   outlet（上端链轮）中心 = lowerCenter + len·(cosα, sinα)
 *   提升高度 H 由池面标高决定：池面 y = outletY − H（H 由滑杆给出）。
 *   田面在 outletY 下方 0.6 m；链板把水提到 outletY 后从侧口落入田里。
 *
 * 动力端：
 *   人力：链轮轴外伸到 z=−0.4，经皮带带动踏轮（E，复原示意）
 *   牛力：链轮轴外伸到 z=+0.65，经小齿轮带动水平牛盘，牛绕盘行走（E，复原示意）
 *   切换由 PARAM_DEFS 的 ox 开关驱动，只影响驱动部件显隐与读数，不改链路物理。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture, makeWater, makeCanvas,
  box, cyl, radialBar,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const C = CONST;
  const T = C.trough;
  const G = C.geom;

  /* ---------- 从 CONST 推出几何 ---------- */
  const L = T.len;
  const RISE = G.rise;
  const OUTLET_X = G.outletX;
  const OUTLET_Y = G.outletY;
  const FIELD_Y = G.fieldY;
  const HORIZ = Math.sqrt(L * L - RISE * RISE);
  const ALPHA = Math.atan2(RISE, HORIZ);
  const COS = Math.cos(ALPHA);
  const SIN = Math.sin(ALPHA);
  const RS = T.sprocketR;
  const BH = T.boardHeight;
  const TW = T.width;
  const INLET_TOP_Y = OUTLET_Y - RISE;

  // 槽顶（龙骨板中心线）入水端、上端
  const TOP_LOWER = { x: OUTLET_X - HORIZ, y: INLET_TOP_Y };
  const TOP_UPPER = { x: OUTLET_X, y: OUTLET_Y };
  // 链轮中心比槽顶低 R_s，并在法线方向偏离；这里取法线 n = (−sinα, cosα)
  const LOWER_CENTER = {
    x: TOP_LOWER.x + RS * SIN,
    y: TOP_LOWER.y - RS * COS,
  };
  const UPPER_CENTER = {
    x: LOWER_CENTER.x + L * COS,
    y: LOWER_CENTER.y + L * SIN,
  };
  const Y_BOTTOM = RS - BH / 2;              // 槽底（局部 y）
  const TROUGH_X0 = 0.18;
  const TROUGH_X1 = L - 0.25;
  const TROUGH_CX = (TROUGH_X0 + TROUGH_X1) / 2;
  const TROUGH_LEN = TROUGH_X1 - TROUGH_X0;

  const TREAD = G.humanDrive;
  const OX = G.oxDrive;

  /* ---------- 贴图与材质 ---------- */
  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texWoodLight = woodTexture('#b08048', '#7a5630');
  const texStone = stoneTexture();
  const texGround = groundTexture();

  const MAT = {};
  MAT.wood = new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 });
  MAT.woodDark = new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 });
  MAT.board = new THREE.MeshStandardMaterial({ map: texWoodLight, roughness: 0.82, metalness: 0.02 });
  MAT.iron = new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.55, metalness: 0.75 });
  MAT.chain = new THREE.MeshStandardMaterial({ color: 0x2f2a24, roughness: 0.65, metalness: 0.45 });
  MAT.belt = new THREE.MeshStandardMaterial({ color: 0x4a3520, roughness: 0.92, metalness: 0.0 });
  MAT.rope = new THREE.MeshStandardMaterial({ color: 0x8a7448, roughness: 0.95 });
  MAT.cloth = new THREE.MeshStandardMaterial({ color: 0x536d7a, roughness: 0.95 });
  MAT.skin = new THREE.MeshStandardMaterial({ color: 0xd3a983, roughness: 0.9 });
  MAT.cow = new THREE.MeshStandardMaterial({ color: 0xc2a37a, roughness: 0.95 });
  MAT.cowDark = new THREE.MeshStandardMaterial({ color: 0x5a442e, roughness: 0.95 });
  MAT.horn = new THREE.MeshStandardMaterial({ color: 0xe0d3b4, roughness: 0.8 });
  MAT.stone = new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.94, metalness: 0 });
  MAT.stoneDark = new THREE.MeshStandardMaterial({ map: texStone, color: 0xb6b1a6, roughness: 0.95 });
  MAT.envStone = new THREE.MeshStandardMaterial({ map: texStone, color: 0x9d968a, roughness: 0.97 });
  MAT.ground = new THREE.MeshStandardMaterial({ map: texGround, color: 0x98a07c, roughness: 1.0 });
  MAT.yard = new THREE.MeshStandardMaterial({ map: texGround, color: 0xb8a888, roughness: 1.0 });
  MAT.field = new THREE.MeshStandardMaterial({ color: 0x5f7a3c, roughness: 1.0 });
  MAT.crop = new THREE.MeshStandardMaterial({ color: 0x7a9a45, roughness: 1.0 });
  MAT.waterFall = new THREE.MeshStandardMaterial({
    color: 0x8fc3cf, transparent: true, opacity: 0.55, roughness: 0.12,
    depthWrite: false, side: THREE.DoubleSide,
  });

  // 只在「机器本体」上剖切；池水、田面、地面、作物不剖
  const clipMats = [];
  const reg = (m) => { clipMats.push(m); return m; };
  for (const k of [
    'wood', 'woodDark', 'board', 'iron', 'chain', 'belt', 'rope',
    'cloth', 'skin', 'cow', 'cowDark', 'horn',
  ]) reg(MAT[k]);

  const shadowed = (geo, mat, cast = true, receive = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast; m.receiveShadow = receive;
    return m;
  };

  /* ================= 地形：池、田、台地 ================= */

  function slab(x0, x1, z0, z1, topY, topMat, sideMat = MAT.envStone, bottomY = -2.0) {
    const w = x1 - x0, d = z1 - z0, h = topY - bottomY;
    const body = shadowed(box(w, h, d), sideMat, false, true);
    body.position.set((x0 + x1) / 2, bottomY + h / 2, (z0 + z1) / 2);
    root.add(body);
    if (topMat) {
      const top = new THREE.Mesh(new THREE.PlaneGeometry(w, d), topMat);
      top.rotation.x = -Math.PI / 2;
      top.position.set((x0 + x1) / 2, topY + 0.004, (z0 + z1) / 2);
      top.receiveShadow = true;
      root.add(top);
    }
  }

  // 池底
  {
    const bed = shadowed(box(G.fieldEdgeX - G.pondX0 + 0.4, 0.24, G.pondZ1 - G.pondZ0 + 0.4), MAT.stoneDark, false, true);
    bed.position.set((G.pondX0 + G.fieldEdgeX) / 2, G.pondBedY - 0.12, 0);
    root.add(bed);
  }

  // 田
  slab(G.fieldEdgeX, G.fieldX1, G.fieldZ0, G.fieldZ1, FIELD_Y, MAT.field, MAT.envStone, G.pondBedY - 0.2);
  // 牛走的下层台地（池岸向池中伸出的一截）
  slab(G.terrace.x0, G.terrace.x1, G.terrace.z0, G.terrace.z1, FIELD_Y, MAT.yard, MAT.envStone, G.pondBedY - 0.2);
  // 池的其余岸
  slab(G.pondX0 - 1.0, G.pondX0, G.pondZ0, G.pondZ1, FIELD_Y, MAT.ground, MAT.envStone, G.pondBedY - 0.2);
  slab(G.pondX0, G.fieldEdgeX, G.pondZ0 - 1.0, G.pondZ0, FIELD_Y, MAT.ground, MAT.envStone, G.pondBedY - 0.2);
  slab(G.pondX0, G.fieldEdgeX, G.pondZ1, G.pondZ1 + 1.0, FIELD_Y, MAT.ground, MAT.envStone, G.pondBedY - 0.2);
  // 远处地面（补天际线）
  slab(-15, G.pondX0 - 1.0, -8.5, 8.5, FIELD_Y, MAT.ground, MAT.ground, G.pondBedY - 0.2);
  slab(G.fieldX1, 15, -8.5, 8.5, FIELD_Y, MAT.ground, MAT.ground, G.pondBedY - 0.2);
  slab(G.pondX0 - 1.0, G.fieldX1, -8.5, G.pondZ0 - 1.0, FIELD_Y, MAT.ground, MAT.ground, G.pondBedY - 0.2);
  slab(G.pondX0 - 1.0, G.fieldX1, G.pondZ1 + 1.0, 8.5, FIELD_Y, MAT.ground, MAT.ground, G.pondBedY - 0.2);

  /* ================= 池水 ================= */

  const { material: pondMat, uniforms: pondU } = makeWater({ color: 0x466f7b, foam: 0xd6e5e2 });
  const pondWater = new THREE.Mesh(
    new THREE.PlaneGeometry(G.fieldEdgeX - G.pondX0, G.pondZ1 - G.pondZ0, 36, 28),
    pondMat,
  );
  pondWater.rotation.x = -Math.PI / 2;
  pondWater.position.set((G.pondX0 + G.fieldEdgeX) / 2, OUTLET_Y - sim.p.H, 0);
  root.add(pondWater);
  pondU.uFlow.value = 0.06;     // 湖池不流水：只留极轻的涟漪

  /* ================= 车槽 / 龙骨链 ================= */

  const machine = new THREE.Group();
  machine.position.set(LOWER_CENTER.x, LOWER_CENTER.y, 0);
  machine.rotation.z = ALPHA;
  root.add(machine);

  // 槽身：底板 + 两侧帮
  {
    const bottom = shadowed(box(TROUGH_LEN, 0.06, TW + 0.08), MAT.woodDark);
    bottom.position.set(TROUGH_CX, Y_BOTTOM - 0.03, 0);
    machine.add(bottom);
    for (const sz of [-1, 1]) {
      const wall = shadowed(box(TROUGH_LEN, T.troughWall, 0.04), MAT.wood);
      wall.position.set(TROUGH_CX, Y_BOTTOM + T.troughWall / 2, sz * (TW / 2 + 0.02));
      machine.add(wall);
    }
    // 入水口两根小横木，交代槽口
    for (const sx of [TROUGH_X0, TROUGH_X1]) {
      const end = shadowed(box(0.06, T.troughWall + 0.05, TW + 0.08), MAT.woodDark);
      end.position.set(sx, Y_BOTTOM + T.troughWall / 2 - 0.02, 0);
      machine.add(end);
    }
  }

  // 槽内水带（纹理滚动）
  const troughTex = (() => {
    const c = makeCanvas(128);
    const g = c.getContext('2d');
    g.fillStyle = '#3e6d79'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 22; i++) {
      g.strokeStyle = i % 3 === 0 ? 'rgba(225,245,245,0.45)' : 'rgba(160,205,210,0.28)';
      g.lineWidth = 1 + (i % 3);
      g.beginPath();
      const y0 = (i / 22) * 128 + 3;
      g.moveTo(0, y0);
      for (let x = 0; x <= 128; x += 16) g.lineTo(x, y0 + Math.sin(x * 0.09 + i) * 2.5);
      g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 1);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();

  const troughWaterMat = new THREE.MeshStandardMaterial({
    map: troughTex, color: 0xffffff, transparent: true, opacity: 0.74,
    roughness: 0.16, metalness: 0.0, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const troughWater = new THREE.Mesh(box(TROUGH_LEN - 0.04, 0.02, TW - 0.03), troughWaterMat);
  troughWater.position.set(TROUGH_CX, Y_BOTTOM + BH * 0.8, 0);
  machine.add(troughWater);

  // 链轮（上下各一）
  function makeSprocket() {
    const g = new THREE.Group();
    const ring = shadowed(new THREE.TorusGeometry(RS - 0.02, 0.026, 8, 32), MAT.woodDark);
    g.add(ring);
    const hub = shadowed(cyl(0.065, 0.065, 0.14, 12), MAT.iron);
    hub.rotation.x = Math.PI / 2;
    g.add(hub);
    const axle = new THREE.Mesh(cyl(0.045, 0.045, 0.30, 10), MAT.iron);
    axle.rotation.x = Math.PI / 2;
    g.add(axle);
    for (let i = 0; i < 8; i++) {
      const sp = radialBar(RS - 0.055, 0.034, 0.034, MAT.wood);
      sp.rotation.z = (i / 8) * TAU;
      g.add(sp);
    }
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      const tooth = shadowed(box(0.065, 0.05, 0.10), MAT.woodDark);
      tooth.position.set(Math.cos(a) * (RS + 0.008), Math.sin(a) * (RS + 0.008), 0);
      tooth.rotation.z = a;
      g.add(tooth);
    }
    return g;
  }
  const lowerSprocket = makeSprocket();
  lowerSprocket.position.set(0, 0, 0);
  machine.add(lowerSprocket);
  const upperSprocket = makeSprocket();
  upperSprocket.position.set(L, 0, 0);
  machine.add(upperSprocket);

  // 循环链路径：上直段 + 上弧 + 下直段 + 下弧
  const LOOP = 2 * L + TAU * RS;
  function chainPoint(s) {
    let t = ((s % LOOP) + LOOP) % LOOP;
    if (t < L) return { x: t, y: RS, a: 0 };
    t -= L;
    const arc = Math.PI * RS;
    if (t < arc) {
      const th = Math.PI / 2 - t / RS;
      return { x: L + RS * Math.cos(th), y: RS * Math.sin(th), a: Math.atan2(-Math.cos(th), Math.sin(th)) };
    }
    t -= arc;
    if (t < L) return { x: L - t, y: -RS, a: Math.PI };
    t -= L;
    const th = -Math.PI / 2 - t / RS;
    return { x: RS * Math.cos(th), y: RS * Math.sin(th), a: Math.atan2(-Math.cos(th), Math.sin(th)) };
  }

  // 龙骨板：沿链循环
  const N_BOARDS = Math.max(12, Math.round(LOOP / T.boardSpacing));
  const boardGeo = box(T.boardThickness, BH, TW);
  const boards = [];
  for (let i = 0; i < N_BOARDS; i++) {
    const b = shadowed(boardGeo, MAT.board);
    machine.add(b);
    boards.push({ mesh: b, s0: (i / N_BOARDS) * LOOP });
  }

  /* ================= 支架 ================= */

  const supportWorld = [];
  {
    const localXs = [0.7, 2.2, 3.7, 5.2];
    for (const lx of localXs) {
      const wx = LOWER_CENTER.x + lx * COS - (Y_BOTTOM - 0.08) * SIN;
      const wy = LOWER_CENTER.y + lx * SIN + (Y_BOTTOM - 0.08) * COS;
      const topY = wy - 0.02;
      // 横梁
      const cross = shadowed(box(0.07, 0.07, TW + 0.62), MAT.woodDark);
      cross.position.set(wx, topY, 0);
      root.add(cross);
      for (const sz of [-0.34, 0.34]) {
        const onTerrace = wx > G.terrace.x0 && wx < G.terrace.x1 && sz > G.terrace.z0 - 0.1 && sz < G.terrace.z1 + 0.1;
        const baseY = onTerrace ? FIELD_Y : G.pondBedY;
        const h = topY - 0.025 - baseY;
        if (h < 0.12) continue;
        const leg = shadowed(box(0.07, h, 0.07), MAT.woodDark);
        leg.position.set(wx, baseY + h / 2, sz);
        root.add(leg);
      }
      supportWorld.push({ x: wx, y: topY, z: 0 });
    }
  }

  /* ================= 动力端：人力踏轮 ================= */

  const humanGroup = new THREE.Group();
  root.add(humanGroup);
  let treadWheel = null;
  let smallPulley = null;

  // 链轮轴到 z = −0.4 的延伸
  {
    const ext = shadowed(cyl(0.045, 0.045, Math.abs(TREAD.z), 10), MAT.iron);
    ext.rotation.x = Math.PI / 2;
    ext.position.set(UPPER_CENTER.x, UPPER_CENTER.y, TREAD.z / 2);
    humanGroup.add(ext);
    smallPulley = shadowed(cyl(RS, RS, 0.10, 20), MAT.woodDark);
    smallPulley.rotation.x = Math.PI / 2;
    smallPulley.position.set(UPPER_CENTER.x, UPPER_CENTER.y, TREAD.z);
    humanGroup.add(smallPulley);
  }

  // 平台
  const PLATFORM_Y = 1.05;
  {
    const deck = shadowed(box(1.3, 0.07, 1.55), MAT.wood);
    deck.position.set(4.62, PLATFORM_Y - 0.035, TREAD.z);
    humanGroup.add(deck);
    for (const [px, pz] of [
      [4.02, TREAD.z - 0.70], [5.22, TREAD.z - 0.70],
      [4.02, TREAD.z + 0.70], [5.22, TREAD.z + 0.70],
    ]) {
      const post = shadowed(box(0.07, PLATFORM_Y - 0.07 - FIELD_Y, 0.07), MAT.woodDark);
      post.position.set(px, FIELD_Y + (PLATFORM_Y - 0.07 - FIELD_Y) / 2, pz);
      humanGroup.add(post);
    }
  }

  // 踏轮
  {
    treadWheel = new THREE.Group();
    treadWheel.position.set(TREAD.x, TREAD.y, TREAD.z);
    humanGroup.add(treadWheel);
    const rim = shadowed(new THREE.TorusGeometry(TREAD.r - 0.03, 0.045, 10, 48), MAT.wood);
    treadWheel.add(rim);
    for (let i = 0; i < 10; i++) {
      const sp = radialBar(TREAD.r - 0.08, 0.05, 0.05, MAT.wood);
      sp.rotation.z = (i / 10) * TAU;
      treadWheel.add(sp);
    }
    // 接脚板（把轮缘做成“踏轮”）
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      const pedal = shadowed(box(0.16, 0.04, 0.34), MAT.woodDark);
      pedal.position.set(Math.cos(a) * (TREAD.r + 0.005), Math.sin(a) * (TREAD.r + 0.005), 0);
      pedal.rotation.z = a;
      treadWheel.add(pedal);
    }
    const hub = shadowed(cyl(0.10, 0.10, 0.28, 14), MAT.iron);
    hub.rotation.x = Math.PI / 2;
    treadWheel.add(hub);
  }

  // 踏轮的轴承架
  {
    for (const sz of [TREAD.z - 0.45, TREAD.z + 0.45]) {
      const post = shadowed(box(0.08, TREAD.y - FIELD_Y, 0.08), MAT.woodDark);
      post.position.set(TREAD.x, (TREAD.y + FIELD_Y) / 2, sz);
      humanGroup.add(post);
    }
    const beam = shadowed(box(0.08, 0.08, 1.0), MAT.woodDark);
    beam.position.set(TREAD.x, TREAD.y, TREAD.z);
    humanGroup.add(beam);
  }

  // 皮带：小轮 → 踏轮（两圆外公切线 + 两段弧）
  {
    const pts = [];
    const c1 = { x: UPPER_CENTER.x, y: UPPER_CENTER.y }, r1 = RS;
    const c2 = { x: TREAD.x, y: TREAD.y }, r2 = TREAD.r;
    const z0 = TREAD.z;
    const dx = c2.x - c1.x, dy = c2.y - c1.y;
    const d = Math.hypot(dx, dy);
    const alpha = Math.atan2(dy, dx);
    const beta = Math.acos(Math.max(-1, Math.min(1, (r1 - r2) / d)));
    const aTop = alpha + beta;
    const aBot = alpha - beta;
    const push = (x, y) => {
      const p = new THREE.Vector3(x, y, z0);
      if (!pts.length || pts[pts.length - 1].distanceTo(p) > 1e-4) pts.push(p);
    };
    push(c1.x + r1 * Math.cos(aTop), c1.y + r1 * Math.sin(aTop));
    push(c2.x + r2 * Math.cos(aTop), c2.y + r2 * Math.sin(aTop));
    for (let i = 1; i <= 40; i++) {
      const a = aTop + (aBot - aTop) * (i / 40);
      push(c2.x + r2 * Math.cos(a), c2.y + r2 * Math.sin(a));
    }
    push(c1.x + r1 * Math.cos(aBot), c1.y + r1 * Math.sin(aBot));
    for (let i = 1; i <= 40; i++) {
      const a = aBot + (aTop - TAU - aBot) * (i / 40);
      push(c1.x + r1 * Math.cos(a), c1.y + r1 * Math.sin(a));
    }
    if (pts.length > 2 && pts[0].distanceTo(pts[pts.length - 1]) < 1e-4) pts.pop();
    const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.3);
    const belt = new THREE.Mesh(new THREE.TubeGeometry(curve, 220, 0.018, 4, true), MAT.belt);
    belt.castShadow = true;
    humanGroup.add(belt);
  }

  // 两个踏车人（示意，不参与物理）
  function makePerson() {
    const g = new THREE.Group();
    const legL = shadowed(box(0.13, 0.52, 0.14), MAT.cowDark);
    legL.position.set(-0.09, 0.26, 0); g.add(legL);
    const legR = shadowed(box(0.13, 0.52, 0.14), MAT.cowDark);
    legR.position.set(0.09, 0.26, 0); g.add(legR);
    const body = shadowed(box(0.30, 0.56, 0.22), MAT.cloth);
    body.position.set(0, 0.80, 0); g.add(body);
    const head = shadowed(new THREE.SphereGeometry(0.13, 12, 10), MAT.skin);
    head.position.set(0, 1.20, 0); g.add(head);
    const armL = shadowed(box(0.10, 0.42, 0.10), MAT.cloth);
    armL.position.set(0, 0.86, 0.18); armL.rotation.x = -0.7; g.add(armL);
    const armR = shadowed(box(0.10, 0.42, 0.10), MAT.cloth);
    armR.position.set(0, 0.86, -0.18); armR.rotation.x = 0.7; g.add(armR);
    return g;
  }
  {
    const p1 = makePerson();
    p1.position.set(4.28, PLATFORM_Y, TREAD.z - 0.38);
    p1.rotation.y = -Math.PI / 2;
    humanGroup.add(p1);
    const p2 = makePerson();
    p2.position.set(4.95, PLATFORM_Y, TREAD.z + 0.38);
    p2.rotation.y = Math.PI / 2;
    humanGroup.add(p2);
  }

  /* ================= 动力端：牛盘 ================= */

  const oxGroup = new THREE.Group();
  root.add(oxGroup);
  let bullWheel = null;
  let oxPinion = null;
  let cow = null;

  // 链轮轴 → 小齿轮（沿 Z 外伸到 0.65）
  {
    const pinZ = OX.z + OX.r;   // 牛盘靠近链轮的轮缘
    const ext = shadowed(cyl(0.045, 0.045, Math.abs(pinZ), 10), MAT.iron);
    ext.rotation.x = Math.PI / 2;
    ext.position.set(UPPER_CENTER.x, UPPER_CENTER.y, pinZ / 2);
    oxGroup.add(ext);
    oxPinion = new THREE.Group();
    oxPinion.position.set(UPPER_CENTER.x, UPPER_CENTER.y, pinZ);
    oxGroup.add(oxPinion);
    const body = shadowed(cyl(OX.pinionR, OX.pinionR, 0.18, 20), MAT.woodDark);
    body.rotation.x = Math.PI / 2;
    oxPinion.add(body);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const tooth = shadowed(box(0.06, 0.045, 0.20), MAT.woodDark);
      tooth.position.set(Math.cos(a) * (OX.pinionR + 0.008), Math.sin(a) * (OX.pinionR + 0.008), 0);
      tooth.rotation.z = a;
      oxPinion.add(tooth);
    }
  }

  // 牛盘
  {
    bullWheel = new THREE.Group();
    bullWheel.position.set(UPPER_CENTER.x, FIELD_Y + 0.06, OX.z);
    oxGroup.add(bullWheel);
    const ring = shadowed(new THREE.TorusGeometry(OX.r, 0.05, 8, 48), MAT.wood);
    ring.rotation.x = Math.PI / 2;
    bullWheel.add(ring);
    const hub = shadowed(cyl(0.18, 0.18, 0.18, 16), MAT.woodDark);
    bullWheel.add(hub);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      const sp = shadowed(box(OX.r - 0.08, 0.05, 0.07), MAT.wood);
      sp.position.set(Math.cos(a) * (OX.r - 0.08) / 2, 0, Math.sin(a) * (OX.r - 0.08) / 2);
      sp.rotation.y = -a;
      bullWheel.add(sp);
    }
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU;
      const tooth = shadowed(box(0.16, 0.08, 0.13), MAT.woodDark);
      tooth.position.set(Math.cos(a) * (OX.r + 0.03), 0, Math.sin(a) * (OX.r + 0.03));
      tooth.rotation.y = -a;
      bullWheel.add(tooth);
    }
    // 中心立轴 + 横梁（牵引牛）
    const shaft = shadowed(cyl(0.07, 0.07, 0.78, 10), MAT.woodDark);
    shaft.position.set(0, 0.39, 0);
    bullWheel.add(shaft);
    const beam = shadowed(box(OX.cowRadius, 0.08, 0.09), MAT.woodDark);
    beam.position.set(OX.cowRadius / 2, 0.68, 0);
    bullWheel.add(beam);
    const yokePost = shadowed(box(0.08, 0.28, 0.08), MAT.woodDark);
    yokePost.position.set(OX.cowRadius, 0.55, 0);
    bullWheel.add(yokePost);
  }

  // 牛
  {
    cow = new THREE.Group();
    const body = shadowed(box(1.05, 0.44, 0.42), MAT.cow);
    body.position.set(0, 0.62, 0); cow.add(body);
    const head = shadowed(box(0.34, 0.32, 0.28), MAT.cow);
    head.position.set(0.64, 0.78, 0); cow.add(head);
    const snout = shadowed(box(0.16, 0.15, 0.20), MAT.cowDark);
    snout.position.set(0.83, 0.73, 0); cow.add(snout);
    const legPos = [[0.34, 0.17], [0.34, -0.17], [-0.34, 0.17], [-0.34, -0.17]];
    for (const [lx, lz] of legPos) {
      const leg = shadowed(box(0.11, 0.40, 0.11), MAT.cow);
      leg.position.set(lx, 0.20, lz); cow.add(leg);
      const hoof = shadowed(box(0.12, 0.07, 0.12), MAT.cowDark);
      hoof.position.set(lx, 0.035, lz); cow.add(hoof);
    }
    for (const hz of [-0.10, 0.10]) {
      const horn = shadowed(cyl(0.02, 0.045, 0.22, 8), MAT.horn);
      horn.position.set(0.62, 0.98, hz); horn.rotation.z = hz > 0 ? 0.35 : -0.35; cow.add(horn);
    }
    const tail = shadowed(cyl(0.018, 0.018, 0.42, 6), MAT.cowDark);
    tail.position.set(-0.55, 0.55, 0); tail.rotation.z = 0.35; cow.add(tail);
    const yoke = shadowed(box(0.14, 0.10, 0.75), MAT.woodDark);
    yoke.position.set(0.20, 0.86, 0); cow.add(yoke);
    oxGroup.add(cow);
  }

  /* ================= 出水口 / 落水 ================= */

  // 上端出水：从槽侧落入田间（z=−0.35，避开链轮）
  const FALL_X = G.outletX - 0.2;
  const FALL_Z = 0.35;
  const fallTopY = OUTLET_Y - (OUTLET_Y - TOP_LOWER.y) * (0.2 / HORIZ);
  const fallH = fallTopY - FIELD_Y;
  const fall = new THREE.Mesh(box(0.10, fallH, 0.09), MAT.waterFall);
  fall.position.set(FALL_X, FIELD_Y + fallH / 2, FALL_Z);
  root.add(fall);
  const splash = new THREE.Mesh(new THREE.CircleGeometry(0.20, 20), MAT.waterFall);
  splash.rotation.x = -Math.PI / 2;
  splash.position.set(FALL_X, FIELD_Y + 0.012, FALL_Z);
  root.add(splash);

  /* ================= 田间作物 ================= */

  {
    const cropGeo = new THREE.ConeGeometry(0.055, 0.34, 5);
    const crops = new THREE.InstancedMesh(cropGeo, MAT.crop, 520);
    crops.castShadow = true; crops.receiveShadow = true;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const dummy = new THREE.Object3D();
    let seed = 20250131;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    let n = 0;
    const put = (x, z) => {
      if (n >= 520) return;
      const s = 0.75 + rnd() * 0.55;
      v.set(x + (rnd() - 0.5) * 0.12, FIELD_Y + 0.17 * s, z + (rnd() - 0.5) * 0.12);
      e.set(0, rnd() * TAU, (rnd() - 0.5) * 0.12);
      q.setFromEuler(e);
      sc.set(s, s, s);
      m4.compose(v, q, sc);
      crops.setMatrixAt(n++, m4);
    };
    // 田块 A：靠右的大片稻田
    for (let x = 6.25; x < G.fieldX1 - 0.18; x += 0.22) {
      for (let z = G.fieldZ0 + 0.25; z < G.fieldZ1 - 0.25; z += 0.22) put(x, z);
    }
    crops.count = n;
    crops.instanceMatrix.needsUpdate = true;
    root.add(crops);
  }

  // 岸边散石（少量，压住画面）
  {
    const rockGeo = new THREE.IcosahedronGeometry(0.20, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, MAT.stoneDark, 36);
    rocks.castShadow = true; rocks.receiveShadow = true;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    let seed = 771;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    let n = 0;
    for (let i = 0; i < 36; i++) {
      const left = rnd() < 0.5;
      const x = left ? G.pondX0 - 1.0 + rnd() * 0.7 : G.fieldX1 - 0.7 + rnd() * 0.7;
      const z = G.fieldZ0 + 0.2 + rnd() * (G.fieldZ1 - G.fieldZ0 - 0.4);
      const s = 0.4 + rnd() * 1.1;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3); q.setFromEuler(e);
      v.set(x, FIELD_Y + 0.05 + s * 0.06, z); sc.set(s, s * (0.5 + 0.4 * rnd()), s);
      m4.compose(v, q, sc);
      rocks.setMatrixAt(n++, m4);
    }
    rocks.count = n;
    rocks.instanceMatrix.needsUpdate = true;
    root.add(rocks);
  }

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

  // 槽顶世界位置（由局部 x 推）
  const troughWorld = (lx, ly) => ({
    x: LOWER_CENTER.x + lx * COS - ly * SIN,
    y: LOWER_CENTER.y + lx * SIN + ly * COS,
  });
  const midTrough = troughWorld(L * 0.46, RS + 0.35);
  const boardHot = troughWorld(L * 0.40, RS + 0.18);
  const troughHot = troughWorld(L * 0.30, Y_BOTTOM - 0.18);
  const outletHot = troughWorld(L - 0.45, RS + 0.14);

  const hs = {
    pond: addHotspot('pond', -2.6, OUTLET_Y - sim.p.H + 0.35, -1.2),
    board: addHotspot('board', boardHot.x, boardHot.y, 0.36),
    trough: addHotspot('trough', troughHot.x, troughHot.y, 0.38),
    sprocket: addHotspot('sprocket', UPPER_CENTER.x, UPPER_CENTER.y + 0.34, 0.30),
    drive: addHotspot('drive', TREAD.x, 2.7, TREAD.z),
    frame: addHotspot('frame', supportWorld[1] ? supportWorld[1].x : midTrough.x, supportWorld[1] ? supportWorld[1].y - 0.35 : 0.6, 0.5),
    outlet: addHotspot('outlet', outletHot.x, outletHot.y, 0.42),
    field: addHotspot('field', 7.3, FIELD_Y + 0.55, 0.6),
  };

  /* ================= 剖切 ================= */

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.03);
  function setClipping(on, zPos) {
    clipPlane.constant = zPos;
    for (const m of clipMats) {
      m.clippingPlanes = on ? [clipPlane] : null;
      m.clipShadows = on;
      m.needsUpdate = true;
    }
  }

  /* ================= 随参数联动的显示 ================= */

  function applyMode() {
    const ox = !!sim.p.ox;
    humanGroup.visible = !ox;
    oxGroup.visible = ox;
    hs.drive.position.set(
      ox ? UPPER_CENTER.x : TREAD.x,
      ox ? 1.20 : 2.70,
      ox ? OX.z : TREAD.z,
    );
  }

  function applyWaterLevel() {
    const y = OUTLET_Y - sim.p.H;
    pondWater.position.y = y;
    hs.pond.position.y = y + 0.35;
  }

  applyMode();
  applyWaterLevel();
  // 让透视/相机在首帧就得到正确包围盒
  root.updateMatrixWorld(true);

  /* ================= 每帧更新 ================= */

  const PHI_RATIO = OX.pinionR / OX.r;
  const BELT_RATIO = RS / TREAD.r;

  function update(dt, d) {
    // 链轮回转
    lowerSprocket.rotation.z = -sim.theta;
    upperSprocket.rotation.z = -sim.theta;

    // 龙骨板沿链循环
    const travel = sim.chainTravel || 0;
    for (const b of boards) {
      const p = chainPoint(b.s0 + travel);
      b.mesh.position.set(p.x, p.y, 0);
      b.mesh.rotation.z = p.a;
    }

    // 槽内水带 / 落水
    const flow = d.Q > 1e-6;
    troughWater.visible = flow;
    troughWaterMat.opacity = 0.52 + 0.26 * Math.min(1, d.fill);
    troughTex.offset.x = -(sim.chainTravel || 0) * 0.28;
    fall.visible = flow;
    splash.visible = flow;
    const fo = flow ? 0.28 + 0.30 * Math.min(1, d.fill) : 0;
    MAT.waterFall.opacity = fo;

    // 池面
    applyWaterLevel();
    pondU.uTime.value = sim.time;
    pondU.uFlow.value = 0.06;

    // 动力端显隐 / 位置
    applyMode();

    // 人力踏轮
    if (treadWheel) treadWheel.rotation.z = -sim.theta * BELT_RATIO;
    if (smallPulley) smallPulley.rotation.z = -sim.theta;

    // 牛盘（小齿轮经链轮回转，牛盘轴与链轮轴垂直）
    if (oxPinion) oxPinion.rotation.z = -sim.theta;
    const bullPhi = sim.theta * PHI_RATIO;
    if (bullWheel) bullWheel.rotation.y = bullPhi;
    if (cow) {
      const a = -bullPhi;
      cow.position.set(
        UPPER_CENTER.x + OX.cowRadius * Math.cos(a),
        FIELD_Y,
        OX.z + OX.cowRadius * Math.sin(a),
      );
      cow.rotation.y = Math.PI / 2 + bullPhi;
    }

    // 热点跟着水/驱动端
    hs.board.position.set(boardHot.x, boardHot.y, 0.36);
    hs.trough.position.set(troughHot.x, troughHot.y, 0.38);
    hs.outlet.position.set(outletHot.x, outletHot.y, 0.42);
  }

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam(id) {
      if (id === 'ox') applyMode();
      if (id === 'H') applyWaterLevel();
    },
    // 调试/自检出口
    boards,
    upperSprocket,
    lowerSprocket,
    pondWater,
    troughWater,
  };
}
