/**
 * 池盐三维场景
 *
 * 坐标：X 自左向右为工艺链（盐湖 → 引水渠 → 成排畦陇 → 捞盐耙筐 → 盐堆），
 * Y 向上，Z 为横向。畦陇两列四行铺在右侧，盐湖在左侧，畦外有低矮城堞。
 *
 * 几何自洽：
 *   · 畦陇、盐湖、引水渠、盐堆、耙筐、风杆的位置与尺寸全部来自 CONST.layout；
 *   · 每畦 2.5×1.8 m、共 8 畦 36 m²，与模型里的 pondArea / sunCap 同源；
 *   · 畦水深 5 cm 默认值、可调 2–12 cm，与模型 cycleDays / pondVolume 同源；
 *   · 水面高度 = 畦底 + 畦深，盐层贴在畦底；盐堆高度随 d.saltPerDay 缩放。
 *   · 池水颜色随盐度由绿沉转赤色，水面随畦深变浅。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture,
  box, cyl, makeWater,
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

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function pondCenter(col, row) {
  const P = CONST.layout.pond;
  return {
    x: P.x0 + P.w / 2 + col * (P.w + P.gapX),
    z: P.z0 + P.d / 2 + row * (P.d + P.gapZ),
  };
}

function makeRake(matHandle, matHead) {
  const g = new THREE.Group();
  const handle = new THREE.Mesh(cyl(0.022, 0.028, 1.18, 8), matHandle);
  handle.position.y = 0.60;
  handle.castShadow = true;
  g.add(handle);
  const head = new THREE.Mesh(box(0.64, 0.06, 0.08), matHead);
  head.position.y = 0.035;
  head.castShadow = true;
  g.add(head);
  for (let i = -2; i <= 2; i++) {
    const tooth = new THREE.Mesh(box(0.032, 0.13, 0.032), matHead);
    tooth.position.set(i * 0.13, -0.055, 0);
    tooth.castShadow = true;
    g.add(tooth);
  }
  return g;
}

function makeBasket(matReed, matWood, matSalt) {
  const g = new THREE.Group();
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(0.27, 0.21, 0.34, 18, 1, true),
    matReed,
  );
  wall.position.y = 0.17;
  wall.castShadow = true;
  g.add(wall);
  const bottom = new THREE.Mesh(cyl(0.21, 0.21, 0.035, 18), matWood);
  bottom.position.y = 0.018;
  bottom.castShadow = true;
  g.add(bottom);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.02, 6, 20), matWood);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.34;
  g.add(rim);
  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.26, 0.018, 5, 18, Math.PI),
    matWood,
  );
  handle.position.y = 0.34;
  g.add(handle);
  const fill = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.19, 0.12, 16),
    matSalt,
  );
  fill.position.y = 0.16;
  g.add(fill);
  g.userData.fill = fill;
  return g;
}

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const C = CONST;
  const L = C.layout;
  const LAKE = L.lake;
  const CHANNEL = L.channel;
  const POND = L.pond;
  const SALT = L.salt;
  const RAKE = L.rake;
  const WIND = L.wind;
  const WALL = L.wall;

  /* ================= 材质 ================= */

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texStone = stoneTexture();
  const texStoneDark = stoneTexture('#77726a', '#4c4842');
  const texGround = groundTexture();

  const MAT = {
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.94, metalness: 0 }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStoneDark, roughness: 0.95, metalness: 0 }),
    earth: new THREE.MeshStandardMaterial({ map: texGround, color: 0xc6b191, roughness: 1.0 }),
    earthWet: new THREE.MeshStandardMaterial({ map: texGround, color: 0x8f8165, roughness: 0.82, metalness: 0.02 }),
    reed: new THREE.MeshStandardMaterial({
      color: 0xc2ad79, roughness: 0.92, metalness: 0, side: THREE.DoubleSide,
    }),
    rope: new THREE.MeshStandardMaterial({ color: 0xb49a6a, roughness: 0.96, metalness: 0 }),
    pondWater: new THREE.MeshStandardMaterial({
      color: 0x4f7d70, roughness: 0.18, metalness: 0.02,
      transparent: true, opacity: 0.80, depthWrite: false,
    }),
    salt: new THREE.MeshStandardMaterial({ color: 0xf3f0e6, roughness: 0.96, metalness: 0 }),
    saltCrust: new THREE.MeshStandardMaterial({
      color: 0xf8f4e8, roughness: 0.92, metalness: 0,
      transparent: true, opacity: 0.75, depthWrite: false,
    }),
    saltBag: new THREE.MeshStandardMaterial({ color: 0xe4ddcd, roughness: 0.98, metalness: 0 }),
    saltGrain: new THREE.MeshBasicMaterial({ color: 0xfbf8ee }),
    vapor: new THREE.MeshBasicMaterial({
      color: 0xeef1e9, transparent: true, opacity: 0.16, depthWrite: false,
    }),
    cloth: new THREE.MeshStandardMaterial({
      color: 0xd7e2e6, roughness: 0.9, metalness: 0,
      transparent: true, opacity: 0.82, side: THREE.DoubleSide,
    }),
    grass: new THREE.MeshStandardMaterial({ color: 0x6e7a4a, roughness: 1, side: THREE.DoubleSide }),
    rock: new THREE.MeshStandardMaterial({ map: texStone, color: 0x9b9488, roughness: 0.98 }),
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1.0 }),
    hotspot: new THREE.MeshBasicMaterial({ color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false }),
  };

  const clipMats = [];
  const reg = (m) => { if (m && !clipMats.includes(m)) clipMats.push(m); return m; };
  for (const k of [
    'wood', 'woodDark', 'stone', 'stoneDark', 'earth', 'earthWet', 'reed', 'rope',
    'pondWater', 'salt', 'saltCrust', 'saltBag', 'saltGrain', 'cloth', 'grass', 'rock',
  ]) reg(MAT[k]);

  /* ================= 地面 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(48, 28), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  root.add(ground);

  /* ================= 盐湖：解池与城堞 ================= */

  {
    // 湖底压暗
    const bed = new THREE.Mesh(
      new THREE.PlaneGeometry(LAKE.w - 0.1, LAKE.d - 0.1),
      MAT.earthWet,
    );
    bed.rotation.x = -Math.PI / 2;
    bed.position.set(LAKE.x, 0.004, LAKE.z);
    bed.receiveShadow = true;
    root.add(bed);
  }

  const { material: lakeMat, uniforms: lakeU } = makeWater({
    color: 0x4f7468, foam: 0xdbe8e2,
  });
  const lake = new THREE.Mesh(
    new THREE.PlaneGeometry(LAKE.w, LAKE.d, 32, 40),
    lakeMat,
  );
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(LAKE.x, LAKE.waterY, LAKE.z);
  root.add(lake);

  // 湖岸土堤：左、后、前与右（右侧在引水渠处留缺口）
  {
    const dikeH = 0.18;
    const dikeT = 0.24;
    const addDike = (w, d, x, z) => {
      const m = new THREE.Mesh(box(w, dikeH, d), MAT.earth);
      m.position.set(x, dikeH / 2, z);
      m.castShadow = true;
      m.receiveShadow = true;
      root.add(m);
    };
    addDike(dikeT, LAKE.d + 0.4, LAKE.x - LAKE.w / 2 - 0.12, LAKE.z);
    addDike(LAKE.w + 0.5, dikeT, LAKE.x, LAKE.z - LAKE.d / 2 - 0.12);
    addDike(LAKE.w + 0.5, dikeT, LAKE.x, LAKE.z + LAKE.d / 2 + 0.12);
    const rightX = LAKE.x + LAKE.w / 2 + 0.12;
    const gapZ = CHANNEL.z;
    const gapW = CHANNEL.d + 0.25;
    const rightStart = LAKE.z - LAKE.d / 2 - 0.12;
    const rightEnd = LAKE.z + LAKE.d / 2 + 0.12;
    const segA = (gapZ - gapW / 2) - rightStart;
    const segB = rightEnd - (gapZ + gapW / 2);
    addDike(dikeT, segA, rightX, rightStart + segA / 2);
    addDike(dikeT, segB, rightX, gapZ + gapW / 2 + segB / 2);
  }

  // 城堞：池外低墙，只在盐湖后侧与左侧立起，提醒「周遭禁御」
  {
    const wallMat = MAT.stone;
    const alongX = (x0, x1, z) => {
      const len = x1 - x0;
      const body = new THREE.Mesh(box(len, WALL.h, WALL.depth), wallMat);
      body.position.set((x0 + x1) / 2, WALL.h / 2, z);
      body.castShadow = true;
      body.receiveShadow = true;
      root.add(body);
      const span = WALL.merlonW + WALL.gap;
      for (let x = x0 + WALL.merlonW / 2; x < x1 - WALL.merlonW / 2; x += span) {
        const m = new THREE.Mesh(box(WALL.merlonW, WALL.merlonH, WALL.depth), wallMat);
        m.position.set(x + WALL.merlonW / 2, WALL.h + WALL.merlonH / 2, z);
        m.castShadow = true;
        m.receiveShadow = true;
        root.add(m);
      }
    };
    const alongZ = (z0, z1, x) => {
      const len = z1 - z0;
      const body = new THREE.Mesh(box(WALL.depth, WALL.h, len), wallMat);
      body.position.set(x, WALL.h / 2, (z0 + z1) / 2);
      body.castShadow = true;
      body.receiveShadow = true;
      root.add(body);
      const span = WALL.merlonW + WALL.gap;
      for (let z = z0 + WALL.merlonW / 2; z < z1 - WALL.merlonW / 2; z += span) {
        const m = new THREE.Mesh(box(WALL.depth, WALL.merlonH, WALL.merlonW), wallMat);
        m.position.set(x, WALL.h + WALL.merlonH / 2, z + WALL.merlonW / 2);
        m.castShadow = true;
        m.receiveShadow = true;
        root.add(m);
      }
    };
    alongX(WALL.leftX, 0.85, WALL.backZ);
    alongZ(WALL.backZ, 1.35, WALL.leftX);
  }

  /* ================= 引水渠与闸板 ================= */

  {
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(CHANNEL.w, CHANNEL.d),
      MAT.pondWater,
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(CHANNEL.x, CHANNEL.y, CHANNEL.z);
    root.add(water);

    for (const dz of [-1, 1]) {
      const bank = new THREE.Mesh(
        box(CHANNEL.w + 0.08, 0.09, 0.11),
        MAT.earth,
      );
      bank.position.set(CHANNEL.x, 0.045, CHANNEL.z + dz * (CHANNEL.d / 2 + 0.055));
      bank.receiveShadow = true;
      root.add(bank);
    }

    // 闸板：两根木桩 + 一块横板，控制湖卤入畦
    const gateX = CHANNEL.x - CHANNEL.w / 2 + 0.10;
    for (const dz of [-1, 1]) {
      const post = new THREE.Mesh(cyl(0.045, 0.055, 0.56, 8), MAT.woodDark);
      post.position.set(gateX, 0.28, CHANNEL.z + dz * (CHANNEL.d / 2 + 0.11));
      post.castShadow = true;
      root.add(post);
    }
    const board = new THREE.Mesh(box(0.08, 0.34, CHANNEL.d + 0.28), MAT.wood);
    board.position.set(gateX, 0.30, CHANNEL.z);
    board.rotation.z = 0.06;
    board.castShadow = true;
    root.add(board);
  }

  /* ================= 成排畦陇（8 畦） ================= */

  const pondGroups = [];
  const crystalGroup = new THREE.Group();
  const crystalCenter = pondCenter(0, 1);
  {
    for (let row = 0; row < POND.rows; row++) {
      for (let col = 0; col < POND.cols; col++) {
        const index = row * POND.cols + col;
        const c = pondCenter(col, row);
        const g = new THREE.Group();
        g.position.set(c.x, 0, c.z);
        root.add(g);

        const floor = new THREE.Mesh(box(POND.w, 0.04, POND.d), MAT.earthWet);
        floor.position.y = 0.02;
        floor.receiveShadow = true;
        g.add(floor);

        // 畦陇：四边土埂
        for (const [w, h, d, x, z] of [
          [POND.w + POND.rimW * 2, POND.rimH, POND.rimW, 0, POND.d / 2 + POND.rimW / 2],
          [POND.w + POND.rimW * 2, POND.rimH, POND.rimW, 0, -POND.d / 2 - POND.rimW / 2],
          [POND.rimW, POND.rimH, POND.d, POND.w / 2 + POND.rimW / 2, 0],
          [POND.rimW, POND.rimH, POND.d, -POND.w / 2 - POND.rimW / 2, 0],
        ]) {
          const m = new THREE.Mesh(box(w, h, d), MAT.earth);
          m.position.set(x, h / 2, z);
          m.castShadow = true;
          m.receiveShadow = true;
          g.add(m);
        }

        const water = new THREE.Mesh(
          new THREE.PlaneGeometry(POND.w - 0.10, POND.d - 0.10),
          MAT.pondWater,
        );
        water.rotation.x = -Math.PI / 2;
        water.position.set(0, 0.04 + C.evaporation.defaultDepthM, 0);
        g.add(water);

        const saltLayer = new THREE.Mesh(
          new THREE.PlaneGeometry(POND.w - 0.18, POND.d - 0.18),
          MAT.saltCrust,
        );
        saltLayer.rotation.x = -Math.PI / 2;
        saltLayer.position.set(0, 0.041, 0);
        saltLayer.visible = false;
        g.add(saltLayer);

        pondGroups.push({
          group: g,
          water,
          saltLayer,
          center: c,
          index,
          phase: index * 0.71,
        });
      }
    }

    // 选一畦：盐层上再立几颗「颗盐」，供特写与剖视看结晶
    crystalGroup.position.set(crystalCenter.x, 0.044, crystalCenter.z);
    root.add(crystalGroup);
    const rnd = seeded(815);
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.055 + rnd() * 0.045, 0),
        MAT.salt,
      );
      m.position.set(
        (rnd() - 0.5) * (POND.w - 0.65),
        rnd() * 0.035,
        (rnd() - 0.5) * (POND.d - 0.55),
      );
      m.rotation.set(rnd() * 3, rnd() * TAU, rnd() * 3);
      m.castShadow = true;
      crystalGroup.add(m);
    }
    crystalGroup.visible = false;
  }

  /* ================= 捞盐工具：耙与筐 ================= */

  const staticRake = makeRake(MAT.wood, MAT.woodDark);
  staticRake.position.set(RAKE.x - 0.55, 0.10, RAKE.z);
  staticRake.rotation.z = 0.58;
  staticRake.rotation.x = -0.18;
  root.add(staticRake);

  const activeRake = makeRake(MAT.wood, MAT.woodDark);
  activeRake.position.set(crystalCenter.x, 0.10, crystalCenter.z);
  activeRake.rotation.z = 0.42;
  activeRake.rotation.x = -0.12;
  root.add(activeRake);

  const baskets = [];
  {
    const spots = [
      [RAKE.x + 0.15, RAKE.z + 0.15],
      [RAKE.x + 0.85, RAKE.z - 0.10],
      [RAKE.x + 0.50, RAKE.z + 0.62],
    ];
    for (const [x, z] of spots) {
      const b = makeBasket(MAT.reed, MAT.woodDark, MAT.salt);
      b.position.set(x, 0.01, z);
      b.rotation.y = 0.3;
      root.add(b);
      baskets.push(b);
    }
  }

  /* ================= 盐堆、盐袋与盐粒 ================= */

  const saltPile = new THREE.Group();
  saltPile.position.set(SALT.x, 0, SALT.z);
  root.add(saltPile);
  {
    const mound = new THREE.Mesh(
      new THREE.ConeGeometry(SALT.pileR, SALT.pileH, 28, 3),
      MAT.salt,
    );
    mound.position.y = SALT.pileH / 2;
    mound.castShadow = true;
    mound.receiveShadow = true;
    saltPile.add(mound);

    const mound2 = new THREE.Mesh(
      new THREE.ConeGeometry(SALT.pileR * 0.45, SALT.pileH * 0.55, 18, 2),
      MAT.salt,
    );
    mound2.position.set(0.38, SALT.pileH * 0.27, 0.18);
    mound2.castShadow = true;
    saltPile.add(mound2);

    const rnd = seeded(901);
    for (let i = 0; i < 9; i++) {
      const c = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.05 + rnd() * 0.035, 0),
        MAT.salt,
      );
      const a = rnd() * TAU;
      const r = SALT.pileR * (0.35 + rnd() * 0.62);
      c.position.set(Math.cos(a) * r, 0.06 + rnd() * 0.04, Math.sin(a) * r * 0.8);
      c.rotation.set(rnd(), rnd() * TAU, rnd());
      saltPile.add(c);
    }
  }

  {
    const rnd = seeded(3141);
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 8), MAT.saltBag);
      body.scale.set(1.0, 0.62, 1.35);
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);
      const neck = new THREE.Mesh(cyl(0.06, 0.09, 0.16, 8), MAT.saltBag);
      neck.position.set(0, 0.16, 0.24);
      neck.rotation.x = 0.4;
      neck.castShadow = true;
      g.add(neck);
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 5, 12), MAT.rope);
      tie.position.set(0, 0.24, 0.30);
      tie.rotation.x = 0.4;
      g.add(tie);
      g.position.set(
        SALT.x - 1.05 + (i % 3) * 0.48 + (rnd() - 0.5) * 0.12,
        0.16,
        SALT.z + 0.95 + Math.floor(i / 3) * 0.44,
      );
      g.rotation.y = (rnd() - 0.5) * 0.8;
      root.add(g);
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
      m.userData.y0 = 0.25 + rnd() * 0.35;
      root.add(m);
      saltGrains.push(m);
    }
  }

  /* ================= 南风风杆与风幡 ================= */

  const streamerGroup = new THREE.Group();
  streamerGroup.position.set(WIND.x, WIND.poleH, WIND.z);
  root.add(streamerGroup);
  const streamers = [];
  {
    const pole = new THREE.Mesh(cyl(0.035, 0.05, WIND.poleH, 9), MAT.wood);
    pole.position.set(WIND.x, WIND.poleH / 2, WIND.z);
    pole.castShadow = true;
    root.add(pole);
    const bar = new THREE.Mesh(box(0.95, 0.055, 0.055), MAT.woodDark);
    bar.position.set(WIND.x + 0.30, WIND.poleH - 0.10, WIND.z);
    bar.castShadow = true;
    root.add(bar);
    for (let i = 0; i < 3; i++) {
      const ribbon = new THREE.Mesh(
        new THREE.PlaneGeometry(0.15, 0.78),
        MAT.cloth,
      );
      ribbon.position.set(0.12 + i * 0.29, -0.45, 0.01 * i);
      ribbon.userData.phase = i * 1.3;
      ribbon.userData.baseY = ribbon.position.y;
      streamerGroup.add(ribbon);
      streamers.push(ribbon);
    }
  }

  /* ================= 水汽粒子（畦面蒸发） ================= */

  const vaporParticles = [];
  {
    const geo = new THREE.SphereGeometry(0.13, 8, 6);
    const rnd = seeded(4021);
    for (let i = 0; i < 24; i++) {
      const pondIndex = Math.floor(i / 3);
      const col = pondIndex % POND.cols;
      const row = Math.floor(pondIndex / POND.cols);
      const c = pondCenter(col, row);
      const m = new THREE.Mesh(geo, MAT.vapor);
      m.userData.phase = (i % 3) / 3 + rnd() * 0.2;
      m.userData.pondIndex = pondIndex;
      m.userData.baseX = c.x + (rnd() - 0.5) * 2.0;
      m.userData.baseZ = c.z + (rnd() - 0.5) * 1.3;
      m.position.set(m.userData.baseX, 0.12, m.userData.baseZ);
      root.add(m);
      vaporParticles.push(m);
    }
  }

  /* ================= 环境：石块、草与湖边芦苇 ================= */

  {
    const rnd = seeded(2028);
    const rockGeo = new THREE.IcosahedronGeometry(0.22, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, MAT.rock, 38);
    const grassGeo = new THREE.ConeGeometry(0.045, 0.28, 4);
    const grass = new THREE.InstancedMesh(grassGeo, MAT.grass, 110);
    const reedGeo = new THREE.ConeGeometry(0.03, 0.86, 4);
    const reeds = new THREE.InstancedMesh(reedGeo, MAT.grass, 64);
    rocks.castShadow = true;
    rocks.receiveShadow = true;

    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const inLake = (x, z) => (
      x > LAKE.x - LAKE.w / 2 - 0.25 && x < LAKE.x + LAKE.w / 2 + 0.25 &&
      z > LAKE.z - LAKE.d / 2 - 0.25 && z < LAKE.z + LAKE.d / 2 + 0.25
    );
    const inPond = (x, z) => (
      x > POND.x0 - 0.2 && x < POND.x0 + POND.cols * (POND.w + POND.gapX) + 0.2 &&
      z > POND.z0 - 0.2 && z < POND.z0 + POND.rows * (POND.d + POND.gapZ) + 0.2
    );
    const inSalt = (x, z) => (Math.hypot(x - SALT.x, z - SALT.z) < 1.3);
    const blocked = (x, z) => (
      inLake(x, z) || inPond(x, z) || inSalt(x, z) ||
      (x > -9.6 && x < 0.9 && z < -6.7)
    );

    for (let i = 0; i < 38; i++) {
      let x, z;
      do {
        x = -11.5 + rnd() * 23;
        z = -8 + rnd() * 15;
      } while (blocked(x, z));
      const s = 0.35 + rnd() * 0.8;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3);
      q.setFromEuler(e);
      v.set(x, s * 0.08, z);
      sc.set(s, s * (0.5 + rnd() * 0.5), s);
      m4.compose(v, q, sc);
      rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    root.add(rocks);

    for (let i = 0; i < 110; i++) {
      let x, z;
      do {
        x = -11.5 + rnd() * 23;
        z = -8 + rnd() * 15;
      } while (blocked(x, z));
      m4.makeTranslation(x, 0.14, z);
      grass.setMatrixAt(i, m4);
    }
    grass.instanceMatrix.needsUpdate = true;
    root.add(grass);

    // 湖岸芦苇：沿湖的后、左两侧，密一些
    for (let i = 0; i < 64; i++) {
      let x, z;
      if (i < 34) {
        x = LAKE.x - LAKE.w / 2 - 0.45 + rnd() * 1.2;
        z = LAKE.z - LAKE.d / 2 + rnd() * (LAKE.d + 0.6);
      } else {
        x = LAKE.x - LAKE.w / 2 + rnd() * (LAKE.w + 0.4);
        z = LAKE.z - LAKE.d / 2 - 0.45 + rnd() * 1.0;
      }
      const s = 0.7 + rnd() * 0.8;
      e.set((rnd() - 0.5) * 0.25, rnd() * TAU, (rnd() - 0.5) * 0.25);
      q.setFromEuler(e);
      v.set(x, 0.43 * s, z);
      sc.set(s, s, s);
      m4.compose(v, q, sc);
      reeds.setMatrixAt(i, m4);
    }
    reeds.instanceMatrix.needsUpdate = true;
    root.add(reeds);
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
  addHotspot('lake', LAKE.x - 0.4, 0.55, LAKE.z + 0.8);
  addHotspot('pond', pondCenter(0, 1).x, 0.56, pondCenter(0, 1).z - 0.3);
  addHotspot('sun', WIND.x, WIND.poleH + 0.34, WIND.z);
  addHotspot('crystal', crystalCenter.x, 0.38, crystalCenter.z);
  addHotspot('rake', RAKE.x, 0.86, RAKE.z);
  addHotspot('salt', SALT.x, SALT.pileH * 0.85 + 0.30, SALT.z);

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
      if (o.material !== MAT.hotspot && o.material !== MAT.saltGrain) {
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

  const POND_COOL = new THREE.Color(0x4f7d70);
  const POND_WARM = new THREE.Color(0x8f5a42);
  const LAKE_COOL = new THREE.Color(0x4f7468);
  const LAKE_WARM = new THREE.Color(0x7e4c38);

  function update(dt, d) {
    const time = sim.time;
    const nPonds = clamp(d.pondCount ?? 0, 0, pondGroups.length);
    const saltOn = (d.saltPerDay || 0) > 1e-9;
    const saltK = clamp((d.saltPerDay || 0) / SALT.refKg, 0, 1.6);
    const salK = clamp((d.salinityPct ?? 0) / 26, 0, 1);
    const windEff = Math.max(0, d.wind || 0) + (d.south ? 3 : 0);

    // 畦数参数：多余的畦隐藏（不生成新几何，保留 8 畦全部对象）
    for (const p of pondGroups) {
      const on = p.index < nPonds;
      p.group.visible = on;
      if (!on) continue;

      const ripple = Math.sin(time * 0.9 + p.phase) * 0.003;
      p.water.position.y = 0.04 + (d.depthM ?? C.evaporation.defaultDepthM) + ripple;
      p.saltLayer.visible = saltOn;
    }

    // 池水由「绿沉」向「赤色」变化，水面高度由畦深决定
    MAT.pondWater.color.copy(POND_COOL).lerp(POND_WARM, salK);
    MAT.pondWater.opacity = 0.74 + 0.08 * salK;
    MAT.pondWater.roughness = 0.18 + (1 - clamp((d.sunlight || 0) / 100, 0, 1)) * 0.22;
    MAT.saltCrust.opacity = saltOn ? 0.38 + 0.48 * clamp(saltK, 0, 1) : 0;
    crystalGroup.visible = saltOn && nPonds > 2;

    // 盐湖
    lakeU.uTime.value = time;
    lakeU.uFlow.value = 0.16 + windEff * 0.05;
    lakeU.uColor.value.copy(LAKE_COOL).lerp(LAKE_WARM, salK * 0.75);

    // 活动盐耙：在盐层上耙盐
    activeRake.visible = saltOn && nPonds > 0;
    if (activeRake.visible) {
      const ri = Math.min(2, nPonds - 1);
      const c = pondGroups[ri].center;
      activeRake.position.set(
        c.x + Math.sin(sim.theta) * 0.48,
        0.10,
        c.z + Math.cos(sim.theta * 0.7) * 0.16,
      );
      activeRake.rotation.z = 0.42 + Math.sin(sim.theta) * 0.08;
    }

    // 筐里的盐
    for (const b of baskets) {
      b.userData.fill.visible = saltOn;
    }

    // 盐堆随日盐量缩放
    saltPile.scale.y = clamp(saltK, 0.18, 1.5);
    const pileTop = SALT.pileH * saltPile.scale.y;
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

    // 畦面水汽
    const vaporOn = (d.evapRate || 0) > 1e-9 && (d.processedPerDay || 0) > 1e-9;
    for (const m of vaporParticles) {
      const on = vaporOn && m.userData.pondIndex < nPonds;
      m.visible = on;
      if (on) {
        const t = (time * 0.20 + m.userData.phase) % 1;
        const drift = windEff * 0.07 * t;
        m.position.set(
          m.userData.baseX + Math.sin(t * 6 + m.userData.phase * 18) * 0.11 + drift,
          0.12 + t * 1.05,
          m.userData.baseZ + Math.cos(t * 5 + m.userData.phase * 13) * 0.10,
        );
        const s = 0.55 + t * 1.15;
        m.scale.set(s, s, s);
      }
    }

    // 南风风幡
    const streamOn = windEff > 0.05;
    streamerGroup.visible = streamOn;
    if (streamOn) {
      for (const r of streamers) {
        r.rotation.x = 0.20 + Math.min(1.15, windEff * 0.13) +
          Math.sin(time * 4.2 + r.userData.phase) * 0.07;
        r.position.y = r.userData.baseY;
      }
    }
  }

  function applyPonds() {
    const n = clamp(Math.round(Number(sim.p.ponds) || 0), 0, pondGroups.length);
    for (const p of pondGroups) p.group.visible = p.index < n;
  }

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam(id) {
      if (id === 'ponds') applyPonds();
      if (id === 'south') {
        const windEff = Math.max(0, Number(sim.p.wind) || 0) +
          (Number(sim.p.south) ? 3 : 0);
        streamerGroup.visible = windEff > 0.05;
      }
    },
  };
}
