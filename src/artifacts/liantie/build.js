/**
 * 炼铁（生熟炼铁炉）三维场景
 *
 * 坐标：X 自左向右为工序列
 *   铁矿堆 / 木炭堆 → 风箱 → 生铁炉 → 出铁口/铁水槽 → 方塘（炒铁炉）→ 熟铁块
 * Y 向上，Z 为前后。炉、方塘与铁水槽的尺寸都从 CONST.layout 推出。
 *
 * 剖切沿 Z 切：保留 z ≤ 切面的后半，从 +Z 看进去可看见炉膛与方塘内部。
 * 火焰、烟、火星、铁水滴与潮泥粒由 sim.time 驱动；铁水只在可出铁时显示。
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
  const P = L.puddle;
  const B = L.bellows;
  const T = L.trough;
  const topY = F.platformH + F.bodyH;

  /* ================= 材质与贴图 ================= */

  const texGround = groundTexture();
  const texStone = stoneTexture();
  const texStoneDark = stoneTexture('#6f6658', '#4b4439');
  const texBrick = stoneTexture('#8a5a44', '#5e3a2c');
  const texClay = stoneTexture('#9a7b5e', '#6d563e');
  const texClayDark = stoneTexture('#76604a', '#51402f');
  const texOre = stoneTexture('#a4613d', '#733f27');
  const texOreDark = stoneTexture('#7d472d', '#59301e');
  const texSlag = stoneTexture('#6f786b', '#4c5549');
  const texCharcoal = stoneTexture('#3a332c', '#1d1815');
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
    clayDark: new THREE.MeshStandardMaterial({ map: texClayDark, roughness: 1 }),
    furnaceInner: new THREE.MeshStandardMaterial({ color: 0x2b2118, roughness: 1, side: THREE.BackSide }),
    charge: new THREE.MeshStandardMaterial({ color: 0x241c16, roughness: 1 }),
    pipe: new THREE.MeshStandardMaterial({ color: 0x9b7d5e, roughness: 0.9, metalness: 0.05 }),

    ore: new THREE.MeshStandardMaterial({ map: texOre, roughness: 1 }),
    oreDark: new THREE.MeshStandardMaterial({ map: texOreDark, roughness: 1 }),
    charcoal: new THREE.MeshStandardMaterial({ map: texCharcoal, roughness: 1 }),
    slag: new THREE.MeshStandardMaterial({ map: texSlag, roughness: 1 }),
    slagDark: new THREE.MeshStandardMaterial({ map: texSlag, color: 0x8b9488, roughness: 1 }),
    mud: new THREE.MeshStandardMaterial({ map: texClay, color: 0xd7c49d, roughness: 1 }),

    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.88, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    basket: new THREE.MeshStandardMaterial({ map: texWood, color: 0xb89a52, roughness: 0.9 }),

    iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.5, metalness: 0.7 }),
    ingotIron: new THREE.MeshStandardMaterial({ color: 0x55565c, roughness: 0.5, metalness: 0.65 }),

    worker: new THREE.MeshStandardMaterial({ color: 0x5b6a7a, roughness: 0.95 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xc9a37a, roughness: 0.95 }),
    hat: new THREE.MeshStandardMaterial({ map: texWood, color: 0xc1ab70, roughness: 0.95 }),

    ember: new THREE.MeshBasicMaterial({ color: 0xff7a2a, toneMapped: false }),
    molten: new THREE.MeshBasicMaterial({ color: 0xff7a2a, toneMapped: false }),
    lump: new THREE.MeshStandardMaterial({
      color: 0xff7a2a, emissive: 0xff3a00, emissiveIntensity: 1.1,
      roughness: 0.6, metalness: 0.35,
    }),
    fire: new THREE.MeshBasicMaterial({
      color: 0xff7a2a, transparent: true, opacity: 0.84, depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    smoke: new THREE.MeshBasicMaterial({
      color: 0x6f6a62, transparent: true, opacity: 0.12, depthWrite: false,
    }),
    hotspot: new THREE.MeshBasicMaterial({
      color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false,
    }),
  };

  MAT.spark = new THREE.PointsMaterial({
    color: 0xffb04a, size: 0.065, sizeAttenuation: true, transparent: true,
    opacity: 0.92, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  MAT.drop = new THREE.PointsMaterial({
    color: 0xffb347, size: 0.055, sizeAttenuation: true, transparent: true,
    opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  MAT.mudDrop = new THREE.PointsMaterial({
    color: 0xd9c6a3, size: 0.035, sizeAttenuation: true, transparent: true,
    opacity: 0.75, depthWrite: false,
  });

  const clipMats = [];
  const reg = (m) => { if (m && !clipMats.includes(m)) clipMats.push(m); return m; };
  for (const k of [
    'stone', 'stoneDark', 'brick', 'clay', 'clayDark', 'furnaceInner',
    'charge', 'pipe', 'ember', 'molten', 'lump', 'iron',
  ]) reg(MAT[k]);

  /* ================= 地面与背景 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(24, 18), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, -1);
  ground.receiveShadow = true;
  root.add(ground);

  const path = new THREE.Mesh(box(14.5, 0.02, 2.1), MAT.path);
  path.position.set(-1.3, 0.012, 0.1);
  path.receiveShadow = true;
  root.add(path);

  {
    const rockGeo = new THREE.IcosahedronGeometry(0.28, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, MAT.stone, 46);
    rocks.castShadow = true; rocks.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const rnd = seeded(771);
    for (let i = 0; i < 46; i++) {
      const x = -9.5 + rnd() * 17.5;
      const z = -7.5 + rnd() * 4.4;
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
    const grass = new THREE.InstancedMesh(grassGeo, MAT.grass, 150);
    const dummy = new THREE.Object3D();
    const rnd = seeded(913);
    for (let i = 0; i < 150; i++) {
      const x = -9.8 + rnd() * 18;
      const z = -7.4 + rnd() * 5.1;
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
    makeTree(-8.4, -3.7, 1.15);
    makeTree(5.2, -4.3, 1.3);
    makeTree(-7.4, -5.2, 0.95);
    makeTree(6.3, -3.2, 1.05);
  }

  /* ================= 铁矿堆 ================= */

  const orePile = new THREE.Group();
  orePile.position.set(L.ore.x, 0, L.ore.z);
  root.add(orePile);
  {
    const base = new THREE.Mesh(
      new THREE.SphereGeometry(L.ore.r, 18, 10, 0, TAU, 0, Math.PI / 2),
      MAT.oreDark,
    );
    base.scale.y = L.ore.h / L.ore.r;
    base.castShadow = true; base.receiveShadow = true;
    orePile.add(base);

    const chunks = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.19, 0), MAT.ore, 34,
    );
    chunks.castShadow = true; chunks.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const rnd = seeded(1201);
    for (let i = 0; i < 34; i++) {
      const a = rnd() * TAU;
      const rr = Math.sqrt(rnd()) * L.ore.r * 0.88;
      const yy = L.ore.h * Math.sqrt(Math.max(0, 1 - (rr / L.ore.r) ** 2)) * 0.9 + 0.05;
      const s = 0.55 + rnd() * 0.9;
      dummy.position.set(Math.cos(a) * rr, yy, Math.sin(a) * rr);
      dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      dummy.scale.set(s, s * (0.6 + rnd() * 0.5), s);
      dummy.updateMatrix();
      chunks.setMatrixAt(i, dummy.matrix);
    }
    chunks.instanceMatrix.needsUpdate = true;
    orePile.add(chunks);

    const shovel = new THREE.Group();
    shovel.position.set(0.55, 0.15, 0.55);
    shovel.rotation.set(0, 0.4, -0.55);
    const handle = new THREE.Mesh(cyl(0.02, 0.026, 0.95, 6), MAT.wood);
    handle.position.y = 0.55;
    handle.castShadow = true;
    shovel.add(handle);
    const blade = new THREE.Mesh(box(0.2, 0.02, 0.26), MAT.iron);
    blade.position.y = 0.07;
    blade.castShadow = true;
    shovel.add(blade);
    orePile.add(shovel);
  }

  /* ================= 木炭堆 ================= */

  const charcoalPile = new THREE.Group();
  charcoalPile.position.set(L.charcoal.x, 0, L.charcoal.z);
  root.add(charcoalPile);
  {
    const base = new THREE.Mesh(
      new THREE.SphereGeometry(L.charcoal.r, 18, 10, 0, TAU, 0, Math.PI / 2),
      MAT.charcoal,
    );
    base.scale.y = L.charcoal.h / L.charcoal.r;
    base.castShadow = true; base.receiveShadow = true;
    charcoalPile.add(base);

    const chunks = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.17, 0.13, 0.16), MAT.charcoal, 34,
    );
    chunks.castShadow = true; chunks.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const rnd = seeded(1202);
    for (let i = 0; i < 34; i++) {
      const a = rnd() * TAU;
      const rr = Math.sqrt(rnd()) * L.charcoal.r * 0.86;
      const yy = L.charcoal.h * Math.sqrt(Math.max(0, 1 - (rr / L.charcoal.r) ** 2)) * 0.88 + 0.06;
      const s = 0.55 + rnd() * 0.8;
      dummy.position.set(Math.cos(a) * rr, yy, Math.sin(a) * rr);
      dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      chunks.setMatrixAt(i, dummy.matrix);
    }
    chunks.instanceMatrix.needsUpdate = true;
    charcoalPile.add(chunks);
  }

  /* ================= 炉渣堆 ================= */

  const slagPile = new THREE.Group();
  slagPile.position.set(L.slag.x, 0, L.slag.z);
  root.add(slagPile);
  {
    const base = new THREE.Mesh(
      new THREE.SphereGeometry(L.slag.r, 16, 8, 0, TAU, 0, Math.PI / 2),
      MAT.slagDark,
    );
    base.scale.y = L.slag.h / L.slag.r;
    base.castShadow = true; base.receiveShadow = true;
    slagPile.add(base);

    const chunks = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.17, 0), MAT.slag, 22,
    );
    chunks.castShadow = true; chunks.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const rnd = seeded(1203);
    for (let i = 0; i < 22; i++) {
      const a = rnd() * TAU;
      const rr = Math.sqrt(rnd()) * L.slag.r * 0.86;
      const yy = L.slag.h * Math.sqrt(Math.max(0, 1 - (rr / L.slag.r) ** 2)) * 0.86 + 0.05;
      const s = 0.55 + rnd() * 0.8;
      dummy.position.set(Math.cos(a) * rr, yy, Math.sin(a) * rr);
      dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      dummy.scale.set(s, s * (0.6 + rnd() * 0.5), s);
      dummy.updateMatrix();
      chunks.setMatrixAt(i, dummy.matrix);
    }
    chunks.instanceMatrix.needsUpdate = true;
    slagPile.add(chunks);
  }

  /* ================= 生铁炉 ================= */

  const furnaceG = new THREE.Group();
  furnaceG.position.set(F.x, 0, F.z);
  root.add(furnaceG);

  let furnaceLight;
  {
    const platform = new THREE.Mesh(box(1.75, F.platformH, 1.75), MAT.stone);
    platform.position.y = F.platformH / 2;
    platform.castShadow = true; platform.receiveShadow = true;
    furnaceG.add(platform);

    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(F.rTop, F.rBottom, F.bodyH, 28, 1, true),
      MAT.clay,
    );
    body.position.y = F.platformH + F.bodyH / 2;
    body.castShadow = true; body.receiveShadow = true;
    furnaceG.add(body);

    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(F.rTop - 0.07, F.rBottom - 0.07, F.bodyH - 0.04, 26, 1, true),
      MAT.furnaceInner,
    );
    inner.position.y = F.platformH + F.bodyH / 2;
    furnaceG.add(inner);

    const bottom = new THREE.Mesh(
      cyl(F.rBottom - 0.13, F.rBottom - 0.13, 0.06, 24), MAT.charge,
    );
    bottom.position.y = F.platformH + 0.13;
    furnaceG.add(bottom);

    for (const yy of [F.platformH + 0.34, F.platformH + 1.04, F.platformH + 1.74]) {
      const t = (yy - F.platformH) / F.bodyH;
      const r = F.rBottom + (F.rTop - F.rBottom) * t;
      const band = new THREE.Mesh(new THREE.TorusGeometry(r + 0.012, 0.028, 8, 32), MAT.iron);
      band.rotation.x = Math.PI / 2;
      band.position.y = yy;
      band.castShadow = true;
      furnaceG.add(band);
    }

    const rim = new THREE.Mesh(new THREE.TorusGeometry(F.rTop, 0.05, 8, 32), MAT.stoneDark);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = F.platformH + F.bodyH;
    furnaceG.add(rim);

    const charge = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.28, 12), MAT.charge);
    charge.position.y = F.platformH + F.bodyH + 0.09;
    furnaceG.add(charge);

    const tapT = (F.tapY - F.platformH) / F.bodyH;
    const tapR = F.rBottom + (F.rTop - F.rBottom) * tapT;
    const tapRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.036, 8, 18), MAT.clayDark);
    tapRing.rotation.y = Math.PI / 2;
    tapRing.position.set(tapR + 0.012, F.tapY, 0);
    furnaceG.add(tapRing);

    const tapGlow = new THREE.Mesh(box(0.06, 0.12, 0.16), MAT.ember);
    tapGlow.position.set(tapR + 0.03, F.tapY, 0);
    tapGlow.name = 'tapGlow';
    furnaceG.add(tapGlow);

    const spout = new THREE.Mesh(cyl(0.09, 0.115, 0.22, 12), MAT.clayDark);
    spout.rotation.z = Math.PI / 2;
    spout.position.set(tapR + 0.16, F.tapY, 0);
    spout.castShadow = true;
    furnaceG.add(spout);

    const tT = (L.tuyere.y - F.platformH) / F.bodyH;
    const tR = F.rBottom + (F.rTop - F.rBottom) * tT;
    const tuyere = new THREE.Mesh(cyl(0.13, 0.16, 0.18, 14), MAT.charge);
    tuyere.rotation.x = Math.PI / 2;
    tuyere.position.set(0, L.tuyere.y, tR + 0.04);
    furnaceG.add(tuyere);

    const ember = new THREE.Mesh(
      cyl(F.rBottom - 0.17, F.rBottom - 0.17, 0.05, 24), MAT.ember,
    );
    ember.position.y = F.platformH + 0.22;
    furnaceG.add(ember);

    furnaceLight = new THREE.PointLight(0xff7a2a, 0, 9, 2);
    furnaceLight.position.set(0, 1.5, 0.5);
    furnaceG.add(furnaceLight);
  }

  /* 炉顶火焰与烟 */

  const furnaceFlames = [];
  {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      const r = 0.16 + (i % 3) * 0.06;
      const m = new THREE.Mesh(
        new THREE.ConeGeometry(0.105 + (i % 2) * 0.03, 0.42 + (i % 3) * 0.1, 6),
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

  // 风管：风箱顶 → 炉侧进风口
  {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(B.x, B.y + B.h / 2 + 0.06, B.z),
      new THREE.Vector3(B.x + 0.5, B.y + B.h / 2 + 0.14, B.z - 0.15),
      new THREE.Vector3(F.x + 0.4, L.tuyere.y + 0.2, L.tuyere.z + 0.22),
      new THREE.Vector3(F.x, L.tuyere.y, L.tuyere.z + 0.02),
    ]);
    const pipe = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 24, 0.085, 8, false), MAT.pipe,
    );
    pipe.castShadow = true; pipe.receiveShadow = true;
    root.add(pipe);
  }

  /* ================= 铁水槽 ================= */

  const troughLen = Math.hypot(T.x1 - T.x0, T.y1 - T.y0);
  const troughAngle = Math.atan2(T.y1 - T.y0, T.x1 - T.x0);
  const troughMid = new THREE.Vector3((T.x0 + T.x1) / 2, (T.y0 + T.y1) / 2, T.z);
  {
    const trough = new THREE.Mesh(
      box(troughLen, 0.13, T.width), MAT.clay,
    );
    trough.position.set(troughMid.x, troughMid.y - 0.07, troughMid.z);
    trough.rotation.z = troughAngle;
    trough.castShadow = true; trough.receiveShadow = true;
    root.add(trough);

    for (const sz of [-T.width / 2, T.width / 2]) {
      const side = new THREE.Mesh(box(troughLen, 0.09, 0.05), MAT.clayDark);
      side.position.set(troughMid.x, troughMid.y - 0.01, troughMid.z + sz);
      side.rotation.z = troughAngle;
      side.castShadow = true;
      root.add(side);
    }
  }
  let ironStream;
  {
    ironStream = new THREE.Mesh(
      box(troughLen - 0.08, 0.025, 0.13), MAT.molten,
    );
    ironStream.position.set(troughMid.x, troughMid.y + 0.012, troughMid.z);
    ironStream.rotation.z = troughAngle;
    root.add(ironStream);
  }

  /* ================= 方塘（炒铁炉） ================= */

  const puddleG = new THREE.Group();
  puddleG.position.set(P.x, 0, P.z);
  root.add(puddleG);

  let puddleLight;
  let moltenBed;
  let lumpG;
  const puddleFlames = [];
  {
    const base = new THREE.Mesh(box(P.w + 0.26, 0.14, P.d + 0.26), MAT.stone);
    base.position.y = 0.07;
    base.castShadow = true; base.receiveShadow = true;
    puddleG.add(base);

    const floor = new THREE.Mesh(box(P.w, 0.09, P.d), MAT.clayDark);
    floor.position.y = 0.145;
    floor.castShadow = true; floor.receiveShadow = true;
    puddleG.add(floor);

    for (const z of [P.d / 2 + 0.06, -P.d / 2 - 0.06]) {
      const wall = new THREE.Mesh(box(P.w + 0.24, P.wallH, 0.12), MAT.brick);
      wall.position.set(0, 0.2 + P.wallH / 2, z);
      wall.castShadow = true; wall.receiveShadow = true;
      puddleG.add(wall);
    }
    for (const x of [P.w / 2 + 0.06, -P.w / 2 - 0.06]) {
      const wall = new THREE.Mesh(box(0.12, P.wallH, P.d), MAT.brick);
      wall.position.set(x, 0.2 + P.wallH / 2, 0);
      wall.castShadow = true; wall.receiveShadow = true;
      puddleG.add(wall);
    }

    moltenBed = new THREE.Mesh(box(P.w - 0.28, 0.035, P.d - 0.28), MAT.molten);
    moltenBed.position.y = 0.225;
    puddleG.add(moltenBed);

    lumpG = new THREE.Group();
    lumpG.position.set(0, 0.34, 0);
    const lump = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), MAT.lump);
    lump.castShadow = true;
    lumpG.add(lump);
    const lump2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 0), MAT.lump);
    lump2.position.set(0.19, 0.05, 0.1);
    lumpG.add(lump2);
    puddleG.add(lumpG);

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const rx = 0.34 + (i % 3) * 0.12;
      const rz = 0.26 + (i % 2) * 0.1;
      const m = new THREE.Mesh(
        new THREE.ConeGeometry(0.095, 0.34 + (i % 3) * 0.07, 6), MAT.fire,
      );
      m.position.set(Math.cos(a) * rx, 0.58, Math.sin(a) * rz);
      m.userData.phase = i * 0.81;
      m.userData.baseY = 0.58;
      puddleG.add(m);
      puddleFlames.push(m);
    }

    puddleLight = new THREE.PointLight(0xff6a1a, 0, 8, 2);
    puddleLight.position.set(0, 0.95, 0);
    puddleG.add(puddleLight);
  }
  const puddleSmoke = [];
  {
    const sGeo = new THREE.SphereGeometry(0.18, 10, 8);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(sGeo, MAT.smoke);
      m.position.set(0, 0.75 + i * 0.13, 0);
      m.userData.phase = i / 8;
      puddleG.add(m);
      puddleSmoke.push(m);
    }
  }

  /* ================= 污潮泥堆 ================= */

  const mudG = new THREE.Group();
  mudG.position.set(L.mud.x, 0, L.mud.z);
  root.add(mudG);
  {
    const mound = new THREE.Mesh(
      new THREE.SphereGeometry(L.mud.r, 14, 8, 0, TAU, 0, Math.PI / 2),
      MAT.mud,
    );
    mound.scale.y = 0.55;
    mound.castShadow = true; mound.receiveShadow = true;
    mudG.add(mound);

    const rnd = seeded(1771);
    for (let i = 0; i < 6; i++) {
      const a = rnd() * TAU;
      const rr = 0.08 + rnd() * 0.2;
      const chunk = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 0), MAT.mud);
      chunk.position.set(Math.cos(a) * rr, 0.12 + rnd() * 0.12, Math.sin(a) * rr);
      chunk.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      chunk.castShadow = true;
      mudG.add(chunk);
    }

    const basket = new THREE.Mesh(cyl(0.17, 0.13, 0.14, 12), MAT.basket);
    basket.position.set(0.35, 0.16, 0.12);
    basket.castShadow = true;
    mudG.add(basket);
  }

  /* ================= 熟铁块与铁砧 ================= */

  const ingotG = new THREE.Group();
  ingotG.position.set(L.ingot.x, 0, L.ingot.z);
  root.add(ingotG);
  const ingotBlocks = [];
  {
    const pallet = new THREE.Mesh(box(1.2, 0.12, 0.95), MAT.woodDark);
    pallet.position.y = 0.06;
    pallet.castShadow = true; pallet.receiveShadow = true;
    ingotG.add(pallet);

    const blockGeo = box(0.36, 0.15, 0.27);
    for (let layer = 0; layer < 2; layer++) {
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 3; col++) {
          const m = new THREE.Mesh(blockGeo, MAT.ingotIron);
          m.position.set((col - 1) * 0.39, 0.2 + layer * 0.16, (row - 0.5) * 0.31);
          m.rotation.y = (col * 0.05 + row * 0.07 + layer * 0.04) - 0.05;
          m.castShadow = true; m.receiveShadow = true;
          ingotG.add(m);
          ingotBlocks.push(m);
        }
      }
    }

    const stump = new THREE.Mesh(cyl(0.22, 0.26, 0.36, 10), MAT.woodDark);
    stump.position.set(1.3, 0.18, 0.1);
    stump.castShadow = true; stump.receiveShadow = true;
    ingotG.add(stump);

    const anvil = new THREE.Mesh(box(0.5, 0.12, 0.22), MAT.iron);
    anvil.position.set(1.3, 0.42, 0.1);
    anvil.castShadow = true; anvil.receiveShadow = true;
    ingotG.add(anvil);

    const hammerG = new THREE.Group();
    hammerG.position.set(1.05, 0.52, 0.12);
    hammerG.rotation.z = -0.75;
    const hHandle = new THREE.Mesh(cyl(0.022, 0.03, 0.5, 6), MAT.wood);
    hHandle.position.y = 0.25;
    hammerG.add(hHandle);
    const hHead = new THREE.Mesh(box(0.18, 0.1, 0.1), MAT.iron);
    hHead.position.y = 0.52;
    hammerG.add(hHead);
    ingotG.add(hammerG);
  }

  /* ================= 人物 ================= */

  const pivots = [];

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

  // 风箱前的两名拉杆匠人
  const bellowsWorkers = [];
  {
    const rnd = seeded(1401);
    for (const w of L.bellowsWorkers) {
      const g = makeWorker();
      g.position.set(w.x, 0, w.z);
      g.rotation.y = Math.PI / 2;
      root.add(g);
      bellowsWorkers.push({ g, phase: rnd() * TAU });
    }
  }

  // 方塘边执柳木棍的三名匠人
  for (let i = 0; i < L.stirWorkers.length; i++) {
    const w = L.stirWorkers[i];
    const dx = P.x - w.x;
    const dz = P.z - w.z;
    const dist = Math.hypot(dx, dz);
    const g = makeWorker();
    g.position.set(w.x, 0, w.z);
    g.rotation.y = Math.atan2(-dz, dx);
    root.add(g);

    const pivot = new THREE.Group();
    pivot.position.set(0.3, 1.14, 0);
    g.add(pivot);
    const reach = Math.max(0.9, dist - 0.12);
    const pole = new THREE.Mesh(cyl(0.024, 0.032, 1, 6), MAT.wood);
    setBar(pole, new THREE.Vector3(0, 0, 0), new THREE.Vector3(reach, -0.48, 0));
    pole.castShadow = true;
    pivot.add(pole);
    pivots.push({ pivot, phase: i * 1.7 });
  }

  // 撒潮泥的匠人
  let mudWorkerG;
  {
    const w = L.mudWorker;
    const dx = P.x - w.x;
    const dz = P.z - w.z;
    mudWorkerG = makeWorker();
    mudWorkerG.position.set(w.x, 0, w.z);
    mudWorkerG.rotation.y = Math.atan2(-dz, dx);
    root.add(mudWorkerG);

    const basket = new THREE.Mesh(cyl(0.17, 0.13, 0.13, 12), MAT.basket);
    basket.position.set(0.38, 1.0, 0);
    basket.castShadow = true;
    mudWorkerG.add(basket);

    const mudInBasket = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 6), MAT.mud);
    mudInBasket.position.set(0.38, 1.07, 0);
    mudInBasket.scale.y = 0.45;
    mudWorkerG.add(mudInBasket);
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

  const furnaceSparks = makeSparkSystem(46, 1801, 0.55, 0.55, topY + 0.1, 2.0, F);
  const puddleSparks = makeSparkSystem(34, 1802, 0.8, 0.6, 0.5, 1.25, P);

  // 铁水滴：沿槽流下，再落入方塘
  const dropGeo = new THREE.BufferGeometry();
  const DROP_N = 46;
  const dropPos = new Float32Array(DROP_N * 3);
  dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3));
  const drops = new THREE.Points(dropGeo, MAT.drop);
  drops.frustumCulled = false;
  root.add(drops);
  const dropSeeds = [];
  {
    const rnd = seeded(1803);
    for (let i = 0; i < DROP_N; i++) {
      dropSeeds.push({
        phase: rnd(),
        speed: 0.35 + rnd() * 0.45,
        jitter: (rnd() - 0.5) * 0.12,
      });
    }
  }

  // 撒下的潮泥细粒
  const mudGeo = new THREE.BufferGeometry();
  const MUD_N = 26;
  const mudPos = new Float32Array(MUD_N * 3);
  mudGeo.setAttribute('position', new THREE.BufferAttribute(mudPos, 3));
  const mudDrops = new THREE.Points(mudGeo, MAT.mudDrop);
  mudDrops.frustumCulled = false;
  root.add(mudDrops);
  const mudSeeds = [];
  {
    const rnd = seeded(1804);
    for (let i = 0; i < MUD_N; i++) {
      mudSeeds.push({
        phase: rnd(),
        speed: 0.45 + rnd() * 0.4,
        jitter: (rnd() - 0.5),
      });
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
  addHotspot('ore', L.ore.x, L.ore.h + 0.32, L.ore.z);
  addHotspot('charcoal', L.charcoal.x, L.charcoal.h + 0.3, L.charcoal.z);
  addHotspot('furnace', F.x, topY + 0.32, F.z);
  addHotspot('bellows', B.x, B.y + B.h / 2 + 0.22, B.z);
  addHotspot('tap', F.x + F.tapX + 0.3, F.tapY + 0.18, F.z);
  addHotspot('puddle', P.x, 0.86, P.z);
  addHotspot('mud', L.mud.x, 0.46, L.mud.z);
  addHotspot('stir', P.x - 0.8, 1.08, P.z + 0.25);
  addHotspot('ingot', L.ingot.x, 0.88, L.ingot.z);
  addHotspot('slag', L.slag.x, L.slag.h + 0.28, L.slag.z);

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
    if (mudWorkerG) mudWorkerG.visible = !on;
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
    const heat = clamp((d.furnaceT - 300) / 1100, 0, 1);
    const puddleFireOn = fireOn && !!d.smelt;

    // 炉顶火焰
    for (const f of furnaceFlames) {
      f.visible = fireOn;
      if (fireOn) {
        const k = 0.8 + 0.3 * Math.abs(Math.sin(t * 6.0 + f.userData.phase));
        f.scale.y = k;
        f.position.y = f.userData.baseY + 0.03 * Math.sin(t * 7.2 + f.userData.phase);
      }
    }
    // 方塘火焰
    for (const f of puddleFlames) {
      f.visible = puddleFireOn;
      if (puddleFireOn) {
        const k = 0.72 + 0.34 * Math.abs(Math.sin(t * 5.4 + f.userData.phase));
        f.scale.y = k;
        f.position.y = f.userData.baseY + 0.025 * Math.sin(t * 6.6 + f.userData.phase);
      }
    }

    furnaceLight.intensity = fireOn ? 0.25 + 1.8 * heat : 0;
    puddleLight.intensity = puddleFireOn ? 0.2 + 1.2 * heat : 0;
    MAT.fire.opacity = 0.7 + 0.2 * heat;

    MAT.ember.color.setRGB(
      0.85 + 0.15 * heat, 0.22 + 0.3 * heat, 0.05 + 0.08 * heat, THREE.SRGBColorSpace,
    );
    MAT.molten.color.setRGB(
      0.88 + 0.12 * heat, 0.28 + 0.32 * heat, 0.07 + 0.08 * heat, THREE.SRGBColorSpace,
    );

    // 铁水
    const flowing = fireOn && !!d.smelt && d.pigIron > 1e-6;
    ironStream.visible = flowing;
    const tapGlow = furnaceG.getObjectByName('tapGlow');
    if (tapGlow) tapGlow.visible = flowing;

    // 烟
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
    for (const m of puddleSmoke) {
      m.visible = puddleFireOn;
      if (!puddleFireOn) continue;
      const u = (t * 0.16 + m.userData.phase) % 1;
      m.position.set(
        Math.sin(u * 6 + m.userData.phase * 20) * 0.32,
        0.75 + u * 1.25,
        Math.cos(u * 5 + m.userData.phase * 14) * 0.24,
      );
      const s = 0.5 + u * 1.0;
      m.scale.set(s, s, s);
    }
    MAT.smoke.opacity = 0.05 + 0.14 * heat;

    // 火星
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
    updateSparks(puddleSparks, puddleFireOn);

    // 铁水滴
    drops.visible = flowing;
    if (flowing) {
      const attr = dropGeo.getAttribute('position');
      for (let i = 0; i < DROP_N; i++) {
        const s = dropSeeds[i];
        const u = (t * s.speed + s.phase) % 1;
        if (u < 0.78) {
          const v = u / 0.78;
          attr.array[i * 3] = lerp(T.x0, T.x1, v);
          attr.array[i * 3 + 1] = lerp(T.y0, T.y1, v) + 0.06;
          attr.array[i * 3 + 2] = T.z + s.jitter * 0.6;
        } else {
          const v = (u - 0.78) / 0.22;
          attr.array[i * 3] = lerp(T.x1, P.x, v * 0.4);
          attr.array[i * 3 + 1] = lerp(T.y1, 0.32, v);
          attr.array[i * 3 + 2] = T.z + s.jitter * 1.6;
        }
      }
      attr.needsUpdate = true;
    }

    // 撒潮泥
    const mudOn = puddleFireOn && !clipping;
    mudDrops.visible = mudOn;
    if (mudOn) {
      const attr = mudGeo.getAttribute('position');
      for (let i = 0; i < MUD_N; i++) {
        const s = mudSeeds[i];
        const u = (t * s.speed + s.phase) % 1;
        attr.array[i * 3] = lerp(L.mudWorker.x, P.x + s.jitter * 0.5, u);
        attr.array[i * 3 + 1] = 1.08 - u * 0.72 + Math.sin(Math.PI * u) * 0.08;
        attr.array[i * 3 + 2] = lerp(L.mudWorker.z - 0.25, P.z + 0.25 + s.jitter * 0.35, u);
      }
      attr.needsUpdate = true;
    }

    // 料堆随装料缩放
    orePile.scale.setScalar(clamp(0.55 + 0.45 * clamp(d.ore / 1200, 0, 2), 0.5, 1.5));
    charcoalPile.scale.setScalar(
      clamp(0.6 + 0.4 * clamp(d.charcoal / 1200, 0, 2.5), 0.5, 1.6),
    );
    slagPile.scale.setScalar(clamp(0.55 + 0.45 * clamp(d.slag / 648, 0, 2.2), 0.5, 1.6));

    // 方塘里的铁块
    const lumpOn = puddleFireOn && d.pigIron > 1e-6;
    moltenBed.visible = lumpOn;
    lumpG.visible = lumpOn;
    if (lumpOn) {
      lumpG.rotation.y = t * 1.1;
      lumpG.position.y = 0.34 + 0.035 * Math.sin(t * 2.6);
      const q = 1 - clamp(d.brittle, 0, 1);
      lumpG.scale.setScalar(0.55 + 0.55 * clamp(d.wroughtYield, 0, 1));
      MAT.lump.color.setRGB(0.9, 0.32 + 0.3 * q, 0.07 + 0.09 * q, THREE.SRGBColorSpace);
      MAT.lump.emissiveIntensity = 0.55 + 1.05 * q;
    }

    // 熟铁块数量随收率增减
    const showIngots = d.wroughtIron > 1e-6;
    const nBlocks = showIngots
      ? Math.ceil(ingotBlocks.length * clamp(d.wroughtYield, 0, 1))
      : 0;
    for (let i = 0; i < ingotBlocks.length; i++) {
      ingotBlocks[i].visible = i < nBlocks;
    }
    const br = clamp(d.brittle, 0, 1);
    MAT.ingotIron.color.setRGB(
      0.32 + 0.10 * (1 - br), 0.32 + 0.10 * (1 - br),
      0.36 + 0.12 * (1 - br), THREE.SRGBColorSpace,
    );
    ingotG.visible = d.ore > 0;

    // 风箱拉杆与柳棍
    rodGroup.position.z = fireOn ? 0.12 * Math.sin(t * 2.2) : 0;
    for (const p of pivots) {
      p.pivot.rotation.y = 0.16 * Math.sin(t * 1.8 + p.phase);
    }
  }

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam(id) {
      if (id === 'ore' || id === 'ratio' || id === 'cook' || id === 'stir') {
        update(0, sim.derive());
      }
    },
  };
}
