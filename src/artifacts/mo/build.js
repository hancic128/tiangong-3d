/**
 * 墨三维场景
 *
 * 坐标：X 自左向右为工序方向（取烟 → 和胶 → 杵捣 → 成型 → 晾干），
 * Y 向上，Z 为横向；烟房在左端，晾墨架在右端。
 *
 * 几何自洽：烟房长度、拱高、烟位、胶缸、石臼、墨模、晾架的位置与尺寸
 * 都来自 CONST.layout。杵、压板、搅拌与火焰由 sim.theta / sim.time 驱动。
 * 粒子：烟（Points，沿烟笼由头到尾）、墨尘（Points，杵与模周围）、
 * 水滴（Points，竹笕滴入胶缸）。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture,
  box, cyl, makeCanvas,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const Y_AXIS = new THREE.Vector3(0, 1, 0);

/** 把高度为 1 的杆件摆到两点之间。 */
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

/** 烟房土砖（程序化）。 */
function brickTexture() {
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  g.fillStyle = '#8d7a67';
  g.fillRect(0, 0, 256, 256);
  const rowH = 32;
  const brickW = 64;
  for (let r = 0; r < 8; r++) {
    const y = r * rowH;
    const off = (r % 2) * (brickW / 2);
    for (let col = -1; col < 5; col++) {
      const x = col * brickW + off;
      const v = 0.82 + ((r * 7 + col * 13) % 11) / 55;
      g.fillStyle = `rgb(${Math.round(154 * v)},${Math.round(118 * v)},${Math.round(92 * v)})`;
      g.fillRect(x + 2, y + 2, brickW - 4, rowH - 4);
    }
  }
  g.strokeStyle = '#c4b19b';
  g.lineWidth = 2;
  for (let r = 0; r <= 8; r++) {
    g.beginPath();
    g.moveTo(0, r * rowH);
    g.lineTo(256, r * rowH);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 圆形点粒子贴图。 */
function dotTexture() {
  const c = makeCanvas(64);
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.75)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const L = CONST.layout;
  const rnd = seeded(1637);

  /* ================= 材质 ================= */

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texBamboo = woodTexture('#b89a52', '#8a7038');
  const texStone = stoneTexture();
  const texStoneDark = stoneTexture('#77726a', '#4c4842');
  const texCover = woodTexture('#9c8f76', '#6f6452');
  const texBrick = brickTexture();
  const texGround = groundTexture();
  const texDot = dotTexture();

  const MAT = {
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    bamboo: new THREE.MeshStandardMaterial({ map: texBamboo, roughness: 0.8, metalness: 0.02 }),
    cover: new THREE.MeshStandardMaterial({ map: texCover, roughness: 0.96, metalness: 0.0, side: THREE.DoubleSide }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.94, metalness: 0 }),
    stoneSide: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.94, metalness: 0, side: THREE.DoubleSide }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStoneDark, roughness: 0.95, metalness: 0 }),
    brick: new THREE.MeshStandardMaterial({ map: texBrick, roughness: 0.95, metalness: 0 }),
    clay: new THREE.MeshStandardMaterial({ color: 0x6d4a36, roughness: 0.82, metalness: 0.02, side: THREE.DoubleSide }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.55, metalness: 0.75 }),
    ink: new THREE.MeshStandardMaterial({ color: 0x1b1714, roughness: 0.62, metalness: 0.12 }),
    inkWet: new THREE.MeshStandardMaterial({ color: 0x141210, roughness: 0.24, metalness: 0.22 }),
    glueLiquid: new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.18, metalness: 0.05, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
    water: new THREE.MeshStandardMaterial({ color: 0x7fa9b0, roughness: 0.16, transparent: true, opacity: 0.8, side: THREE.DoubleSide }),
    glueBlock: new THREE.MeshStandardMaterial({ color: 0x9a6a32, roughness: 0.5, metalness: 0.02 }),
    fire: new THREE.MeshBasicMaterial({ color: 0xff7a2a }),
    ember: new THREE.MeshBasicMaterial({ color: 0xffb04a }),
    soot: new THREE.MeshStandardMaterial({ color: 0x181512, roughness: 1 }),
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1.0 }),
    rock: new THREE.MeshStandardMaterial({ map: texStone, color: 0x9b9488, roughness: 0.98 }),
    pine: new THREE.MeshStandardMaterial({ color: 0x3f5a35, roughness: 1 }),
    hotspot: new THREE.MeshBasicMaterial({ color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false }),
  };

  const clipMats = [];
  const reg = (m) => { if (m && !clipMats.includes(m)) clipMats.push(m); return m; };
  for (const k of [
    'wood', 'woodDark', 'bamboo', 'cover', 'stone', 'stoneSide', 'stoneDark',
    'brick', 'clay', 'iron', 'ink', 'inkWet', 'glueLiquid', 'water',
    'glueBlock', 'fire', 'ember', 'soot', 'pine',
  ]) reg(MAT[k]);

  /* ================= 地面 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 26), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  root.add(ground);

  /* ================= 后景竹篱 ================= */

  {
    const postGeo = new THREE.CylinderGeometry(0.035, 0.045, 1, 5);
    const fence = new THREE.InstancedMesh(postGeo, MAT.bamboo, 40);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 40; i++) {
      const x = -8.0 + i * 0.4;
      m4.makeTranslation(x, 0.45, -2.35);
      fence.setMatrixAt(i, m4);
    }
    fence.instanceMatrix.needsUpdate = true;
    fence.castShadow = true;
    root.add(fence);
    for (const y of [0.45, 0.78]) {
      const rail = new THREE.Mesh(box(16, 0.05, 0.05), MAT.bamboo);
      rail.position.set(0, y, -2.35);
      root.add(rail);
    }
  }

  /* ================= 松树（插图右幅「取流松液」） ================= */

  {
    const tree = new THREE.Group();
    tree.position.set(-8.35, 0, -1.25);
    const trunk = new THREE.Mesh(cyl(0.13, 0.19, 3.4, 8), MAT.woodDark);
    trunk.position.y = 1.7;
    trunk.castShadow = true;
    tree.add(trunk);

    // 树根凿孔、松脂流下的示意
    const notch = new THREE.Mesh(box(0.08, 0.5, 0.04), MAT.glueBlock);
    notch.position.set(0.13, 1.0, 0.13);
    tree.add(notch);
    const cup = new THREE.Mesh(cyl(0.09, 0.06, 0.14, 10), MAT.clay);
    cup.position.set(0.24, 0.08, 0.2);
    tree.add(cup);

    const branchEnds = [
      [0.9, 2.5, 0.3], [-0.9, 2.75, -0.2], [0.7, 3.0, -0.4], [-0.6, 2.25, 0.45],
    ];
    for (const [bx, by, bz] of branchEnds) {
      const br = new THREE.Mesh(cyl(0.04, 0.06, 1, 6), MAT.woodDark);
      setBar(br, new THREE.Vector3(0, by - 0.15, 0), new THREE.Vector3(bx, by, bz));
      br.castShadow = true;
      tree.add(br);
      for (let k = 0; k < 2; k++) {
        const needle = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.75, 6), MAT.pine);
        needle.position.set(bx + (k ? 0.16 : -0.12), by + 0.15, bz + (k ? -0.12 : 0.1));
        needle.rotation.z = (k ? -1 : 1) * 0.28;
        tree.add(needle);
      }
    }
    root.add(tree);
  }

  /* ================= 取烟：松枝 / 桐油灯 + 烟笼 ================= */

  const S = L.smoke;
  const headX = S.x - S.length / 2;
  const tailX = S.x + S.length / 2;

  const smokeBase = new THREE.Mesh(box(S.length, S.baseH, S.width), MAT.brick);
  smokeBase.position.set(S.x, S.baseH / 2, S.z);
  smokeBase.castShadow = true;
  smokeBase.receiveShadow = true;
  root.add(smokeBase);

  const archR = S.width / 2;
  const smokeShell = new THREE.Mesh(
    new THREE.CylinderGeometry(archR, archR, S.length, 18, 1, true, 0, Math.PI),
    MAT.cover,
  );
  smokeShell.rotation.z = Math.PI / 2;
  smokeShell.position.set(S.x, S.baseH, S.z);
  smokeShell.castShadow = true;
  smokeShell.receiveShadow = true;
  root.add(smokeShell);

  for (let i = 0; i < 5; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(archR, 0.026, 6, 18, Math.PI), MAT.woodDark);
    rib.rotation.y = Math.PI / 2;
    rib.position.set(headX + 0.35 + i * ((S.length - 0.7) / 4), S.baseH, S.z);
    root.add(rib);
  }

  for (const dx of [-0.72, 0.18, 0.86]) {
    const vent = new THREE.Mesh(cyl(0.07, 0.085, 0.24, 10), MAT.bamboo);
    vent.position.set(S.x + dx, S.baseH + archR + 0.08, S.z);
    root.add(vent);
  }

  // 松枝火堆
  const pineGroup = new THREE.Group();
  pineGroup.position.set(S.x, 0, S.z);
  root.add(pineGroup);
  {
    for (let i = 0; i < 5; i++) {
      const log = new THREE.Mesh(cyl(0.042, 0.05, 0.72, 7), MAT.woodDark);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = (i - 2) * 0.22;
      log.position.set(S.fireX - S.x + (i - 2) * 0.05, S.baseH + 0.06 + (i % 2) * 0.06, (i - 2) * 0.1);
      log.castShadow = true;
      pineGroup.add(log);
    }
    for (let i = 0; i < 3; i++) {
      const ember = new THREE.Mesh(cyl(0.035, 0.045, 0.06, 6), MAT.ember);
      ember.position.set(S.fireX - S.x, S.baseH + 0.04, (i - 1) * 0.14);
      pineGroup.add(ember);
    }
  }

  // 桐油灯（原文：一人供事灯盏二百副）
  const oilGroup = new THREE.Group();
  oilGroup.position.set(S.x, 0, S.z);
  root.add(oilGroup);
  const lampStart = headX + 0.5 - S.x;
  {
    for (let i = 0; i < 4; i++) {
      const lx = lampStart + i * 0.36;
      const bowl = new THREE.Mesh(cyl(0.14, 0.1, 0.07, 14), MAT.clay);
      bowl.position.set(lx, S.baseH + 0.04, 0);
      bowl.castShadow = true;
      oilGroup.add(bowl);
      const wick = new THREE.Mesh(cyl(0.012, 0.012, 0.1, 6), MAT.woodDark);
      wick.position.set(lx, S.baseH + 0.11, 0);
      oilGroup.add(wick);
    }
  }

  // 烟炱堆（尾节清烟）
  const sootPile = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8), MAT.soot);
  sootPile.scale.set(1.25, 0.32, 0.75);
  sootPile.position.set(tailX - 0.55, S.baseH + 0.06, S.z);
  root.add(sootPile);
  const sootPile2 = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 7), MAT.soot);
  sootPile2.scale.set(1.1, 0.3, 0.8);
  sootPile2.position.set(tailX - 1.0, S.baseH + 0.05, S.z + 0.2);
  root.add(sootPile2);

  const pineFlames = [];
  {
    for (let i = 0; i < 3; i++) {
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.28, 6), i % 2 ? MAT.ember : MAT.fire);
      flame.position.set(S.fireX - S.x + (i - 1) * 0.12, S.baseH + 0.24, (i - 1) * 0.12);
      flame.userData.base = 1;
      flame.userData.phase = rnd() * TAU;
      pineGroup.add(flame);
      pineFlames.push(flame);
    }
  }
  const oilFlames = [];
  {
    for (let i = 0; i < 4; i++) {
      const lx = lampStart + i * 0.36;
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.13, 6), MAT.fire);
      flame.position.set(lx, S.baseH + 0.2, 0);
      flame.userData.base = 1;
      flame.userData.phase = rnd() * TAU;
      oilGroup.add(flame);
      oilFlames.push(flame);
    }
  }

  /* ================= 和胶 ================= */

  const G = L.glue;
  {
    const vatPts = [
      new THREE.Vector2(0.36, 0), new THREE.Vector2(0.5, 0.05),
      new THREE.Vector2(0.62, 0.38), new THREE.Vector2(0.62, 0.66),
      new THREE.Vector2(0.56, 0.72),
    ];
    const vat = new THREE.Mesh(new THREE.LatheGeometry(vatPts, 28), MAT.clay);
    vat.position.set(G.x, 0, G.z);
    vat.castShadow = true;
    vat.receiveShadow = true;
    root.add(vat);

    const liquid = new THREE.Mesh(new THREE.CircleGeometry(0.54, 32), MAT.glueLiquid);
    liquid.rotation.x = -Math.PI / 2;
    liquid.position.set(G.x, 0.58, G.z);
    root.add(liquid);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.575, 0.04, 8, 28), MAT.clay);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(G.x, 0.72, G.z);
    root.add(rim);
  }

  const stir = new THREE.Group();
  stir.position.set(G.x, 0, G.z);
  root.add(stir);
  {
    const handle = new THREE.Mesh(cyl(0.028, 0.028, 1.05, 8), MAT.wood);
    handle.position.y = 0.68;
    handle.castShadow = true;
    stir.add(handle);
    const blade = new THREE.Mesh(box(0.35, 0.03, 0.09), MAT.woodDark);
    blade.position.y = 0.28;
    stir.add(blade);
  }

  // 熬胶的小锅与灶
  {
    const stove = new THREE.Mesh(box(0.4, 0.26, 0.4), MAT.brick);
    stove.position.set(G.potX, 0.13, G.potZ);
    stove.castShadow = true;
    root.add(stove);
    const pot = new THREE.Mesh(cyl(0.24, 0.19, 0.28, 16), MAT.clay);
    pot.position.set(G.potX, 0.4, G.potZ);
    pot.castShadow = true;
    root.add(pot);
    const potLiquid = new THREE.Mesh(new THREE.CircleGeometry(0.19, 20), MAT.glueLiquid);
    potLiquid.rotation.x = -Math.PI / 2;
    potLiquid.position.set(G.potX, 0.545, G.potZ);
    root.add(potLiquid);
    const potFire = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.18, 6), MAT.fire);
    potFire.position.set(G.potX, 0.3, G.potZ + 0.22);
    root.add(potFire);
  }

  // 胶块（皮胶 / 骨胶）
  {
    const tray = new THREE.Mesh(box(0.62, 0.035, 0.34), MAT.woodDark);
    tray.position.set(-1.55, 0.02, -0.42);
    root.add(tray);
    const blocks = [
      [-1.72, 0.07, -0.48, 0.2], [-1.54, 0.07, -0.38, -0.15],
      [-1.36, 0.07, -0.47, 0.32], [-1.48, 0.13, -0.46, 0.1],
    ];
    for (const [x, y, z, rot] of blocks) {
      const b = new THREE.Mesh(box(0.14, 0.07, 0.18), MAT.glueBlock);
      b.position.set(x, y, z);
      b.rotation.y = rot;
      b.castShadow = true;
      root.add(b);
    }
  }

  // 竹笕：把水引到胶缸上方
  const waterTip = new THREE.Vector3(G.x - 0.3, 1.38, G.z + 0.05);
  {
    const post = new THREE.Mesh(cyl(0.045, 0.055, 1.62, 8), MAT.bamboo);
    post.position.set(G.x - 0.65, 0.81, G.z + 0.05);
    post.castShadow = true;
    root.add(post);
    const pipe = new THREE.Mesh(cyl(0.045, 0.05, 1, 8), MAT.bamboo);
    setBar(pipe, new THREE.Vector3(G.x - 0.65, 1.56, G.z + 0.05), waterTip);
    root.add(pipe);
  }

  /* ================= 石臼与杵 ================= */

  const M = L.mortar;
  {
    const base = new THREE.Mesh(cyl(0.68, 0.72, 0.08, 20), MAT.stoneDark);
    base.position.set(M.x, 0.04, M.z);
    base.castShadow = true;
    base.receiveShadow = true;
    root.add(base);

    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(M.r, M.r * 0.8, M.h, 24, 1, true),
      MAT.stoneSide,
    );
    bowl.position.set(M.x, 0.33, M.z);
    bowl.castShadow = true;
    bowl.receiveShadow = true;
    root.add(bowl);

    const bottom = new THREE.Mesh(cyl(M.r * 0.8, M.r * 0.8, 0.06, 20), MAT.stoneDark);
    bottom.position.set(M.x, 0.11, M.z);
    root.add(bottom);

    const ink = new THREE.Mesh(cyl(M.r * 0.8, M.r * 0.8, 0.04, 24), MAT.inkWet);
    ink.position.set(M.x, 0.46, M.z);
    root.add(ink);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(M.r, 0.045, 8, 28), MAT.stone);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(M.x, M.h, M.z);
    root.add(rim);
  }

  const pestle = new THREE.Group();
  root.add(pestle);
  {
    const shaft = new THREE.Mesh(cyl(0.07, 0.075, 1.2, 12), MAT.wood);
    shaft.position.y = 0.75;
    shaft.castShadow = true;
    pestle.add(shaft);
    const head = new THREE.Mesh(cyl(0.105, 0.12, 0.26, 16), MAT.stoneDark);
    head.position.y = 0.13;
    head.castShadow = true;
    pestle.add(head);
  }
  pestle.position.set(M.x, M.pestleY, M.z);

  /* ================= 墨模与压板 ================= */

  const MO = L.mold;
  let pressPlate;
  {
    const table = new THREE.Mesh(box(1.9, 0.07, 1.0), MAT.wood);
    table.position.set(MO.x, 0.685, MO.z);
    table.castShadow = true;
    table.receiveShadow = true;
    root.add(table);
    for (const dx of [-0.65, 0.65]) {
      const leg = new THREE.Mesh(box(0.16, 0.65, 0.85), MAT.woodDark);
      leg.position.set(MO.x + dx, 0.325, MO.z);
      leg.castShadow = true;
      root.add(leg);
    }

    const moldBase = new THREE.Mesh(box(MO.w, 0.09, MO.d), MAT.woodDark);
    moldBase.position.set(MO.x, 0.765, MO.z);
    moldBase.castShadow = true;
    root.add(moldBase);
    for (const dz of [-0.28, 0.28]) {
      const rail = new THREE.Mesh(box(MO.w, 0.06, 0.06), MAT.wood);
      rail.position.set(MO.x, 0.84, MO.z + dz);
      root.add(rail);
    }
    for (const dx of [-0.495, 0.495]) {
      const rail = new THREE.Mesh(box(0.06, 0.06, MO.d), MAT.wood);
      rail.position.set(MO.x + dx, 0.84, MO.z);
      root.add(rail);
    }

    // 模里的湿墨锭
    for (const dx of [-0.33, 0, 0.33]) {
      const cake = new THREE.Mesh(box(0.25, 0.06, 0.16), MAT.inkWet);
      cake.position.set(MO.x + dx, 0.84, MO.z);
      root.add(cake);
    }

    // 压模架
    for (const dz of [-0.44, 0.44]) {
      const post = new THREE.Mesh(box(0.1, 1.62, 0.1), MAT.woodDark);
      post.position.set(MO.x, 0.81, MO.z + dz);
      post.castShadow = true;
      root.add(post);
    }
    const beam = new THREE.Mesh(box(0.14, 0.1, 1.0), MAT.woodDark);
    beam.position.set(MO.x, 1.68, MO.z);
    root.add(beam);
    const screw = new THREE.Mesh(cyl(0.04, 0.04, 0.72, 8), MAT.iron);
    screw.position.set(MO.x, 1.34, MO.z);
    root.add(screw);
    const handle = new THREE.Mesh(box(0.56, 0.04, 0.04), MAT.wood);
    handle.position.set(MO.x, 1.44, MO.z);
    root.add(handle);
    pressPlate = new THREE.Mesh(box(0.95, 0.04, 0.48), MAT.woodDark);
    pressPlate.position.set(MO.x, 1.1, MO.z);
    root.add(pressPlate);

    // 压好的墨锭叠在桌角
    for (let i = 0; i < 4; i++) {
      const cake = new THREE.Mesh(box(0.22, 0.05, 0.13), MAT.ink);
      cake.position.set(MO.x + 0.76, 0.745 + i * 0.052, MO.z + 0.26);
      cake.rotation.y = (i % 2 ? 0.08 : -0.06);
      cake.castShadow = true;
      root.add(cake);
    }
  }

  /* ================= 晾墨架 ================= */

  const R = L.rack;
  {
    for (const dx of [-0.95, 0.95]) {
      for (const dz of [-0.32, 0.32]) {
        const post = new THREE.Mesh(box(0.08, 2.2, 0.08), MAT.woodDark);
        post.position.set(R.x + dx, 1.1, R.z + dz);
        post.castShadow = true;
        root.add(post);
      }
    }
    for (let r = 0; r < R.rows; r++) {
      const shelf = new THREE.Mesh(box(R.w, 0.035, R.d), MAT.wood);
      shelf.position.set(R.x, R.y0 + r * R.dy, R.z);
      shelf.castShadow = true;
      shelf.receiveShadow = true;
      root.add(shelf);
    }

    const cakeGeo = box(0.2, 0.045, 0.075);
    const cols = R.cols;
    const wetN = cols * 2;
    const dryN = cols * 2 * (R.rows - 1);
    const wet = new THREE.InstancedMesh(cakeGeo, MAT.inkWet, wetN);
    const dry = new THREE.InstancedMesh(cakeGeo, MAT.ink, dryN);
    wet.castShadow = true;
    dry.castShadow = true;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3(1, 1, 1);
    let wi = 0, di = 0;
    for (let r = 0; r < R.rows; r++) {
      const shelfY = R.y0 + r * R.dy;
      for (let c = 0; c < cols; c++) {
        for (const dz of [-0.17, 0.17]) {
          const x = R.x - (cols - 1) * 0.28 / 2 + c * 0.28 + (rnd() - 0.5) * 0.02;
          const z = R.z + dz + (rnd() - 0.5) * 0.02;
          e.set(0, (rnd() - 0.5) * 0.12, 0);
          q.setFromEuler(e);
          v.set(x, shelfY + 0.04, z);
          m4.compose(v, q, sc);
          if (r === 0) wet.setMatrixAt(wi++, m4);
          else dry.setMatrixAt(di++, m4);
        }
      }
    }
    wet.instanceMatrix.needsUpdate = true;
    dry.instanceMatrix.needsUpdate = true;
    root.add(wet, dry);
  }

  /* ================= 地景散石 ================= */

  {
    const rockGeo = new THREE.IcosahedronGeometry(0.22, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, MAT.rock, 30);
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < 30; i++) {
      const x = -8.2 + rnd() * 16.4;
      const z = rnd() < 0.5 ? -2.0 - rnd() * 0.5 : 1.9 + rnd() * 0.6;
      const s = 0.5 + rnd() * 0.9;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3);
      q.setFromEuler(e);
      v.set(x, 0.02 + s * 0.1, z);
      sc.set(s, s * (0.5 + rnd() * 0.4), s);
      m4.compose(v, q, sc);
      rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    root.add(rocks);
  }

  /* ================= 粒子 ================= */

  const smokeN = 220;
  const dustN = 120;
  const waterN = 48;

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

  const smokeP = makePoints(smokeN, 0x7d7568, 0.09, 0.38);
  const dustP = makePoints(dustN, 0x2b241e, 0.038, 0.45);
  const waterP = makePoints(waterN, 0x9fc4cf, 0.055, 0.8);

  const smokeStates = [];
  for (let i = 0; i < smokeN; i++) {
    smokeStates.push({
      u: rnd(), z: (rnd() - 0.5) * 0.9, y: rnd(),
      speed: 0.07 + rnd() * 0.07, phase: rnd() * TAU,
    });
  }
  const dustStates = [];
  for (let i = 0; i < dustN; i++) {
    dustStates.push({
      x: 0.1 + rnd() * 3.7, y: 0.35 + rnd() * 1.35,
      z: -0.65 + rnd() * 1.3, phase: rnd() * TAU, amp: 0.04 + rnd() * 0.08,
    });
  }
  const waterStates = [];
  for (let i = 0; i < waterN; i++) {
    waterStates.push({
      u: rnd(), jx: (rnd() - 0.5) * 0.05, jz: (rnd() - 0.5) * 0.05,
      speed: 0.45 + rnd() * 0.35, phase: rnd() * TAU,
    });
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
  addHotspot('fire', S.fireX, 0.66, S.z);
  addHotspot('smokehouse', S.x, S.baseH + archR + 0.22, S.z);
  addHotspot('soot', tailX - 0.55, S.baseH + 0.4, S.z + 0.22);
  addHotspot('glue', G.x, 1.12, G.z);
  addHotspot('mortar', M.x, 0.8, M.z + 0.5);
  addHotspot('pestle', M.x, 1.72, M.z);
  addHotspot('mold', MO.x, 1.3, MO.z + 0.3);
  addHotspot('rack', R.x, 1.72, R.z);
  addHotspot('cake', MO.x + 0.76, 0.98, MO.z + 0.26);

  /* ================= 剖切 ================= */

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.35);
  function setClipping(on, zPos) {
    clipPlane.constant = zPos;
    for (const m of clipMats) {
      m.clippingPlanes = on ? [clipPlane] : null;
      m.clipShadows = on;
      m.needsUpdate = true;
    }
  }

  /* ================= 参数响应 ================= */

  function applySource() {
    const oil = !sim.p.source;
    pineGroup.visible = !oil;
    oilGroup.visible = oil;
  }
  applySource();

  function onParam(id, value) {
    if (id === 'source') {
      const oil = !value;
      pineGroup.visible = !oil;
      oilGroup.visible = oil;
    }
  }

  /* ================= 每帧更新 ================= */

  function update(dt, d) {
    const t = sim.time;
    const th = sim.theta;
    const dd = d || {};

    // 杵：上下
    pestle.position.set(M.x, M.pestleY + 0.18 * Math.sin(th * 2), M.z);

    // 搅拌
    stir.rotation.y = th * 0.7;

    // 压板：周期性下压
    if (pressPlate) pressPlate.position.y = 1.1 + 0.15 * Math.sin(th * 2);

    // 火焰
    for (const f of pineFlames) {
      f.scale.y = (f.userData.base || 1) * (0.82 + 0.22 * Math.sin(t * 9 + f.userData.phase));
    }
    for (const f of oilFlames) {
      f.scale.y = (f.userData.base || 1) * (0.8 + 0.25 * Math.sin(t * 8 + f.userData.phase));
    }

    // 烟炱堆随产量略变
    const soot = Number.isFinite(dd.sootPerDay) ? dd.sootPerDay : 0;
    const sScale = 0.65 + Math.min(1.2, soot / 8);
    sootPile.scale.set(1.25 * sScale, 0.32 * sScale, 0.75 * sScale);

    // 烟：沿烟笼由头到尾，尾节落向烟炱堆
    const strength = clamp(soot / 6, 0, 1);
    const smokeDraw = Math.round(smokeN * clamp(strength * 1.15, 0, 1));
    smokeP.geo.setDrawRange(0, smokeDraw);
    smokeP.mat.opacity = 0.26 + 0.16 * strength;
    const sPos = smokeP.pos;
    const smokeLen = S.length - 0.3;
    for (let i = 0; i < smokeN; i++) {
      const st = smokeStates[i];
      st.u += dt * st.speed * (0.55 + 0.7 * strength);
      if (st.u > 1) {
        st.u -= 1;
        st.z = (rnd() - 0.5) * 0.9;
        st.y = rnd();
        st.phase = rnd() * TAU;
      }
      const u = st.u;
      sPos[i * 3] = headX + 0.12 + u * smokeLen;
      sPos[i * 3 + 1] = S.baseH + 0.18 + 0.52 * Math.sin(u * Math.PI)
        + 0.06 * Math.sin(t * 1.3 + st.phase);
      sPos[i * 3 + 2] = S.z + st.z * 0.55 + 0.06 * Math.sin(t * 0.9 + st.phase * 1.6);
    }
    smokeP.geo.attributes.position.needsUpdate = true;

    // 墨尘
    const dustDraw = Math.round(dustN * clamp(strength * 1.25, 0, 1));
    dustP.geo.setDrawRange(0, dustDraw);
    const dPos = dustP.pos;
    for (let i = 0; i < dustN; i++) {
      const st = dustStates[i];
      dPos[i * 3] = st.x + st.amp * Math.sin(t * 0.55 + st.phase);
      dPos[i * 3 + 1] = st.y + 0.5 * st.amp * Math.sin(t * 0.8 + st.phase * 1.3);
      dPos[i * 3 + 2] = st.z + st.amp * Math.cos(t * 0.47 + st.phase * 0.7);
    }
    dustP.geo.attributes.position.needsUpdate = true;

    // 水滴
    const wPos = waterP.pos;
    const wTipY = waterTip.y;
    const wSurfaceY = 0.58;
    for (let i = 0; i < waterN; i++) {
      const st = waterStates[i];
      st.u += dt * st.speed;
      if (st.u > 1) {
        st.u -= 1;
        st.jx = (rnd() - 0.5) * 0.05;
        st.jz = (rnd() - 0.5) * 0.05;
      }
      wPos[i * 3] = waterTip.x + st.jx;
      wPos[i * 3 + 1] = wTipY - st.u * (wTipY - wSurfaceY);
      wPos[i * 3 + 2] = waterTip.z + st.jz;
    }
    waterP.geo.attributes.position.needsUpdate = true;
  }

  return {
    root, hotspots, update, setClipping, onParam,
    // 便于调试
    smoke: smokeP.pts, dust: dustP.pts, waterDrops: waterP.pts,
    groups: { pineGroup, oilGroup },
  };
}
