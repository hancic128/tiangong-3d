/**
 * 舟车（漕舫）三维场景
 *
 * 坐标约定：
 *   · 船体先在「本地坐标」里建：+X = 船头，Z = 船宽，Y 向上，船底 y = 0。
 *   · 整个 boat 组绕 Y 转 −90°，于是船头指向世界 +Z，正好顺着 makeWater 的
 *     流纹方向（shader 的流纹沿世界 Z）。
 *   · 水面在世界 y = 0；boat.position.y = −吃水，船体随载重沉浮。
 *   · 剖切面用世界 X = 0（船体纵中剖面），切掉靠相机一侧，露出货舱与隔舱。
 *
 * 几何来源：
 *   · 船长/船宽来自 sim.p.L / sim.p.B（换算自原文五丈二尺 / 九尺五寸）。
 *   · 船深、干舷、吃水、帆面积参数为 E 级复原（见 data.js）。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  makeCanvas, woodTexture, stoneTexture, groundTexture, makeWater,
  box, cyl,
} from '../../engine/three-kit.js';

/** 竹篾篷布贴图：横向竹条 + 细密编织纹。 */
function matTexture(base = '#b99a5e', dark = '#7a6330') {
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    g.strokeStyle = dark;
    g.globalAlpha = 0.04 + Math.random() * 0.10;
    g.lineWidth = 0.5 + Math.random() * 1.2;
    const x = Math.random() * 256;
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke();
  }
  g.globalAlpha = 1;
  for (let y = 16; y < 256; y += 32) {
    g.fillStyle = 'rgba(60,42,18,0.45)';
    g.fillRect(0, y, 256, 4);
    g.fillStyle = 'rgba(255,240,200,0.16)';
    g.fillRect(0, y + 5, 256, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const texWood = woodTexture('#7a5634', '#4a3018');
  const texWoodDark = woodTexture('#4a3522', '#2c1c0d');
  const texDeck = woodTexture('#a08156', '#705636');
  const texStone = stoneTexture();
  const texGround = groundTexture();
  const texMat = matTexture();
  const texSail = matTexture('#c7b17a', '#9a8655');
  const BAG_SHI = 2; // 每只粮袋示意 2 石（约 140 kg，E）

  const MAT = {
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    deck: new THREE.MeshStandardMaterial({ map: texDeck, roughness: 0.88, metalness: 0.02 }),
    sail: new THREE.MeshStandardMaterial({ map: texSail, roughness: 0.96, metalness: 0, side: THREE.DoubleSide }),
    bamboo: new THREE.MeshStandardMaterial({ map: texMat, roughness: 0.95, metalness: 0, side: THREE.DoubleSide }),
    iron: new THREE.MeshStandardMaterial({ color: 0x34343a, roughness: 0.55, metalness: 0.72 }),
    cargo: new THREE.MeshStandardMaterial({ color: 0xd0ba82, roughness: 0.95 }),
    cargoDock: new THREE.MeshStandardMaterial({ color: 0xbfa46c, roughness: 0.95 }),
    window: new THREE.MeshStandardMaterial({ color: 0x1e2628, roughness: 0.5, metalness: 0.2 }),
    rope: new THREE.MeshStandardMaterial({ color: 0x8b7a58, roughness: 0.95 }),
  };
  MAT.ground = new THREE.MeshStandardMaterial({ map: texGround, color: 0xbcae94, roughness: 1 });
  MAT.stone = new THREE.MeshStandardMaterial({ map: texStone, color: 0x9b968b, roughness: 0.97 });
  MAT.grass = new THREE.MeshStandardMaterial({ color: 0x6e7a4a, roughness: 1 });
  MAT.reed = new THREE.MeshStandardMaterial({ color: 0x747d45, roughness: 1, side: THREE.DoubleSide });
  MAT.leaf = new THREE.MeshStandardMaterial({ color: 0x5f7242, roughness: 1 });

  const clipMats = [];
  const reg = (m) => { clipMats.push(m); return m; };
  for (const k of ['wood', 'woodDark', 'deck', 'sail', 'bamboo', 'iron', 'cargo', 'window', 'rope']) reg(MAT[k]);

  /* ================= 天空下的河面、岸与码头（静态） ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.08;
  ground.receiveShadow = true;
  root.add(ground);

  const { material: waterMat, uniforms: waterU } = makeWater({ color: 0x416f7a, foam: 0xdfe9e6 });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(64, 120, 40, 72), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, 0, 0);
  root.add(water);

  // 远岸：石砌驳岸 + 岸上土坡（相机在 +X 一侧，岸在 −X，正好衬在船后）
  const QUAY_X = -8.6;
  const quay = new THREE.Mesh(box(1.0, 1.5, 96), MAT.stone);
  quay.position.set(QUAY_X, 0.15, 0);
  quay.receiveShadow = true; quay.castShadow = true;
  root.add(quay);

  const bank = new THREE.Mesh(box(10, 1.1, 96), MAT.ground);
  bank.position.set(QUAY_X - 5.4, 0.36, 0);
  bank.receiveShadow = true;
  root.add(bank);

  // 石岸压顶
  const cap = new THREE.Mesh(box(1.4, 0.18, 96), MAT.stone);
  cap.position.set(QUAY_X, 0.98, 0);
  cap.castShadow = true; cap.receiveShadow = true;
  root.add(cap);

  // 木码头：从石岸伸向河里
  const dock = new THREE.Group();
  dock.position.set(-6.6, 0.92, 3.6);
  root.add(dock);
  for (let i = 0; i < 7; i++) {
    const p = new THREE.Mesh(box(4.6, 0.10, 0.38), MAT.wood);
    p.position.set(0, 0, -1.2 + i * 0.40);
    p.castShadow = true; p.receiveShadow = true;
    dock.add(p);
  }
  for (const [px, pz] of [[-2.1, -1.1], [2.1, -1.1], [-2.1, 1.1], [2.1, 1.1]]) {
    const post = new THREE.Mesh(cyl(0.11, 0.13, 1.9, 8), MAT.woodDark);
    post.position.set(px, -0.75, pz);
    post.castShadow = true;
    dock.add(post);
  }
  // 码头上的木桩与缆绳
  const bollard = new THREE.Mesh(cyl(0.14, 0.16, 0.7, 8), MAT.woodDark);
  bollard.position.set(-1.7, 0.4, -0.9);
  bollard.castShadow = true;
  dock.add(bollard);

  // 码头上的货袋（静态，不参与 clip）
  {
    const geo = new THREE.SphereGeometry(0.5, 8, 6);
    const m = new THREE.InstancedMesh(geo, MAT.cargoDock, 8);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3(0.62, 0.34, 0.44);
    const pts = [
      [0.9, 0.25, 0.2], [1.55, 0.25, 0.25], [1.2, 0.25, 0.75],
      [0.9, 0.60, 0.25], [1.55, 0.60, 0.28], [1.2, 0.60, 0.70],
      [1.2, 0.95, 0.45], [1.75, 0.40, 0.7],
    ];
    pts.forEach((p, i) => {
      v.set(p[0], p[1] - 0.08, p[2]);
      m4.compose(v, q, sc);
      m.setMatrixAt(i, m4);
    });
    m.instanceMatrix.needsUpdate = true;
    m.castShadow = true; m.receiveShadow = true;
    dock.add(m);
  }

  // 岸边芦苇与散石（实例化，省 mesh）
  {
    const reedGeo = new THREE.ConeGeometry(0.035, 1.0, 4);
    const reeds = new THREE.InstancedMesh(reedGeo, MAT.reed, 90);
    const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion();
    const e = new THREE.Euler(); const v = new THREE.Vector3(); const sc = new THREE.Vector3();
    let seed = 20261230;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let i = 0; i < 90; i++) {
      const z = -34 + rnd() * 68;
      if (z > 1.2 && z < 6.2) { // 码头位置留空
        e.set(0, 0, 0); v.set(QUAY_X + 0.5 + rnd() * 0.5, 0.8, z); sc.set(1, 0.7 + rnd() * 0.7, 1);
      } else {
        e.set(0, rnd() * 3, 0.04 * (rnd() - 0.5));
        v.set(QUAY_X + 0.45 + rnd() * 0.65, 0.46 + rnd() * 0.4, z);
        sc.set(0.8 + rnd() * 0.5, 0.7 + rnd() * 0.8, 0.8 + rnd() * 0.5);
      }
      q.setFromEuler(e);
      m4.compose(v, q, sc);
      reeds.setMatrixAt(i, m4);
    }
    reeds.instanceMatrix.needsUpdate = true;
    root.add(reeds);

    const rockGeo = new THREE.IcosahedronGeometry(0.22, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, MAT.stone, 36);
    for (let i = 0; i < 36; i++) {
      const z = -30 + rnd() * 60;
      const s = 0.35 + rnd() * 1.0;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3); q.setFromEuler(e);
      v.set(QUAY_X + 0.2 + rnd() * 1.0, 0.55 + s * 0.1, z);
      sc.set(s, s * (0.5 + rnd() * 0.5), s);
      m4.compose(v, q, sc); rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    rocks.castShadow = true; rocks.receiveShadow = true;
    root.add(rocks);
  }

  // 岸上几株树（低多边形）
  {
    const pts = [[-12.5, 4.2, 1.9], [-12.9, -5.5, 1.6], [-13.4, 13.0, 2.1], [-12.3, -15.0, 1.8]];
    for (const [x, z, s] of pts) {
      const trunk = new THREE.Mesh(cyl(0.16 * s, 0.24 * s, 3.0 * s, 7), MAT.woodDark);
      trunk.position.set(x, 0.8 + 1.5 * s, z);
      trunk.castShadow = true;
      root.add(trunk);
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5 * s, 1), MAT.leaf);
      crown.position.set(x, 0.8 + 3.5 * s, z);
      crown.scale.set(1.25, 0.8, 1.2);
      crown.castShadow = true;
      root.add(crown);
    }
  }

  /* ================= 船：可重建的 rig ================= */

  const boat = new THREE.Group();
  boat.rotation.y = -Math.PI / 2; // 船头 +X（本地）→ 世界 +Z
  root.add(boat);

  const rig = new THREE.Group();
  boat.add(rig);

  const boatHotspots = new THREE.Group();
  boat.add(boatHotspots);

  let rigInfo = { sails: [], furled: [], oars: [], cargoMesh: null, cargoSlots: 0, roofGroup: null };
  let roofVisible = true;

  function disposeRig() {
    while (rig.children.length) {
      const g = rig.children.pop();
      g.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    }
  }

  function hullPlanShape(L, B) {
    const sternHalf = B * CONST.hull.sternRatio / 2;
    const bowHalf = B * CONST.hull.bowRatio / 2;
    const taper = 0.18 * L;
    const s = new THREE.Shape();
    s.moveTo(-L / 2, -sternHalf);
    s.lineTo(-L / 2 + taper, -B / 2);
    s.lineTo(L / 2 - taper, -B / 2);
    s.lineTo(L / 2, -bowHalf);
    s.lineTo(L / 2, bowHalf);
    s.lineTo(L / 2 - taper, B / 2);
    s.lineTo(-L / 2 + taper, B / 2);
    s.lineTo(-L / 2, sternHalf);
    s.closePath();
    return s;
  }

  function makePlanExtrude(L, B, depth, withHold, y) {
    const s = hullPlanShape(L, B);
    if (withHold) {
      const hx0 = -0.22 * L, hx1 = 0.24 * L, hz = 0.32 * B;
      const hole = new THREE.Path();
      hole.moveTo(hx0, -hz);
      hole.lineTo(hx1, -hz);
      hole.lineTo(hx1, hz);
      hole.lineTo(hx0, hz);
      hole.closePath();
      s.holes.push(hole);
    }
    const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, steps: 1, curveSegments: 1 });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, MAT.deck);
    mesh.position.y = y;
    mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
  }

  function addWall(L, B, x1, z1, x2, z2, h, mat, y0 = 0, thick = 0.12) {
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, h, thick), mat);
    m.position.set((x1 + x2) / 2, y0 + h / 2, (z1 + z2) / 2);
    m.rotation.y = -Math.atan2(dz, dx);
    m.castShadow = true; m.receiveShadow = true;
    rig.add(m);
    return m;
  }

  function buildHull(L, B) {
    const D = CONST.hull.depth;
    const halfB = B / 2;
    const sternHalf = B * CONST.hull.sternRatio / 2;
    const bowHalf = B * CONST.hull.bowRatio / 2;
    const taper = 0.18 * L;

    // 船底（平底）——一块沿船形轮廓挤出的薄板
    const bottom = makePlanExtrude(L, B, 0.16, false, 0);
    bottom.material = MAT.woodDark;
    rig.add(bottom);

    // 两舷：尾段斜收 → 中段直 → 首段斜收
    for (const s of [-1, 1]) {
      addWall(L, B, -L / 2, s * sternHalf, -L / 2 + taper, s * halfB, D, MAT.wood);
      addWall(L, B, -L / 2 + taper, s * halfB, L / 2 - taper, s * halfB, D, MAT.wood);
      addWall(L, B, L / 2 - taper, s * halfB, L / 2, s * bowHalf, D, MAT.wood);
    }
    // 首尾封板
    for (const [x, hw] of [[-L / 2, sternHalf], [L / 2, bowHalf]]) {
      const t = new THREE.Mesh(box(0.13, D, 2 * hw + 0.1), MAT.woodDark);
      t.position.set(x - Math.sign(x) * 0.02, D / 2, 0);
      t.castShadow = true; t.receiveShadow = true;
      rig.add(t);
    }
    // 舷边压条
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(box(L * 0.62, 0.14, 0.18), MAT.woodDark);
      rail.position.set(0, D - 0.02, s * halfB);
      rail.castShadow = true;
      rig.add(rail);
    }
    // 甲板（留出货舱口）
    const deck = makePlanExtrude(L * 0.985, B * 0.975, 0.10, true, D - 0.10);
    deck.material = MAT.deck;
    rig.add(deck);

    // 水密隔舱（四道横板，E 级示意）
    const bulkX = [-0.17, -0.06, 0.06, 0.17];
    for (const f of bulkX) {
      const bh = D - 0.42;
      const b = new THREE.Mesh(box(0.10, bh, B * 0.76), MAT.woodDark);
      b.position.set(f * L, 0.22 + bh / 2, 0);
      b.castShadow = true; b.receiveShadow = true;
      rig.add(b);
    }

    // 甲板横梁：梁头一十四座（这里只画 7 道，示意）
    for (let i = -3; i <= 3; i++) {
      const x = i * 0.115 * L;
      const beam = new THREE.Mesh(box(0.16, 0.16, B * 0.80), MAT.woodDark);
      beam.position.set(x, D + 0.02, 0);
      beam.castShadow = true;
      rig.add(beam);
    }
  }

  function makeSail(mastX, widthFactor, share, baseH, mastH, phase) {
    const B = sim.p.B * CONST.chiM;
    const area = Math.max(0, sim.p.sailArea) * share;
    let width = B * widthFactor;
    let h = width > 1e-6 ? area / width : 0;
    const maxH = Math.max(0.6, mastH - baseH - 0.4);
    if (h > maxH) { h = maxH; width = h > 1e-6 ? area / h : width; }
    // 极小面积时也保证有一条可辨认的篷
    h = Math.max(0.5, h);
    width = Math.max(0.8, width);

    const g = new THREE.Group();
    g.position.set(mastX + 0.12, CONST.hull.depth + baseH, 0);
    g.rotation.y = Math.PI / 2;
    rig.add(g);

    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(width, h), MAT.sail);
    cloth.position.y = h / 2;
    cloth.castShadow = true;
    g.add(cloth);

    const n = Math.max(2, Math.min(12, Math.round(h / 0.9)));
    for (let i = 0; i <= n; i++) {
      const batten = new THREE.Mesh(box(width + 0.16, 0.055, 0.09), MAT.woodDark);
      batten.position.set(0, (i / n) * h, 0);
      g.add(batten);
    }
    // 篷顶横杆
    const yard = new THREE.Mesh(cyl(0.06, 0.06, width + 0.5, 6), MAT.woodDark);
    yard.rotation.x = Math.PI / 2;
    yard.position.set(0, h + 0.08, 0);
    g.add(yard);

    rigInfo.sails.push({ group: g, phase, baseY: g.position.y });
    return g;
  }

  function makeFurled(mastX, widthFactor, mastH) {
    const B = sim.p.B * CONST.chiM;
    const bundle = new THREE.Mesh(cyl(0.16, 0.16, Math.max(1.2, B * widthFactor * 0.8), 8), MAT.sail);
    bundle.rotation.x = Math.PI / 2;
    bundle.position.set(mastX + 0.12, CONST.hull.depth + mastH - 1.15, 0);
    bundle.castShadow = true;
    rig.add(bundle);
    rigInfo.furled.push(bundle);
  }

  function buildRigging(L, B) {
    const D = CONST.hull.depth;
    const V = CONST.visual;
    const mainX = 0.06 * L;
    const headX = 0.30 * L;

    // 双桅：中桅 13 m、头桅 6.2 m（甲板以上，E）
    const mastGeo = new THREE.CylinderGeometry(0.19, 0.28, 1, 12);
    for (const [x, h, rad] of [[mainX, V.mainMast, 1], [headX, V.headMast, 0.72]]) {
      const m = new THREE.Mesh(mastGeo, MAT.woodDark);
      m.scale.set(rad, h - 0.2, rad);
      m.position.set(x, D + (h - 0.2) / 2, 0);
      m.castShadow = true; m.receiveShadow = true;
      rig.add(m);
      // 桅座
      const step = new THREE.Mesh(box(0.72 * rad, 0.28, B * 0.28 * rad), MAT.wood);
      step.position.set(x, D + 0.14, 0);
      step.castShadow = true;
      rig.add(step);
      // 桅顶小盘
      const top = new THREE.Mesh(cyl(0.25 * rad, 0.25 * rad, 0.12, 8), MAT.woodDark);
      top.position.set(x, D + h - 0.35, 0);
      rig.add(top);
    }

    makeSail(mainX, CONST.sail.mainWidthFactor, CONST.sail.mainShare, V.mainSailBase, V.mainMast, 0);
    makeSail(headX, CONST.sail.headWidthFactor, CONST.sail.headShare, V.headSailBase, V.headMast, 1.7);
    makeFurled(mainX, CONST.sail.mainWidthFactor, V.mainMast);
    makeFurled(headX, CONST.sail.headWidthFactor, V.headMast);

    // 两舷长橹（三对）
    const oarLen = Math.max(4.2, B * 1.8);
    for (const xf of [-0.16, 0, 0.16]) {
      for (const s of [-1, 1]) {
        const x = xf * L;
        const pivot = new THREE.Group();
        pivot.position.set(x, D + 0.38, s * (B / 2 + 0.08));
        pivot.rotation.x = s * 0.32; // 橹入水
        rig.add(pivot);
        const swing = new THREE.Group();
        pivot.add(swing);

        const shaft = new THREE.Mesh(box(0.075, 0.075, oarLen), MAT.wood);
        shaft.position.z = s * oarLen / 2;
        swing.add(shaft);
        const blade = new THREE.Mesh(box(0.12, 0.55, 0.78), MAT.woodDark);
        blade.position.z = s * (oarLen - 0.35);
        swing.add(blade);

        rigInfo.oars.push({ swing, phase: x * 0.7 + s * 1.3 });
      }
    }

    // 舵 + 关门棒 + 舵楼
    const rud = new THREE.Group();
    rud.position.set(-L / 2 - 0.20, 0.52, 0);
    rig.add(rud);
    const board = new THREE.Mesh(box(0.13, 2.7, 1.0), MAT.woodDark);
    board.position.y = 0.45;
    board.castShadow = true;
    rud.add(board);
    const stock = new THREE.Mesh(cyl(0.08, 0.08, 1.7, 8), MAT.woodDark);
    stock.position.y = 2.05;
    rud.add(stock);
    const tiller = new THREE.Mesh(box(2.0, 0.10, 0.12), MAT.wood);
    tiller.position.set(0.95, 2.55, 0);
    tiller.castShadow = true;
    rud.add(tiller);
    // 舵楼小舱
    const rudHouse = new THREE.Mesh(box(1.1, 0.9, B * 0.34), MAT.wood);
    rudHouse.position.set(-L / 2 + 0.62, D + 0.45, 0);
    rudHouse.castShadow = true; rudHouse.receiveShadow = true;
    rig.add(rudHouse);
    const rudRoof = new THREE.Mesh(box(1.35, 0.1, B * 0.42), MAT.woodDark);
    rudRoof.position.set(-L / 2 + 0.62, D + 0.96, 0);
    rig.add(rudRoof);

    // 看家锚（一只，铁）
    const anchor = new THREE.Group();
    anchor.position.set(L / 2 + 0.16, 0.85, -B * 0.26);
    rig.add(anchor);
    const shaft = new THREE.Mesh(cyl(0.055, 0.055, 1.35, 8), MAT.iron);
    shaft.position.y = 0.35;
    anchor.add(shaft);
    const anchorStock = new THREE.Mesh(box(0.92, 0.09, 0.10), MAT.iron);
    anchorStock.position.y = 0.95;
    anchor.add(anchorStock);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 6, 14), MAT.iron);
    ring.position.y = 1.12;
    anchor.add(ring);
    for (const s of [-1, 1]) {
      const fluke = new THREE.Mesh(box(0.08, 0.55, 0.36), MAT.iron);
      fluke.position.set(0, -0.28, s * 0.16);
      fluke.rotation.x = s * 0.5;
      anchor.add(fluke);
    }

    // 后舱屋
    const cabin = new THREE.Group();
    cabin.position.set(-0.35 * L, D, 0);
    rig.add(cabin);
    const halfW = B * 0.20;
    for (const s of [-1, 1]) {
      const wall = new THREE.Mesh(box(0.15 * L, 1.05, 0.07), MAT.wood);
      wall.position.set(0, 0.525, s * halfW);
      wall.castShadow = true; wall.receiveShadow = true;
      cabin.add(wall);
    }
    for (const sx of [-1, 1]) {
      const wall = new THREE.Mesh(box(0.07, 1.05, 2 * halfW), MAT.wood);
      wall.position.set(sx * 0.075 * L, 0.525, 0);
      wall.castShadow = true;
      cabin.add(wall);
    }
    const roof = new THREE.Mesh(box(0.18 * L, 0.08, B * 0.48), MAT.woodDark);
    roof.position.y = 1.10;
    roof.castShadow = true;
    cabin.add(roof);
    for (const sx of [-0.03, 0.03]) {
      const win = new THREE.Mesh(box(0.012, 0.42, 0.38), MAT.window);
      win.position.set(sx * L, 0.56, -halfW - 0.045);
      cabin.add(win);
    }

    // 货舱遮篷（可按「屋顶」隐藏）
    const roofG = new THREE.Group();
    rig.add(roofG);
    const cx = 0.01 * L;
    for (const sx of [-0.21 * L, 0.23 * L]) {
      for (const s of [-1, 1]) {
        const post = new THREE.Mesh(cyl(0.055, 0.065, 1.15, 7), MAT.woodDark);
        post.position.set(sx, D + 0.575, s * B * 0.34);
        post.castShadow = true;
        roofG.add(post);
      }
    }
    for (const s of [-1, 1]) {
      const panel = new THREE.Mesh(box(0.47 * L, 0.07, B * 0.52), MAT.bamboo);
      panel.position.set(cx, D + 1.24, s * B * 0.25);
      panel.rotation.x = s * 0.28;
      panel.castShadow = true; panel.receiveShadow = true;
      roofG.add(panel);
    }
    const ridge = new THREE.Mesh(cyl(0.055, 0.055, 0.47 * L, 7), MAT.woodDark);
    ridge.rotation.z = Math.PI / 2;
    ridge.position.set(cx, D + 1.35, 0);
    ridge.castShadow = true;
    roofG.add(ridge);
    roofG.visible = roofVisible;
    rigInfo.roofGroup = roofG;
  }

  function buildCargo(L, B) {
    const D = CONST.hull.depth;
    const xMin = -0.20 * L, xMax = 0.22 * L;
    const zHalf = B * 0.285;
    const pitchX = 0.64, pitchZ = 0.46, pitchY = 0.31;
    const layers = 6;
    const slots = [];
    for (let ly = 0; ly < layers; ly++) {
      for (let z = -zHalf; z <= zHalf + 1e-6; z += pitchZ) {
        for (let x = xMin; x <= xMax + 1e-6; x += pitchX) {
          slots.push([x, 0.24 + 0.17 + ly * pitchY, z]);
        }
      }
    }
    // 先填中轴、再向两舷铺开；这样剖掉近侧后，另一侧也看得到货
    slots.sort((a, b) => (a[1] - b[1]) || (Math.abs(a[2]) - Math.abs(b[2])) || (a[0] - b[0]));
    const geo = new THREE.SphereGeometry(0.5, 8, 6);
    const m = new THREE.InstancedMesh(geo, MAT.cargo, Math.max(1, slots.length));
    const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion();
    const v = new THREE.Vector3(); const sc = new THREE.Vector3(0.62, 0.34, 0.44);
    slots.forEach((p, i) => { v.set(p[0], p[1], p[2]); m4.compose(v, q, sc); m.setMatrixAt(i, m4); });
    m.instanceMatrix.needsUpdate = true;
    m.count = 0;
    m.castShadow = true; m.receiveShadow = true;
    m.frustumCulled = false;
    rig.add(m);
    rigInfo.cargoMesh = m;
    rigInfo.cargoSlots = slots.length;
  }

  function setCargoCount(d) {
    if (!rigInfo.cargoMesh) return;
    const n = Math.max(0, Math.min(rigInfo.cargoSlots, Math.round((sim.p.load || 0) / BAG_SHI)));
    rigInfo.cargoMesh.count = n;
  }

  function setHotspotPositions(L, B) {
    const D = CONST.hull.depth;
    const V = CONST.visual;
    const mainX = 0.06 * L;
    const headX = 0.30 * L;
    const set = (id, x, y, z) => { const h = heat[id]; if (h) h.position.set(x, y, z); };
    set('wind', mainX, D + V.mainMast + 1.2, 0.3);
    set('hull', 0.28 * L, 0.55, -B / 2 - 0.28);
    set('mast', mainX, D + V.mainMast * 0.7, 0.3);
    set('sail', mainX, D + V.mainSailBase + 3.2, -B * 0.55 - 0.5);
    set('oar', -0.16 * L, D + 0.20, -(B / 2 + 2.3));
    set('rudder', -L / 2 - 0.65, 1.5, 0);
    set('anchor', L / 2 + 0.20, 1.25, -B * 0.4);
    set('cabin', -0.35 * L, D + 1.55, 0);
    set('bulkhead', 0.06 * L, D - 0.55, 0);
    set('cargo', 0, D + 0.45, 0);
  }

  function rebuildRig() {
    disposeRig();
    rigInfo = { sails: [], furled: [], oars: [], cargoMesh: null, cargoSlots: 0, roofGroup: null };
    const L = sim.p.L * CONST.zhangChi * CONST.chiM;
    const B = sim.p.B * CONST.chiM;
    buildHull(L, B);
    buildRigging(L, B);
    buildCargo(L, B);
    setHotspotPositions(L, B);
    const d = sim.derive();
    setCargoCount(d);
  }

  /* ================= 热点 ================= */

  const hotspotGeo = new THREE.SphereGeometry(0.10, 14, 10);
  const hotspotMat = new THREE.MeshBasicMaterial({
    color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false,
  });
  const hotspots = [];
  const heat = {};
  function addHotspot(id, parent) {
    const m = new THREE.Mesh(hotspotGeo, hotspotMat);
    m.renderOrder = 999;
    m.userData.hotspot = id;
    parent.add(m);
    hotspots.push(m);
    heat[id] = m;
    return m;
  }
  // 顺序与 PARTS 一致：船上的点挂 boat，水/岸挂 root
  for (const id of ['wind', 'hull', 'mast', 'sail', 'oar', 'rudder', 'anchor', 'cabin', 'bulkhead', 'cargo']) {
    addHotspot(id, boatHotspots);
  }
  addHotspot('water', root).position.set(3.8, 0.26, 7.5);
  addHotspot('bank', root).position.set(-8.9, 1.6, 5.2);

  rebuildRig();

  /* ================= 剖切 ================= */

  // 世界 X = 0：船体的纵中剖面。相机在 +X，切掉靠相机一侧，露出货舱/隔舱。
  const clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
  function setClipping(on, xPos) {
    clipPlane.constant = xPos;
    for (const m of clipMats) {
      m.clippingPlanes = on ? [clipPlane] : null;
      m.clipShadows = on;
      m.needsUpdate = true;
    }
  }

  /* ================= 每帧 ================= */

  const draftCeil = CONST.hull.depth;
  function update(dt, d) {
    // 船随吃水沉浮（超载时船体被压到甲板齐水，状态会给出警告）
    boat.position.y = -Math.min(d.draft, draftCeil);

    // 水面流动：航速越快，流纹越快
    waterU.uTime.value = sim.time;
    waterU.uFlow.value = 0.18 + 0.75 * Math.min(1, d.v / 4.5);

    // 货袋数量随载重变化（每袋 2 石，示意）
    if (rigInfo.cargoMesh) {
      const n = Math.max(0, Math.min(rigInfo.cargoSlots, Math.round((sim.p.load || 0) / BAG_SHI)));
      rigInfo.cargoMesh.count = n;
    }

    // 帆：升/落；升帆时有轻微鼓动
    const sailOn = !!sim.p.sail;
    for (const s of rigInfo.sails) {
      s.group.visible = sailOn;
      if (sailOn) s.group.rotation.y = Math.PI / 2 + Math.sin(sim.time * 1.1 + s.phase) * 0.035;
    }
    for (const f of rigInfo.furled) f.visible = !sailOn;

    // 橹：由 sim.theta 驱动，船走才划
    const amp = d.speed > 0.1 ? 0.16 : 0;
    for (const o of rigInfo.oars) {
      o.swing.rotation.y = Math.sin(sim.theta * 2 + o.phase) * amp;
    }

    // 遮篷（屋顶）与热点
    if (rigInfo.roofGroup) rigInfo.roofGroup.visible = roofVisible;
  }

  // 首次渲染前先摆好船位、货袋与帆
  update(0, sim.derive());

  return {
    root,
    hotspots,
    update,
    setClipping,
    setRoofVisible(on) {
      roofVisible = !!on;
      if (rigInfo.roofGroup) rigInfo.roofGroup.visible = roofVisible;
    },
    onParam(id) {
      if (id === 'L' || id === 'B' || id === 'sailArea') rebuildRig();
      else if (id === 'load') setCargoCount(sim.derive());
    },
  };
}
