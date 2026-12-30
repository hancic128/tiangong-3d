/**
 * 针（《天工开物·锤锻第十 · 针》）三维场景
 *
 * 坐标：X 自左向右为工序列：
 *   铁线卷 → 铁线 → 拉丝模架（八道模，线穿过）→ 切段墩
 *   → 锉/磨盘（成颖）→ 钢锥与砧（穿鼻）→ 釜与水（炒熬/淬火）→ 针盘。
 *
 * 线径、拉丝道次、磨盘快慢、钢锥起落、釜火与淬火蒸汽都来自 sim：
 *   - 线径按 derived.wireD/d0 逐段缩放（视觉放大，不是实物比例）
 *   - 拉丝道次决定露出几块模具
 *   - 磨盘与线卷由 sim.theta 驱动；钢锥由 theta 驱动起落
 *   - 釜火由 sim.time 驱动；蒸汽只在「淬火」且正在生产时出现
 * 剖切沿 Z：保留 z ≤ 切面的后半，从 +Z 看进去，可看见模架与模具的剖面。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture,
  box, cyl,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const lerp = (a, b, t) => a + (b - a) * t;

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 出模视觉半径：把 0.3–2.8 mm 的线放大到可看见的米制尺寸（E，示意）。 */
function wireVisualR(dMm) {
  return Math.max(0.0020, 0.0012 + 0.0026 * Math.max(0, Number(dMm) || 0));
}

/** 带圆孔的矩形模片：形状在 XY 面，挤出方向为 Z。 */
function diePlateGeometry(w, h, holeR, depth) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, -h / 2);
  shape.lineTo(w / 2, -h / 2);
  shape.lineTo(w / 2, h / 2);
  shape.lineTo(-w / 2, h / 2);
  shape.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, holeR, 0, TAU, true);
  shape.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: false, curveSegments: 24,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const L = CONST.layout;
  const B = L.bench;
  const W = L.wire;
  const D = L.die;
  const CUT = L.cut;
  const F = L.file;
  const P = L.punch;
  const Q = L.quench;
  const N = L.needle;

  /* ================= 贴图与材质 ================= */

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texStone = stoneTexture();
  const texGround = groundTexture();

  const MAT = {
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1 }),
    rock: new THREE.MeshStandardMaterial({ map: texStone, color: 0x9b9488, roughness: 1 }),
    grass: new THREE.MeshStandardMaterial({ color: 0x6e7a4a, roughness: 1, side: THREE.DoubleSide }),

    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.88, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    woodBucket: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.88, metalness: 0.02, side: THREE.DoubleSide }),

    iron: new THREE.MeshStandardMaterial({ color: 0x3b3d41, roughness: 0.55, metalness: 0.76 }),
    dieSteel: new THREE.MeshStandardMaterial({ color: 0x91979b, roughness: 0.36, metalness: 0.9 }),
    wireSteel: new THREE.MeshStandardMaterial({ color: 0x5e6267, roughness: 0.42, metalness: 0.86 }),
    needleSteel: new THREE.MeshStandardMaterial({ color: 0xc8ced2, roughness: 0.2, metalness: 0.96 }),
    grindstone: new THREE.MeshStandardMaterial({ map: texStone, color: 0x8c877b, roughness: 0.96 }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, color: 0x8a8175, roughness: 1 }),
    earth: new THREE.MeshStandardMaterial({ color: 0x6a5844, roughness: 1 }),
    potIron: new THREE.MeshStandardMaterial({
      color: 0x303236, roughness: 0.62, metalness: 0.66, side: THREE.DoubleSide,
    }),
    water: new THREE.MeshStandardMaterial({
      color: 0x4d8899, roughness: 0.16, metalness: 0.05,
      transparent: true, opacity: 0.78, side: THREE.DoubleSide,
    }),
    cloth: new THREE.MeshStandardMaterial({ color: 0x3c4f5a, roughness: 1 }),
    ember: new THREE.MeshBasicMaterial({ color: 0xff7a2a }),
    fire: new THREE.MeshBasicMaterial({
      color: 0xff9a3a, transparent: true, opacity: 0.85, depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    hotspot: new THREE.MeshBasicMaterial({
      color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false,
    }),
  };
  MAT.steam = new THREE.PointsMaterial({
    color: 0xdfe8eb, size: 0.09, sizeAttenuation: true, transparent: true,
    opacity: 0.5, depthWrite: false,
  });

  const clipMats = [];
  const reg = (m) => { if (m && !clipMats.includes(m)) clipMats.push(m); return m; };
  for (const m of [
    MAT.wood, MAT.woodDark, MAT.woodBucket, MAT.iron, MAT.dieSteel, MAT.wireSteel, MAT.needleSteel,
    MAT.grindstone, MAT.stone, MAT.earth, MAT.potIron, MAT.water, MAT.cloth,
  ]) reg(m);

  const add = (geo, mat, x, y, z, parent = root) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  /* ================= 地面与远景 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  root.add(ground);
  ground.castShadow = false;

  {
    const rnd = seeded(1637);
    const rockGeo = new THREE.IcosahedronGeometry(0.18, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, MAT.rock, 24);
    const grassGeo = new THREE.ConeGeometry(0.045, 0.28, 4);
    const grass = new THREE.InstancedMesh(grassGeo, MAT.grass, 56);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const blocked = (x, z) => x > -5.7 && x < 5.7 && z > -1.5 && z < 1.5;
    for (let i = 0; i < 24; i++) {
      let x, z;
      do { x = -11 + rnd() * 22; z = -6.5 + rnd() * 13; } while (blocked(x, z));
      const s = 0.35 + rnd() * 0.95;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3); q.setFromEuler(e);
      v.set(x, s * 0.06, z); sc.set(s, s * (0.45 + rnd() * 0.5), s);
      m4.compose(v, q, sc); rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    rocks.castShadow = true; rocks.receiveShadow = true;
    root.add(rocks);
    for (let i = 0; i < 56; i++) {
      let x, z;
      do { x = -11 + rnd() * 22; z = -6.5 + rnd() * 13; } while (blocked(x, z));
      m4.makeTranslation(x, 0.13, z);
      grass.setMatrixAt(i, m4);
    }
    grass.instanceMatrix.needsUpdate = true;
    root.add(grass);
  }

  /* ================= 长工作台 ================= */

  {
    add(box(B.w, B.top, B.d), MAT.wood, B.x, B.h - B.top / 2, B.z);
    const legH = B.h - B.top;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        add(box(0.13, legH, 0.13), MAT.woodDark,
          B.x + sx * (B.w / 2 - 0.42), legH / 2, B.z + sz * (B.d / 2 - 0.28));
      }
      add(box(B.w - 0.8, 0.09, 0.12), MAT.woodDark,
        B.x, 0.23, B.z + sx * (B.d / 2 - 0.30));
    }
    for (const sx of [-1, 1]) {
      add(box(0.11, 0.11, B.d - 0.46), MAT.woodDark,
        B.x + sx * (B.w / 2 - 0.42), 0.56, B.z);
    }
  }

  /* ================= 铁线卷（轴沿 Z，线从卷顶抽出） ================= */

  const spool = new THREE.Group();
  spool.position.set(W.x, W.spoolY, W.z);
  root.add(spool);
  {
    const core = new THREE.Mesh(cyl(0.07, 0.07, W.spoolW, 14), MAT.woodDark);
    core.rotation.x = Math.PI / 2;
    core.castShadow = true; core.receiveShadow = true;
    spool.add(core);

    for (const s of [-1, 1]) {
      const flange = new THREE.Mesh(cyl(W.flangeR, W.flangeR, W.flangeT, 22), MAT.wood);
      flange.rotation.x = Math.PI / 2;
      flange.position.z = s * (W.spoolW / 2 + W.flangeT / 2);
      flange.castShadow = true; flange.receiveShadow = true;
      spool.add(flange);
    }

    for (let i = 0; i < W.coilNum; i++) {
      const z = -W.spoolW / 2 + 0.035 + i * (W.spoolW - 0.07) / Math.max(1, W.coilNum - 1);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(W.coilR, W.coilT, 10, 30), MAT.wireSteel,
      );
      ring.position.z = z;
      ring.castShadow = true; ring.receiveShadow = true;
      spool.add(ring);
    }

    // 卷轴上的小摇柄：旋转时能看见
    const knob = new THREE.Mesh(cyl(0.022, 0.022, 0.11, 8), MAT.woodDark);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(0, W.flangeR * 0.58, W.spoolW / 2 + W.flangeT + 0.05);
    knob.castShadow = true;
    spool.add(knob);

    // 支架在卷后
    add(box(0.34, 0.05, 0.24), MAT.woodDark, W.x, B.h + 0.025, W.standZ);
    add(box(0.12, 0.36, 0.10), MAT.woodDark, W.x, B.h + 0.18, W.standZ);
    add(box(0.18, 0.07, 0.18), MAT.woodDark, W.x, W.armY, W.standZ + 0.10);
    const axle = add(cyl(0.022, 0.022, 0.46, 8), MAT.iron,
      W.x, W.armY, W.standZ + 0.23);
    axle.rotation.x = Math.PI / 2;
  }

  /* ================= 拉丝模架 ================= */

  const dieXs = [];
  for (let i = 0; i < D.count; i++) {
    dieXs.push(lerp(D.x0, D.x1, i / (D.count - 1)));
  }

  // 模架木框
  {
    const span = D.x1 - D.x0;
    add(box(span + 0.40, 0.26, 0.06), MAT.wood,
      (D.x0 + D.x1) / 2, D.y, D.frameBackZ);
    for (const x of [D.x0 - 0.17, D.x1 + 0.17]) {
      add(box(0.10, D.frameTopY - B.h, 0.10), MAT.woodDark,
        x, (B.h + D.frameTopY) / 2, D.frameBackZ);
      add(box(0.20, 0.05, 0.18), MAT.woodDark, x, B.h + 0.025, D.frameBackZ);
    }
    add(box(span + 0.44, 0.08, 0.10), MAT.woodDark,
      (D.x0 + D.x1) / 2, D.frameTopY, D.frameBackZ);
  }

  const dieMeshes = [];
  for (let i = 0; i < D.count; i++) {
    const holeR = lerp(D.holeR0, D.holeR1, i / (D.count - 1));
    const geo = diePlateGeometry(D.plateW, D.plateH, holeR, D.plateD);
    const plate = new THREE.Mesh(geo, MAT.dieSteel);
    plate.position.set(dieXs[i], D.y, D.z);
    plate.rotation.y = Math.PI / 2;
    plate.castShadow = true; plate.receiveShadow = true;
    root.add(plate);
    dieMeshes.push(plate);
  }

  /* ================= 铁线：卷 → 各道模 → 切段墩 ================= */

  const wireSegments = [];
  {
    const points = [new THREE.Vector3(W.x, W.spoolY + W.coilR + W.coilT, W.z)];
    for (const x of dieXs) points.push(new THREE.Vector3(x, D.y, D.z));
    points.push(new THREE.Vector3(CUT.x, D.y, CUT.z));

    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const len = a.distanceTo(b);
      const mesh = new THREE.Mesh(cyl(1, 1, len, 8), MAT.wireSteel);
      mesh.position.copy(a).add(b).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        b.clone().sub(a).normalize(),
      );
      mesh.scale.set(wireVisualR(2), 1, wireVisualR(2));
      mesh.castShadow = true; mesh.receiveShadow = true;
      root.add(mesh);
      wireSegments.push({ mesh, frac: (i + 0.5) / (points.length - 1) });
    }
  }

  /* ================= 切段墩 ================= */

  {
    add(box(CUT.w, CUT.h, CUT.d), MAT.woodDark,
      CUT.x, B.h + CUT.h / 2, CUT.z);
    add(box(CUT.w + 0.06, CUT.topPlateH, CUT.d + 0.02), MAT.iron,
      CUT.x, B.h + CUT.h + CUT.topPlateH / 2, CUT.z);
    // 一截刚剪下的线，放在墩边
    const offcut = add(cyl(0.0042, 0.0042, 0.13, 6), MAT.wireSteel,
      CUT.x + 0.27, B.h + 0.012, CUT.z + 0.22);
    offcut.rotation.z = Math.PI / 2;
  }

  /* ================= 锉 / 磨盘 ================= */

  let grindSpinner = null;
  {
    // 后支架
    for (const sx of [-1, 1]) {
      add(box(0.10, F.frameTopY - B.h, 0.10), MAT.wood,
        F.x + sx * F.postHalf, (B.h + F.frameTopY) / 2, F.frameZ);
      add(box(0.20, 0.05, 0.18), MAT.woodDark,
        F.x + sx * F.postHalf, B.h + 0.025, F.frameZ);
    }
    add(box(F.postHalf * 2 + 0.16, 0.08, 0.10), MAT.woodDark,
      F.x, F.frameTopY, F.frameZ);

    // 轴
    const axle = add(cyl(0.025, 0.025, F.axleZ1 - F.axleZ0, 10), MAT.iron,
      F.x, F.wheelY, (F.axleZ0 + F.axleZ1) / 2);
    axle.rotation.x = Math.PI / 2;

    // 磨盘（轴向 Z），带摇柄
    grindSpinner = new THREE.Group();
    grindSpinner.position.set(F.x, F.wheelY, F.z);
    root.add(grindSpinner);

    const wheel = new THREE.Mesh(
      cyl(F.wheelR, F.wheelR, F.wheelT, 30, 1), MAT.grindstone,
    );
    wheel.rotation.x = Math.PI / 2;
    wheel.castShadow = true; wheel.receiveShadow = true;
    grindSpinner.add(wheel);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(F.wheelR, 0.018, 8, 30), MAT.stone,
    );
    rim.position.z = F.wheelT / 2;
    rim.castShadow = true;
    grindSpinner.add(rim);

    const crank = new THREE.Mesh(cyl(0.022, 0.022, 0.17, 8), MAT.woodDark);
    crank.rotation.x = Math.PI / 2;
    crank.position.set(0, F.crankR, F.wheelT / 2 + 0.075);
    crank.castShadow = true;
    grindSpinner.add(crank);

    // 水槽
    add(box(0.68, 0.06, 0.32), MAT.woodDark, F.x, B.h + 0.03, F.z + 0.02);

    // 锉刀与柄
    const fileBar = add(box(0.045, 0.03, 0.36), MAT.iron,
      F.x + 0.42, B.h + 0.05, F.z + 0.36);
    fileBar.rotation.y = 0.62;
    const fileHandle = add(box(0.06, 0.045, 0.13), MAT.woodDark,
      F.x + 0.31, B.h + 0.05, F.z + 0.46);
    fileHandle.rotation.y = 0.62;

    // 针坯：锉尖前的小段
    const rnd = seeded(57);
    for (let i = 0; i < 4; i++) {
      const blank = add(cyl(0.0036, 0.0036, 0.11, 6), MAT.needleSteel,
        F.x + 0.08 + i * 0.045, B.h + 0.045, F.z + 0.28 + (rnd() - 0.5) * 0.10);
      blank.rotation.z = Math.PI / 2;
      blank.rotation.y = (rnd() - 0.5) * 0.5;
    }
  }

  /* ================= 钢锥穿鼻 ================= */

  let punchGroup = null;
  let punchNeedle = null;
  let eyeTorus = null;
  {
    add(cyl(0.12, 0.14, 0.10, 18), MAT.woodDark, P.x, B.h + 0.05, P.z);
    add(box(0.28, 0.06, 0.20), MAT.iron, P.x, 0.85, P.z);
    add(box(0.34, 0.06, 0.22), MAT.iron, P.x, 0.91, P.z);

    // 展示用针坯（放大示意）：沿 X，针鼻在左端
    punchNeedle = add(cyl(1, 1, P.blankLen, 8), MAT.needleSteel,
      P.x, P.displayY, P.z + 0.04);
    punchNeedle.rotation.z = Math.PI / 2;
    punchNeedle.scale.set(0.006, 1, 0.006);

    eyeTorus = add(new THREE.TorusGeometry(0.008, 0.0022, 6, 18), MAT.needleSteel,
      P.x - P.blankLen / 2 + P.eyeOffset, P.displayY + 0.001, P.z + 0.04);
    eyeTorus.rotation.x = Math.PI / 2;

    // 钢锥：圆锥尖朝下
    punchGroup = new THREE.Group();
    punchGroup.position.set(P.x - P.blankLen / 2 + P.eyeOffset, P.tipRestY, P.z + 0.04);
    root.add(punchGroup);

    const coneH = 0.07;
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.010, coneH, 14), MAT.needleSteel,
    );
    cone.rotation.x = Math.PI;
    cone.position.y = coneH / 2;
    cone.castShadow = true;
    punchGroup.add(cone);

    const shaft = new THREE.Mesh(cyl(0.008, 0.010, 0.27, 10), MAT.iron);
    shaft.position.y = coneH + 0.135;
    shaft.castShadow = true;
    punchGroup.add(shaft);

    // 旁边的小槌
    add(cyl(0.018, 0.022, 0.40, 8), MAT.woodDark,
      P.x + 0.42, B.h + 0.05, P.z + 0.26).rotation.z = Math.PI / 2;
    add(box(0.14, 0.10, 0.12), MAT.iron,
      P.x + 0.65, B.h + 0.05, P.z + 0.26);
  }

  /* ================= 釜、火与淬火桶 ================= */

  let emberBed = null;
  let fireGroup = null;
  let fireCones = [];
  let fireLight = null;
  let waterMesh = null;
  {
    add(box(0.58, Q.hearthH, 0.52), MAT.stone, Q.x, B.h + Q.hearthH / 2, Q.z);
    emberBed = add(box(0.40, 0.03, 0.34), MAT.ember, Q.x, B.h + Q.hearthH + 0.015, Q.z);

    const pot = add(new THREE.CylinderGeometry(Q.potR, Q.potR * 0.76, Q.potH, 28, 1, true), MAT.potIron,
      Q.x, Q.potY, Q.z);
    pot.castShadow = false;
    const potBottom = add(new THREE.CircleGeometry(Q.potR * 0.75, 28), MAT.potIron,
      Q.x, Q.potY - Q.potH / 2, Q.z);
    potBottom.rotation.x = -Math.PI / 2;
    const rim = add(new THREE.TorusGeometry(Q.potR, 0.014, 6, 28), MAT.potIron,
      Q.x, Q.potY + Q.potH / 2, Q.z);
    rim.rotation.x = Math.PI / 2;
    // 罨盖
    const lid = add(cyl(Q.potR * 0.96, Q.potR * 0.96, 0.025, 28), MAT.earth,
      Q.x, Q.potY + Q.potH / 2 + 0.018, Q.z);
    lid.castShadow = true;

    // 留针二三口，插在外面试火候
    for (const [dx, dz, rz] of [[-0.06, 0.05, 0.24], [0.02, -0.05, -0.18], [0.10, 0.03, -0.32]]) {
      const trial = add(cyl(0.003, 0.003, 0.22, 6), MAT.needleSteel,
        Q.x + dx, Q.potY + Q.potH / 2 + 0.13, Q.z + dz);
      trial.rotation.z = rz;
    }

    // 釜下火苗
    fireGroup = new THREE.Group();
    root.add(fireGroup);
    const rnd = seeded(303);
    const flameGeo = new THREE.ConeGeometry(0.035, 0.15, 6);
    for (let i = 0; i < 5; i++) {
      const f = new THREE.Mesh(flameGeo, MAT.fire);
      const fx = Q.x + (rnd() - 0.5) * 0.38;
      const fz = Q.z + (rnd() - 0.5) * 0.30;
      f.position.set(fx, B.h + Q.hearthH + 0.09, fz);
      f.userData.baseY = f.position.y;
      f.userData.phase = rnd() * TAU;
      fireGroup.add(f);
      fireCones.push(f);
    }

    fireLight = new THREE.PointLight(0xff7c32, 0.0, 5.5, 2);
    fireLight.position.set(Q.x, 1.32, Q.z + 0.36);
    root.add(fireLight);

    // 淬火木桶
    const bucket = add(new THREE.CylinderGeometry(Q.bucketR, Q.bucketR * 0.86, Q.bucketH, 22, 1, true),
      MAT.woodBucket, Q.bucketX, B.h + Q.bucketH / 2, Q.z);
    bucket.castShadow = true;
    add(new THREE.CircleGeometry(Q.bucketR * 0.86, 26), MAT.woodDark,
      Q.bucketX, B.h + 0.012, Q.z).rotation.x = -Math.PI / 2;
    for (const y of [B.h + 0.10, B.h + Q.bucketH - 0.08]) {
      const band = add(new THREE.TorusGeometry(Q.bucketR * 0.97, 0.018, 6, 26), MAT.iron,
        Q.bucketX, y, Q.z);
      band.rotation.x = Math.PI / 2;
    }
    const bucketRim = add(new THREE.TorusGeometry(Q.bucketR, 0.022, 6, 26), MAT.woodDark,
      Q.bucketX, B.h + Q.bucketH, Q.z);
    bucketRim.rotation.x = Math.PI / 2;

    waterMesh = add(new THREE.CircleGeometry(Q.bucketR * 0.84, 26), MAT.water,
      Q.bucketX, Q.waterY, Q.z);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.castShadow = false;
    waterMesh.receiveShadow = false;
  }

  /* ================= 针盘（成针） ================= */

  let needleInstances = null;
  {
    add(box(N.trayW, 0.035, N.trayD), MAT.wood,
      N.x, B.h + 0.0175, N.z);
    for (const sz of [-1, 1]) {
      add(box(N.trayW, 0.07, 0.025), MAT.woodDark,
        N.x, B.h + 0.035, N.z + sz * (N.trayD / 2 - 0.0125));
    }
    for (const sx of [-1, 1]) {
      add(box(0.025, 0.07, N.trayD), MAT.woodDark,
        N.x + sx * (N.trayW / 2 - 0.0125), B.h + 0.035, N.z);
    }
    add(box(N.trayW - 0.08, 0.012, N.trayD - 0.08), MAT.cloth,
      N.x, B.h + 0.041, N.z);

    const needleGeo = new THREE.CylinderGeometry(1, 1, 1, 6);
    needleInstances = new THREE.InstancedMesh(needleGeo, MAT.needleSteel, N.count);
    const m4 = new THREE.Matrix4();
    const qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
    const qy = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const rnd = seeded(909);
    for (let i = 0; i < N.count; i++) {
      const x = N.x + (rnd() - 0.5) * (N.trayW - 0.22);
      const z = N.z + (rnd() - 0.5) * (N.trayD - 0.18);
      const yaw = (rnd() - 0.5) * 1.2;
      qy.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      const q = qy.clone().multiply(qx);
      v.set(x, B.h + 0.052 + rnd() * 0.008, z);
      sc.set(N.r * (0.8 + rnd() * 0.4), N.len, N.r * (0.8 + rnd() * 0.4));
      m4.compose(v, q, sc);
      needleInstances.setMatrixAt(i, m4);
    }
    needleInstances.instanceMatrix.needsUpdate = true;
    needleInstances.castShadow = true;
    needleInstances.receiveShadow = true;
    root.add(needleInstances);
  }

  /* ================= 淬火蒸汽 ================= */

  const STEAM_N = 32;
  const steamGeo = new THREE.BufferGeometry();
  const steamPos = new Float32Array(STEAM_N * 3);
  const steamSeed = [];
  let steamPoints = null;
  {
    const rnd = seeded(814);
    for (let i = 0; i < STEAM_N; i++) {
      steamSeed.push({
        phase: rnd(),
        r: 0.02 + rnd() * 0.15,
        a: rnd() * TAU,
        speed: 0.25 + rnd() * 0.32,
      });
    }
    steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPos, 3));
    steamPoints = new THREE.Points(steamGeo, MAT.steam);
    steamPoints.frustumCulled = false;
    steamPoints.name = 'steam';
    steamPoints.visible = false;
    root.add(steamPoints);
  }

  /* ================= 热点 ================= */

  const hotspotGeo = new THREE.SphereGeometry(0.065, 16, 12);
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
  addHotspot('wire', W.x, W.spoolY + W.flangeR + 0.26, W.z);
  addHotspot('die', (D.x0 + D.x1) / 2, D.frameTopY + 0.14, D.frameBackZ + 0.24);
  addHotspot('file', F.x, F.wheelY + F.wheelR + 0.20, F.z);
  addHotspot('punch', P.x, 1.38, P.z);
  addHotspot('quench', Q.bucketX, B.h + Q.bucketH + 0.28, Q.z);
  addHotspot('needle', N.x, B.h + 0.42, N.z);

  /* ================= 剖切 ================= */

  // 沿 Z 切：法向 (0,0,−1)，常数 = 切面 z；保留 z ≤ 切面 的后半边。
  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.0);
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
    if (!o.isMesh) return;
    if (o === ground) { o.castShadow = false; return; }
    if (o.material && o.material.transparent) return;
    o.receiveShadow = true;
    if (o.material !== MAT.hotspot) o.castShadow = true;
  });
  ground.castShadow = false;

  /* ================= 每帧更新 ================= */

  function update(dt, d) {
    const time = sim.time;
    const active = (Number(d.passes) || 0) > 0;

    // 磨盘与线卷
    if (grindSpinner) grindSpinner.rotation.z = sim.theta;
    spool.rotation.z = -sim.theta * 0.5;

    // 钢锥起落
    if (punchGroup) {
      punchGroup.position.y = P.tipRestY + P.tipAmp * (0.5 - 0.5 * Math.cos(sim.theta * 2));
    }

    // 线径：由 derived 的 d0 与 wireD 逐段插值（视觉放大）
    const d0 = Number(d.d0) || 2;
    const d1 = Number(d.wireD) || d0;
    for (const seg of wireSegments) {
      const ratio = clamp(d1 / d0, 1e-4, 10);
      const dia = d0 * Math.pow(ratio, seg.frac);
      const r = wireVisualR(dia);
      seg.mesh.scale.set(r, 1, r);
    }

    // 道次：露出相应数量的模片
    const shown = Math.min(D.count, Math.max(0, Math.floor(Number(d.passes) || 0)));
    for (let i = 0; i < dieMeshes.length; i++) {
      dieMeshes[i].visible = i < shown;
    }

    // 针坯与针鼻示意
    if (punchNeedle) {
      const r = wireVisualR(d1);
      punchNeedle.scale.set(r, 1, r);
    }
    if (eyeTorus) {
      eyeTorus.scale.setScalar(clamp(Number(d.eyeD) / P.eyeDBaseMm, 0.45, 1.8));
    }

    // 釜火
    if (fireGroup) fireGroup.visible = active;
    if (emberBed) emberBed.visible = active;
    if (fireLight) fireLight.intensity = active ? 0.9 + 0.25 * Math.sin(time * 8.5) : 0;
    if (fireGroup && active) {
      for (const f of fireCones) {
        const k = 0.72 + 0.34 * Math.abs(Math.sin(time * 5.8 + f.userData.phase));
        f.scale.y = k;
        f.position.y = f.userData.baseY + 0.02 * Math.sin(time * 7.0 + f.userData.phase);
      }
    }

    // 水面与蒸汽
    if (waterMesh) {
      waterMesh.position.y = Q.waterY + 0.003 * Math.sin(time * 2.4);
    }
    const steamOn = active && !!d.quench;
    if (steamPoints) steamPoints.visible = steamOn;
    if (steamOn) {
      const attr = steamGeo.getAttribute('position');
      for (let i = 0; i < STEAM_N; i++) {
        const s = steamSeed[i];
        const t = (time * s.speed + s.phase) % 1;
        const spread = 0.22 + t * 0.75;
        steamPos[i * 3] = Q.bucketX + Math.cos(s.a) * s.r * spread;
        steamPos[i * 3 + 1] = Q.waterY + 0.03 + t * 1.45;
        steamPos[i * 3 + 2] = Q.z + Math.sin(s.a) * s.r * spread;
      }
      attr.needsUpdate = true;
    }
    MAT.steam.opacity = steamOn ? 0.42 + 0.08 * Math.sin(time * 1.7) : 0;
  }

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam(id, value) {
      if (id === 'quench' && !Number(value) && steamPoints) steamPoints.visible = false;
      if (id === 'passes' && dieMeshes.length) {
        const n = Math.min(D.count, Math.max(0, Math.floor(Number(value) || 0)));
        for (let i = 0; i < dieMeshes.length; i++) dieMeshes[i].visible = i < n;
      }
    },
  };
}
