/**
 * 造白糖三维场景
 *
 * 坐标：X 自左向右为工序方向：
 *   蔗田/甘蔗堆（−7）→ 糖车与牛拉转盘（−3.2）→ 三锅熬糖（0）→ 瓦溜（2.7）→ 白糖堆（4.5）
 * Y 向上，Z 为横向；镜头在 +Z 一侧看过来。
 *
 * 几何自洽：糖车的板、柱、轴、牛担与牛道都从 CONST.layout.mill 推出；
 * 瓦溜的上宽下尖、底孔、草塞、黄泥水与下面的大缸从 CONST.layout.drip 推出；
 * 糖车长轴、犁担和牛由 sim.theta 驱动绕圈；短轴反向旋转。
 * 粒子：三锅蒸汽、槽枧/瓦溜的糖汁滴落、瓦溜里的糖霜、黄泥水淋下。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture,
  box, cyl,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const Y_AXIS = new THREE.Vector3(0, 1, 0);

/** 把一根「高度为 1」的圆柱/杆件摆到两点之间。 */
function setBar(mesh, a, b) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(1e-4, dir.length());
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(Y_AXIS, dir.normalize());
  mesh.scale.set(1, len, 1);
}

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const L = CONST.layout;
  const mill = L.mill;
  const drip = L.drip;
  const stove = L.stove;
  const jar = L.jar;

  /* ================= 材质 ================= */

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texCane = woodTexture('#b89a52', '#8a7038');
  const texStone = stoneTexture();
  const texStoneDark = stoneTexture('#77726a', '#4c4842');
  const texStove = stoneTexture('#9a6b4a', '#5f3e2b');
  const texGround = groundTexture();

  const MAT = {
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    cane: new THREE.MeshStandardMaterial({ map: texCane, roughness: 0.8, metalness: 0.02 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x5d7a3a, roughness: 1, side: THREE.DoubleSide }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.94, metalness: 0 }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStoneDark, roughness: 0.95, metalness: 0 }),
    stove: new THREE.MeshStandardMaterial({ map: texStove, roughness: 0.95, metalness: 0 }),
    iron: new THREE.MeshStandardMaterial({
      color: 0x3a3a3e, roughness: 0.55, metalness: 0.75, side: THREE.DoubleSide,
    }),
    char: new THREE.MeshStandardMaterial({ color: 0x221a14, roughness: 1 }),
    ceramic: new THREE.MeshStandardMaterial({
      color: 0x9b7b5a, roughness: 0.92, metalness: 0, side: THREE.DoubleSide,
    }),
    ceramicDark: new THREE.MeshStandardMaterial({
      color: 0x6e4c34, roughness: 0.95, metalness: 0, side: THREE.DoubleSide,
    }),
    juice: new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.25, metalness: 0 }),
    juiceDark: new THREE.MeshStandardMaterial({ color: 0x4e2f18, roughness: 0.35, metalness: 0 }),
    steam: new THREE.MeshBasicMaterial({
      color: 0xe8e3d2, transparent: true, opacity: 0.15, depthWrite: false,
    }),
    fire: new THREE.MeshBasicMaterial({ color: 0xff7a2a }),
    ember: new THREE.MeshBasicMaterial({ color: 0xffb04a }),
    drop: new THREE.MeshStandardMaterial({
      color: 0x9a622e, roughness: 0.1, transparent: true, opacity: 0.88,
    }),
    clayWater: new THREE.MeshStandardMaterial({
      color: 0xc7a56e, roughness: 0.2, transparent: true, opacity: 0.78, depthWrite: false,
    }),
    sugarWhite: new THREE.MeshStandardMaterial({ color: 0xf7f1df, roughness: 0.95 }),
    sugarBrown: new THREE.MeshStandardMaterial({ color: 0xb47a3c, roughness: 0.95 }),
    sugarInner: new THREE.MeshStandardMaterial({ color: 0xf3ead4, roughness: 0.9 }),
    sugarFrost: new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.88, depthWrite: false,
    }),
    cloth: new THREE.MeshStandardMaterial({
      color: 0xd9c8a5, roughness: 1, side: THREE.DoubleSide,
    }),
    ox: new THREE.MeshStandardMaterial({ color: 0x6a4a32, roughness: 0.95 }),
    oxDark: new THREE.MeshStandardMaterial({ color: 0x3f2a1b, roughness: 0.95 }),
    oxHorn: new THREE.MeshStandardMaterial({ color: 0xd8c9a8, roughness: 0.85 }),
    worker: new THREE.MeshStandardMaterial({ color: 0x5b6b7a, roughness: 0.95 }),
    workerSkin: new THREE.MeshStandardMaterial({ color: 0xd9a77c, roughness: 0.9 }),
    hat: new THREE.MeshStandardMaterial({ color: 0x8a7a5a, roughness: 1 }),
    straw: new THREE.MeshStandardMaterial({ color: 0xb9a05a, roughness: 1 }),
    bagasse: new THREE.MeshStandardMaterial({ color: 0xa98f63, roughness: 1 }),
    soil: new THREE.MeshStandardMaterial({ color: 0x5b4a34, roughness: 1 }),
    rock: new THREE.MeshStandardMaterial({ map: texStone, color: 0x9b9488, roughness: 0.98 }),
    grass: new THREE.MeshStandardMaterial({ color: 0x6e7a4a, roughness: 1, side: THREE.DoubleSide }),
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1.0 }),
    hotspot: new THREE.MeshBasicMaterial({
      color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false,
    }),
  };

  const SUGAR_BROWN = new THREE.Color(0x9e6a35);
  const SUGAR_WHITE = new THREE.Color(0xf6f0df);

  const clipMats = [];
  const reg = (m) => { if (m && !clipMats.includes(m)) clipMats.push(m); return m; };
  for (const k of [
    'wood', 'woodDark', 'cane', 'stone', 'stoneDark', 'stove', 'iron', 'char',
    'ceramic', 'ceramicDark', 'juice', 'juiceDark', 'sugarWhite', 'sugarBrown',
    'sugarInner', 'cloth', 'ox', 'oxDark', 'oxHorn', 'worker', 'workerSkin',
    'hat', 'straw', 'bagasse', 'soil', 'fire', 'ember',
  ]) reg(MAT[k]);

  /* ================= 地面与蔗田 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 26), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  root.add(ground);

  const field = L.field;
  const fieldMesh = new THREE.Mesh(box(field.w, 0.05, field.d), MAT.soil);
  fieldMesh.position.set(field.x, 0.01, field.z);
  fieldMesh.receiveShadow = true;
  root.add(fieldMesh);

  {
    const rnd = seeded(1637);
    const culmGeo = cyl(0.035, 0.045, 1, 6);
    const culms = new THREE.InstancedMesh(culmGeo, MAT.cane, field.stalks);
    const leafGeo = new THREE.ConeGeometry(0.08, 0.38, 5);
    const leaves = new THREE.InstancedMesh(leafGeo, MAT.leaf, field.stalks * 3);
    culms.castShadow = true; culms.receiveShadow = true;
    leaves.castShadow = true; leaves.receiveShadow = true;

    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    let leafN = 0;
    for (let i = 0; i < field.stalks; i++) {
      const x = field.x + (rnd() - 0.5) * field.spreadX;
      const z = field.z + (rnd() - 0.5) * field.spreadZ;
      const h = 1.8 + rnd() * 1.1;
      e.set((rnd() - 0.5) * 0.06, rnd() * TAU, (rnd() - 0.5) * 0.06);
      q.setFromEuler(e);
      v.set(x, h / 2, z);
      sc.set(1, h, 1);
      m4.compose(v, q, sc);
      culms.setMatrixAt(i, m4);

      for (let k = 0; k < 3 && leafN < field.stalks * 3; k++) {
        const lx = x + (rnd() - 0.5) * 0.5;
        const ly = h - 0.15 - rnd() * 0.75;
        const lz = z + (rnd() - 0.5) * 0.5;
        e.set((rnd() - 0.5) * 1.1, rnd() * TAU, (rnd() - 0.5) * 1.1);
        q.setFromEuler(e);
        v.set(lx, ly, lz);
        sc.set(0.7 + rnd() * 0.7, 0.75 + rnd() * 0.7, 0.7 + rnd() * 0.7);
        m4.compose(v, q, sc);
        leaves.setMatrixAt(leafN++, m4);
      }
    }
    for (; leafN < field.stalks * 3; leafN++) {
      m4.makeTranslation(
        field.x + (rnd() - 0.5) * 2,
        2 + rnd(),
        field.z + (rnd() - 0.5) * 3,
      );
      leaves.setMatrixAt(leafN, m4);
    }
    culms.instanceMatrix.needsUpdate = true;
    leaves.instanceMatrix.needsUpdate = true;
    root.add(culms, leaves);
  }

  // 砍下、捆在糖车旁的蔗捆
  {
    const rnd = seeded(977);
    const g = new THREE.Group();
    g.position.set(L.bundle.x, 0.12, L.bundle.z);
    const caneGeo = cyl(0.035, 0.045, 1, 7);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(caneGeo, MAT.cane);
      const z = -0.18 + i * 0.07;
      setBar(m,
        new THREE.Vector3(-0.55 - rnd() * 0.15, 0, z),
        new THREE.Vector3(0.55 + rnd() * 0.15, 0.02, z + (rnd() - 0.5) * 0.08));
      m.castShadow = true;
      g.add(m);
    }
    for (const bx of [-0.18, 0.2]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.016, 5, 16), MAT.woodDark);
      band.rotation.x = Math.PI / 2;
      band.rotation.z = Math.PI / 2;
      band.position.set(bx, 0.01, 0);
      g.add(band);
    }
    root.add(g);
  }

  /* ================= 糖车 ================= */

  const millG = new THREE.Group();
  millG.position.set(mill.x, 0, mill.z);
  root.add(millG);

  // 上下横板
  const bottomBoard = new THREE.Mesh(box(mill.boardLen, mill.boardThick, mill.boardWid), MAT.wood);
  bottomBoard.position.set(0, mill.bottomY, 0);
  bottomBoard.castShadow = true; bottomBoard.receiveShadow = true;
  millG.add(bottomBoard);

  const topBoard = new THREE.Mesh(box(mill.boardLen, mill.boardThick, mill.boardWid), MAT.wood);
  topBoard.position.set(0, mill.topY, 0);
  topBoard.castShadow = true; topBoard.receiveShadow = true;
  millG.add(topBoard);

  // 四根立柱
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(
        box(mill.postW, mill.topY + 0.12, mill.postW),
        MAT.woodDark,
      );
      post.position.set(sx * mill.postDX, (mill.topY + 0.12) / 2, sz * mill.postDZ);
      post.castShadow = true; post.receiveShadow = true;
      millG.add(post);
    }
  }

  // 下板上接汁的浅盘
  {
    const pan = new THREE.Mesh(box(0.9, 0.02, 0.5), MAT.juice);
    pan.position.set(0, mill.bottomY + mill.boardThick / 2 + 0.012, 0);
    millG.add(pan);
  }

  // 上板两个轴眼
  for (const sz of [-1, 1]) {
    const r = sz < 0 ? mill.longR : mill.shortR;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r + 0.025, 0.022, 6, 24), MAT.iron);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, mill.topY + mill.boardThick / 2 + 0.012, sz * mill.rollerDZ);
    millG.add(ring);
  }

  // 长轴组（同时带动犁担、牛）与短轴组
  const driveG = new THREE.Group();
  driveG.position.set(0, 0, -mill.rollerDZ);
  millG.add(driveG);

  const shortG = new THREE.Group();
  shortG.position.set(0, 0, mill.rollerDZ);
  millG.add(shortG);

  function addRoller(group, radius, topY, gearR) {
    const bottom = mill.bottomY + mill.boardThick / 2 + 0.02;
    const len = topY - bottom;
    const roller = new THREE.Mesh(cyl(radius, radius, len, 16), MAT.wood);
    roller.position.y = bottom + len / 2;
    roller.castShadow = true; roller.receiveShadow = true;
    group.add(roller);

    // 辊面的两条深色纵纹，用来看出它在转
    for (const s of [-1, 1]) {
      const stripe = new THREE.Mesh(box(0.028, len * 0.78, 0.028), MAT.woodDark);
      stripe.position.set(s * radius, bottom + len / 2, 0);
      group.add(stripe);
    }

    // 轴上凿齿：齿轮盘 + 一圈齿
    const gear = new THREE.Group();
    gear.position.y = mill.gearY;
    const disc = new THREE.Mesh(cyl(gearR, gearR, 0.06, 20), MAT.woodDark);
    disc.castShadow = true;
    gear.add(disc);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const tooth = new THREE.Mesh(box(0.07, 0.06, 0.08), MAT.straw);
      tooth.position.set(Math.cos(a) * (gearR + 0.015), 0, Math.sin(a) * (gearR + 0.015));
      tooth.rotation.y = -a;
      tooth.castShadow = true;
      gear.add(tooth);
    }
    group.add(gear);
  }

  addRoller(driveG, mill.longR, mill.longTopY, mill.gearR);
  addRoller(shortG, mill.shortR, mill.shortTopY, mill.gearR);

  // 犁担：从长轴顶点伸向牛
  {
    const beam = new THREE.Mesh(box(mill.beamLen, 0.10, 0.09), MAT.woodDark);
    beam.position.set(mill.beamLen / 2, mill.beamY, 0);
    beam.castShadow = true; beam.receiveShadow = true;
    driveG.add(beam);

    const hub = new THREE.Mesh(cyl(0.085, 0.085, 0.16, 12), MAT.woodDark);
    hub.position.set(0, mill.beamY + 0.02, 0);
    hub.castShadow = true;
    driveG.add(hub);

    const rope = new THREE.Mesh(cyl(0.012, 0.012, 1, 6), MAT.straw);
    setBar(rope,
      new THREE.Vector3(mill.oxRadius, 0.83, 0),
      new THREE.Vector3(mill.oxRadius, mill.beamY, 0));
    driveG.add(rope);
  }

  // 牛：绕长轴走圈
  const oxG = new THREE.Group();
  oxG.position.set(mill.oxRadius, 0, 0);
  oxG.rotation.y = Math.PI / 2;   // 牛头沿切线方向
  driveG.add(oxG);

  const oxLegs = [];
  {
    const body = new THREE.Mesh(cyl(0.16, 0.16, 0.72, 12), MAT.ox);
    body.rotation.z = Math.PI / 2;
    body.position.set(0, 0.62, 0);
    body.castShadow = true;
    oxG.add(body);

    const neck = new THREE.Mesh(box(0.16, 0.2, 0.18), MAT.ox);
    neck.position.set(0.28, 0.72, 0);
    neck.castShadow = true;
    oxG.add(neck);

    const head = new THREE.Mesh(box(0.24, 0.22, 0.20), MAT.ox);
    head.position.set(0.44, 0.75, 0);
    head.castShadow = true;
    oxG.add(head);

    const muzzle = new THREE.Mesh(box(0.12, 0.12, 0.15), MAT.oxDark);
    muzzle.position.set(0.57, 0.69, 0);
    oxG.add(muzzle);

    for (const sz of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.17, 6), MAT.oxHorn);
      horn.position.set(0.48, 0.94, sz * 0.10);
      horn.rotation.z = -0.25;
      horn.castShadow = true;
      oxG.add(horn);
    }

    const tail = new THREE.Mesh(cyl(0.015, 0.01, 0.3, 6), MAT.oxDark);
    tail.position.set(-0.38, 0.56, 0);
    tail.rotation.z = -0.55;
    oxG.add(tail);

    const yoke = new THREE.Mesh(box(0.07, 0.08, 0.54), MAT.woodDark);
    yoke.position.set(0.02, 0.89, 0);
    yoke.castShadow = true;
    oxG.add(yoke);

    const legGeo = cyl(0.045, 0.035, 0.48, 8);
    legGeo.translate(0, -0.24, 0);
    for (const sx of [-0.22, 0.22]) {
      for (const sz of [-0.11, 0.11]) {
        const leg = new THREE.Mesh(legGeo, MAT.oxDark);
        leg.position.set(sx, 0.52, sz);
        leg.castShadow = true;
        oxG.add(leg);
        oxLegs.push(leg);
      }
    }
  }

  // 牛道
  {
    const path = new THREE.Mesh(
      new THREE.TorusGeometry(mill.oxRadius, 0.035, 6, 64),
      MAT.stoneDark,
    );
    path.rotation.x = Math.PI / 2;
    path.position.set(0, 0.02, -mill.rollerDZ);
    path.receiveShadow = true;
    millG.add(path);
  }

  // 蔗料滑槽与待轧蔗
  {
    const plank = new THREE.Mesh(box(1.0, 0.06, 0.34), MAT.wood);
    plank.position.set(-3.875, 0.665, 0);
    plank.rotation.z = Math.atan2(0.23, 0.95);
    plank.castShadow = true; plank.receiveShadow = true;
    root.add(plank);

    const caneGeo = cyl(0.032, 0.04, 1, 6);
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(caneGeo, MAT.cane);
      const z = -0.1 + i * 0.08;
      setBar(m,
        new THREE.Vector3(-4.18, 0.68, z),
        new THREE.Vector3(-3.53, 0.82, z + 0.02));
      m.castShadow = true;
      root.add(m);
    }
  }

  // 蔗渣堆（原文「其滓为薪」）
  {
    const heap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.26, 14), MAT.bagasse);
    heap.position.set(mill.bagasse.x, 0.13, mill.bagasse.z);
    heap.castShadow = true; heap.receiveShadow = true;
    root.add(heap);
    const rnd = seeded(311);
    for (let i = 0; i < 5; i++) {
      const straw = new THREE.Mesh(cyl(0.008, 0.012, 0.34, 5), MAT.bagasse);
      const a = rnd() * TAU;
      straw.position.set(
        mill.bagasse.x + Math.cos(a) * 0.2,
        0.22 + rnd() * 0.1,
        mill.bagasse.z + Math.sin(a) * 0.2,
      );
      straw.rotation.set((rnd() - 0.5) * 1.4, rnd() * TAU, (rnd() - 0.5) * 1.4);
      root.add(straw);
    }
  }

  /* ================= 槽枧、接汁缸与石灰 ================= */

  {
    const from = mill.troughFrom;
    const to = mill.troughTo;
    const len = Math.abs(to[0] - from[0]);
    const midX = (from[0] + to[0]) / 2;
    const midY = (from[1] + to[1]) / 2;
    const slope = Math.atan2(to[1] - from[1], to[0] - from[0]);
    const trough = new THREE.Mesh(box(len, 0.06, 0.17), MAT.wood);
    trough.position.set(midX, midY - 0.03, to[2]);
    trough.rotation.z = slope;
    trough.castShadow = true; trough.receiveShadow = true;
    root.add(trough);

    const juice = new THREE.Mesh(box(len * 0.9, 0.012, 0.11), MAT.juice);
    juice.position.set(midX, midY + 0.002, to[2]);
    juice.rotation.z = slope;
    root.add(juice);
  }

  const jarG = new THREE.Group();
  jarG.position.set(jar.x, 0, jar.z);
  root.add(jarG);
  {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(jar.r * 0.82, jar.r, jar.h, 24, 1, true),
      MAT.ceramic,
    );
    body.position.y = jar.h / 2;
    body.castShadow = true; body.receiveShadow = true;
    jarG.add(body);
    const bottom = new THREE.Mesh(cyl(jar.r * 0.82, jar.r * 0.82, 0.04, 24), MAT.ceramic);
    bottom.position.y = 0.02;
    jarG.add(bottom);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(jar.r, 0.025, 6, 28), MAT.ceramicDark);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = jar.h;
    jarG.add(rim);
    const juice = new THREE.Mesh(cyl(jar.r * 0.72, jar.r * 0.72, 0.02, 22), MAT.juice);
    juice.position.y = jar.h - 0.1;
    jarG.add(juice);
  }

  const limeG = new THREE.Group();
  limeG.position.set(L.lime.x, 0, L.lime.z);
  root.add(limeG);
  {
    const basket = new THREE.Mesh(cyl(0.22, 0.16, 0.18, 16), MAT.wood);
    basket.position.y = 0.09;
    basket.castShadow = true;
    limeG.add(basket);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.02, 5, 20), MAT.woodDark);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.18;
    limeG.add(rim);
    const heap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.22, 14), MAT.sugarWhite);
    heap.position.y = 0.29;
    heap.castShadow = true;
    limeG.add(heap);
  }

  /* ================= 三锅与火 ================= */

  const stoveG = new THREE.Group();
  stoveG.position.set(stove.x, 0, stove.z);
  root.add(stoveG);

  const fireFlames = [];
  let fireLight;
  {
    const base = new THREE.Mesh(box(stove.w, stove.h, stove.d), MAT.stove);
    base.position.y = stove.h / 2;
    base.castShadow = true; base.receiveShadow = true;
    stoveG.add(base);

    const top = new THREE.Mesh(box(stove.w + 0.1, 0.08, stove.d + 0.1), MAT.stoneDark);
    top.position.y = stove.h + 0.04;
    top.castShadow = true; top.receiveShadow = true;
    stoveG.add(top);

    const firebox = new THREE.Mesh(box(stove.w * 0.7, 0.22, 0.08), MAT.char);
    firebox.position.set(0, 0.28, stove.d / 2 + 0.01);
    stoveG.add(firebox);
    const ember = new THREE.Mesh(box(stove.w * 0.55, 0.1, 0.04), MAT.ember);
    ember.position.set(0, 0.25, stove.d / 2 + 0.07);
    stoveG.add(ember);

    const flameGeo = new THREE.ConeGeometry(0.06, 0.24, 6);
    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(flameGeo, MAT.fire);
      f.position.set((i - 1) * 0.35, 0.32, stove.d / 2 + 0.1);
      f.userData.baseY = 0.32;
      stoveG.add(f);
      fireFlames.push(f);
    }

    fireLight = new THREE.PointLight(0xff8a3c, 1.0, 6, 2);
    fireLight.position.set(0, 0.5, stove.d / 2 + 0.35);
    stoveG.add(fireLight);
  }

  const potGroups = [];
  for (const pot of L.pots) {
    const g = new THREE.Group();
    g.position.set(pot.x, 0, pot.z);
    stoveG.add(g);

    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(pot.r, pot.r * 0.78, L.potH, 24, 1, true),
      MAT.iron,
    );
    shell.position.y = L.potBottomY + L.potH / 2;
    shell.castShadow = true; shell.receiveShadow = true;
    g.add(shell);

    const bottom = new THREE.Mesh(cyl(pot.r * 0.78, pot.r * 0.78, 0.03, 22), MAT.iron);
    bottom.position.y = L.potBottomY + 0.015;
    g.add(bottom);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(pot.r, 0.022, 6, 28), MAT.iron);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = L.potBottomY + L.potH;
    g.add(rim);

    const liquid = new THREE.Mesh(
      cyl(pot.r * 0.88, pot.r * 0.88, 0.02, 22),
      pot.z < 0 ? MAT.juiceDark : MAT.juice,
    );
    liquid.position.y = L.potBottomY + L.potH - 0.06;
    g.add(liquid);

    potGroups.push({ group: g, r: pot.r, liquid });
  }

  /* ================= 瓦溜、黄泥水与大缸 ================= */

  const vatG = new THREE.Group();
  vatG.position.set(drip.x, 0, drip.z);
  root.add(vatG);
  {
    const vat = new THREE.Mesh(
      new THREE.CylinderGeometry(drip.vatR, drip.vatR * 0.8, drip.vatH, 28, 1, true),
      MAT.ceramicDark,
    );
    vat.position.y = drip.vatH / 2;
    vat.castShadow = true; vat.receiveShadow = true;
    vatG.add(vat);

    const bottom = new THREE.Mesh(cyl(drip.vatR * 0.8, drip.vatR * 0.8, 0.04, 28), MAT.ceramicDark);
    bottom.position.y = 0.02;
    vatG.add(bottom);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(drip.vatR, 0.03, 6, 32), MAT.ceramicDark);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = drip.vatH;
    vatG.add(rim);

    const dregs = new THREE.Mesh(cyl(drip.vatR * 0.9, drip.vatR * 0.9, 0.02, 28), MAT.juiceDark);
    dregs.position.y = drip.vatH - 0.12;
    vatG.add(dregs);
  }

  // 瓦溜木架
  {
    for (const s of [-1, 1]) {
      const beamX = new THREE.Mesh(box(1.2, 0.07, 0.08), MAT.woodDark);
      beamX.position.set(0, drip.frameY, s * 0.52);
      beamX.castShadow = true;
      vatG.add(beamX);
      const beamZ = new THREE.Mesh(box(0.08, 0.07, 1.2), MAT.woodDark);
      beamZ.position.set(s * 0.52, drip.frameY, 0);
      beamZ.castShadow = true;
      vatG.add(beamZ);
    }
    const seat = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 6, 22), MAT.woodDark);
    seat.rotation.x = Math.PI / 2;
    seat.position.y = drip.frameY + 0.045;
    vatG.add(seat);
  }

  // 锥形瓦溜（上宽下尖，底有小孔）
  let sugarInner;
  {
    const cone = new THREE.Mesh(
      new THREE.CylinderGeometry(drip.coneRTop, drip.coneRBot, drip.coneH, 32, 1, true),
      MAT.ceramic,
    );
    cone.position.y = drip.coneBaseY + drip.coneH / 2;
    cone.castShadow = true; cone.receiveShadow = true;
    vatG.add(cone);

    const topRim = new THREE.Mesh(
      new THREE.TorusGeometry(drip.coneRTop, 0.025, 6, 36),
      MAT.ceramicDark,
    );
    topRim.rotation.x = Math.PI / 2;
    topRim.position.y = drip.coneBaseY + drip.coneH;
    vatG.add(topRim);

    const bottomCollar = new THREE.Mesh(
      new THREE.TorusGeometry(drip.coneRBot + 0.02, 0.02, 6, 20),
      MAT.ceramicDark,
    );
    bottomCollar.rotation.x = Math.PI / 2;
    bottomCollar.position.y = drip.coneBaseY;
    vatG.add(bottomCollar);

    // 溜内的糖（上表面是白霜/黄糖，随脱色率改色）
    const topY = drip.coneBaseY + drip.coneH - 0.04;
    const innerH = drip.coneH * 0.62;
    sugarInner = new THREE.Mesh(
      new THREE.CylinderGeometry(drip.coneRTop - 0.07, drip.coneRBot + 0.01, innerH, 28),
      MAT.sugarInner,
    );
    sugarInner.position.y = topY - innerH / 2;
    vatG.add(sugarInner);
  }

  // 草塞：演示的是“结定后拔塞”的状态，草塞放在孔旁
  {
    const plug = new THREE.Mesh(cyl(0.05, 0.035, 0.14, 8), MAT.straw);
    plug.position.set(drip.x + 0.2, drip.coneBaseY - 0.04, drip.z + 0.06);
    plug.rotation.z = 0.6;
    plug.castShadow = true;
    root.add(plug);
  }

  // 黄泥水缸
  const clayJarG = new THREE.Group();
  clayJarG.position.set(drip.clayJar.x, 0, drip.clayJar.z);
  root.add(clayJarG);
  {
    const r = drip.clayJar.r, h = drip.clayJar.h;
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.82, r, h, 22, 1, true),
      MAT.ceramic,
    );
    body.position.y = h / 2;
    body.castShadow = true; body.receiveShadow = true;
    clayJarG.add(body);
    const bottom = new THREE.Mesh(cyl(r * 0.82, r * 0.82, 0.04, 22), MAT.ceramic);
    bottom.position.y = 0.02;
    clayJarG.add(bottom);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.024, 6, 26), MAT.ceramicDark);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = h;
    clayJarG.add(rim);
    const water = new THREE.Mesh(cyl(r * 0.7, r * 0.7, 0.02, 20), MAT.clayWater);
    water.position.y = h - 0.1;
    clayJarG.add(water);
  }

  // 淋黄泥水的匠人
  const workerG = new THREE.Group();
  workerG.position.set(drip.worker.x, 0, drip.worker.z);
  workerG.rotation.y = Math.PI;
  root.add(workerG);
  {
    for (const sz of [-0.09, 0.09]) {
      const leg = new THREE.Mesh(cyl(0.055, 0.05, 0.55, 8), MAT.worker);
      leg.position.set(0, 0.28, sz);
      leg.castShadow = true;
      workerG.add(leg);
    }
    const body = new THREE.Mesh(cyl(0.15, 0.18, 0.55, 10), MAT.worker);
    body.position.set(0, 0.9, 0);
    body.castShadow = true;
    workerG.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), MAT.workerSkin);
    head.position.set(0, 1.31, 0);
    head.castShadow = true;
    workerG.add(head);

    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.12, 12), MAT.hat);
    hat.position.set(0, 1.43, 0);
    hat.castShadow = true;
    workerG.add(hat);

    for (const sz of [-0.14, 0.14]) {
      const arm = new THREE.Mesh(cyl(0.035, 0.04, 1, 6), MAT.worker);
      setBar(arm,
        new THREE.Vector3(0.04, 1.1, sz),
        new THREE.Vector3(0.38, 1.28, sz * 0.3));
      arm.castShadow = true;
      workerG.add(arm);
    }

    const handle = new THREE.Mesh(cyl(0.025, 0.03, 1, 6), MAT.woodDark);
    setBar(handle,
      new THREE.Vector3(0.38, 1.28, 0),
      new THREE.Vector3(0.62, 1.78, 0));
    workerG.add(handle);

    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), MAT.woodDark);
    bowl.position.set(0.64, 1.78, 0);
    bowl.castShadow = true;
    workerG.add(bowl);
  }

  // 黄泥水的水流
  const clayStreamG = new THREE.Group();
  root.add(clayStreamG);
  {
    const start = new THREE.Vector3(2.64, 1.76, 0.08);
    const end = new THREE.Vector3(drip.x, drip.coneBaseY + drip.coneH - 0.02, drip.z);
    const stream = new THREE.Mesh(cyl(0.012, 0.02, 1, 6), MAT.clayWater);
    setBar(stream, start, end);
    clayStreamG.add(stream);
    clayStreamG.userData.start = start;
    clayStreamG.userData.end = end;
  }

  /* ================= 白糖堆 ================= */

  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.8), MAT.cloth);
  cloth.rotation.x = -Math.PI / 2;
  cloth.position.set(4.65, 0.025, -0.28);
  cloth.receiveShadow = true;
  root.add(cloth);

  // 0.4 m 基准高；按质量缩放体积时用 cbrt 同时缩半径与高
  const pileGeo = new THREE.ConeGeometry(0.34, 0.4, 18);
  pileGeo.translate(0, 0.2, 0);

  function makeTray(x, z) {
    const tray = new THREE.Mesh(cyl(0.46, 0.42, 0.06, 20), MAT.wood);
    tray.position.set(x, 0.03, z);
    tray.castShadow = true; tray.receiveShadow = true;
    root.add(tray);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.02, 5, 24), MAT.woodDark);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(x, 0.06, z);
    root.add(rim);
    return 0.06;
  }

  const whitePileBase = makeTray(drip.sugarPile.x, drip.sugarPile.z);
  const brownPileBase = makeTray(drip.brownPile.x, drip.brownPile.z);

  const whitePile = new THREE.Mesh(pileGeo, MAT.sugarWhite);
  whitePile.position.set(drip.sugarPile.x, whitePileBase, drip.sugarPile.z);
  whitePile.castShadow = true;
  root.add(whitePile);

  const brownPile = new THREE.Mesh(pileGeo, MAT.sugarBrown);
  brownPile.position.set(drip.brownPile.x, brownPileBase, drip.brownPile.z);
  brownPile.castShadow = true;
  root.add(brownPile);

  /* ================= 环境石块与草 ================= */

  {
    const rnd = seeded(2024);
    const rockGeo = new THREE.IcosahedronGeometry(0.2, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, MAT.rock, 46);
    const grassGeo = new THREE.ConeGeometry(0.045, 0.27, 4);
    const grass = new THREE.InstancedMesh(grassGeo, MAT.grass, 100);
    rocks.castShadow = true; rocks.receiveShadow = true;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < 46; i++) {
      let x, z;
      do {
        x = -9 + rnd() * 19;
        z = -4.5 + rnd() * 9;
      } while (x > -8.4 && x < 6.4 && z > -2.5 && z < 2.2);
      const s = 0.35 + rnd() * 0.8;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3); q.setFromEuler(e);
      v.set(x, s * 0.07, z); sc.set(s, s * (0.5 + rnd() * 0.5), s);
      m4.compose(v, q, sc);
      rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    root.add(rocks);

    for (let i = 0; i < 100; i++) {
      let x, z;
      do {
        x = -9 + rnd() * 19;
        z = -4.5 + rnd() * 9;
      } while (x > -8.4 && x < 6.4 && z > -2.5 && z < 2.2);
      m4.makeTranslation(x, 0.14, z);
      grass.setMatrixAt(i, m4);
    }
    grass.instanceMatrix.needsUpdate = true;
    root.add(grass);
  }

  /* ================= 粒子 ================= */

  const steamParticles = [];
  {
    const geo = new THREE.SphereGeometry(0.14, 8, 6);
    const rnd = seeded(63);
    for (const pot of L.pots) {
      for (let i = 0; i < 4; i++) {
        const m = new THREE.Mesh(geo, MAT.steam);
        m.userData.phase = i / 4 + rnd() * 0.18;
        m.userData.baseX = pot.x + (rnd() - 0.5) * pot.r * 0.8;
        m.userData.baseZ = pot.z + (rnd() - 0.5) * pot.r * 0.8;
        m.userData.y0 = L.potBottomY + L.potH + 0.05;
        m.position.set(m.userData.baseX, m.userData.y0, m.userData.baseZ);
        root.add(m);
        steamParticles.push(m);
      }
    }
  }

  const juiceDrops = [];
  {
    const geo = new THREE.SphereGeometry(0.022, 7, 5);
    const rnd = seeded(418);
    const troughX = mill.troughTo[0];
    const troughY = mill.troughTo[1];
    const troughZ = mill.troughTo[2];
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(geo, MAT.drop);
      m.userData.phase = i / 5;
      m.userData.x = troughX + (rnd() - 0.5) * 0.04;
      m.userData.z = troughZ + (rnd() - 0.5) * 0.05;
      m.userData.y0 = troughY - 0.02;
      m.userData.y1 = jar.h - 0.1;
      root.add(m);
      juiceDrops.push(m);
    }
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(geo, MAT.drop);
      m.userData.phase = i / 3 + 0.2;
      m.userData.x = drip.x + (rnd() - 0.5) * 0.05;
      m.userData.z = drip.z + (rnd() - 0.5) * 0.05;
      m.userData.y0 = drip.coneBaseY - 0.06;
      m.userData.y1 = drip.vatH - 0.12;
      root.add(m);
      juiceDrops.push(m);
    }
  }

  const clayDrops = [];
  {
    const geo = new THREE.SphereGeometry(0.018, 7, 5);
    const rnd = seeded(58);
    const start = clayStreamG.userData.start;
    const end = clayStreamG.userData.end;
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(geo, MAT.clayWater);
      m.userData.phase = i / 6;
      m.userData.start = start.clone();
      m.userData.end = end.clone();
      m.userData.dx = (rnd() - 0.5) * 0.04;
      m.userData.dz = (rnd() - 0.5) * 0.04;
      root.add(m);
      clayDrops.push(m);
    }
  }

  const sugarFrost = [];
  {
    const geo = new THREE.SphereGeometry(0.014, 6, 4);
    const rnd = seeded(719);
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(geo, MAT.sugarFrost);
      m.userData.phase = i / 10;
      m.userData.angle = rnd() * TAU;
      m.userData.radius = 0.12 + rnd() * 0.28;
      root.add(m);
      sugarFrost.push(m);
    }
  }

  /* ================= 热点 ================= */

  const hotspotGeo = new THREE.SphereGeometry(0.07, 16, 12);
  const hotspots = [];
  function addHotspot(id, x, y, z, parent = root) {
    const m = new THREE.Mesh(hotspotGeo, MAT.hotspot);
    m.position.set(x, y, z);
    m.renderOrder = 999;
    m.userData.hotspot = id;
    parent.add(m);
    hotspots.push(m);
    return m;
  }

  addHotspot('cane', field.x, 1.55, field.z);
  addHotspot('mill', mill.x, 0.62, 0.55);
  addHotspot('roller', mill.x, 1.28, -0.2);
  // 牛会绕圈，热点挂在长轴组上，跟着牛走
  addHotspot('ox', mill.oxRadius, 1.05, 0, driveG);
  addHotspot('lime', L.lime.x, 0.55, L.lime.z);
  addHotspot('pot', 0.0, 1.25, 0.0);
  addHotspot('clay', drip.clayJar.x, 1.25, drip.clayJar.z);
  addHotspot('vat', drip.x, 1.72, drip.z);
  addHotspot('plug', drip.x, drip.coneBaseY - 0.03, drip.z);
  const sugarHotspot = addHotspot('sugar', drip.sugarPile.x + 0.2, 0.62, drip.sugarPile.z);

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

  /* ================= 阴影 ================= */

  root.traverse((o) => {
    if (o.isMesh && o !== ground && o.material && !o.material.transparent) {
      o.receiveShadow = true;
      if (o.material !== MAT.fire && o.material !== MAT.ember) o.castShadow = true;
    }
  });
  ground.castShadow = false;

  /* ================= 每帧更新 ================= */

  const v3 = new THREE.Vector3();
  const hs = { sugar: sugarHotspot };

  function update(dt, d) {
    const time = sim.time;
    const theta = sim.theta;
    const fireAmt = clamp(sim.p.fire / 100, 0, 1);
    const clayOn = !!sim.p.clay && sim.p.clayAmt > 0;
    const decolor = clamp(d.decolorRate || 0, 0, 1);

    // 长轴、犁担、牛一起绕圈；短轴反向
    driveG.rotation.y = theta;
    shortG.rotation.y = -theta;

    // 牛腿摆动
    for (let i = 0; i < oxLegs.length; i++) {
      oxLegs[i].rotation.z = Math.sin(time * 4.2 + i * Math.PI * 0.5) * 0.16;
    }

    // 蒸汽
    for (const m of steamParticles) {
      const t = (time * 0.23 + m.userData.phase) % 1;
      m.position.set(
        m.userData.baseX + Math.sin(t * 7 + m.userData.phase * 20) * 0.16,
        m.userData.y0 + t * 1.15,
        m.userData.baseZ + Math.cos(t * 5 + m.userData.phase * 14) * 0.13,
      );
      const s = (0.55 + t * 1.1) * (0.55 + 0.45 * fireAmt);
      m.scale.set(s, s, s);
      m.material.opacity = 0.15;
    }

    // 灶火
    fireLight.intensity = 0.35 + 1.4 * fireAmt + 0.12 * Math.sin(time * 8);
    for (let i = 0; i < fireFlames.length; i++) {
      const f = fireFlames[i];
      f.visible = fireAmt > 0.05;
      if (f.visible) {
        const k = 0.75 + 0.35 * Math.abs(Math.sin(time * 5.5 + i * 1.7));
        f.scale.y = k * (0.75 + 0.5 * fireAmt);
        f.position.y = f.userData.baseY + 0.03 * Math.sin(time * 7 + i);
      }
    }

    // 糖汁滴落：槽枧 → 缸、瓦溜底孔 → 大缸
    for (const m of juiceDrops) {
      const t = (time * 1.15 + m.userData.phase) % 1;
      m.position.set(
        m.userData.x,
        m.userData.y0 - t * (m.userData.y0 - m.userData.y1),
        m.userData.z,
      );
    }

    // 黄泥水与它的滴
    clayStreamG.visible = clayOn;
    for (const m of clayDrops) {
      m.visible = clayOn;
      if (!clayOn) continue;
      const t = (time * 1.6 + m.userData.phase) % 1;
      m.position.set(
        m.userData.start.x + (m.userData.end.x - m.userData.start.x) * t + m.userData.dx,
        m.userData.start.y + (m.userData.end.y - m.userData.start.y) * t,
        m.userData.start.z + (m.userData.end.z - m.userData.start.z) * t + m.userData.dz,
      );
    }

    // 糖霜：溜内缓缓旋转、下沉
    for (const m of sugarFrost) {
      m.visible = decolor > 0.05;
      if (!m.visible) continue;
      const t = (time * 0.12 + m.userData.phase) % 1;
      const a = m.userData.angle + time * 0.35;
      const r = m.userData.radius * (1 - t * 0.25);
      m.position.set(
        drip.x + Math.cos(a) * r,
        drip.coneBaseY + drip.coneH + 0.28 - t * 0.38,
        drip.z + Math.sin(a) * r,
      );
    }

    // 溜内的糖色随脱色率变化
    MAT.sugarInner.color.copy(SUGAR_BROWN).lerp(SUGAR_WHITE, decolor);

    // 白糖堆 / 黄糖堆：按质量缩放
    const whiteMass = Math.max(0, d.whiteSugar || 0);
    const brownMass = Math.max(0, d.brownSugar || 0);
    whitePile.visible = whiteMass > 0.01;
    if (whitePile.visible) {
      const s = clamp(Math.cbrt(whiteMass / 30), 0.18, 1.35);
      whitePile.scale.setScalar(s);
    }
    brownPile.visible = brownMass > 0.01;
    if (brownPile.visible) {
      const s = clamp(Math.cbrt(brownMass / 30), 0.18, 1.35);
      brownPile.scale.setScalar(s);
    }

    // 热点：糖霜热点随白堆位置；其余固定在装置上
    hs.sugar.position.set(
      drip.sugarPile.x + 0.2,
      whitePileBase + whitePile.scale.y * 0.4 + 0.18,
      drip.sugarPile.z,
    );
  }

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam(id) {
      if (id === 'clay' || id === 'clayAmt') {
        const on = !!sim.p.clay && sim.p.clayAmt > 0;
        clayStreamG.visible = on;
        for (const m of clayDrops) m.visible = on;
      }
    },
  };
}
