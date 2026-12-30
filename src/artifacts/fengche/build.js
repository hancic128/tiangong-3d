/**
 * 风车（扬谷）三维场景
 *
 * 坐标约定：
 *   X —— 风扇轴向；+X 侧有圆形观察窗与手摇曲柄。
 *   Y —— 向上。
 *   Z —— 风向；风从风扇箱的 +Z 出口吹出，谷流在 z≈0.18 处落下，
 *        秕糠被吹向 z≈1.05 的接糠筐，谷粒落进 z≈0.22 的接谷箱。
 *
 * 几何自洽：风扇箱、料斗、接谷箱、接糠筐、风道与粒子受风区都从
 * data.js 的 CONST.layout 推出；粒子用同一组终速与线性拖曳
 * a_y = -g - (g/v_t)·v_y、a_z = -(g/v_t)·(v_z - v_air)。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import { terminalVelocity } from './sim.js';
import {
  woodTexture, groundTexture, box, cyl,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;
const Y_AXIS = new THREE.Vector3(0, 1, 0);

/* ------------------------------------------------------------------ */
/* 小几何工具                                                          */
/* ------------------------------------------------------------------ */

/** 四壁梯形箱（上下开口，无底无盖）。用于料斗与下料口。 */
function taperedBoxGeometry(topW, topD, botW, botD, h) {
  const yT = h / 2, yB = -h / 2;
  const faces = [
    // 前 z+
    [[-botW / 2, yB, botD / 2], [botW / 2, yB, botD / 2], [topW / 2, yT, topD / 2], [-topW / 2, yT, topD / 2]],
    // 后 z-
    [[botW / 2, yB, -botD / 2], [-botW / 2, yB, -botD / 2], [-topW / 2, yT, -topD / 2], [topW / 2, yT, -topD / 2]],
    // 右 x+
    [[botW / 2, yB, botD / 2], [botW / 2, yB, -botD / 2], [topW / 2, yT, -topD / 2], [topW / 2, yT, topD / 2]],
    // 左 x-
    [[-botW / 2, yB, -botD / 2], [-botW / 2, yB, botD / 2], [-topW / 2, yT, topD / 2], [-topW / 2, yT, -topD / 2]],
  ];
  const v = [];
  for (const q of faces) {
    const [a, b, c, d] = q;
    v.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

/** 带圆孔的侧板（平面在 YZ，厚度沿 X，圆心在原点）。w = 世界 Z 向宽，h = 世界 Y 向高。 */
function circleWindowPanel(w, h, r, depth) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, -h / 2);
  shape.lineTo(w / 2, -h / 2);
  shape.lineTo(w / 2, h / 2);
  shape.lineTo(-w / 2, h / 2);
  shape.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, r, 0, TAU, true);
  shape.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: false, curveSegments: 24, steps: 1,
  });
  // 局部 XY → 世界 ZY；挤出方向局部 Z → 世界 X。
  geo.rotateY(Math.PI / 2);
  geo.translate(-depth / 2, 0, 0);
  return geo;
}

/** 两点之间的圆杆。 */
function barBetween(a, b, radius, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(1e-4, dir.length());
  const mesh = new THREE.Mesh(cyl(radius, radius, len, 8), mat);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(Y_AXIS, dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const L = CONST.layout;
  const C = CONST;
  const { fanX, fanY, fanZ } = L;
  const HW = L.housing.w, HH = L.housing.h, HD = L.housing.d;
  const OPEN_BOTTOM = fanY - HH / 2 + 0.03;
  const OPEN_TOP = fanY + HH / 2 - 0.03;
  const OPEN_H = OPEN_TOP - OPEN_BOTTOM;

  /* ================= 材质 ================= */

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texBamboo = woodTexture('#8c6f3f', '#6a5430');
  const texGround = groundTexture();

  const MAT = {
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    bamboo: new THREE.MeshStandardMaterial({
      map: texBamboo, roughness: 0.85, metalness: 0.02, side: THREE.DoubleSide,
    }),
    hopper: new THREE.MeshStandardMaterial({
      map: texWood, roughness: 0.86, metalness: 0.02, side: THREE.DoubleSide,
    }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.55, metalness: 0.75 }),
    grain: new THREE.MeshStandardMaterial({ color: 0xd8b25a, roughness: 0.9 }),
    grainParticle: new THREE.MeshStandardMaterial({ color: 0xdcb760, roughness: 0.88 }),
    chaff: new THREE.MeshStandardMaterial({ color: 0xcbb98f, roughness: 1.0 }),
    chaffParticle: new THREE.MeshStandardMaterial({ color: 0xded1ad, roughness: 1.0 }),
    air: new THREE.MeshBasicMaterial({
      color: 0xcfe9f5, transparent: true, opacity: 0.24, depthWrite: false,
    }),
    glass: new THREE.MeshBasicMaterial({
      color: 0xc9e6ef, transparent: true, opacity: 0.08,
      side: THREE.DoubleSide, depthWrite: false,
    }),
    hotspot: new THREE.MeshBasicMaterial({
      color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false,
    }),
    straw: new THREE.MeshStandardMaterial({
      color: 0xc7a25a, roughness: 1.0, side: THREE.DoubleSide,
    }),
    sack: new THREE.MeshStandardMaterial({ color: 0x8f6f4a, roughness: 1.0 }),
    sackTie: new THREE.MeshStandardMaterial({ color: 0x6b5035, roughness: 1.0 }),
  };
  MAT.ground = new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1.0 });

  const clipMats = [];
  const reg = (m) => { clipMats.push(m); return m; };
  for (const k of ['wood', 'woodDark', 'bamboo', 'hopper', 'iron', 'grain', 'chaff']) reg(MAT[k]);

  const cast = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };

  /* ================= 地面与散落糠屑 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(48, 48), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  root.add(ground);

  let seed = 20250317;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };

  {
    const geo = new THREE.BoxGeometry(0.018, 0.005, 0.036);
    const scatter = new THREE.InstancedMesh(geo, MAT.chaff, 90);
    scatter.receiveShadow = true;
    const m4 = new THREE.Matrix4();
    const e = new THREE.Euler();
    const q = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < 90; i++) {
      const x = -0.95 + rnd() * 1.9;
      const z = 0.35 + rnd() * 1.35;
      e.set(0, rnd() * TAU, 0);
      q.setFromEuler(e);
      v.set(x, 0.006 + rnd() * 0.004, z);
      const s = 0.7 + rnd() * 0.8;
      sc.set(s, 1, s);
      m4.compose(v, q, sc);
      scatter.setMatrixAt(i, m4);
    }
    scatter.instanceMatrix.needsUpdate = true;
    root.add(scatter);
  }

  /* ================= 场边：稻捆与麻袋（环境陈设，不参与分选） ================= */

  {
    const sheaf = new THREE.Group();
    sheaf.position.set(1.22, 0, 0.64);
    const headGeo = new THREE.ConeGeometry(0.018, 0.085, 5);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + (rnd() - 0.5) * 0.5;
      const r0 = 0.04 + rnd() * 0.05;
      const r1 = 0.18 + rnd() * 0.14;
      const h = 0.74 + rnd() * 0.20;
      const top = new THREE.Vector3(Math.cos(a) * r1, h, Math.sin(a) * r1);
      sheaf.add(barBetween(
        new THREE.Vector3(Math.cos(a) * r0, 0.01, Math.sin(a) * r0),
        top, 0.012, MAT.straw,
      ));
      if (i % 2 === 0) {
        const head = new THREE.Mesh(headGeo, MAT.grainParticle);
        head.position.copy(top).add(new THREE.Vector3(0, 0.025, 0));
        head.castShadow = true;
        sheaf.add(head);
      }
    }
    const tie = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.125, 0.07, 18, 1, true),
      MAT.sackTie,
    );
    tie.position.y = 0.34;
    tie.castShadow = true;
    sheaf.add(tie);
    root.add(sheaf);

    // 两三根散落的稻秆
    for (let i = 0; i < 5; i++) {
      const x = 0.70 + rnd() * 0.95;
      const z = 0.15 + rnd() * 1.0;
      const a = rnd() * TAU;
      const len = 0.35 + rnd() * 0.25;
      root.add(barBetween(
        new THREE.Vector3(x, 0.012, z),
        new THREE.Vector3(x + Math.cos(a) * len, 0.012, z + Math.sin(a) * len),
        0.007, MAT.straw,
      ));
    }

    // 两只麻袋
    for (const [sx, sz, sc] of [[0.98, -0.30, 1.0], [1.34, -0.52, 0.82]]) {
      const g = new THREE.Group();
      g.position.set(sx, 0, sz);
      g.scale.setScalar(sc);
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 10), MAT.sack);
      body.scale.set(1.04, 0.92, 0.90);
      body.position.y = 0.255;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);
      const neck = new THREE.Mesh(cyl(0.055, 0.125, 0.10, 12), MAT.sack);
      neck.position.y = 0.515;
      neck.castShadow = true;
      g.add(neck);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.102, 0.018, 6, 20), MAT.sackTie);
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.50;
      g.add(band);
      root.add(g);
    }
  }

  /* ================= 风扇箱体 ================= */

  const housingG = new THREE.Group();
  root.add(housingG);

  {
    const top = new THREE.Mesh(box(HW, 0.06, HD), MAT.wood);
    top.position.set(fanX, fanY + HH / 2 - 0.03, fanZ);
    housingG.add(cast(top));

    const bottom = new THREE.Mesh(box(HW, 0.06, HD), MAT.wood);
    bottom.position.set(fanX, fanY - HH / 2 + 0.03, fanZ);
    housingG.add(cast(bottom));

    const sideMinus = new THREE.Mesh(box(0.05, HH, HD), MAT.woodDark);
    sideMinus.position.set(fanX - HW / 2 + 0.025, fanY, fanZ);
    housingG.add(cast(sideMinus));

    const back = new THREE.Mesh(box(HW, HH, 0.05), MAT.woodDark);
    back.position.set(fanX, fanY, fanZ - HD / 2 + 0.025);
    housingG.add(cast(back));

    // +X 侧板：带圆形观察窗
    const windowGeo = circleWindowPanel(HD, HH, 0.36, 0.05);
    const sidePlus = new THREE.Mesh(windowGeo, MAT.wood);
    sidePlus.position.set(fanX + HW / 2, fanY, fanZ);
    housingG.add(cast(sidePlus));

    // 观察窗的薄玻璃：只为了告诉观众「这是窗，不是风口」
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.355, 28), MAT.glass);
    glass.rotation.y = Math.PI / 2;
    glass.position.set(fanX + HW / 2 + 0.03, fanY, fanZ);
    housingG.add(glass);

    // 出风口（+Z）的上、下木框，给开口一个收边
    for (const y of [fanY - HH / 2 + 0.08, fanY + HH / 2 - 0.08]) {
      const rail = new THREE.Mesh(box(HW, 0.08, 0.06), MAT.wood);
      rail.position.set(fanX, y, fanZ + HD / 2 + 0.02);
      housingG.add(cast(rail));
    }

    // 箱体四角立柱，给木箱一个清楚的框架
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(box(0.07, HH + 0.04, 0.07), MAT.woodDark);
        post.position.set(
          fanX + sx * (HW / 2 - 0.035), fanY, fanZ + sz * (HD / 2 - 0.035),
        );
        housingG.add(cast(post));
      }
    }
  }

  // 箱内一点暖光，让观察窗里的风扇能看清（不是史料，纯展示）
  const fanLight = new THREE.PointLight(0xffe2b4, 0.7, 1.4, 2);
  fanLight.position.set(fanX + 0.22, fanY + 0.05, fanZ + 0.15);
  root.add(fanLight);

  /* ================= 风扇 ================= */

  const rotor = new THREE.Group();
  rotor.position.set(fanX, fanY, fanZ);
  root.add(rotor);

  {
    const hub = new THREE.Mesh(cyl(0.09, 0.09, L.fanThick, 16), MAT.woodDark);
    hub.rotation.z = Math.PI / 2;
    hub.castShadow = true;
    rotor.add(hub);

    const bladeLen = L.fanR - 0.10;
    const bladeGeo = box(L.fanThick, bladeLen, 0.025);
    for (let i = 0; i < L.fanBlades; i++) {
      const g = new THREE.Group();
      g.rotation.x = (i / L.fanBlades) * TAU;
      const blade = new THREE.Mesh(bladeGeo, MAT.wood);
      blade.position.set(0, 0.10 + bladeLen / 2, 0);
      blade.rotation.y = 0.32;
      blade.castShadow = true;
      blade.receiveShadow = true;
      g.add(blade);
      rotor.add(g);
    }

    // 轮缘两道
    for (const sx of [-L.fanThick / 2, L.fanThick / 2]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(L.fanR - 0.02, 0.016, 8, 40), MAT.woodDark);
      rim.rotation.y = Math.PI / 2;
      rim.position.x = sx;
      rim.castShadow = true;
      rotor.add(rim);
    }
  }

  // 风扇轴（静止）
  {
    const shaftLen = HW / 2 + 0.28;
    const shaft = new THREE.Mesh(cyl(0.035, 0.035, shaftLen, 10), MAT.iron);
    shaft.rotation.z = Math.PI / 2;
    shaft.position.set(fanX + shaftLen / 2 - 0.02, fanY, fanZ);
    shaft.castShadow = true;
    root.add(shaft);
  }

  /* ================= 手摇曲柄 ================= */

  const crank = new THREE.Group();
  crank.position.set(fanX + HW / 2 + 0.09, fanY, fanZ);
  root.add(crank);

  {
    const arm = new THREE.Mesh(box(0.045, 0.30, 0.055), MAT.woodDark);
    arm.position.y = 0.15;
    arm.castShadow = true;
    crank.add(arm);

    const handle = new THREE.Mesh(cyl(0.026, 0.026, 0.20, 10), MAT.wood);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(0.11, 0.30, 0);
    handle.castShadow = true;
    crank.add(handle);

    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), MAT.woodDark);
    knob.position.set(0.21, 0.30, 0);
    knob.castShadow = true;
    crank.add(knob);
  }

  /* ================= 料斗与下料口 ================= */

  const hop = L.hopper;
  const hopperG = new THREE.Group();
  hopperG.position.set(hop.cx, 0, hop.cz);
  root.add(hopperG);

  {
    const bodyH = hop.topY - hop.bottomY;
    const body = new THREE.Mesh(
      taperedBoxGeometry(hop.topW, hop.topD, hop.botW, hop.botD, bodyH),
      MAT.hopper,
    );
    body.position.y = (hop.topY + hop.bottomY) / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    hopperG.add(body);

    // 顶部四边框
    for (const sz of [-1, 1]) {
      const rail = new THREE.Mesh(box(hop.topW + 0.06, 0.055, 0.055), MAT.wood);
      rail.position.set(0, hop.topY, sz * (hop.topD / 2));
      hopperG.add(cast(rail));
    }
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(box(0.055, 0.055, hop.topD + 0.06), MAT.wood);
      rail.position.set(sx * (hop.topW / 2), hop.topY, 0);
      hopperG.add(cast(rail));
    }

    // 下料口
    const chuteH = hop.bottomY - hop.chuteBottomY;
    const chute = new THREE.Mesh(
      taperedBoxGeometry(hop.botW, hop.botD, 0.24, 0.18, chuteH),
      MAT.hopper,
    );
    chute.position.y = (hop.bottomY + hop.chuteBottomY) / 2;
    chute.castShadow = true;
    hopperG.add(chute);

    // 料斗里的谷堆
    const pile = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.12, 18), MAT.grain);
    pile.position.y = hop.topY - 0.075;
    pile.castShadow = true;
    pile.receiveShadow = true;
    hopperG.add(pile);
  }

  // 料斗斜撑（从箱体顶到料斗侧）
  root.add(barBetween(
    new THREE.Vector3(fanX - HW / 2 + 0.06, fanY + HH / 2 - 0.02, fanZ + HD / 2 - 0.10),
    new THREE.Vector3(hop.cx - hop.topW / 2 + 0.04, hop.topY - 0.16, hop.cz - 0.02),
    0.030, MAT.woodDark,
  ));
  root.add(barBetween(
    new THREE.Vector3(fanX + HW / 2 - 0.06, fanY + HH / 2 - 0.02, fanZ + HD / 2 - 0.10),
    new THREE.Vector3(hop.cx + hop.topW / 2 - 0.04, hop.topY - 0.16, hop.cz - 0.02),
    0.030, MAT.woodDark,
  ));

  /* ================= 风门（可升降挡板） ================= */

  const gateMesh = new THREE.Mesh(box(HW - 0.06, OPEN_H, 0.05), MAT.wood);
  gateMesh.position.set(fanX, fanY, fanZ + HD / 2 + 0.03);
  gateMesh.castShadow = true;
  gateMesh.receiveShadow = true;
  root.add(gateMesh);

  /* ================= 接谷箱 ================= */

  const gb = L.grainBox;
  const grainBoxG = new THREE.Group();
  root.add(grainBoxG);

  {
    const bottom = new THREE.Mesh(box(gb.w, 0.05, gb.d), MAT.wood);
    bottom.position.set(gb.cx, gb.cy - gb.h / 2 + 0.025, gb.cz);
    grainBoxG.add(cast(bottom));

    for (const sz of [-1, 1]) {
      const side = new THREE.Mesh(box(gb.w, gb.h, 0.045), MAT.wood);
      side.position.set(gb.cx, gb.cy, gb.cz + sz * (gb.d / 2 - 0.0225));
      grainBoxG.add(cast(side));
    }
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(box(0.045, gb.h, gb.d), MAT.woodDark);
      side.position.set(gb.cx + sx * (gb.w / 2 - 0.0225), gb.cy, gb.cz);
      grainBoxG.add(cast(side));
    }

    // 接谷箱里的谷堆
    const pile = new THREE.Mesh(new THREE.ConeGeometry(0.23, 0.14, 18), MAT.grain);
    pile.position.set(gb.cx, gb.cy + 0.13, gb.cz);
    pile.castShadow = true;
    pile.receiveShadow = true;
    grainBoxG.add(pile);
  }

  /* ================= 接糠筐 ================= */

  const cb = L.chaffBasket;
  const chaffBasketG = new THREE.Group();
  root.add(chaffBasketG);

  {
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(cb.rTop, cb.rBot, cb.h, 24, 1, true),
      MAT.bamboo,
    );
    wall.position.set(cb.cx, cb.h / 2, cb.cz);
    wall.castShadow = true;
    wall.receiveShadow = true;
    chaffBasketG.add(wall);

    const bottom = new THREE.Mesh(new THREE.CircleGeometry(cb.rBot, 24), MAT.woodDark);
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.set(cb.cx, 0.012, cb.cz);
    bottom.receiveShadow = true;
    chaffBasketG.add(bottom);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(cb.rTop, 0.022, 8, 32), MAT.woodDark);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(cb.cx, cb.h, cb.cz);
    rim.castShadow = true;
    chaffBasketG.add(rim);

    // 两道竹箍
    for (const y of [0.13, 0.26]) {
      const rr = cb.rBot + (cb.rTop - cb.rBot) * (y / cb.h) + 0.006;
      const band = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.010, 6, 32), MAT.woodDark);
      band.rotation.x = Math.PI / 2;
      band.position.set(cb.cx, y, cb.cz);
      band.castShadow = true;
      chaffBasketG.add(band);
    }

    // 筐里的糠堆
    const pile = new THREE.Mesh(new THREE.ConeGeometry(0.31, 0.15, 20), MAT.chaff);
    pile.position.set(cb.cx, 0.26, cb.cz);
    pile.castShadow = true;
    pile.receiveShadow = true;
    chaffBasketG.add(pile);
  }

  /* ================= 支架 ================= */

  {
    const legH = fanY - HH / 2;
    for (const sx of [-0.50, 0.30]) {
      for (const sz of [-0.95, -0.15]) {
        const leg = new THREE.Mesh(box(0.08, legH, 0.08), MAT.woodDark);
        leg.position.set(sx, legH / 2, sz);
        leg.castShadow = true;
        leg.receiveShadow = true;
        root.add(leg);

        const foot = new THREE.Mesh(box(0.14, 0.04, 0.14), MAT.wood);
        foot.position.set(sx, 0.02, sz);
        foot.castShadow = true;
        root.add(foot);
      }
    }

    // 箱体下的纵横档
    for (const sx of [-0.50, 0.30]) {
      const rail = new THREE.Mesh(box(0.08, 0.08, 0.88), MAT.wood);
      rail.position.set(sx, legH - 0.05, -0.55);
      rail.castShadow = true;
      root.add(rail);
    }
    for (const sz of [-0.95, -0.15]) {
      const rail = new THREE.Mesh(box(0.88, 0.08, 0.08), MAT.wood);
      rail.position.set(-0.10, legH - 0.05, sz);
      rail.castShadow = true;
      root.add(rail);
    }

    // 一道低横撑
    const brace = new THREE.Mesh(box(0.06, 0.06, 0.80), MAT.woodDark);
    brace.position.set(-0.50, 0.22, -0.55);
    brace.castShadow = true;
    root.add(brace);
  }

  /* ================= 风（可视化气流） ================= */

  const AIR_N = 16;
  const airMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.012, 0.012, 0.22), MAT.air, AIR_N,
  );
  airMesh.frustumCulled = false;
  airMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(airMesh);

  const airData = Array.from({ length: AIR_N }, (_, i) => ({
    phase: i / AIR_N,
    u: rnd(),
    v: rnd(),
  }));

  /* ================= 谷粒 / 秕糠粒子 ================= */

  const GRAIN_N = 180;
  const CHAFF_N = 80;
  const vtg = terminalVelocity(C.particle.grain);
  const vtc = terminalVelocity(C.particle.chaff);

  const grainMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.016, 6, 4), MAT.grainParticle, GRAIN_N,
  );
  const chaffMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.022, 0.007, 0.040), MAT.chaffParticle, CHAFF_N,
  );
  for (const m of [grainMesh, chaffMesh]) {
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(m);
  }

  const grainPool = Array.from({ length: GRAIN_N }, () => ({ alive: false }));
  const chaffPool = Array.from({ length: CHAFF_N }, () => ({ alive: false }));
  let grainNext = 0, chaffNext = 0, spawnAcc = 0;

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
  for (let i = 0; i < GRAIN_N; i++) setDeadMatrix(grainMesh, i);
  for (let i = 0; i < CHAFF_N; i++) setDeadMatrix(chaffMesh, i);
  grainMesh.instanceMatrix.needsUpdate = true;
  chaffMesh.instanceMatrix.needsUpdate = true;

  const VIS = L.visuals;
  const JET = L.airJet;

  function spawnOne(d) {
    const cf = Math.max(0, Math.min(1, (Number(sim.p.chaffFrac) || 0) / 100));
    const isChaff = rnd() < cf;
    const separated = rnd() < (isChaff ? d.chaffSep : d.loss);
    const pool = isChaff ? chaffPool : grainPool;
    const idx = isChaff ? chaffNext : grainNext;
    if (isChaff) chaffNext = (chaffNext + 1) % CHAFF_N;
    else grainNext = (grainNext + 1) % GRAIN_N;

    const p = pool[idx];
    p.alive = true;
    p.isChaff = isChaff;
    p.separated = separated;
    p.exposure = separated ? 1 : (isChaff ? VIS.chaffShadow : VIS.grainShadow);
    p.minWind = separated ? (isChaff ? VIS.minBlowV : VIS.minLossV) : 0;
    p.x = (rnd() * 2 - 1) * 0.11;
    p.y = L.drop.y;
    p.z = L.drop.z + (rnd() * 2 - 1) * 0.04;
    p.vy = -0.15;
    p.vz = 0;
    p.age = 0;
    p.rx = rnd() * TAU;
    p.ry = rnd() * TAU;
    p.rz = rnd() * TAU;
    p.spin = (rnd() * 2 - 1) * 2.0;
    return p;
  }

  function integrate(p, sdt, d, vt) {
    p.age += sdt;
    const inJet = p.z > JET.z0 && p.z < JET.z1 && p.y > JET.y0 && p.y < JET.y1;
    let wind = 0;
    if (inJet) wind = p.separated ? Math.max(d.vAir, p.minWind) : d.vAir * p.exposure;
    const k = C.g / vt;
    // 线性拖曳：a_y = -g - (g/v_t) v_y，a_z = -(g/v_t)(v_z - v_air)
    p.vy += (-C.g - k * p.vy) * sdt;
    p.vz += (-k * (p.vz - wind)) * sdt;
    p.y += p.vy * sdt;
    p.z += p.vz * sdt;
    if (p.z > VIS.basketClampZ) { p.z = VIS.basketClampZ; p.vz = 0; }
    if (p.z < -0.12) { p.z = -0.12; p.vz = 0; }
    if (p.y < 0.34 || p.age > 4) p.alive = false;
  }

  function writeParticle(mesh, i, p) {
    pPos.set(p.x, p.y, p.z);
    if (p.isChaff) {
      pEuler.set(p.rx, p.ry + sim.time * p.spin, p.rz);
      pQuat.setFromEuler(pEuler);
    } else {
      pQuat.identity();
    }
    pScale.set(1, 1, 1);
    pMat.compose(pPos, pQuat, pScale);
    mesh.setMatrixAt(i, pMat);
  }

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

  const hs = {
    fan: addHotspot('fan', fanX + 0.12, fanY + 0.26, fanZ + 0.10),
    crank: addHotspot('crank', fanX + HW / 2 + 0.24, fanY + 0.20, fanZ),
    housing: addHotspot('housing', fanX - 0.30, fanY + HH / 2 + 0.04, fanZ - 0.25),
    hopper: addHotspot('hopper', hop.cx, hop.topY - 0.04, hop.cz + 0.06),
    gate: addHotspot('gate', fanX, OPEN_TOP - 0.20, fanZ + HD / 2 + 0.02),
    wind: addHotspot('wind', 0, 1.02, 0.52),
    grain: addHotspot('grain', 0, 1.34, 0.18),
    chaff: addHotspot('chaff', 0, 1.05, 0.84),
    grainOut: addHotspot('grainOut', 0, 0.40, 0.22),
    chaffOut: addHotspot('chaffOut', 0, 0.28, cb.cz),
    frame: addHotspot('frame', 0.30, 0.32, -0.15),
  };

  /* ================= 剖切 ================= */

  const clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0.16);
  function setClipping(on, xPos) {
    clipPlane.constant = xPos;
    for (const m of clipMats) {
      m.clippingPlanes = on ? [clipPlane] : null;
      m.clipShadows = on;
      m.needsUpdate = true;
    }
  }

  /* ================= 每帧更新 ================= */

  let gateFrac = sim.p.blast
    ? Math.max(0, Math.min(100, Number(sim.p.damper) || 0)) / 100
    : 0;

  function update(dt, d) {
    // 风扇与曲柄
    rotor.rotation.x = sim.theta;
    crank.rotation.x = sim.theta;

    // 风门：风扇照转，风门开度只切气流
    const target = sim.p.blast
      ? Math.max(0, Math.min(100, Number(sim.p.damper) || 0)) / 100
      : 0;
    gateFrac += (target - gateFrac) * Math.min(1, dt * 8);
    gateFrac = Math.max(0, Math.min(1, gateFrac));
    const gateH = Math.max(0.001, (1 - gateFrac) * OPEN_H);
    gateMesh.scale.y = gateH / OPEN_H;
    gateMesh.position.y = OPEN_BOTTOM + gateH / 2;
    gateMesh.visible = gateH > 0.01;
    hs.gate.position.set(fanX, OPEN_BOTTOM + gateH / 2, fanZ + HD / 2 + 0.02);

    // 气流条纹：从风门上方开口吹出
    const airOn = d.vAir > 0.05 && gateFrac > 0.04;
    airMesh.visible = airOn;
    if (airOn) {
      const speed = 0.7 + d.vAir * 0.35;
      const openBottom = OPEN_BOTTOM + gateH;
      const span = Math.max(0.02, OPEN_TOP - openBottom);
      for (let i = 0; i < AIR_N; i++) {
        const a = airData[i];
        const z = -0.05 + ((a.phase + sim.time * speed) % 1) * 0.96;
        const x = -0.26 + a.u * 0.52;
        const y = openBottom + (0.10 + a.v * 0.80) * span;
        pPos.set(x, y, z);
        pQuat.identity();
        pScale.set(1, 1, 1);
        pMat.compose(pPos, pQuat, pScale);
        airMesh.setMatrixAt(i, pMat);
      }
      airMesh.instanceMatrix.needsUpdate = true;
    }

    // 粒子：从料斗落下，受风拖曳；分离/损失的概率来自 derive()
    const sdt = sim.paused ? 0 : dt * sim.timeScale;
    if (sdt > 0) {
      if (d.throughput > 0.01) {
        const rate = 180 * Math.min(1.6, d.throughput / 220);
        spawnAcc += rate * sdt;
        let guard = 0;
        while (spawnAcc >= 1 && guard++ < 24) {
          spawnAcc -= 1;
          spawnOne(d);
        }
      } else {
        spawnAcc = 0;
      }

      for (let i = 0; i < GRAIN_N; i++) {
        const p = grainPool[i];
        if (p.alive) integrate(p, sdt, d, vtg);
        if (p.alive) writeParticle(grainMesh, i, p);
        else setDeadMatrix(grainMesh, i);
      }
      for (let i = 0; i < CHAFF_N; i++) {
        const p = chaffPool[i];
        if (p.alive) integrate(p, sdt, d, vtc);
        if (p.alive) writeParticle(chaffMesh, i, p);
        else setDeadMatrix(chaffMesh, i);
      }
      grainMesh.instanceMatrix.needsUpdate = true;
      chaffMesh.instanceMatrix.needsUpdate = true;
    }
  }

  return {
    root, rotor, crank, hotspots, update, setClipping,
    onParam() {
      // 几何与参数无关：风门由 update() 按 sim.p 平滑跟随，料斗/箱体尺寸固定。
      // 这个入口保留给外壳，便于将来增加「重建料斗」等操作。
    },
  };
}
