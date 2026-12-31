/**
 * 海舟（遮洋浅船）三维场景
 *
 * 坐标约定（沿用舟车 / 漕舫）：
 *   · 船体在「本地坐标」里建：+X = 船头，Z = 船宽，Y 向上，船底 y = 0，舱面 y = D。
 *   · 整个 boat 组绕 Y 转 −90°，于是船头指向世界 +Z。
 *   · 水面在世界 y = 0；boat.position.y = −吃水，船随载重与破舱沉浮。
 *   · 剖切面用世界 X = 0（船体纵中剖面），切掉靠相机一侧，露出货舱、隔舱与压舱。
 *
 * 几何来源：
 *   · 船长 / 船宽来自 sim.p.L / sim.p.B（由原文两处 A 级数字相加后换算，见 data.js）。
 *   · 型深、方形系数、桅高、帆面积、隔舱数等为 E 级复原（见 data.js 的 CONST）。
 *   · 舷弧（船舷上翘）、舱口大小等为 E 级示意，由 CONST 里的型深与船宽推得。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  makeCanvas, woodTexture, stoneTexture, makeWater, box, cyl,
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

  // 海天：把壳里给水碓配的雾与天色调到海面（只改场景属性，不动共享文件）
  if (scene.background && scene.background.isColor) scene.background.set(0xa6bcc4);
  if (scene.fog) { scene.fog.color.set(0xa6bcc4); scene.fog.near = 48; scene.fog.far = 210; }

  const texWood = woodTexture('#7c5a37', '#4a3220');
  const texWoodDark = woodTexture('#453020', '#28190d');
  const texDeck = woodTexture('#a2824f', '#6b5230');
  const texStone = stoneTexture('#8e8980', '#5d5b55');
  const texSail = matTexture('#c9b284', '#9c8858');

  const MAT = {
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    deck: new THREE.MeshStandardMaterial({ map: texDeck, roughness: 0.88, metalness: 0.02 }),
    sail: new THREE.MeshStandardMaterial({ map: texSail, roughness: 0.96, metalness: 0, side: THREE.DoubleSide }),
    bamboo: new THREE.MeshStandardMaterial({ color: 0xbfa262, roughness: 0.95 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x35353b, roughness: 0.55, metalness: 0.72 }),
    cargo: new THREE.MeshStandardMaterial({ color: 0xd6c18a, roughness: 0.95 }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, color: 0x9b968b, roughness: 0.97, flatShading: true }),
    compass: new THREE.MeshStandardMaterial({ color: 0xe8e0cc, roughness: 0.55 }),
    needle: new THREE.MeshStandardMaterial({ color: 0xb03a2e, roughness: 0.6 }),
    water: new THREE.MeshStandardMaterial({
      color: 0x2f7f9c, roughness: 0.2, metalness: 0.05,
      transparent: true, opacity: 0.55, depthWrite: false,
    }),
    wind: new THREE.MeshStandardMaterial({
      color: 0xffffff, roughness: 0.9, transparent: true, opacity: 0.5, depthWrite: false,
    }),
    arrow: new THREE.MeshStandardMaterial({ color: 0xf0dfb4, roughness: 0.8, emissive: 0x2a2414 }),
  };

  const clipMats = [];
  const reg = (m) => { clipMats.push(m); return m; };
  for (const k of ['wood', 'woodDark', 'deck', 'sail', 'bamboo', 'iron', 'cargo', 'stone', 'compass', 'needle']) reg(MAT[k]);

  /* ================= 海面（静态） ================= */

  const { material: waterMat, uniforms: waterU } = makeWater({ color: 0x2c6f8c, foam: 0xdfeaea });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(700, 700, 40, 40), waterMat);
  sea.rotation.x = -Math.PI / 2;
  root.add(sea);

  /* ================= 船：可重建的 rig ================= */

  const boat = new THREE.Group();
  boat.rotation.y = -Math.PI / 2;   // 船头（本地 +X）→ 世界 +Z
  root.add(boat);

  const rig = new THREE.Group();
  boat.add(rig);

  const boatHotspots = new THREE.Group();
  boat.add(boatHotspots);

  let rigInfo = {
    sails: [], furled: [], rudder: null, cargoMesh: null, cargoSlots: 0,
    ballastMesh: null, ballastSlots: 0, floodMesh: null, roofGroup: null,
    beamMesh: null, mastX: 0, cargoShown: 0, ballastShown: 0, cargoPerLayer: 0,
  };
  let roofVisible = true;

  function disposeGroup(g) {
    while (g.children.length) {
      const c = g.children.pop();
      c.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    }
  }

  /* ---------- 船形 ---------- */

  function hullHalfWidths(L, B) {
    return {
      sternHalf: B * CONST.hull.sternRatio / 2,
      bowHalf: B * CONST.hull.bowRatio / 2,
      halfB: B / 2,
      taper: CONST.hull.taper * L,
    };
  }

  /** 船体在本地 x 处的半宽（用于横梁、隔舱宽度）。 */
  function halfWidthAt(x, L, B) {
    const w = hullHalfWidths(L, B);
    const hw = Math.abs(x);
    const mid = L / 2 - w.taper;
    if (hw <= mid) return w.halfB;
    const k = 1 - (hw - mid) / w.taper;
    return x > 0 ? w.bowHalf + k * (w.halfB - w.bowHalf)
                 : w.sternHalf + k * (w.halfB - w.sternHalf);
  }

  /** 舷弧：舱面以上船舷上翘的高度（E 级示意，由型深推得）。 */
  function sheerAt(x, L, D) {
    const t = Math.min(1, Math.abs(x) / (L / 2));
    const k = t * t;
    return D * (0.05 + (x > 0 ? 0.24 : 0.13) * k);
  }

  function hullPlanShape(L, B) {
    const w = hullHalfWidths(L, B);
    const s = new THREE.Shape();
    s.moveTo(-L / 2, -w.sternHalf);
    s.lineTo(-L / 2 + w.taper, -w.halfB);
    s.lineTo(L / 2 - w.taper, -w.halfB);
    s.lineTo(L / 2, -w.bowHalf);
    s.lineTo(L / 2, w.bowHalf);
    s.lineTo(L / 2 - w.taper, w.halfB);
    s.lineTo(-L / 2 + w.taper, w.halfB);
    s.lineTo(-L / 2, w.sternHalf);
    s.closePath();
    return s;
  }

  function makePlanExtrude(L, B, depth, holes, y, mat) {
    const s = hullPlanShape(L, B);
    for (const h of holes || []) {
      const p = new THREE.Path();
      p.moveTo(h.x0, -h.hz);
      p.lineTo(h.x1, -h.hz);
      p.lineTo(h.x1, h.hz);
      p.lineTo(h.x0, h.hz);
      p.closePath();
      s.holes.push(p);
    }
    const geo = new THREE.ExtrudeGeometry(s, {
      depth, bevelEnabled: false, steps: 1, curveSegments: 1,
    });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = y;
    mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
  }

  function addWall(x1, z1, x2, z2, h, mat, y0 = 0, thick = 0.13) {
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, h, thick), mat);
    m.position.set((x1 + x2) / 2, y0 + h / 2, (z1 + z2) / 2);
    m.rotation.y = -Math.atan2(dz, dx);
    m.castShadow = true; m.receiveShadow = true;
    rig.add(m);
    return m;
  }

  /* ---------- 船体、舷弧、隔舱、货舱 ---------- */

  function buildHull(L, B) {
    const D = CONST.hull.depth;
    const w = hullHalfWidths(L, B);
    const holdX0 = CONST.hull.holdX0 * L;
    const holdX1 = CONST.hull.holdX1 * L;

    // 船底
    const bottom = makePlanExtrude(L, B, 0.18, null, 0, MAT.woodDark);
    rig.add(bottom);

    // 两舷：尾段斜收 → 中段直 → 首段斜收
    for (const s of [-1, 1]) {
      addWall(-L / 2, s * w.sternHalf, -L / 2 + w.taper, s * w.halfB, D, MAT.wood);
      addWall(-L / 2 + w.taper, s * w.halfB, L / 2 - w.taper, s * w.halfB, D, MAT.wood);
      addWall(L / 2 - w.taper, s * w.halfB, L / 2, s * w.bowHalf, D, MAT.wood);
    }
    // 首尾封板
    for (const [x, hw] of [[-L / 2, w.sternHalf], [L / 2, w.bowHalf]]) {
      const t = new THREE.Mesh(box(0.14, D, 2 * hw + 0.12), MAT.woodDark);
      t.position.set(x - Math.sign(x) * 0.02, D / 2, 0);
      t.castShadow = true; t.receiveShadow = true;
      rig.add(t);
    }

    // 舷弧：舱面之上的舷墙，首高尾低（E 级示意）
    for (const s of [-1, 1]) {
      const xs = [-0.5, -0.36, -0.18, 0, 0.18, 0.36, 0.5].map((k) => k * L);
      for (let i = 0; i < xs.length - 1; i++) {
        const x0 = xs[i], x1 = xs[i + 1];
        const h = Math.max(sheerAt(x0, L, D), sheerAt(x1, L, D)) + 0.06;
        addWall(x0, s * halfWidthAt(x0, L, B), x1, s * halfWidthAt(x1, L, B),
          h, MAT.wood, D, 0.11);
      }
      // 舷边压条
      const rail = new THREE.Mesh(box((L / 2 - w.taper) * 1.72, 0.13, 0.18), MAT.woodDark);
      rail.position.set(0, D + 0.02, s * w.halfB);
      rail.castShadow = true;
      rig.add(rail);
    }

    // 甲板（留一个货舱口）
    const hatch = { x0: -0.26 * L, x1: 0.30 * L, hz: 0.31 * B };
    const deck = makePlanExtrude(L * 0.985, B * 0.975, 0.10, [hatch], D - 0.10, MAT.deck);
    rig.add(deck);
    // 舱口围板
    for (const s of [-1, 1]) {
      const coaming = new THREE.Mesh(box(hatch.x1 - hatch.x0 + 0.3, 0.24, 0.12), MAT.woodDark);
      coaming.position.set((hatch.x0 + hatch.x1) / 2, D + 0.07, s * hatch.hz);
      coaming.castShadow = true;
      rig.add(coaming);
    }
    for (const x of [hatch.x0, hatch.x1]) {
      const coaming = new THREE.Mesh(box(0.12, 0.24, 2 * hatch.hz), MAT.woodDark);
      coaming.position.set(x, D + 0.07, 0);
      coaming.castShadow = true;
      rig.add(coaming);
    }

    // 水密隔舱：8 个舱、7 道横板（E 级示意）
    const nComp = CONST.compartments.count;
    const thick = CONST.compartments.thickness;
    const compLen = (holdX1 - holdX0) / nComp;
    for (let i = 1; i < nComp; i++) {
      const x = holdX0 + i * compLen;
      const bh = D - 0.34;
      const b = new THREE.Mesh(box(thick, bh, halfWidthAt(x, L, B) * 1.72), MAT.woodDark);
      b.position.set(x, 0.20 + bh / 2, 0);
      b.castShadow = true; b.receiveShadow = true;
      rig.add(b);
    }

    // 甲板横梁：梁头一十四座（《漕舫》对照，E 级示意）
    {
      const geo = new THREE.BoxGeometry(0.18, 0.17, 1);
      const im = new THREE.InstancedMesh(geo, MAT.woodDark, 14);
      const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion();
      const v = new THREE.Vector3(); const sc = new THREE.Vector3();
      for (let i = 0; i < 14; i++) {
        const x = (-0.44 + (0.88 * i) / 13) * L;
        const len = halfWidthAt(x, L, B) * 1.66;
        v.set(x, D + 0.06, 0);
        sc.set(1, 1, len);
        m4.compose(v, q, sc);
        im.setMatrixAt(i, m4);
      }
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = true; im.receiveShadow = true;
      rig.add(im);
      rigInfo.beamMesh = im;
    }
  }

  /* ---------- 帆装、舵、腰舵、罗经、尾楼 ---------- */

  function buildRigging(L, B) {
    const D = CONST.hull.depth;
    const V = CONST.visual;
    const mainX = 0.02 * L;
    const headX = 0.32 * L;
    rigInfo.mastX = mainX;

    // 双桅：桅自龙骨上方立起，穿过舱面（E 级复原）
    for (const [x, h, rad] of [[mainX, V.mainMast, 1], [headX, V.headMast, 0.7]]) {
      const len = D + h - 0.2;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.20 * rad, 0.30 * rad, len, 12), MAT.woodDark);
      m.position.set(x, 0.2 + len / 2, 0);
      m.castShadow = true; m.receiveShadow = true;
      rig.add(m);
      // 甲板上的桅座
      const step = new THREE.Mesh(box(1.0 * rad, 0.34, 1.0 * rad), MAT.wood);
      step.position.set(x, D + 0.1, 0);
      step.castShadow = true; step.receiveShadow = true;
      rig.add(step);
      // 桅顶小盘
      const top = new THREE.Mesh(cyl(0.26 * rad, 0.26 * rad, 0.12, 8), MAT.woodDark);
      top.position.set(x, D + h - 0.3, 0);
      rig.add(top);
    }

    // 中腰大横梁：出头数尺，贯插腰舱（《海舟》）
    {
      const beam = new THREE.Mesh(box(0.38, 0.32, B + 2.4), MAT.woodDark);
      beam.position.set(-0.02 * L, D - 0.42, 0);
      beam.castShadow = true; beam.receiveShadow = true;
      rig.add(beam);
    }

    // 梢舵（船尾）：舵杆用铁力木
    {
      const g = new THREE.Group();
      g.position.set(-L / 2 - 0.22, 0, 0);
      rig.add(g);
      const board = new THREE.Mesh(box(0.17, 3.4, 1.15), MAT.woodDark);
      board.position.y = 1.5;
      board.castShadow = true;
      g.add(board);
      const stock = new THREE.Mesh(cyl(0.09, 0.09, 1.9, 8), MAT.woodDark);
      stock.position.y = 3.5;
      g.add(stock);
      const tiller = new THREE.Mesh(box(2.1, 0.11, 0.13), MAT.wood);
      tiller.position.set(1.0, 4.35, 0);
      tiller.castShadow = true;
      g.add(tiller);
      rigInfo.rudder = g;
    }

    // 腰舵：阔板斫成刀形，插入水中；两舷各一，遇浅可提
    {
      const s = new THREE.Shape();
      s.moveTo(-0.95, 2.92);
      s.lineTo(0.95, 2.92);
      s.lineTo(0, 0.55);
      s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false, steps: 1, curveSegments: 1 });
      geo.translate(0, 0, -0.08);
      for (const side of [-1, 1]) {
        const blade = new THREE.Mesh(geo, MAT.woodDark);
        blade.position.set(-0.02 * L, 0, side * (B / 2 + 0.2));
        blade.castShadow = true;
        rig.add(blade);
        // 横柄：拴在大横梁上
        const handle = new THREE.Mesh(cyl(0.07, 0.07, 1.8, 7), MAT.wood);
        handle.rotation.z = Math.PI / 2;
        handle.position.set(-0.02 * L, 2.98, side * (B / 2 + 0.2));
        rig.add(handle);
      }
    }

    // 尾楼（舵楼）
    {
      const cabin = new THREE.Group();
      cabin.position.set(-0.40 * L, D, 0);
      rig.add(cabin);
      const halfW = B * 0.20;
      for (const s of [-1, 1]) {
        const wall = new THREE.Mesh(box(0.15 * L, 1.15, 0.07), MAT.wood);
        wall.position.set(0, 0.575, s * halfW);
        wall.castShadow = true; wall.receiveShadow = true;
        cabin.add(wall);
      }
      for (const sx of [-1, 1]) {
        const wall = new THREE.Mesh(box(0.07, 1.15, 2 * halfW), MAT.wood);
        wall.position.set(sx * 0.075 * L, 0.575, 0);
        wall.castShadow = true; wall.receiveShadow = true;
        cabin.add(wall);
      }
      const roof = new THREE.Mesh(box(0.20 * L, 0.09, B * 0.50), MAT.woodDark);
      roof.position.y = 1.20;
      roof.castShadow = true;
      cabin.add(roof);
      rigInfo.roofGroup = roof;
    }

    // 首楼（head platform）与罗经盘：首尾各一（《海舟》）
    {
      const plat = new THREE.Mesh(box(0.13 * L, 0.5, B * 0.56), MAT.deck);
      plat.position.set(0.40 * L, D + 0.25, 0);
      plat.castShadow = true; plat.receiveShadow = true;
      rig.add(plat);
      for (const s of [-1, 1]) {
        const rail = new THREE.Mesh(box(0.13 * L, 0.30, 0.1), MAT.woodDark);
        rail.position.set(0.40 * L, D + 0.65, s * B * 0.28);
        rig.add(rail);
      }
    }
    for (const [x, y] of [[-0.40 * L, D + 1.34], [0.40 * L, D + 0.62]]) {
      const bowl = new THREE.Mesh(cyl(0.42, 0.46, 0.16, 16), MAT.woodDark);
      bowl.position.set(x, y, 0);
      bowl.castShadow = true;
      rig.add(bowl);
      const face = new THREE.Mesh(cyl(0.36, 0.36, 0.05, 16), MAT.compass);
      face.position.set(x, y + 0.10, 0);
      rig.add(face);
      const needle = new THREE.Mesh(box(0.56, 0.035, 0.05), MAT.needle);
      needle.position.set(x, y + 0.14, 0);
      rig.add(needle);
    }

    // 竹筒贮淡水（数石，够舟中人两日之需）
    for (let i = 0; i < 4; i++) {
      const tube = new THREE.Mesh(cyl(0.24, 0.24, 1.9, 8), MAT.bamboo);
      tube.rotation.z = Math.PI / 2;
      tube.position.set(-0.30 * L + (i % 2) * 0.55, D + 0.3 + Math.floor(i / 2) * 0.5, 0.55 + (i % 2) * 0.5);
      tube.castShadow = true;
      rig.add(tube);
    }
  }

  /* ---------- 帆（随帆面积重建） ---------- */

  function disposeSails() {
    for (const g of rigInfo.sails) { rig.remove(g.group); disposeGroup(g.group); }
    for (const g of rigInfo.furled) { rig.remove(g); disposeGroup(g); }
    rigInfo.sails = [];
    rigInfo.furled = [];
  }

  function buildSails(L, B) {
    disposeSails();
    const V = CONST.visual;
    const area = Math.max(0, sim.p.sailArea || 0);

    const makeSail = (mastX, widthFactor, share, baseH, mastH, phase) => {
      const a = area * share;
      const maxH = Math.max(0.6, mastH - baseH - 0.4);
      // 帆宽由「面积 ÷ 可用高度」定，并限在船宽的 0.9～3.0 倍之间（E 级示意）
      let width = Math.min(Math.max(a / maxH, 0.9 * B), 3.0 * B);
      let h = Math.min(maxH, a / Math.max(width, 0.01));
      h = Math.max(0.5, h);
      width = Math.max(0.8, width);

      const g = new THREE.Group();
      g.position.set(mastX + 0.14, CONST.hull.depth + baseH, 0);
      g.rotation.y = Math.PI / 2;    // 帆面与船中线垂直（顺风正横）
      rig.add(g);

      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(width, h), MAT.sail);
      cloth.position.y = h / 2;
      cloth.castShadow = true;
      g.add(cloth);

      const n = Math.max(2, Math.min(13, Math.round(h / 0.95)));
      for (let i = 0; i <= n; i++) {
        const batten = new THREE.Mesh(box(width + 0.18, 0.06, 0.10), MAT.woodDark);
        batten.position.set(0, (i / n) * h, 0);
        g.add(batten);
      }
      const yard = new THREE.Mesh(cyl(0.06, 0.06, width + 0.6, 6), MAT.woodDark);
      yard.rotation.x = Math.PI / 2;
      yard.position.set(0, h + 0.09, 0);
      g.add(yard);

      rigInfo.sails.push({ group: g, phase });
    };

    const makeFurled = (mastX, widthFactor, mastH) => {
      const bundle = new THREE.Mesh(cyl(0.17, 0.17, Math.max(1.2, B * widthFactor * 0.8), 8), MAT.sail);
      bundle.rotation.x = Math.PI / 2;
      bundle.position.set(mastX + 0.14, CONST.hull.depth + mastH - 1.2, 0);
      bundle.castShadow = true;
      rig.add(bundle);
      rigInfo.furled.push(bundle);
    };

    makeSail(rigInfo.mastX, CONST.sail.mainWidthFactor, CONST.sail.mainShare, V.mainSailBase, V.mainMast, 0);
    makeSail(0.32 * L, CONST.sail.headWidthFactor, CONST.sail.headShare, V.headSailBase, V.headMast, 1.7);
    makeFurled(rigInfo.mastX, CONST.sail.mainWidthFactor, V.mainMast);
    makeFurled(0.32 * L, CONST.sail.headWidthFactor, V.headMast);
  }

  /* ---------- 货与压舱 ---------- */

  const BAG_SHI = 20;     // 每只粮袋示意 20 石（E）
  const STONE_T = 1.8;    // 每块压舱石示意 1.8 t（E）

  /** 从一组槽位里均匀挑 n 个（避免货只堆在一头）。 */
  function pickEven(slots, n) {
    if (n <= 0) return [];
    if (n >= slots.length) return slots.slice();
    const out = [];
    for (let i = 0; i < n; i++) {
      out.push(slots[Math.round((i * (slots.length - 1)) / (n - 1 || 1))]);
    }
    return out;
  }

  function buildCargo(L, B) {
    const holdX0 = CONST.hull.holdX0 * L;
    const holdX1 = CONST.hull.holdX1 * L;
    const hz = CONST.hull.holdHalfZ * B;

    // 货袋：铺在压舱石之上；槽位分四排，排位避开剖切面，避免出现「半个袋子」
    const rowsZ = [-hz * 0.31, hz * 0.31, -hz * 0.80, hz * 0.80];
    const layers = [];
    for (let ly = 0; ly < 2; ly++) {
      const one = [];
      for (let z of rowsZ) {
        for (let x = holdX0 + 0.9; x <= holdX1 - 0.7; x += 1.45) {
          one.push([x, 0.95 + ly * 0.92, z]);
        }
      }
      layers.push(one);
    }
    const perLayer = layers[0].length;
    const all = [];
    layers.forEach((ly) => all.push(...ly));

    const geo = new THREE.SphereGeometry(0.5, 8, 6);
    const m = new THREE.InstancedMesh(geo, MAT.cargo, Math.max(1, all.length));
    const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion();
    const v = new THREE.Vector3(); const sc = new THREE.Vector3(1.36, 0.84, 0.54);
    all.forEach((p, i) => { v.set(p[0], p[1], p[2]); m4.compose(v, q, sc); m.setMatrixAt(i, m4); });
    m.instanceMatrix.needsUpdate = true;
    m.count = 0;
    m.castShadow = true; m.receiveShadow = true;
    m.frustumCulled = false;
    rig.add(m);
    rigInfo.cargoMesh = m;
    rigInfo.cargoSlots = all.length;
    rigInfo.cargoPerLayer = perLayer;

    // 压舱石：舱底一层
    const stones = [];
    for (let z of rowsZ) {
      for (let x = holdX0 + 0.6; x <= holdX1 - 0.4; x += 1.25) {
        stones.push([x, 0.42, z]);
      }
    }
    const sgeo = new THREE.IcosahedronGeometry(0.42, 0);
    const sm = new THREE.InstancedMesh(sgeo, MAT.stone, Math.max(1, stones.length));
    const e = new THREE.Euler();
    let seed = 20261231;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    stones.forEach((p, i) => {
      e.set(rnd() * 3, rnd() * 3, rnd() * 3);
      q.setFromEuler(e);
      v.set(p[0], p[1], p[2]);
      sc.set(0.8 + rnd() * 0.5, 0.55 + rnd() * 0.4, 0.8 + rnd() * 0.5);
      m4.compose(v, q, sc);
      sm.setMatrixAt(i, m4);
    });
    sm.instanceMatrix.needsUpdate = true;
    sm.count = 0;
    sm.castShadow = true; sm.receiveShadow = true;
    sm.frustumCulled = false;
    rig.add(sm);
    rigInfo.ballastMesh = sm;
    rigInfo.ballastSlots = stones.length;

    // 破舱时舱内的积水（示意）
    const nComp = CONST.compartments.count;
    const holdLen = (holdX1 - holdX0) / nComp;
    const flood = new THREE.Mesh(box(holdLen * 0.92, 1, B * 0.62), MAT.water);
    flood.position.set(holdX0 + holdLen * 3.5, 0.5, 0);
    flood.visible = false;
    rig.add(flood);
    rigInfo.floodMesh = flood;
  }

  function setCargoCount() {
    if (!rigInfo.cargoMesh) return;
    const n = Math.max(0, Math.min(rigInfo.cargoSlots, Math.round((sim.p.load || 0) / BAG_SHI)));
    const per = rigInfo.cargoPerLayer;
    const shown = [];
    for (let li = 0; li < 2; li++) {
      const m = Math.min(per, n - li * per);
      if (m <= 0) break;
      const base = li * per;
      const slots = [];
      for (let i = 0; i < per; i++) slots.push(base + i);
      shown.push(...pickEven(slots, m));
    }
    // 把被选中的槽位搬到前面
    const all = rigInfo.cargoMesh;
    const tmp = all.instanceMatrix.array.slice();
    const m4 = new THREE.Matrix4();
    shown.forEach((idx, i) => {
      m4.fromArray(tmp.slice(idx * 16, idx * 16 + 16));
      all.setMatrixAt(i, m4);
    });
    all.instanceMatrix.needsUpdate = true;
    all.count = shown.length;
    rigInfo.cargoShown = shown.length;
  }

  function setBallastCount() {
    if (!rigInfo.ballastMesh) return;
    const n = Math.max(0, Math.min(rigInfo.ballastSlots, Math.round((sim.p.ballast || 0) / STONE_T)));
    const all = rigInfo.ballastMesh;
    const tmp = all.instanceMatrix.array.slice();
    const m4 = new THREE.Matrix4();
    const keep = [];
    for (let i = 0; i < n; i++) {
      const idx = Math.round((i * (rigInfo.ballastSlots - 1)) / (n - 1 || 1));
      keep.push(tmp.slice(idx * 16, idx * 16 + 16));
    }
    keep.forEach((arr, i) => {
      m4.fromArray(arr);
      all.setMatrixAt(i, m4);
    });
    all.instanceMatrix.needsUpdate = true;
    all.count = keep.length;
    rigInfo.ballastShown = keep.length;
  }

  /* ---------- 季风：风流线与风向标 ---------- */

  const WIND_N = 26;
  const windGeo = new THREE.BoxGeometry(0.16, 0.05, 3.4);
  const windMesh = new THREE.InstancedMesh(windGeo, MAT.wind, WIND_N);
  windMesh.frustumCulled = false;
  root.add(windMesh);
  const windState = [];
  {
    let seed = 77003;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let i = 0; i < WIND_N; i++) {
      windState.push({
        x: (rnd() - 0.5) * 30,
        y: 1.4 + rnd() * 5.2,
        z: (rnd() - 0.5) * 84,
        s: 0.6 + rnd() * 0.9,
      });
    }
  }
  // 风向标（船尾上方的箭头）
  const windArrow = new THREE.Group();
  windArrow.position.set(0, 5.6, -15.5);
  root.add(windArrow);
  {
    const shaft = new THREE.Mesh(cyl(0.10, 0.10, 3.4, 8), MAT.arrow);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = -1.7;
    windArrow.add(shaft);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.0, 10), MAT.arrow);
    head.rotation.x = Math.PI / 2;
    head.position.z = 0.5;
    windArrow.add(head);
  }

  const windColorFair = new THREE.Color(0xf0dfb4);
  const windColorHead = new THREE.Color(0x9fc0d4);

  /* ---------- 热点 ---------- */

  const hotspotGeo = new THREE.SphereGeometry(0.13, 14, 10);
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
  // 顺序与 PARTS 一致
  for (const id of ['hull', 'bulkhead', 'ballast', 'mast', 'sail', 'rudder', 'waistRudder', 'compass', 'cargo']) {
    addHotspot(id, boatHotspots);
  }
  addHotspot('monsoon', root);
  addHotspot('sea', root);

  /* ---------- 重建 ---------- */

  function setHotspotPositions(L, B) {
    const D = CONST.hull.depth;
    const V = CONST.visual;
    const mainX = rigInfo.mastX;
    const holdX0 = CONST.hull.holdX0 * L;
    const holdLen = (CONST.hull.holdX1 - CONST.hull.holdX0) * L / CONST.compartments.count;
    const set = (id, x, y, z) => { const h = heat[id]; if (h) h.position.set(x, y, z); };
    set('hull', 0.16 * L, 1.1, -(B / 2 + 0.34));
    set('bulkhead', holdX0 + holdLen * 4, 1.25, B * 0.30);
    set('ballast', holdX0 + holdLen * 1.2, 0.55, B * 0.26);
    set('mast', mainX, D + V.mainMast * 0.62, 0.36);
    set('sail', mainX + 0.2, D + V.mainSailBase + 4.2, -(B * 0.5 + 1.9));
    set('rudder', -L / 2 - 0.7, 2.0, 0);
    set('waistRudder', -0.02 * L, 1.7, -(B / 2 + 0.62));
    set('compass', -0.40 * L, D + 1.5, 0);
    set('cargo', holdX0 + holdLen * 6, 1.5, B * 0.24);
  }

  function rebuildRig() {
    disposeGroup(rig);
    rigInfo.sails = []; rigInfo.furled = [];
    rigInfo.cargoMesh = null; rigInfo.cargoSlots = 0; rigInfo.cargoPerLayer = 0;
    rigInfo.cargoShown = 0; rigInfo.ballastShown = 0;
    rigInfo.ballastMesh = null; rigInfo.ballastSlots = 0;
    rigInfo.floodMesh = null; rigInfo.beamMesh = null; rigInfo.roofGroup = null;
    rigInfo.rudder = null;

    const L = sim.p.L * CONST.zhangChi * CONST.chiM;
    const B = sim.p.B * CONST.chiM;
    buildHull(L, B);
    buildRigging(L, B);
    buildCargo(L, B);
    buildSails(L, B);
    setHotspotPositions(L, B);
    setCargoCount();
    setBallastCount();
    if (rigInfo.roofGroup) rigInfo.roofGroup.visible = roofVisible;
  }

  rebuildRig();

  /* ================= 剖切 ================= */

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

  const windM4 = new THREE.Matrix4();
  const windQ = new THREE.Quaternion();
  const windV = new THREE.Vector3();
  const windS = new THREE.Vector3();

  function update(dt, d) {
    // 船随吃水沉浮（破舱后按破舱吃水算）
    boat.position.y = -Math.min(d.effDraft, CONST.hull.depth);

    // 海面流动：航速越快，流纹越快
    waterU.uTime.value = sim.time;
    waterU.uFlow.value = 0.16 + 0.8 * Math.min(1, d.v / 4.5);

    // 帆：升/落；逆风时把篷转成抢风角
    const sailOn = !!sim.p.sail;
    const headWind = !sim.p.monsoon;
    for (const s of rigInfo.sails) {
      s.group.visible = sailOn;
      if (sailOn) {
        s.group.rotation.y = Math.PI / 2 + (headWind ? -0.55 : 0.06) + Math.sin(sim.time * 1.1 + s.phase) * 0.035;
      }
    }
    for (const f of rigInfo.furled) f.visible = !sailOn;

    // 舵：船走才有来流，舵才摆得动
    if (rigInfo.rudder) {
      const amp = d.speed > 0.1 ? 0.16 : 0;
      rigInfo.rudder.rotation.y = Math.sin(sim.theta * 0.7) * amp;
    }

    // 货与压舱数量（数量在参数变化时重算，这里只同步 count）
    if (rigInfo.cargoMesh) rigInfo.cargoMesh.count = rigInfo.cargoShown || 0;
    if (rigInfo.ballastMesh) rigInfo.ballastMesh.count = rigInfo.ballastShown || 0;

    // 破舱：舱内积水显形，水面升到破舱吃水
    if (rigInfo.floodMesh) {
      const on = !!d.breached;
      rigInfo.floodMesh.visible = on;
      if (on) {
        const h = Math.max(0.05, Math.min(d.effDraft, CONST.hull.depth));
        rigInfo.floodMesh.scale.y = h;
        rigInfo.floodMesh.position.y = h / 2;
      }
    }

    // 季风：风流线顺着风向走；风向标指顺/逆
    const dir = headWind ? -1 : 1;
    const col = headWind ? windColorHead : windColorFair;
    for (let i = 0; i < WIND_N; i++) {
      const w = windState[i];
      w.z += dir * (2.2 + d.windEffective * 0.85) * w.s * dt;
      if (w.z > 42) w.z -= 84;
      if (w.z < -42) w.z += 84;
      windV.set(w.x, w.y, w.z);
      windS.set(1, 1, w.s * (0.6 + d.windEffective / 12));
      windM4.compose(windV, windQ, windS);
      windMesh.setMatrixAt(i, windM4);
      windMesh.setColorAt(i, col);
    }
    windMesh.instanceMatrix.needsUpdate = true;
    if (windMesh.instanceColor) windMesh.instanceColor.needsUpdate = true;
    windArrow.rotation.y = headWind ? Math.PI : 0;
    MAT.arrow.color.copy(col);
    MAT.wind.opacity = 0.22 + 0.42 * Math.min(1, d.windEffective / 12);

    // 尾楼屋顶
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
      if (id === 'L' || id === 'B') rebuildRig();
      else if (id === 'sailArea') {
        const L = sim.p.L * CONST.zhangChi * CONST.chiM;
        const B = sim.p.B * CONST.chiM;
        buildSails(L, B);
      } else if (id === 'load') setCargoCount();
      else if (id === 'ballast') setBallastCount();
    },
  };
}
