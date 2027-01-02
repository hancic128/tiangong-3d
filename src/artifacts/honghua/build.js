/**
 * 红花（红花饼）三维场景
 *
 * 坐标：X 自左向右为工序方向（花圃 → 捣臼 → 淘盆 → 绞架 → 覆盆 → 晾饼架 → 染缸），
 * Y 向上，Z 为横向；晾饼架与布卷在后方（+Z），染缸与紫粉在前。
 *
 * 几何自洽：花圃里的株数、捣臼里的糊料体积、淘盆的水色、绞袋的胖瘦、
 * 青蒿覆层的厚度、饼的厚薄与颜色、染缸的染液与布色，全部由 CONST.geom
 * 与 sim.derive() 的读数推出；改参数时场景跟着变，不是贴图式假动画。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture, makeWater, makeCanvas,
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

/** 织物的经纬纹理（程序化，只作布面的细纹）。 */
function weaveTexture(base = '#efe6d0', dark = '#d6c9ab') {
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i <= 32; i++) {
    const p = (i / 32) * 256;
    g.strokeStyle = i % 2 ? dark : '#e6dcc5';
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

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const G = CONST.geom;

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
    clay: new THREE.MeshStandardMaterial({ map: texClay, color: 0xb39a80, roughness: 0.9, side: THREE.DoubleSide }),
    clayDark: new THREE.MeshStandardMaterial({ map: texClay, color: 0x7e6749, roughness: 0.96, side: THREE.DoubleSide }),
    soil: new THREE.MeshStandardMaterial({ map: texClay, color: 0x6d5a42, roughness: 1 }),
    stem: new THREE.MeshStandardMaterial({ color: 0x5b7a3a, roughness: 1 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x6d8f42, roughness: 1, side: THREE.DoubleSide }),
    head: new THREE.MeshStandardMaterial({ color: 0xd4492a, roughness: 0.72, metalness: 0.02 }),
    headClosed: new THREE.MeshStandardMaterial({ color: 0x7c6034, roughness: 0.95 }),
    mash: new THREE.MeshStandardMaterial({ color: 0xb8482a, roughness: 0.62, metalness: 0.02 }),
    covered: new THREE.MeshStandardMaterial({ color: 0xb8482a, roughness: 0.7, metalness: 0.02 }),
    qinghao: new THREE.MeshStandardMaterial({ color: 0x6f8f3a, roughness: 1, side: THREE.DoubleSide }),
    bag: new THREE.MeshStandardMaterial({ map: texWeave, color: 0xd9cba6, roughness: 0.96, side: THREE.DoubleSide }),
    filtrate: new THREE.MeshStandardMaterial({
      color: 0x8a4a28, roughness: 0.18, metalness: 0.04, transparent: true,
      opacity: 0.88, side: THREE.DoubleSide, depthWrite: false,
    }),
    cake: new THREE.MeshStandardMaterial({ color: 0x8e2418, roughness: 0.8, metalness: 0.02 }),
    cakeBad: new THREE.MeshStandardMaterial({ color: 0x5a453a, roughness: 0.95 }),
    vatLiquid: new THREE.MeshStandardMaterial({
      color: 0x8e1b12, roughness: 0.16, metalness: 0.05, transparent: true,
      opacity: 0.9, side: THREE.DoubleSide, depthWrite: false,
    }),
    cloth: new THREE.MeshStandardMaterial({
      map: texWeave, color: 0xefe6d0, roughness: 0.95, metalness: 0.01, side: THREE.DoubleSide,
    }),
    dregs: new THREE.MeshStandardMaterial({ color: 0x6b2a2a, roughness: 0.95 }),
    drop: new THREE.MeshStandardMaterial({
      color: 0xa8543c, roughness: 0.12, metalness: 0.04, transparent: true,
      opacity: 0.8, depthWrite: false,
    }),
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1.0 }),
    hotspot: new THREE.MeshBasicMaterial({
      color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false,
    }),
  };

  const clipMats = [];
  const reg = (m) => { if (m && !clipMats.includes(m)) clipMats.push(m); return m; };
  for (const k of [
    'wood', 'woodDark', 'bamboo', 'stone', 'stoneDark', 'clay', 'clayDark', 'soil',
    'stem', 'leaf', 'head', 'headClosed', 'mash', 'qinghao', 'bag', 'cake', 'cakeBad',
    'covered', 'vatLiquid', 'filtrate', 'cloth', 'dregs',
  ]) reg(MAT[k]);

  const mesh = (geo, mat, cast = true, receive = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast; m.receiveShadow = receive;
    return m;
  };

  /* ================= 地面 ================= */

  const ground = mesh(new THREE.PlaneGeometry(40, 26), MAT.ground, false, true);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  root.add(ground);

  /* ================= 花圃：土垄 + 红花株 + 梂 ================= */

  const fieldGroup = new THREE.Group();
  root.add(fieldGroup);

  {
    const F = G.field;
    // 土垄
    for (let i = 0; i < 3; i++) {
      const bed = mesh(box(F.w, 0.09, F.d / 3.4), MAT.soil);
      bed.position.set(F.x, 0.04, F.z + (i - 1) * (F.d / 3));
      fieldGroup.add(bed);
    }

    // 茎与叶（实例化）
    const rnd = seeded(1637);
    const stemGeo = cyl(0.012, 0.018, F.plantH, 5);
    const stemMesh = new THREE.InstancedMesh(stemGeo, MAT.stem, F.maxPlants);
    const leafGeo = new THREE.CircleGeometry(0.075, 5);
    leafGeo.scale(1.9, 1, 0.3);
    const leafMesh = new THREE.InstancedMesh(leafGeo, MAT.leaf, F.maxPlants * 2);

    // 花头（梂）：小球 + 刺
    const headGeo = new THREE.SphereGeometry(0.036, 8, 6);
    const headMesh = new THREE.InstancedMesh(headGeo, MAT.head, F.maxPlants);
    const spikeGeo = new THREE.ConeGeometry(0.009, 0.045, 4);
    const spikeMesh = new THREE.InstancedMesh(spikeGeo, MAT.headClosed, F.maxPlants * 5);

    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();

    const plantPos = [];
    for (let i = 0; i < F.maxPlants; i++) {
      const row = i % 3;
      const col = Math.floor(i / 3);
      const x = F.x - F.w / 2 + 0.16 + rnd() * (F.w - 0.32);
      const z = F.z + (row - 1) * (F.d / 3) + (rnd() - 0.5) * (F.d / 6);
      const h = F.plantH * (0.72 + rnd() * 0.42);
      const lean = (rnd() - 0.5) * 0.34;
      plantPos.push({ x, z, h, lean, rot: rnd() * TAU });

      e.set(lean * 0.6, rnd() * TAU, lean);
      q.setFromEuler(e);
      v.set(x, h / 2, z);
      sc.set(1, h / F.plantH, 1);
      m4.compose(v, q, sc);
      stemMesh.setMatrixAt(i, m4);

      for (let k = 0; k < 2; k++) {
        const t = 0.30 + 0.26 * k;
        e.set(-Math.PI / 2 + (rnd() - 0.5) * 0.8, rnd() * TAU, (rnd() - 0.5) * 0.7);
        q.setFromEuler(e);
        v.set(x + (rnd() - 0.5) * 0.12, h * t, z + (rnd() - 0.5) * 0.12);
        const s = 0.75 + rnd() * 0.6;
        sc.set(s, s, s);
        m4.compose(v, q, sc);
        leafMesh.setMatrixAt(i * 2 + k, m4);
      }

      e.set(lean * 0.6, plantPos[i].rot, lean);
      q.setFromEuler(e);
      v.set(x, h, z);
      sc.set(1, 1, 1);
      m4.compose(v, q, sc);
      headMesh.setMatrixAt(i, m4);

      for (let k = 0; k < 5; k++) {
        const ang = (k / 5) * TAU + rnd();
        e.set(Math.sin(ang) * 1.1, ang, Math.cos(ang) * 1.1);
        q.setFromEuler(e);
        v.set(x + Math.sin(ang) * 0.034, h + Math.cos(ang) * 0.030, z + Math.cos(ang) * 0.034);
        sc.set(1, 1, 1);
        m4.compose(v, q, sc);
        spikeMesh.setMatrixAt(i * 5 + k, m4);
      }
      void col;
    }
    stemMesh.instanceMatrix.needsUpdate = true;
    leafMesh.instanceMatrix.needsUpdate = true;
    headMesh.instanceMatrix.needsUpdate = true;
    spikeMesh.instanceMatrix.needsUpdate = true;
    stemMesh.castShadow = true;
    leafMesh.castShadow = true;
    headMesh.castShadow = true;
    spikeMesh.castShadow = true;
    fieldGroup.add(stemMesh, leafMesh, headMesh, spikeMesh);

    fieldGroup.userData = { stemMesh, leafMesh, headMesh, spikeMesh, plantPos };
  }

  /* ================= 捣臼与杵 ================= */

  const pestle = new THREE.Group();
  {
    const M = G.mortar;
    const mortar = mesh(cyl(M.rTop, M.rBottom, M.h, 24), MAT.stone);
    mortar.position.set(M.x, M.h / 2, M.z);
    root.add(mortar);

    const rim = mesh(new THREE.TorusGeometry(M.rTop, 0.035, 8, 28), MAT.stoneDark);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(M.x, M.h, M.z);
    root.add(rim);

    const bottom = mesh(new THREE.CircleGeometry(M.rBottom - 0.02, 20), MAT.stoneDark);
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.set(M.x, 0.03, M.z);
    root.add(bottom);

    // 杵
    pestle.position.set(M.x, M.h, M.z);
    const shaft = mesh(cyl(0.035, 0.045, M.pestleLen, 8), MAT.wood);
    shaft.position.y = M.pestleLen / 2;
    pestle.add(shaft);
    const head = mesh(cyl(0.085, 0.07, 0.13, 10), MAT.stone);
    head.position.y = 0.06;
    pestle.add(head);
    root.add(pestle);

    // 杵旁的木槌（木槌形：上粗下细的柄 + 方头）
    const mallet = new THREE.Group();
    const handle = mesh(cyl(0.02, 0.024, 0.34, 6), MAT.bamboo);
    handle.position.y = 0.17;
    mallet.add(handle);
    const block = mesh(box(0.13, 0.10, 0.13), MAT.woodDark);
    block.position.y = 0.37;
    mallet.add(block);
    mallet.position.set(M.x + 0.62, 0.02, M.z - 0.32);
    mallet.rotation.z = 0.22;
    root.add(mallet);
  }

  // 臼中的糊料（半径随花量，颜色随释出率）
  const mash = mesh(cyl(0.26, 0.26, 0.05, 20), MAT.mash);
  mash.position.set(G.mortar.x, 0.07, G.mortar.z);
  root.add(mash);

  /* ================= 淘盆 ================= */

  const washUniforms = {
    uTime: { value: 0 },
    uFlow: { value: 0.3 },
    uColor: { value: new THREE.Color(0x9a7a3c) },
  };
  const petalMesh = (() => {
    const F = G.field;
    const geo = new THREE.CircleGeometry(0.03, 5);
    geo.scale(1.6, 1, 0.35);
    const im = new THREE.InstancedMesh(geo, MAT.head, 24);
    im.visible = false;
    root.add(im);
    void F;
    return im;
  })();

  {
    const B = G.basin;
    const wall = mesh(cyl(B.rTop, B.rBottom, B.h, 32, 1, true), MAT.clay);
    wall.position.set(B.x, B.h / 2, B.z);
    root.add(wall);

    const inner = mesh(cyl(B.rTop - 0.04, B.rBottom - 0.04, B.h - 0.03, 32, 1, true), MAT.clayDark);
    inner.position.set(B.x, B.h / 2 - 0.01, B.z);
    root.add(inner);

    const bottom = mesh(new THREE.CircleGeometry(B.rBottom - 0.03, 24), MAT.clayDark);
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.set(B.x, 0.025, B.z);
    root.add(bottom);

    const rim = mesh(new THREE.TorusGeometry(B.rTop, 0.04, 8, 32), MAT.clay);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(B.x, B.h, B.z);
    root.add(rim);

    const { material: wm, uniforms: wu } = makeWater({ color: 0x9a7a3c, foam: 0xd9c79a });
    washUniforms.uTime = wu.uTime;
    washUniforms.uFlow = wu.uFlow;
    washUniforms.uColor = wu.uColor;
    const water = mesh(new THREE.CircleGeometry(B.rTop - 0.06, 32), wm, false, false);
    water.rotation.x = -Math.PI / 2;
    water.position.set(B.x, B.waterY, B.z);
    root.add(water);

    // 盆边的木搅棒
    const stir = mesh(cyl(0.02, 0.026, 1.1, 6), MAT.bamboo);
    stir.position.set(B.x + 0.42, 0.62, B.z + 0.26);
    stir.rotation.z = 0.36;
    stir.rotation.x = 0.1;
    root.add(stir);
  }

  /* ================= 绞架与布袋 ================= */

  const bag = new THREE.Group();
  {
    const P = G.press;
    for (const sx of [-1, 1]) {
      const post = mesh(box(0.09, P.frameH, 0.09), MAT.woodDark);
      post.position.set(P.x + sx * (P.frameW / 2), P.frameH / 2, P.z);
      root.add(post);
    }
    const topBar = mesh(box(P.frameW + 0.2, 0.1, 0.1), MAT.woodDark);
    topBar.position.set(P.x, P.frameH, P.z);
    root.add(topBar);

    // 绞杆
    const lever = mesh(cyl(0.032, 0.038, 0.9, 7), MAT.wood);
    lever.position.set(P.x, P.frameH - 0.22, P.z);
    lever.rotation.z = Math.PI / 2 + 0.25;
    root.add(lever);

    // 吊绳
    for (const sx of [-0.09, 0.09]) {
      const rope = mesh(cyl(0.008, 0.008, 0.42, 6), MAT.bamboo);
      rope.position.set(P.x + sx, P.frameH - 0.58, P.z);
      root.add(rope);
    }

    // 布袋
    bag.position.set(P.x, P.frameH - 0.58 - P.bagH / 2 - 0.42, P.z);
    const bagBody = mesh(cyl(P.bagR, P.bagR * 0.82, P.bagH, 16), MAT.bag);
    bag.add(bagBody);
    const bagMouth = mesh(new THREE.TorusGeometry(P.bagR, 0.022, 6, 18), MAT.bag);
    bagMouth.rotation.x = Math.PI / 2;
    bagMouth.position.y = P.bagH / 2;
    bag.add(bagMouth);
    const tie = mesh(cyl(0.03, 0.05, 0.07, 8), MAT.woodDark);
    tie.position.y = P.bagH / 2 + 0.05;
    bag.add(tie);
    root.add(bag);

    // 接汁的陶钵
    const bowl = mesh(cyl(0.3, 0.2, 0.2, 20, 1, true), MAT.clay);
    bowl.position.set(P.x, 0.1, P.z);
    root.add(bowl);
    const bowlBottom = mesh(new THREE.CircleGeometry(0.2, 18), MAT.clayDark);
    bowlBottom.rotation.x = -Math.PI / 2;
    bowlBottom.position.set(P.x, 0.02, P.z);
    root.add(bowlBottom);
  }

  // 绞出的滤液（钵里的水面）
  const filtrate = mesh(new THREE.CircleGeometry(0.27, 20), MAT.filtrate, false, false);
  filtrate.rotation.x = -Math.PI / 2;
  filtrate.position.set(G.press.x, 0.09, G.press.z);
  root.add(filtrate);

  // 滤液滴
  const dropGroup = new THREE.Group();
  root.add(dropGroup);
  const drops = [];
  {
    const rnd = seeded(811);
    const geo = new THREE.SphereGeometry(0.012, 7, 5);
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(geo, MAT.drop);
      m.userData = {
        x: (rnd() - 0.5) * 0.3,
        z: (rnd() - 0.5) * 0.3,
        phase: rnd(),
        speed: 0.8 + rnd() * 0.6,
      };
      m.visible = false;
      dropGroup.add(m);
      drops.push(m);
    }
  }

  /* ================= 青蒿覆盆 ================= */

  const qinghaoMesh = (() => {
    const geo = new THREE.CircleGeometry(0.075, 5);
    geo.scale(2.2, 1, 0.32);
    const im = new THREE.InstancedMesh(geo, MAT.qinghao, 40);
    const rnd = seeded(977);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < 40; i++) {
      const ang = rnd() * TAU;
      const rad = rnd() * (G.cover.rTop - 0.09);
      e.set(-Math.PI / 2 + (rnd() - 0.5) * 0.3, rnd() * TAU, (rnd() - 0.5) * 0.4);
      q.setFromEuler(e);
      v.set(G.cover.x + Math.cos(ang) * rad, G.cover.rimY + 0.02 + i * 0.002, G.cover.z + Math.sin(ang) * rad);
      const s = 0.7 + rnd() * 0.6;
      sc.set(s, s, s);
      m4.compose(v, q, sc);
      im.setMatrixAt(i, m4);
    }
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = true;
    root.add(im);
    return im;
  })();

  {
    const C = G.cover;
    const wall = mesh(cyl(C.rTop, C.rBottom, C.h, 28, 1, true), MAT.clay);
    wall.position.set(C.x, C.h / 2, C.z);
    root.add(wall);
    const inner = mesh(cyl(C.rTop - 0.03, C.rBottom - 0.03, C.h - 0.02, 28, 1, true), MAT.clayDark);
    inner.position.set(C.x, C.h / 2 - 0.01, C.z);
    root.add(inner);
    const bottom = mesh(new THREE.CircleGeometry(C.rBottom - 0.02, 20), MAT.clayDark);
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.set(C.x, 0.02, C.z);
    root.add(bottom);
  }

  // 覆盆里的糊料
  const coverMass = mesh(cyl(0.3, 0.3, 0.04, 20), MAT.covered);
  coverMass.position.set(G.cover.x, 0.06, G.cover.z);
  root.add(coverMass);

  /* ================= 捏饼具 ================= */

  const moldCake = mesh(cyl(G.mold.r, G.mold.r, G.mold.h, 24), MAT.cake);
  {
    const M = G.mold;
    const ring = mesh(new THREE.TorusGeometry(M.r + 0.02, 0.02, 8, 28), MAT.woodDark);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(M.x, M.h, M.z);
    root.add(ring);
    const board = mesh(box(M.r * 2.6, 0.03, M.r * 2.6), MAT.wood);
    board.position.set(M.x, 0.015, M.z);
    root.add(board);
    moldCake.position.set(M.x, M.h / 2 + 0.02, M.z);
  }

  /* ================= 晾饼架 ================= */

  const rackCakes = [];
  {
    const R = G.rack;
    for (const sx of [-1, 1]) {
      const post = mesh(box(0.09, R.h, 0.09), MAT.woodDark);
      post.position.set(R.x + sx * (R.w / 2), R.h / 2, R.z);
      root.add(post);
    }
    const topBar = mesh(box(R.w + 0.2, 0.09, 0.09), MAT.woodDark);
    topBar.position.set(R.x, R.h, R.z);
    root.add(topBar);
    const shelf = mesh(box(R.w, 0.035, 0.34), MAT.bamboo);
    shelf.position.set(R.x, R.cakeY - 0.035, R.z);
    root.add(shelf);

    for (let i = 0; i < R.cakeCount; i++) {
      const x = R.x + (i - (R.cakeCount - 1) / 2) * ((R.w - 0.2) / R.cakeCount);
      const cake = mesh(cyl(R.cakeR, R.cakeR * 1.04, 0.022, 20), MAT.cake);
      cake.position.set(x, R.cakeY, R.z);
      root.add(cake);
      rackCakes.push(cake);
    }
  }

  /* ================= 染缸 ================= */

  const vatCloth = mesh(
    new THREE.PlaneGeometry(0.46, 0.66, 6, 8),
    MAT.cloth,
  );
  {
    const V = G.vat;
    const outer = mesh(cyl(V.rTop, V.rBottom, V.h, 32, 1, true), MAT.clay);
    outer.position.set(V.x, V.h / 2, V.z);
    root.add(outer);
    const inner = mesh(cyl(V.rTop - 0.05, V.rBottom - 0.04, V.h - 0.03, 32, 1, true), MAT.clayDark);
    inner.position.set(V.x, V.h / 2 - 0.015, V.z);
    root.add(inner);
    const bottom = mesh(new THREE.CircleGeometry(V.rBottom - 0.03, 24), MAT.clayDark);
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.set(V.x, 0.025, V.z);
    root.add(bottom);
    const rim = mesh(new THREE.TorusGeometry(V.rTop, 0.045, 8, 32), MAT.clay);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(V.x, V.h, V.z);
    root.add(rim);

    const liquid = mesh(new THREE.CircleGeometry(V.rTop - 0.08, 32), MAT.vatLiquid, false, false);
    liquid.rotation.x = -Math.PI / 2;
    liquid.position.set(V.x, V.waterY, V.z);
    root.add(liquid);

    // 缸上横杆与吊着的布
    const bar = mesh(box(1.05, 0.07, 0.08), MAT.wood);
    bar.position.set(V.x, V.h + 0.42, V.z);
    root.add(bar);
    for (const sx of [-0.44, 0.44]) {
      const post = mesh(box(0.07, V.h + 0.42, 0.07), MAT.woodDark);
      post.position.set(V.x + sx, (V.h + 0.42) / 2, V.z);
      root.add(post);
    }
    vatCloth.position.set(V.x, V.h + 0.42 - 0.52, V.z + 0.012);
    root.add(vatCloth);
  }

  /* ================= 布卷与紫粉 ================= */

  {
    const P = G.clothRoll;
    const roll = mesh(cyl(P.r, P.r, P.len, 24), MAT.cloth);
    roll.rotation.z = Math.PI / 2;
    roll.position.set(P.x, P.r, P.z);
    root.add(roll);
    const core = mesh(cyl(0.04, 0.04, P.len + 0.06, 10), MAT.woodDark);
    core.rotation.z = Math.PI / 2;
    core.position.set(P.x, P.r, P.z);
    root.add(core);

    const D = G.dregs;
    const rnd = seeded(1451);
    for (let i = 0; i < 7; i++) {
      const a = rnd() * TAU;
      const r = rnd() * D.r;
      const m = mesh(new THREE.SphereGeometry(0.038 + rnd() * 0.018, 7, 5), MAT.dregs);
      m.position.set(D.x + Math.cos(a) * r, D.h * 0.28 + rnd() * 0.015, D.z + Math.sin(a) * r);
      m.scale.set(1, 0.34, 1);
      root.add(m);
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
  addHotspot('flower', G.field.x + 0.5, 0.95, G.field.z + 0.5);
  addHotspot('mortar', G.mortar.x, G.mortar.h + 0.42, G.mortar.z);
  addHotspot('basin', G.basin.x, G.basin.h + 0.08, G.basin.z + 0.18);
  addHotspot('press', G.press.x, G.press.frameH - 0.7, G.press.z + 0.2);
  addHotspot('cover', G.cover.x, G.cover.rimY + 0.16, G.cover.z);
  addHotspot('qinghao', G.cover.x + 0.26, G.cover.rimY + 0.1, G.cover.z - 0.2);
  addHotspot('mold', G.mold.x, G.mold.h + 0.14, G.mold.z);
  addHotspot('rack', G.rack.x, G.rack.cakeY + 0.14, G.rack.z);
  addHotspot('vat', G.vat.x, G.vat.h + 0.16, G.vat.z + 0.2);
  addHotspot('cloth', G.vat.x - 0.3, G.vat.h + 0.2, G.vat.z + 0.14);
  addHotspot('zaofen', G.dregs.x, G.dregs.h + 0.1, G.dregs.z);

  /* ================= 剖切 ================= */

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.12);
  function setClipping(on, zPos) {
    clipPlane.constant = Number.isFinite(zPos) ? zPos : 0.12;
    for (const m of clipMats) {
      m.clippingPlanes = on ? [clipPlane] : null;
      m.clipShadows = on;
      m.needsUpdate = true;
    }
  }

  /* ================= 每帧更新 ================= */

  const cHeadOpen = new THREE.Color(0xd4492a);
  const cHeadShut = new THREE.Color(0x7c6034);
  const cMash = new THREE.Color(0xb8482a);
  const cMashPale = new THREE.Color(0xc9a24a);
  const cWash = new THREE.Color(0x9a7a3c);
  const cWashClear = new THREE.Color(0x6f8060);
  const cBagCloth = new THREE.Color(0xd9cba6);
  const cCake = new THREE.Color(0x8e2418);
  const cCakeBad = new THREE.Color(0x5a453a);
  const cBath = new THREE.Color(0x8e1b12);
  const cBathFresh = new THREE.Color(0xc9a83a);
  const cCloth = new THREE.Color(0xefe6d0);
  const cRed = new THREE.Color(0xa8241a);

  const tmpColor = new THREE.Color();

  function update(dt, d) {
    const F = G.field;
    const FG = fieldGroup.userData;

    // ---- 花圃：株数随采到的花量；花色随开放度 ----
    const plantCount = clamp(Math.round(d.pickedKg * F.perKg), 0, F.maxPlants);
    FG.stemMesh.count = plantCount;
    FG.headMesh.count = plantCount;
    FG.spikeMesh.count = plantCount * 5;
    FG.leafMesh.count = plantCount * 2;
    const open = clamp(d.open ?? 0, 0, 1);
    tmpColor.copy(cHeadShut).lerp(cHeadOpen, open);
    MAT.head.color.copy(tmpColor);
    MAT.headClosed.color.copy(cHeadShut);

    // ---- 捣臼：杵的捣动；糊料体积与颜色 ----
    const bob = Math.abs(Math.sin(sim.theta));
    const amp = 0.16 + 0.05 * clamp(d.poundCycles ?? 2, 1, 4);
    pestle.position.y = G.mortar.h + 0.06 + bob * amp;
    pestle.rotation.z = Math.sin(sim.theta) * 0.16;
    const mashR = clamp(0.10 + 0.16 * Math.sqrt(clamp(d.pickedKg, 0, 200) / 60), 0.06, 0.32);
    mash.scale.set(mashR / 0.26, 1, mashR / 0.26);
    tmpColor.copy(cMashPale).lerp(cMash, clamp(d.release ?? 0, 0, 1));
    MAT.mash.color.copy(tmpColor);

    // ---- 淘盆：水流强度、盆水的黄浊、浮花 ----
    if (washUniforms.uTime) washUniforms.uTime.value = sim.time;
    if (washUniforms.uFlow) {
      washUniforms.uFlow.value = 0.12 + 0.5 * clamp(d.washStrength ?? 1, 0, 2) / 2
        + 0.08 * clamp(d.washTimes ?? 0, 0, 12) / 12;
    }
    const yellowFrac = clamp(d.yellowLeft ?? 1, 0, 1);
    tmpColor.copy(cWashClear).lerp(cWash, yellowFrac);
    if (washUniforms.uColor) washUniforms.uColor.value.copy(tmpColor);
    petalMesh.visible = (d.washTimes ?? 0) > 0 && d.pickedKg > 0;
    if (petalMesh.visible) {
      petalMesh.count = clamp(Math.round((d.washTimes ?? 0) * 2), 0, 24);
      petalMesh.instanceMatrix.needsUpdate = true;
    }

    // ---- 绞架：布袋随残液率缩小；滤液与滴 ----
    const res = clamp(d.residualLiquid ?? 1, 0, 1);
    const squeeze = clamp(1 - res, 0, 1);
    bag.scale.set(1, clamp(0.45 + 0.75 * res, 0.35, 1.25), 1);
    // 袋身是麻布，透出一点内里红花的颜色
    tmpColor.copy(cBagCloth).lerp(cMash, clamp(1 - (d.pigmentLeft ?? 0), 0, 1) * 0.45);
    MAT.bag.color.copy(tmpColor);
    tmpColor.copy(cWash).lerp(cMash, clamp(1 - yellowFrac, 0, 1) * 0.7);
    MAT.filtrate.color.copy(tmpColor);
    filtrate.scale.setScalar(clamp(0.3 + 0.7 * squeeze, 0.05, 1));
    filtrate.position.y = 0.03 + 0.04 * squeeze;
    dropGroup.visible = squeeze > 0.02;
    if (dropGroup.visible) {
      for (const m of drops) {
        const t = (sim.time * m.userData.speed + m.userData.phase) % 1;
        m.position.set(
          G.press.x + m.userData.x,
          G.press.frameH - 1.0 - t * 0.72,
          G.press.z + m.userData.z,
        );
        m.visible = t < 0.88;
      }
    }

    // ---- 覆盆：青蒿覆盖层厚度随覆置时长；料色随转化率 ----
    const coverH = clamp(d.coverHours ?? 0, 0, 48);
    qinghaoMesh.count = clamp(Math.round(coverH * 1.4), 0, 40);
    qinghaoMesh.instanceMatrix.needsUpdate = true;
    qinghaoMesh.position.y = clamp(coverH * 0.0022, 0, 0.1);
    const conv = clamp(d.conversion ?? 0, 0, 1);
    const deg = clamp(d.degradation ?? 0, 0, 1);
    tmpColor.copy(cMashPale).lerp(cMash, conv).lerp(cCakeBad, deg);
    MAT.covered.color.copy(tmpColor);
    coverMass.scale.set(clamp(0.7 + 0.4 * conv, 0.5, 1.1), 1, clamp(0.7 + 0.4 * conv, 0.5, 1.1));

    // ---- 捏饼具：饼厚随参数；颜色随饼色强度 ----
    const thick = clamp(d.cakeThick ?? 8, 2, 30) / 1000 * 8;   // mm → 场景比例
    moldCake.scale.set(1, clamp(thick / G.mold.h, 0.2, 2.2), 1);
    moldCake.position.y = G.mold.h / 2 + 0.02 + (clamp(thick, 0.02, 0.26) - G.mold.h) / 2;
    const potency = clamp(d.cakePotency ?? 0, 0, 1);
    tmpColor.copy(cCakeBad).lerp(cCake, clamp(potency / 0.35, 0, 1));
    MAT.cake.color.copy(tmpColor);

    // ---- 晾饼架：饼随干燥收缩，颜色随饼色强度 ----
    const wet = clamp(d.centerWet ?? 0, 0, 1);
    for (const cake of rackCakes) {
      const s = clamp(1 - wet * 0.22, 0.6, 1);
      cake.scale.set(s, clamp(1 - wet * 0.5, 0.35, 1), s);
      cake.position.y = G.rack.cakeY;
    }
    MAT.cakeBad.color.copy(cCakeBad);

    // ---- 染缸：染液浓度与布色 ----
    const conc = clamp(d.bathConc ?? 0, 0, 4);
    const fresh = !!d.freshFlower;
    tmpColor.copy(fresh ? cBathFresh : cBath);
    if (!fresh) tmpColor.lerp(cBath, clamp(conc / 2, 0, 1));
    MAT.vatLiquid.color.copy(tmpColor);
    MAT.vatLiquid.opacity = 0.55 + 0.4 * clamp(conc / 2, 0, 1);

    const depth = clamp(d.colorDepth ?? 0, 0, 1);
    tmpColor.copy(cCloth).lerp(cRed, depth);
    MAT.cloth.color.copy(tmpColor);
    vatCloth.position.y = G.vat.h + 0.42 - 0.36;
    vatCloth.rotation.z = Math.sin(sim.time * 0.5) * 0.02;

    // ---- 紫粉：染过之后的残滓堆，颜色随饼色强度 ----
    MAT.dregs.color.copy(cCakeBad).lerp(cCake, clamp(potency / 0.35, 0, 1) * 0.8);
  }

  /* ================= 初始状态 ================= */

  update(0, sim.derive());
  setClipping(false, 0.12);

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam(id) {
      if (id === 'pickHour' || id === 'flowerKg' || id === 'cakePotency') {
        update(0, sim.derive());
      }
    },
  };
}
