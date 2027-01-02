/**
 * 铜（《天工开物·五金第十四·铜》）三维场景
 *
 * 坐标：X 自左向右为工艺链
 *   山体剖面（矿脉）→ 矿石堆（铜星）→ 淘洗槽 → 煎炼炉（高低二孔）
 *   → 铅钵 / 铜槽 → 洪炉（单炼）→ 泥瓦罐（配伍）→ 成品锭台
 * Y 向上，Z 为前后（+Z 是靠观者的一侧）。
 *
 * 几何自洽（全部从 CONST.geom 与 sim.p 推出）：
 *   · 矿石堆半径随投料 charge 缩放；表面「铜星」的数量随矿石含铜率 oreGrade 增减
 *   · 淘洗槽里的水量随水流强度 waterFlow 起伏，水纹速度亦随之变
 *   · 炉身上下两孔的位置由炉体半径公式 r(y) 推出：
 *       r(y) = rBottom + (rTop − rBottom) × (y − baseY) / bodyH
 *     上孔（铅）在 +X 侧，下孔（铜）在 +Z 侧；洪炉单炼时上孔被泥塞堵住
 *   · 炉壁析出的自然铜颗粒数量随还原进度 reduction 增减
 *   · 铜槽里铜液的亮度随铜收率变化；成品锭的数量随成品质量 productKg 增减，
 *     颜色随有效配料含量 effFrac 由赤铜转向黄铜、再转向金黄
 *   · 炉渣堆的体量随炉渣质量 slagMass 缩放
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture, makeWater, makeCanvas,
  box, cyl,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const mix = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 把一根杆件放到 a→b 之间。 */
const Y_AXIS = new THREE.Vector3(0, 1, 0);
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

  const G = CONST.geom;
  const F = G.furnace;

  /* ================= 贴图与材质 ================= */

  const texGround = groundTexture();
  const texStone = stoneTexture();
  const texStoneDark = stoneTexture('#6e675b', '#4a443a');
  const texClay = stoneTexture('#9d7c5c', '#6d563d');
  const texClayDark = stoneTexture('#7b6248', '#54402e');
  const texOre = stoneTexture('#a2603c', '#6e3c25');
  const texOreDark = stoneTexture('#7c4529', '#512c1a');
  const texCharcoal = stoneTexture('#3a332c', '#1c1714');
  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texSlag = stoneTexture('#6d7768', '#485040');
  const texCalamine = stoneTexture('#c3c39a', '#8e8f68');

  const MAT = {
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xbfae94, roughness: 1 }),
    path: new THREE.MeshStandardMaterial({ map: texGround, color: 0x8d7d66, roughness: 1 }),
    rock: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.96 }),
    rockDark: new THREE.MeshStandardMaterial({ map: texStoneDark, roughness: 0.98 }),
    clay: new THREE.MeshStandardMaterial({ map: texClay, roughness: 1 }),
    clayDark: new THREE.MeshStandardMaterial({ map: texClayDark, roughness: 1 }),
    ore: new THREE.MeshStandardMaterial({ map: texOre, roughness: 1 }),
    oreDark: new THREE.MeshStandardMaterial({ map: texOreDark, roughness: 1 }),
    charcoal: new THREE.MeshStandardMaterial({ map: texCharcoal, roughness: 1 }),
    slag: new THREE.MeshStandardMaterial({ map: texSlag, roughness: 1 }),
    calamine: new THREE.MeshStandardMaterial({ map: texCalamine, roughness: 1 }),
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.88, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    copperStar: new THREE.MeshStandardMaterial({
      color: 0xd08b4c, roughness: 0.22, metalness: 0.92,
      emissive: 0x3a1c08, emissiveIntensity: 0.5,
    }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3c3c40, roughness: 0.55, metalness: 0.72 }),
    pot: new THREE.MeshStandardMaterial({ map: texClay, color: 0xcbb08a, roughness: 0.95, side: THREE.DoubleSide }),
    lead: new THREE.MeshStandardMaterial({ color: 0x6d7076, roughness: 0.42, metalness: 0.78 }),
    tin: new THREE.MeshStandardMaterial({ color: 0xbfc2c4, roughness: 0.38, metalness: 0.82 }),
    bell: new THREE.MeshStandardMaterial({ color: 0xa8783f, roughness: 0.38, metalness: 0.85 }),
    worker: new THREE.MeshStandardMaterial({ color: 0x5b6a7a, roughness: 0.95 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xc9a37a, roughness: 0.95 }),
    hat: new THREE.MeshStandardMaterial({ map: texWood, color: 0xc1ab70, roughness: 0.95 }),
    ember: new THREE.MeshBasicMaterial({ color: 0xff7a2a, toneMapped: false }),
    molten: new THREE.MeshBasicMaterial({ color: 0xff8b32, toneMapped: false }),
    moltenDim: new THREE.MeshBasicMaterial({ color: 0xb04a1a, toneMapped: false }),
    fire: new THREE.MeshBasicMaterial({
      color: 0xff7a2a, transparent: true, opacity: 0.82, depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    smoke: new THREE.MeshBasicMaterial({
      color: 0x8a8377, transparent: true, opacity: 0.12, depthWrite: false,
    }),
    fume: new THREE.MeshBasicMaterial({
      color: 0x5f9c86, transparent: true, opacity: 0.16, depthWrite: false,
    }),
    hotspot: new THREE.MeshBasicMaterial({
      color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false,
    }),
  };

  MAT.spark = new THREE.PointsMaterial({
    color: 0xffb04a, size: 0.06, sizeAttenuation: true, transparent: true,
    opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  MAT.drop = new THREE.PointsMaterial({
    color: 0xffa447, size: 0.05, sizeAttenuation: true, transparent: true,
    opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  MAT.pbDrop = new THREE.PointsMaterial({
    color: 0xb9c2cc, size: 0.045, sizeAttenuation: true, transparent: true,
    opacity: 0.85, depthWrite: false,
  });
  MAT.waterDrop = new THREE.PointsMaterial({
    color: 0xcfe6ea, size: 0.035, sizeAttenuation: true, transparent: true,
    opacity: 0.8, depthWrite: false,
  });

  const clipMats = [];
  const reg = (m) => { if (m && !clipMats.includes(m)) clipMats.push(m); return m; };
  for (const k of [
    'rock', 'rockDark', 'clay', 'clayDark', 'ore', 'oreDark', 'charcoal',
    'slag', 'calamine', 'wood', 'woodDark', 'iron', 'pot', 'lead', 'tin',
    'bell', 'copperStar',
  ]) reg(MAT[k]);

  const mesh = (geo, mat, cast = true, receive = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast; m.receiveShadow = receive;
    return m;
  };

  /* ================= 地面 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(G.groundW, G.groundD), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  ground.receiveShadow = true;
  root.add(ground);

  const path = new THREE.Mesh(box(16.5, 0.02, 1.9), MAT.path);
  path.position.set(-2.4, 0.012, 0.55);
  path.receiveShadow = true;
  root.add(path);

  {
    const rockGeo = new THREE.IcosahedronGeometry(0.3, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, MAT.rock, 54);
    const dummy = new THREE.Object3D();
    const rnd = seeded(881);
    for (let i = 0; i < 54; i++) {
      const x = -13 + rnd() * 21;
      const z = -6.5 + rnd() * 5.0;
      const s = 0.3 + rnd() * 0.9;
      dummy.position.set(x, s * 0.06, z);
      dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      dummy.scale.set(s, s * (0.5 + rnd() * 0.5), s);
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
    }
    rocks.instanceMatrix.needsUpdate = true;
    rocks.castShadow = true; rocks.receiveShadow = true;
    root.add(rocks);
  }
  {
    const grassGeo = new THREE.ConeGeometry(0.045, 0.28, 4);
    const grass = new THREE.InstancedMesh(grassGeo,
      new THREE.MeshStandardMaterial({ color: 0x6e7a4a, roughness: 1 }), 140);
    const dummy = new THREE.Object3D();
    const rnd = seeded(913);
    for (let i = 0; i < 140; i++) {
      dummy.position.set(-13.5 + rnd() * 22, 0.14, -7.2 + rnd() * 5.0);
      dummy.rotation.set(0, rnd() * 3, 0);
      dummy.scale.set(1, 0.8 + rnd() * 0.6, 1);
      dummy.updateMatrix();
      grass.setMatrixAt(i, dummy.matrix);
    }
    grass.instanceMatrix.needsUpdate = true;
    root.add(grass);
  }

  /* ================= 山体剖面与矿脉 ================= */

  const mineG = new THREE.Group();
  mineG.position.set(G.mine.x, 0, G.mine.z);
  root.add(mineG);
  {
    const mass = mesh(box(G.mine.w, G.mine.h, G.mine.d), MAT.rock, true, true);
    mass.position.y = G.mine.h / 2;
    mineG.add(mass);

    // 剖开的矿脉：一道斜着穿过矿体的铜色带
    const vein = mesh(box(G.mine.w * 0.92, G.mine.veinH, G.mine.d * 0.92), MAT.copperStar, false, false);
    vein.position.set(0, G.mine.veinY, 0);
    vein.rotation.z = -0.16;
    mineG.add(vein);

    // 洞口的木框与横板
    for (const sx of [-0.62, 0.62]) {
      const post = mesh(box(0.16, 1.35, 0.16), MAT.woodDark, true, true);
      post.position.set(sx, 0.67, G.mine.d / 2 + 0.02);
      mineG.add(post);
    }
    const lintel = mesh(box(1.42, 0.16, 0.18), MAT.woodDark, true, true);
    lintel.position.set(0, 1.34, G.mine.d / 2 + 0.02);
    mineG.add(lintel);

    // 矿筐
    const basket = mesh(cyl(0.28, 0.22, 0.28, 12), MAT.wood, true, true);
    basket.position.set(0.95, 0.14, 0.75);
    mineG.add(basket);
    const oreInBasket = mesh(new THREE.IcosahedronGeometry(0.2, 0), MAT.ore, true, true);
    oreInBasket.position.set(0.95, 0.3, 0.75);
    oreInBasket.scale.y = 0.55;
    mineG.add(oreInBasket);

    // 镐
    const pick = new THREE.Group();
    pick.position.set(0.9, 0.2, 0.2);
    pick.rotation.z = -0.6;
    const handle = mesh(cyl(0.024, 0.03, 1.15, 6), MAT.wood, true, true);
    handle.position.y = 0.55;
    pick.add(handle);
    const head = mesh(box(0.34, 0.05, 0.05), MAT.iron, true, true);
    head.position.y = 1.08;
    pick.add(head);
    mineG.add(pick);
  }

  /* ================= 矿石堆（铜星） ================= */

  const orePile = new THREE.Group();
  orePile.position.set(G.ore.x, 0, G.ore.z);
  root.add(orePile);
  const oreChunks = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.2, 0), MAT.ore, 36,
  );
  {
    const dummy = new THREE.Object3D();
    const rnd = seeded(1201);
    for (let i = 0; i < 36; i++) {
      const a = rnd() * TAU;
      const rr = Math.sqrt(rnd()) * G.ore.r * 0.88;
      const yy = G.ore.h * Math.sqrt(Math.max(0, 1 - (rr / G.ore.r) ** 2)) * 0.9 + 0.05;
      const s = 0.5 + rnd() * 0.9;
      dummy.position.set(Math.cos(a) * rr, yy, Math.sin(a) * rr);
      dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      dummy.scale.set(s, s * (0.6 + rnd() * 0.5), s);
      dummy.updateMatrix();
      oreChunks.setMatrixAt(i, dummy.matrix);
    }
    oreChunks.instanceMatrix.needsUpdate = true;
    oreChunks.castShadow = true; oreChunks.receiveShadow = true;
    orePile.add(oreChunks);

    const base = mesh(
      new THREE.SphereGeometry(G.ore.r, 18, 10, 0, TAU, 0, Math.PI / 2), MAT.oreDark,
    );
    base.scale.y = G.ore.h / G.ore.r;
    orePile.add(base);
  }

  // 「铜星」：矿石表面带金属光泽的小点，数量随含铜率增减
  const starGeo = new THREE.SphereGeometry(0.045, 8, 6);
  const oreStars = new THREE.InstancedMesh(starGeo, MAT.copperStar, 120);
  {
    const dummy = new THREE.Object3D();
    const rnd = seeded(2402);
    for (let i = 0; i < 120; i++) {
      const a = rnd() * TAU;
      const rr = Math.sqrt(rnd()) * G.ore.r * 0.92;
      const yy = G.ore.h * Math.sqrt(Math.max(0, 1 - (rr / G.ore.r) ** 2)) * 0.94 + 0.03;
      dummy.position.set(Math.cos(a) * rr, yy, Math.sin(a) * rr);
      dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      const s = 0.5 + rnd() * 0.9;
      dummy.scale.set(s, s * 0.7, s);
      dummy.updateMatrix();
      oreStars.setMatrixAt(i, dummy.matrix);
    }
    oreStars.instanceMatrix.needsUpdate = true;
    orePile.add(oreStars);
  }

  /* ================= 淘洗槽 ================= */

  const washG = new THREE.Group();
  washG.position.set(G.wash.x, 0, G.wash.z);
  root.add(washG);
  const washWater = (() => {
    const { material, uniforms } = makeWater({ color: 0x4d7f8c, foam: 0xdfe9e6 });
    const m = mesh(new THREE.PlaneGeometry(G.wash.len - 0.18, G.wash.w - 0.2), material, false, false);
    m.rotation.x = -Math.PI / 2;
    m.position.y = G.wash.y - 0.06;
    washG.add(m);
    return { material, uniforms, mesh: m };
  })();
  {
    const floor = mesh(box(G.wash.len, 0.12, G.wash.w), MAT.woodDark, true, true);
    floor.position.y = G.wash.y - 0.12;
    washG.add(floor);

    for (const sz of [1, -1]) {
      const wall = mesh(box(G.wash.len, G.wash.wallH, 0.09), MAT.wood, true, true);
      wall.position.set(0, G.wash.y + G.wash.wallH / 2 - 0.12, sz * (G.wash.w / 2 - 0.04));
      washG.add(wall);
    }
    for (const sx of [1, -1]) {
      const end = mesh(box(0.09, G.wash.wallH, G.wash.w), MAT.wood, true, true);
      end.position.set(sx * (G.wash.len / 2 - 0.04), G.wash.y + G.wash.wallH / 2 - 0.12, 0);
      washG.add(end);
    }

    // 木耙
    const rake = new THREE.Group();
    rake.position.set(-0.55, G.wash.y, 0.18);
    rake.rotation.z = 0.42;
    const shaft = mesh(cyl(0.025, 0.032, 1.4, 6), MAT.wood, true, true);
    shaft.position.y = 0.7;
    rake.add(shaft);
    const headBar = mesh(box(0.06, 0.05, 0.62), MAT.woodDark, true, true);
    headBar.position.y = 0.04;
    rake.add(headBar);
    for (let i = 0; i < 5; i++) {
      const tooth = mesh(box(0.04, 0.16, 0.04), MAT.woodDark, true, true);
      tooth.position.set(0, -0.05, -0.24 + i * 0.12);
      rake.add(tooth);
    }
    washG.add(rake);

    // 槽里的矿砂
    const sand = mesh(box(G.wash.len * 0.5, 0.07, G.wash.w * 0.5), MAT.oreDark, false, true);
    sand.position.set(-0.55, G.wash.y - 0.08, 0);
    washG.add(sand);
  }

  /* ================= 煎炼炉（高低二孔） ================= */

  const furnaceG = new THREE.Group();
  furnaceG.position.set(F.x, 0, F.z);
  root.add(furnaceG);

  const furnaceR = (y) => F.rBottom +
    (F.rTop - F.rBottom) * clamp((y - F.baseY) / F.bodyH, 0, 1);

  let furnaceLight;
  let emberGlow;
  const furnaceFlames = [];
  const furnaceSmoke = [];
  const condenseG = new THREE.Group();     // 自然铜凝出
  {
    const base = mesh(box(F.rBottom * 2.5, F.baseY, F.rBottom * 2.5), MAT.stoneDark, true, true);
    base.position.y = F.baseY / 2;
    furnaceG.add(base);

    const body = mesh(
      new THREE.CylinderGeometry(F.rTop, F.rBottom, F.bodyH, 30, 1, true), MAT.clay,
    );
    body.position.y = F.baseY + F.bodyH / 2;
    furnaceG.add(body);

    const inner = mesh(
      new THREE.CylinderGeometry(F.rTop - 0.07, F.rBottom - 0.07, F.bodyH - 0.04, 28, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x2c2219, roughness: 1, side: THREE.BackSide }),
    );
    inner.position.y = F.baseY + F.bodyH / 2;
    furnaceG.add(inner);

    const charge = mesh(cyl(F.rBottom - 0.16, F.rBottom - 0.16, 0.06, 24), MAT.charcoal, false, true);
    charge.position.y = F.baseY + 0.2;
    furnaceG.add(charge);

    for (const yy of [F.baseY + 0.4, F.baseY + 1.1, F.baseY + 1.78]) {
      const band = mesh(new THREE.TorusGeometry(furnaceR(yy) + 0.012, 0.028, 8, 32), MAT.iron, true, true);
      band.rotation.x = Math.PI / 2;
      band.position.y = yy;
      furnaceG.add(band);
    }

    const rim = mesh(new THREE.TorusGeometry(F.rTop, 0.05, 8, 32), MAT.stoneDark, true, true);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = F.baseY + F.bodyH;
    furnaceG.add(rim);

    /* --- 上孔（铅）：+X 侧 --- */
    const rHigh = furnaceR(F.holeHighY);
    const holeHigh = mesh(cyl(F.holeR, F.holeR, 0.3, 14), MAT.clayDark, true, true);
    holeHigh.rotation.z = Math.PI / 2;
    holeHigh.position.set(rHigh - 0.05, F.holeHighY, 0);
    furnaceG.add(holeHigh);

    const spoutHigh = mesh(cyl(F.holeR * 0.95, F.holeR * 0.8, 0.5, 14), MAT.clayDark, true, true);
    spoutHigh.rotation.z = Math.PI / 2;
    spoutHigh.rotation.y = -0.22;
    spoutHigh.position.set(rHigh + 0.24, F.holeHighY - 0.04, 0);
    furnaceG.add(spoutHigh);

    const glowHigh = mesh(box(0.06, F.holeR * 1.5, F.holeR * 1.5), MAT.molten, false, false);
    glowHigh.position.set(rHigh + 0.06, F.holeHighY, 0);
    glowHigh.name = 'glowHigh';
    furnaceG.add(glowHigh);

    // 泥塞：洪炉单炼时堵住上孔
    const plugHigh = mesh(cyl(F.holeR * 1.15, F.holeR * 1.25, 0.16, 14), MAT.clay, true, true);
    plugHigh.rotation.z = Math.PI / 2;
    plugHigh.position.set(rHigh + 0.02, F.holeHighY, 0);
    plugHigh.name = 'plugHigh';
    furnaceG.add(plugHigh);

    /* --- 下孔（铜）：+Z 侧 --- */
    const rLow = furnaceR(F.holeLowY);
    const holeLow = mesh(cyl(F.holeR, F.holeR, 0.3, 14), MAT.clayDark, true, true);
    holeLow.rotation.x = Math.PI / 2;
    holeLow.position.set(0, F.holeLowY, rLow - 0.05);
    furnaceG.add(holeLow);

    const spoutLow = mesh(cyl(F.holeR * 0.95, F.holeR * 0.8, 0.52, 14), MAT.clayDark, true, true);
    spoutLow.rotation.x = Math.PI / 2 + 0.24;
    spoutLow.position.set(0, F.holeLowY - 0.05, rLow + 0.24);
    furnaceG.add(spoutLow);

    const glowLow = mesh(box(F.holeR * 1.5, F.holeR * 1.5, 0.06), MAT.molten, false, false);
    glowLow.position.set(0, F.holeLowY, rLow + 0.06);
    glowLow.name = 'glowLow';
    furnaceG.add(glowLow);

    /* --- 炉口炭堆与火 --- */
    emberGlow = mesh(cyl(F.rTop - 0.16, F.rTop - 0.16, 0.05, 24), MAT.ember, false, false);
    emberGlow.position.y = F.baseY + F.bodyH + 0.03;
    furnaceG.add(emberGlow);

    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      const r = 0.15 + (i % 3) * 0.05;
      const m = mesh(
        new THREE.ConeGeometry(0.1 + (i % 2) * 0.03, 0.42 + (i % 3) * 0.1, 6), MAT.fire, false, false,
      );
      m.position.set(Math.cos(a) * r, F.baseY + F.bodyH + 0.22, Math.sin(a) * r);
      m.userData.phase = i * 0.73;
      m.userData.baseY = F.baseY + F.bodyH + 0.22;
      furnaceG.add(m);
      furnaceFlames.push(m);
    }

    for (let i = 0; i < 8; i++) {
      const m = mesh(new THREE.SphereGeometry(0.2, 10, 8), MAT.smoke, false, false);
      m.position.set(0, F.baseY + F.bodyH + 0.3 + i * 0.14, 0);
      m.userData.phase = i / 8;
      furnaceG.add(m);
      furnaceSmoke.push(m);
    }

    // 自然铜凝出：炉壁上的铜色颗粒，数量随还原进度增减
    const condGeo = new THREE.SphereGeometry(0.038, 8, 6);
    const cond = new THREE.InstancedMesh(condGeo, MAT.copperStar, 90);
    {
      const dummy = new THREE.Object3D();
      const rnd = seeded(2403);
      for (let i = 0; i < 90; i++) {
        const a = rnd() * TAU;
        const yy = F.baseY + 0.25 + rnd() * (F.bodyH - 0.5);
        const rr = furnaceR(yy) + 0.015;
        dummy.position.set(Math.cos(a) * rr, yy, Math.sin(a) * rr);
        dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
        const s = 0.5 + rnd() * 1.1;
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        cond.setMatrixAt(i, dummy.matrix);
      }
      cond.instanceMatrix.needsUpdate = true;
      condenseG.add(cond);
      condenseG.position.set(F.x, 0, F.z);
      root.add(condenseG);
    }

    furnaceLight = new THREE.PointLight(0xff7a2a, 0, 10, 2);
    furnaceLight.position.set(0, F.baseY + F.bodyH - 0.2, 0.3);
    furnaceG.add(furnaceLight);
  }

  /* ================= 风箱 ================= */

  const bellowsG = new THREE.Group();
  bellowsG.position.set(F.x - 1.75, 0, F.z + 0.95);
  root.add(bellowsG);
  {
    const standH = 0.44;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = mesh(box(0.08, standH, 0.08), MAT.woodDark, true, true);
        leg.position.set(sx * 0.28, standH / 2, sz * 0.2);
        bellowsG.add(leg);
      }
    }
    const body = mesh(box(0.72, 0.6, 0.52), MAT.wood, true, true);
    body.position.y = standH + 0.3;
    bellowsG.add(body);
    for (const y of [standH + 0.02, standH + 0.58]) {
      const slat = mesh(box(0.78, 0.05, 0.58), MAT.woodDark, true, true);
      slat.position.y = y;
      bellowsG.add(slat);
    }
    const rod = mesh(box(0.5, 0.06, 0.07), MAT.wood, true, true);
    rod.position.set(0, standH + 0.3, 0.42);
    bellowsG.add(rod);
  }
  // 风管
  {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(F.x - 1.75, 1.05, F.z + 0.95),
      new THREE.Vector3(F.x - 1.2, 1.15, F.z + 0.75),
      new THREE.Vector3(F.x - 0.7, 0.85, F.z + 0.35),
      new THREE.Vector3(F.x - 0.15, 0.72, F.z + 0.28),
    ]);
    const pipe = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.08, 8, false), MAT.clayDark);
    pipe.castShadow = true;
    root.add(pipe);
  }

  /* ================= 铅钵与铜槽 ================= */

  const leadBasinG = new THREE.Group();
  leadBasinG.position.set(G.leadBasin.x, 0, G.leadBasin.z);
  root.add(leadBasinG);
  const leadPool = (() => {
    const p = mesh(cyl(G.leadBasin.r, G.leadBasin.r * 0.85, 0.05, 20), MAT.lead, false, false);
    p.position.y = G.leadBasin.h * 0.55;
    leadBasinG.add(p);
    const wall = mesh(
      new THREE.CylinderGeometry(G.leadBasin.r, G.leadBasin.r * 0.82, G.leadBasin.h, 20, 1, true),
      MAT.clayDark, true, true,
    );
    wall.position.y = G.leadBasin.h / 2;
    leadBasinG.add(wall);
    const bottom = mesh(cyl(G.leadBasin.r * 0.82, G.leadBasin.r * 0.82, 0.06, 20), MAT.clayDark, true, true);
    bottom.position.y = 0.03;
    leadBasinG.add(bottom);
    return p;
  })();

  const troughG = new THREE.Group();
  root.add(troughG);
  let copperStream;
  {
    const T = G.copperTrough;
    const len = T.x1 - T.x0;
    const cx = (T.x0 + T.x1) / 2;
    const bottom = mesh(box(len, 0.1, T.w), MAT.clay, true, true);
    bottom.position.set(cx, T.y1 - 0.05, T.z);
    troughG.add(bottom);
    for (const sz of [1, -1]) {
      const side = mesh(box(len, 0.16, 0.06), MAT.clayDark, true, true);
      side.position.set(cx, T.y1 + 0.03, T.z + sz * (T.w / 2 - 0.03));
      troughG.add(side);
    }
    copperStream = mesh(box(len - 0.06, 0.03, T.w - 0.16), MAT.molten, false, false);
    copperStream.position.set(cx, T.y1 + 0.02, T.z);
    troughG.add(copperStream);

    // 上游：从下孔斜插入槽的一小段
    const chute = mesh(box(0.3, 0.09, 0.26), MAT.clayDark, true, true);
    chute.position.set(F.x + 0.42, F.holeLowY - 0.22, F.z + F.rBottom * 0.55);
    chute.rotation.x = 0.55;
    troughG.add(chute);
  }

  /* ================= 洪炉（单炼） ================= */

  const hongG = new THREE.Group();
  hongG.position.set(G.honglu.x, 0, G.honglu.z);
  root.add(hongG);
  let hongGlow;
  const hongFlames = [];
  {
    const H = G.honglu;
    const base = mesh(box(H.rBottom * 2.4, H.baseY, H.rBottom * 2.4), MAT.stoneDark, true, true);
    base.position.y = H.baseY / 2;
    hongG.add(base);
    const body = mesh(
      new THREE.CylinderGeometry(H.rTop, H.rBottom, H.bodyH, 24, 1, true), MAT.clayDark,
    );
    body.position.y = H.baseY + H.bodyH / 2;
    hongG.add(body);
    const rim = mesh(new THREE.TorusGeometry(H.rTop, 0.04, 8, 26), MAT.stoneDark, true, true);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = H.baseY + H.bodyH;
    hongG.add(rim);

    const tapR = H.rBottom + (H.rTop - H.rBottom) *
      clamp((H.tapY - H.baseY) / H.bodyH, 0, 1);
    const tap = mesh(cyl(0.1, 0.12, 0.34, 12), MAT.clayDark, true, true);
    tap.rotation.z = Math.PI / 2;
    tap.position.set(tapR + 0.1, H.tapY, 0);
    hongG.add(tap);
    hongGlow = mesh(box(0.06, 0.16, 0.16), MAT.molten, false, false);
    hongGlow.position.set(tapR + 0.26, H.tapY, 0);
    hongGlow.name = 'hongGlow';
    hongG.add(hongGlow);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const m = mesh(new THREE.ConeGeometry(0.085, 0.3, 6), MAT.fire, false, false);
      m.position.set(Math.cos(a) * 0.11, H.baseY + H.bodyH + 0.16, Math.sin(a) * 0.11);
      m.userData.phase = i * 0.9;
      m.userData.baseY = H.baseY + H.bodyH + 0.16;
      hongG.add(m);
      hongFlames.push(m);
    }
  }
  // 洪炉旁的炭堆
  {
    const pile = mesh(
      new THREE.SphereGeometry(0.42, 14, 8, 0, TAU, 0, Math.PI / 2), MAT.charcoal, true, true,
    );
    pile.scale.y = 0.55;
    pile.position.set(G.honglu.x + 0.85, 0, G.honglu.z - 0.45);
    root.add(pile);
  }
  // 洪炉出铜的小钵
  const hongBasin = mesh(cyl(0.3, 0.24, 0.22, 18), MAT.clayDark, true, true);
  hongBasin.position.set(G.honglu.x + 0.95, 0.11, G.honglu.z);
  root.add(hongBasin);
  const hongPool = mesh(cyl(0.26, 0.24, 0.04, 18), MAT.molten, false, false);
  hongPool.position.set(G.honglu.x + 0.95, 0.2, G.honglu.z);
  root.add(hongPool);

  /* ================= 泥瓦罐（配伍台） ================= */

  const crucibleG = new THREE.Group();
  crucibleG.position.set(G.crucible.x, 0, G.crucible.z);
  root.add(crucibleG);
  let potGlow;
  {
    const C = G.crucible;
    const hearth = mesh(box(1.5, C.hearthH, 1.1), MAT.stoneDark, true, true);
    hearth.position.y = C.hearthH / 2;
    crucibleG.add(hearth);
    const mouth = mesh(cyl(C.potR, C.potR * 0.86, 0.08, 20), MAT.charcoal, false, true);
    mouth.position.y = C.hearthH + 0.03;
    crucibleG.add(mouth);

    const pot = mesh(
      new THREE.CylinderGeometry(C.potR, C.potR * 0.78, C.potH, 20, 1, true), MAT.pot, true, true,
    );
    pot.position.y = C.hearthH + C.potH / 2;
    crucibleG.add(pot);
    const potBottom = mesh(cyl(C.potR * 0.78, C.potR * 0.78, 0.05, 20), MAT.pot, true, true);
    potBottom.position.y = C.hearthH + 0.03;
    crucibleG.add(potBottom);
    const potRim = mesh(new THREE.TorusGeometry(C.potR, 0.028, 8, 24), MAT.clayDark, true, true);
    potRim.rotation.x = Math.PI / 2;
    potRim.position.y = C.hearthH + C.potH;
    crucibleG.add(potRim);

    potGlow = mesh(cyl(C.potR * 0.86, C.potR * 0.7, 0.03, 20), MAT.molten, false, false);
    potGlow.position.y = C.hearthH + C.potH * 0.82;
    crucibleG.add(potGlow);

    // 罐料堆（打碎的土末与炭末）
    const potMat = mesh(
      new THREE.SphereGeometry(0.3, 12, 8, 0, TAU, 0, Math.PI / 2), MAT.clayDark, true, true,
    );
    potMat.scale.y = 0.5;
    potMat.position.set(-0.95, 0, 0.5);
    crucibleG.add(potMat);
  }

  /* ================= 倭铅 / 炉甘石 / 广锡 / 响器 ================= */

  const alloyPileG = new THREE.Group();
  alloyPileG.position.set(G.alloyPile.x, 0, G.alloyPile.z);
  root.add(alloyPileG);
  let alloyPileMesh;
  {
    alloyPileMesh = mesh(
      new THREE.SphereGeometry(G.alloyPile.r, 14, 8, 0, TAU, 0, Math.PI / 2), MAT.lead, true, true,
    );
    alloyPileMesh.scale.y = G.alloyPile.h / G.alloyPile.r;
    alloyPileG.add(alloyPileMesh);
    const chunks = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.1, 0), MAT.lead, 16,
    );
    const dummy = new THREE.Object3D();
    const rnd = seeded(2501);
    for (let i = 0; i < 16; i++) {
      const a = rnd() * TAU;
      const rr = Math.sqrt(rnd()) * G.alloyPile.r * 0.82;
      dummy.position.set(Math.cos(a) * rr, G.alloyPile.h * 0.8 + rnd() * 0.08, Math.sin(a) * rr);
      dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      dummy.scale.setScalar(0.5 + rnd() * 0.8);
      dummy.updateMatrix();
      chunks.setMatrixAt(i, dummy.matrix);
    }
    chunks.instanceMatrix.needsUpdate = true;
    chunks.castShadow = true;
    alloyPileG.add(chunks);
  }

  const tinPileG = new THREE.Group();
  tinPileG.position.set(G.tinPile.x, 0, G.tinPile.z);
  root.add(tinPileG);
  {
    const pile = mesh(
      new THREE.SphereGeometry(G.tinPile.r, 12, 8, 0, TAU, 0, Math.PI / 2), MAT.tin, true, true,
    );
    pile.scale.y = G.tinPile.h / G.tinPile.r;
    tinPileG.add(pile);
  }

  // 响器试样：一只小钲（锣）
  const bellG = new THREE.Group();
  bellG.position.set(G.bell.x, 0, G.bell.z);
  root.add(bellG);
  {
    const disc = mesh(cyl(G.bell.r, G.bell.r * 0.55, 0.07, 26), MAT.bell, true, true);
    disc.position.y = G.bell.h;
    bellG.add(disc);
    const dome = mesh(
      new THREE.SphereGeometry(G.bell.r * 0.55, 20, 10, 0, TAU, 0, Math.PI / 2), MAT.bell, true, true,
    );
    dome.position.y = G.bell.h + 0.03;
    dome.scale.y = 0.55;
    bellG.add(dome);
    const stand = mesh(cyl(0.05, 0.09, G.bell.h, 10), MAT.woodDark, true, true);
    stand.position.y = G.bell.h / 2;
    bellG.add(stand);
  }

  /* ================= 成品锭台 ================= */

  const ingotG = new THREE.Group();
  ingotG.position.set(G.ingot.x, 0, G.ingot.z);
  root.add(ingotG);
  const ingotMat = new THREE.MeshStandardMaterial({
    color: 0xb5643c, roughness: 0.34, metalness: 0.85,
  });
  const ingotMeshes = [];
  {
    const bench = mesh(box(G.ingot.benchW, G.ingot.benchH, G.ingot.benchD), MAT.woodDark, true, true);
    bench.position.y = G.ingot.benchH / 2;
    ingotG.add(bench);
    const top = mesh(box(G.ingot.benchW + 0.1, 0.06, G.ingot.benchD + 0.1), MAT.wood, true, true);
    top.position.y = G.ingot.benchH + 0.02;
    ingotG.add(top);

    const geo = box(0.38, 0.11, 0.2);
    for (let layer = 0; layer < 2; layer++) {
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 3; col++) {
          const m = new THREE.Mesh(geo, ingotMat);
          m.position.set((col - 1) * 0.42, G.ingot.benchH + 0.1 + layer * 0.12, (row - 0.5) * 0.24);
          m.rotation.y = (col * 0.06 + row * 0.09 + layer * 0.05) - 0.06;
          m.castShadow = true; m.receiveShadow = true;
          ingotG.add(m);
          ingotMeshes.push(m);
        }
      }
    }
  }

  /* ================= 炉渣堆 ================= */

  const slagPile = new THREE.Group();
  slagPile.position.set(G.slag.x, 0, G.slag.z);
  root.add(slagPile);
  {
    const base = mesh(
      new THREE.SphereGeometry(G.slag.r, 16, 8, 0, TAU, 0, Math.PI / 2), MAT.slag, true, true,
    );
    base.scale.y = G.slag.h / G.slag.r;
    slagPile.add(base);
    const chunks = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.15, 0), MAT.slag, 20,
    );
    const dummy = new THREE.Object3D();
    const rnd = seeded(2601);
    for (let i = 0; i < 20; i++) {
      const a = rnd() * TAU;
      const rr = Math.sqrt(rnd()) * G.slag.r * 0.85;
      dummy.position.set(Math.cos(a) * rr, G.slag.h * 0.85 + rnd() * 0.06, Math.sin(a) * rr);
      dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      dummy.scale.setScalar(0.5 + rnd() * 0.8);
      dummy.updateMatrix();
      chunks.setMatrixAt(i, dummy.matrix);
    }
    chunks.instanceMatrix.needsUpdate = true;
    chunks.castShadow = true;
    slagPile.add(chunks);
  }

  /* ================= 人物 ================= */

  function makeWorker() {
    const g = new THREE.Group();
    for (const sz of [-0.09, 0.09]) {
      const leg = mesh(cyl(0.055, 0.05, 0.55, 8), MAT.worker, true, true);
      leg.position.set(0, 0.28, sz);
      g.add(leg);
    }
    const body = mesh(cyl(0.15, 0.19, 0.56, 10), MAT.worker, true, true);
    body.position.y = 0.84;
    g.add(body);
    const head = mesh(new THREE.SphereGeometry(0.11, 10, 8), MAT.skin, true, true);
    head.position.y = 1.25;
    g.add(head);
    const hat = mesh(new THREE.ConeGeometry(0.17, 0.12, 12), MAT.hat, true, true);
    hat.position.y = 1.38;
    g.add(hat);
    for (const sz of [-0.16, 0.16]) {
      const arm = mesh(cyl(0.035, 0.04, 1, 6), MAT.worker, true, true);
      setBar(arm, new THREE.Vector3(0, 1.06, sz), new THREE.Vector3(0.3, 0.96, sz * 1.1));
      g.add(arm);
    }
    return g;
  }

  const washWorker = makeWorker();
  washWorker.position.set(G.wash.x - 1.55, 0, G.wash.z + 0.1);
  washWorker.rotation.y = Math.PI / 2;
  root.add(washWorker);

  const furnaceWorker = makeWorker();
  furnaceWorker.position.set(F.x - 2.9, 0, F.z + 1.2);
  furnaceWorker.rotation.y = 0.8;
  root.add(furnaceWorker);

  const crucibleWorker = makeWorker();
  crucibleWorker.position.set(G.crucible.x - 0.15, 0, G.crucible.z + 1.15);
  crucibleWorker.rotation.y = Math.PI;
  root.add(crucibleWorker);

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

  const furnaceSparks = makeSparkSystem(40, 1801, 0.5, 0.5, F.baseY + F.bodyH + 0.12, 1.9, F);
  const furnaceFume = makeSparkSystem(30, 1802, 0.42, 0.42, F.baseY + F.bodyH + 0.2, 2.4, F);
  MAT.fume.color.set(0x5f9c86);

  // 上孔流铅
  const pbGeo = new THREE.BufferGeometry();
  const PB_N = 26;
  const pbPos = new Float32Array(PB_N * 3);
  pbGeo.setAttribute('position', new THREE.BufferAttribute(pbPos, 3));
  const pbDrops = new THREE.Points(pbGeo, MAT.pbDrop);
  pbDrops.frustumCulled = false;
  root.add(pbDrops);
  const pbSeed = [];
  {
    const rnd = seeded(1803);
    for (let i = 0; i < PB_N; i++) pbSeed.push({ phase: rnd(), speed: 0.5 + rnd() * 0.5, jit: (rnd() - 0.5) * 0.12 });
  }

  // 下孔流铜（落入铜槽）
  const cuGeo = new THREE.BufferGeometry();
  const CU_N = 30;
  const cuPos = new Float32Array(CU_N * 3);
  cuGeo.setAttribute('position', new THREE.BufferAttribute(cuPos, 3));
  const cuDrops = new THREE.Points(cuGeo, MAT.drop);
  cuDrops.frustumCulled = false;
  root.add(cuDrops);
  const cuSeed = [];
  {
    const rnd = seeded(1804);
    for (let i = 0; i < CU_N; i++) cuSeed.push({ phase: rnd(), speed: 0.55 + rnd() * 0.5, jit: (rnd() - 0.5) * 0.1 });
  }

  // 淘洗水花
  const wtGeo = new THREE.BufferGeometry();
  const WT_N = 26;
  const wtPos = new Float32Array(WT_N * 3);
  wtGeo.setAttribute('position', new THREE.BufferAttribute(wtPos, 3));
  const wtDrops = new THREE.Points(wtGeo, MAT.waterDrop);
  wtDrops.frustumCulled = false;
  root.add(wtDrops);
  const wtSeed = [];
  {
    const rnd = seeded(1805);
    for (let i = 0; i < WT_N; i++) wtSeed.push({ phase: rnd(), speed: 0.6 + rnd() * 0.6, jit: (rnd() - 0.5) * 0.5 });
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
    ore: addHotspot('ore', G.ore.x, G.ore.h + 0.3, G.ore.z),
    gangue: addHotspot('gangue', G.mine.x + 0.2, G.mine.veinY, G.mine.z + G.mine.d / 2 + 0.2),
    wash: addHotspot('wash', G.wash.x, G.wash.y + 0.5, G.wash.z),
    furnace: addHotspot('furnace', F.x, F.baseY + F.bodyH + 0.4, F.z),
    natcopper: addHotspot('natcopper', F.x + 0.85, F.baseY + 1.2, F.z + 0.35),
    honglu: addHotspot('honglu', G.honglu.x, G.honglu.baseY + G.honglu.bodyH + 0.35, G.honglu.z),
    twohole: addHotspot('twohole', F.x + 0.95, F.holeHighY + 0.12, F.z),
    crucible: addHotspot('crucible', G.crucible.x, G.crucible.hearthH + G.crucible.potH + 0.18, G.crucible.z),
    calamine: addHotspot('calamine', G.alloyPile.x - 0.2, G.alloyPile.h + 0.26, G.alloyPile.z),
    woyin: addHotspot('woyin', G.alloyPile.x + 0.25, G.alloyPile.h + 0.2, G.alloyPile.z),
    tingxi: addHotspot('tingxi', G.bell.x, G.bell.h + 0.2, G.bell.z),
    ingot: addHotspot('ingot', G.ingot.x, G.ingot.benchH + 0.35, G.ingot.z),
    slag: addHotspot('slag', G.slag.x, G.slag.h + 0.26, G.slag.z),
  };

  /* ================= 剖切 ================= */

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.1);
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

  /* ================= 每帧更新 ================= */

  const cRed = new THREE.Color(0xb5643c);
  const cBrass = new THREE.Color(0xd8b25a);
  const cGold = new THREE.Color(0xe9cf72);
  const tmpColor = new THREE.Color();

  function update(dt, d) {
    const t = sim.time;
    const heat = clamp((d.furnaceT - 600) / 700, 0, 1);
    const firing = d.blastPct > 0 && d.charge > 0;
    const twoHole = !!d.twoHole;

    /* --- 炉火与烟 --- */
    for (const f of furnaceFlames) {
      f.visible = firing;
      if (!firing) continue;
      const k = 0.8 + 0.3 * Math.abs(Math.sin(t * 6.0 + f.userData.phase));
      f.scale.y = k;
      f.position.y = f.userData.baseY + 0.03 * Math.sin(t * 7.2 + f.userData.phase);
    }
    for (const f of hongFlames) {
      f.visible = firing && !twoHole;
      if (!f.visible) continue;
      const k = 0.72 + 0.3 * Math.abs(Math.sin(t * 5.2 + f.userData.phase));
      f.scale.y = k;
      f.position.y = f.userData.baseY + 0.02 * Math.sin(t * 6.4 + f.userData.phase);
    }
    furnaceLight.intensity = firing ? 0.2 + 2.0 * heat : 0;
    MAT.fire.opacity = 0.68 + 0.22 * heat;

    for (const m of furnaceSmoke) {
      m.visible = firing;
      if (!firing) continue;
      const u = (t * 0.12 + m.userData.phase) % 1;
      m.position.set(
        Math.sin(u * 6 + m.userData.phase * 20) * 0.2,
        F.baseY + F.bodyH + 0.3 + u * 1.8,
        Math.cos(u * 5 + m.userData.phase * 14) * 0.16,
      );
      const s = 0.55 + u * 1.15;
      m.scale.set(s, s, s);
    }
    MAT.smoke.opacity = 0.05 + 0.13 * heat;

    /* --- 炉膛余烬 --- */
    emberGlow.visible = firing;
    if (firing) {
      MAT.ember.color.setRGB(
        0.85 + 0.15 * heat, 0.22 + 0.3 * heat, 0.05 + 0.08 * heat, THREE.SRGBColorSpace,
      );
    }

    /* --- 上下孔：铜走下孔、铅走上孔 --- */
    const glowHigh = furnaceG.getObjectByName('glowHigh');
    const glowLow = furnaceG.getObjectByName('glowLow');
    const plugHigh = furnaceG.getObjectByName('plugHigh');
    const hongGlow = hongG.getObjectByName('hongGlow');
    const leadFlowing = twoHole && firing && d.leadOut > 1e-6 && d.sepQuality > 0.05;
    const cuFlowing = firing && d.cuOut > 1e-4;
    if (glowHigh) glowHigh.visible = leadFlowing;
    if (glowLow) glowLow.visible = cuFlowing && twoHole;
    if (plugHigh) plugHigh.visible = !twoHole;
    if (hongGlow) hongGlow.visible = cuFlowing && !twoHole;

    /* --- 自然铜凝出：数量随还原进度 --- */
    condenseG.visible = firing;
    if (condenseG.visible) {
      const cond = condenseG.children[0];
      cond.count = Math.round(clamp(d.reduction, 0, 1) * 90);
    }

    /* --- 铅流（上孔 → 铅钵） --- */
    leadPool.visible = leadFlowing;
    pbDrops.visible = leadFlowing;
    if (leadFlowing) {
      const sx = F.x + furnaceR(F.holeHighY) + 0.45;
      const sy = F.holeHighY - 0.12;
      const tx = G.leadBasin.x;
      const ty = G.leadBasin.h * 0.6;
      const attr = pbGeo.getAttribute('position');
      for (let i = 0; i < PB_N; i++) {
        const s = pbSeed[i];
        const u = (t * s.speed + s.phase) % 1;
        attr.array[i * 3] = mix(sx, tx, u) + s.jit;
        attr.array[i * 3 + 1] = mix(sy, ty, u) - Math.sin(Math.PI * u) * 0.05;
        attr.array[i * 3 + 2] = s.jit * 0.8;
      }
      attr.needsUpdate = true;
      const fill = clamp(d.leadOut / 1.6, 0, 1);
      leadPool.position.y = G.leadBasin.h * 0.2 + fill * G.leadBasin.h * 0.4;
      leadPool.scale.setScalar(0.7 + fill * 0.4);
    }

    /* --- 铜流（下孔 → 铜槽） --- */
    copperStream.visible = cuFlowing && twoHole;
    cuDrops.visible = cuFlowing && twoHole;
    if (cuDrops.visible) {
      const sx = F.x + 0.12;
      const sy = F.holeLowY - 0.12;
      const sz = F.z + furnaceR(F.holeLowY) + 0.42;
      const tx = G.copperTrough.x1;
      const ty = G.copperTrough.y1 + 0.05;
      const tz = G.copperTrough.z;
      const attr = cuGeo.getAttribute('position');
      for (let i = 0; i < CU_N; i++) {
        const s = cuSeed[i];
        const u = (t * s.speed + s.phase) % 1;
        if (u < 0.3) {
          const v = u / 0.3;
          attr.array[i * 3] = mix(sx, sx + 0.35, v);
          attr.array[i * 3 + 1] = mix(sy, G.copperTrough.y1 + 0.16, v);
          attr.array[i * 3 + 2] = mix(sz, tz + 0.5, v);
        } else {
          const v = (u - 0.3) / 0.7;
          attr.array[i * 3] = mix(sx + 0.35, tx, v);
          attr.array[i * 3 + 1] = G.copperTrough.y1 + 0.05 + Math.sin(Math.PI * v) * 0.03;
          attr.array[i * 3 + 2] = mix(tz + 0.5, tz, v);
        }
        attr.array[i * 3 + 2] += s.jit;
      }
      attr.needsUpdate = true;
      MAT.molten.color.setRGB(
        0.9 + 0.1 * heat, 0.32 + 0.3 * heat, 0.07 + 0.08 * heat, THREE.SRGBColorSpace,
      );
    }

    /* --- 洪炉出铜 --- */
    hongPool.visible = cuFlowing && !twoHole;
    hongPool.scale.setScalar(0.6 + clamp(d.cuOut / 12, 0, 1) * 0.5);

    /* --- 淘洗槽的水 --- */
    const flowFrac = clamp(d.flowPct / 100, 0, 1);
    washWater.uniforms.uTime.value = t;
    washWater.uniforms.uFlow.value = 0.12 + flowFrac * 0.9;
    washWater.mesh.position.y = G.wash.y - 0.06 + flowFrac * 0.03;
    wtDrops.visible = flowFrac > 0.02;
    if (wtDrops.visible) {
      const attr = wtGeo.getAttribute('position');
      for (let i = 0; i < WT_N; i++) {
        const s = wtSeed[i];
        const u = (t * s.speed * (0.3 + flowFrac) + s.phase) % 1;
        attr.array[i * 3] = G.wash.x - G.wash.len / 2 + u * G.wash.len;
        attr.array[i * 3 + 1] = G.wash.y + 0.02 + Math.sin(u * Math.PI) * 0.12 * (0.3 + flowFrac);
        attr.array[i * 3 + 2] = G.wash.z + s.jit * 0.7;
      }
      attr.needsUpdate = true;
    }

    /* --- 火星与青烟（熏蒸傍溢） --- */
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
    updateSparks(furnaceSparks, firing);
    updateSparks(furnaceFume, firing);

    /* --- 矿石堆随投料缩放、铜星随品位增减 --- */
    const chargeScale = clamp(0.55 + 0.45 * clamp(d.charge / 300, 0, 3), 0.5, 1.7);
    orePile.scale.setScalar(chargeScale);
    oreStars.count = Math.round(clamp(d.gradePct / 20, 0.02, 1) * 120);

    /* --- 炉渣堆随炉渣质量缩放 --- */
    const slagScale = clamp(0.5 + 0.5 * clamp(d.slagMass / 3, 0, 3), 0.45, 1.7);
    slagPile.scale.setScalar(slagScale);

    /* --- 配料堆：倭铅（暗灰）还是炉甘石（淡黄） --- */
    const isLead = !!d.routeLead;
    alloyPileMesh.material = isLead ? MAT.lead : MAT.calamine;
    const retain = clamp(d.retainRate, 0, 1);
    alloyPileG.scale.setScalar(0.55 + 0.45 * retain + (isLead ? 0 : 0.1 * (1 - d.heatFrac)));

    /* --- 泥瓦罐里的铜液 --- */
    const potFill = clamp(d.cuOut / 12, 0, 1);
    potGlow.visible = firing && potFill > 0.01;
    potGlow.position.y = G.crucible.hearthH + G.crucible.potH * (0.35 + potFill * 0.45);
    potGlow.scale.setScalar(0.6 + potFill * 0.5);

    /* --- 成品锭：数量随成品质量，颜色随有效配料含量 --- */
    const nIngots = d.productKg > 1e-6
      ? Math.ceil(clamp(d.productKg / 2.6, 0, 1) * ingotMeshes.length)
      : 0;
    for (let i = 0; i < ingotMeshes.length; i++) ingotMeshes[i].visible = i < nIngots;

    const eff = clamp(d.effFrac, 0, 1);
    tmpColor.copy(cRed).lerp(cBrass, smoothstep(0.0, 0.62, d.color));
    tmpColor.lerp(cGold, smoothstep(0.3, 0.62, eff));
    ingotMat.color.copy(tmpColor);
    ingotMat.roughness = clamp(0.42 - eff * 0.16, 0.16, 0.5);
    ingotMat.metalness = clamp(0.78 + eff * 0.18, 0, 1);

    /* --- 热点跟随 --- */
    hs.ore.position.set(G.ore.x, G.ore.h * chargeScale + 0.28, G.ore.z);
    hs.gangue.position.set(G.mine.x + 0.2, G.mine.veinY, G.mine.z + G.mine.d / 2 + 0.24);
    hs.wash.position.set(G.wash.x, G.wash.y + 0.5, G.wash.z);
    hs.furnace.position.set(F.x, F.baseY + F.bodyH + 0.4, F.z);
    hs.natcopper.position.set(F.x + 0.88, F.baseY + 1.2, F.z + 0.3);
    hs.honglu.position.set(G.honglu.x, G.honglu.baseY + G.honglu.bodyH + 0.35, G.honglu.z);
    hs.twohole.position.set(F.x + 1.0, F.holeHighY + 0.14, F.z);
    hs.crucible.position.set(G.crucible.x, G.crucible.hearthH + G.crucible.potH + 0.18, G.crucible.z);
    hs.calamine.position.set(G.alloyPile.x - 0.22, G.alloyPile.h + 0.28, G.alloyPile.z);
    hs.woyin.position.set(G.alloyPile.x + 0.26, G.alloyPile.h + 0.22, G.alloyPile.z);
    hs.tingxi.position.set(G.bell.x, G.bell.h + 0.2, G.bell.z);
    hs.ingot.position.set(G.ingot.x, G.ingot.benchH + 0.36, G.ingot.z);
    hs.slag.position.set(G.slag.x, G.slag.h * slagScale + 0.26, G.slag.z);
  }

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam(id) {
      if (id === 'route') update(0, sim.derive());
    },
    // 调试 / 自检出口
    furnaceG, orePile, washG, crucibleG, ingotG, condenseG,
  };
}
