/**
 * 煤炭三维场景
 *
 * 坐标：X 自左向右为地表工序列（风箱 → 井口 → 煤堆），Y 向上，Z 为前后。
 * 井筒在原点，向下开掘；剖切面沿 Z 切：法向 (0,0,-1)，保留 z < 切面 的后半边，
 * 从 +Z 看进去即可看到井筒内部：支护木架、攀梯、竹管排毒、翻车、水车、
 * 通风风管、采煤面、井底积水与井下煤车。
 *
 * 几何自洽：
 *   · 井筒是方井：土体上的方形空腔（void）四周由四片井壁衬住，角部不留缝；
 *   · 井筒的视觉深度按 1:8 垂直压缩（visual.depthScale），井越深，井筒越长，
 *     支护木架、攀梯、采煤面、井底水位与地面以下的一切随之移动；
 *   · 土体与地表是一整块带方形孔洞的挤出体，孔洞即井口，剖切时整块一起切开；
 *   · 采煤面即井底后壁暴露的煤层（原文「或一井而下，炭纵横广有」）；
 *   · 翻车由井底水轮驱动（宋元以降水转翻车之制），把井水排到地面。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture,
  box, cyl, makeCanvas,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 煤：黑灰颗粒。 */
function coalTexture() {
  const c = makeCanvas(128);
  const g = c.getContext('2d');
  g.fillStyle = '#1f1d1b';
  g.fillRect(0, 0, 128, 128);
  const rnd = seeded(2027);
  for (let i = 0; i < 800; i++) {
    const v = 26 + rnd() * 46;
    g.fillStyle = `rgb(${Math.round(v)},${Math.round(v - 2)},${Math.max(0, Math.round(v - 7))})`;
    g.globalAlpha = 0.12 + rnd() * 0.26;
    g.beginPath();
    g.arc(rnd() * 128, rnd() * 128, 0.5 + rnd() * 2.3, 0, TAU);
    g.fill();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 土层：水平层理（砂岩、黏土、煤线）。 */
function strataTexture() {
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  const bands = [
    ['#6b5b45', 34], ['#7b6a50', 26], ['#5a4c3a', 22], ['#8a7659', 30],
    ['#4e4335', 18], ['#6f5f49', 28], ['#3f372c', 20], ['#7f6d53', 30],
    ['#5f5241', 24], ['#4a4033', 14],
  ];
  let y = 0;
  const rnd = seeded(613);
  for (const [col, h] of bands) {
    g.fillStyle = col;
    g.fillRect(0, y, 256, h);
    g.globalAlpha = 0.10 + rnd() * 0.16;
    for (let i = 0; i < 90; i++) {
      g.fillStyle = rnd() > 0.5 ? '#9c8a6c' : '#3b3327';
      const r = rnd() * 3.4;
      g.beginPath();
      g.arc(rnd() * 256, y + rnd() * h, r, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
    y += h;
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 矩形带方形孔洞的挤出板：外轮廓挖去一个方孔，挤出成板（孔即竖井）。 */
function slabWithHole(outerW, outerD, holeW, holeD, depth) {
  const shape = new THREE.Shape();
  shape.moveTo(-outerW / 2, -outerD / 2);
  shape.lineTo(outerW / 2, -outerD / 2);
  shape.lineTo(outerW / 2, outerD / 2);
  shape.lineTo(-outerW / 2, outerD / 2);
  shape.closePath();
  const hole = new THREE.Path();
  const hw = holeW / 2, hd = holeD / 2;
  hole.moveTo(-hw, -hd);
  hole.lineTo(-hw, hd);
  hole.lineTo(hw, hd);
  hole.lineTo(hw, -hd);
  hole.closePath();
  shape.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.rotateX(Math.PI / 2);   // 挤出方向 +Z → -Y（向下）
  return geo;
}

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const L = CONST.layout;
  const VS = CONST.visual;

  /* ================= 材质 ================= */

  const texCoal = coalTexture();
  const texStrata = strataTexture();
  const texStrataSide = texStrata.clone();
  texStrataSide.needsUpdate = true;
  texStrataSide.repeat.set(0.05, 0.22);
  const texGround = groundTexture();
  const texGroundBig = texGround.clone();
  texGroundBig.needsUpdate = true;
  texGroundBig.repeat.set(0.045, 0.045);
  const texStone = stoneTexture();
  const texWood = woodTexture();
  const texWoodDark = woodTexture('#5a452c', '#332515');

  const MAT = {
    ground: new THREE.MeshStandardMaterial({ map: texGroundBig, color: 0xb9a888, roughness: 1 }),
    earth: new THREE.MeshStandardMaterial({
      map: texStrataSide, color: 0xa08f74, roughness: 1, side: THREE.DoubleSide,
    }),
    rock: new THREE.MeshStandardMaterial({
      map: texStone, color: 0x6f685c, roughness: 0.98, side: THREE.DoubleSide,
    }),
    lining: new THREE.MeshStandardMaterial({
      map: texWoodDark, color: 0x8a7250, roughness: 0.95, side: THREE.DoubleSide,
    }),
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.9 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.92 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3c3c40, roughness: 0.5, metalness: 0.72 }),
    coal: new THREE.MeshStandardMaterial({ map: texCoal, color: 0x2b2825, roughness: 0.95 }),
    coalBig: new THREE.MeshStandardMaterial({ map: texCoal, color: 0x35322e, roughness: 0.9 }),
    bamboo: new THREE.MeshStandardMaterial({ color: 0x7d7440, roughness: 0.85 }),
    water: new THREE.MeshStandardMaterial({
      color: 0x3f6f7d, roughness: 0.18, metalness: 0.12, transparent: true, opacity: 0.82,
    }),
    rock2: new THREE.MeshStandardMaterial({ map: texStone, color: 0x9a9284, roughness: 0.98 }),
    hotspot: new THREE.MeshBasicMaterial({
      color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false,
    }),
  };
  // 剖切盖片：剖开后露出实心地层截面（不参与剖切本身）
  const texCut = texStrata.clone();
  texCut.needsUpdate = true;
  texCut.repeat.set(0.05, 0.22);
  MAT.cut = new THREE.MeshStandardMaterial({
    map: texCut, color: 0xa08f74, roughness: 1, side: THREE.DoubleSide,
  });
  MAT.dust = new THREE.PointsMaterial({
    color: 0xd8cbb0, size: 0.05, sizeAttenuation: true, transparent: true,
    opacity: 0, depthWrite: false,
  });
  MAT.splash = new THREE.PointsMaterial({
    color: 0xa9d3e0, size: 0.045, sizeAttenuation: true, transparent: true,
    opacity: 0.6, depthWrite: false,
  });

  const clipMats = [];
  const reg = (m) => { if (m && !clipMats.includes(m)) clipMats.push(m); return m; };
  for (const k of [
    'ground', 'earth', 'rock', 'lining', 'wood', 'woodDark', 'iron',
    'coal', 'coalBig', 'bamboo', 'water', 'rock2',
  ]) reg(MAT[k]);

  /* ================= 地表与土体 ================= */

  const EARTH_W = L.earth.w, EARTH_D = L.earth.d;
  const earthMaxDepth = L.earth.maxDepth;

  // 地表大平板：挖去与土体同大的方孔，四周无边无际的平原
  const plain = new THREE.Mesh(
    slabWithHole(140, 140, EARTH_W, EARTH_D, 0.6),
    [MAT.ground, MAT.earth],
  );
  plain.position.y = 0;
  plain.receiveShadow = true;
  root.add(plain);

  // 土体：中央挖去井口方孔
  const earth = new THREE.Mesh(
    slabWithHole(EARTH_W, EARTH_D, L.void.hx * 2, L.void.hz * 2, earthMaxDepth),
    [MAT.ground, MAT.earth],
  );
  earth.castShadow = false;
  earth.receiveShadow = true;
  root.add(earth);

  // 剖切盖片：井筒左右两块地层截面，剖切时补上被切掉的实心断面
  const cutFaces = [];
  {
    const halfW = (EARTH_W - L.void.hx * 2) / 2;
    for (const sgn of [-1, 1]) {
      const g = new THREE.PlaneGeometry(halfW, 1);
      const m = new THREE.Mesh(g, MAT.cut);
      m.position.set(sgn * (L.void.hx + halfW / 2), 0, 0);
      m.visible = false;
      m.receiveShadow = true;
      root.add(m);
      cutFaces.push(m);
    }
  }

  // 远处土丘（只摆在背景一侧，剖切时不会被切成半块）
  {
    const rnd = seeded(311);
    const geo = new THREE.IcosahedronGeometry(1, 1);
    const mesh = new THREE.InstancedMesh(geo, MAT.rock2, L.mound.count);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < L.mound.count; i++) {
      const ang = Math.PI * (0.18 + rnd() * 0.64);      // 只在 -Z 半边
      const r = L.mound.r0 + rnd() * (L.mound.r1 - L.mound.r0);
      const s = 1.6 + rnd() * 3.8;
      e.set(rnd() * 0.3, rnd() * TAU, rnd() * 0.3);
      q.setFromEuler(e);
      v.set(Math.cos(ang) * r, -s * 0.16, -Math.abs(Math.sin(ang)) * r);
      sc.set(s * (1.0 + rnd() * 1.2), s * (0.26 + rnd() * 0.26), s * (0.9 + rnd() * 1.0));
      m4.compose(v, q, sc);
      mesh.setMatrixAt(i, m4);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  // 地表碎石与草丛（避开井口与各设施）
  {
    const rnd = seeded(4243);
    const rockGeo = new THREE.IcosahedronGeometry(0.22, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, MAT.rock2, 42);
    const grassGeo = new THREE.ConeGeometry(0.045, 0.26, 4);
    const grassMat = reg(new THREE.MeshStandardMaterial({ color: 0x6e7a4a, roughness: 1 }));
    const grass = new THREE.InstancedMesh(grassGeo, grassMat, 74);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const far = (x, z) => Math.hypot(x, z) > 2.3 && Math.hypot(x - L.pile.x, z - L.pile.z) > 2.0
      && Math.hypot(x - L.bellows.x, z - L.bellows.z) > 1.8 && Math.hypot(x - L.cartTop.x, z - L.cartTop.z) > 1.4;
    for (let i = 0; i < 42; i++) {
      let x, z;
      do {
        const a = rnd() * TAU, r = 2.4 + rnd() * 7.5;
        x = Math.cos(a) * r; z = Math.sin(a) * r;
      } while (!far(x, z));
      const s = 0.32 + rnd() * 0.85;
      e.set(rnd() * 0.8, rnd() * TAU, rnd() * 0.8);
      q.setFromEuler(e);
      v.set(x, s * 0.06, z);
      sc.set(s, s * (0.45 + rnd() * 0.4), s);
      m4.compose(v, q, sc);
      rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    root.add(rocks);
    for (let i = 0; i < 74; i++) {
      let x, z;
      do {
        const a = rnd() * TAU, r = 2.0 + rnd() * 8.5;
        x = Math.cos(a) * r; z = Math.sin(a) * r;
      } while (!far(x, z));
      m4.makeTranslation(x, 0.12, z);
      grass.setMatrixAt(i, m4);
    }
    grass.instanceMatrix.needsUpdate = true;
    root.add(grass);
  }

  /* ================= 井口、井壁、井内设施 ================= */

  const SH = L.shaft.half;          // 井筒净半宽
  const LIN = L.shaft.lining;       // 井壁衬板厚
  const OUT = SH + LIN;             // 衬板外缘（与土体孔壁相接）

  // 井壁衬板（四片）：高度在 syncUnderground 里按视觉井深缩放
  const wallH = 1;
  const walls = [];
  const wallDefs = [
    { w: OUT * 2, d: LIN, x: 0, z: OUT - LIN / 2 },
    { w: OUT * 2, d: LIN, x: 0, z: -(OUT - LIN / 2) },
    { w: LIN, d: SH * 2, x: -(OUT - LIN / 2), z: 0 },
    { w: LIN, d: SH * 2, x: OUT - LIN / 2, z: 0 },
  ];
  for (const wd of wallDefs) {
    const m = new THREE.Mesh(box(wd.w, wallH, wd.d), MAT.lining);
    m.position.set(wd.x, 0, wd.z);
    m.castShadow = false;
    m.receiveShadow = true;
    root.add(m);
    walls.push(m);
  }

  // 井口石圈
  {
    const curbH = L.collar.h;
    const o = L.collar.half;
    const t = 0.22;
    const segs = [
      { w: o * 2, d: t, x: 0, z: o - t / 2 },
      { w: o * 2, d: t, x: 0, z: -(o - t / 2) },
      { w: t, d: o * 2 - t * 2, x: o - t / 2, z: 0 },
      { w: t, d: o * 2 - t * 2, x: -(o - t / 2), z: 0 },
    ];
    for (const s of segs) {
      const m = new THREE.Mesh(box(s.w, curbH, s.d), MAT.rock);
      m.position.set(s.x, curbH / 2, s.z);
      m.castShadow = true;
      m.receiveShadow = true;
      root.add(m);
    }
  }

  // 支护木架：每层四根立柱 + 两道横梁
  const benchSets = [];
  {
    const postGeo = box(0.14, 1, 0.14);
    const beamGeo = box(SH * 2 - 0.06, 0.13, 0.13);
    for (let i = 0; i < L.bench.levels; i++) {
      const grp = new THREE.Group();
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const post = new THREE.Mesh(postGeo, MAT.woodDark);
          post.position.set(sx * (SH - 0.12), 0.5, sz * (SH - 0.12));
          post.castShadow = true;
          grp.add(post);
        }
      }
      for (const sz of [-1, 1]) {
        const beam = new THREE.Mesh(beamGeo, MAT.woodDark);
        beam.position.set(0, 1, sz * (SH - 0.12));
        beam.castShadow = true;
        grp.add(beam);
      }
      const beamZ = new THREE.Mesh(box(0.13, 0.13, SH * 2 - 0.06), MAT.woodDark);
      beamZ.position.set(0, 1, 0);
      beamZ.castShadow = true;
      grp.add(beamZ);
      root.add(grp);
      benchSets.push(grp);
    }
  }

  // 攀梯（左侧壁）：梯梁随井深伸缩，梯级单独放在根节点上，按绝对高度摆放
  const ladder = new THREE.Group();
  let ladderRungs;
  {
    const railGeo = box(0.07, 1, 0.07);
    for (const sz of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, MAT.wood);
      rail.position.set(L.ladder.x, 0, L.ladder.z + sz * 0.17);
      ladder.add(rail);
    }
    const rungGeo = box(0.05, 0.05, 0.34);
    ladderRungs = new THREE.InstancedMesh(rungGeo, MAT.wood, 48);
    ladderRungs.count = 8;
    root.add(ladderRungs);
    root.add(ladder);
  }

  // 采煤面（井底后壁暴露的煤层）
  const faceGroup = new THREE.Group();
  {
    const wall = new THREE.Mesh(
      box(SH * 2 - 0.05, L.face.h, 0.22),
      MAT.rock,
    );
    wall.position.set(0, 0, -(SH - 0.11));
    wall.receiveShadow = true;
    faceGroup.add(wall);
    // 煤层：嵌在岩壁里的一层黑煤
    const seam = new THREE.Mesh(box(SH * 2 - 0.12, 0.52, 0.12), MAT.coalBig);
    seam.position.set(0, -0.28, -(SH - 0.16));
    faceGroup.add(seam);
    // 面上散落的煤块
    const rnd = seeded(4477);
    const geo = new THREE.IcosahedronGeometry(0.11, 0);
    const lumps = new THREE.InstancedMesh(geo, MAT.coal, 16);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < 16; i++) {
      const s = 0.6 + rnd() * 0.8;
      e.set(rnd() * 0.9, rnd() * TAU, rnd() * 0.9);
      q.setFromEuler(e);
      v.set((rnd() - 0.5) * (SH * 1.6), -0.5 + rnd() * 0.9, -(SH - 0.18) + (rnd() - 0.5) * 0.12);
      sc.set(s, s * 0.7, s);
      m4.compose(v, q, sc);
      lumps.setMatrixAt(i, m4);
    }
    lumps.instanceMatrix.needsUpdate = true;
    faceGroup.add(lumps);
    root.add(faceGroup);
  }

  // 井下煤车
  const bottomCart = new THREE.Group();
  {
    const body = new THREE.Mesh(box(0.86, 0.42, 0.56), MAT.wood);
    body.position.y = 0.34;
    body.castShadow = true;
    bottomCart.add(body);
    const rnd = seeded(881);
    const lumpGeo = new THREE.IcosahedronGeometry(0.1, 0);
    const load = new THREE.InstancedMesh(lumpGeo, MAT.coal, 12);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < 12; i++) {
      const s = 0.6 + rnd() * 0.7;
      e.set(rnd() * 0.8, rnd() * TAU, rnd() * 0.8);
      q.setFromEuler(e);
      v.set((rnd() - 0.5) * 0.7, 0.55 + rnd() * 0.06, (rnd() - 0.5) * 0.42);
      sc.set(s, s * 0.7, s);
      m4.compose(v, q, sc);
      load.setMatrixAt(i, m4);
    }
    load.instanceMatrix.needsUpdate = true;
    bottomCart.add(load);
    const wheelGeo = cyl(0.13, 0.13, 0.06, 12);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const w = new THREE.Mesh(wheelGeo, MAT.woodDark);
        w.rotation.z = Math.PI / 2;
        w.position.set(sx * 0.3, 0.13, sz * 0.2);
        bottomCart.add(w);
      }
    }
    bottomCart.position.set(L.cartBottom.x, 0, L.cartBottom.z);
    root.add(bottomCart);
  }

  // 井底以下的未开采岩体：填住土体上的通孔，免得从井底往下看穿
  const shaftFill = new THREE.Mesh(box(SH * 2 - 0.02, 1, SH * 2 - 0.02), MAT.rock);
  shaftFill.receiveShadow = true;
  root.add(shaftFill);

  // 井下矿灯：让井底可见
  const lampLight = new THREE.PointLight(0xffc27a, 2.4, 8, 2);
  root.add(lampLight);
  const lamp = new THREE.Group();
  {
    const cage = new THREE.Mesh(cyl(0.09, 0.09, 0.16, 8), MAT.iron);
    lamp.add(cage);
    const flame = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffd9a0 }),
    );
    lamp.add(flame);
    lamp.position.set(0.62, 0, -0.55);
    root.add(lamp);
  }

  // 井底水面
  const waterMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(SH * 2 - 0.02, SH * 2 - 0.02),
    MAT.water,
  );
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.receiveShadow = true;
  root.add(waterMesh);

  // 井底水轮（驱动翻车）
  const waterWheel = new THREE.Group();
  {
    const rimGeo = cyl(0.56, 0.56, 0.1, 20);
    for (const sz of [-1, 1]) {
      const rim = new THREE.Mesh(rimGeo, MAT.wood);
      rim.rotation.z = Math.PI / 2;
      rim.position.z = sz * 0.26;
      waterWheel.add(rim);
    }
    const spokeGeo = box(0.06, 1.06, 0.06);
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(spokeGeo, MAT.wood);
      sp.rotation.x = (i / 6) * Math.PI;
      waterWheel.add(sp);
    }
    const paddleGeo = box(0.5, 0.07, 0.52);
    for (let i = 0; i < 8; i++) {
      const p = new THREE.Mesh(paddleGeo, MAT.woodDark);
      const a = (i / 8) * TAU;
      p.position.set(Math.sin(a) * 0.52, Math.cos(a) * 0.52, 0);
      p.rotation.z = -a;
      waterWheel.add(p);
    }
    const axle = new THREE.Mesh(cyl(0.06, 0.06, 0.8, 10), MAT.iron);
    axle.rotation.z = Math.PI / 2;
    waterWheel.add(axle);
    waterWheel.position.set(0.46, 0.62, -0.42);
    root.add(waterWheel);
  }

  // 翻车（链式水泵）：沿后壁竖直提升井水到地面
  const chainPump = new THREE.Group();
  const pumpPaddles = [];
  {
    const track = new THREE.Mesh(box(0.2, 1, 0.12), MAT.woodDark);
    track.position.set(0.28, 0, -0.82);
    chainPump.add(track);
    const paddleGeo = box(0.3, 0.16, 0.1);
    const rnd = seeded(1571);
    for (let i = 0; i < 16; i++) {
      const p = new THREE.Mesh(paddleGeo, MAT.wood);
      p.position.set(0.28, 0, -0.78);
      p.userData.t = rnd();
      chainPump.add(p);
      pumpPaddles.push(p);
    }
    const spout = new THREE.Mesh(cyl(0.08, 0.08, 0.9, 10), MAT.wood);
    spout.position.set(0.28, 0.3, -1.0);
    spout.rotation.x = Math.PI / 2.6;
    chainPump.add(spout);
    root.add(chainPump);
  }

  // 通风风管（自风箱沿井壁下到采煤面）
  const duct = new THREE.Group();
  {
    const seg = new THREE.Mesh(cyl(L.duct.r, L.duct.r, 1, 12), MAT.woodDark);
    seg.position.set(L.duct.x, 0, L.duct.z);
    duct.add(seg);
    root.add(duct);
  }

  // 竹管排毒（自采煤面插到井口以上）
  const bambooPipe = new THREE.Mesh(cyl(0.055, 0.065, 1, 8), MAT.bamboo);
  bambooPipe.geometry.translate(0, 0.5, 0);
  bambooPipe.position.set(-0.62, 0, -0.86);
  bambooPipe.castShadow = true;
  root.add(bambooPipe);

  /* ================= 地面设施 ================= */

  // 井架
  {
    const F = L.frame;
    const postGeo = box(0.16, F.h, 0.16);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(postGeo, MAT.woodDark);
        post.position.set(sx * F.hx, F.h / 2, sz * F.hz);
        post.castShadow = true;
        post.receiveShadow = true;
        root.add(post);
      }
    }
    for (const sz of [-1, 1]) {
      const beam = new THREE.Mesh(box(F.hx * 2 + 0.16, F.beam, 0.14), MAT.woodDark);
      beam.position.set(0, F.h, sz * F.hz);
      beam.castShadow = true;
      root.add(beam);
    }
    const beamX = new THREE.Mesh(box(0.14, F.beam, F.hz * 2), MAT.woodDark);
    beamX.position.set(0, F.h, 0);
    beamX.castShadow = true;
    root.add(beamX);
    // 斜撑
    const braceGeo = box(0.11, F.h * 1.06, 0.11);
    for (const sz of [-1, 1]) {
      for (const s of [-1, 1]) {
        const br = new THREE.Mesh(braceGeo, MAT.wood);
        br.position.set(s * F.hx * 0.5, F.h * 0.5, sz * F.hz);
        br.rotation.z = s * 0.42;
        br.castShadow = true;
        root.add(br);
      }
    }
  }

  // 辘轳（绞车）：转筒、绳轮、摇柄
  const winch = new THREE.Group();
  {
    const W = L.winch;
    const drum = new THREE.Mesh(cyl(W.r, W.r, W.len, 18), MAT.wood);
    drum.rotation.z = Math.PI / 2;
    drum.castShadow = true;
    winch.add(drum);
    for (const sx of [-1, 1]) {
      const cheek = new THREE.Mesh(cyl(W.r + 0.09, W.r + 0.09, 0.06, 18), MAT.woodDark);
      cheek.rotation.z = Math.PI / 2;
      cheek.position.x = sx * (W.len / 2 + 0.03);
      winch.add(cheek);
    }
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(box(0.12, W.r * 2 + 0.5, 0.16), MAT.woodDark);
      post.position.set(sx * (W.len / 2 + 0.14), -(W.r + 0.25), 0);
      post.castShadow = true;
      winch.add(post);
    }
    const base = new THREE.Mesh(box(W.len + 0.6, 0.12, 0.5), MAT.woodDark);
    base.position.y = -(W.r * 2 + 0.48);
    winch.add(base);
    // 摇柄
    const arm = new THREE.Mesh(box(0.07, 0.42, 0.07), MAT.iron);
    arm.position.set(W.len / 2 + 0.16, W.r * 0.62, 0.22);
    winch.add(arm);
    const grip = new THREE.Mesh(cyl(0.05, 0.05, 0.22, 8), MAT.wood);
    grip.rotation.x = Math.PI / 2;
    grip.position.set(W.len / 2 + 0.16, W.r * 0.62 + 0.2, 0.33);
    winch.add(grip);
    winch.position.set(0, W.y, W.z);
    root.add(winch);
  }

  // 绳轮
  const sheave = new THREE.Mesh(
    new THREE.TorusGeometry(L.sheave.r, 0.07, 8, 22),
    MAT.woodDark,
  );
  sheave.rotation.y = Math.PI / 2;
  sheave.position.set(0, L.sheave.y, 0);
  sheave.castShadow = true;
  root.add(sheave);

  // 罐绳（自绳轮垂下）与提升罐
  const rope = new THREE.Mesh(cyl(0.028, 0.028, 1, 6), MAT.woodDark);
  rope.geometry.translate(0, -0.5, 0);
  root.add(rope);
  const bucket = new THREE.Group();
  {
    const body = new THREE.Mesh(cyl(0.26, 0.29, 0.42, 12), MAT.wood);
    body.castShadow = true;
    bucket.add(body);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.035, 6, 14), MAT.woodDark);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.21;
    bucket.add(rim);
    const rnd = seeded(733);
    const lumpGeo = new THREE.IcosahedronGeometry(0.09, 0);
    const load = new THREE.InstancedMesh(lumpGeo, MAT.coal, 8);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < 8; i++) {
      const s = 0.6 + rnd() * 0.6;
      e.set(rnd() * 0.8, rnd() * TAU, rnd() * 0.8);
      q.setFromEuler(e);
      v.set((rnd() - 0.5) * 0.32, 0.2 + rnd() * 0.05, (rnd() - 0.5) * 0.32);
      sc.set(s, s * 0.7, s);
      m4.compose(v, q, sc);
      load.setMatrixAt(i, m4);
    }
    load.instanceMatrix.needsUpdate = true;
    bucket.add(load);
    root.add(bucket);
  }

  // 风箱（地面通风动力）
  const bellows = new THREE.Group();
  {
    const B = L.bellows;
    const body = new THREE.Mesh(box(B.w, B.h * 0.6, B.d), MAT.wood);
    body.position.y = B.h * 0.3;
    body.castShadow = true;
    body.receiveShadow = true;
    bellows.add(body);
    const plank = new THREE.Mesh(box(B.w * 1.04, 0.09, B.d * 1.04), MAT.woodDark);
    plank.position.y = B.h * 0.72;
    plank.castShadow = true;
    bellows.add(plank);
    bellows.userData.plank = plank;
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(box(0.09, B.h * 0.4, 0.09), MAT.woodDark);
      leg.position.set(sx * B.w * 0.42, B.h * 0.16, 0);
      bellows.add(leg);
    }
    // 风管：风箱 → 井口 → 井下
    const run = new THREE.Mesh(cyl(L.duct.r, L.duct.r, 3.4, 12), MAT.woodDark);
    run.rotation.z = Math.PI / 2;
    run.position.set(-1.6, 0.42, -0.82);
    run.castShadow = true;
    root.add(run);
    bellows.position.set(B.x, 0, B.z);
    root.add(bellows);
  }

  // 地面煤堆（明煤大块 + 碎煤）
  const pileGroup = new THREE.Group();
  {
    const rnd = seeded(5309);
    const geo = new THREE.IcosahedronGeometry(0.17, 0);
    const lumps = new THREE.InstancedMesh(geo, MAT.coal, 26);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < 26; i++) {
      const s = 0.6 + rnd() * 0.9;
      e.set(rnd() * 0.9, rnd() * TAU, rnd() * 0.9);
      q.setFromEuler(e);
      v.set(
        L.pile.x + (rnd() - 0.5) * L.pile.spreadX,
        0.1 + rnd() * 0.1,
        L.pile.z + (rnd() - 0.5) * L.pile.spreadZ,
      );
      sc.set(s, s * 0.72, s);
      m4.compose(v, q, sc);
      lumps.setMatrixAt(i, m4);
    }
    lumps.instanceMatrix.needsUpdate = true;
    lumps.castShadow = true;
    lumps.receiveShadow = true;
    pileGroup.add(lumps);
    // 明煤大块如斗许
    for (let i = 0; i < 3; i++) {
      const blk = new THREE.Mesh(box(0.62, 0.46, 0.5), MAT.coalBig);
      blk.position.set(L.pile.x + 1.15 + i * 0.12, 0.23 + i * 0.42, L.pile.z - 0.35 + i * 0.26);
      blk.rotation.y = 0.3 * i;
      blk.castShadow = true;
      blk.receiveShadow = true;
      pileGroup.add(blk);
    }
    // 煤饼（碎屑与末煤和黄土调水做饼）
    const cakeGeo = cyl(0.17, 0.18, 0.075, 12);
    for (let i = 0; i < 5; i++) {
      const cake = new THREE.Mesh(cakeGeo, MAT.coal);
      cake.position.set(L.cake.x + (i % 2) * 0.36, 0.04 + i * 0.08, L.cake.z + Math.floor(i / 2) * 0.32);
      cake.rotation.y = i * 0.4;
      cake.castShadow = true;
      pileGroup.add(cake);
    }
    root.add(pileGroup);
  }

  // 地面煤车
  {
    const T = L.cartTop;
    const body = new THREE.Mesh(box(0.9, 0.44, 0.58), MAT.wood);
    body.position.set(T.x, 0.36, T.z);
    body.castShadow = true;
    root.add(body);
    const rnd = seeded(919);
    const lumpGeo = new THREE.IcosahedronGeometry(0.1, 0);
    const load = new THREE.InstancedMesh(lumpGeo, MAT.coal, 12);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < 12; i++) {
      const s = 0.6 + rnd() * 0.7;
      e.set(rnd() * 0.8, rnd() * TAU, rnd() * 0.8);
      q.setFromEuler(e);
      v.set((rnd() - 0.5) * 0.72, 0.56 + rnd() * 0.06, (rnd() - 0.5) * 0.44);
      sc.set(s, s * 0.7, s);
      m4.compose(v, q, sc);
      load.setMatrixAt(i, m4);
    }
    load.instanceMatrix.needsUpdate = true;
    root.add(load);
    const wheelGeo = cyl(0.14, 0.14, 0.06, 12);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const w = new THREE.Mesh(wheelGeo, MAT.woodDark);
        w.rotation.z = Math.PI / 2;
        w.position.set(T.x + sx * 0.31, 0.14, T.z + sz * 0.21);
        root.add(w);
      }
    }
    // 车把
    const handle = new THREE.Mesh(box(0.07, 0.07, 0.9), MAT.woodDark);
    handle.position.set(T.x - 0.62, 0.42, T.z);
    root.add(handle);
  }

  // 地面零碎：一把镐与一只筐
  {
    const handle = new THREE.Mesh(cyl(0.026, 0.03, 0.95, 8), MAT.wood);
    handle.position.set(-2.15, 0.5, -1.9);
    handle.rotation.z = 0.42;
    handle.rotation.x = 0.2;
    handle.castShadow = true;
    root.add(handle);
    const head = new THREE.Mesh(box(0.34, 0.08, 0.09), MAT.iron);
    head.position.set(-2.42, 0.92, -2.0);
    head.rotation.z = 0.42;
    head.castShadow = true;
    root.add(head);
    const basket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.17, 0.32, 12, 1, true),
      MAT.bamboo,
    );
    basket.position.set(2.35, 0.16, -1.35);
    basket.castShadow = true;
    root.add(basket);
  }

  /* ================= 粒子：煤尘与水花 ================= */

  const DUST_N = 90;
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(DUST_N * 3);
  const dustSeed = [];
  {
    const rnd = seeded(6007);
    for (let i = 0; i < DUST_N; i++) {
      dustSeed.push({
        phase: rnd(),
        x: (rnd() - 0.5) * 1.7,
        z: -0.15 - rnd() * 0.85,
        speed: 0.2 + rnd() * 0.5,
        rise: rnd() * 0.5,
      });
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  }
  const dustPoints = new THREE.Points(dustGeo, MAT.dust);
  dustPoints.frustumCulled = false;
  root.add(dustPoints);

  const SPL_N = 40;
  const splashGeo = new THREE.BufferGeometry();
  const splashPos = new Float32Array(SPL_N * 3);
  const splashSeed = [];
  {
    const rnd = seeded(811);
    for (let i = 0; i < SPL_N; i++) {
      splashSeed.push({
        phase: rnd(),
        x: (rnd() - 0.5) * 1.5,
        z: -0.15 - rnd() * 0.8,
        speed: 0.5 + rnd() * 0.8,
      });
    }
    splashGeo.setAttribute('position', new THREE.BufferAttribute(splashPos, 3));
  }
  const splashPoints = new THREE.Points(splashGeo, MAT.splash);
  splashPoints.frustumCulled = false;
  root.add(splashPoints);

  /* ================= 热点 ================= */

  const hotspotGeo = new THREE.SphereGeometry(0.075, 16, 12);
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
  const HS = {
    shaft: addHotspot('shaft', 0, -3, -0.95),
    windlass: addHotspot('windlass', 0.42, L.winch.y + 0.2, 0.18),
    bucket: addHotspot('bucket', 0, -2, 0),
    face: addHotspot('face', -0.2, -6, -0.85),
    drain: addHotspot('drain', 0.46, -5.6, -0.42),
    water: addHotspot('water', 0.2, -6.7, -0.6),
    vent: addHotspot('vent', L.bellows.x, L.bellows.h + 0.25, L.bellows.z),
    bamboo: addHotspot('bamboo', -0.62, 0.75, -0.86),
    dust: addHotspot('dust', -0.35, -5.2, -0.5),
    cart: addHotspot('cart', L.cartBottom.x, -6.4, L.cartBottom.z),
    coalpile: addHotspot('coalpile', L.pile.x, 0.7, L.pile.z),
    coal: addHotspot('coal', L.pile.x + 1.3, 0.9, L.pile.z - 0.2),
  };

  /* ================= 井下同步（井深 → 视觉几何） ================= */

  let lastVD = -1;
  function syncUnderground(vd, d) {
    // 土体厚度
    const ed = Math.max(L.earth.depth, vd + 1.0);
    earth.scale.y = ed / earthMaxDepth;
    // 井壁：一路砌到土体底部，免得从井底往下能看穿土体的通孔
    for (const w of walls) {
      w.scale.y = ed;
      w.position.y = -ed / 2;
    }
    // 井底以下的未开采岩体（一直填到剖切盖片的深度，不留空隙）
    const fillH = Math.max(ed + 12 - vd, 0.02);
    shaftFill.scale.y = fillH;
    shaftFill.position.y = -vd - fillH / 2;
    // 剖切盖片：高度跟着土体
    const halfW = (EARTH_W - L.void.hx * 2) / 2;
    const cutH = ed + 12;                 // 往下多铺一段，免得镜头下方露出天空
    for (const m of cutFaces) {
      m.scale.y = cutH;
      m.position.y = -cutH / 2;
    }
    MAT.cut.map.repeat.set(halfW * 0.05, cutH * 0.22);
    // 矿灯随井底走
    lampLight.position.set(0.35, -vd + 1.15, -0.45);
    lamp.position.y = -vd + L.face.h / 2 + 0.35;
    // 支护木架
    L.bench.ratio.forEach((r, i) => {
      const grp = benchSets[i];
      if (grp) grp.position.y = -vd * r;
    });
    // 攀梯
    ladder.position.y = -vd / 2;
    ladder.scale.y = vd;
    const n = clamp(Math.round(vd / 0.42), 3, 48);
    {
      const m4 = new THREE.Matrix4();
      for (let i = 0; i < n; i++) {
        m4.makeTranslation(L.ladder.x, -vd + 0.25 + i * (vd - 0.4) / Math.max(n - 1, 1), L.ladder.z);
        ladderRungs.setMatrixAt(i, m4);
      }
      ladderRungs.count = n;
      ladderRungs.instanceMatrix.needsUpdate = true;
    }
    // 采煤面
    faceGroup.position.y = -vd + L.face.h / 2 + 0.12;
    // 井底积水
    const flood = d && d.drainMargin < 0 ? clamp(-d.drainMargin, 0, 1.2) : 0;
    const wDepth = 0.12 + flood * L.waterRise;
    waterMesh.position.y = -vd + wDepth;
    waterMesh.visible = d ? (d.inflow > 0) : true;
    // 井下煤车与水轮
    bottomCart.position.y = -vd + 0.02;
    waterWheel.position.y = -vd + 0.62;
    // 翻车
    const track = chainPump.children[0];
    track.scale.y = Math.max(vd - 0.2, 0.5);
    track.position.y = -vd / 2 + 0.1;
    // 风管
    const seg = duct.children[0];
    seg.scale.y = Math.max(vd - 0.3, 0.5);
    seg.position.y = -(vd - 0.3) / 2 - 0.15;
    // 竹管：从采煤面插到地面以上
    const bLen = vd + 1.05;
    bambooPipe.scale.y = bLen;
    bambooPipe.position.y = -vd + 0.3;
    // 热点
    HS.shaft.position.y = -vd * 0.45;
    HS.face.position.y = -vd + L.face.h / 2 + 0.12;
    HS.drain.position.y = -vd + 0.72;
    HS.water.position.y = -vd + wDepth + 0.25;
    HS.dust.position.y = -vd + 1.1;
    HS.cart.position.y = -vd + 0.45;
  }

  /* ================= 剖切 ================= */

  // 沿 Z 切：法向 (0,0,-1)，保留 z < 切面 的后半边。
  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
  function setClipping(on, zPos) {
    clipPlane.constant = zPos;
    for (const m of clipMats) {
      m.clippingPlanes = on ? [clipPlane] : null;
      m.clipShadows = on;
      m.needsUpdate = true;
    }
    for (const m of cutFaces) {
      m.visible = on;
      m.position.z = zPos + 0.004;
    }
  }

  /* ================= 阴影 ================= */

  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o === plain || o === earth) { o.castShadow = false; return; }
    if (!o.material || o.material.transparent) return;
    o.receiveShadow = true;
    if (o.material !== MAT.water) o.castShadow = true;
  });
  plain.castShadow = false;
  earth.castShadow = false;

  /* ================= 每帧更新 ================= */

  const tmpVec = new THREE.Vector3();
  function update(dt, d) {
    if (!d) d = sim.derive();
    const time = sim.time;
    const vd = Math.max(1.2, (d.depth || 60) * VS.depthScale);

    if (Math.abs(vd - lastVD) > 1e-4) {
      syncUnderground(vd, d);
      lastVD = vd;
    } else {
      // 水位随排水状况变化
      const flood = d.drainMargin < 0 ? clamp(-d.drainMargin, 0, 1.2) : 0;
      waterMesh.position.y = -vd + 0.12 + flood * L.waterRise;
    }

    /* ---- 辘轳、罐、绳 ---- */
    const phase = ((sim.theta % TAU) + TAU) % TAU / TAU;
    const down = phase < 0.5;
    const k = down ? phase * 2 : (1 - phase) * 2;
    const topY = -0.35;
    const botY = -vd + 0.62;
    const by = topY + (botY - topY) * k;
    bucket.position.set(0, by, 0);
    bucket.rotation.y = time * 0.6;
    const ropeTop = L.sheave.y - L.sheave.r;
    const ropeLen = Math.max(0.2, ropeTop - by);
    rope.position.set(0, ropeTop, 0);
    rope.scale.y = ropeLen;
    // 转筒：绳长变化折算成转数
    const drumRev = (d.depth || 60) / (2 * Math.PI * L.winch.r);
    winch.children[0].rotation.x = -sim.theta * drumRev;
    sheave.rotation.x = -sim.theta * drumRev;
    HS.bucket.position.set(0, by + 0.3, 0.22);

    /* ---- 水轮与翻车 ---- */
    const pumpRate = d.drainOK ? 1 : 0.25;
    waterWheel.rotation.x += dt * 1.6 * pumpRate;
    const pumpLen = Math.max(vd - 0.2, 0.5);
    for (const p of pumpPaddles) {
      const t = (p.userData.t + time * 0.28 * pumpRate) % 1;
      p.position.y = -pumpLen + t * pumpLen;
    }
    HS.drain.position.y = -vd + 0.78;

    /* ---- 风箱与风管 ---- */
    const bellowsOn = d.ventOn && d.airflow > 0;
    const plank = bellows.userData.plank;
    if (bellowsOn) {
      const f = Math.abs(Math.sin(time * 3.4));
      plank.position.y = L.bellows.h * 0.72 + f * 0.16;
    } else {
      plank.position.y = L.bellows.h * 0.72;
    }
    HS.vent.position.y = L.bellows.h + 0.3;

    /* ---- 煤尘 ---- */
    const dustOn = d.ventOn && d.dust > 0.05;
    dustPoints.visible = dustOn;
    if (dustOn) {
      const attr = dustGeo.getAttribute('position');
      const n = clamp(Math.round(DUST_N * clamp(d.dust / CONST.vent.dustLimit, 0, 1)), 4, DUST_N);
      for (let i = 0; i < DUST_N; i++) {
        const s = dustSeed[i];
        const t = (time * s.speed * 0.3 + s.phase) % 1;
        dustPos[i * 3] = s.x + Math.sin(t * 5 + s.phase * 20) * 0.12;
        dustPos[i * 3 + 1] = -vd + 0.15 + t * 1.9 * (0.5 + s.rise);
        dustPos[i * 3 + 2] = s.z + Math.cos(t * 4 + s.phase * 14) * 0.12;
      }
      attr.needsUpdate = true;
      dustGeo.setDrawRange(0, n);
    }
    MAT.dust.opacity = dustOn ? 0.18 + 0.42 * clamp(d.dust / CONST.vent.dustLimit, 0, 1) : 0;

    /* ---- 水花 ---- */
    const splashOn = d.inflow > 0;
    splashPoints.visible = splashOn;
    if (splashOn) {
      const attr = splashGeo.getAttribute('position');
      const n = clamp(Math.round(SPL_N * clamp(d.inflow / 400, 0.05, 1)), 4, SPL_N);
      for (let i = 0; i < SPL_N; i++) {
        const s = splashSeed[i];
        const t = (time * s.speed + s.phase) % 1;
        splashPos[i * 3] = s.x * 0.6 + Math.sin(t * 7 + s.phase * 20) * 0.08;
        splashPos[i * 3 + 1] = -vd + 0.12 + t * 0.75;
        splashPos[i * 3 + 2] = s.z * 0.6 + Math.cos(t * 6 + s.phase * 14) * 0.08;
      }
      attr.needsUpdate = true;
      splashGeo.setDrawRange(0, n);
    }
    MAT.splash.opacity = splashOn ? 0.35 : 0;

    /* ---- 煤堆随产量缩放 ---- */
    const pileScale = clamp(0.55 + 0.45 * clamp(d.output / 36, 0, 1.3), 0.45, 1.25);
    pileGroup.scale.set(pileScale, 0.55 + 0.45 * pileScale, pileScale);
    HS.coalpile.position.y = 0.7 * pileScale;
    HS.coal.position.y = 0.9 * pileScale;
  }

  /* ================= 首帧 ================= */

  const d0 = sim.derive();
  syncUnderground(Math.max(1.2, (d0.depth || 60) * VS.depthScale), d0);
  lastVD = Math.max(1.2, (d0.depth || 60) * VS.depthScale);

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam(id) {
      if (id === 'vent') {
        const on = !!sim.p.vent;
        if (!on) {
          dustPoints.visible = false;
          MAT.dust.opacity = 0;
        }
      }
    },
  };
}
