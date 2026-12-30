/**
 * 膏液（榨油）三维场景
 *
 * 坐标：X 自左向右为工序方向（油料 → 炒锅/甑 → 包饼 → 榨床 → 油），
 * Y 向上，Z 为横向。榨床的大木槽沿 X 摆放；饼是一排沿 X 叠放的圆饼；
 * 楔子在榨床 +X 端的榨板与固定端之间，由撞木向下打入。
 *
 * 楔子的几何来自 sim：
 *   gap = H_pack · c        （榨板后退量）
 *   wedgeX = xAbut − gap/2
 *   s = gap / (2 tan(楔角/2))，楔顶下移 s
 * 因此「满榨楔程」与画面里的楔子位移、榨板位置用的是同一组数。
 *
 * 粒子：蒸汽（Points，甑口与炒锅）、油滴（Points，油槽口 → 缸中）。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture, makeCanvas,
  box, cyl,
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

/** 圆形点粒子贴图。 */
function dotTexture() {
  const c = makeCanvas(64);
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.72)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function lathe(points, seg = 28) {
  return new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), seg);
}

function addMesh(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addBox(parent, mat, w, h, d, x, y, z) {
  return addMesh(parent, box(w, h, d), mat, x, y, z);
}

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const rnd = seeded(1206);
  const L = CONST.layout;
  const Pr = CONST.press;

  /* ================= 材质 ================= */

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texWoodPale = woodTexture('#a98657', '#7b5f36');
  const texBamboo = woodTexture('#a58a4a', '#7a6534');
  const texStraw = woodTexture('#c5ab6a', '#8e7c48');
  const texCake = woodTexture('#b08a52', '#7f6336');
  const texStone = stoneTexture();
  const texStoneDark = stoneTexture('#77726a', '#4c4842');
  const texGround = groundTexture();
  const texDot = dotTexture();

  const MAT = {
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    woodPale: new THREE.MeshStandardMaterial({ map: texWoodPale, roughness: 0.88, metalness: 0.02 }),
    woodOpen: new THREE.MeshStandardMaterial({ map: texWoodPale, roughness: 0.9, metalness: 0.02, side: THREE.DoubleSide }),
    bamboo: new THREE.MeshStandardMaterial({ map: texBamboo, roughness: 0.8, metalness: 0.02 }),
    fence: new THREE.MeshStandardMaterial({ map: texBamboo, color: 0x8c7a55, roughness: 0.9, metalness: 0 }),
    sack: new THREE.MeshStandardMaterial({ map: texStraw, color: 0xd6c49a, roughness: 0.96, metalness: 0 }),
    straw: new THREE.MeshStandardMaterial({ map: texStraw, roughness: 0.96, metalness: 0 }),
    strawOpen: new THREE.MeshStandardMaterial({ map: texStraw, roughness: 0.96, metalness: 0, side: THREE.DoubleSide }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.94, metalness: 0 }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStoneDark, roughness: 0.95, metalness: 0 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x39393e, roughness: 0.55, metalness: 0.75 }),
    ironOpen: new THREE.MeshStandardMaterial({ color: 0x39393e, roughness: 0.55, metalness: 0.75, side: THREE.DoubleSide }),
    ironRust: new THREE.MeshStandardMaterial({ color: 0x6f4a38, roughness: 0.82, metalness: 0.3 }),
    cake: new THREE.MeshStandardMaterial({ map: texCake, roughness: 0.95, metalness: 0 }),
    cakeWrap: new THREE.MeshStandardMaterial({ map: texStraw, roughness: 0.96, metalness: 0.01 }),
    cakeSpent: new THREE.MeshStandardMaterial({ map: texCake, color: 0x8d6c48, roughness: 1 }),
    seed: new THREE.MeshStandardMaterial({ color: 0x2c2519, roughness: 0.86, metalness: 0 }),
    oil: new THREE.MeshStandardMaterial({ color: 0xcf8a1a, roughness: 0.16, metalness: 0.02, transparent: true, opacity: 0.84 }),
    ceramic: new THREE.MeshStandardMaterial({ color: 0x4a3325, roughness: 0.4, metalness: 0.02 }),
    ceramicOpen: new THREE.MeshStandardMaterial({ color: 0x4a3325, roughness: 0.4, metalness: 0.02, side: THREE.DoubleSide }),
    cloth: new THREE.MeshStandardMaterial({ color: 0xd8cbb0, roughness: 0.96, metalness: 0 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x171411, roughness: 1 }),
    fire: new THREE.MeshBasicMaterial({ color: 0xff7a2a }),
    ember: new THREE.MeshBasicMaterial({ color: 0xffb04a }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x4d6639, roughness: 1 }),
    rock: new THREE.MeshStandardMaterial({ map: texStone, color: 0x9b9488, roughness: 0.98 }),
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1.0 }),
    hotspot: new THREE.MeshBasicMaterial({ color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false }),
  };

  const clipMats = [];
  const reg = (m) => { if (m && !clipMats.includes(m)) clipMats.push(m); return m; };
  for (const k of [
    'wood', 'woodDark', 'woodPale', 'woodOpen', 'bamboo', 'fence', 'sack', 'straw', 'strawOpen',
    'stone', 'stoneDark', 'iron', 'ironOpen', 'ironRust', 'cake', 'cakeWrap',
    'cakeSpent', 'seed', 'oil', 'ceramic', 'ceramicOpen', 'cloth', 'dark',
    'fire', 'ember', 'leaf', 'rock',
  ]) reg(MAT[k]);

  /* ================= 地面与背景 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(44, 30), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  root.add(ground);

  // 后景竹篱
  {
    const postGeo = new THREE.CylinderGeometry(0.035, 0.045, 1.1, 6);
    const fence = new THREE.InstancedMesh(postGeo, MAT.fence, 38);
    fence.castShadow = true;
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 38; i++) {
      m4.makeTranslation(-6.4 + i * 0.28, 0.55, -2.55);
      fence.setMatrixAt(i, m4);
    }
    fence.instanceMatrix.needsUpdate = true;
    root.add(fence);
    addBox(root, MAT.fence, 10.8, 0.055, 0.045, -1.2, 0.44, -2.55);
    addBox(root, MAT.fence, 10.8, 0.055, 0.045, -1.2, 0.88, -2.55);
  }

  // 后景树（不参与剖切）
  function addTree(x, z, s = 1) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const trunk = new THREE.Mesh(cyl(0.09 * s, 0.14 * s, 2.0 * s, 7), MAT.woodDark);
    trunk.position.y = 1.0 * s;
    trunk.castShadow = true;
    g.add(trunk);
    for (const [dx, dy, dz, r] of [
      [0, 2.35, 0, 0.78], [0.46, 2.05, 0.12, 0.55], [-0.42, 2.1, -0.1, 0.58], [0.08, 2.75, -0.2, 0.5],
    ]) {
      const f = new THREE.Mesh(new THREE.IcosahedronGeometry(r * s, 1), MAT.leaf);
      f.position.set(dx * s, dy * s, dz * s);
      f.castShadow = true;
      g.add(f);
    }
    root.add(g);
  }
  addTree(-6.4, -3.3, 1.05);
  addTree(4.5, -3.1, 0.95);

  // 草坡石块
  {
    const rockGeo = new THREE.IcosahedronGeometry(0.2, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, MAT.rock, 18);
    rocks.castShadow = true; rocks.receiveShadow = true;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < 18; i++) {
      const x = -6.0 + rnd() * 10.8;
      const z = -1.55 - rnd() * 0.75;
      const s = 0.5 + rnd() * 0.9;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3);
      q.setFromEuler(e);
      v.set(x, 0.02 + s * 0.09, z);
      sc.set(s, s * (0.45 + rnd() * 0.45), s);
      m4.compose(v, q, sc);
      rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    root.add(rocks);
  }

  /* ================= 小工具 ================= */

  /** 圆饼：flat 的轴向为 Y，press 的轴向为 X。 */
  function makeCake(r, t, axis, bodyMat, hoopMat, ties = true) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(cyl(r, r, t, 22), bodyMat);
    if (axis === 'x') body.rotation.z = Math.PI / 2;
    body.castShadow = true; body.receiveShadow = true;
    g.add(body);

    const hoop = new THREE.Mesh(new THREE.TorusGeometry(r + 0.008, 0.013, 8, 26), hoopMat);
    if (axis === 'x') hoop.rotation.y = Math.PI / 2;
    else hoop.rotation.x = Math.PI / 2;
    hoop.castShadow = true;
    g.add(hoop);

    if (axis === 'y' && ties) {
      // 捆扎的稻秸绳：顶上两道
      for (const dz of [-r * 0.42, r * 0.42]) {
        const tie = new THREE.Mesh(box(r * 1.65, 0.014, 0.035), hoopMat);
        tie.position.set(0, t / 2 + 0.008, dz);
        tie.castShadow = true;
        g.add(tie);
      }
    }
    return g;
  }

  function makeBasket(scale = 1) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.25, 0.38, 18, 1, true), MAT.strawOpen);
    body.position.y = 0.19;
    body.castShadow = true; body.receiveShadow = true;
    g.add(body);
    addMesh(g, cyl(0.25, 0.25, 0.03, 18), MAT.straw, 0, 0.015, 0);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.022, 8, 26), MAT.bamboo);
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.38; rim.castShadow = true;
    g.add(rim);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.014, 8, 26), MAT.bamboo);
    band.rotation.x = Math.PI / 2; band.position.y = 0.20;
    g.add(band);
    const heap = new THREE.Mesh(new THREE.SphereGeometry(0.26, 18, 10), MAT.seed);
    heap.scale.y = 0.34; heap.position.y = 0.37; heap.castShadow = true;
    g.add(heap);
    g.scale.setScalar(scale);
    return g;
  }

  /* ================= 油料：两只菜籽筐 + 一袋 ================= */

  const basket1 = makeBasket(1.0);
  basket1.position.set(L.seedX, 0, L.seedZ);
  root.add(basket1);
  const basket2 = makeBasket(0.82);
  basket2.position.set(L.seedX + 0.55, 0, L.seedZ + 0.62);
  root.add(basket2);

  {
    // 布口袋
    const sack = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 10), MAT.sack);
    sack.scale.set(1.0, 0.72, 0.82);
    sack.position.set(L.seedX - 0.55, 0.23, L.seedZ - 0.38);
    sack.castShadow = true; sack.receiveShadow = true;
    root.add(sack);
    const neck = new THREE.Mesh(cyl(0.11, 0.15, 0.14, 10), MAT.sack);
    neck.position.set(L.seedX - 0.55, 0.48, L.seedZ - 0.38);
    neck.castShadow = true;
    root.add(neck);
    const neckTie = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.014, 6, 18), MAT.straw);
    neckTie.rotation.x = Math.PI / 2;
    neckTie.position.set(L.seedX - 0.55, 0.535, L.seedZ - 0.38);
    root.add(neckTie);
  }

  /* ================= 炒锅：斜安灶上 ================= */

  const steamSources = [];
  let wokFire = null;
  {
    const x = L.wokX, z = L.wokZ;
    // 灶体
    addBox(root, MAT.stone, 1.45, 0.55, 1.0, x, 0.275, z);
    addBox(root, MAT.stoneDark, 1.55, 0.08, 1.1, x, 0.59, z);
    // 灶口
    addBox(root, MAT.dark, 0.42, 0.24, 0.05, x, 0.28, z + 0.52);
    const emberW = addBox(root, MAT.ember, 0.26, 0.10, 0.035, x, 0.26, z + 0.495);
    const fireW = addBox(root, MAT.fire, 0.17, 0.07, 0.03, x, 0.29, z + 0.50);
    // 两根柴
    for (const dx of [-0.10, 0.10]) {
      const log = addMesh(root, cyl(0.035, 0.045, 0.58, 7), MAT.woodDark, x + dx, 0.18, z + 0.62);
      log.rotation.x = Math.PI / 2;
      log.rotation.z = dx * 2;
    }
    // 锅（浅腹）
    const wokG = new THREE.Group();
    wokG.position.set(x, 0.64, z);
    wokG.rotation.z = -0.14;
    wokG.rotation.x = 0.04;
    root.add(wokG);
    const wok = new THREE.Mesh(lathe([
      [0, 0], [0.15, 0.012], [0.31, 0.055], [0.46, 0.14], [0.56, 0.24], [0.60, 0.28],
    ], 32), MAT.ironOpen);
    wok.castShadow = true; wok.receiveShadow = true;
    wokG.add(wok);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.60, 0.025, 8, 36), MAT.iron);
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.28; rim.castShadow = true;
    wokG.add(rim);
    // 锅里的菜籽
    const bed = new THREE.Mesh(cyl(0.38, 0.38, 0.025, 24), MAT.seed);
    bed.position.y = 0.13;
    bed.castShadow = true;
    wokG.add(bed);
    // 木铲
    const shovel = new THREE.Group();
    const handle = new THREE.Mesh(cyl(0.018, 0.022, 0.55, 7), MAT.woodPale);
    handle.rotation.z = 0.42; handle.position.set(0.40, 0.46, 0.03);
    handle.castShadow = true;
    shovel.add(handle);
    const paddle = new THREE.Mesh(box(0.16, 0.025, 0.22), MAT.woodPale);
    paddle.position.set(0.27, 0.21, 0.03);
    paddle.rotation.z = 0.42;
    paddle.castShadow = true;
    shovel.add(paddle);
    wokG.add(shovel);

    steamSources.push({ x, y: 0.93, z, kind: 'wok' });
    wokFire = fireW;
  }

  /* ================= 甑：蒸桶 + 灶 ================= */

  {
    const x = L.steamerX, z = L.steamerZ;
    addBox(root, MAT.stone, 1.0, 0.50, 0.95, x, 0.25, z);
    addBox(root, MAT.stoneDark, 1.08, 0.075, 1.03, x, 0.535, z);
    addBox(root, MAT.dark, 0.34, 0.21, 0.045, x, 0.26, z + 0.49);
    addBox(root, MAT.ember, 0.22, 0.085, 0.03, x, 0.24, z + 0.465);
    addBox(root, MAT.fire, 0.14, 0.055, 0.028, x, 0.27, z + 0.47);

    const g = new THREE.Group();
    g.position.set(x, 0.57, z);
    root.add(g);

    const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.40, 0.72, 22, 1, true), MAT.woodOpen);
    tub.position.y = 0.36;
    tub.castShadow = true; tub.receiveShadow = true;
    g.add(tub);
    addMesh(g, cyl(0.40, 0.40, 0.035, 22), MAT.wood, 0, 0.018, 0);
    for (const yy of [0.19, 0.58]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.018, 8, 28), MAT.bamboo);
      band.rotation.x = Math.PI / 2; band.position.y = yy; band.castShadow = true;
      g.add(band);
    }
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.455, 0.022, 8, 30), MAT.bamboo);
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.72; rim.castShadow = true;
    g.add(rim);

    // 草编甑盖，略微掀着
    const lid = new THREE.Mesh(new THREE.ConeGeometry(0.50, 0.18, 22, 1, true), MAT.strawOpen);
    lid.position.set(0, 0.82, 0);
    lid.rotation.z = 0.04;
    lid.castShadow = true;
    g.add(lid);
    const knob = new THREE.Mesh(cyl(0.065, 0.075, 0.07, 10), MAT.woodDark);
    knob.position.set(0, 0.94, 0);
    knob.castShadow = true;
    g.add(knob);

    steamSources.push({ x, y: 1.44, z, kind: 'steam' });
  }

  /* ================= 包饼台 ================= */

  let wrapTableY = 0.79;
  {
    const x = L.wrapX, z = L.wrapZ;
    // 桌面
    addBox(root, MAT.woodPale, 1.0, 0.07, 0.62, x, 0.755, z);
    for (const sx of [-0.42, 0.42]) {
      for (const sz of [-0.24, 0.24]) {
        addBox(root, MAT.wood, 0.065, 0.72, 0.065, x + sx, 0.36, z + sz);
      }
    }
    // 三道横撑
    addBox(root, MAT.wood, 0.92, 0.05, 0.05, x, 0.20, z + 0.24);
    addBox(root, MAT.wood, 0.92, 0.05, 0.05, x, 0.20, z - 0.24);

    // 包好的饼：三块，略有错落
    const cake1 = makeCake(0.16, 0.058, 'y', MAT.cakeWrap, MAT.bamboo);
    cake1.position.set(x - 0.24, 0.825, z - 0.10);
    root.add(cake1);
    const cake2 = makeCake(0.16, 0.058, 'y', MAT.cakeWrap, MAT.bamboo);
    cake2.position.set(x + 0.16, 0.825, z - 0.06);
    root.add(cake2);
    const cake3 = makeCake(0.15, 0.054, 'y', MAT.cakeWrap, MAT.bamboo);
    cake3.position.set(x - 0.03, 0.825, z + 0.17);
    root.add(cake3);
    // 叠起一块
    const cake4 = makeCake(0.15, 0.054, 'y', MAT.cakeWrap, MAT.bamboo);
    cake4.position.set(x - 0.22, 0.885, z - 0.09);
    root.add(cake4);

    // 一把稻草
    for (let i = 0; i < 7; i++) {
      const stalk = new THREE.Mesh(cyl(0.010, 0.014, 0.42 + rnd() * 0.08, 5), MAT.straw);
      stalk.position.set(x + 0.40 + (rnd() - 0.5) * 0.10, 0.82, z + 0.20 + (rnd() - 0.5) * 0.12);
      stalk.rotation.set(Math.PI / 2 + (rnd() - 0.5) * 0.25, rnd() * 0.5, rnd() * 0.3);
      stalk.castShadow = true;
      root.add(stalk);
    }
    // 靠在桌边的竹箍
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.018, 8, 26), MAT.bamboo);
    hoop.position.set(x + 0.38, 0.56, z - 0.38);
    hoop.rotation.y = 0.5;
    hoop.castShadow = true;
    root.add(hoop);

    wrapTableY = 0.79;
  }

  /* ================= 榨床 ================= */

  const PX = L.pressX;
  const PZ = L.pressZ;
  const H = Pr.packH;
  const ramT = Pr.ramThickness;
  const headFront = PX - 0.45;
  const xAbut = headFront + H + ramT;          // 固定端前沿，永远是这根轴
  const pressLen = 0.85;
  const pressCenterX = PX - 0.225;
  const wallH = Pr.sideTopY - Pr.floorY;

  const pressG = new THREE.Group();
  root.add(pressG);

  // 支承（两根大垫木）
  for (const xx of [PX - 0.58, PX + 0.16]) {
    addBox(root, MAT.woodDark, 0.26, 0.51, 0.56, xx, 0.255, PZ);
  }

  // 底板、侧板、端板
  addBox(pressG, MAT.wood, pressLen, 0.18, 0.50, pressCenterX, Pr.floorY - 0.09, PZ);
  for (const sz of [-0.30, 0.30]) {
    addBox(pressG, MAT.woodDark, pressLen, wallH, 0.10, pressCenterX, Pr.floorY + wallH / 2, PZ + sz);
  }
  for (const sx of [PX - 0.65, PX + 0.20]) {
    addBox(pressG, MAT.woodDark, 0.06, wallH, 0.50, sx, Pr.floorY + wallH / 2, PZ);
  }

  // 铁箍：低槽侧壁上的两道加固 + 底部一道（原文「铁箍裹定」）
  for (const sz of [-0.36, 0.36]) {
    addBox(pressG, MAT.iron, pressLen - 0.10, 0.035, 0.016, pressCenterX, Pr.floorY + wallH * 0.42, PZ + sz);
    addBox(pressG, MAT.iron, pressLen - 0.10, 0.035, 0.016, pressCenterX, Pr.floorY + wallH * 0.78, PZ + sz);
  }
  for (const hx of [PX - 0.52, PX + 0.10]) {
    addBox(pressG, MAT.iron, 0.045, 0.02, 0.62, hx, Pr.floorY - 0.185, PZ);
  }

  // 榨膛底部的油槽与出油孔
  addBox(pressG, MAT.dark, H + 0.02, 0.012, 0.035, headFront + H / 2, Pr.floorY + 0.006, PZ + 0.17);
  addMesh(pressG, cyl(0.022, 0.022, 0.014, 10), MAT.dark, PX - 0.28, Pr.floorY + 0.008, PZ + 0.17);
  const oilFilm = addBox(pressG, MAT.oil, H * 0.9, 0.008, 0.03, headFront + (H * 0.9) / 2, Pr.floorY + 0.012, PZ + 0.17);
  oilFilm.castShadow = false;

  // 固定端板（靠左）
  addBox(pressG, MAT.wood, 0.06, Pr.plateHeight, 0.47, headFront - 0.03, Pr.floorY + Pr.plateHeight / 2, PZ);
  // 固定端（靠右，楔子顶住它）
  addBox(pressG, MAT.woodDark, 0.055, Pr.plateHeight, 0.47, xAbut + 0.0275, Pr.floorY + Pr.plateHeight / 2, PZ);

  // 活动榨板
  const ram = addBox(pressG, MAT.wood, 0.06, Pr.plateHeight, 0.47, 0, Pr.floorY + Pr.plateHeight / 2, PZ);
  ram.castShadow = true;

  // 一排油饼：沿 X 叠放，压缩率改变时整排变短
  const pressCakes = [];
  const cakeT = H / Pr.cakeCount;
  for (let i = 0; i < Pr.cakeCount; i++) {
    const g = makeCake(Pr.cakeR, cakeT, 'x', MAT.cakeWrap, MAT.bamboo);
    g.position.set(0, Pr.cakeCenterY, PZ);
    pressG.add(g);
    pressCakes.push(g);
  }

  // 楔子（两枚并列）：参考几何按 10° 全角建，再沿 X 缩放
  function wedgeGeometry() {
    const phi = Pr.referenceHalfAngle;
    const shape = new THREE.Shape();
    shape.moveTo(-Pr.wedgeLength * Math.tan(phi), Pr.wedgeLength);
    shape.lineTo(Pr.wedgeLength * Math.tan(phi), Pr.wedgeLength);
    shape.lineTo(0, 0);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: Pr.wedgeWidth, bevelEnabled: false, steps: 1, curveSegments: 1,
    });
    geo.translate(0, 0, -Pr.wedgeWidth / 2);
    geo.computeVertexNormals();
    return geo;
  }
  const wedgeGeo = wedgeGeometry();
  const wedgeGroups = [];
  for (const sz of [-0.15, 0.15]) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(wedgeGeo, MAT.wood);
    body.castShadow = true; body.receiveShadow = true;
    g.add(body);
    // 铁圈裹首（原文：「撞木与受撞之尖皆以铁圈裹首」）
    const cap = new THREE.Mesh(
      box(2 * Pr.wedgeLength * Math.tan(Pr.referenceHalfAngle) + 0.008, 0.055, Pr.wedgeWidth + 0.014),
      MAT.iron,
    );
    cap.position.y = Pr.wedgeLength - 0.04;
    cap.castShadow = true;
    g.add(cap);
    pressG.add(g);
    wedgeGroups.push(g);
    g.userData.z = PZ + sz;
  }

  /* ================= 撞木与门架 ================= */

  const frameXA = PX - 0.80;
  const frameXB = PX + 0.30;
  {
    // 四柱门架：柱子挪到榨床两端，避免挡住榨膛
    for (const fx of [frameXA, frameXB]) {
      for (const sz of [-0.55, 0.55]) {
        const post = new THREE.Mesh(cyl(0.065, 0.085, 2.8, 10), MAT.woodDark);
        post.position.set(fx, 1.4, PZ + sz);
        post.castShadow = true; post.receiveShadow = true;
        root.add(post);
        addBox(root, MAT.stoneDark, 0.22, 0.14, 0.22, fx, 0.07, PZ + sz);
      }
      addBox(root, MAT.woodDark, 0.14, 0.14, 1.4, fx, 2.80, PZ);
    }
    const beamLen = frameXB - frameXA + 0.14;
    for (const sz of [-0.55, 0.55]) {
      addBox(root, MAT.woodDark, beamLen, 0.14, 0.14, (frameXA + frameXB) / 2, 2.80, PZ + sz);
    }
    // 中间的纵向梁：撞木的悬点
    addBox(root, MAT.woodDark, frameXB - frameXA, 0.11, 0.11, (frameXA + frameXB) / 2, 2.78, PZ);
  }

  const maul = new THREE.Group();
  root.add(maul);
  {
    const head = new THREE.Mesh(cyl(0.14, 0.145, 0.40, 16), MAT.woodDark);
    head.castShadow = true; head.receiveShadow = true;
    maul.add(head);
    const band = new THREE.Mesh(cyl(0.155, 0.158, 0.06, 18), MAT.iron);
    band.position.y = -0.17;
    band.castShadow = true;
    maul.add(band);
    for (const sz of [-0.065, 0.065]) {
      const rope = new THREE.Mesh(cyl(0.012, 0.012, 0.28, 6), MAT.straw);
      rope.position.set(0, 0.34, sz);
      rope.castShadow = true;
      maul.add(rope);
    }
  }
  maul.position.set(PX - 0.12, 2.34, PZ);

  /* ================= 油槽 / 接油缸 ================= */

  const outletX = PX - 0.28;
  const gutterZ = PZ + 0.30;
  const jarX = L.jarX;
  const jarZ = L.jarZ;
  let oilStrip = null;

  {
    const gutter = new THREE.Group();
    gutter.position.set(outletX, 0.78, gutterZ);
    gutter.rotation.x = 0.45;
    root.add(gutter);
    addBox(gutter, MAT.woodPale, 0.12, 0.035, 0.70, 0, 0, 0.35);
    for (const sx of [-0.065, 0.065]) {
      addBox(gutter, MAT.woodPale, 0.022, 0.075, 0.70, sx, 0.035, 0.35);
    }
    oilStrip = addBox(gutter, MAT.oil, 0.072, 0.012, 0.64, 0, 0.018, 0.35);
    oilStrip.castShadow = false;

    // 缸：广口陶缸
    const jarG = new THREE.Group();
    jarG.position.set(jarX, 0, jarZ);
    root.add(jarG);
    const jar = new THREE.Mesh(lathe([
      [0, 0], [0.17, 0], [0.23, 0.055], [0.275, 0.15], [0.28, 0.23],
      [0.255, 0.31], [0.205, 0.36], [0.185, 0.39], [0.185, 0.405],
    ], 30), MAT.ceramicOpen);
    jar.castShadow = true; jar.receiveShadow = true;
    jarG.add(jar);
    const jarRim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.018, 8, 26), MAT.ceramic);
    jarRim.rotation.x = Math.PI / 2; jarRim.position.y = 0.405; jarRim.castShadow = true;
    jarG.add(jarRim);
    const oilSurface = new THREE.Mesh(cyl(0.20, 0.20, 0.012, 24), MAT.oil);
    oilSurface.position.y = 0.315;
    jarG.add(oilSurface);
    // 缸边搁一把木勺
    const spoon = new THREE.Group();
    const handle = new THREE.Mesh(cyl(0.016, 0.02, 0.62, 7), MAT.woodPale);
    handle.position.set(0.16, 0.67, 0.12);
    handle.rotation.z = -0.55;
    handle.castShadow = true;
    spoon.add(handle);
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 8, 0, TAU, Math.PI / 2, Math.PI / 2), MAT.woodPale);
    bowl.position.set(0.32, 0.45, 0.12);
    bowl.castShadow = true;
    spoon.add(bowl);
    jarG.add(spoon);
    // 缸旁一只小油碗
    const smallBowl = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 8, 0, TAU, Math.PI / 2, Math.PI / 2), MAT.ceramicOpen);
    smallBowl.position.set(jarX + 0.42, 0.09, jarZ + 0.15);
    root.add(smallBowl);
    const smallOil = new THREE.Mesh(cyl(0.10, 0.10, 0.012, 16), MAT.oil);
    smallOil.position.set(jarX + 0.42, 0.075, jarZ + 0.15);
    root.add(smallOil);
  }

  /* ================= 枯饼堆 ================= */

  {
    const px = L.pileX, pz = L.pileZ;
    addBox(root, MAT.woodPale, 1.0, 0.06, 0.55, px, 0.03, pz);
    for (const sx of [-0.38, 0.38]) {
      addBox(root, MAT.woodPale, 0.12, 0.06, 0.48, px + sx, 0.10, pz);
    }
    const offsets = [
      [-0.22, 0.090, 0.12, 0.0], [0.00, 0.090, 0.14, 0.5], [0.20, 0.090, 0.10, 1.0],
      [-0.10, 0.090, -0.12, 0.2], [0.14, 0.090, -0.10, 0.8],
      [-0.16, 0.145, 0.10, 0.3], [0.06, 0.145, 0.08, 1.2],
    ];
    offsets.forEach(([dx, dy, dz, ry], i) => {
      const c = makeCake(0.18, 0.052, 'y', MAT.cakeSpent, MAT.bamboo, false);
      c.position.set(px + dx, dy, pz + dz);
      c.rotation.y = ry;
      root.add(c);
    });
  }

  /* ================= 粒子：蒸汽与油滴 ================= */

  function makePoints(n, color, size, opacity) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color, size, map: texDot, transparent: true, opacity,
      depthWrite: false, sizeAttenuation: true, alphaTest: 0.01,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    root.add(pts);
    return { geo, pos, mat, pts };
  }

  const steamN = 140;
  const oilN = 72;
  const steamP = makePoints(steamN, 0xdfe7e2, 0.095, 0.32);
  const oilP = makePoints(oilN, 0xdca02a, 0.052, 0.92);
  reg(steamP.mat);
  reg(oilP.mat);

  const steamStates = [];
  for (let i = 0; i < steamN; i++) {
    steamStates.push({
      src: i % 4 === 0 ? steamSources[0] : steamSources[1],
      u: rnd(),
      jx: rnd() - 0.5,
      jz: rnd() - 0.5,
      speed: 0.12 + rnd() * 0.11,
      phase: rnd() * TAU,
    });
  }
  const oilStates = [];
  for (let i = 0; i < oilN; i++) {
    oilStates.push({
      u: rnd(),
      jx: (rnd() - 0.5) * 0.035,
      jz: (rnd() - 0.5) * 0.035,
      speed: 0.9 + rnd() * 0.7,
      phase: rnd() * TAU,
    });
  }
  const spillX = outletX;
  const spillZ = gutterZ + 0.70 * Math.cos(0.45);   // 斜槽口
  const spillY = 0.78 - 0.70 * Math.sin(0.45); // 约 0.48
  const jarOilY = 0.32;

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
    seed: addHotspot('seed', L.seedX, 0.92, L.seedZ + 0.15),
    wok: addHotspot('wok', L.wokX, 1.04, L.wokZ + 0.30),
    steamer: addHotspot('steamer', L.steamerX, 1.48, L.steamerZ),
    cake: addHotspot('cake', L.wrapX, 0.99, L.wrapZ),
    press: addHotspot('press', PX - 0.36, 1.56, PZ - 0.24),
    ram: addHotspot('ram', PX - 0.16, 1.55, PZ - 0.20),
    wedge: addHotspot('wedge', PX - 0.12, 1.98, PZ + 0.18),
    maul: addHotspot('maul', PX - 0.12, 2.38, PZ),
    oil: addHotspot('oil', jarX, 0.56, jarZ),
    cakePile: addHotspot('cakePile', L.pileX, 0.72, L.pileZ),
  };

  /* ================= 剖切 ================= */

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.05);
  function setClipping(on, zPos) {
    clipPlane.constant = zPos;
    for (const m of clipMats) {
      m.clippingPlanes = on ? [clipPlane] : null;
      m.clipShadows = on;
      m.needsUpdate = true;
    }
  }

  /* ================= 初始几何 ================= */

  let cVis = sim.p.release ? 0 : clamp(Number(sim.p.compress) / 100 || 0, 0, 1);
  function applyWedgeScale() {
    const phi = (clamp(Number(sim.p.wedgeAngle) || 0, 1, 89) * Math.PI) / 360;
    const s = Math.tan(phi) / Math.tan(Pr.referenceHalfAngle);
    for (const g of wedgeGroups) g.scale.x = s;
  }
  applyWedgeScale();

  function placePress(c) {
    const pack = H * (1 - c);
    const xCakeEnd = headFront + pack;
    const xRamBack = xCakeEnd + ramT;
    const gap = H * c;
    const xCenter = xAbut - gap / 2;          // 楔子中心
    const phi = (clamp(Number(sim.p.wedgeAngle) || 0, 1, 89) * Math.PI) / 360;
    const s = gap / (2 * Math.tan(phi));       // 楔程
    const apexY = Pr.topY - s;

    // 榨板
    ram.position.x = xCakeEnd + ramT / 2;
    // 整排饼：压缩时每块变薄、整体变短
    const sc = 1 - c;
    for (let i = 0; i < pressCakes.length; i++) {
      const cake = pressCakes[i];
      cake.position.x = headFront + (i + 0.5) * (pack / Pr.cakeCount);
      cake.scale.x = Math.max(0.15, sc);
    }
    // 楔子
    for (const g of wedgeGroups) {
      g.position.set(xCenter, apexY, g.userData.z);
    }
    // 榨板、楔子的热点
    hs.ram.position.set(xRamBack - 0.01, 1.55, PZ - 0.20);
    hs.wedge.position.set(xCenter, apexY + Pr.wedgeLength * 0.80, PZ + 0.18);
    hs.maul.position.set(xCenter, 2.38, PZ);

    return { xCakeEnd, xRamBack, gap, xCenter, apexY, s };
  }
  placePress(cVis);

  /* ================= 参数响应 ================= */

  function onParam(id) {
    if (id === 'wedgeAngle') {
      applyWedgeScale();
    }
  }

  /* ================= 每帧更新 ================= */

  function update(dt, d) {
    const dd = d || {};
    const dtEff = sim.paused ? 0 : Math.min(0.05, Math.max(0, dt || 0));
    const t = sim.time;

    // 平滑到目标压缩率：松楔时楔子退出，压紧时楔子下沉
    const targetC = sim.p.release ? 0 : clamp(Number(sim.p.compress) / 100 || 0, 0, 1);
    if (dtEff > 0) {
      const k = 1 - Math.exp(-dtEff / 0.30);
      cVis += (targetC - cVis) * k;
      if (Math.abs(targetC - cVis) < 0.0015) cVis = targetC;
    } else if (cVis !== targetC) {
      cVis = targetC;
    }
    placePress(cVis);

    // 撞木轻微上下
    const bob = 0.045 * Math.sin(sim.theta * 2 + 0.4);
    maul.position.set(PX - 0.12, 2.34 + bob, PZ);

    // 火色
    if (wokFire) {
      const f = 0.86 + 0.18 * Math.sin(t * 9.1);
      wokFire.scale.y = f;
    }

    // 蒸汽：温度越高越足；甑口为主，炒锅为次
    const T = Number(sim.p.temp) || 0;
    const steamStrength = clamp((T - 55) / 55, 0.12, 1.25);
    const steamDraw = Math.round(steamN * clamp(steamStrength, 0, 1));
    steamP.geo.setDrawRange(0, steamDraw);
    steamP.mat.opacity = 0.22 + 0.12 * clamp(steamStrength, 0, 1);
    const sp = steamP.pos;
    for (let i = 0; i < steamN; i++) {
      const st = steamStates[i];
      st.u += dtEff * st.speed * (0.55 + 0.75 * steamStrength);
      if (st.u > 1) {
        st.u -= 1;
        st.jx = rnd() - 0.5;
        st.jz = rnd() - 0.5;
        st.phase = rnd() * TAU;
      }
      const u = st.u;
      const src = st.src;
      const rise = src.kind === 'steam' ? 1.15 : 0.78;
      const spread = src.kind === 'steam' ? 0.34 : 0.26;
      sp[i * 3] = src.x + st.jx * spread * (0.25 + u) + 0.05 * Math.sin(t * 1.1 + st.phase);
      sp[i * 3 + 1] = src.y + u * rise + 0.04 * Math.sin(t * 1.4 + st.phase * 1.3);
      sp[i * 3 + 2] = src.z + st.jz * spread * (0.25 + u);
    }
    steamP.geo.attributes.position.needsUpdate = true;

    // 油滴：从斜槽口落到缸里的油面；出油少时粒子更少
    const oilStrength = clamp((Number(dd.oilPerShi) || 0) / 32, 0, 1.15);
    const oilDraw = Math.round(oilN * clamp(oilStrength, 0, 1));
    oilP.geo.setDrawRange(0, oilDraw);
    oilP.mat.opacity = 0.55 + 0.35 * clamp(oilStrength, 0, 1);
    const op = oilP.pos;
    for (let i = 0; i < oilN; i++) {
      const st = oilStates[i];
      if (oilStrength > 0.01) st.u += dtEff * st.speed;
      if (st.u > 1) {
        st.u -= 1;
        st.jx = (rnd() - 0.5) * 0.035;
        st.jz = (rnd() - 0.5) * 0.035;
        st.phase = rnd() * TAU;
      }
      const u = clamp(st.u, 0, 1);
      op[i * 3] = spillX + st.jx + 0.015 * Math.sin(st.phase);
      op[i * 3 + 1] = spillY - u * (spillY - jarOilY);
      op[i * 3 + 2] = spillZ + st.jz;
    }
    oilP.geo.attributes.position.needsUpdate = true;

    // 油膜、槽内油与缸面油：出油时显形
    const oilOn = oilStrength > 0.03;
    oilFilm.visible = oilOn;
    if (oilOn) oilFilm.scale.x = 0.4 + 0.6 * clamp(oilStrength, 0, 1);
    if (oilStrip) oilStrip.visible = oilOn;
  }

  update(0, sim.derive());

  return {
    root, hotspots, update, setClipping, onParam,
    // 便于调试
    pressCakes, wedgeGroups, ram, maul, steam: steamP.pts, oilDrops: oilP.pts,
    groups: { pressG },
  };
}
