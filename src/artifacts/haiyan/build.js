/**
 * 海盐三维场景
 *
 * 坐标：X 自左向右为工艺链（海水 → 布灰场 → 淋卤坑/缸 → 晒盐池 → 牢盆与盐灶 → 盐堆），
 * Y 向上，Z 为横向。晒池成排铺在后方，牢盆与盐堆在前方，便于全景与剖视。
 *
 * 几何自洽：
 *   · 晒池、淋卤坑、牢盆、盐堆的位置与尺寸全部来自 CONST.layout；
 *   · 晒场总面积 = 8 × 2.0 × 1.7 = 27.2 m²，与模型里的 sunCap 同源；
 *   · 晒池水深 6 cm、每池 204 L，与模型周期同源；
 *   · 牢盆 360 L、装卤 80%、每锅 4 h，与模型容量同源；
 *   · 盐堆高度随 d.saltPerDay / CONST.layout.salt.refKg 缩放。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture,
  box, cyl, makeCanvas, makeWater,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const Y_AXIS = new THREE.Vector3(0, 1, 0);

/** 把一根「高度为 1」的杆件摆到两点之间。 */
function setBar(mesh, a, b) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(1e-4, dir.length());
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(Y_AXIS, dir.normalize());
  mesh.scale.set(1, len, 1);
}

/** 两点之间的方木/板条。 */
function makeBeam(a, b, w, t, mat) {
  const m = new THREE.Mesh(box(w, 1, t), mat);
  setBar(m, a, b);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 灶身砖纹（程序化，局部使用）。 */
function brickTexture() {
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  g.fillStyle = '#b89a7b';
  g.fillRect(0, 0, 256, 256);
  const rowH = 32;
  const brickW = 64;
  for (let r = 0; r < 8; r++) {
    const y = r * rowH;
    const off = (r % 2) * (brickW / 2);
    for (let col = -1; col < 5; col++) {
      const x = col * brickW + off;
      const v = 0.82 + ((r * 5 + col * 11) % 13) / 60;
      g.fillStyle = `rgb(${Math.round(142 * v)},${Math.round(102 * v)},${Math.round(74 * v)})`;
      g.fillRect(x + 2, y + 2, brickW - 4, rowH - 4);
    }
  }
  g.strokeStyle = '#cdb99c';
  g.lineWidth = 2;
  for (let r = 0; r <= 8; r++) {
    g.beginPath();
    g.moveTo(0, r * rowH);
    g.lineTo(256, r * rowH);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 1.4);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function panCenter(col, row) {
  const P = CONST.layout.pan;
  return {
    x: P.x0 + P.w / 2 + col * (P.w + P.gapX),
    z: P.z0 + P.d / 2 + row * (P.d + P.gapZ),
  };
}

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const C = CONST;
  const L = C.layout;
  const SEA = L.sea;
  const ASH = L.ash;
  const LEACH = L.leach;
  const PAN = L.pan;
  const STOVE = L.stove;
  const SALT = L.salt;

  /* ================= 材质 ================= */

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texReed = woodTexture('#c7b27a', '#8a774a');
  const texStone = stoneTexture();
  const texStoneDark = stoneTexture('#77726a', '#4c4842');
  const texGround = groundTexture();
  const texBrick = brickTexture();

  const MAT = {
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    rope: new THREE.MeshStandardMaterial({ color: 0xb49a6a, roughness: 0.96, metalness: 0 }),
    reed: new THREE.MeshStandardMaterial({ map: texReed, roughness: 0.92, metalness: 0, side: THREE.DoubleSide }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.94, metalness: 0 }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStoneDark, roughness: 0.95, metalness: 0 }),
    earth: new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1.0 }),
    brick: new THREE.MeshStandardMaterial({ map: texBrick, roughness: 0.95, metalness: 0 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.55, metalness: 0.75 }),
    ironDS: new THREE.MeshStandardMaterial({
      color: 0x3a3a3e, roughness: 0.55, metalness: 0.75, side: THREE.DoubleSide,
    }),
    char: new THREE.MeshStandardMaterial({ color: 0x231b15, roughness: 1 }),
    fire: new THREE.MeshBasicMaterial({ color: 0xff7a2a }),
    ember: new THREE.MeshBasicMaterial({ color: 0xffb04a }),
    steam: new THREE.MeshBasicMaterial({ color: 0xe8e3d2, transparent: true, opacity: 0.15, depthWrite: false }),
    drop: new THREE.MeshStandardMaterial({
      color: 0x9fc4cf, roughness: 0.1, metalness: 0.05, transparent: true, opacity: 0.85,
    }),
    stream: new THREE.MeshStandardMaterial({
      color: 0x8fb7c2, roughness: 0.15, metalness: 0.02, transparent: true, opacity: 0.66, depthWrite: false,
    }),
    panWater: new THREE.MeshStandardMaterial({
      color: 0x7fb0b2, roughness: 0.16, metalness: 0.02, transparent: true, opacity: 0.78,
    }),
    brine: new THREE.MeshStandardMaterial({
      color: 0x4f7f8a, roughness: 0.25, metalness: 0.02, transparent: true, opacity: 0.86,
    }),
    deepBrine: new THREE.MeshStandardMaterial({
      color: 0x3e6b70, roughness: 0.22, metalness: 0.02, transparent: true, opacity: 0.9,
    }),
    salt: new THREE.MeshStandardMaterial({ color: 0xf3f0e7, roughness: 0.96, metalness: 0 }),
    crust: new THREE.MeshStandardMaterial({ color: 0xf8f5ec, roughness: 0.9, metalness: 0 }),
    saltBag: new THREE.MeshStandardMaterial({ color: 0xe5decf, roughness: 0.98, metalness: 0 }),
    saltGrain: new THREE.MeshBasicMaterial({ color: 0xfbf8ee }),
    ash: new THREE.MeshStandardMaterial({ color: 0xa9a59a, roughness: 1.0 }),
    ashDark: new THREE.MeshStandardMaterial({ color: 0x7a756b, roughness: 1.0 }),
    saltFlower: new THREE.MeshStandardMaterial({ color: 0xf7f4e8, roughness: 0.9 }),
    seed: new THREE.MeshStandardMaterial({ color: 0x8a6a3e, roughness: 1.0 }),
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1.0 }),
    wetSand: new THREE.MeshStandardMaterial({ color: 0x8a7d63, roughness: 0.8, metalness: 0.02 }),
    rock: new THREE.MeshStandardMaterial({ map: texStone, color: 0x9b9488, roughness: 0.98 }),
    grass: new THREE.MeshStandardMaterial({ color: 0x6e7a4a, roughness: 1, side: THREE.DoubleSide }),
    hotspot: new THREE.MeshBasicMaterial({ color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false }),
  };

  const clipMats = [];
  const reg = (m) => { if (m && !clipMats.includes(m)) clipMats.push(m); return m; };
  for (const k of [
    'wood', 'woodDark', 'rope', 'reed', 'stone', 'stoneDark', 'earth', 'brick',
    'iron', 'ironDS', 'char', 'fire', 'ember', 'panWater', 'brine', 'deepBrine',
    'salt', 'crust', 'saltBag', 'ash', 'ashDark', 'saltFlower', 'seed',
    'wetSand', 'rock', 'grass',
  ]) reg(MAT[k]);

  /* ================= 地面、海岸与海水 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(48, 28), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  root.add(ground);

  // 潮线附近的湿沙带
  {
    const wet = new THREE.Mesh(new THREE.PlaneGeometry(1.35, SEA.d), MAT.wetSand);
    wet.rotation.x = -Math.PI / 2;
    wet.position.set(SEA.shoreX + 0.05, 0.004, 0);
    wet.receiveShadow = true;
    root.add(wet);
  }

  const { material: seaMat, uniforms: seaU } = makeWater({
    color: 0x3f707a, foam: 0xdfe9e6,
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(SEA.w, SEA.d, 36, 22), seaMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(SEA.x, SEA.waterY, SEA.z);
  root.add(sea);

  // 潮水冲上来的几道浅色水线（晒场边的「潮波浅被地」）
  {
    const foamMat = new THREE.MeshBasicMaterial({
      color: 0xdfe9e6, transparent: true, opacity: 0.2, depthWrite: false,
    });
    for (let i = 0; i < 3; i++) {
      const line = new THREE.Mesh(
        new THREE.PlaneGeometry(2.6, 0.06 + i * 0.025),
        foamMat,
      );
      line.rotation.x = -Math.PI / 2;
      line.position.set(SEA.shoreX - 0.45 - i * 0.55, 0.028 + i * 0.004, -3.2 + i * 2.6);
      root.add(line);
    }
  }

  /* ================= 布灰场（高堰地） ================= */

  const ashRake = new THREE.Group();
  {
    const base = new THREE.Mesh(box(ASH.w + 0.26, 0.10, ASH.d + 0.2), MAT.earth);
    base.position.set(ASH.x, 0.05, ASH.z);
    base.castShadow = true; base.receiveShadow = true;
    root.add(base);

    // 成垄的灰：稻麦稿灰、芦茅灰寸许
    const strips = 6;
    for (let i = 0; i < strips; i++) {
      const z = ASH.z - ASH.d / 2 + 0.42 + i * ((ASH.d - 0.84) / (strips - 1));
      const strip = new THREE.Mesh(box(ASH.w - 0.18, 0.018, 0.38), MAT.ash);
      strip.position.set(ASH.x + (i % 2 ? 0.05 : -0.05), 0.112, z);
      strip.castShadow = false; strip.receiveShadow = true;
      root.add(strip);
      const strip2 = new THREE.Mesh(box(ASH.w - 0.55, 0.014, 0.13), MAT.ashDark);
      strip2.position.set(ASH.x - (i % 2 ? 0.12 : -0.04), 0.118, z + 0.18);
      strip2.receiveShadow = true;
      root.add(strip2);
    }

    // 盐茅：灰中冒出的白色盐霜（示意）
    const rnd = seeded(431);
    const flowerGeo = new THREE.ConeGeometry(0.032, 0.13, 4);
    for (let i = 0; i < 22; i++) {
      const m = new THREE.Mesh(flowerGeo, MAT.saltFlower);
      m.position.set(
        ASH.x + (rnd() - 0.5) * (ASH.w - 0.45),
        0.17 + rnd() * 0.04,
        ASH.z + (rnd() - 0.5) * (ASH.d - 0.5),
      );
      m.rotation.y = rnd() * TAU;
      m.scale.setScalar(0.7 + rnd() * 0.6);
      root.add(m);
    }

    // 立着的木耙
    const handle = new THREE.Mesh(cyl(0.025, 0.032, 1.75, 8), MAT.wood);
    handle.position.y = 0.875;
    handle.castShadow = true;
    ashRake.add(handle);
    const head = new THREE.Mesh(box(0.86, 0.07, 0.09), MAT.woodDark);
    head.position.y = 0.04;
    head.castShadow = true;
    ashRake.add(head);
    for (let i = -2; i <= 2; i++) {
      const tooth = new THREE.Mesh(box(0.035, 0.16, 0.035), MAT.woodDark);
      tooth.position.set(i * 0.17, -0.08, 0);
      ashRake.add(tooth);
    }
    ashRake.position.set(ASH.x + 0.55, 0.14, ASH.z + 1.25);
    ashRake.rotation.z = 0.3;
    ashRake.rotation.x = -0.12;
    root.add(ashRake);
  }

  /* ================= 淋卤：浅坑、芦席架、深缸 ================= */

  let leachStream;
  const leachDrops = [];
  const leachVatBrine = (() => {
    const pit = LEACH.pit;
    const pitGroup = new THREE.Group();
    pitGroup.position.set(LEACH.x, 0, LEACH.z);
    root.add(pitGroup);

    // 浅坑：四周土埂 + 深色坑底 + 一层卤水
    const rimMat = MAT.earth;
    const pitRimH = pit.rimH;
    for (const [w, d, x, z] of [
      [pit.w + 0.22, 0.12, 0, pit.d / 2 + 0.06],
      [pit.w + 0.22, 0.12, 0, -pit.d / 2 - 0.06],
      [0.12, pit.d, pit.w / 2 + 0.06, 0],
      [0.12, pit.d, -pit.w / 2 - 0.06, 0],
    ]) {
      const m = new THREE.Mesh(box(w, pitRimH, d), rimMat);
      m.position.set(x, pitRimH / 2, z);
      m.castShadow = true; m.receiveShadow = true;
      pitGroup.add(m);
    }
    const bottom = new THREE.Mesh(box(pit.w, 0.04, pit.d), MAT.ashDark);
    bottom.position.y = 0.02;
    pitGroup.add(bottom);
    const shallowBrine = new THREE.Mesh(
      new THREE.PlaneGeometry(pit.w - 0.16, pit.d - 0.16),
      MAT.brine,
    );
    shallowBrine.rotation.x = -Math.PI / 2;
    shallowBrine.position.y = pit.waterY;
    pitGroup.add(shallowBrine);

    // 竹木架 + 芦席：架在浅坑上，四周堆灰作堤
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const post = new THREE.Mesh(cyl(0.03, 0.035, LEACH.rack.h, 7), MAT.wood);
      post.position.set(
        sx * (LEACH.rack.w / 2 + 0.02),
        LEACH.rack.h / 2,
        sz * (LEACH.rack.d / 2 + 0.02),
      );
      post.castShadow = true;
      pitGroup.add(post);
    }
    const matMesh = new THREE.Mesh(
      box(LEACH.rack.w, 0.035, LEACH.rack.d),
      MAT.reed,
    );
    matMesh.position.y = LEACH.rack.h + 0.02;
    matMesh.castShadow = true; matMesh.receiveShadow = true;
    pitGroup.add(matMesh);

    // 四周隆起作堤形
    const bankW = 0.13;
    const bank = [
      [LEACH.rack.w + bankW * 2, 0.08, bankW, 0, LEACH.rack.d / 2 + bankW / 2],
      [LEACH.rack.w + bankW * 2, 0.08, bankW, 0, -LEACH.rack.d / 2 - bankW / 2],
      [bankW, 0.08, LEACH.rack.d, LEACH.rack.w / 2 + bankW / 2, 0],
      [bankW, 0.08, LEACH.rack.d, -LEACH.rack.w / 2 - bankW / 2, 0],
    ];
    for (const [w, h, d, x, z] of bank) {
      const m = new THREE.Mesh(box(w, h, d), MAT.ash);
      m.position.set(x, LEACH.rack.h + 0.06, z);
      m.castShadow = true;
      pitGroup.add(m);
    }
    const mound = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.22, 14), MAT.ash);
    mound.position.set(0.05, LEACH.rack.h + 0.16, 0.02);
    mound.castShadow = true;
    pitGroup.add(mound);
    const mound2 = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8), MAT.ashDark);
    mound2.position.set(-0.28, LEACH.rack.h + 0.10, 0.18);
    mound2.scale.set(1.4, 0.45, 1.0);
    pitGroup.add(mound2);

    // 灌淋的海水：一只斜桶 + 细流
    const bucketG = new THREE.Group();
    bucketG.position.set(LEACH.bucket.x, LEACH.bucket.y, LEACH.bucket.z);
    bucketG.rotation.z = -0.7;
    bucketG.rotation.x = 0.28;
    const bucketWall = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.15, 0.34, 14, 1, true),
      MAT.wood,
    );
    bucketWall.castShadow = true;
    bucketG.add(bucketWall);
    const bucketBottom = new THREE.Mesh(cyl(0.15, 0.15, 0.03, 14), MAT.woodDark);
    bucketBottom.position.y = -0.17;
    bucketG.add(bucketBottom);
    const bucketBand = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.012, 5, 18), MAT.iron);
    bucketBand.rotation.x = Math.PI / 2;
    bucketBand.position.y = 0.05;
    bucketG.add(bucketBand);
    root.add(bucketG);

    leachStream = new THREE.Mesh(cyl(0.018, 0.024, 1, 8), MAT.stream);
    setBar(
      leachStream,
      new THREE.Vector3(LEACH.bucket.x + 0.16, LEACH.bucket.y - 0.08, LEACH.bucket.z + 0.16),
      new THREE.Vector3(LEACH.x, LEACH.rack.h + 0.25, LEACH.z),
    );
    root.add(leachStream);

    // 深缸：受浅坑所淋之汁（原文「深者深七、八尺」，此处以缸示意）
    const vat = LEACH.vat;
    const vatWall = new THREE.Mesh(
      new THREE.CylinderGeometry(vat.r, vat.r + 0.04, vat.h, 26, 1, true),
      MAT.wood,
    );
    vatWall.position.set(vat.x, vat.h / 2, vat.z);
    vatWall.castShadow = true; vatWall.receiveShadow = true;
    root.add(vatWall);
    const vatBottom = new THREE.Mesh(cyl(vat.r + 0.04, vat.r + 0.04, 0.06, 26), MAT.woodDark);
    vatBottom.position.set(vat.x, 0.03, vat.z);
    vatBottom.castShadow = true;
    root.add(vatBottom);
    for (let i = 0; i < 2; i++) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(vat.r + 0.015, 0.022, 6, 26), MAT.iron);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.set(vat.x, vat.h * (0.32 + i * 0.4), vat.z);
      root.add(hoop);
    }
    const vatBrine = new THREE.Mesh(new THREE.CircleGeometry(vat.r - 0.05, 26), MAT.deepBrine);
    vatBrine.rotation.x = -Math.PI / 2;
    vatBrine.position.set(vat.x, vat.waterY, vat.z);
    root.add(vatBrine);

    // 一只靠在缸边的木勺
    const ladleHandle = new THREE.Mesh(cyl(0.018, 0.022, 1.25, 7), MAT.wood);
    ladleHandle.position.set(vat.x - 0.5, 0.62, vat.z + 0.28);
    ladleHandle.rotation.z = 0.55;
    ladleHandle.rotation.x = 0.25;
    ladleHandle.castShadow = true;
    root.add(ladleHandle);
    const ladleCup = new THREE.Mesh(cyl(0.13, 0.1, 0.16, 12, 1, true), MAT.wood);
    ladleCup.position.set(vat.x - 0.82, 0.18, vat.z + 0.36);
    ladleCup.rotation.z = 0.55;
    ladleCup.castShadow = true;
    root.add(ladleCup);
    return vatBrine;
  })();

  /* ================= 晒盐池（成排的浅池） ================= */

  const panWaters = [];
  const crustGroup = new THREE.Group();
  const crystalPan = panCenter(0, 1);
  {
    for (let row = 0; row < PAN.rows; row++) {
      for (let col = 0; col < PAN.cols; col++) {
        const c = panCenter(col, row);

        const floor = new THREE.Mesh(box(PAN.w, 0.04, PAN.d), MAT.ashDark);
        floor.position.set(c.x, 0.02, c.z);
        floor.receiveShadow = true;
        root.add(floor);

        for (const [w, h, d, x, z] of [
          [PAN.w + PAN.rimW * 2, PAN.rimH, PAN.rimW, 0, PAN.d / 2 + PAN.rimW / 2],
          [PAN.w + PAN.rimW * 2, PAN.rimH, PAN.rimW, 0, -PAN.d / 2 - PAN.rimW / 2],
          [PAN.rimW, PAN.rimH, PAN.d, PAN.w / 2 + PAN.rimW / 2, 0],
          [PAN.rimW, PAN.rimH, PAN.d, -PAN.w / 2 - PAN.rimW / 2, 0],
        ]) {
          const m = new THREE.Mesh(box(w, h, d), MAT.earth);
          m.position.set(c.x + x, h / 2, c.z + z);
          m.castShadow = true; m.receiveShadow = true;
          root.add(m);
        }

        const water = new THREE.Mesh(
          new THREE.PlaneGeometry(PAN.w - 0.08, PAN.d - 0.08),
          MAT.panWater,
        );
        water.rotation.x = -Math.PI / 2;
        water.position.set(c.x, 0.095, c.z);
        root.add(water);
        panWaters.push({ mesh: water, phase: (row * PAN.cols + col) * 0.7, baseY: 0.095 });
      }
    }

    // 盐霜：晒池里的白色结晶（太阳路线）
    crustGroup.position.set(crystalPan.x, 0.10, crystalPan.z);
    root.add(crustGroup);
    const rnd = seeded(912);
    for (let i = 0; i < 9; i++) {
      const patch = new THREE.Mesh(
        box(0.26 + rnd() * 0.3, 0.014, 0.16 + rnd() * 0.2),
        MAT.crust,
      );
      patch.position.set(
        (rnd() - 0.5) * (PAN.w - 0.6),
        0.004,
        (rnd() - 0.5) * (PAN.d - 0.5),
      );
      patch.rotation.y = (rnd() - 0.5) * 0.6;
      patch.receiveShadow = true;
      crustGroup.add(patch);
    }
    for (let i = 0; i < 4; i++) {
      const crystal = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.075 + rnd() * 0.05, 0),
        MAT.salt,
      );
      crystal.position.set(
        (rnd() - 0.5) * (PAN.w - 0.8),
        0.035,
        (rnd() - 0.5) * (PAN.d - 0.6),
      );
      crystal.rotation.set(rnd() * 3, rnd() * TAU, rnd() * 3);
      crystal.castShadow = true;
      crustGroup.add(crystal);
    }
  }

  // 晒场上的盐耙（日晒时来回耙盐）
  const panRake = new THREE.Group();
  {
    const handle = new THREE.Mesh(cyl(0.022, 0.026, 1.25, 7), MAT.wood);
    handle.position.y = 0.625;
    handle.castShadow = true;
    panRake.add(handle);
    const head = new THREE.Mesh(box(0.62, 0.06, 0.08), MAT.woodDark);
    head.position.y = 0.03;
    head.castShadow = true;
    panRake.add(head);
    for (let i = -2; i <= 2; i++) {
      const tooth = new THREE.Mesh(box(0.03, 0.13, 0.03), MAT.woodDark);
      tooth.position.set(i * 0.13, -0.06, 0);
      panRake.add(tooth);
    }
    panRake.position.set(crystalPan.x + 0.3, 0.14, crystalPan.z + 0.2);
    panRake.rotation.z = 0.55;
    panRake.rotation.x = -0.15;
    root.add(panRake);
  }

  /* ================= 牢盆与盐灶 ================= */

  const flames = [];
  let fireLight;
  let potBrine;
  let stirG;
  let seedBowl;
  {
    // 石基
    const plinth = new THREE.Mesh(box(STOVE.w + 0.24, 0.16, STOVE.d + 0.24), MAT.stone);
    plinth.position.set(STOVE.x, 0.08, STOVE.z);
    plinth.castShadow = true; plinth.receiveShadow = true;
    root.add(plinth);

    // 砖砌灶身
    const bodyH = STOVE.hearthH - 0.16;
    const body = new THREE.Mesh(box(STOVE.w, bodyH, STOVE.d), MAT.brick);
    body.position.set(STOVE.x, 0.16 + bodyH / 2, STOVE.z);
    body.castShadow = true; body.receiveShadow = true;
    root.add(body);

    // 牢盆（旋转体）：底平如盂，四周高尺二寸
    const profile = [
      [0.0, 0.0], [0.58, 0.02], [0.88, 0.10], [1.0, 0.22], [1.0, 0.32],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const pot = new THREE.Mesh(new THREE.LatheGeometry(profile, 36), MAT.ironDS);
    pot.position.set(STOVE.x, STOVE.hearthH - 0.02, STOVE.z);
    pot.castShadow = true; pot.receiveShadow = true;
    root.add(pot);

    const potRim = new THREE.Mesh(
      new THREE.TorusGeometry(STOVE.potR, 0.04, 8, 38),
      MAT.iron,
    );
    potRim.rotation.x = Math.PI / 2;
    potRim.position.set(STOVE.x, STOVE.hearthH + STOVE.potDepth - 0.02, STOVE.z);
    potRim.castShadow = true;
    root.add(potRim);

    potBrine = new THREE.Mesh(
      new THREE.CircleGeometry(STOVE.potR - 0.08, 36),
      MAT.brine,
    );
    potBrine.rotation.x = -Math.PI / 2;
    potBrine.position.set(STOVE.x, STOVE.brineY, STOVE.z);
    root.add(potBrine);

    // 前脸火口：三眼（原文多者十二三眼、少者七八眼，这里取三眼示意）
    const mouthZ = STOVE.z + STOVE.d / 2 + 0.015;
    for (let i = 0; i < STOVE.fireMouths; i++) {
      const dx = (i - (STOVE.fireMouths - 1) / 2) * 0.64;
      const mouth = new THREE.Mesh(box(0.46, 0.30, 0.045), MAT.char);
      mouth.position.set(STOVE.x + dx, 0.47, mouthZ);
      root.add(mouth);

      const ember = new THREE.Mesh(box(0.36, 0.08, 0.035), MAT.ember);
      ember.position.set(STOVE.x + dx, 0.35, mouthZ + 0.03);
      root.add(ember);

      for (const fx of [-0.1, 0.1]) {
        const f = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.34, 6), MAT.fire);
        f.position.set(STOVE.x + dx + fx, 0.33, mouthZ + 0.09);
        f.userData.baseY = f.position.y;
        f.userData.phase = i * 1.7 + fx * 9;
        root.add(f);
        flames.push(f);
      }
    }

    fireLight = new THREE.PointLight(0xff8a3c, 1.4, 7.2, 2);
    fireLight.position.set(STOVE.x, 0.55, STOVE.z + STOVE.d / 2 + 0.7);
    root.add(fireLight);

    // 搅拌桨：皂角糠投入后「搅和」
    stirG = new THREE.Group();
    stirG.position.set(STOVE.x, 0, STOVE.z);
    const rod = new THREE.Mesh(cyl(0.035, 0.04, 0.95, 9), MAT.woodDark);
    rod.position.y = 1.48;
    rod.castShadow = true;
    stirG.add(rod);
    const cross = new THREE.Mesh(box(0.95, 0.08, 0.09), MAT.woodDark);
    cross.position.y = 1.10;
    cross.castShadow = true;
    stirG.add(cross);
    for (const sx of [-0.32, 0.32]) {
      const blade = new THREE.Mesh(box(0.16, 0.2, 0.06), MAT.wood);
      blade.position.set(sx, 1.04, 0);
      cross.castShadow = true;
      stirG.add(blade);
    }
    const knob = new THREE.Mesh(cyl(0.08, 0.07, 0.12, 10), MAT.wood);
    knob.position.y = 1.99;
    stirG.add(knob);
    root.add(stirG);

    // 皂角、粟米糠的小木碗（加了才显示）
    seedBowl = new THREE.Group();
    seedBowl.position.set(STOVE.x - 1.35, 0, STOVE.z + 0.52);
    const bowl = new THREE.Mesh(cyl(0.17, 0.13, 0.14, 14, 1, true), MAT.wood);
    bowl.position.y = 0.07;
    bowl.castShadow = true;
    seedBowl.add(bowl);
    const bowlBottom = new THREE.Mesh(cyl(0.13, 0.13, 0.025, 14), MAT.woodDark);
    bowlBottom.position.y = 0.012;
    seedBowl.add(bowlBottom);
    const seed = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 8), MAT.seed);
    seed.position.y = 0.12;
    seed.scale.set(1.0, 0.36, 1.0);
    seedBowl.add(seed);
    root.add(seedBowl);
  }

  /* ================= 柴垛 ================= */

  {
    const rnd = seeded(2026);
    const logGeo = cyl(0.075, 0.085, 0.85, 9);
    for (let i = 0; i < 8; i++) {
      const row = Math.floor(i / 3);
      const col = i % 3;
      const m = new THREE.Mesh(logGeo, MAT.wood);
      m.rotation.z = Math.PI / 2;
      m.rotation.y = 0.12 * (rnd() - 0.5);
      m.position.set(
        L.woodpile.x - 0.42 + col * 0.43,
        0.09 + row * 0.16,
        L.woodpile.z + (rnd() - 0.5) * 0.18,
      );
      m.castShadow = true; m.receiveShadow = true;
      root.add(m);
    }
  }

  /* ================= 盐堆、盐袋与盐粒 ================= */

  const saltPile = new THREE.Group();
  saltPile.position.set(SALT.x, 0, SALT.z);
  root.add(saltPile);
  {
    const mound = new THREE.Mesh(
      new THREE.ConeGeometry(SALT.pileR, SALT.pileH, 26, 3),
      MAT.salt,
    );
    mound.position.y = SALT.pileH / 2;
    mound.castShadow = true; mound.receiveShadow = true;
    saltPile.add(mound);

    const mound2 = new THREE.Mesh(
      new THREE.ConeGeometry(SALT.pileR * 0.46, SALT.pileH * 0.55, 18, 2),
      MAT.salt,
    );
    mound2.position.set(0.42, SALT.pileH * 0.27, 0.2);
    mound2.castShadow = true;
    saltPile.add(mound2);

    const rnd = seeded(901);
    for (let i = 0; i < 8; i++) {
      const c = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.055 + rnd() * 0.035, 0),
        MAT.salt,
      );
      const a = rnd() * TAU;
      const r = SALT.pileR * (0.35 + rnd() * 0.65);
      c.position.set(Math.cos(a) * r, 0.06 + rnd() * 0.05, Math.sin(a) * r * 0.8);
      c.rotation.set(rnd(), rnd() * TAU, rnd());
      saltPile.add(c);
    }
  }

  // 盐袋
  {
    const rnd = seeded(3141);
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 8), MAT.saltBag);
      body.scale.set(1.0, 0.62, 1.35);
      body.castShadow = true; body.receiveShadow = true;
      g.add(body);
      const neck = new THREE.Mesh(cyl(0.06, 0.09, 0.16, 8), MAT.saltBag);
      neck.position.set(0, 0.16, 0.24);
      neck.rotation.x = 0.4;
      neck.castShadow = true;
      g.add(neck);
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 5, 12), MAT.rope);
      tie.position.set(0, 0.24, 0.3);
      tie.rotation.x = 0.4;
      g.add(tie);
      g.position.set(
        SALT.x - 0.95 + (i % 3) * 0.5 + (rnd() - 0.5) * 0.12,
        0.16,
        SALT.z + 0.85 + Math.floor(i / 3) * 0.45,
      );
      g.rotation.y = (rnd() - 0.5) * 0.8;
      root.add(g);
    }
  }

  /* ================= 粒子：蒸汽、水滴、盐粒 ================= */

  const steamParticles = [];
  {
    const geo = new THREE.SphereGeometry(0.15, 8, 6);
    const rnd = seeded(63);
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(geo, MAT.steam);
      m.userData.phase = i / 16;
      m.userData.baseX = STOVE.x + (rnd() - 0.5) * 0.95;
      m.userData.baseZ = STOVE.z + (rnd() - 0.5) * 0.85;
      m.position.set(m.userData.baseX, STOVE.brineY + 0.1, m.userData.baseZ);
      root.add(m);
      steamParticles.push(m);
    }
  }

  {
    const geo = new THREE.SphereGeometry(0.026, 7, 5);
    const rnd = seeded(82);
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(geo, MAT.drop);
      m.userData.phase = i / 12;
      m.userData.x = LEACH.x + (rnd() - 0.5) * (LEACH.rack.w - 0.3);
      m.userData.z = LEACH.z + (rnd() - 0.5) * (LEACH.rack.d - 0.3);
      m.userData.y0 = LEACH.rack.h - 0.03;
      m.userData.y1 = LEACH.pit.waterY;
      root.add(m);
      leachDrops.push(m);
    }
  }

  const saltGrains = [];
  {
    const geo = new THREE.SphereGeometry(0.02, 6, 4);
    const rnd = seeded(178);
    for (let i = 0; i < 20; i++) {
      const m = new THREE.Mesh(geo, MAT.saltGrain);
      m.userData.phase = i / 20;
      m.userData.x = SALT.x + (rnd() - 0.5) * SALT.pileR * 1.5;
      m.userData.z = SALT.z + (rnd() - 0.5) * SALT.pileR * 1.2;
      m.userData.y0 = 0.32 + rnd() * 0.38;
      root.add(m);
      saltGrains.push(m);
    }
  }

  /* ================= 环境：石块、草与海边芦苇 ================= */

  {
    const rnd = seeded(2027);
    const rockGeo = new THREE.IcosahedronGeometry(0.22, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, MAT.rock, 48);
    const grassGeo = new THREE.ConeGeometry(0.045, 0.28, 4);
    const grass = new THREE.InstancedMesh(grassGeo, MAT.grass, 110);
    rocks.castShadow = true; rocks.receiveShadow = true;

    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const blocked = (x, z) => (x > -6.4 && x < 8.4 && z > -4.8 && z < 3.7);
    for (let i = 0; i < 48; i++) {
      let x, z;
      do {
        x = -11.5 + rnd() * 22;
        z = -7 + rnd() * 14;
      } while (blocked(x, z) || (x < -6.8 && x > -13));
      const s = 0.35 + rnd() * 0.85;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3); q.setFromEuler(e);
      v.set(x, s * 0.08, z); sc.set(s, s * (0.5 + rnd() * 0.5), s);
      m4.compose(v, q, sc);
      rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    root.add(rocks);

    for (let i = 0; i < 110; i++) {
      let x, z;
      do {
        x = -11.5 + rnd() * 22;
        z = -7 + rnd() * 14;
      } while (blocked(x, z) || (x < -6.6 && x > -13));
      m4.makeTranslation(x, 0.14, z);
      grass.setMatrixAt(i, m4);
    }
    grass.instanceMatrix.needsUpdate = true;
    root.add(grass);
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
  addHotspot('sea', -8.55, 0.45, 1.4);
  addHotspot('ash', ASH.x + 0.18, 0.58, ASH.z + 0.8);
  addHotspot('leach', LEACH.x, 1.08, LEACH.z);
  addHotspot('pan', 3.0, 0.54, -1.45);
  addHotspot('stove', STOVE.x, 1.58, STOVE.z);
  addHotspot('crystal', crystalPan.x, 0.36, crystalPan.z);
  addHotspot('salt', SALT.x, SALT.pileH * 0.85 + 0.34, SALT.z);

  /* ================= 剖切（沿 z 切掉靠近镜头的一侧） ================= */

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.4);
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
      if (o.material !== MAT.hotspot && o.material !== MAT.fire && o.material !== MAT.ember) {
        o.castShadow = true;
      }
    }
    if (o.isInstancedMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  ground.castShadow = false;

  /* ================= 每帧更新 ================= */

  const PAN_COOL = new THREE.Color(0x7fb0b2);
  const PAN_WARM = new THREE.Color(0x9fae7c);

  function update(dt, d) {
    const time = sim.time;
    const solar = !!Number(sim.p.solar);
    const seed = !!Number(sim.p.seed);
    const wind = Math.max(0, Number(sim.p.wind) || 0);
    const sunlight = clamp(Number(sim.p.sunlight) || 0, 0, 100);
    const feedOn = (d.leachPerDay || 0) > 1e-9;
    const fireOn = !solar && (d.processedPerDay || 0) > 1e-9;

    // 海水与晒池水面
    if (seaU) {
      seaU.uTime.value = time;
      seaU.uFlow.value = 0.35 + wind * 0.04;
    }
    const salK = clamp((d.salinityPct - 4) / 22, 0, 1);
    MAT.panWater.color.copy(PAN_COOL).lerp(PAN_WARM, salK);
    MAT.panWater.opacity = solar ? 0.8 : 0.66;

    for (const p of panWaters) {
      p.mesh.position.y = p.baseY +
        Math.sin(time * 0.9 + p.phase) * (solar ? 0.006 : 0.003);
    }

    // 晒池盐霜与盐耙
    const crustK = solar ? 1 : 0.5;
    crustGroup.scale.setScalar(crustK);
    panRake.visible = solar;
    if (solar) {
      panRake.position.x = crystalPan.x + 0.3 + Math.sin(time * 0.55) * 0.35;
      panRake.position.z = crystalPan.z + 0.2 + Math.cos(time * 0.4) * 0.12;
      panRake.rotation.z = 0.55 + Math.sin(time * 0.55) * 0.06;
    }

    // 淋卤：桶里的海水细流与滴卤
    leachStream.visible = feedOn;
    for (const m of leachDrops) {
      m.visible = feedOn;
      if (feedOn) {
        const t = (time * 0.85 + m.userData.phase) % 1;
        m.position.set(
          m.userData.x,
          m.userData.y0 - t * (m.userData.y0 - m.userData.y1),
          m.userData.z,
        );
      }
    }
    leachVatBrine.position.y = LEACH.vat.waterY + Math.sin(time * 0.7) * 0.004;

    // 罐/缸边木勺：不加动画，保持静置

    // 灶火（闪烁；强度由 fireOn 开关）
    fireLight.intensity = fireOn ? (0.8 + 0.25 * Math.sin(time * 8)) : 0;
    for (const f of flames) {
      f.visible = fireOn;
      if (fireOn) {
        const k = 0.72 + 0.28 * Math.abs(Math.sin(time * 5.5 + f.userData.phase));
        f.scale.y = k;
        f.position.y = f.userData.baseY + 0.03 * Math.sin(time * 7 + f.userData.phase);
      }
    }

    // 牢盆水面与搅拌桨
    potBrine.position.y = STOVE.brineY + (fireOn ? Math.sin(time * 3.2) * 0.006 : 0);
    stirG.visible = fireOn;
    if (fireOn) stirG.rotation.y = sim.theta * 0.55;
    seedBowl.visible = !solar;
    seedBowl.children[2].visible = seed;

    // 蒸汽
    for (const m of steamParticles) {
      m.visible = fireOn;
      if (fireOn) {
        const t = (time * 0.24 + m.userData.phase) % 1;
        m.position.set(
          m.userData.baseX + Math.sin(t * 7 + m.userData.phase * 20) * 0.16 + wind * 0.012 * t,
          STOVE.brineY + 0.08 + t * 1.45,
          m.userData.baseZ + Math.cos(t * 5 + m.userData.phase * 14) * 0.13,
        );
        const s = 0.55 + t * 1.15;
        m.scale.set(s, s, s);
      }
    }

    // 盐堆随日盐量缩放
    const pileK = clamp((d.saltPerDay || 0) / SALT.refKg, 0.18, 1.6);
    saltPile.scale.y = pileK;
    const pileTop = SALT.pileH * pileK;
    const saltOn = (d.saltPerDay || 0) > 1e-9;
    for (const m of saltGrains) {
      m.visible = saltOn;
      if (saltOn) {
        const t = (time * 0.32 + m.userData.phase) % 1;
        m.position.set(
          m.userData.x,
          pileTop + m.userData.y0 * (1 - t) + 0.05,
          m.userData.z,
        );
      }
    }

    // 海水外的潮线随日照微亮（轻微但能提示「晴」）
    // （不改变模型，只是让阴天的晒场看起来更灰）
    MAT.panWater.roughness = 0.16 + (1 - sunlight / 100) * 0.25;
  }

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam(id) {
      if (id === 'solar') {
        const solar = !!Number(sim.p.solar);
        for (const f of flames) f.visible = !solar;
        if (solar) fireLight.intensity = 0;
        for (const m of steamParticles) m.visible = !solar;
        panRake.visible = solar;
        seedBowl.visible = !solar;
      }
      if (id === 'seed') {
        seedBowl.children[2].visible = !!Number(sim.p.seed);
      }
    },
  };
}
