/**
 * 花机（提花织机）三维场景
 *
 * 坐标：X 为布幅方向，Y 向上，Z 为经线方向（机后 −Z，织口在 +Z）。
 * 机架、花楼、花本、衢盘/衢脚、经线、综、筘、梭、布面与踏板都在这里。
 *
 * 视觉核心：
 *   · 花本被画成一张挂在花楼上的「程序卡」：行 = 梭，列 = 经，1/0 一眼可见；
 *     当前行用金色横条标出。
 *   · 布面用 CanvasTexture 按当前花本逐行重绘：每一梭，最新一行从织口卷出。
 *   · 经线会按当前花本的一行此起彼伏：提起来的线被衢脚拉起，梭子从梭口穿过。
 *
 * 画面是教学缩样：幅宽取 4 寸（横向放大显示），经向也另行放大（见 data.js
 * 的 CONST.scene）。整机长度、花楼尺度、原文数字见 data.js 与卡片。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, groundTexture, box, cyl,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const C = CONST;
  const L = C.layout;
  const W = C.loom.widthCun * C.scene.cunToUnits;      // 布幅（场景单位）
  const availableCloth = L.clothBeamZ - L.fellZ;       // 织口到卷布轴的可见长度
  const clothBand = C.scene.weftCunToUnits;            // 经向显示放大：每寸多少单位

  /* ================= 材质与贴图 ================= */

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texBamboo = woodTexture('#b89a52', '#8a7038');
  const texGround = groundTexture();

  const bookCanvas = document.createElement('canvas');
  const bookTex = new THREE.CanvasTexture(bookCanvas);
  bookTex.colorSpace = THREE.SRGBColorSpace;
  bookTex.minFilter = THREE.LinearFilter;
  bookTex.magFilter = THREE.LinearFilter;
  bookTex.generateMipmaps = false;

  const clothCanvas = document.createElement('canvas');
  const clothTex = new THREE.CanvasTexture(clothCanvas);
  clothTex.colorSpace = THREE.SRGBColorSpace;
  clothTex.minFilter = THREE.LinearFilter;
  clothTex.magFilter = THREE.LinearFilter;
  clothTex.generateMipmaps = false;

  const MAT = {
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    bamboo: new THREE.MeshStandardMaterial({ map: texBamboo, roughness: 0.8, metalness: 0.02 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.55, metalness: 0.75 }),
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1.0 }),
    clothPlain: new THREE.MeshStandardMaterial({ color: 0xbfa77e, roughness: 0.92, metalness: 0.02 }),
    cloth: new THREE.MeshStandardMaterial({ map: clothTex, roughness: 0.86, metalness: 0.02, side: THREE.DoubleSide }),
    book: new THREE.MeshBasicMaterial({ map: bookTex, side: THREE.DoubleSide, toneMapped: false }),
    warpLine: new THREE.LineBasicMaterial({ color: 0xe7d6ab, transparent: true, opacity: 0.92 }),
    cordLine: new THREE.LineBasicMaterial({ color: 0xcbb894, transparent: true, opacity: 0.5 }),
    weftLine: new THREE.MeshBasicMaterial({ color: 0x8b3a2e }),
    shuttle: new THREE.MeshStandardMaterial({ color: 0x9b7747, roughness: 0.72, metalness: 0.03 }),
    weft: new THREE.MeshStandardMaterial({ color: 0x8b3a2e, roughness: 0.8, metalness: 0.02 }),
    hotspot: new THREE.MeshBasicMaterial({ color: 0xe0b060, transparent: true, opacity: 0.78, depthTest: false }),
    cushion: new THREE.MeshStandardMaterial({ color: 0x6d2f2a, roughness: 0.95, metalness: 0.01 }),
  };
  MAT.clothRoll = new THREE.MeshStandardMaterial({ color: 0xb89e74, roughness: 0.93, metalness: 0.02 });

  const clipMats = [];
  const reg = (m) => { clipMats.push(m); return m; };
  for (const k of [
    'wood', 'woodDark', 'bamboo', 'iron', 'clothPlain', 'cloth', 'book',
    'warpLine', 'cordLine', 'weftLine', 'shuttle', 'weft', 'clothRoll', 'cushion',
  ]) reg(MAT[k]);

  /* ================= 地面 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(44, 44), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  root.add(ground);

  /* ================= 小工具 ================= */

  function addBox(parent, w, h, d, mat, x, y, z, cast = true) {
    const m = new THREE.Mesh(box(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function addCylX(parent, r, len, mat, x, y, z, seg = 12) {
    const m = new THREE.Mesh(cyl(r, r, len, seg), mat);
    m.rotation.z = Math.PI / 2;
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  /* ================= 机架 ================= */

  const frameG = new THREE.Group();
  root.add(frameG);

  const zMid = (L.zBack + L.zFront) / 2;
  const frameLen = L.zFront - L.zBack;

  // 两条长边梁
  for (const sx of [-1, 1]) {
    addBox(frameG, 0.12, 0.12, frameLen, MAT.wood, sx * L.halfX, L.railY, zMid);
    // 机脚
    for (const zz of [L.zBack + 0.18, L.towerBackZ, L.towerFrontZ, L.zFront - 0.2]) {
      addBox(frameG, 0.12, L.railY, 0.12, MAT.woodDark, sx * L.halfX, L.railY / 2, zz);
    }
  }
  // 两端横梁
  for (const zz of [L.zBack + 0.08, L.zFront - 0.08]) {
    addBox(frameG, 2 * L.halfX + 0.14, 0.12, 0.12, MAT.wood, 0, L.railY, zz);
  }
  // 中间横撑（承托花楼）
  addBox(frameG, 2 * L.halfX + 0.08, 0.10, 0.10, MAT.woodDark, 0, L.railY, L.towerBackZ);
  addBox(frameG, 2 * L.halfX + 0.08, 0.10, 0.10, MAT.woodDark, 0, L.railY, L.towerFrontZ);

  // 机后经轴（的杠）与机前卷布轴
  addCylX(frameG, 0.085, W + 0.28, MAT.woodDark, 0, L.warpY, L.warpBeamZ, 14);
  const clothRoll = addCylX(frameG, 0.105, W + 0.28, MAT.clothRoll, 0, L.warpY - 0.12, L.clothBeamZ, 16);
  clothRoll.castShadow = true;
  // 卷布轴两端的木轴承
  for (const sx of [-1, 1]) {
    addBox(frameG, 0.09, 0.20, 0.16, MAT.woodDark, sx * (W / 2 + 0.18), L.warpY - 0.12, L.clothBeamZ);
    addBox(frameG, 0.09, 0.20, 0.16, MAT.woodDark, sx * (W / 2 + 0.18), L.warpY, L.warpBeamZ);
  }

  /* ================= 花楼 ================= */

  const towerG = new THREE.Group();
  root.add(towerG);
  const towerH = L.towerTopY - L.railY;
  const towerZC = (L.towerBackZ + L.towerFrontZ) / 2;

  for (const sx of [-1, 1]) {
    for (const zz of [L.towerBackZ, L.towerFrontZ]) {
      addBox(towerG, 0.11, towerH, 0.11, MAT.wood, sx * L.towerHalfX, L.railY + towerH / 2, zz);
    }
    // 花楼侧面的两道横撑
    addBox(towerG, 0.08, 0.08, L.towerFrontZ - L.towerBackZ, MAT.woodDark,
      sx * L.towerHalfX, L.railY + 1.0, towerZC);
    addBox(towerG, 0.08, 0.08, L.towerFrontZ - L.towerBackZ, MAT.woodDark,
      sx * L.towerHalfX, L.towerTopY - 0.35, towerZC);
  }

  // 花楼顶板（提花小厮坐立之处）
  addBox(towerG, 2 * L.towerHalfX + 0.34, 0.10, L.towerFrontZ - L.towerBackZ + 0.30,
    MAT.wood, 0, L.towerTopY + 0.05, towerZC);
  // 顶板下的横梁
  for (const zz of [L.towerBackZ, L.towerFrontZ]) {
    addBox(towerG, 2 * L.towerHalfX + 0.2, 0.10, 0.10, MAT.woodDark,
      0, L.towerTopY - 0.08, zz);
  }
  // 花楼上的坐垫（示意提花小厮的位置）
  addBox(towerG, 0.46, 0.07, 0.34, MAT.cushion, 0, L.towerTopY + 0.14, L.towerBackZ + 0.36);

  // 花楼前额横梁，用来悬挂花本
  addBox(towerG, 2 * L.towerHalfX + 0.1, 0.08, 0.10, MAT.woodDark,
    0, L.towerTopY - 0.14, L.towerFrontZ + 0.04);

  /* ================= 花本（悬挂的程序卡） ================= */

  const bookG = new THREE.Group();
  root.add(bookG);

  const bookMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), MAT.book);
  bookMesh.position.set(0, L.bookTopY - 0.3, L.bookZ);
  bookMesh.castShadow = false;
  bookG.add(bookMesh);

  const bookTopRoller = addCylX(bookG, 0.032, L.bookWidth + 0.12, MAT.woodDark, 0, L.bookTopY, L.bookZ, 10);
  bookTopRoller.castShadow = true;

  const bookBottomRoller = addCylX(bookG, 0.028, L.bookWidth + 0.08, MAT.woodDark, 0, L.bookTopY - 0.5, L.bookZ, 10);
  bookBottomRoller.castShadow = true;

  // 吊花本的两根绳
  {
    const sg = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.42, L.towerTopY, L.bookZ),
      new THREE.Vector3(-0.42, L.bookTopY + 0.03, L.bookZ),
      new THREE.Vector3(0.42, L.towerTopY, L.bookZ),
      new THREE.Vector3(0.42, L.bookTopY + 0.03, L.bookZ),
    ]);
    const susp = new THREE.LineSegments(sg, MAT.cordLine);
    root.add(susp);
  }

  /* ================= 衢盘 / 衢脚 / 综 ================= */

  addCylX(root, 0.032, W + 0.2, MAT.woodDark, 0, L.quanY, L.quanZ, 10);
  // 衢盘两端的挂杆（示意其悬在花楼中）
  for (const sx of [-1, 1]) {
    addBox(root, 0.06, 0.06, Math.abs(L.quanZ - L.towerFrontZ) + 0.04, MAT.woodDark,
      sx * (W / 2 + 0.06), L.towerTopY - 0.20, (L.quanZ + L.towerFrontZ) / 2);
    addBox(root, 0.045, L.towerTopY - 0.20 - L.quanY, 0.045, MAT.woodDark,
      sx * (W / 2 + 0.06), (L.towerTopY - 0.20 + L.quanY) / 2, L.quanZ);
  }

  // 综的横杆（提综的线框）
  const harnessBar = addCylX(root, 0.022, W + 0.14, MAT.woodDark, 0, L.harnessY, L.heddleZ, 10);
  // 综杆两端的吊绳
  {
    const hg = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-(W / 2 + 0.12), L.harnessY, L.heddleZ),
      new THREE.Vector3(-(W / 2 + 0.16), L.quanY, L.quanZ),
      new THREE.Vector3(W / 2 + 0.12, L.harnessY, L.heddleZ),
      new THREE.Vector3(W / 2 + 0.16, L.quanY, L.quanZ),
    ]);
    root.add(new THREE.LineSegments(hg, MAT.cordLine));
  }

  /* ================= 经线 / 衢脚（动态） ================= */

  const weaveG = new THREE.Group();
  root.add(weaveG);

  let warpMesh = null;
  let cordMesh = null;
  let clothMesh = null;
  let clothPlaneRows = 0;
  let clothRowScale = clothBand / C.loom.weftDensityDef;

  function disposeLineMesh(mesh) {
    if (!mesh) return;
    weaveG.remove(mesh);
    mesh.geometry.dispose();
  }

  function rebuildWarp(book) {
    disposeLineMesh(warpMesh);
    disposeLineMesh(cordMesh);

    const cols = book.cols;
    const wg = new THREE.BufferGeometry();
    const wp = new Float32Array(cols * 4 * 3);
    wg.setAttribute('position', new THREE.BufferAttribute(wp, 3).setUsage(THREE.DynamicDrawUsage));
    warpMesh = new THREE.LineSegments(wg, MAT.warpLine);
    warpMesh.frustumCulled = false;
    weaveG.add(warpMesh);

    const cg = new THREE.BufferGeometry();
    const cp = new Float32Array(cols * 2 * 3);
    cg.setAttribute('position', new THREE.BufferAttribute(cp, 3).setUsage(THREE.DynamicDrawUsage));
    cordMesh = new THREE.LineSegments(cg, MAT.cordLine);
    cordMesh.frustumCulled = false;
    weaveG.add(cordMesh);
  }

  function applyWarpBits(book, rowBits) {
    if (!warpMesh || !cordMesh) return;
    const cols = book.cols;
    const wp = warpMesh.geometry.attributes.position.array;
    const cp = cordMesh.geometry.attributes.position.array;

    for (let i = 0; i < cols; i++) {
      const x = -W / 2 + (i + 0.5) * W / cols;
      const bit = rowBits[i] ? 1 : 0;
      // 提起来的经线穿过综眼向上；没提的落在下面。梭子从两者之间穿过。
      const yh = L.warpY + (bit ? 0.085 : -0.025);

      const o = i * 12;
      wp[o] = x; wp[o + 1] = L.warpY; wp[o + 2] = L.warpBeamZ;
      wp[o + 3] = x; wp[o + 4] = yh; wp[o + 5] = L.heddleZ;
      wp[o + 6] = x; wp[o + 7] = yh; wp[o + 8] = L.heddleZ;
      wp[o + 9] = x; wp[o + 10] = L.warpY; wp[o + 11] = L.fellZ;

      const q = i * 6;
      cp[q] = x * 0.78; cp[q + 1] = L.quanY; cp[q + 2] = L.quanZ;
      cp[q + 3] = x; cp[q + 4] = yh; cp[q + 5] = L.heddleZ;
    }

    warpMesh.geometry.attributes.position.needsUpdate = true;
    cordMesh.geometry.attributes.position.needsUpdate = true;
  }

  function rebuildClothPlane(weftDensity) {
    if (clothMesh) {
      weaveG.remove(clothMesh);
      clothMesh.geometry.dispose();
    }
    clothRowScale = clothBand / weftDensity;
    clothPlaneRows = Math.max(4, Math.floor(availableCloth / clothRowScale));
    const len = clothPlaneRows * clothRowScale;

    clothMesh = new THREE.Mesh(new THREE.PlaneGeometry(W, len), MAT.cloth);
    clothMesh.rotation.x = -Math.PI / 2;
    clothMesh.position.set(0, L.warpY + 0.001, L.fellZ + len / 2);
    clothMesh.receiveShadow = true;
    weaveG.add(clothMesh);
  }

  /* ================= 筘（打纬） ================= */

  const sleyG = new THREE.Group();
  sleyG.position.set(0, 0, L.reedZ);
  root.add(sleyG);

  addBox(sleyG, W + 0.18, 0.038, 0.055, MAT.woodDark, 0, L.warpY + 0.19, 0);
  addBox(sleyG, W + 0.18, 0.038, 0.055, MAT.woodDark, 0, L.warpY - 0.17, 0);
  {
    const nTeeth = 33;
    const toothGeo = box(0.012, 0.34, 0.02);
    const teeth = new THREE.InstancedMesh(toothGeo, MAT.bamboo, nTeeth);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < nTeeth; i++) {
      const x = -W / 2 + (i / (nTeeth - 1)) * W;
      m4.makeTranslation(x, L.warpY + 0.01, 0);
      teeth.setMatrixAt(i, m4);
    }
    teeth.instanceMatrix.needsUpdate = true;
    teeth.castShadow = true;
    teeth.receiveShadow = true;
    sleyG.add(teeth);
  }

  /* ================= 梭与纬线 ================= */

  const shuttleG = new THREE.Group();
  {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), MAT.shuttle);
    body.scale.set(2.35, 0.55, 0.62);
    body.castShadow = true;
    shuttleG.add(body);

    const bobbin = new THREE.Mesh(cyl(0.021, 0.021, 0.11, 8), MAT.weft);
    bobbin.rotation.z = Math.PI / 2;
    bobbin.position.y = 0.038;
    shuttleG.add(bobbin);
  }
  shuttleG.position.set(-W / 2 - 0.1, L.warpY + 0.02, L.shuttleZ);
  root.add(shuttleG);

  const weftLine = new THREE.Mesh(box(1, 0.008, 0.012), MAT.weftLine);
  weftLine.visible = false;
  root.add(weftLine);

  /* ================= 踏板 ================= */

  const pedalG = new THREE.Group();
  root.add(pedalG);
  addCylX(pedalG, 0.025, 0.9, MAT.iron, 0, 0.27, L.pedalZ, 8);
  const pedals = [];
  for (const sx of [-0.28, 0.28]) {
    const g = new THREE.Group();
    g.position.set(sx, 0.27, L.pedalZ);
    const board = new THREE.Mesh(box(0.16, 0.035, 0.62), MAT.wood);
    board.position.z = 0.28;
    board.castShadow = true;
    board.receiveShadow = true;
    g.add(board);
    // 踏板上方的脚踩横条
    const bar = new THREE.Mesh(box(0.2, 0.045, 0.06), MAT.woodDark);
    bar.position.set(0, 0.05, 0.56);
    bar.castShadow = true;
    g.add(bar);
    pedalG.add(g);
    pedals.push(g);
  }

  /* ================= 热点 ================= */

  const hotspotGeo = new THREE.SphereGeometry(0.045, 14, 10);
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
    book: addHotspot('book', 0, L.bookTopY - 0.3, L.bookZ + 0.035),
    tower: addHotspot('tower', 0, L.towerTopY + 0.22, towerZC),
    harness: addHotspot('harness', -(W / 2 + 0.13), L.harnessY + 0.06, L.heddleZ),
    warp: addHotspot('warp', -(W / 2 + 0.13), L.warpY + 0.08, -0.55),
    reed: addHotspot('reed', W / 2 + 0.13, L.warpY + 0.22, L.reedZ),
    shuttle: addHotspot('shuttle', 0, L.warpY + 0.12, L.shuttleZ),
    cloth: addHotspot('cloth', W / 2 + 0.14, L.warpY + 0.12, L.fellZ + 0.42),
    frame: addHotspot('frame', L.halfX, L.railY + 0.1, L.zFront - 0.5),
    treadle: addHotspot('treadle', 0.28, 0.42, L.pedalZ + 0.32),
  };

  /* ================= 剖切 ================= */

  // 沿 x 切：法向 (−1,0,0)，常数 = 切面 x。切掉 x > 切面 的一侧。
  const clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0.05);
  function setClipping(on, xPos) {
    clipPlane.constant = xPos;
    for (const m of clipMats) {
      m.clippingPlanes = on ? [clipPlane] : null;
      m.clipShadows = on;
      m.needsUpdate = true;
    }
  }

  /* ================= 花本 / 布面绘制 ================= */

  let lastBook = null;
  let lastRowIndex = -1;
  let lastRowsWoven = -1;
  let lastWeftDensity = -1;

  const BOOK_CELL = 8;
  const BOOK_TITLE_H = 30;
  const CLOTH_CELL_W = 8;

  function drawBook(book, rowIndex) {
    const cw = book.cols * BOOK_CELL;
    const ch = BOOK_TITLE_H + book.rows * BOOK_CELL;
    if (bookCanvas.width !== cw || bookCanvas.height !== ch) {
      bookCanvas.width = cw;
      bookCanvas.height = ch;
      // Canvas 尺寸变了，WebGL 纹理必须重新分配，否则 GPU 仍采样旧图。
      bookTex.dispose();
    }

    const g = bookCanvas.getContext('2d');
    g.fillStyle = '#17100a';
    g.fillRect(0, 0, cw, ch);

    g.fillStyle = '#f0e2c2';
    g.font = 'bold 18px "Noto Serif CJK SC", "Source Han Serif SC", "Songti SC", serif';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(`花本 · ${book.name}`, 8, BOOK_TITLE_H / 2);
    g.textAlign = 'right';
    g.fillText(`${rowIndex + 1} / ${book.rows}`, cw - 8, BOOK_TITLE_H / 2);

    for (let r = 0; r < book.rows; r++) {
      const y = BOOK_TITLE_H + r * BOOK_CELL;
      const row = book.data[r];
      for (let c = 0; c < book.cols; c++) {
        g.fillStyle = row[c] ? '#ecd9a8' : '#2a1a10';
        g.fillRect(c * BOOK_CELL, y, BOOK_CELL, BOOK_CELL);
      }
    }

    // 当前行高亮
    const hy = BOOK_TITLE_H + rowIndex * BOOK_CELL;
    g.fillStyle = 'rgba(240,170,70,0.35)';
    g.fillRect(0, hy, cw, BOOK_CELL);
    g.strokeStyle = '#f0b64a';
    g.lineWidth = 2;
    g.strokeRect(1, hy + 1, cw - 2, BOOK_CELL - 2);

    bookTex.needsUpdate = true;

    // 卡片保持宽高比；太长时按高度限制缩窄。
    let width = L.bookWidth;
    let height = width * (ch / cw);
    if (height > L.bookMaxHeight) {
      height = L.bookMaxHeight;
      width = height * (cw / ch);
    }
    bookMesh.scale.set(width, height, 1);
    bookMesh.position.set(0, L.bookTopY - height / 2, L.bookZ);
    bookBottomRoller.position.set(0, L.bookTopY - height - 0.015, L.bookZ);
    hs.book.position.set(width / 2 + 0.03, L.bookTopY - height / 2, L.bookZ + 0.04);
  }

  function drawCloth(book, rowsWoven) {
    if (!clothMesh) return;
    const nRows = clothPlaneRows;
    if (nRows <= 0) return;

    // 让贴图像素比例尽量接近场景里的经纬比例。
    const cellH = Math.max(2, Math.round(CLOTH_CELL_W * clothRowScale * book.cols / W));
    const cw = book.cols * CLOTH_CELL_W;
    const ch = nRows * cellH;
    if (clothCanvas.width !== cw || clothCanvas.height !== ch) {
      clothCanvas.width = cw;
      clothCanvas.height = ch;
      clothTex.dispose();
    }

    const g = clothCanvas.getContext('2d');
    g.fillStyle = '#1a120c';
    g.fillRect(0, 0, cw, ch);

    for (let j = 0; j < nRows; j++) {
      const pick = rowsWoven - 1 - j;
      // 尚未织到的行用环回索引预置：这是「织样」显示，不是实时织机动力学。
      const idx = ((pick % book.rows) + book.rows) % book.rows;
      const row = book.data[idx];
      const y = j * cellH;

      for (let c = 0; c < book.cols; c++) {
        const bit = row[c];
        g.fillStyle = bit ? '#d9c8a0' : '#6f3028';
        g.fillRect(c * CLOTH_CELL_W, y, CLOTH_CELL_W, cellH);

        // 一点织物质感：经浮长画竖线，纬浮长画横线。
        if (cellH >= 4) {
          g.fillStyle = bit ? 'rgba(255,246,214,0.20)' : 'rgba(28,10,7,0.20)';
          if (bit) g.fillRect(c * CLOTH_CELL_W + (CLOTH_CELL_W >> 1), y, 1, cellH);
          else g.fillRect(c * CLOTH_CELL_W, y + (cellH >> 1), CLOTH_CELL_W, 1);
        }
      }
    }

    // 最新一梭（靠织口）略提亮，方便看出布面正在「长出来」。
    if (rowsWoven > 0) {
      g.fillStyle = 'rgba(255,222,160,0.15)';
      g.fillRect(0, 0, cw, cellH);
    }

    clothTex.needsUpdate = true;
  }

  /* ================= 参数变化同步 ================= */

  function sync(d) {
    const book = sim.book;
    const bookChanged = book !== lastBook;
    if (bookChanged) {
      lastBook = book;
      rebuildWarp(book);
    }

    if (d.weftDensity !== lastWeftDensity) {
      lastWeftDensity = d.weftDensity;
      rebuildClothPlane(d.weftDensity);
      lastRowsWoven = -1;
    }

    if (bookChanged || d.rowIndex !== lastRowIndex) {
      lastRowIndex = d.rowIndex;
      drawBook(book, d.rowIndex);
      applyWarpBits(book, book.data[d.rowIndex]);
    }

    if (bookChanged || d.rowsWoven !== lastRowsWoven) {
      lastRowsWoven = d.rowsWoven;
      drawCloth(book, d.rowsWoven);
    }
  }

  /* ================= 每帧更新 ================= */

  function update(dt, d) {
    sync(d);

    const side = W / 2 + 0.1;
    const u = clamp(d.pickPhase ?? 0, 0, 0.9999);
    const dir = (d.rowsWoven % 2 === 0) ? 1 : -1;
    const cross = clamp((u - 0.04) / 0.48, 0, 1);
    const sx = dir * (-side + 2 * side * cross);
    shuttleG.position.set(sx, L.warpY + 0.02, L.shuttleZ);

    // 纬线：从出发侧拉到梭子当前位置，打纬后隐去。
    const startX = -dir * side;
    const len = Math.abs(sx - startX);
    const lineOn = u > 0.04 && u < 0.55 && len > 0.01;
    weftLine.visible = lineOn;
    if (lineOn) {
      weftLine.scale.x = len;
      weftLine.position.set((sx + startX) / 2, L.warpY + 0.032, L.shuttleZ - 0.012);
    }

    // 筘（打纬）：在梭子穿过之后向前一击。
    let beat = 0;
    if (u > 0.55 && u < 0.8) beat = Math.sin(Math.PI * (u - 0.55) / 0.25);
    sleyG.position.z = L.reedZ + 0.055 * beat;

    // 踏板交替
    const swing = Math.sin(TAU * u);
    pedals[0].rotation.x = 0.11 * swing;
    pedals[1].rotation.x = -0.11 * swing;

    // 梭子的热点跟着走
    hs.shuttle.position.set(sx, L.warpY + 0.12, L.shuttleZ + 0.02);
  }

  function onParam() {
    sync(sim.derive());
  }

  // 初始化：先画一遍（主程序随后会 spinUp，再逐帧刷新）。
  sync(sim.derive());

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam,
  };
}
