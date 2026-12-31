/**
 * 银（《天工开物·五金第十四·银》）三维场景
 *
 * 坐标：X 自左向右为工序列
 *   礁砂堆 → 矿井（横板支护 + 挂灯）→ 土墩熔炼炉（栗木炭丛架、砖墙、风箱）
 *   → 铅团（银隐铅中）→ 分金炉 / 虾蟆炉（松木炭匝围、透一门看火色、柳枝燃照）
 *   → 铅灰堆 + 银锈炉底 → 生银银锭 → 银丝槽 → 天平砝码
 *
 * 剖切沿 Z 切：保留 z ≤ 切面的后半，从 +Z 看进去可看见土墩炉膛与分金炉内的坩。
 * 火、烟、白铅烟与火星由 sim.time 驱动；所有可见性与体量都按 derive() 的读数走。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture,
  box, cyl,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const lerp = (a, b, t) => a + (b - a) * t;
const Y_AXIS = new THREE.Vector3(0, 1, 0);

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function setBar(mesh, a, b) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(1e-4, dir.length());
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(Y_AXIS, dir.normalize());
  mesh.scale.set(1, len, 1);
}

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const L = CONST.layout;
  const F = L.furnace;
  const C = L.cupel;
  const B = L.bellows;
  const W = L.wall;
  const S = L.shaft;
  const topY = F.platformH + F.bodyH;

  /* ================= 材质与贴图 ================= */

  const texGround = groundTexture();
  const texStone = stoneTexture();
  const texStoneDark = stoneTexture('#6f6658', '#4b4439');
  const texBrick = stoneTexture('#8a5a44', '#5e3a2c');
  const texClay = stoneTexture('#9a7b5e', '#6d563e');
  const texOre = stoneTexture('#6d6a63', '#43413c');
  const texCharcoal = stoneTexture('#3a332c', '#1d1815');
  const texLitharge = stoneTexture('#b9a06a', '#8a7345');
  const texRust = stoneTexture('#7d6a58', '#4d4034');
  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');

  const MAT = {
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1 }),
    path: new THREE.MeshStandardMaterial({ map: texGround, color: 0x8f7f68, roughness: 1 }),
    grass: new THREE.MeshStandardMaterial({ color: 0x6e7a4a, roughness: 1, side: THREE.DoubleSide }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x55633f, roughness: 1 }),

    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.95 }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStoneDark, roughness: 0.98 }),
    brick: new THREE.MeshStandardMaterial({ map: texBrick, roughness: 1 }),
    clay: new THREE.MeshStandardMaterial({ map: texClay, roughness: 1 }),
    clayDark: new THREE.MeshStandardMaterial({ map: texClay, color: 0x4a3a2a, roughness: 1 }),
    shaftInner: new THREE.MeshStandardMaterial({ color: 0x241c16, roughness: 1, side: THREE.BackSide }),
    charge: new THREE.MeshStandardMaterial({ color: 0x241c16, roughness: 1 }),

    ore: new THREE.MeshStandardMaterial({ map: texOre, roughness: 0.92 }),
    oreBright: new THREE.MeshStandardMaterial({ color: 0xa8a49b, roughness: 0.55, metalness: 0.25 }),
    charcoal: new THREE.MeshStandardMaterial({ map: texCharcoal, roughness: 1 }),
    litharge: new THREE.MeshStandardMaterial({ map: texLitharge, roughness: 0.85 }),
    rust: new THREE.MeshStandardMaterial({ map: texRust, roughness: 1 }),

    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.88, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    willow: new THREE.MeshStandardMaterial({ color: 0x9aa86a, roughness: 0.9 }),

    lead: new THREE.MeshStandardMaterial({ color: 0x6a6c72, roughness: 0.42, metalness: 0.72 }),
    silver: new THREE.MeshStandardMaterial({ color: 0xe8ecf0, roughness: 0.22, metalness: 0.95 }),
    silverDull: new THREE.MeshStandardMaterial({ color: 0xb9bcc0, roughness: 0.55, metalness: 0.7 }),
    wireSilver: new THREE.MeshStandardMaterial({ color: 0xf2f4f6, roughness: 0.18, metalness: 0.95 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.5, metalness: 0.7 }),

    worker: new THREE.MeshStandardMaterial({ color: 0x5b6a7a, roughness: 0.95 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xc9a37a, roughness: 0.95 }),
    hat: new THREE.MeshStandardMaterial({ map: texWood, color: 0xc1ab70, roughness: 0.95 }),

    ember: new THREE.MeshBasicMaterial({ color: 0xff7a2a, toneMapped: false }),
    molten: new THREE.MeshBasicMaterial({ color: 0xffb066, toneMapped: false }),
    fire: new THREE.MeshBasicMaterial({
      color: 0xff7a2a, transparent: true, opacity: 0.84, depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    smoke: new THREE.MeshBasicMaterial({
      color: 0x6f6a62, transparent: true, opacity: 0.12, depthWrite: false,
    }),
    fume: new THREE.MeshBasicMaterial({
      color: 0xe8e2cf, transparent: true, opacity: 0.16, depthWrite: false,
    }),
    hotspot: new THREE.MeshBasicMaterial({
      color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false,
    }),
  };

  MAT.spark = new THREE.PointsMaterial({
    color: 0xffb04a, size: 0.045, sizeAttenuation: true, transparent: true,
    opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending,
  });

  const clipMats = [];
  const reg = (m) => { if (m && !clipMats.includes(m)) clipMats.push(m); return m; };
  for (const k of [
    'stone', 'stoneDark', 'brick', 'clay', 'clayDark', 'charge', 'ember', 'molten',
    'lead', 'ore', 'oreBright', 'charcoal', 'litharge', 'rust', 'wood', 'woodDark',
    'worker', 'skin', 'hat', 'silver', 'wireSilver', 'iron', 'willow',
  ]) reg(MAT[k]);

  /* ================= 地面与背景 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(28, 20), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, -1);
  ground.receiveShadow = true;
  root.add(ground);

  const path = new THREE.Mesh(box(17.5, 0.02, 2.3), MAT.path);
  path.position.set(-0.4, 0.012, 0.1);
  path.receiveShadow = true;
  root.add(path);

  {
    const rockGeo = new THREE.IcosahedronGeometry(0.28, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, MAT.stone, 52);
    rocks.castShadow = true; rocks.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const rnd = seeded(771);
    for (let i = 0; i < 52; i++) {
      const x = -11 + rnd() * 20;
      const z = -8 + rnd() * 5.0;
      const s = 0.35 + rnd() * 0.9;
      dummy.position.set(x, s * 0.06, z);
      dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      dummy.scale.set(s, s * (0.5 + rnd() * 0.5), s);
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
    }
    rocks.instanceMatrix.needsUpdate = true;
    root.add(rocks);
  }
  {
    const grassGeo = new THREE.ConeGeometry(0.045, 0.28, 4);
    const grass = new THREE.InstancedMesh(grassGeo, MAT.grass, 130);
    const dummy = new THREE.Object3D();
    const rnd = seeded(913);
    for (let i = 0; i < 130; i++) {
      const x = -11 + rnd() * 20;
      const z = -7.8 + rnd() * 5.4;
      dummy.position.set(x, 0.14, z);
      dummy.updateMatrix();
      grass.setMatrixAt(i, dummy.matrix);
    }
    grass.instanceMatrix.needsUpdate = true;
    root.add(grass);
  }
  {
    const makeTree = (x, z, s) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      const trunk = new THREE.Mesh(cyl(0.12 * s, 0.18 * s, 1.25 * s, 8), MAT.woodDark);
      trunk.position.y = 0.62 * s;
      trunk.castShadow = true; trunk.receiveShadow = true;
      g.add(trunk);
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.72 * s, 0), MAT.leaf);
      crown.position.y = 1.62 * s;
      crown.castShadow = true;
      g.add(crown);
      const crown2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5 * s, 0), MAT.leaf);
      crown2.position.set(0.45 * s, 1.3 * s, 0.1 * s);
      crown2.castShadow = true;
      g.add(crown2);
      root.add(g);
    };
    makeTree(-9.4, -4.2, 1.15);
    makeTree(6.6, -4.6, 1.3);
    makeTree(-8.4, -5.6, 0.95);
    makeTree(7.6, -3.4, 1.05);
  }

  /* ================= 礁砂堆 ================= */

  const orePile = new THREE.Group();
  orePile.position.set(L.ore.x, 0, L.ore.z);
  root.add(orePile);
  {
    const base = new THREE.Mesh(
      new THREE.SphereGeometry(L.ore.r, 18, 10, 0, TAU, 0, Math.PI / 2),
      MAT.ore,
    );
    base.scale.y = L.ore.h / L.ore.r;
    base.castShadow = true; base.receiveShadow = true;
    orePile.add(base);

    const chunks = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.19, 0), MAT.oreBright, 40,
    );
    chunks.castShadow = true; chunks.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const rnd = seeded(2101);
    for (let i = 0; i < 40; i++) {
      const a = rnd() * TAU;
      const rr = Math.sqrt(rnd()) * L.ore.r * 0.88;
      const yy = L.ore.h * Math.sqrt(Math.max(0, 1 - (rr / L.ore.r) ** 2)) * 0.9 + 0.05;
      const s = 0.5 + rnd() * 0.9;
      dummy.position.set(Math.cos(a) * rr, yy, Math.sin(a) * rr);
      dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      dummy.scale.set(s, s * (0.6 + rnd() * 0.5), s);
      dummy.updateMatrix();
      chunks.setMatrixAt(i, dummy.matrix);
    }
    chunks.instanceMatrix.needsUpdate = true;
    orePile.add(chunks);

    // 矿筐
    const basket = new THREE.Mesh(cyl(0.22, 0.17, 0.18, 12), MAT.wood);
    basket.position.set(0.62, 0.16, 0.44);
    basket.castShadow = true; basket.receiveShadow = true;
    orePile.add(basket);
    const inBasket = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 0), MAT.oreBright);
    inBasket.position.set(0.62, 0.24, 0.44);
    inBasket.scale.y = 0.6;
    inBasket.castShadow = true;
    orePile.add(inBasket);
  }

  /* ================= 矿井（坑口木框 + 横板 + 挂灯） ================= */

  const shaftG = new THREE.Group();
  shaftG.position.set(S.x, 0, S.z);
  root.add(shaftG);
  {
    // 坑口（四角立柱）
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(box(0.12, S.h, 0.12), MAT.woodDark);
        post.position.set(sx * (S.w / 2 - 0.06), S.h / 2, sz * (S.d / 2 - 0.06));
        post.castShadow = true; post.receiveShadow = true;
        shaftG.add(post);
      }
    }
    // 顶上横板（防崩压）
    for (const z of [-S.d / 2 + 0.06, 0, S.d / 2 - 0.06]) {
      const beam = new THREE.Mesh(box(S.w + 0.2, 0.09, 0.14), MAT.wood);
      beam.position.set(0, S.h - 0.06, z);
      beam.castShadow = true; beam.receiveShadow = true;
      shaftG.add(beam);
    }
    // 竖向撑木
    for (const x of [-S.w / 2 + 0.06, S.w / 2 - 0.06]) {
      const brace = new THREE.Mesh(box(0.07, 0.07, S.d), MAT.wood);
      brace.position.set(x, S.h - 0.16, 0);
      brace.castShadow = true;
      shaftG.add(brace);
    }
    // 坑口内壁与底
    const inner = new THREE.Mesh(
      new THREE.BoxGeometry(S.w - 0.16, S.h - 0.1, S.d - 0.16), MAT.shaftInner,
    );
    inner.position.set(0, (S.h - 0.1) / 2 - 0.05, 0);
    shaftG.add(inner);
    const bottom = new THREE.Mesh(box(S.w - 0.16, 0.06, S.d - 0.16), MAT.charge);
    bottom.position.set(0, 0.04, 0);
    shaftG.add(bottom);

    // 挂灯
    const lampG = new THREE.Group();
    lampG.position.set(0, S.h - 0.32, 0);
    shaftG.add(lampG);
    const cord = new THREE.Mesh(cyl(0.012, 0.012, 0.26, 5), MAT.woodDark);
    cord.position.y = 0.13;
    lampG.add(cord);
    const lampBody = new THREE.Mesh(cyl(0.10, 0.13, 0.18, 10), MAT.clayDark);
    lampBody.castShadow = true;
    lampG.add(lampBody);
    const lampGlow = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), MAT.molten);
    lampGlow.position.y = 0.02;
    lampGlow.name = 'lampGlow';
    lampG.add(lampGlow);
    const lampLight = new THREE.PointLight(0xffb266, 0.7, 3.4, 2);
    lampLight.position.y = 0.02;
    lampG.add(lampLight);

    // 矿筐与铁锹
    const basket = new THREE.Mesh(cyl(0.24, 0.19, 0.2, 12), MAT.wood);
    basket.position.set(S.w / 2 + 0.34, 0.15, 0.42);
    basket.castShadow = true; basket.receiveShadow = true;
    shaftG.add(basket);
    const inBasket = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 0), MAT.oreBright);
    inBasket.position.set(S.w / 2 + 0.34, 0.24, 0.42);
    inBasket.scale.y = 0.6;
    shaftG.add(inBasket);

    const shovel = new THREE.Group();
    shovel.position.set(-S.w / 2 - 0.30, 0.16, 0.40);
    shovel.rotation.set(0, 0.5, -0.6);
    const handle = new THREE.Mesh(cyl(0.022, 0.028, 1.0, 6), MAT.wood);
    handle.position.y = 0.6;
    handle.castShadow = true;
    shovel.add(handle);
    const blade = new THREE.Mesh(box(0.22, 0.03, 0.28), MAT.iron);
    blade.position.y = 0.08;
    blade.castShadow = true;
    shovel.add(blade);
    shaftG.add(shovel);
  }

  /* ================= 土墩熔炼炉 ================= */

  const furnaceG = new THREE.Group();
  furnaceG.position.set(F.x, 0, F.z);
  root.add(furnaceG);

  let furnaceLight;
  {
    const platform = new THREE.Mesh(box(1.85, F.platformH, 1.85), MAT.stone);
    platform.position.y = F.platformH / 2;
    platform.castShadow = true; platform.receiveShadow = true;
    furnaceG.add(platform);

    // 土筑巨墩
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(F.rTop, F.rBot, F.bodyH, 26, 1, true),
      MAT.clay,
    );
    body.position.y = F.platformH + F.bodyH / 2;
    body.castShadow = true; body.receiveShadow = true;
    furnaceG.add(body);

    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(F.rTop - 0.07, F.rBot - 0.07, F.bodyH - 0.04, 24, 1, true),
      MAT.shaftInner,
    );
    inner.position.y = F.platformH + F.bodyH / 2;
    furnaceG.add(inner);

    // 底铺瓷屑、炭灰
    const bottom = new THREE.Mesh(cyl(F.rBot - 0.12, F.rBot - 0.12, 0.06, 22), MAT.charge);
    bottom.position.y = F.platformH + 0.12;
    furnaceG.add(bottom);

    // 炉箍
    for (const yy of [F.platformH + 0.42, F.platformH + 1.14]) {
      const t = (yy - F.platformH) / F.bodyH;
      const r = F.rBot + (F.rTop - F.rBot) * t;
      const band = new THREE.Mesh(new THREE.TorusGeometry(r + 0.012, 0.026, 8, 28), MAT.iron);
      band.rotation.x = Math.PI / 2;
      band.position.y = yy;
      band.castShadow = true;
      furnaceG.add(band);
    }

    const rim = new THREE.Mesh(new THREE.TorusGeometry(F.rTop, 0.045, 8, 28), MAT.stoneDark);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = F.platformH + F.bodyH;
    furnaceG.add(rim);

    // 炉内炭火
    const ember = new THREE.Mesh(cyl(F.rBot - 0.16, F.rBot - 0.16, 0.05, 22), MAT.ember);
    ember.position.y = F.platformH + 0.22;
    ember.name = 'furnaceEmber';
    furnaceG.add(ember);

    // 进风口（透管）
    const tuyere = new THREE.Mesh(cyl(0.12, 0.15, 0.18, 12), MAT.charge);
    tuyere.rotation.x = Math.PI / 2;
    tuyere.position.set(0, L.tuyere.y, L.tuyere.z);
    tuyere.name = 'tuyere';
    furnaceG.add(tuyere);

    furnaceLight = new THREE.PointLight(0xff7a2a, 0, 9, 2);
    furnaceLight.position.set(0, 1.4, 0.5);
    furnaceG.add(furnaceLight);
  }

  /* 炉顶火焰与烟 */
  const furnaceFlames = [];
  {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      const r = 0.14 + (i % 3) * 0.06;
      const m = new THREE.Mesh(
        new THREE.ConeGeometry(0.10 + (i % 2) * 0.03, 0.40 + (i % 3) * 0.1, 6),
        MAT.fire,
      );
      m.position.set(Math.cos(a) * r, topY + 0.2, Math.sin(a) * r);
      m.userData.phase = i * 0.73;
      m.userData.baseY = topY + 0.2;
      furnaceG.add(m);
      furnaceFlames.push(m);
    }
  }
  const furnaceSmoke = [];
  {
    const sGeo = new THREE.SphereGeometry(0.2, 10, 8);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(sGeo, MAT.smoke);
      m.position.set(0, topY + 0.25 + i * 0.14, 0);
      m.userData.phase = i / 8;
      furnaceG.add(m);
      furnaceSmoke.push(m);
    }
  }

  /* ================= 栗木炭丛架 ================= */

  const charcoalPile = new THREE.Group();
  charcoalPile.position.set(L.charcoal.x, 0, L.charcoal.z);
  root.add(charcoalPile);
  {
    const base = new THREE.Mesh(
      new THREE.SphereGeometry(L.charcoal.r, 16, 8, 0, TAU, 0, Math.PI / 2),
      MAT.charcoal,
    );
    base.scale.y = L.charcoal.h / L.charcoal.r;
    base.castShadow = true; base.receiveShadow = true;
    charcoalPile.add(base);

    const chunks = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.16, 0.12, 0.15), MAT.charcoal, 40,
    );
    chunks.castShadow = true; chunks.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const rnd = seeded(2102);
    for (let i = 0; i < 40; i++) {
      const a = rnd() * TAU;
      const rr = Math.sqrt(rnd()) * L.charcoal.r * 0.86;
      const yy = L.charcoal.h * Math.sqrt(Math.max(0, 1 - (rr / L.charcoal.r) ** 2)) * 0.88 + 0.06;
      const s = 0.55 + rnd() * 0.8;
      dummy.position.set(Math.cos(a) * rr, yy, Math.sin(a) * rr);
      dummy.rotation.set(0, rnd() * 3, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      chunks.setMatrixAt(i, dummy.matrix);
    }
    chunks.instanceMatrix.needsUpdate = true;
    charcoalPile.add(chunks);
  }

  /* ================= 砖墙 ================= */

  const wallG = new THREE.Group();
  wallG.position.set(W.x, 0, W.z);
  root.add(wallG);
  {
    const wall = new THREE.Mesh(box(W.w, W.h, W.d), MAT.brick);
    wall.position.y = W.h / 2;
    wall.castShadow = true; wall.receiveShadow = true;
    wallG.add(wall);

    // 砖缝：沿 X 铺开一面，贴在朝向镜头的 +Z 面
    const bricks = new THREE.InstancedMesh(box(0.30, 0.11, 0.06), MAT.stoneDark, 96);
    bricks.castShadow = true;
    const dummy = new THREE.Object3D();
    const rnd = seeded(2103);
    for (let i = 0; i < 96; i++) {
      const row = i % 8;
      const col = Math.floor(i / 8);
      dummy.position.set(
        -W.w / 2 + 0.18 + col * (W.w / 12) + (rnd() - 0.5) * 0.04,
        0.16 + row * (W.h / 8) + rnd() * 0.03,
        W.d / 2 + 0.005,
      );
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bricks.setMatrixAt(i, dummy.matrix);
    }
    bricks.instanceMatrix.needsUpdate = true;
    wallG.add(bricks);

    const coping = new THREE.Mesh(box(W.w + 0.12, 0.10, W.d + 0.10), MAT.stoneDark);
    coping.position.y = W.h + 0.05;
    coping.castShadow = true; coping.receiveShadow = true;
    wallG.add(coping);
  }

  /* ================= 风箱 ================= */

  const bellowsG = new THREE.Group();
  bellowsG.position.set(B.x, 0, B.z);
  root.add(bellowsG);

  let rodGroup;
  {
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(box(0.09, B.standH, 0.09), MAT.woodDark);
        leg.position.set(sx * (B.w / 2 - 0.06), B.standH / 2, sz * (B.d / 2 - 0.06));
        leg.castShadow = true; leg.receiveShadow = true;
        bellowsG.add(leg);
      }
    }

    const body = new THREE.Mesh(box(B.w, B.h, B.d), MAT.wood);
    body.position.y = B.y;
    body.castShadow = true; body.receiveShadow = true;
    bellowsG.add(body);

    for (const y of [B.y + B.h / 2, B.y - B.h / 2]) {
      const slat = new THREE.Mesh(box(B.w + 0.06, 0.05, B.d + 0.06), MAT.woodDark);
      slat.position.y = y;
      slat.castShadow = true;
      bellowsG.add(slat);
    }
    for (const z of [B.d / 2, -B.d / 2]) {
      const panel = new THREE.Mesh(box(B.w, B.h, 0.05), MAT.woodDark);
      panel.position.set(0, B.y, z);
      panel.castShadow = true;
      bellowsG.add(panel);
    }
    for (const x of [B.w / 2, -B.w / 2]) {
      const panel = new THREE.Mesh(box(0.05, B.h, B.d), MAT.woodDark);
      panel.position.set(x, B.y, 0);
      panel.castShadow = true;
      bellowsG.add(panel);
    }

    rodGroup = new THREE.Group();
    rodGroup.position.y = B.y;
    bellowsG.add(rodGroup);

    const piston = new THREE.Mesh(box(B.w - 0.1, B.h - 0.1, 0.06), MAT.woodDark);
    piston.castShadow = true;
    rodGroup.add(piston);

    for (const sx of [-0.2, 0.2]) {
      const rod = new THREE.Mesh(cyl(0.035, 0.035, 1.15, 8), MAT.woodDark);
      rod.rotation.x = Math.PI / 2;
      rod.position.set(sx, 0, 0.65);
      rod.castShadow = true;
      rodGroup.add(rod);
    }
    const handle = new THREE.Mesh(box(0.62, 0.07, 0.08), MAT.wood);
    handle.position.set(0, 0, 1.28);
    handle.castShadow = true;
    rodGroup.add(handle);
  }

  // 透管：风箱 → 炉侧进风口
  {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(B.x - B.w / 2, B.y + B.h / 2 + 0.06, B.z),
      new THREE.Vector3(B.x - 0.7, B.y + B.h / 2 + 0.16, B.z - 0.5),
      new THREE.Vector3(F.x - 0.5, L.tuyere.y + 0.2, L.tuyere.z + 0.3),
      new THREE.Vector3(F.x, L.tuyere.y, L.tuyere.z + 0.02),
    ]);
    const pipe = new THREE.Mesh(new THREE.TubeGeometry(curve, 22, 0.08, 8, false), MAT.clay);
    pipe.castShadow = true; pipe.receiveShadow = true;
    root.add(pipe);
  }

  /* ================= 铅团（银隐铅中）与冷定石板 ================= */

  const buttonG = new THREE.Group();
  buttonG.position.set(L.button.x, 0, L.button.z);
  root.add(buttonG);
  const buttonMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.30, 0), MAT.lead);
  buttonMesh.position.y = 0.44;
  buttonMesh.castShadow = true; buttonMesh.receiveShadow = true;
  buttonG.add(buttonMesh);
  {
    const slab = new THREE.Mesh(box(1.25, 0.16, 1.05), MAT.stone);
    slab.position.y = 0.08;
    slab.castShadow = true; slab.receiveShadow = true;
    buttonG.add(slab);
    const mat = new THREE.Mesh(box(1.0, 0.03, 0.82), MAT.clayDark);
    mat.position.y = 0.175;
    buttonG.add(mat);
  }

  /* ================= 分金炉（虾蟆炉） ================= */

  const cupelG = new THREE.Group();
  cupelG.position.set(C.x, 0, C.z);
  root.add(cupelG);

  let cupelLight;
  let cupelBed;
  const cupelFlames = [];
  const cupelFumes = [];
  {
    const base = new THREE.Mesh(box(C.r * 2.3, 0.14, C.r * 2.1), MAT.stone);
    base.position.y = 0.07;
    base.castShadow = true; base.receiveShadow = true;
    cupelG.add(base);

    // 炉身：低矮的「虾蟆」形
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(C.r, 22, 14, 0, TAU, 0, Math.PI / 2),
      MAT.clay,
    );
    body.scale.set(1.12, C.h / C.r, 1.0);
    body.position.y = 0.14;
    body.castShadow = true; body.receiveShadow = true;
    cupelG.add(body);

    const inner = new THREE.Mesh(
      new THREE.SphereGeometry(C.r - 0.07, 20, 12, 0, TAU, 0, Math.PI / 2),
      MAT.shaftInner,
    );
    inner.scale.set(1.12, (C.h - 0.06) / (C.r - 0.07), 1.0);
    inner.position.y = 0.17;
    cupelG.add(inner);

    // 坩（炉内熔池）
    cupelBed = new THREE.Mesh(box(C.r * 0.95, 0.04, C.r * 0.80), MAT.molten);
    cupelBed.position.y = 0.27;
    cupelG.add(cupelBed);

    // 透一门（门缝）
    const doorFrame = new THREE.Mesh(box(0.30, 0.34, 0.06), MAT.clayDark);
    doorFrame.position.set(0, 0.36, C.r * 0.97);
    cupelG.add(doorFrame);
    const doorGlow = new THREE.Mesh(box(0.18, 0.22, 0.03), MAT.molten);
    doorGlow.position.set(0, 0.36, C.r * 1.0);
    doorGlow.name = 'doorGlow';
    cupelG.add(doorGlow);

    // 松木炭匝围
    const ring = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.16, 0.13, 0.15), MAT.charcoal, 44,
    );
    ring.castShadow = true; ring.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const rnd = seeded(2104);
    for (let i = 0; i < 44; i++) {
      const a = (i / 44) * TAU + rnd() * 0.08;
      const rr = C.r * 1.22 + (rnd() - 0.5) * 0.12;
      const yy = 0.16 + rnd() * 0.14;
      dummy.position.set(Math.cos(a) * rr, yy, Math.sin(a) * rr * 0.92);
      dummy.rotation.set(0, rnd() * 3, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ring.setMatrixAt(i, dummy.matrix);
    }
    ring.instanceMatrix.needsUpdate = true;
    cupelG.add(ring);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const rx = 0.30 + (i % 3) * 0.10;
      const rz = 0.24 + (i % 2) * 0.09;
      const m = new THREE.Mesh(
        new THREE.ConeGeometry(0.062, 0.22 + (i % 3) * 0.06, 6), MAT.fire,
      );
      m.position.set(Math.cos(a) * rx * 0.75, C.h + 0.10, Math.sin(a) * rz * 0.75);
      m.userData.phase = i * 0.81;
      m.userData.baseY = C.h + 0.10;
      cupelG.add(m);
      cupelFlames.push(m);
    }

    // 白色铅烟（从门缝与炉顶冒出）
    const fGeo = new THREE.SphereGeometry(0.16, 10, 8);
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(fGeo, MAT.fume);
      m.position.set(0, C.h + 0.2 + i * 0.12, 0);
      m.userData.phase = i / 10;
      cupelG.add(m);
      cupelFumes.push(m);
    }

    cupelLight = new THREE.PointLight(0xffb066, 0, 7, 2);
    cupelLight.position.set(0, 0.7, 0.3);
    cupelG.add(cupelLight);
  }

  /* ================= 柳枝（燃照）与执枝的匠人 ================= */

  const willowG = new THREE.Group();
  willowG.position.set(L.willow.x, 0, L.willow.z);
  root.add(willowG);
  {
    const branch = new THREE.Mesh(cyl(0.018, 0.026, 0.80, 6), MAT.willow);
    branch.rotation.x = -0.75;
    branch.position.set(0, 0.70, -0.14);
    branch.castShadow = true;
    willowG.add(branch);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.17, 6), MAT.fire);
    tip.rotation.x = -0.75 - Math.PI / 2;
    tip.position.set(0, 0.86, -0.47);
    tip.name = 'willowTip';
    willowG.add(tip);
  }

  /* ================= 铅灰堆（陀僧）与扁担铅 ================= */

  const lithargePile = new THREE.Group();
  lithargePile.position.set(L.litharge.x, 0, L.litharge.z);
  root.add(lithargePile);
  {
    const base = new THREE.Mesh(
      new THREE.SphereGeometry(L.litharge.r, 16, 8, 0, TAU, 0, Math.PI / 2),
      MAT.litharge,
    );
    base.scale.y = L.litharge.h / L.litharge.r;
    base.castShadow = true; base.receiveShadow = true;
    lithargePile.add(base);

    const chunks = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.16, 0), MAT.litharge, 26,
    );
    chunks.castShadow = true; chunks.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const rnd = seeded(2105);
    for (let i = 0; i < 26; i++) {
      const a = rnd() * TAU;
      const rr = Math.sqrt(rnd()) * L.litharge.r * 0.86;
      const yy = L.litharge.h * Math.sqrt(Math.max(0, 1 - (rr / L.litharge.r) ** 2)) * 0.86 + 0.05;
      const s = 0.55 + rnd() * 0.85;
      dummy.position.set(Math.cos(a) * rr, yy, Math.sin(a) * rr);
      dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      dummy.scale.set(s, s * 0.8, s);
      dummy.updateMatrix();
      chunks.setMatrixAt(i, dummy.matrix);
    }
    chunks.instanceMatrix.needsUpdate = true;
    lithargePile.add(chunks);

    // 扁担铅（再入炉炼成的商品铅）
    const bar = new THREE.Mesh(box(0.72, 0.10, 0.15), MAT.lead);
    bar.position.set(0.42, 0.08, 0.38);
    bar.rotation.y = 0.42;
    bar.castShadow = true; bar.receiveShadow = true;
    lithargePile.add(bar);
  }

  /* ================= 银锈与炉底（回炉料） ================= */

  const rustPile = new THREE.Group();
  rustPile.position.set(L.rust.x, 0, L.rust.z);
  root.add(rustPile);
  {
    const base = new THREE.Mesh(
      new THREE.SphereGeometry(L.rust.r, 14, 8, 0, TAU, 0, Math.PI / 2),
      MAT.rust,
    );
    base.scale.y = L.rust.h / L.rust.r;
    base.castShadow = true; base.receiveShadow = true;
    rustPile.add(base);
    const chunks = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.13, 0), MAT.rust, 18,
    );
    chunks.castShadow = true; chunks.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const rnd = seeded(2106);
    for (let i = 0; i < 18; i++) {
      const a = rnd() * TAU;
      const rr = Math.sqrt(rnd()) * L.rust.r * 0.85;
      const yy = L.rust.h * Math.sqrt(Math.max(0, 1 - (rr / L.rust.r) ** 2)) * 0.85 + 0.04;
      const s = 0.55 + rnd() * 0.8;
      dummy.position.set(Math.cos(a) * rr, yy, Math.sin(a) * rr);
      dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      dummy.scale.set(s, s * 0.8, s);
      dummy.updateMatrix();
      chunks.setMatrixAt(i, dummy.matrix);
    }
    chunks.instanceMatrix.needsUpdate = true;
    rustPile.add(chunks);
  }

  /* ================= 生银银锭 ================= */

  const silverG = new THREE.Group();
  silverG.position.set(L.silver.x, 0, L.silver.z);
  root.add(silverG);
  const ingots = [];
  {
    const slab = new THREE.Mesh(box(1.45, 0.14, 1.10), MAT.stone);
    slab.position.y = 0.07;
    slab.castShadow = true; slab.receiveShadow = true;
    silverG.add(slab);
    const mat = new THREE.Mesh(box(1.2, 0.03, 0.88), MAT.clayDark);
    mat.position.y = 0.155;
    silverG.add(mat);

    const ingotGeo = box(0.34, 0.12, 0.26);
    for (let layer = 0; layer < 2; layer++) {
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 3; col++) {
          const m = new THREE.Mesh(ingotGeo, MAT.silver);
          m.position.set((col - 1) * 0.37, 0.22 + layer * 0.13, (row - 0.5) * 0.30);
          m.rotation.y = (col * 0.05 + row * 0.07 + layer * 0.04) - 0.05;
          m.castShadow = true; m.receiveShadow = true;
          silverG.add(m);
          ingots.push(m);
        }
      }
    }
    // 「茶经」：一块表面有圆星记号的银
    const star = new THREE.Mesh(cyl(0.055, 0.055, 0.012, 12), MAT.wireSilver);
    star.position.set(0.36, 0.36, 0.15);
    star.name = 'chajing';
    silverG.add(star);
  }

  /* ================= 银丝与槽模 ================= */

  const wireG = new THREE.Group();
  wireG.position.set(L.wire.x, 0, L.wire.z);
  root.add(wireG);
  {
    const table = new THREE.Mesh(box(1.35, 0.12, 0.86), MAT.woodDark);
    table.position.y = 0.06;
    table.castShadow = true; table.receiveShadow = true;
    wireG.add(table);
    // 槽（四围匡住）
    const groove = new THREE.Mesh(box(1.05, 0.09, 0.30), MAT.stone);
    groove.position.set(0, 0.16, 0);
    groove.castShadow = true; groove.receiveShadow = true;
    wireG.add(groove);
    for (const sz of [-0.19, 0.19]) {
      const side = new THREE.Mesh(box(1.10, 0.09, 0.05), MAT.stoneDark);
      side.position.set(0, 0.20, sz);
      wireG.add(side);
    }
    for (const sx of [-0.52, 0.52]) {
      const end = new THREE.Mesh(box(0.05, 0.09, 0.34), MAT.stoneDark);
      end.position.set(sx, 0.20, 0);
      wireG.add(end);
    }
    // 银丝
    for (let i = 0; i < 7; i++) {
      const w = new THREE.Mesh(cyl(0.012, 0.012, 0.95, 5), MAT.wireSilver);
      w.rotation.z = Math.PI / 2;
      w.position.set(0, 0.215, -0.10 + i * 0.033);
      wireG.add(w);
    }
  }

  /* ================= 天平与砝码 ================= */

  const balanceG = new THREE.Group();
  balanceG.position.set(L.balance.x, 0, L.balance.z);
  root.add(balanceG);
  let balanceBeam;
  {
    const base = new THREE.Mesh(box(0.92, 0.10, 0.62), MAT.woodDark);
    base.position.y = 0.05;
    base.castShadow = true; base.receiveShadow = true;
    balanceG.add(base);
    const pillar = new THREE.Mesh(cyl(0.045, 0.06, 1.02, 10), MAT.wood);
    pillar.position.y = 0.61;
    pillar.castShadow = true; pillar.receiveShadow = true;
    balanceG.add(pillar);
    const cap = new THREE.Mesh(cyl(0.10, 0.10, 0.05, 10), MAT.brass || MAT.stoneDark);
    cap.position.y = 1.14;
    balanceG.add(cap);

    balanceBeam = new THREE.Group();
    balanceBeam.position.y = 1.16;
    balanceG.add(balanceBeam);
    const beam = new THREE.Mesh(box(1.16, 0.035, 0.045), MAT.wood);
    beam.castShadow = true;
    balanceBeam.add(beam);

    for (const sx of [-1, 1]) {
      const pan = new THREE.Mesh(cyl(0.17, 0.13, 0.04, 14), MAT.stoneDark);
      pan.position.set(sx * 0.52, -0.16, 0);
      pan.castShadow = true;
      balanceBeam.add(pan);
      for (const oz of [-0.11, 0.11]) {
        const wire = new THREE.Mesh(cyl(0.006, 0.006, 0.16, 4), MAT.iron);
        wire.position.set(sx * 0.52 + oz, -0.08, 0);
        balanceBeam.add(wire);
      }
    }
    // 砝码
    const weights = [];
    for (let i = 0; i < 3; i++) {
      const w = new THREE.Mesh(cyl(0.045, 0.055, 0.07 + i * 0.025, 12), MAT.stoneDark);
      w.position.set(-0.52 + (i - 1) * 0.11, -0.10 + (0.07 + i * 0.025) / 2, 0.05);
      w.castShadow = true;
      balanceG.add(w);
      weights.push(w);
    }
  }

  /* ================= 人物 ================= */

  function makeWorker() {
    const g = new THREE.Group();
    for (const sz of [-0.09, 0.09]) {
      const leg = new THREE.Mesh(cyl(0.055, 0.05, 0.55, 8), MAT.worker);
      leg.position.set(0, 0.28, sz);
      leg.castShadow = true; leg.receiveShadow = true;
      g.add(leg);
    }
    const body = new THREE.Mesh(cyl(0.15, 0.19, 0.56, 10), MAT.worker);
    body.position.y = 0.84;
    body.castShadow = true; body.receiveShadow = true;
    g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), MAT.skin);
    head.position.y = 1.25;
    head.castShadow = true;
    g.add(head);
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.12, 12), MAT.hat);
    hat.position.y = 1.38;
    hat.castShadow = true;
    g.add(hat);
    for (const sz of [-0.16, 0.16]) {
      const arm = new THREE.Mesh(cyl(0.035, 0.04, 1, 6), MAT.worker);
      setBar(arm,
        new THREE.Vector3(0, 1.06, sz),
        new THREE.Vector3(0.32, 0.98, sz * 1.1));
      arm.castShadow = true;
      g.add(arm);
    }
    return g;
  }

  // 风箱后的两名拉风匠人
  {
    const rnd = seeded(2107);
    for (const w of L.workers) {
      const g = makeWorker();
      g.position.set(w.x, 0, w.z);
      g.rotation.y = Math.PI / 2 + (rnd() - 0.5) * 0.2;
      root.add(g);
    }
  }

  // 分金炉边执柳枝的匠人
  {
    const w = L.cupelWorker;
    const g = makeWorker();
    g.position.set(w.x, 0, w.z);
    g.rotation.y = Math.atan2(L.cupel.z - w.z, L.cupel.x - w.x);
    root.add(g);
    const arm = new THREE.Mesh(cyl(0.032, 0.036, 0.72, 6), MAT.worker);
    setBar(arm,
      new THREE.Vector3(0, 1.02, 0),
      new THREE.Vector3(-0.52, 0.92, -0.30));
    arm.castShadow = true;
    g.add(arm);
  }

  /* ================= 粒子 ================= */

  const makeSparkSystem = (count, seed, spanX, spanZ, baseY, rise, origin) => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const points = new THREE.Points(geo, MAT.spark);
    points.frustumCulled = false;
    root.add(points);
    const seeds = [];
    const rnd = seeded(seed);
    for (let i = 0; i < count; i++) {
      seeds.push({
        phase: rnd(),
        speed: 0.22 + rnd() * 0.5,
        x: (rnd() - 0.5) * spanX,
        z: (rnd() - 0.5) * spanZ,
        drift: 0.35 + rnd() * 0.9,
      });
    }
    return { points, geo, pos, seeds, origin, baseY, rise, count };
  };

  const furnaceSparks = makeSparkSystem(42, 2108, 0.55, 0.55, topY + 0.1, 2.0, F);
  const cupelSparks = makeSparkSystem(30, 2109, 0.62, 0.5, C.h + 0.2, 1.2, C);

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
  addHotspot('ore', L.ore.x, L.ore.h + 0.34, L.ore.z);
  addHotspot('shaft', S.x, S.h + 0.26, S.z);
  addHotspot('furnace', F.x, topY + 0.34, F.z);
  addHotspot('charcoal', L.charcoal.x, L.charcoal.h + 0.28, L.charcoal.z);
  addHotspot('bellows', B.x, B.y + B.h / 2 + 0.22, B.z);
  addHotspot('button', L.button.x, 0.86, L.button.z);
  addHotspot('cupel', C.x, C.h + 0.44, C.z);
  addHotspot('willow', L.willow.x, 1.18, L.willow.z);
  addHotspot('litharge', L.litharge.x, L.litharge.h + 0.26, L.litharge.z);
  addHotspot('silver', L.silver.x, 0.48, L.silver.z);
  addHotspot('wire', L.wire.x, 0.34, L.wire.z);
  addHotspot('balance', L.balance.x, 1.36, L.balance.z);
  addHotspot('rust', L.rust.x, L.rust.h + 0.22, L.rust.z);

  /* ================= 剖切 ================= */

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.15);
  let clipping = false;
  function setClipping(on, zPos) {
    clipping = !!on;
    clipPlane.constant = zPos;
    for (const m of clipMats) {
      m.clippingPlanes = on ? [clipPlane] : null;
      m.clipShadows = on;
      m.needsUpdate = true;
    }
  }

  /* ================= 阴影 ================= */

  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o === ground) { o.castShadow = false; return; }
    if (!o.material || o.material.transparent || o.material.isMeshBasicMaterial) return;
    o.receiveShadow = true;
    o.castShadow = true;
  });
  ground.castShadow = false;
  path.castShadow = false;

  /* ================= 每帧更新 ================= */

  function update(dt, d) {
    const t = sim.time;
    const fireOn = !!d.combustionOn;
    const heat = clamp((d.furnaceT - 200) / 1000, 0, 1);
    const meltOk = fireOn && d.melt > 0.02;
    const cupelOn = fireOn && d.blastOn && d.blow > 0 && d.blowT > 200;
    const cupelHeat = clamp((d.blowT - 300) / 700, 0, 1);

    /* ---- 熔炼炉 ---- */
    for (const f of furnaceFlames) {
      f.visible = fireOn;
      if (fireOn) {
        const k = 0.8 + 0.3 * Math.abs(Math.sin(t * 6.0 + f.userData.phase));
        f.scale.y = k;
        f.position.y = f.userData.baseY + 0.03 * Math.sin(t * 7.2 + f.userData.phase);
      }
    }
    const emberMesh = furnaceG.getObjectByName('furnaceEmber');
    if (emberMesh) {
      emberMesh.visible = fireOn;
      emberMesh.scale.setScalar(0.4 + 0.6 * heat);
    }
    furnaceLight.intensity = fireOn ? 0.25 + 1.8 * heat : 0;
    MAT.fire.opacity = 0.7 + 0.2 * heat;

    for (const m of furnaceSmoke) {
      m.visible = fireOn;
      if (!fireOn) continue;
      const u = (t * 0.12 + m.userData.phase) % 1;
      m.position.set(
        Math.sin(u * 6 + m.userData.phase * 20) * 0.2,
        topY + 0.25 + u * 1.8,
        Math.cos(u * 5 + m.userData.phase * 14) * 0.16,
      );
      const s = 0.55 + u * 1.15;
      m.scale.set(s, s, s);
    }
    MAT.smoke.opacity = 0.05 + 0.14 * heat;

    /* ---- 分金炉 ---- */
    for (const f of cupelFlames) {
      f.visible = cupelOn;
      if (cupelOn) {
        const k = 0.72 + 0.34 * Math.abs(Math.sin(t * 5.4 + f.userData.phase));
        f.scale.y = k;
        f.position.y = f.userData.baseY + 0.025 * Math.sin(t * 6.6 + f.userData.phase);
      }
    }
    // 坩：只有铅还剩得多时才明显；铅越少，坩越接近银白
    const leadFrac = d.button > 1e-9 ? d.pbLeft / Math.max(d.pbButton, 1e-9) : 0;
    const cupelRunning = cupelOn && d.button > 1e-6;
    cupelBed.visible = cupelRunning;
    if (cupelRunning) {
      const hot = clamp(leadFrac * 3, 0, 1);
      MAT.molten.color.setRGB(
        0.92 - 0.55 * hot, 0.45 - 0.18 * hot, 0.12 + 0.55 * hot, THREE.SRGBColorSpace,
      );
      MAT.molten.color.lerpColors(
        new THREE.Color(0xfff0d8), new THREE.Color(0xff8a3a), hot,
      );
    }
    const doorGlow = cupelG.getObjectByName('doorGlow');
    if (doorGlow) doorGlow.visible = cupelRunning;
    cupelLight.intensity = cupelOn ? 0.2 + 1.3 * cupelHeat : 0;

    // 白铅烟：铅没吹干净时最浓
    const fumeStrength = cupelOn ? clamp(leadFrac * 2.4, 0.15, 1) : 0;
    for (const m of cupelFumes) {
      m.visible = cupelOn;
      if (!cupelOn) continue;
      const u = (t * 0.17 + m.userData.phase) % 1;
      m.position.set(
        Math.sin(u * 5 + m.userData.phase * 18) * 0.28,
        C.h + 0.22 + u * 1.55,
        Math.cos(u * 4 + m.userData.phase * 12) * 0.22 + 0.06,
      );
      const s = 0.45 + u * 1.15;
      m.scale.set(s, s, s);
    }
    MAT.fume.opacity = 0.05 + 0.24 * fumeStrength;

    /* ---- 柳枝燃照：铅气越重，火越明显 ---- */
    const willowTip = willowG.getObjectByName('willowTip');
    if (willowTip) {
      willowTip.visible = cupelOn;
      if (cupelOn) {
        const k = 0.5 + 0.9 * clamp(leadFrac * 2.4, 0, 1);
        willowTip.scale.set(k, k * (0.8 + 0.3 * Math.abs(Math.sin(t * 4.2))), k);
      }
    }
    willowG.rotation.y = -0.18 + 0.12 * Math.sin(t * 1.3);

    /* ---- 火星 ---- */
    const updateSparks = (sys, on) => {
      sys.points.visible = on;
      if (!on) return;
      const attr = sys.geo.getAttribute('position');
      for (let i = 0; i < sys.count; i++) {
        const s = sys.seeds[i];
        const u = (t * s.speed + s.phase) % 1;
        const spread = 0.35 + u * 0.75;
        attr.array[i * 3] = sys.origin.x + s.x * spread * s.drift;
        attr.array[i * 3 + 1] = sys.baseY + u * sys.rise;
        attr.array[i * 3 + 2] = sys.origin.z + s.z * spread * s.drift;
      }
      attr.needsUpdate = true;
    };
    updateSparks(furnaceSparks, fireOn);
    updateSparks(cupelSparks, cupelOn);

    /* ---- 料堆随装料缩放 ---- */
    orePile.scale.setScalar(clamp(0.5 + 0.5 * clamp(d.oreMass / 600, 0, 2.2), 0.35, 1.6));
    charcoalPile.scale.setScalar(
      clamp(0.45 + 0.55 * clamp(d.charcoal / 200, 0, 2.4), 0.3, 1.7),
    );

    /* ---- 铅团 ---- */
    const hasButton = meltOk && d.button > 1e-6;
    buttonMesh.visible = hasButton;
    if (hasButton) {
      const k = clamp(0.45 + 0.55 * Math.sqrt(d.button / 60), 0.4, 1.8);
      buttonMesh.scale.setScalar(k);
      buttonMesh.rotation.y = t * 0.15;
      const silverFrac = clamp(d.agButton / Math.max(d.button, 1e-9) * 4, 0, 1);
      MAT.lead.color.setRGB(
        0.42 + 0.24 * silverFrac, 0.43 + 0.24 * silverFrac,
        0.45 + 0.24 * silverFrac, THREE.SRGBColorSpace,
      );
    }

    /* ---- 铅灰堆随氧化量长大 ---- */
    const pbOxide = d.pbOxide || 0;
    lithargePile.scale.setScalar(clamp(0.4 + 0.6 * clamp(pbOxide / 61, 0, 2.2), 0.3, 1.7));

    /* ---- 银锭：数量随得银、颜色随成色 ---- */
    const silverKg = d.silver || 0;
    const showIngots = silverKg > 1e-4;
    const nBlocks = showIngots
      ? Math.ceil(ingots.length * clamp(silverKg / 2.7, 0, 1))
      : 0;
    for (let i = 0; i < ingots.length; i++) {
      ingots[i].visible = i < nBlocks;
    }
    const fin = clamp(d.fineness, 0, 1);
    const dull = clamp(1 - fin / 0.99, 0, 1);
    MAT.silver.color.setRGB(
      0.91 - 0.30 * dull, 0.925 - 0.31 * dull, 0.94 - 0.30 * dull, THREE.SRGBColorSpace,
    );
    MAT.silver.roughness = 0.22 + 0.5 * dull;
    const chajing = silverG.getObjectByName('chajing');
    if (chajing) chajing.visible = showIngots && fin > 0.9;

    /* ---- 天平：秤盘随得银下沉 ---- */
    if (balanceBeam) {
      const tilt = clamp(silverKg / 3.0, 0, 1) * 0.16;
      balanceBeam.rotation.z = -tilt;
    }

    /* ---- 风箱拉杆 ---- */
    rodGroup.position.z = fireOn ? 0.12 * Math.sin(t * 2.2) : 0;
  }

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam(id) {
      if (id === 'charge' || id === 'grade' || id === 'leadRatio' ||
          id === 'charcoal' || id === 'wind' || id === 'blow' || id === 'blowAir') {
        update(0, sim.derive());
      }
    },
  };
}
