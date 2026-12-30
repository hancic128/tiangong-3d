/**
 * 饴饧（麦芽糖）三维场景
 *
 * 坐标：X 沿工艺链从左到右：
 *   麦芽堆（−5.5）→ 糯米/甑（−3.3）→ 糖化缸（−1.25）→ 过滤压榨（0.95）
 *   → 熬糖锅（2.95）→ 饴糖/拉糖（5.2）
 * Y 向上，Z 为进深；镜头在 +Z 一侧看过来。
 *
 * 几何自洽：每一站的尺寸、位置都从 CONST.layout 推出；甑、缸、锅、滤袋、
 * 拉糖钩位置与高度均由 layout 给出。粒子：甑、糖化缸、熬糖锅三处蒸汽，
 * 以及滤袋滴入缸中的糖液。颜色：糖化液随糖化率由米色转琥珀；
 * 熬糖液随白度由深琥珀转浅金；成品堆随日产饴糖缩放。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture, makeCanvas,
  box, cyl,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const Y_AXIS = new THREE.Vector3(0, 1, 0);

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

/** 竹编/草席纹（与曲糵篇同一套画法，局部生成，不共享文件）。 */
function weaveTexture() {
  const c = makeCanvas(128);
  const g = c.getContext('2d');
  g.fillStyle = '#c6a56c';
  g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) {
    for (let x = 0; x < 128; x += 16) {
      const even = ((x / 16 + y / 16) % 2) === 0;
      g.fillStyle = even ? '#b58c50' : '#d8bc82';
      g.fillRect(x + 1, y + 1, 14, 14);
      g.strokeStyle = even ? '#94703d' : '#b99a62';
      g.lineWidth = 1;
      g.strokeRect(x + 1.5, y + 1.5, 13, 13);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 谷粒纹：浅底，便于在麦芽、糯米、成曲上乘色。 */
function grainTexture() {
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  g.fillStyle = '#f0e9d8';
  g.fillRect(0, 0, 256, 256);
  const rnd = seeded(2077);
  for (let i = 0; i < 1400; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const r = 0.6 + rnd() * 2.2;
    const k = rnd();
    g.fillStyle = k < 0.35 ? '#d8c7a0' : (k < 0.7 ? '#b9a070' : '#8e7042');
    g.globalAlpha = 0.45 + rnd() * 0.5;
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const L = CONST.layout;

  /* ================= 材质 ================= */

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texBamboo = woodTexture('#b89a52', '#8a7038');
  const texStone = stoneTexture();
  const texStoneDark = stoneTexture('#77726a', '#4c4842');
  const texGround = groundTexture();
  const texWeave = weaveTexture();
  const texGrain = grainTexture();

  const MAT = {
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    bamboo: new THREE.MeshStandardMaterial({ map: texBamboo, roughness: 0.8, metalness: 0.02 }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.94, metalness: 0 }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStoneDark, roughness: 0.95, metalness: 0 }),
    clay: new THREE.MeshStandardMaterial({ map: texStone, color: 0x9c6f52, roughness: 0.95, metalness: 0, side: THREE.DoubleSide }),
    clayDark: new THREE.MeshStandardMaterial({ map: texStone, color: 0x6e4c34, roughness: 0.96, metalness: 0, side: THREE.DoubleSide }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.55, metalness: 0.75, side: THREE.DoubleSide }),
    char: new THREE.MeshStandardMaterial({ color: 0x221a14, roughness: 1 }),
    mat: new THREE.MeshStandardMaterial({ map: texWeave, roughness: 0.95, metalness: 0, side: THREE.DoubleSide }),
    basket: new THREE.MeshStandardMaterial({ map: texWeave, color: 0xb08c54, roughness: 0.98, side: THREE.DoubleSide }),
    cloth: new THREE.MeshStandardMaterial({ color: 0xd0bd93, roughness: 1, side: THREE.DoubleSide }),
    clothDark: new THREE.MeshStandardMaterial({ color: 0xa98b5c, roughness: 1, side: THREE.DoubleSide }),
    mash: new THREE.MeshStandardMaterial({ color: 0xd8c49b, roughness: 0.92 }),
    maltGrain: new THREE.MeshStandardMaterial({ map: texGrain, color: 0xb89448, roughness: 1 }),
    sprout: new THREE.MeshStandardMaterial({ color: 0x7f9a4a, roughness: 1 }),
    rice: new THREE.MeshStandardMaterial({ map: texGrain, color: 0xf0e8d2, roughness: 0.95 }),
    syrup: new THREE.MeshStandardMaterial({ color: 0xb9782e, roughness: 0.18, metalness: 0.02 }),
    sugar: new THREE.MeshStandardMaterial({ color: 0xe8c26c, roughness: 0.55 }),
    worker: new THREE.MeshStandardMaterial({ color: 0x5b6b7a, roughness: 0.95 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xd9a77c, roughness: 0.9 }),
    hat: new THREE.MeshStandardMaterial({ color: 0x8a7a5a, roughness: 1 }),
    straw: new THREE.MeshStandardMaterial({ color: 0xb9a05a, roughness: 1 }),
    rope: new THREE.MeshStandardMaterial({ color: 0x8a7444, roughness: 1 }),
    fire: new THREE.MeshBasicMaterial({ color: 0xff7a2a }),
    ember: new THREE.MeshBasicMaterial({ color: 0xffb04a }),
    steam: new THREE.MeshBasicMaterial({ color: 0xe8e3d2, transparent: true, opacity: 0.14, depthWrite: false }),
    drop: new THREE.MeshStandardMaterial({ color: 0x9a622e, roughness: 0.1, transparent: true, opacity: 0.88 }),
    hotspot: new THREE.MeshBasicMaterial({ color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false }),
  };

  const MASH_PALE = new THREE.Color(0xcdb98f);
  const MASH_AMBER = new THREE.Color(0xae7a36);
  const SYRUP_DARK = new THREE.Color(0x6b3a16);
  const SYRUP_LIGHT = new THREE.Color(0xe8c06a);

  const clipMats = [];
  const reg = (m) => { if (m && !clipMats.includes(m)) clipMats.push(m); return m; };
  for (const k of [
    'wood', 'woodDark', 'bamboo', 'stone', 'stoneDark', 'clay', 'clayDark',
    'iron', 'char', 'mat', 'basket', 'cloth', 'clothDark', 'mash',
    'maltGrain', 'sprout', 'rice', 'syrup', 'sugar', 'worker', 'skin',
    'hat', 'straw', 'rope', 'fire', 'ember',
  ]) reg(MAT[k]);

  /* ================= 地面 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(34, 24), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  root.add(ground);

  const addBox = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(box(w, h, d), mat);
    m.position.set(x, y, z);
    root.add(m);
    return m;
  };

  /* ================= 麦芽堆 ================= */

  const M = L.malt;
  {
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(M.w, M.d), MAT.mat);
    mat.rotation.x = -Math.PI / 2;
    mat.position.set(M.x, 0.012, M.z);
    mat.receiveShadow = true;
    root.add(mat);

    const mound = new THREE.Mesh(new THREE.SphereGeometry(0.55, 18, 12), MAT.maltGrain);
    mound.position.set(M.x, 0.16, M.z);
    mound.scale.set(1.3, 0.4, 0.95);
    root.add(mound);

    const rnd = seeded(1637);
    const grainGeo = new THREE.SphereGeometry(0.034, 6, 4);
    const grains = new THREE.InstancedMesh(grainGeo, MAT.maltGrain, 70);
    const sproutGeo = cyl(0.007, 0.011, 0.17, 5);
    const sprouts = new THREE.InstancedMesh(sproutGeo, MAT.sprout, 42);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < 70; i++) {
      const a = rnd() * TAU;
      const r = Math.sqrt(rnd()) * 0.52;
      const x = M.x + Math.cos(a) * r * 1.25;
      const z = M.z + Math.sin(a) * r * 0.92;
      const y = 0.18 + 0.2 * Math.sqrt(Math.max(0, 1 - Math.pow(r / 0.55, 2)));
      e.set(rnd() * TAU, rnd() * TAU, rnd() * TAU);
      q.setFromEuler(e);
      v.set(x, y, z);
      const s = 0.7 + rnd() * 0.7;
      sc.set(s, s * (0.55 + rnd() * 0.4), s);
      m4.compose(v, q, sc);
      grains.setMatrixAt(i, m4);
    }
    grains.instanceMatrix.needsUpdate = true;
    root.add(grains);

    for (let i = 0; i < 42; i++) {
      const a = rnd() * TAU;
      const r = Math.sqrt(rnd()) * 0.48;
      const x = M.x + Math.cos(a) * r * 1.25;
      const z = M.z + Math.sin(a) * r * 0.92;
      const y = 0.2 + 0.19 * Math.sqrt(Math.max(0, 1 - Math.pow(r / 0.55, 2))) + 0.05;
      e.set((rnd() - 0.5) * 0.9, rnd() * TAU, (rnd() - 0.5) * 0.9);
      q.setFromEuler(e);
      v.set(x, y, z);
      const s = 0.7 + rnd() * 0.7;
      sc.set(s, s, s);
      m4.compose(v, q, sc);
      sprouts.setMatrixAt(i, m4);
    }
    sprouts.instanceMatrix.needsUpdate = true;
    root.add(sprouts);

    // 装麦芽的小竹匾，放在麦堆旁
    const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.27, 0.05, 18), MAT.basket);
    tray.position.set(M.x + 0.86, 0.03, M.z + 0.46);
    root.add(tray);
    const trayFill = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.035, 18), MAT.maltGrain);
    trayFill.position.set(M.x + 0.86, 0.073, M.z + 0.46);
    root.add(trayFill);
  }

  /* ================= 糯米筐 ================= */

  const R = L.rice;
  {
    const g = new THREE.Group();
    g.position.set(R.x, 0, R.z);
    root.add(g);

    const body = new THREE.Mesh(new THREE.CylinderGeometry(R.r, R.r * 0.8, R.h, 22, 1, true), MAT.basket);
    body.position.y = R.h / 2;
    g.add(body);
    const bottom = new THREE.Mesh(cyl(R.r * 0.8, R.r * 0.8, 0.035, 22), MAT.basket);
    bottom.position.y = 0.018;
    g.add(bottom);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R.r, 0.02, 6, 26), MAT.bamboo);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = R.h;
    g.add(rim);
    const fill = new THREE.Mesh(new THREE.CylinderGeometry(R.r * 0.86, R.r * 0.86, 0.035, 22), MAT.rice);
    fill.position.y = R.h - 0.04;
    g.add(fill);
    const heap = new THREE.Mesh(new THREE.SphereGeometry(R.r * 0.84, 14, 9), MAT.rice);
    heap.position.y = R.h + 0.01;
    heap.scale.set(1, 0.24, 1);
    g.add(heap);
  }

  /* ================= 甑与灶 ================= */

  const S = L.steamer;
  const ST = L.stove;
  const flamesSteam = [];
  let fireLightSteam;
  const steamerRice = new THREE.Mesh(
    new THREE.CylinderGeometry(S.r * 0.86, S.r * 0.86, 0.1, 24),
    MAT.rice,
  );
  steamerRice.position.set(S.x, S.baseY + S.h - 0.08, S.z);
  {
    addBox(ST.w, ST.h, ST.d, MAT.stone, S.x, ST.h / 2, S.z);
    addBox(ST.w + 0.12, 0.08, ST.d + 0.12, MAT.stoneDark, S.x, ST.h + 0.04, S.z);

    addBox(0.5, 0.24, 0.04, MAT.char, S.x, 0.27, S.z + ST.d / 2 + 0.02);
    addBox(0.4, 0.1, 0.04, MAT.ember, S.x, 0.24, S.z + ST.d / 2 + 0.06);

    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.24, 6), MAT.fire);
      f.position.set(S.x + (i - 1) * 0.17, 0.3, S.z + ST.d / 2 + 0.1);
      f.userData.baseY = 0.3;
      root.add(f);
      flamesSteam.push(f);
    }

    fireLightSteam = new THREE.PointLight(0xff8a3c, 1.0, 4.2, 2);
    fireLightSteam.position.set(S.x, 0.48, S.z + ST.d / 2 + 0.35);
    root.add(fireLightSteam);

    const tub = new THREE.Mesh(
      new THREE.CylinderGeometry(S.r * 1.03, S.r, S.h, 28, 1, true),
      MAT.wood,
    );
    tub.position.set(S.x, S.baseY + S.h / 2, S.z);
    root.add(tub);

    for (const hy of [S.baseY + 0.16, S.baseY + S.h - 0.2]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(S.r * 1.005, 0.022, 6, 32), MAT.iron);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.set(S.x, hy, S.z);
      root.add(hoop);
    }

    const bottom = new THREE.Mesh(cyl(S.r * 0.96, S.r * 0.96, 0.05, 24), MAT.wood);
    bottom.position.set(S.x, S.baseY, S.z);
    root.add(bottom);

    root.add(steamerRice);

    // 甑盖靠在灶边
    const lid = new THREE.Mesh(cyl(S.r * 0.99, S.r * 0.99, 0.06, 24), MAT.woodDark);
    lid.position.set(S.x - 0.95, 0.52, S.z + 0.1);
    lid.rotation.z = 1.15;
    root.add(lid);
  }

  /* ================= 糖化缸 ================= */

  const V = L.vat;
  let mashLiquid;
  let quiltG;
  let stirG;
  let maltAddG;
  {
    const vatG = new THREE.Group();
    vatG.position.set(V.x, 0, V.z);
    root.add(vatG);

    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(V.r, V.r * 0.82, V.h, 28, 1, true),
      MAT.clay,
    );
    body.position.y = V.h / 2;
    vatG.add(body);
    const bottom = new THREE.Mesh(cyl(V.r * 0.82, V.r * 0.82, 0.04, 28), MAT.clay);
    bottom.position.y = 0.02;
    vatG.add(bottom);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(V.r, 0.03, 6, 32), MAT.clayDark);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = V.h;
    vatG.add(rim);

    mashLiquid = new THREE.Mesh(cyl(V.r * 0.86, V.r * 0.86, 0.02, 28), MAT.mash);
    mashLiquid.position.y = V.h - 0.11;
    vatG.add(mashLiquid);

    // 保温用的围布（可视作草包/布套），由「保温」开关控制显隐
    quiltG = new THREE.Group();
    const quilt = new THREE.Mesh(
      new THREE.CylinderGeometry(V.r + 0.04, V.r * 0.9, V.h * 0.55, 28, 1, true),
      MAT.clothDark,
    );
    quilt.position.y = V.h * 0.54;
    quiltG.add(quilt);
    for (const qy of [V.h * 0.42, V.h * 0.72]) {
      const tie = new THREE.Mesh(new THREE.TorusGeometry(V.r + 0.055, 0.018, 5, 28), MAT.rope);
      tie.rotation.x = Math.PI / 2;
      tie.position.y = qy;
      quiltG.add(tie);
    }
    vatG.add(quiltG);

    // 搅拌桨：绕缸心旋转，由 sim.theta 驱动
    stirG = new THREE.Group();
    const handle = new THREE.Mesh(cyl(0.022, 0.026, 1.1, 8), MAT.wood);
    handle.position.set(0.2, V.h + 0.3, 0);
    stirG.add(handle);
    const blade = new THREE.Mesh(box(0.22, 0.3, 0.06), MAT.woodDark);
    blade.position.set(0.2, 0.32, 0);
    stirG.add(blade);
    const cross = new THREE.Mesh(box(0.36, 0.045, 0.05), MAT.woodDark);
    cross.position.set(0.2, V.h + 0.82, 0);
    stirG.add(cross);
    stirG.position.set(V.x, 0, V.z);
    root.add(stirG);

    // 放在缸沿上的麦芽小匾（加麦芽时出现）
    maltAddG = new THREE.Group();
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.11, 16), MAT.basket);
    bowl.position.y = V.h + 0.06;
    maltAddG.add(bowl);
    const addFill = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.035, 16), MAT.sprout);
    addFill.position.y = V.h + 0.125;
    maltAddG.add(addFill);
    maltAddG.position.set(V.x + 0.47, 0, V.z + 0.34);
    root.add(maltAddG);
  }

  /* ================= 过滤与压榨 ================= */

  const F = L.filter;
  let filterBag;
  {
    const frame = new THREE.Group();
    frame.position.set(F.x, 0, F.z);
    root.add(frame);

    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(box(0.11, F.postH, 0.11), MAT.woodDark);
      post.position.set(sx * F.frameW / 2, F.postH / 2, 0);
      frame.add(post);
    }
    const topBeam = new THREE.Mesh(box(F.frameW + 0.16, 0.1, 0.13), MAT.woodDark);
    topBeam.position.set(0, F.postH, 0);
    frame.add(topBeam);
    for (const sz of [-1, 1]) {
      const side = new THREE.Mesh(box(F.frameW, 0.06, 0.08), MAT.wood);
      side.position.set(0, 0.36, sz * F.frameD * 0.34);
      frame.add(side);
    }

    // 木螺杆与压板：压在滤袋上方，袋口用两根绳吊在架子上
    const screw = new THREE.Mesh(cyl(0.035, 0.04, 0.36, 10), MAT.woodDark);
    screw.position.set(0, 1.4, 0);
    frame.add(screw);
    const pressPlate = new THREE.Mesh(cyl(0.3, 0.3, 0.05, 22), MAT.wood);
    pressPlate.position.set(0, 1.28, 0);
    frame.add(pressPlate);
    const screwHandle = new THREE.Mesh(cyl(0.018, 0.018, 0.42, 8), MAT.woodDark);
    screwHandle.rotation.z = Math.PI / 2;
    screwHandle.position.set(0, 1.56, 0);
    frame.add(screwHandle);
    for (const sx of [-1, 1]) {
      const rope = new THREE.Mesh(cyl(0.014, 0.014, 1, 6), MAT.rope);
      setBar(rope,
        new THREE.Vector3(sx * 0.3, 1.44, 0),
        new THREE.Vector3(sx * 0.17, 1.14, 0));
      frame.add(rope);
    }

    // 滤袋
    filterBag = new THREE.Mesh(
      new THREE.SphereGeometry(F.bagR, 18, 12),
      MAT.cloth,
    );
    filterBag.position.set(0, F.bagY, 0);
    filterBag.scale.set(1, 0.9, 0.85);
    frame.add(filterBag);

    // 扎口绳
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.016, 5, 22), MAT.rope);
    tie.rotation.x = Math.PI / 2;
    tie.position.set(0, F.bagY + F.bagH * 0.45, 0);
    frame.add(tie);

    // 接糖液的缸
    const J = F.jar;
    const jarG = new THREE.Group();
    jarG.position.set(J.x, 0, J.z);
    root.add(jarG);
    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(J.r, J.r * 0.8, J.h, 24, 1, true),
      MAT.clayDark,
    );
    jar.position.y = J.h / 2;
    jarG.add(jar);
    const jarBottom = new THREE.Mesh(cyl(J.r * 0.8, J.r * 0.8, 0.04, 24), MAT.clayDark);
    jarBottom.position.y = 0.02;
    jarG.add(jarBottom);
    const jarRim = new THREE.Mesh(new THREE.TorusGeometry(J.r, 0.025, 6, 28), MAT.clayDark);
    jarRim.rotation.x = Math.PI / 2;
    jarRim.position.y = J.h;
    jarG.add(jarRim);
    const jarFill = new THREE.Mesh(cyl(J.r * 0.84, J.r * 0.84, 0.02, 22), MAT.syrup);
    jarFill.position.y = J.h - 0.14;
    jarG.add(jarFill);
  }

  /* ================= 熬糖锅 ================= */

  const B = L.boil;
  const flamesBoil = [];
  let fireLightBoil;
  let boilLiquid;
  {
    addBox(B.stoveW, B.stoveH, B.stoveD, MAT.stone, B.x, B.stoveH / 2, B.z);
    addBox(B.stoveW + 0.12, 0.08, B.stoveD + 0.12, MAT.stoneDark, B.x, B.stoveH + 0.04, B.z);

    addBox(0.62, 0.26, 0.04, MAT.char, B.x, 0.28, B.z + B.stoveD / 2 + 0.02);
    addBox(0.5, 0.1, 0.04, MAT.ember, B.x, 0.25, B.z + B.stoveD / 2 + 0.06);
    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.27, 6), MAT.fire);
      f.position.set(B.x + (i - 1) * 0.2, 0.32, B.z + B.stoveD / 2 + 0.1);
      f.userData.baseY = 0.32;
      root.add(f);
      flamesBoil.push(f);
    }
    fireLightBoil = new THREE.PointLight(0xff8a3c, 1.15, 5.2, 2);
    fireLightBoil.position.set(B.x, 0.55, B.z + B.stoveD / 2 + 0.4);
    root.add(fireLightBoil);

    const pan = new THREE.Mesh(
      new THREE.CylinderGeometry(B.potR, B.potR * 0.72, B.potH, 30, 1, true),
      MAT.iron,
    );
    pan.position.set(B.x, B.potTopY - B.potH / 2, B.z);
    root.add(pan);
    const panBottom = new THREE.Mesh(cyl(B.potR * 0.72, B.potR * 0.72, 0.035, 26), MAT.iron);
    panBottom.position.set(B.x, B.potTopY - B.potH + 0.017, B.z);
    root.add(panBottom);
    const panRim = new THREE.Mesh(new THREE.TorusGeometry(B.potR, 0.028, 6, 34), MAT.iron);
    panRim.rotation.x = Math.PI / 2;
    panRim.position.set(B.x, B.potTopY, B.z);
    root.add(panRim);

    boilLiquid = new THREE.Mesh(cyl(B.potR * 0.9, B.potR * 0.9, 0.02, 26), MAT.syrup);
    boilLiquid.position.set(B.x, B.potTopY - 0.08, B.z);
    root.add(boilLiquid);

    // 撇沫/搅糖的木勺
    const ladle = new THREE.Group();
    const handle = new THREE.Mesh(cyl(0.018, 0.022, 0.95, 8), MAT.wood);
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), MAT.woodDark);
    bowl.scale.set(1, 0.55, 1);
    handle.position.set(0.22, 0.95, 0);
    bowl.position.set(0.22, 0.45, 0);
    ladle.add(handle, bowl);
    ladle.position.set(B.x - 0.3, B.potTopY - 0.32, B.z + 0.3);
    ladle.rotation.z = 0.22;
    root.add(ladle);

    // 灶边的柴
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(cyl(0.065, 0.075, 0.75, 8), MAT.woodDark);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = 0.3 * i;
      log.position.set(B.x + 1.2, 0.08 + i * 0.1, B.z - 0.55);
      root.add(log);
    }
  }

  /* ================= 饴糖与拉糖 ================= */

  const FI = L.finish;
  let productFill;
  let pullPeg;
  let pullStrands = [];
  {
    // 长桌
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(0.09, FI.tableH, 0.09, MAT.woodDark,
          FI.x + sx * (FI.tableW / 2 - 0.12), FI.tableH / 2,
          FI.z + sz * (FI.tableD / 2 - 0.12));
      }
    }
    addBox(FI.tableW, 0.08, FI.tableD, MAT.wood, FI.x, FI.tableH + 0.04, FI.z);
    addBox(FI.tableW - 0.1, 0.025, FI.tableD - 0.1, MAT.mat, FI.x, FI.tableH + 0.093, FI.z);

    // 盛饴糖的浅盘
    const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.58, 0.06, 26), MAT.bamboo);
    tray.position.set(FI.x + 0.25, FI.tableH + 0.13, FI.z + 0.18);
    root.add(tray);
    const trayFill = new THREE.Mesh(cyl(0.56, 0.56, 0.02, 24), MAT.syrup);
    trayFill.position.set(FI.x + 0.25, FI.tableH + 0.17, FI.z + 0.18);
    root.add(trayFill);

    // 成品堆：随日产饴糖缩放
    const pileGeo = new THREE.ConeGeometry(0.32, 0.28, 18);
    pileGeo.translate(0, 0.14, 0);
    productFill = new THREE.Mesh(pileGeo, MAT.syrup);
    productFill.position.set(FI.x - 0.38, FI.tableH + 0.11, FI.z + 0.12);
    root.add(productFill);

    // 两只糖罐
    for (const [jx, jz] of [[FI.x + 0.92, FI.z - 0.28], [FI.x - 0.85, FI.z - 0.28]]) {
      const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.15, 0.34, 18, 1, true), MAT.clayDark);
      jar.position.set(jx, FI.tableH + 0.25, jz);
      root.add(jar);
      const fill = new THREE.Mesh(cyl(0.16, 0.16, 0.02, 16), MAT.syrup);
      fill.position.set(jx, FI.tableH + 0.38, jz);
      root.add(fill);
    }

    // 拉糖钩架
    addBox(0.1, 1.8, 0.1, MAT.woodDark, FI.hookX - 0.42, 0.9, FI.hookZ - 0.18);
    addBox(0.55, 0.08, 0.08, MAT.woodDark, FI.hookX - 0.17, 1.79, FI.hookZ - 0.18);
    const hook = new THREE.Mesh(
      new THREE.TorusGeometry(0.075, 0.014, 6, 16, Math.PI * 1.45),
      MAT.iron,
    );
    hook.position.set(FI.hookX + 0.08, 1.66, FI.hookZ - 0.18);
    hook.rotation.y = Math.PI / 2;
    root.add(hook);

    // 一窝丝：从钩子垂下的几缕糖丝
    for (let i = 0; i < 5; i++) {
      const strand = new THREE.Mesh(cyl(0.008, 0.012, 1, 6), MAT.syrup);
      const top = new THREE.Vector3(
        FI.hookX + 0.08 + (i - 2) * 0.016,
        1.6,
        FI.hookZ - 0.18 + (i - 2) * 0.012,
      );
      const bot = new THREE.Vector3(
        FI.hookX + 0.08 + (i - 2) * 0.03,
        0.98,
        FI.hookZ - 0.18 + (i - 2) * 0.025,
      );
      setBar(strand, top, bot);
      root.add(strand);
      pullStrands.push({ mesh: strand, x: top.x, z: top.z });
    }
    pullPeg = new THREE.Mesh(cyl(0.05, 0.05, 0.3, 10), MAT.woodDark);
    pullPeg.rotation.z = Math.PI / 2;
    pullPeg.position.set(FI.hookX + 0.08, 0.95, FI.hookZ - 0.18);
    root.add(pullPeg);
  }

  /* ================= 人物 ================= */

  function addWorker(x, z, ry) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    root.add(g);

    for (const sz of [-0.09, 0.09]) {
      const leg = new THREE.Mesh(cyl(0.055, 0.05, 0.55, 8), MAT.worker);
      leg.position.set(0, 0.28, sz);
      g.add(leg);
    }
    const body = new THREE.Mesh(cyl(0.15, 0.18, 0.55, 10), MAT.worker);
    body.position.set(0, 0.9, 0);
    g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), MAT.skin);
    head.position.set(0, 1.31, 0);
    g.add(head);
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.12, 12), MAT.hat);
    hat.position.set(0, 1.43, 0);
    g.add(hat);
    for (const sz of [-0.14, 0.14]) {
      const arm = new THREE.Mesh(cyl(0.035, 0.04, 1, 6), MAT.worker);
      setBar(arm, new THREE.Vector3(0.04, 1.1, sz), new THREE.Vector3(0.38, 1.22, sz * 0.4));
      g.add(arm);
    }
    return g;
  }

  addWorker(V.x - 0.72, V.z + 0.95, -2.2);   // 糖化缸边搅拌
  addWorker(FI.x + 0.35, FI.z + 0.85, -2.7); // 桌边拉糖
  addWorker(B.x + 0.9, B.z + 0.98, -2.5);    // 灶边看火

  /* ================= 环境：石块、草、粮袋 ================= */

  {
    const rnd = seeded(2024);
    const rockGeo = new THREE.IcosahedronGeometry(0.2, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, MAT.stoneDark, 34);
    const grassGeo = new THREE.ConeGeometry(0.045, 0.27, 4);
    const grass = new THREE.InstancedMesh(grassGeo, MAT.sprout, 70);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < 34; i++) {
      let x, z;
      do {
        x = -8 + rnd() * 17;
        z = -4.2 + rnd() * 8.4;
      } while (x > -6.4 && x < 6.4 && z > -1.7 && z < 1.9);
      const s = 0.35 + rnd() * 0.8;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3);
      q.setFromEuler(e);
      v.set(x, s * 0.07, z);
      sc.set(s, s * (0.5 + rnd() * 0.5), s);
      m4.compose(v, q, sc);
      rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    root.add(rocks);

    for (let i = 0; i < 70; i++) {
      let x, z;
      do {
        x = -8 + rnd() * 17;
        z = -4.2 + rnd() * 8.4;
      } while (x > -7.4 && x < 6.4 && z > -1.7 && z < 1.9);
      m4.makeTranslation(x, 0.14, z);
      grass.setMatrixAt(i, m4);
    }
    grass.instanceMatrix.needsUpdate = true;
    root.add(grass);

    for (const [x, z, s] of [[-6.25, -0.95, 0.55], [-6.05, -0.55, 0.45], [6.15, -0.75, 0.5]]) {
      const sack = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 9), MAT.cloth);
      sack.position.set(x, 0.27, z);
      sack.scale.set(s * 1.6, s * 1.25, s * 1.45);
      root.add(sack);
    }
  }

  /* ================= 粒子：蒸汽、糖液滴 ================= */

  const steamSteamer = [];
  const steamVat = [];
  const steamPot = [];
  {
    const geo = new THREE.SphereGeometry(0.13, 8, 6);
    const rnd = seeded(311);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(geo, MAT.steam);
      m.userData = {
        phase: i / 14,
        baseX: S.x + (rnd() - 0.5) * 0.3,
        baseZ: S.z + (rnd() - 0.5) * 0.26,
        y0: S.baseY + S.h + 0.08,
      };
      m.position.set(m.userData.baseX, m.userData.y0, m.userData.baseZ);
      root.add(m);
      steamSteamer.push(m);
    }
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(geo, MAT.steam);
      m.userData = {
        phase: i / 10,
        baseX: V.x + (rnd() - 0.5) * V.r * 0.9,
        baseZ: V.z + (rnd() - 0.5) * V.r * 0.9,
        y0: V.h + 0.05,
      };
      m.position.set(m.userData.baseX, m.userData.y0, m.userData.baseZ);
      root.add(m);
      steamVat.push(m);
    }
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(geo, MAT.steam);
      m.userData = {
        phase: i / 16,
        baseX: B.x + (rnd() - 0.5) * B.potR * 1.1,
        baseZ: B.z + (rnd() - 0.5) * B.potR * 1.1,
        y0: B.potTopY + 0.06,
      };
      m.position.set(m.userData.baseX, m.userData.y0, m.userData.baseZ);
      root.add(m);
      steamPot.push(m);
    }
  }

  const syrupDrops = [];
  {
    const geo = new THREE.SphereGeometry(0.022, 7, 5);
    const rnd = seeded(418);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(geo, MAT.drop);
      m.userData = {
        phase: i / 6,
        x: F.x + (rnd() - 0.5) * 0.06,
        z: F.jar.z + (rnd() - 0.5) * 0.06,
        y0: F.bagY - F.bagR * 0.9,
        y1: F.jar.h - 0.16,
      };
      m.position.set(m.userData.x, m.userData.y0, m.userData.z);
      root.add(m);
      syrupDrops.push(m);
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
  addHotspot('malt', M.x, 0.9, M.z);
  addHotspot('rice', R.x, R.h + 0.32, R.z);
  addHotspot('steamer', S.x, S.baseY + S.h + 0.2, S.z);
  addHotspot('vat', V.x, V.h + 0.42, V.z);
  addHotspot('filter', F.x, F.postH + 0.26, F.z);
  addHotspot('pot', B.x, B.potTopY + 0.42, B.z);
  addHotspot('syrup', FI.x, FI.tableH + 0.55, FI.z + 0.25);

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

  const skipShadow = new Set([
    MAT.hotspot, MAT.steam, MAT.drop, MAT.fire, MAT.ember,
  ]);
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (skipShadow.has(o.material)) return;
    o.castShadow = !o.material.transparent;
    o.receiveShadow = true;
  });
  ground.castShadow = false;

  /* ================= 每帧更新 ================= */

  function updateSteam(list, time, speed, rise, intensity) {
    for (const m of list) {
      const t = (time * speed + m.userData.phase) % 1;
      m.visible = intensity > 0.02;
      if (!m.visible) continue;
      m.position.set(
        m.userData.baseX + Math.sin(t * 7 + m.userData.phase * 20) * 0.14,
        m.userData.y0 + t * rise,
        m.userData.baseZ + Math.cos(t * 5 + m.userData.phase * 14) * 0.11,
      );
      const s = (0.5 + t * 1.1) * intensity;
      m.scale.set(s, s, s);
    }
  }

  function update(dt, d) {
    const time = sim.time;
    const theta = sim.theta;
    const warmOn = !!sim.p.warm;
    const maltOn = !!sim.p.malt;
    const riceUsed = d && Number.isFinite(d.riceUsed) ? d.riceUsed : 0;
    const syrupOut = d && Number.isFinite(d.syrupOut) ? d.syrupOut : 0;
    const sacch = clamp((d && d.sacchRate) || 0, 0, 1);
    const white = clamp((d && d.whiteness) || 0, 0, 1);
    const boilHeat = clamp(((d && d.boilTemp) || sim.p.boilTemp) / 130, 0.2, 1);
    const hasRice = riceUsed > 1e-6;

    // 保温布与加麦芽小匾
    quiltG.visible = warmOn;
    maltAddG.visible = maltOn;

    // 搅拌桨
    stirG.rotation.y = theta;
    // 拉糖：糖丝下端随钩上下
    const pullY = 0.95 + 0.07 * Math.sin(theta * 2) + 0.04 * Math.sin(time * 1.7);
    pullPeg.position.y = pullY;
    for (const s of pullStrands) {
      const top = new THREE.Vector3(s.x, 1.6, s.z);
      const bot = new THREE.Vector3(s.x, pullY, s.z);
      setBar(s.mesh, top, bot);
    }

    // 灶火
    fireLightSteam.intensity = 0.7 + 0.2 * Math.sin(time * 7.3) + 0.1 * Math.sin(time * 11.7);
    fireLightBoil.intensity = (0.65 + 0.28 * Math.sin(time * 8.1) + 0.14 * Math.sin(time * 13.4)) * boilHeat;
    for (const set of [flamesSteam, flamesBoil]) {
      for (let i = 0; i < set.length; i++) {
        const f = set[i];
        const k = 0.76 + 0.34 * Math.abs(Math.sin(time * 5.6 + i * 1.7));
        f.scale.y = k * (0.8 + 0.35 * boilHeat);
        f.position.y = f.userData.baseY + 0.025 * Math.sin(time * 7 + i);
      }
    }

    // 蒸汽
    updateSteam(steamSteamer, time, 0.2, 1.4, hasRice ? 1 : 0);
    updateSteam(steamVat, time, 0.17, 1.1, warmOn && hasRice && sacch > 0.02 ? 1 : 0);
    updateSteam(steamPot, time, 0.23, 1.5, syrupOut > 0.02 ? 1 : 0);
    MAT.steam.opacity = 0.14;

    // 糖液滴
    for (const m of syrupDrops) {
      m.visible = syrupOut > 0.02;
      if (!m.visible) continue;
      const t = (time * 1.2 + m.userData.phase) % 1;
      m.position.set(
        m.userData.x,
        m.userData.y0 - t * (m.userData.y0 - m.userData.y1),
        m.userData.z,
      );
    }

    // 糖化液颜色：米色 → 琥珀，随糖化率
    MAT.mash.color.copy(MASH_PALE).lerp(MASH_AMBER, sacch * 0.85);

    // 熬糖液与成品颜色：白度高 → 浅金，焦化/温度高 → 深琥珀
    const k = clamp(white, 0, 1);
    MAT.syrup.color.copy(SYRUP_DARK).lerp(SYRUP_LIGHT, k);
    MAT.sugar.color.copy(SYRUP_DARK).lerp(SYRUP_LIGHT, k);

    // 成品堆随日产饴糖缩放
    productFill.visible = syrupOut > 0.05;
    if (productFill.visible) {
      const s = clamp(Math.cbrt(syrupOut / 30), 0.2, 1.25);
      productFill.scale.setScalar(s);
    }

    // 甑里的米也随有空/无米
    steamerRice.visible = hasRice;
  }

  /* ================= 返回 ================= */

  function onParam(id) {
    if (id === 'warm') quiltG.visible = !!sim.p.warm;
    if (id === 'malt') maltAddG.visible = !!sim.p.malt;
  }

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam,
  };
}
