/**
 * 砻（稻谷脱壳）三维场景
 *
 * 坐标约定：
 *   X、Z —— 水平面；Y 向上。砻的上扇绕 Y 轴转，下扇与砻盘不动。
 *   谷从中央受谷口进入，从两扇齿面的四周出来，落进下方的砻盘；
 *   砻盘外缘的粒子/堆表示砻后的米与壳，右侧竹筛里是筛过的糙米。
 *
 * 几何自洽（全部从 data.js 的 CONST.layout 推出）：
 *   下扇顶面 y = lower.topY
 *   齿高 h、齿隙 g（放大 10 倍显示）：
 *     上扇底面 y = lower.topY + 2h + g·visualScale
 *   上扇随 gap 参数上下移动；rotation.y = sim.theta。
 *   3D 粒子通过 InstancedMesh 表示谷粒、米粒、谷壳；出料率与
 *   derive() 的脱壳率、碎米率、回砻率一致。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture, box, cyl,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function cast(m) {
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** 下扇的圆（带中心孔），厚度沿 Y。 */
function discWithHoleGeometry(radius, hole, thickness) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, radius, 0, TAU, false);
  const holePath = new THREE.Path();
  holePath.absarc(0, 0, hole, 0, TAU, true);
  shape.holes.push(holePath);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness, bevelEnabled: false, curveSegments: 56, steps: 1,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -thickness / 2, 0);
  return geo;
}

/**
 * 一圈圈斜齿。centerY 是齿的中心高度，h 是齿高。
 * 木砻用木齿，土砻用竹齿（材质由调用者给）。
 */
function makeTeeth(material, centerY, rings, h) {
  const geo = new THREE.BoxGeometry(0.07, h, 0.022);
  const total = rings.reduce((s, r) => s + r.n, 0);
  const mesh = new THREE.InstancedMesh(geo, material, total);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const pos = new THREE.Vector3();
  const sc = new THREE.Vector3(1, 1, 1);
  let idx = 0;
  for (let ri = 0; ri < rings.length; ri++) {
    const ring = rings[ri];
    for (let i = 0; i < ring.n; i++) {
      const a = (i / ring.n) * TAU + (ri % 2) * (TAU / ring.n) * 0.5;
      pos.set(Math.cos(a) * ring.r, centerY, Math.sin(a) * ring.r);
      // 纵斜齿：在放射方向上再斜一点
      e.set(0, -a + (i % 2 ? 0.18 : -0.18), 0);
      q.setFromEuler(e);
      m4.compose(pos, q, sc);
      mesh.setMatrixAt(idx++, m4);
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const C = CONST;
  const L = C.layout;

  /* ================= 贴图与材质 ================= */

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texBamboo = woodTexture('#8c6f3f', '#6a5430');
  const texEarth = stoneTexture('#b39255', '#7e6435');
  const texGround = groundTexture();

  const MAT = {
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    bamboo: new THREE.MeshStandardMaterial({ map: texBamboo, roughness: 0.85, metalness: 0.02 }),
    earth: new THREE.MeshStandardMaterial({ map: texEarth, roughness: 0.98, metalness: 0.0 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.55, metalness: 0.75 }),
    funnelWood: new THREE.MeshStandardMaterial({
      map: texWood, roughness: 0.86, metalness: 0.02, side: THREE.DoubleSide,
    }),
    funnelEarth: new THREE.MeshStandardMaterial({
      map: texEarth, roughness: 0.98, metalness: 0.0, side: THREE.DoubleSide,
    }),
    envWood: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    envBamboo: new THREE.MeshStandardMaterial({
      map: texBamboo, roughness: 0.85, metalness: 0.02, side: THREE.DoubleSide,
    }),
    paddyPile: new THREE.MeshStandardMaterial({ color: 0xd4ae58, roughness: 0.96 }),
    ricePile: new THREE.MeshStandardMaterial({ color: 0xe7d2a2, roughness: 0.9 }),
    huskPile: new THREE.MeshStandardMaterial({ color: 0xd6c7a3, roughness: 1.0 }),
    paddyParticle: new THREE.MeshStandardMaterial({ color: 0xd6b35a, roughness: 0.95 }),
    riceParticle: new THREE.MeshStandardMaterial({ color: 0xead8ad, roughness: 0.9 }),
    huskParticle: new THREE.MeshStandardMaterial({ color: 0xd9caa8, roughness: 1.0 }),
    cloth: new THREE.MeshStandardMaterial({ color: 0x8f7b5e, roughness: 1.0 }),
    hotspot: new THREE.MeshBasicMaterial({
      color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false,
    }),
  };
  MAT.ground = new THREE.MeshStandardMaterial({
    map: texGround, color: 0xc4b094, roughness: 1.0,
  });

  const clipMats = [];
  const reg = (m) => { clipMats.push(m); return m; };
  for (const k of ['wood', 'woodDark', 'bamboo', 'earth', 'iron', 'funnelWood', 'funnelEarth']) {
    reg(MAT[k]);
  }

  let seed = 20260410;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };

  /* ================= 地面 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  root.add(ground);

  /* ================= 谷堆 ================= */

  const gp = L.grainPile;
  {
    const mat = new THREE.Mesh(new THREE.CircleGeometry(gp.r * 1.35, 32), MAT.cloth);
    mat.rotation.x = -Math.PI / 2;
    mat.position.set(gp.x, 0.004, gp.z);
    mat.receiveShadow = true;
    root.add(mat);

    const pile = new THREE.Mesh(new THREE.ConeGeometry(gp.r, gp.h, 28), MAT.paddyPile);
    pile.position.set(gp.x, gp.h / 2, gp.z);
    cast(pile);
    root.add(pile);
  }

  {
    const N = 70;
    const geo = new THREE.SphereGeometry(0.010, 5, 4);
    const scatter = new THREE.InstancedMesh(geo, MAT.paddyParticle, N);
    scatter.receiveShadow = true;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const pos = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      const a = rnd() * TAU;
      const r = gp.r * (0.55 + rnd() * 0.9);
      pos.set(gp.x + Math.cos(a) * r, 0.010, gp.z + Math.sin(a) * r);
      e.set(0, rnd() * TAU, 0);
      q.setFromEuler(e);
      const s = 0.75 + rnd() * 0.55;
      sc.set(1.25 * s, 0.6 * s, 0.78 * s);
      m4.compose(pos, q, sc);
      scatter.setMatrixAt(i, m4);
    }
    scatter.instanceMatrix.needsUpdate = true;
    root.add(scatter);
  }

  /* ================= 谷壳堆（筛旁） ================= */

  const hp = L.huskPile;
  {
    const pile = new THREE.Mesh(new THREE.ConeGeometry(hp.r, hp.h, 22), MAT.huskPile);
    pile.position.set(hp.x, hp.h / 2, hp.z);
    cast(pile);
    root.add(pile);
  }

  {
    const N = 55;
    const geo = new THREE.BoxGeometry(0.018, 0.004, 0.028);
    const scatter = new THREE.InstancedMesh(geo, MAT.huskParticle, N);
    scatter.receiveShadow = true;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const pos = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      const a = rnd() * TAU;
      const r = hp.r * (0.6 + rnd() * 1.6);
      pos.set(hp.x + Math.cos(a) * r, 0.008, hp.z + Math.sin(a) * r);
      e.set(0, rnd() * TAU, 0);
      q.setFromEuler(e);
      const s = 0.7 + rnd() * 0.7;
      sc.set(s, 1, s);
      m4.compose(pos, q, sc);
      scatter.setMatrixAt(i, m4);
    }
    scatter.instanceMatrix.needsUpdate = true;
    root.add(scatter);
  }

  /* ================= 筛（竹筛 + 矮凳） ================= */

  const sv = L.sieve;
  {
    const group = new THREE.Group();
    group.position.set(sv.x, 0, sv.z);
    root.add(group);

    // 矮凳：三条腿 + 圆凳面 + 横撑
    const topY = sv.y - 0.01;
    const stool = new THREE.Mesh(cyl(0.31, 0.33, 0.04, 24), MAT.envWood);
    stool.position.set(0, topY, 0);
    cast(stool);
    group.add(stool);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + Math.PI / 6;
      const legH = topY - 0.02;
      const leg = new THREE.Mesh(box(0.055, legH, 0.055), MAT.envWood);
      leg.position.set(Math.cos(a) * 0.25, legH / 2, Math.sin(a) * 0.25);
      cast(leg);
      group.add(leg);
    }
    const brace = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.014, 6, 32), MAT.envWood);
    brace.rotation.x = Math.PI / 2;
    brace.position.y = 0.11;
    brace.castShadow = true;
    group.add(brace);

    // 筛身
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(sv.r, sv.r * 0.88, sv.h, 40, 1, true),
      MAT.envBamboo,
    );
    wall.position.y = sv.y + sv.h / 2;
    cast(wall);
    group.add(wall);

    const bottom = new THREE.Mesh(new THREE.CircleGeometry(sv.r * 0.88, 40), MAT.envWood);
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.y = sv.y + 0.012;
    bottom.receiveShadow = true;
    group.add(bottom);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(sv.r, 0.012, 6, 40), MAT.envWood);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = sv.y + sv.h;
    cast(rim);
    group.add(rim);

    // 筛里的糙米
    const rice = new THREE.Mesh(new THREE.ConeGeometry(sv.r * 0.68, 0.09, 26), MAT.ricePile);
    rice.position.y = sv.y + 0.057;
    cast(rice);
    group.add(rice);
  }

  /* ================= 砻盘与底座 ================= */

  const lowerTopY = L.lower.topY;
  const upperBottomBaseY = lowerTopY + 2 * L.teeth.h + L.gap.ref * L.gap.visualScale;
  const upperTopBaseY = upperBottomBaseY + L.upper.t;

  {
    const floor = new THREE.Mesh(new THREE.CircleGeometry(L.tray.outerR, 64), MAT.woodDark);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = L.tray.floorY;
    floor.receiveShadow = true;
    root.add(floor);

    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(L.tray.outerR, L.tray.outerR, L.tray.wallH, 64, 1, true),
      MAT.woodDark,
    );
    wall.position.y = L.tray.floorY + L.tray.wallH / 2;
    cast(wall);
    root.add(wall);

    const innerRim = new THREE.Mesh(
      new THREE.TorusGeometry(L.tray.innerR, 0.010, 6, 48), MAT.wood,
    );
    innerRim.rotation.x = Math.PI / 2;
    innerRim.position.y = L.tray.floorY + 0.015;
    root.add(innerRim);

    // 托住下扇的短墩
    const pedestal = new THREE.Mesh(cyl(0.22, 0.24, 0.06, 24), MAT.woodDark);
    pedestal.position.y = L.tray.floorY + 0.03;
    cast(pedestal);
    root.add(pedestal);

    // 四条腿
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4;
      const x = Math.cos(a) * 0.78;
      const z = Math.sin(a) * 0.78;
      const leg = new THREE.Mesh(box(0.085, L.tray.floorY, 0.085), MAT.woodDark);
      leg.position.set(x, L.tray.floorY / 2, z);
      cast(leg);
      root.add(leg);

      const foot = new THREE.Mesh(box(0.14, 0.035, 0.14), MAT.wood);
      foot.position.set(x, 0.0175, z);
      foot.castShadow = true;
      root.add(foot);
    }

    // 环形横撑
    const stretcher = new THREE.Mesh(
      new THREE.TorusGeometry(0.78, 0.018, 6, 48), MAT.woodDark,
    );
    stretcher.rotation.x = Math.PI / 2;
    stretcher.position.y = 0.16;
    root.add(stretcher);
  }

  /* ================= 砻心（静止竖轴） ================= */

  {
    const shaftH = L.shaft.topY - 0.46;
    const shaft = new THREE.Mesh(cyl(L.shaft.r, L.shaft.r, shaftH, 10), MAT.woodDark);
    shaft.position.y = 0.46 + shaftH / 2;
    cast(shaft);
    root.add(shaft);
    // 轴顶小帽
    const cap = new THREE.Mesh(new THREE.SphereGeometry(L.shaft.r * 1.35, 10, 8), MAT.woodDark);
    cap.position.y = L.shaft.topY;
    cap.castShadow = true;
    root.add(cap);
  }

  /* ================= 两扇砻（木砻 / 土砻） ================= */

  const lowerRings = [
    { r: 0.17, n: 10 }, { r: 0.29, n: 16 },
    { r: 0.41, n: 22 }, { r: 0.50, n: 26 },
  ];
  const upperRings = [
    { r: 0.17, n: 10 }, { r: 0.28, n: 16 },
    { r: 0.39, n: 22 }, { r: 0.46, n: 24 },
  ];

  function makeHuller(isEarth) {
    const discMat = isEarth ? MAT.earth : MAT.wood;
    const hoopMat = isEarth ? MAT.bamboo : MAT.iron;
    const toothMat = isEarth ? MAT.bamboo : MAT.woodDark;
    const funnelMat = isEarth ? MAT.funnelEarth : MAT.funnelWood;

    const lowerGroup = new THREE.Group();
    const upperGroup = new THREE.Group();

    // ---- 下扇 ----
    const lowerDisc = new THREE.Mesh(
      cyl(L.lower.r, L.lower.r, L.lower.t, 64), discMat,
    );
    lowerDisc.position.y = lowerTopY - L.lower.t / 2;
    cast(lowerDisc);
    lowerGroup.add(lowerDisc);

    if (isEarth) {
      const hoop = new THREE.Mesh(
        new THREE.TorusGeometry(L.lower.r + 0.012, 0.028, 8, 64), hoopMat,
      );
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = lowerTopY - L.lower.t / 2;
      cast(hoop);
      lowerGroup.add(hoop);
    } else {
      for (const y of [lowerTopY - 0.035, lowerTopY - L.lower.t + 0.03]) {
        const band = new THREE.Mesh(
          new THREE.TorusGeometry(L.lower.r + 0.006, 0.011, 8, 64), hoopMat,
        );
        band.rotation.x = Math.PI / 2;
        band.position.y = y;
        lowerGroup.add(band);
      }
    }

    lowerGroup.add(makeTeeth(
      toothMat, lowerTopY + L.teeth.h / 2, lowerRings, L.teeth.h,
    ));

    // ---- 上扇 ----
    const upperDisc = new THREE.Mesh(
      discWithHoleGeometry(L.upper.r, L.holeR, L.upper.t), discMat,
    );
    upperDisc.position.y = upperBottomBaseY + L.upper.t / 2;
    cast(upperDisc);
    upperGroup.add(upperDisc);

    if (isEarth) {
      const hoop = new THREE.Mesh(
        new THREE.TorusGeometry(L.upper.r + 0.012, 0.028, 8, 64), hoopMat,
      );
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = upperBottomBaseY + L.upper.t / 2;
      cast(hoop);
      upperGroup.add(hoop);
    } else {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(L.upper.r + 0.006, 0.011, 8, 64), hoopMat,
      );
      band.rotation.x = Math.PI / 2;
      band.position.y = upperBottomBaseY + L.upper.t * 0.58;
      upperGroup.add(band);
    }

    upperGroup.add(makeTeeth(
      toothMat, upperBottomBaseY - L.teeth.h / 2, upperRings, L.teeth.h,
    ));

    // 受谷孔口沿
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(L.holeR + 0.014, 0.013, 8, 32), hoopMat,
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = upperTopBaseY + 0.004;
    upperGroup.add(collar);

    // 受谷漏斗（教学件，E）
    const funnel = new THREE.Mesh(
      new THREE.CylinderGeometry(L.funnel.topR, L.funnel.botR, L.funnel.h, 28, 1, true),
      funnelMat,
    );
    funnel.position.y = upperTopBaseY + L.funnel.h / 2;
    cast(funnel);
    upperGroup.add(funnel);

    const funnelRim = new THREE.Mesh(
      new THREE.TorusGeometry(L.funnel.topR, 0.010, 6, 32), hoopMat,
    );
    funnelRim.rotation.x = Math.PI / 2;
    funnelRim.position.y = upperTopBaseY + L.funnel.h;
    upperGroup.add(funnelRim);

    // 推柄（横向木臂 + 末端立握杆，E）
    const handleY = upperTopBaseY + 0.03;
    const armLen = L.handle.armTo - L.handle.armFrom;
    const arm = new THREE.Mesh(
      box(armLen, L.handle.armH, L.handle.armW), MAT.woodDark,
    );
    arm.position.set((L.handle.armFrom + L.handle.armTo) / 2, handleY, 0);
    cast(arm);
    upperGroup.add(arm);

    const peg = new THREE.Mesh(
      cyl(L.handle.pegR, L.handle.pegR, L.handle.pegH, 10), MAT.woodDark,
    );
    peg.position.set(L.handle.armTo - 0.06, handleY + L.handle.pegH / 2, 0);
    cast(peg);
    upperGroup.add(peg);

    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(L.handle.pegR * 1.35, 10, 8), MAT.woodDark,
    );
    knob.position.set(L.handle.armTo - 0.06, handleY + L.handle.pegH, 0);
    knob.castShadow = true;
    upperGroup.add(knob);

    return { lowerGroup, upperGroup };
  }

  const woodHuller = makeHuller(false);
  const earthHuller = makeHuller(true);
  root.add(woodHuller.lowerGroup, woodHuller.upperGroup);
  root.add(earthHuller.lowerGroup, earthHuller.upperGroup);

  const upperGroups = [woodHuller.upperGroup, earthHuller.upperGroup];

  /* ================= 3D 粒子：谷、米、谷壳 ================= */

  const P = L.particles;
  const paddyMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.009, 6, 4), MAT.paddyParticle, P.paddy,
  );
  const riceMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.008, 6, 4), MAT.riceParticle, P.rice,
  );
  const huskMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.020, 0.004, 0.030), MAT.huskParticle, P.husk,
  );
  for (const m of [paddyMesh, riceMesh, huskMesh]) {
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.castShadow = true;
    root.add(m);
  }

  const POOLS = {
    paddy: {
      mesh: paddyMesh,
      list: Array.from({ length: P.paddy }, () => ({ alive: false })),
      cursor: 0,
    },
    rice: {
      mesh: riceMesh,
      list: Array.from({ length: P.rice }, () => ({ alive: false })),
      cursor: 0,
    },
    husk: {
      mesh: huskMesh,
      list: Array.from({ length: P.husk }, () => ({ alive: false })),
      cursor: 0,
    },
  };

  const pMat = new THREE.Matrix4();
  const pPos = new THREE.Vector3();
  const pQuat = new THREE.Quaternion();
  const pScale = new THREE.Vector3();
  const pEuler = new THREE.Euler();

  function setDeadMatrix(mesh, i) {
    pPos.set(0, -5, 0);
    pQuat.identity();
    pScale.set(0, 0, 0);
    pMat.compose(pPos, pQuat, pScale);
    mesh.setMatrixAt(i, pMat);
  }
  for (const k of Object.keys(POOLS)) {
    const pool = POOLS[k];
    for (let i = 0; i < pool.list.length; i++) setDeadMatrix(pool.mesh, i);
    pool.mesh.instanceMatrix.needsUpdate = true;
  }

  function alloc(kind) {
    const pool = POOLS[kind];
    const p = pool.list[pool.cursor];
    pool.cursor = (pool.cursor + 1) % pool.list.length;
    p.alive = true;
    p.kind = kind;
    p.state = 'out';
    p.broken = false;
    p.age = 0;
    p.size = 0.85 + rnd() * 0.3;
    p.phase = rnd() * TAU;
    p.rx = rnd() * TAU;
    p.ry = rnd() * TAU;
    p.rz = rnd() * TAU;
    p.spin = (rnd() * 2 - 1) * (kind === 'husk' ? 4.0 : 1.6);
    return p;
  }

  let feedAcc = 0;
  let outAcc = 0;

  function spawnFeed(spawnY) {
    const p = alloc('paddy');
    if (!p) return;
    p.state = 'feed';
    p.x = (rnd() * 2 - 1) * L.holeR * 0.55;
    p.z = (rnd() * 2 - 1) * L.holeR * 0.55;
    p.y = spawnY;
    p.vx = 0;
    p.vz = 0;
    p.vy = -0.12 - rnd() * 0.18;
  }

  function spawnOutput(d, spawnY) {
    const h = clamp(Number(d.hulling) || 0, 0, 1);
    const roll = rnd();
    let kind;
    if (roll < 1 - h) kind = 'paddy';
    else if (roll < 1 - h + h * C.grain.huskFrac) kind = 'husk';
    else kind = 'rice';

    const p = alloc(kind);
    if (!p) return;
    p.state = 'out';
    p.broken = kind === 'rice' ? (rnd() < (Number(d.broken) || 0)) : false;

    const a = rnd() * TAU;
    const r = P.spawnR + (rnd() * 2 - 1) * 0.02;
    p.x = Math.cos(a) * r;
    p.z = Math.sin(a) * r;
    p.y = spawnY;
    const vr = kind === 'husk'
      ? 0.35 + rnd() * 0.45
      : 0.10 + rnd() * 0.30;
    const vt = (rnd() * 2 - 1) * 0.10;
    p.vx = Math.cos(a) * vr - Math.sin(a) * vt;
    p.vz = Math.sin(a) * vr + Math.cos(a) * vt;
    p.vy = -0.08 - rnd() * 0.16;
  }

  function integrateParticle(p, pdt, feedKillY) {
    p.age += pdt;
    if (p.state === 'feed') {
      p.vy -= C.g * pdt;
      p.y += p.vy * pdt;
      if (p.y < feedKillY) p.alive = false;
      return;
    }

    if (p.kind === 'husk') {
      // 谷壳轻，落得慢，还会被气流带偏一点
      p.vy -= C.g * 0.28 * pdt;
      const drag = Math.max(0, 1 - 1.4 * pdt);
      p.vx *= drag;
      p.vz *= drag;
      p.x += Math.sin(sim.time * 3.1 + p.phase) * 0.05 * pdt;
      p.z += Math.cos(sim.time * 2.6 + p.phase) * 0.05 * pdt;
    } else {
      p.vy -= C.g * pdt;
    }
    p.x += p.vx * pdt;
    p.y += p.vy * pdt;
    p.z += p.vz * pdt;

    if (p.y < L.tray.floorY + 0.025) p.alive = false;
  }

  function writeParticle(mesh, i, p) {
    pPos.set(p.x, p.y, p.z);
    pEuler.set(p.rx, p.ry + sim.time * p.spin, p.rz);
    pQuat.setFromEuler(pEuler);
    if (p.kind === 'paddy') {
      pScale.set(1.45 * p.size, 0.68 * p.size, 0.82 * p.size);
    } else if (p.kind === 'rice') {
      if (p.broken) pScale.set(0.70 * p.size, 0.50 * p.size, 0.64 * p.size);
      else pScale.set(1.32 * p.size, 0.55 * p.size, 0.78 * p.size);
    } else {
      pScale.set(p.size, p.size, p.size);
    }
    pMat.compose(pPos, pQuat, pScale);
    mesh.setMatrixAt(i, pMat);
  }

  /* ================= 砻型开关 ================= */

  let typeShown = -1;
  function applyType(earthen) {
    const e = !!earthen;
    woodHuller.lowerGroup.visible = !e;
    woodHuller.upperGroup.visible = !e;
    earthHuller.lowerGroup.visible = e;
    earthHuller.upperGroup.visible = e;
    typeShown = e ? 1 : 0;
  }
  applyType(sim.p.earthen ? 1 : 0);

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

  const handleR = L.handle.armTo - 0.06;
  const handleHotY = upperTopBaseY + 0.03 + L.handle.pegH * 0.55;
  const hs = {
    upper: addHotspot('upper', 0.32, upperTopBaseY + 0.02, 0.18),
    lower: addHotspot('lower', -0.54, lowerTopY - 0.05, 0.05),
    teeth: addHotspot('teeth', 0.50, lowerTopY + 0.03, 0.15),
    shaft: addHotspot('shaft', 0, L.shaft.topY + 0.05, 0.04),
    feed: addHotspot('feed', 0, upperTopBaseY + L.funnel.h * 0.55, 0.20),
    handle: addHotspot('handle', handleR, handleHotY, 0),
    base: addHotspot('base', 0.72, L.tray.floorY - 0.02, 0.34),
    grain: addHotspot('grain', gp.x, gp.h * 0.9, gp.z),
    rice: addHotspot('rice', sv.x, sv.y + 0.14, sv.z),
    husk: addHotspot('husk', hp.x, 0.06, hp.z),
    sieve: addHotspot('sieve', sv.x + 0.28, sv.y + 0.11, sv.z + 0.18),
  };

  /* ================= 剖切 ================= */

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
  function setClipping(on, zPos) {
    clipPlane.constant = zPos;
    for (const m of clipMats) {
      m.clippingPlanes = on ? [clipPlane] : null;
      m.clipShadows = on;
      m.needsUpdate = true;
    }
  }

  /* ================= 每帧更新 ================= */

  function update(dt, d) {
    const earthen = d.earthen ? 1 : 0;
    if (earthen !== typeShown) applyType(earthen);

    const gapOffset = (d.gap - L.gap.ref) * L.gap.visualScale;
    for (const g of upperGroups) {
      g.position.y = gapOffset;
      g.rotation.y = sim.theta;
    }

    // 推柄热点跟随上扇转
    hs.handle.position.set(
      Math.cos(sim.theta) * handleR, handleHotY, -Math.sin(sim.theta) * handleR,
    );

    const sdt = sim.paused ? 0 : dt * sim.timeScale;
    if (sdt <= 0) return;

    // 进料口与出料高度都由几何推出
    const feedSpawnY = upperTopBaseY + L.funnel.h + 0.05 + gapOffset;
    const feedKillY = upperTopBaseY - 0.03 + gapOffset;
    const outSpawnY = lowerTopY + 0.055 + gapOffset;

    if (d.throughput > 0.01) {
      const rate = 48 * Math.min(1.5, d.throughput / 120);
      feedAcc += rate * sdt;
      outAcc += rate * sdt;
      let guard = 0;
      while (feedAcc >= 1 && guard++ < 24) {
        feedAcc -= 1;
        spawnFeed(feedSpawnY);
      }
      guard = 0;
      while (outAcc >= 1 && guard++ < 24) {
        outAcc -= 1;
        spawnOutput(d, outSpawnY);
      }
    } else {
      feedAcc = 0;
      outAcc = 0;
    }

    for (const k of Object.keys(POOLS)) {
      const pool = POOLS[k];
      let touched = false;
      for (let i = 0; i < pool.list.length; i++) {
        const p = pool.list[i];
        if (p.alive) {
          integrateParticle(p, sdt, feedKillY);
          if (p.alive) writeParticle(pool.mesh, i, p);
          else setDeadMatrix(pool.mesh, i);
        } else {
          setDeadMatrix(pool.mesh, i);
        }
        touched = true;
      }
      if (touched) pool.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam(id, value) {
      if (id === 'earthen') applyType(value);
    },
    /** 便于调试/测试：当前两种砻的组。 */
    woodHuller,
    earthHuller,
  };
}
