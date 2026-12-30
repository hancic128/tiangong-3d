/**
 * 彰施（染色）三维场景
 *
 * 坐标：X 自左向右为工序方向（蓝草 → 沤蓝池 → 石灰/靛泥 → 染缸 → 晾晒架），
 * Y 向上，Z 为横向；晾晒架在后方（−Z），染缸与染布在前。
 *
 * 几何自洽：池、缸、吊布架、晾晒架的尺寸都从 CONST.layout 读出；
 * 布的颜色由 sim.derive() 的色深/上染率/氧化开关驱动；
 * 缸上布架的升降由 sim.theta 驱动，与读数无关，只为看得清。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture, makeWater,
  box, cyl, makeCanvas,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const Y_AXIS = new THREE.Vector3(0, 1, 0);

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 把一根「高度为 1」的圆柱摆到两点之间。 */
function setBar(mesh, a, b) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(1e-4, dir.length());
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(Y_AXIS, dir.normalize());
  mesh.scale.set(1, len, 1);
}

/** 织物的经纬纹理（程序化，只作布面的细纹）。 */
function weaveTexture() {
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  g.fillStyle = '#f2ecdd';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i <= 32; i++) {
    const p = (i / 32) * 256;
    g.strokeStyle = i % 2 ? '#d9cfb8' : '#e6dcc5';
    g.lineWidth = 1;
    g.globalAlpha = 0.55;
    g.beginPath(); g.moveTo(p, 0); g.lineTo(p, 256); g.stroke();
    g.beginPath(); g.moveTo(0, p); g.lineTo(256, p); g.stroke();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 4);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 布的颜色（由 derive 的色深、上染率、氧化开关驱动）。 */
const COL_UNDYED = new THREE.Color(0xe7dfc8);
const COL_INDIGO = new THREE.Color(0x1c3a70);
const COL_LEUCO = new THREE.Color(0xb8c46b);
const COL_VAT = new THREE.Color(0x2b5a5a);
const COL_VAT_INDIGO = new THREE.Color(0x1f3f78);

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const L = CONST.layout;
  const V = L.vat;
  const D = L.dip;

  /* ================= 材质 ================= */

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texBamboo = woodTexture('#b89a52', '#8a7038');
  const texStone = stoneTexture();
  const texStoneDark = stoneTexture('#77726a', '#4c4842');
  const texClay = stoneTexture('#8a7056', '#5a4432');
  const texGround = groundTexture();
  const texWeave = weaveTexture();

  const MAT = {
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    bamboo: new THREE.MeshStandardMaterial({ map: texBamboo, roughness: 0.8, metalness: 0.02 }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.94, metalness: 0 }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStoneDark, roughness: 0.95, metalness: 0 }),
    clay: new THREE.MeshStandardMaterial({ map: texClay, color: 0xb39a80, roughness: 0.9, metalness: 0.01, side: THREE.DoubleSide }),
    clayDark: new THREE.MeshStandardMaterial({ map: texClay, color: 0x6f5a44, roughness: 0.96, metalness: 0, side: THREE.DoubleSide }),
    vatOuter: new THREE.MeshStandardMaterial({ map: texClay, color: 0x9b8269, roughness: 0.9, metalness: 0.01, side: THREE.DoubleSide }),
    vatInner: new THREE.MeshStandardMaterial({ map: texClay, color: 0x5a4634, roughness: 0.98, metalness: 0, side: THREE.BackSide }),
    lime: new THREE.MeshStandardMaterial({ color: 0xf2efe3, roughness: 1 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x4f7a3d, roughness: 1, side: THREE.DoubleSide }),
    leafDark: new THREE.MeshStandardMaterial({ color: 0x365a2d, roughness: 1 }),
    indigo: new THREE.MeshStandardMaterial({ color: 0x172b4d, roughness: 0.55, metalness: 0.05 }),
    vatLiquid: new THREE.MeshStandardMaterial({
      color: 0x2b5a5a, roughness: 0.16, metalness: 0.05, transparent: true, opacity: 0.9,
      side: THREE.DoubleSide, depthWrite: false,
    }),
    cloth: new THREE.MeshStandardMaterial({
      map: texWeave, color: 0xe7dfc8, roughness: 0.95, metalness: 0.01, side: THREE.DoubleSide,
    }),
    clothDip: new THREE.MeshStandardMaterial({
      map: texWeave, color: 0xb8c46b, roughness: 0.82, metalness: 0.01, side: THREE.DoubleSide,
    }),
    bubble: new THREE.MeshBasicMaterial({
      color: 0xb9dce6, transparent: true, opacity: 0.5, depthWrite: false,
    }),
    drop: new THREE.MeshStandardMaterial({
      color: 0x9fc4cf, roughness: 0.1, metalness: 0.05, transparent: true, opacity: 0.82, depthWrite: false,
    }),
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1.0 }),
    hotspot: new THREE.MeshBasicMaterial({
      color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false,
    }),
  };

  const clipMats = [];
  const reg = (m) => { if (m && !clipMats.includes(m)) clipMats.push(m); return m; };
  for (const k of [
    'wood', 'woodDark', 'bamboo', 'stone', 'stoneDark', 'clay', 'clayDark',
    'vatOuter', 'vatInner', 'vatLiquid', 'leaf', 'leafDark', 'lime', 'indigo', 'cloth', 'clothDip',
  ]) reg(MAT[k]);

  /* ================= 地面 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 26), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  root.add(ground);

  /* ================= 蓝草：叶堆与茎束 ================= */

  {
    const rnd = seeded(1637);
    const leafGeo = new THREE.CircleGeometry(0.11, 6);
    leafGeo.scale(1.5, 1, 0.35);
    const leafMesh = new THREE.InstancedMesh(leafGeo, MAT.leaf, L.leaf.count);
    leafMesh.castShadow = true;
    leafMesh.receiveShadow = true;

    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < L.leaf.count; i++) {
      const x = L.leaf.x + (rnd() - 0.5) * L.leaf.spreadX;
      const z = L.leaf.z + (rnd() - 0.5) * L.leaf.spreadZ;
      const y = 0.04 + rnd() * 0.34;
      e.set(-Math.PI / 2 + (rnd() - 0.5) * 0.9, rnd() * TAU, (rnd() - 0.5) * 0.6);
      q.setFromEuler(e);
      v.set(x, y, z);
      const s = 0.75 + rnd() * 0.75;
      sc.set(s, s, s);
      m4.compose(v, q, sc);
      leafMesh.setMatrixAt(i, m4);
    }
    leafMesh.instanceMatrix.needsUpdate = true;
    root.add(leafMesh);

    // 茎束：几根斜放/直立的蓝草茎
    const rnd2 = seeded(2037);
    for (let i = 0; i < 8; i++) {
      const stem = new THREE.Mesh(cyl(0.018, 0.026, 0.75 + rnd2() * 0.5, 6), MAT.leafDark);
      stem.position.set(
        L.leaf.x + (rnd2() - 0.5) * 1.3,
        0.28 + rnd2() * 0.25,
        L.leaf.z + (rnd2() - 0.5) * 1.2,
      );
      stem.rotation.z = (rnd2() - 0.5) * 1.6;
      stem.rotation.x = (rnd2() - 0.5) * 0.7;
      stem.castShadow = true;
      stem.receiveShadow = true;
      root.add(stem);
    }
  }

  /* ================= 沤蓝池 ================= */

  const pitU = { uTime: { value: 0 }, uFlow: { value: 0.2 } };
  {
    const P = L.pit;
    const rimT = 0.12;
    const rimMat = MAT.stone;

    for (const sx of [-1, 1]) {
      const wall = new THREE.Mesh(box(rimT, P.rimH, P.d), rimMat);
      wall.position.set(P.x + sx * (P.w / 2 - rimT / 2), P.rimH / 2, P.z);
      wall.castShadow = true;
      wall.receiveShadow = true;
      root.add(wall);
    }
    for (const sz of [-1, 1]) {
      const wall = new THREE.Mesh(box(P.w, P.rimH, rimT), rimMat);
      wall.position.set(P.x, P.rimH / 2, P.z + sz * (P.d / 2 - rimT / 2));
      wall.castShadow = true;
      wall.receiveShadow = true;
      root.add(wall);
    }

    const bottom = new THREE.Mesh(box(P.w - 2 * rimT, 0.06, P.d - 2 * rimT), MAT.stoneDark);
    bottom.position.set(P.x, 0.03, P.z);
    bottom.receiveShadow = true;
    root.add(bottom);

    const w = P.w - 2 * rimT;
    const d = P.d - 2 * rimT;
    const { material: wm, uniforms: wu } = makeWater({ color: 0x47683f, foam: 0xcfd9b6 });
    pitU.uTime = wu.uTime;
    pitU.uFlow = wu.uFlow;
    const water = new THREE.Mesh(new THREE.PlaneGeometry(w, d, 12, 10), wm);
    water.rotation.x = -Math.PI / 2;
    water.position.set(P.x, P.waterY, P.z);
    root.add(water);

    // 水面的浮叶
    const rnd = seeded(731);
    const leafGeo = new THREE.CircleGeometry(0.09, 5);
    leafGeo.scale(1.4, 1, 0.3);
    const floatMesh = new THREE.InstancedMesh(leafGeo, MAT.leaf, 18);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < 18; i++) {
      e.set(-Math.PI / 2 + (rnd() - 0.5) * 0.25, rnd() * TAU, (rnd() - 0.5) * 0.3);
      q.setFromEuler(e);
      v.set(
        P.x + (rnd() - 0.5) * (w * 0.82),
        P.waterY + 0.012,
        P.z + (rnd() - 0.5) * (d * 0.82),
      );
      const s = 0.7 + rnd() * 0.6;
      sc.set(s, s, s);
      m4.compose(v, q, sc);
      floatMesh.setMatrixAt(i, m4);
    }
    floatMesh.instanceMatrix.needsUpdate = true;
    root.add(floatMesh);

    // 搅草的木棍
    const stick = new THREE.Mesh(cyl(0.022, 0.028, 1.35, 6), MAT.bamboo);
    stick.position.set(P.x + 0.78, 0.72, P.z + 0.68);
    stick.rotation.z = 0.34;
    stick.rotation.x = 0.08;
    stick.castShadow = true;
    root.add(stick);
  }

  /* ================= 石灰与石灰罐 ================= */

  {
    const mound = new THREE.Mesh(new THREE.ConeGeometry(L.lime.r, L.lime.h, 14), MAT.lime);
    mound.position.set(L.lime.x, L.lime.h / 2, L.lime.z);
    mound.castShadow = true;
    mound.receiveShadow = true;
    root.add(mound);

    const small = new THREE.Mesh(new THREE.ConeGeometry(L.lime.r * 0.55, L.lime.h * 0.65, 10), MAT.lime);
    small.position.set(L.lime.x - 0.32, L.lime.h * 0.325, L.lime.z + 0.26);
    small.castShadow = true;
    root.add(small);

    const jarG = new THREE.Group();
    jarG.position.set(L.limeJar.x, 0, L.limeJar.z);
    const body = new THREE.Mesh(cyl(L.limeJar.r * 0.88, L.limeJar.r, L.limeJar.h, 16), MAT.clay);
    body.position.y = L.limeJar.h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    jarG.add(body);
    const jarRim = new THREE.Mesh(new THREE.TorusGeometry(L.limeJar.r * 0.88, 0.022, 6, 16), MAT.clayDark);
    jarRim.rotation.x = Math.PI / 2;
    jarRim.position.y = L.limeJar.h;
    jarG.add(jarRim);
    const scoop = new THREE.Mesh(box(0.14, 0.025, 0.22), MAT.wood);
    scoop.position.set(0.18, L.limeJar.h * 0.82, 0.06);
    scoop.rotation.z = -0.35;
    jarG.add(scoop);
    root.add(jarG);
  }

  /* ================= 靛泥/靛饼 ================= */

  {
    const C = L.cake;
    const tray = new THREE.Mesh(box(0.82, 0.04, 0.78), MAT.wood);
    tray.position.set(C.x, 0.02, C.z);
    tray.receiveShadow = true;
    root.add(tray);

    const rnd = seeded(1889);
    const positions = [
      [-0.18, 0.07, -0.15], [0.17, 0.07, 0.13], [-0.14, 0.20, 0.14],
      [0.15, 0.20, -0.10], [0.0, 0.32, 0.01],
    ];
    for (let i = 0; i < C.count; i++) {
      const pos = positions[i % positions.length];
      const cake = new THREE.Mesh(cyl(C.r * 0.92, C.r, C.h, 22), MAT.indigo);
      cake.position.set(C.x + pos[0], pos[1] + C.h / 2, C.z + pos[2]);
      cake.rotation.y = rnd() * TAU;
      cake.castShadow = true;
      cake.receiveShadow = true;
      root.add(cake);
    }
  }

  /* ================= 染缸（外壁、内壁、缸沿、染液） ================= */

  let vatPole = null;
  {
    const vat = new THREE.Group();
    vat.position.set(V.x, 0, V.z);
    root.add(vat);

    const outer = new THREE.Mesh(
      new THREE.CylinderGeometry(V.rTop, V.rBottom, V.h, 40, 1, true), MAT.vatOuter,
    );
    outer.position.y = V.baseY + V.h / 2;
    outer.castShadow = true;
    outer.receiveShadow = true;
    vat.add(outer);

    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(V.rTop - 0.06, V.rBottom - 0.05, V.h - 0.04, 40, 1, true), MAT.vatInner,
    );
    inner.position.y = V.baseY + V.h / 2 - 0.02;
    inner.receiveShadow = true;
    vat.add(inner);

    const bottom = new THREE.Mesh(new THREE.CircleGeometry(V.rBottom - 0.04, 32), MAT.clayDark);
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.y = V.baseY + 0.025;
    bottom.receiveShadow = true;
    vat.add(bottom);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(V.rTop, 0.055, 8, 40), MAT.clay);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = V.baseY + V.h;
    rim.castShadow = true;
    vat.add(rim);

    const liquid = new THREE.Mesh(new THREE.CircleGeometry(V.rTop - 0.09, 40), MAT.vatLiquid);
    liquid.rotation.x = -Math.PI / 2;
    liquid.position.y = V.waterY;
    vat.add(liquid);

    // 斜插在缸里的搅靛竹棍（原文「每日手执竹棍搅动」）
    vatPole = new THREE.Mesh(cyl(0.024, 0.03, 1.45, 7), MAT.bamboo);
    vatPole.position.set(0.26, 1.16, 0.3);
    vatPole.rotation.z = 0.3;
    vatPole.rotation.x = 0.12;
    vatPole.castShadow = true;
    vat.add(vatPole);
  }

  /* ================= 缸上吊布架（随 sim.theta 升降） ================= */

  const dipG = new THREE.Group();
  dipG.position.set(V.x, D.topY, V.z);
  root.add(dipG);
  {
    // 固定门架
    for (const sx of [-0.86, 0.86]) {
      const post = new THREE.Mesh(box(0.09, 2.25, 0.09), MAT.woodDark);
      post.position.set(V.x + sx, 1.125, V.z);
      post.castShadow = true;
      post.receiveShadow = true;
      root.add(post);
    }
    const topBar = new THREE.Mesh(box(1.9, 0.1, 0.1), MAT.woodDark);
    topBar.position.set(V.x, 2.2, V.z);
    topBar.castShadow = true;
    root.add(topBar);

    // 升降横杆（挂在 dipG 上，随吊架一起动）
    const localBar = new THREE.Mesh(box(1.08, 0.08, 0.1), MAT.wood);
    localBar.position.set(0, 0, 0);
    localBar.castShadow = true;
    dipG.add(localBar);

    // 挂布的小横杆
    const hanger = new THREE.Mesh(box(0.64, 0.06, 0.07), MAT.woodDark);
    hanger.position.set(0, -0.075, 0);
    hanger.castShadow = true;
    dipG.add(hanger);

    // 短绳：横杆 → 挂布杆
    for (const sx of [-0.24, 0.24]) {
      const rope = new THREE.Mesh(cyl(0.009, 0.009, 0.08, 6), MAT.bamboo);
      rope.position.set(sx, -0.038, 0);
      dipG.add(rope);
    }

    // 吊着的布
    const cloth = new THREE.Mesh(
      new THREE.PlaneGeometry(D.clothW, D.clothH, 8, 10), MAT.clothDip,
    );
    cloth.position.set(0, -0.45, 0.012);
    cloth.castShadow = true;
    cloth.receiveShadow = true;
    dipG.add(cloth);
  }

  // 吊架的长绳（单独建，在 update 里重新指向横杆）
  const dipRopes = [];
  for (const sx of [-0.36, 0.36]) {
    const rope = new THREE.Mesh(cyl(0.008, 0.008, 1, 6), MAT.bamboo);
    rope.castShadow = false;
    root.add(rope);
    dipRopes.push({ mesh: rope, sx });
  }

  /* ================= 晾晒架 ================= */

  {
    const R = L.rack;
    for (const sx of [-R.w / 2, R.w / 2]) {
      const post = new THREE.Mesh(box(0.1, R.h, 0.1), MAT.woodDark);
      post.position.set(R.x + sx, R.h / 2, R.z);
      post.castShadow = true;
      post.receiveShadow = true;
      root.add(post);
    }
    const topBar = new THREE.Mesh(box(R.w + 0.24, 0.1, 0.1), MAT.woodDark);
    topBar.position.set(R.x, R.h, R.z);
    topBar.castShadow = true;
    root.add(topBar);

    const hangBar = new THREE.Mesh(box(R.w + 0.06, 0.06, 0.08), MAT.wood);
    hangBar.position.set(R.x, R.clothTopY + 0.02, R.z);
    hangBar.castShadow = true;
    root.add(hangBar);

    // 两侧斜撑
    for (const sx of [-R.w / 2, R.w / 2]) {
      const brace = new THREE.Mesh(cyl(0.035, 0.045, 0.9, 6), MAT.woodDark);
      brace.position.set(R.x + sx, 0.45, R.z + 0.22);
      brace.rotation.x = 0.45;
      brace.castShadow = true;
      root.add(brace);
    }

    for (let i = 0; i < R.clothCount; i++) {
      const x = R.x + (i - (R.clothCount - 1) / 2) * R.gap;
      const cloth = new THREE.Mesh(
        new THREE.PlaneGeometry(R.clothW, R.clothH, 4, 8), MAT.cloth,
      );
      cloth.position.set(x, R.clothTopY - R.clothH / 2, R.z + 0.03);
      cloth.castShadow = true;
      cloth.receiveShadow = true;
      root.add(cloth);

      const peg = new THREE.Mesh(cyl(0.018, 0.024, 0.1, 6), MAT.woodDark);
      peg.position.set(x, R.clothTopY + 0.02, R.z + 0.08);
      peg.rotation.x = Math.PI / 2;
      peg.castShadow = true;
      root.add(peg);
    }
  }

  /* ================= 叠好的布 ================= */

  {
    const P = L.pile;
    for (let i = 0; i < 3; i++) {
      const folded = new THREE.Mesh(box(0.72, 0.07, 0.46), MAT.cloth);
      folded.position.set(P.x + (i - 1) * 0.02, 0.045 + i * 0.075, P.z);
      folded.rotation.y = (i - 1) * 0.07;
      folded.castShadow = true;
      folded.receiveShadow = true;
      root.add(folded);
    }
  }

  /* ================= 粒子：缸内气泡与吊布水滴 ================= */

  const bubbleGroup = new THREE.Group();
  root.add(bubbleGroup);
  const bubbles = [];
  {
    const rnd = seeded(511);
    const bubbleGeo = new THREE.SphereGeometry(0.021, 8, 6);
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(bubbleGeo, MAT.bubble);
      const ang = rnd() * TAU;
      const rad = 0.10 + rnd() * 0.34;
      m.userData = {
        x: Math.cos(ang) * rad,
        z: Math.sin(ang) * rad,
        phase: rnd(),
        speed: 0.10 + rnd() * 0.16,
      };
      m.position.set(V.x + m.userData.x, V.waterY, V.z + m.userData.z);
      m.visible = false;
      bubbleGroup.add(m);
      bubbles.push(m);
    }
  }

  const dropGroup = new THREE.Group();
  root.add(dropGroup);
  const drops = [];
  {
    const rnd = seeded(619);
    const dropGeo = new THREE.SphereGeometry(0.013, 7, 5);
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(dropGeo, MAT.drop);
      m.userData = {
        x: (rnd() - 0.5) * 0.5,
        z: (rnd() - 0.5) * 0.32,
        phase: rnd(),
        speed: 0.7 + rnd() * 0.5,
      };
      m.position.set(V.x + m.userData.x, 1.28, V.z + m.userData.z);
      m.visible = true;
      dropGroup.add(m);
      drops.push(m);
    }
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
  addHotspot('leaf', L.leaf.x, 0.65, L.leaf.z + 0.14);
  addHotspot('pit', L.pit.x, 0.52, L.pit.z + 0.26);
  addHotspot('lime', L.lime.x, 0.52, L.lime.z + 0.08);
  addHotspot('cake', L.cake.x, 0.5, L.cake.z + 0.06);
  addHotspot('vat', V.x, 1.1, V.z + 0.28);
  addHotspot('cloth', V.x + 0.3, 1.18, V.z + 0.38);
  addHotspot('rack', L.rack.x, L.rack.h - 0.05, L.rack.z + 0.12);

  /* ================= 剖切 ================= */

  // 沿 z 切：法向 (0,0,−1)，常数 = 切面 z。切掉 z > 切面 的正面，露出缸内。
  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.28);
  function setClipping(on, zPos) {
    clipPlane.constant = Number.isFinite(zPos) ? zPos : 0.28;
    for (const m of clipMats) {
      m.clippingPlanes = on ? [clipPlane] : null;
      m.clipShadows = on;
      m.needsUpdate = true;
    }
  }

  /* ================= 每帧更新 ================= */

  const finalColor = new THREE.Color();
  const dipColor = new THREE.Color();
  const bathColor = new THREE.Color();
  const ropeA = new THREE.Vector3();
  const ropeB = new THREE.Vector3();

  function update(dt, d) {
    // 水面
    if (pitU.uTime) pitU.uTime.value = sim.time;
    if (pitU.uFlow) pitU.uFlow.value = 0.15 + 0.28 * clamp(d.soak, 0, 1);

    // 吊布架：theta 一圈 = 一次升降
    const phase = 0.5 - 0.5 * Math.cos(sim.theta);   // 0 上，1 下
    const raised = 1 - phase;
    dipG.position.set(V.x, D.topY - D.travel * phase, V.z);

    for (const r of dipRopes) {
      ropeA.set(V.x + r.sx, 2.2, V.z);
      ropeB.set(V.x + r.sx, dipG.position.y + 0.03, V.z);
      setBar(r.mesh, ropeA, ropeB);
    }

    // 颜色：架上布按色深；吊布在水中为靛白，抬出后氧化为靛蓝
    const air = !!d.air;
    const depth = clamp(d.colorDepth, 0, 1);
    const uptake = clamp(d.uptake, 0, 1);
    finalColor.copy(COL_UNDYED);
    if (air) finalColor.lerp(COL_INDIGO, depth);
    else finalColor.lerp(COL_LEUCO, uptake);
    MAT.cloth.color.copy(finalColor);

    dipColor.copy(COL_UNDYED).lerp(COL_LEUCO, uptake);
    if (air) dipColor.lerp(finalColor, 0.15 + 0.85 * raised);
    MAT.clothDip.color.copy(dipColor);

    // 染液：颜色随实配浓度加深（可被剖切）
    bathColor.copy(COL_VAT).lerp(COL_VAT_INDIGO, clamp(d.conc / 3, 0, 1));
    MAT.vatLiquid.color.copy(bathColor);
    MAT.vatLiquid.opacity = 0.55 + 0.4 * clamp(d.conc / 3, 0, 1);

    // 搅靛竹棍轻微晃动
    if (vatPole) vatPole.rotation.y = Math.sin(sim.theta * 0.5) * 0.18;

    // 气泡
    const hasDye = d.pureIndigo > 1e-6;
    bubbleGroup.visible = hasDye;
    if (hasDye) {
      for (const b of bubbles) {
        const t = (sim.time * b.userData.speed + b.userData.phase) % 1;
        const sc = 0.45 + 0.75 * Math.sin(Math.PI * t);
        b.position.set(
          V.x + b.userData.x + Math.sin(t * 8 + b.userData.phase * 12) * 0.025,
          0.08 + t * (V.waterY - 0.08),
          V.z + b.userData.z + Math.cos(t * 7 + b.userData.phase * 9) * 0.02,
        );
        b.scale.setScalar(sc);
        b.visible = t < 0.94;
      }
    }

    // 吊布滴水
    dropGroup.visible = hasDye && raised > 0.32;
    if (dropGroup.visible) {
      for (const m of drops) {
        const t = (sim.time * m.userData.speed + m.userData.phase) % 1;
        m.position.set(
          V.x + m.userData.x,
          1.3 - t * 0.5,
          V.z + m.userData.z,
        );
        m.visible = t < 0.9;
      }
    }
  }

  /* ================= 初始状态 ================= */

  update(0, sim.derive());
  setClipping(false, 0.28);

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam(id) {
      if (id === 'air' || id === 'mordant' || id === 'dips' || id === 'conc') {
        update(0, sim.derive());
      }
    },
  };
}
