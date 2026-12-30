/**
 * 曲糵三维场景
 *
 * 坐标：X 沿工艺链从左到右（蒸甑 → 晾席 → 曲模 → 曲架 → 篾盘 → 凉风/成曲堆），
 * Y 向上，Z 为进深；曲房后墙在 −Z，正面敞开供观察。
 *
 * 几何自洽：甑、曲模、曲架、篾盘、成曲堆的位置与尺寸都从 CONST.layout 推出；
 * 曲块颜色与绿霉斑由 derive().status / quality 控制，气流与蒸汽由 sim.time 驱动。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture, makeCanvas,
  box, cyl,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 竹编/草席纹。 */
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
  g.strokeStyle = 'rgba(90,64,30,0.20)';
  g.lineWidth = 1;
  for (let i = 0; i <= 128; i += 16) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(128, i); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 曲料颗粒纹（浅底，便于乘上曲块颜色）。 */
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
  const R = L.room;

  /* ================= 程序化材质 ================= */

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
    tub: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02, side: THREE.DoubleSide }),
    bamboo: new THREE.MeshStandardMaterial({ map: texBamboo, roughness: 0.8, metalness: 0.02 }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.94, metalness: 0 }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStoneDark, roughness: 0.95, metalness: 0 }),
    wall: new THREE.MeshStandardMaterial({ map: texStone, color: 0xc2b296, roughness: 0.96, metalness: 0 }),
    clay: new THREE.MeshStandardMaterial({ map: texStone, color: 0x9c6f52, roughness: 0.95, metalness: 0 }),
    soot: new THREE.MeshStandardMaterial({ color: 0x1b1611, roughness: 1 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.55, metalness: 0.75 }),
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1.0 }),
    mat: new THREE.MeshStandardMaterial({ map: texWeave, roughness: 0.95, metalness: 0, side: THREE.DoubleSide }),
    matDark: new THREE.MeshStandardMaterial({ map: texWeave, color: 0xa68a59, roughness: 0.95, metalness: 0 }),
    mash: new THREE.MeshStandardMaterial({ color: 0xd9c49a, roughness: 1 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x5d7a3a, roughness: 1, side: THREE.DoubleSide }),
    qu: new THREE.MeshStandardMaterial({ color: 0xa8823f, roughness: 1 }),
    quTray: new THREE.MeshStandardMaterial({ map: texGrain, color: 0xa8823f, roughness: 1 }),
    starter: new THREE.MeshStandardMaterial({ color: 0x8e2f25, roughness: 0.9 }),
    cover: new THREE.MeshStandardMaterial({ color: 0xcdbf9f, roughness: 1 }),
    blind: new THREE.MeshStandardMaterial({ map: texWeave, color: 0xb09b6c, roughness: 0.95, metalness: 0, side: THREE.DoubleSide }),
    ribbon: new THREE.MeshStandardMaterial({ color: 0xd6c18c, roughness: 0.98, side: THREE.DoubleSide }),
    basket: new THREE.MeshStandardMaterial({ map: texWeave, color: 0xb08c54, roughness: 0.98, side: THREE.DoubleSide }),
    mold: new THREE.MeshStandardMaterial({ color: 0x6f8a3e, roughness: 1 }),
    fire: new THREE.MeshBasicMaterial({ color: 0xff7a2a }),
    steam: new THREE.MeshBasicMaterial({ color: 0xe8e3d2, transparent: true, opacity: 0.14, depthWrite: false }),
    wind: new THREE.MeshBasicMaterial({ color: 0xd5e8ec, transparent: true, opacity: 0.22, depthWrite: false }),
    dust: new THREE.MeshBasicMaterial({ color: 0xd2c29a, transparent: true, opacity: 0.32, depthWrite: false }),
    hotspot: new THREE.MeshBasicMaterial({ color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false }),
  };

  const clipMats = [];
  const reg = (m) => { if (m && !clipMats.includes(m)) clipMats.push(m); return m; };
  for (const k of [
    'wood', 'woodDark', 'tub', 'bamboo', 'stone', 'stoneDark', 'wall', 'clay', 'soot',
    'iron', 'mat', 'matDark', 'mash', 'leaf', 'qu', 'quTray', 'starter', 'cover',
    'blind', 'ribbon', 'basket', 'mold', 'fire',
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

  /* ================= 曲房：墙、窗、梁 ================= */

  const wallH = R.h;
  const wallT = R.t;
  const xMin = R.x - R.w / 2;
  const xMax = R.x + R.w / 2;
  const winX0 = R.winX0;
  const winX1 = R.winX1;
  const winY0 = R.winY0;
  const winY1 = R.winY1;
  const winCX = (winX0 + winX1) / 2;
  const winCY = (winY0 + winY1) / 2;

  // 后墙：窗洞四边分成四块
  addBox(winX0 - xMin, wallH, wallT, MAT.wall, (xMin + winX0) / 2, wallH / 2, R.z);
  addBox(xMax - winX1, wallH, wallT, MAT.wall, (winX1 + xMax) / 2, wallH / 2, R.z);
  addBox(winX1 - winX0, winY0, wallT, MAT.wall, winCX, winY0 / 2, R.z);
  addBox(winX1 - winX0, wallH - winY1, wallT, MAT.wall, winCX, (wallH + winY1) / 2, R.z);

  // 两侧短山墙（只画出靠后的一段，保持正面敞开）
  const sideDepth = R.sideDepth;
  addBox(wallT, wallH, sideDepth, MAT.wall, xMin + wallT / 2, wallH / 2, R.z + sideDepth / 2);
  addBox(wallT, wallH, sideDepth, MAT.wall, xMax - wallT / 2, wallH / 2, R.z + sideDepth / 2);

  // 屋梁（原文：其屋室宜高大）
  addBox(R.w + 0.24, 0.2, 0.3, MAT.woodDark, R.x, wallH, R.z);
  for (const bx of [xMin + 1.1, -0.9, 1.4, 3.9]) {
    addBox(0.16, 0.18, sideDepth + 0.1, MAT.woodDark, bx, wallH - 0.08, R.z + sideDepth / 2);
  }

  // 窗框
  const zFrame = R.z + wallT / 2 + 0.06;
  addBox(0.075, winY1 - winY0 + 0.16, 0.085, MAT.woodDark, winX0, winCY, zFrame);
  addBox(0.075, winY1 - winY0 + 0.16, 0.085, MAT.woodDark, winX1, winCY, zFrame);
  addBox(winX1 - winX0 + 0.16, 0.075, 0.085, MAT.woodDark, winCX, winY0, zFrame);
  addBox(winX1 - winX0 + 0.16, 0.075, 0.085, MAT.woodDark, winCX, winY1, zFrame);

  // 窗棂（挡在风帘后面）
  for (const mx of [winCX - 0.5, winCX + 0.5]) {
    addBox(0.04, winY1 - winY0 - 0.04, 0.035, MAT.woodDark, mx, winCY, zFrame - 0.06);
  }
  for (const my of [winCY - 0.3, winCY + 0.3]) {
    addBox(winX1 - winX0 - 0.04, 0.04, 0.035, MAT.woodDark, winCX, my, zFrame - 0.06);
  }

  // 窗外的亮色（示意白昼）
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(winX1 - winX0 - 0.06, winY1 - winY0 - 0.06),
    new THREE.MeshBasicMaterial({ color: 0xc7dde0, side: THREE.DoubleSide }),
  );
  sky.position.set(winCX, winCY, R.z - wallT / 2 - 0.02);
  root.add(sky);

  /* ================= 工具：篾盘 ================= */

  function makeTray(radius) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(cyl(radius, radius * 0.95, 0.04, 28), MAT.mat);
    base.position.y = 0.02;
    g.add(base);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.022, 6, 32), MAT.bamboo);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.045;
    g.add(rim);
    const fill = new THREE.Mesh(cyl(radius * 0.86, radius * 0.86, 0.022, 28), MAT.quTray);
    fill.position.y = 0.045;
    g.add(fill);
    return g;
  }

  /* ================= 甑与灶 ================= */

  const S = L.steamer;
  const ST = L.stove;

  addBox(ST.w, ST.h, ST.d, MAT.clay, S.x, ST.h / 2, S.z);
  addBox(ST.w + 0.1, 0.08, ST.d + 0.08, MAT.stoneDark, S.x, ST.h + 0.03, S.z);

  // 灶门与火
  addBox(0.52, 0.28, 0.04, MAT.soot, S.x, 0.26, S.z + ST.d / 2 + 0.025);
  const flames = [];
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.26, 6), MAT.fire);
    f.position.set(S.x + (i - 1) * 0.15, 0.2, S.z + ST.d / 2 + 0.1);
    root.add(f);
    flames.push(f);
  }
  const fireLight = new THREE.PointLight(0xff7a30, 1.1, 4.6, 2);
  fireLight.position.set(S.x, 0.42, S.z + ST.d / 2 + 0.45);
  root.add(fireLight);

  // 桶甑
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(S.r * 1.03, S.r, S.h, 28, 1, true),
    MAT.tub,
  );
  barrel.position.set(S.x, ST.topY + S.h / 2, S.z);
  root.add(barrel);
  for (const hy of [ST.topY + 0.18, ST.topY + S.h - 0.24]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(S.r * 1.005, 0.022, 6, 32), MAT.iron);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.set(S.x, hy, S.z);
    root.add(hoop);
  }
  const rice = new THREE.Mesh(cyl(S.r * 0.86, S.r * 0.86, 0.10, 24), MAT.mash);
  rice.position.set(S.x, ST.topY + S.h - 0.07, S.z);
  root.add(rice);

  // 靠在灶边的甑盖
  const lid = new THREE.Mesh(cyl(S.r * 0.98, S.r * 0.98, 0.06, 24), MAT.woodDark);
  lid.position.set(S.x - 0.98, 0.5, S.z + 0.1);
  lid.rotation.z = 1.15;
  root.add(lid);

  // 蒸汽粒子（热）
  const steamParticles = [];
  {
    const geo = new THREE.SphereGeometry(0.13, 8, 6);
    const rnd = seeded(311);
    const n = 18;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, MAT.steam);
      m.userData.phase = i / n;
      m.userData.baseX = S.x + (rnd() - 0.5) * 0.26;
      m.userData.baseZ = S.z + (rnd() - 0.5) * 0.22;
      m.position.set(m.userData.baseX, 1.45, m.userData.baseZ);
      root.add(m);
      steamParticles.push(m);
    }
  }

  /* ================= 晾席 ================= */

  const CO = L.cooling;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox(0.07, CO.tableH, 0.07, MAT.woodDark,
        CO.x + sx * (CO.w / 2 - 0.1), CO.tableH / 2, CO.z + sz * (CO.d / 2 - 0.1));
    }
  }
  addBox(CO.w, 0.07, CO.d, MAT.wood, CO.x, CO.tableH + 0.035, CO.z);
  addBox(CO.w - 0.12, 0.025, CO.d - 0.12, MAT.mat, CO.x, CO.tableH + 0.082, CO.z);
  addBox(CO.w - 0.38, 0.022, CO.d - 0.38, MAT.mash, CO.x, CO.tableH + 0.106, CO.z);
  {
    const rnd = seeded(732);
    const moundGeo = new THREE.SphereGeometry(0.115, 8, 6);
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(moundGeo, MAT.mash);
      m.position.set(
        CO.x - 0.65 + i * 0.16 + (rnd() - 0.5) * 0.05,
        CO.tableH + 0.12,
        CO.z + (rnd() - 0.5) * 0.7,
      );
      m.scale.set(1, 0.32, 1);
      root.add(m);
    }
  }

  /* ================= 曲种罐 ================= */

  const P = L.starter;
  const starterG = new THREE.Group();
  starterG.position.set(P.x, 0, P.z);
  root.add(starterG);

  {
    const mat = new THREE.Mesh(new THREE.CircleGeometry(0.4, 24), MAT.mat);
    mat.rotation.x = -Math.PI / 2;
    mat.position.y = 0.012;
    starterG.add(mat);

    const profile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.17, 0.0),
      new THREE.Vector2(0.20, 0.05),
      new THREE.Vector2(0.24, 0.16),
      new THREE.Vector2(0.25, 0.28),
      new THREE.Vector2(0.23, 0.39),
      new THREE.Vector2(0.16, 0.45),
      new THREE.Vector2(0.15, 0.50),
      new THREE.Vector2(0.18, 0.52),
      new THREE.Vector2(0.18, 0.55),
    ];
    const jar = new THREE.Mesh(new THREE.LatheGeometry(profile, 24), MAT.clay);
    jar.position.y = 0.02;
    starterG.add(jar);
  }

  const starterFill = new THREE.Group();
  {
    const disc = new THREE.Mesh(cyl(0.15, 0.15, 0.05, 20), MAT.starter);
    disc.position.y = 0.49;
    starterFill.add(disc);
    const mound = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), MAT.starter);
    mound.scale.y = 0.4;
    mound.position.y = 0.53;
    starterFill.add(mound);
  }
  starterG.add(starterFill);

  const starterCover = new THREE.Group();
  {
    const cover = new THREE.Mesh(cyl(0.18, 0.18, 0.045, 20), MAT.cover);
    cover.position.y = 0.575;
    starterCover.add(cover);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), MAT.woodDark);
    knob.position.y = 0.615;
    starterCover.add(knob);
  }
  starterG.add(starterCover);

  /* ================= 曲模与踏曲台 ================= */

  const M = L.mold;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox(0.08, M.topY - 0.08, 0.08, MAT.woodDark,
        M.x + sx * (M.w / 2 - 0.12), (M.topY - 0.08) / 2, M.z + sz * (M.d / 2 - 0.12));
    }
  }
  addBox(M.w, 0.08, M.d, MAT.wood, M.x, M.topY - 0.04, M.z);

  // 木框曲模
  const moldFrameH = 0.18;
  addBox(0.86, moldFrameH, 0.06, MAT.woodDark, M.x, M.topY + moldFrameH / 2, M.z + 0.275);
  addBox(0.86, moldFrameH, 0.06, MAT.woodDark, M.x, M.topY + moldFrameH / 2, M.z - 0.275);
  addBox(0.06, moldFrameH, 0.55, MAT.woodDark, M.x + 0.43, M.topY + moldFrameH / 2, M.z);
  addBox(0.06, moldFrameH, 0.55, MAT.woodDark, M.x - 0.43, M.topY + moldFrameH / 2, M.z);

  const brickGeo = new THREE.BoxGeometry(0.30, 0.13, 0.22);
  const moldBlocks = [
    [-0.16, 0.0], [0.17, 0.0],
  ];
  for (const [dx, dz] of moldBlocks) {
    const b = new THREE.Mesh(brickGeo, MAT.qu);
    b.position.set(M.x + dx, M.topY + 0.065, M.z + dz);
    root.add(b);
  }
  // 模具外散放的曲饼
  for (const [dx, dz, ry] of [[-0.52, 0.32, 0.2], [0.5, 0.34, -0.14], [0.65, -0.3, 0.3]]) {
    const b = new THREE.Mesh(brickGeo, MAT.qu);
    b.position.set(M.x + dx, M.topY + 0.065, M.z + dz);
    b.rotation.y = ry;
    root.add(b);
  }
  // 木槌
  {
    const mallet = new THREE.Group();
    const head = new THREE.Mesh(box(0.22, 0.11, 0.11), MAT.woodDark);
    const handle = new THREE.Mesh(cyl(0.018, 0.02, 0.42, 8), MAT.wood);
    handle.rotation.z = Math.PI / 2;
    handle.position.x = 0.2;
    mallet.add(head, handle);
    mallet.position.set(M.x - 0.48, M.topY + 0.07, M.z - 0.36);
    mallet.rotation.y = 0.5;
    root.add(mallet);
  }
  // 楮叶/麻叶（包裹曲块用）
  {
    const rnd = seeded(411);
    const leafGeo = new THREE.SphereGeometry(0.13, 8, 6);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(leafGeo, MAT.leaf);
      m.scale.set(1.15, 0.08, 0.55);
      m.position.set(M.x - 0.55 + rnd() * 0.7, M.topY + 0.07, M.z - 0.3 + rnd() * 0.2);
      m.rotation.y = rnd() * TAU;
      root.add(m);
    }
  }

  /* ================= 曲架 ================= */

  const RK = L.rack;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox(0.11, RK.postH, 0.11, MAT.woodDark,
        RK.x + sx * (RK.w / 2 - 0.08), RK.postH / 2, RK.z + sz * (RK.d / 2 - 0.06));
    }
  }
  for (const sy of RK.shelves) {
    addBox(RK.w, 0.06, RK.d, MAT.wood, RK.x, sy - 0.03, RK.z);
  }
  // 下部两层垫席
  const blockShelves = RK.shelves.slice(0, 2);
  for (const sy of blockShelves) {
    addBox(RK.w - 0.18, 0.02, RK.d - 0.1, MAT.mat, RK.x, sy + 0.01, RK.z);
  }

  // 曲块（实例化）
  const rackBlocks = [];
  {
    const count = RK.blockCols * RK.blockRows * blockShelves.length;
    const geo = new THREE.BoxGeometry(RK.blockW, RK.blockH, RK.blockD);
    const inst = new THREE.InstancedMesh(geo, MAT.qu, count);
    const rnd = seeded(4871);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3(1, 1, 1);
    const usableW = RK.w - 0.34;
    const stepX = usableW / (RK.blockCols - 1);
    const zRows = RK.blockRows === 2 ? [-0.14, 0.14] : [0];
    let idx = 0;
    for (const sy of blockShelves) {
      for (let r = 0; r < RK.blockRows; r++) {
        for (let c = 0; c < RK.blockCols; c++) {
          const x = RK.x - usableW / 2 + c * stepX + (rnd() - 0.5) * 0.012;
          const z = RK.z + zRows[r] + (rnd() - 0.5) * 0.012;
          const y = sy + 0.02 + RK.blockH / 2 + (rnd() - 0.5) * 0.006;
          e.set(0, (rnd() - 0.5) * 0.06, 0);
          q.setFromEuler(e);
          v.set(x, y, z);
          m4.compose(v, q, sc);
          inst.setMatrixAt(idx++, m4);
          rackBlocks.push({ x, y, z });
        }
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    root.add(inst);
  }

  // 曲架顶层放两只圆篾盘（丹曲「入篾盘，登架乘风」）
  for (const dx of [-0.72, 0.72]) {
    const tr = makeTray(0.34);
    tr.position.set(RK.x + dx, RK.shelves[2] + 0.01, RK.z);
    root.add(tr);
  }

  // 绿霉斑（冷/闷时出现）
  let moldMesh;
  {
    const geo = new THREE.SphereGeometry(0.032, 6, 4);
    const count = 26;
    moldMesh = new THREE.InstancedMesh(geo, MAT.mold, count);
    const rnd = seeded(991);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3(1, 0.35, 1);
    for (let i = 0; i < count; i++) {
      const src = rackBlocks[Math.floor(rnd() * rackBlocks.length)] || { x: RK.x, y: 1, z: RK.z };
      e.set(0, rnd() * TAU, 0);
      q.setFromEuler(e);
      v.set(src.x + (rnd() - 0.5) * 0.18, src.y + RK.blockH / 2 + 0.006, src.z + (rnd() - 0.5) * 0.12);
      m4.compose(v, q, sc);
      moldMesh.setMatrixAt(i, m4);
    }
    moldMesh.instanceMatrix.needsUpdate = true;
    moldMesh.visible = false;
    root.add(moldMesh);
  }

  /* ================= 篾盘翻拌台 ================= */

  const T = L.tray;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox(0.07, T.topY - 0.06, 0.07, MAT.woodDark,
        T.x + sx * 0.34, (T.topY - 0.06) / 2, T.z + sz * 0.26);
    }
  }
  addBox(0.86, 0.07, 0.68, MAT.wood, T.x, T.topY - 0.035, T.z);
  const tray = makeTray(T.r);
  tray.position.set(T.x, T.topY, T.z);
  root.add(tray);

  // 翻曲耙（由 sim.theta 驱动）
  const rakeG = new THREE.Group();
  {
    const head = new THREE.Mesh(box(0.26, 0.026, 0.036), MAT.bamboo);
    head.position.y = 0.0;
    const handle = new THREE.Mesh(cyl(0.016, 0.018, 0.54, 8), MAT.bamboo);
    handle.position.y = 0.27;
    rakeG.add(head, handle);
  }
  rakeG.position.set(T.x, T.topY + 0.14, T.z);
  root.add(rakeG);

  /* ================= 凉风：风帘 / 气流 ================= */

  const zBlind = R.z + wallT / 2 + 0.12;

  // 吹变时的垂帘
  const openBlind = new THREE.Group();
  root.add(openBlind);
  const ribbonGroups = [];
  {
    const top = new THREE.Mesh(box(winX1 - winX0 - 0.04, 0.06, 0.08), MAT.woodDark);
    top.position.set(winCX, winY1 - 0.03, zBlind);
    openBlind.add(top);
    const n = 6;
    const gap = (winX1 - winX0 - 0.18) / n;
    for (let i = 0; i < n; i++) {
      const x = winX0 + 0.09 + gap * (i + 0.5);
      const g = new THREE.Group();
      g.position.set(x, winY1 - 0.06, zBlind);
      const strip = new THREE.Mesh(box(gap - 0.035, 0.96, 0.016), MAT.ribbon);
      strip.position.y = -0.48;
      g.add(strip);
      g.userData.phase = i * 0.8;
      openBlind.add(g);
      ribbonGroups.push(g);
    }
  }

  // 闷曲时落下的竹帘
  const closedBlind = new THREE.Group();
  root.add(closedBlind);
  {
    const panel = new THREE.Mesh(
      box(winX1 - winX0 - 0.03, winY1 - winY0 - 0.03, 0.035),
      MAT.blind,
    );
    panel.position.set(winCX, winCY, zBlind);
    closedBlind.add(panel);
    for (let i = 0; i < 7; i++) {
      const y = winY0 + 0.1 + i * 0.16;
      const slat = new THREE.Mesh(box(winX1 - winX0 - 0.08, 0.02, 0.05), MAT.woodDark);
      slat.position.set(winCX, y, zBlind + 0.04);
      closedBlind.add(slat);
    }
    const rod = new THREE.Mesh(cyl(0.025, 0.025, winX1 - winX0 - 0.1, 8), MAT.woodDark);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(winCX, winY0 + 0.04, zBlind + 0.05);
    closedBlind.add(rod);
  }

  // 气流粒子
  const windParticles = [];
  {
    const geo = box(0.22, 0.012, 0.012);
    const rnd = seeded(1877);
    const startX = winX1 + 0.35;
    const endX = RK.x - RK.w / 2 - 0.2;
    for (let i = 0; i < 34; i++) {
      const m = new THREE.Mesh(geo, MAT.wind);
      m.userData.phase = i / 34;
      m.userData.y0 = 1.0 + rnd() * 1.9;
      m.userData.z0 = -2.05 + rnd() * 1.35;
      m.userData.startX = startX;
      m.userData.endX = endX;
      m.position.set(startX, m.userData.y0, m.userData.z0);
      root.add(m);
      windParticles.push(m);
    }
  }

  /* ================= 成曲堆 ================= */

  const F = L.finished;
  addBox(F.w, 0.06, F.d, MAT.mat, F.x, 0.04, F.z);

  {
    const count = 16;
    const geo = new THREE.BoxGeometry(F.blockW, F.blockH, F.blockD);
    const inst = new THREE.InstancedMesh(geo, MAT.qu, count);
    const rnd = seeded(6023);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3(1, 1, 1);
    let idx = 0;
    const layer = (y, xs, zs) => {
      for (const x of xs) {
        for (const z of zs) {
          e.set(0, (rnd() - 0.5) * 0.08, 0);
          q.setFromEuler(e);
          v.set(F.x + x + (rnd() - 0.5) * 0.01, y, F.z + z + (rnd() - 0.5) * 0.01);
          m4.compose(v, q, sc);
          inst.setMatrixAt(idx++, m4);
        }
      }
    };
    const y0 = 0.07 + F.blockH / 2;
    layer(y0, [-0.32, 0, 0.32], [-0.125, 0.125]);
    layer(y0 + F.blockH, [-0.32, 0, 0.32], [-0.125, 0.125]);
    layer(y0 + F.blockH * 2, [-0.16, 0.16], [-0.125, 0.125]);
    inst.instanceMatrix.needsUpdate = true;
    root.add(inst);
  }

  // 收贮竹筐
  for (const [bx, bz] of [[F.x + 1.02, F.z - 0.3], [F.x - 1.0, F.z + 0.32]]) {
    const basket = new THREE.Group();
    basket.position.set(bx, 0, bz);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.21, 0.28, 18, 1, true), MAT.basket);
    body.position.y = 0.14;
    basket.add(body);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.022, 6, 24), MAT.bamboo);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.28;
    basket.add(rim);
    const fill = new THREE.Mesh(cyl(0.22, 0.22, 0.03, 18), MAT.quTray);
    fill.position.y = 0.22;
    basket.add(fill);
    root.add(basket);
  }

  /* ================= 曲尘 ================= */

  const dustParticles = [];
  {
    const geo = new THREE.SphereGeometry(0.018, 6, 4);
    const rnd = seeded(412);
    for (let i = 0; i < 26; i++) {
      const m = new THREE.Mesh(geo, MAT.dust);
      const region = rnd() < 0.5 ? 'rack' : 'finished';
      const baseX = region === 'rack' ? RK.x + (rnd() - 0.5) * 3.0 : F.x + (rnd() - 0.5) * 1.8;
      const baseZ = region === 'rack' ? RK.z + (rnd() - 0.5) * 0.8 : F.z + (rnd() - 0.5) * 1.2;
      m.userData = {
        baseX, baseZ,
        baseY: 0.35 + rnd() * 2.4,
        phase: rnd() * TAU,
        amp: 0.15 + rnd() * 0.25,
      };
      m.position.set(baseX, m.userData.baseY, baseZ);
      root.add(m);
      dustParticles.push(m);
    }
  }

  /* ================= 热点 ================= */

  const hotspotGeo = new THREE.SphereGeometry(0.07, 16, 12);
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
    steamer: addHotspot('steamer', S.x, ST.topY + S.h + 0.22, S.z),
    cooling: addHotspot('cooling', CO.x, CO.tableH + 0.55, CO.z),
    starter: addHotspot('starter', P.x, 0.95, P.z),
    mold: addHotspot('mold', M.x, M.topY + 0.42, M.z + 0.28),
    rack: addHotspot('rack', RK.x, 2.1, RK.z + 0.42),
    tray: addHotspot('tray', T.x, T.topY + 0.55, T.z + 0.25),
    wind: addHotspot('wind', winCX, winCY + 0.12, zBlind + 0.18),
    room: addHotspot('room', -0.6, wallH - 0.25, R.z + 0.22),
    finished: addHotspot('finished', F.x, 0.86, F.z + 0.2),
  };

  /* ================= 剖切 ================= */

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.55);
  function setClipping(on, zPos) {
    clipPlane.constant = zPos;
    for (const m of clipMats) {
      m.clippingPlanes = on ? [clipPlane] : null;
      m.clipShadows = on;
      m.needsUpdate = true;
    }
  }

  /* ================= 曲块颜色与状态 ================= */

  const QU_COLORS = {
    ok: 0xa8823f,
    burn: 0x4b4239,
    hot: 0x9b7e45,
    cold: 0x8b937c,
    young: 0xc4ad7c,
    old: 0x6e5331,
    stuffy: 0x7c8b4a,
    weak: 0x9a8b68,
    empty: 0x9a8b68,
    feed: 0xa8823f,
    turn: 0xa8823f,
    room: 0xa8823f,
    wind: 0xa8823f,
    finish: 0xa8823f,
  };
  const targetColor = new THREE.Color(QU_COLORS.ok);

  /* ================= 阴影 ================= */

  root.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    const skip = m === MAT.hotspot || m === MAT.steam || m === MAT.wind ||
      m === MAT.dust || m === MAT.fire;
    if (skip) return;
    o.castShadow = !m.transparent;
    o.receiveShadow = true;
  });
  ground.castShadow = false;

  /* ================= 每帧更新 ================= */

  function update(dt, d) {
    const time = sim.time;
    const status = (d && d.status) || 'ok';

    // 灶火
    fireLight.intensity = 1.0 + 0.24 * Math.sin(time * 7.3) + 0.10 * Math.sin(time * 13.1);
    for (let i = 0; i < flames.length; i++) {
      const f = flames[i];
      const k = 0.78 + 0.34 * Math.abs(Math.sin(time * 5.6 + i * 1.7));
      f.scale.y = k;
      f.position.y = 0.2 + 0.025 * Math.sin(time * 7 + i);
    }

    // 蒸汽
    for (const p of steamParticles) {
      const ph = (time * 0.20 + p.userData.phase) % 1;
      p.position.set(
        p.userData.baseX + Math.sin(ph * 7 + p.userData.phase * 18) * 0.13,
        1.42 + ph * 1.45,
        p.userData.baseZ + Math.cos(ph * 5 + p.userData.phase * 12) * 0.10,
      );
      const s = 0.45 + ph * 1.2;
      p.scale.set(s, s, s);
    }

    // 风帘与气流
    const windOn = !!sim.p.wind;
    openBlind.visible = windOn;
    closedBlind.visible = !windOn;
    for (const g of ribbonGroups) {
      g.rotation.x = windOn ? Math.sin(time * 2.4 + g.userData.phase) * 0.22 : 0;
    }
    for (const p of windParticles) {
      p.visible = windOn;
      if (!windOn) continue;
      const ph = (time * 0.42 + p.userData.phase) % 1;
      const span = p.userData.startX - p.userData.endX;
      p.position.set(
        p.userData.startX - ph * span,
        p.userData.y0 + Math.sin(ph * 9 + p.userData.phase * 8) * 0.06,
        p.userData.z0 + Math.cos(ph * 7 + p.userData.phase * 6) * 0.05,
      );
    }

    // 曲种罐
    starterFill.visible = !!sim.p.seed;
    starterCover.visible = !sim.p.seed;

    // 曲块颜色：烧曲灰、正常黄褐、不发灰绿、闷曲绿霉
    targetColor.setHex(QU_COLORS[status] ?? QU_COLORS.ok);
    const k = 1 - Math.exp(-dt * 2.2);
    MAT.qu.color.lerp(targetColor, k);
    MAT.quTray.color.lerp(targetColor, k);
    moldMesh.visible = status === 'cold' || status === 'stuffy';

    // 翻曲耙
    rakeG.position.set(
      T.x + Math.sin(sim.theta) * 0.18,
      T.topY + 0.14 + Math.sin(sim.theta * 2) * 0.012,
      T.z + Math.cos(sim.theta) * 0.13,
    );
    rakeG.rotation.y = -sim.theta;

    // 曲尘
    for (const p of dustParticles) {
      const t = time * 0.17 + p.userData.phase;
      p.position.set(
        p.userData.baseX + Math.sin(t) * p.userData.amp,
        p.userData.baseY + Math.sin(t * 1.7 + 1.3) * 0.06,
        p.userData.baseZ + Math.cos(t * 0.8) * p.userData.amp * 0.7,
      );
    }
  }

  /* ================= 返回 ================= */

  function applyToggle(id) {
    if (id === 'wind') {
      const on = !!sim.p.wind;
      openBlind.visible = on;
      closedBlind.visible = !on;
      for (const p of windParticles) p.visible = on;
    } else if (id === 'seed') {
      starterFill.visible = !!sim.p.seed;
      starterCover.visible = !sim.p.seed;
    }
  }

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam(id) { applyToggle(id); },
  };
}
