/**
 * 锤锻三维场景
 *
 * 坐标：X 自左向右为工序列：
 *   铁料（毛铁/劳铁）→ 炭与风箱 → 锻炉 → 铁砧（上置烧红铁坯）
 *   → 锤（起落）→ 水桶（淬火/退火）→ 成器台（刀、锄、针）。
 *
 * 锤的起落由 sim.theta 驱动；炉火、火星、蒸汽由 sim.time 驱动。
 * 铁坯随「锻打到位」变扁、变长，颜色随炉温发红；水桶的蒸汽只在水火=淬火时出现。
 * 剖切沿 Z：保留 z ≤ 切面 的后半边，从 +Z 看进去，可看见炉膛内壁与火。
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

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const L = CONST.layout;
  const F = L.furnace;
  const A = L.anvil;
  const H = L.hammer;
  const Q = L.quench;
  const P = L.product;
  const B = L.bellows;
  const I = L.iron;

  /* ================= 贴图与材质 ================= */

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texStone = stoneTexture();
  const texStoneDark = stoneTexture('#7f776a', '#575148');
  const texFurnaceStone = stoneTexture('#8d8171', '#5b5347');
  const texFurnaceBrick = stoneTexture('#9c7b5e', '#69503b');
  const texHood = stoneTexture('#7d6d57', '#514537');
  const texGround = groundTexture();

  const MAT = {
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1 }),
    rock: new THREE.MeshStandardMaterial({ map: texStone, color: 0x9b9488, roughness: 1 }),
    grass: new THREE.MeshStandardMaterial({ color: 0x6e7a4a, roughness: 1, side: THREE.DoubleSide }),

    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.88, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    woodBucket: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.88, metalness: 0.02, side: THREE.DoubleSide }),

    furnaceStone: new THREE.MeshStandardMaterial({ map: texFurnaceStone, roughness: 1 }),
    furnaceBrick: new THREE.MeshStandardMaterial({ map: texFurnaceBrick, roughness: 1 }),
    furnaceInner: new THREE.MeshStandardMaterial({ color: 0x2a2119, roughness: 1 }),
    hood: new THREE.MeshStandardMaterial({ map: texHood, roughness: 1, side: THREE.DoubleSide }),

    anvil: new THREE.MeshStandardMaterial({ color: 0x494a4e, roughness: 0.45, metalness: 0.78 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.55, metalness: 0.7 }),
    ironRust: new THREE.MeshStandardMaterial({ color: 0x5c4433, roughness: 0.82, metalness: 0.4 }),
    hammerHead: new THREE.MeshStandardMaterial({ color: 0x3b3c40, roughness: 0.45, metalness: 0.85 }),
    billet: new THREE.MeshStandardMaterial({
      color: 0x3b2e27, roughness: 0.55, metalness: 0.62,
      emissive: 0xff3a10, emissiveIntensity: 0,
    }),

    charcoal: new THREE.MeshStandardMaterial({ color: 0x231d18, roughness: 1 }),
    ember: new THREE.MeshBasicMaterial({ color: 0xff7a2a }),
    productSteel: new THREE.MeshStandardMaterial({ color: 0xb7bec2, roughness: 0.32, metalness: 0.9 }),
    needle: new THREE.MeshStandardMaterial({ color: 0xc9ced2, roughness: 0.22, metalness: 0.95 }),
    cloth: new THREE.MeshStandardMaterial({ color: 0x3c4f5a, roughness: 1 }),

    water: new THREE.MeshStandardMaterial({
      color: 0x4d8899, roughness: 0.16, transparent: true, opacity: 0.78,
    }),

    fire: new THREE.MeshBasicMaterial({
      color: 0xff7a2a, transparent: true, opacity: 0.84, depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    fireCore: new THREE.MeshBasicMaterial({
      color: 0xffd27a, transparent: true, opacity: 0.82, depthWrite: false,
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
    opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  MAT.steam = new THREE.PointsMaterial({
    color: 0xdfe8eb, size: 0.11, sizeAttenuation: true, transparent: true,
    opacity: 0.5, depthWrite: false,
  });

  const clipMats = [];
  const reg = (m) => { if (m && !clipMats.includes(m)) clipMats.push(m); return m; };
  // 只切炉体、炉膛与烟罩：从 +Z 看进去能见到炉膛内壁与火。别的器物保持完整。
  for (const m of [MAT.furnaceStone, MAT.furnaceBrick, MAT.furnaceInner, MAT.hood]) reg(m);

  const add = (geo, mat, x, y, z, parent = root) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  /* ================= 地面与远景 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  root.add(ground);
  ground.castShadow = false;

  {
    const rnd = seeded(1637);
    const rockGeo = new THREE.IcosahedronGeometry(0.18, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, MAT.rock, 26);
    const grassGeo = new THREE.ConeGeometry(0.045, 0.28, 4);
    const grass = new THREE.InstancedMesh(grassGeo, MAT.grass, 60);
    const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion();
    const e = new THREE.Euler(); const v = new THREE.Vector3(); const sc = new THREE.Vector3();
    const blocked = (x, z) => x > -5.9 && x < 5.4 && z > -2.1 && z < 2.0;
    for (let i = 0; i < 26; i++) {
      let x, z;
      do { x = -10 + rnd() * 20; z = -6 + rnd() * 12; } while (blocked(x, z));
      const s = 0.35 + rnd() * 0.95;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3); q.setFromEuler(e);
      v.set(x, s * 0.06, z); sc.set(s, s * (0.45 + rnd() * 0.5), s);
      m4.compose(v, q, sc); rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    rocks.castShadow = true; rocks.receiveShadow = true;
    root.add(rocks);
    for (let i = 0; i < 60; i++) {
      let x, z;
      do { x = -10 + rnd() * 20; z = -6 + rnd() * 12; } while (blocked(x, z));
      m4.makeTranslation(x, 0.13, z);
      grass.setMatrixAt(i, m4);
    }
    grass.instanceMatrix.needsUpdate = true;
    root.add(grass);
  }

  /* ================= 铁料（毛铁 / 劳铁） ================= */

  {
    add(box(0.95, 0.10, 0.75), MAT.woodDark, I.x, I.palletY, I.z);
    const ingotGeo = box(0.36, 0.11, 0.16);
    const rnd = seeded(71);
    const spots = [
      [-0.22, 1, -0.20], [0.14, 1, -0.20], [-0.22, 1, 0.02], [0.14, 1, 0.02],
      [-0.06, 2, -0.09], [0.04, 2, 0.11], [-0.32, 2, 0.14],
    ];
    for (let i = 0; i < spots.length; i++) {
      const [dx, row, dz] = spots[i];
      const m = add(ingotGeo, i < 4 ? MAT.ironRust : MAT.iron,
        I.x + dx, I.stackY + (row - 1) * 0.12, I.z + dz);
      m.rotation.y = (rnd() - 0.5) * 0.35;
    }
    // 两根斜靠的料条
    for (const [dx, rz] of [[-0.42, 0.38], [0.46, -0.28]]) {
      const rod = add(cyl(0.022, 0.026, 0.72, 8), MAT.iron,
        I.x + dx, 0.38, I.z + 0.22);
      rod.rotation.z = rz;
    }
  }

  /* ================= 木风箱与炭堆 ================= */

  const bellowsRodBaseX = B.x - 0.58;
  let bellowsHandle = null;
  {
    add(box(B.w, B.h, B.d), MAT.wood, B.x, B.h / 2, B.z);
    add(box(B.w * 0.94, 0.035, B.d * 0.92), MAT.woodDark, B.x, B.h + 0.02, B.z);
    // 拉杆
    bellowsHandle = new THREE.Group();
    bellowsHandle.position.set(bellowsRodBaseX, B.h / 2 + 0.07, B.z);
    const rod = new THREE.Mesh(cyl(0.028, 0.028, 0.56, 8), MAT.woodDark);
    rod.rotation.z = Math.PI / 2;
    rod.castShadow = true;
    bellowsHandle.add(rod);
    const knob = new THREE.Mesh(cyl(0.03, 0.03, 0.18, 8), MAT.woodDark);
    knob.position.set(-0.28, 0.10, 0);
    knob.castShadow = true;
    bellowsHandle.add(knob);
    root.add(bellowsHandle);
    // 风管
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(B.x + B.w / 2 - 0.02, 0.22, B.z - 0.02),
      new THREE.Vector3(B.x + 0.55, 0.30, B.z - 0.22),
      new THREE.Vector3(F.x + F.bodyW / 2 + 0.10, 0.42, F.z + 0.20),
    ]);
    const pipe = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.04, 7, false), MAT.woodDark);
    pipe.castShadow = true;
    root.add(pipe);
  }

  {
    const rnd = seeded(33);
    const chunkGeo = cyl(0.05, 0.07, 0.16, 6);
    for (let i = 0; i < 9; i++) {
      const m = add(chunkGeo, MAT.charcoal,
        L.coal.x + (rnd() - 0.5) * 0.55,
        0.10 + rnd() * 0.10,
        L.coal.z + (rnd() - 0.5) * 0.45);
      m.rotation.set((rnd() - 0.5) * 1.4, rnd() * 3, (rnd() - 0.5) * 1.4);
    }
    for (let i = 0; i < 4; i++) {
      add(new THREE.IcosahedronGeometry(0.045, 0), MAT.ember,
        L.coal.x + (rnd() - 0.5) * 0.42,
        0.09 + rnd() * 0.04,
        L.coal.z + (rnd() - 0.5) * 0.34);
    }
  }

  /* ================= 锻炉 ================= */

  const bodyBottom = F.plinthH;
  const bodyCenterY = bodyBottom + F.bodyH / 2;
  const bodyTop = bodyBottom + F.bodyH;
  const frontZ = F.z + F.bodyD / 2 - F.wallT / 2;
  const backZ = F.z - F.bodyD / 2 + F.wallT / 2;
  const sideX = F.bodyW / 2 - F.wallT / 2;
  const mouthBottom = bodyBottom + 0.12;
  const mouthTop = mouthBottom + F.mouthH;
  const lowerH = mouthBottom - bodyBottom;
  const upperH = bodyTop - mouthTop;
  const jambW = (F.bodyW - F.mouthW) / 2;

  {
    // 石基
    add(box(F.plinthW, F.plinthH, F.plinthD), MAT.furnaceStone, F.x, F.plinthH / 2, F.z);
    // 后墙、左右墙
    add(box(F.bodyW, F.bodyH, F.wallT), MAT.furnaceBrick, F.x, bodyCenterY, backZ);
    for (const sx of [-1, 1]) {
      add(box(F.wallT, F.bodyH, F.bodyD - F.wallT * 2), MAT.furnaceBrick,
        F.x + sx * sideX, bodyCenterY, F.z);
    }
    // 前墙：下槛、上楣、两侧门柱，中间留火口
    add(box(F.bodyW, lowerH, F.wallT), MAT.furnaceBrick,
      F.x, bodyBottom + lowerH / 2, frontZ);
    add(box(F.bodyW, upperH, F.wallT), MAT.furnaceBrick,
      F.x, mouthTop + upperH / 2, frontZ);
    for (const sx of [-1, 1]) {
      add(box(jambW, F.mouthH, F.wallT), MAT.furnaceBrick,
        F.x + sx * (F.mouthW / 2 + jambW / 2), (mouthBottom + mouthTop) / 2, frontZ);
    }
    // 炉膛底与暗色内衬
    add(box(F.bodyW - F.wallT * 2, 0.08, F.bodyD - F.wallT * 2), MAT.furnaceInner,
      F.x, bodyBottom + 0.04, F.z);
    add(box(F.bodyW - F.wallT * 2, F.bodyH - 0.12, 0.04), MAT.furnaceInner,
      F.x, bodyCenterY, backZ + F.wallT / 2 + 0.02);
    // 炉口上沿的泥拱（简化）
    add(new THREE.TorusGeometry(F.mouthW * 0.56, 0.04, 6, 18, Math.PI), MAT.furnaceBrick,
      F.x, mouthTop - 0.01, frontZ + 0.02);
    // 烟罩与烟囱
    const hood = add(new THREE.CylinderGeometry(F.hoodTopR, F.hoodBottomR, F.hoodH, 4, 1, true),
      MAT.hood, F.x, bodyTop + F.hoodH / 2, F.z);
    hood.rotation.y = Math.PI / 4;
    add(cyl(F.chimneyR, F.chimneyR, F.chimneyH, 12), MAT.furnaceBrick,
      F.x, bodyTop + F.hoodH + F.chimneyH / 2, F.z);
  }

  // 炉内炭床与红炭
  const emberBed = add(box(0.52, 0.035, 0.44), MAT.ember, F.x, bodyBottom + 0.115, F.z);
  {
    const rnd = seeded(99);
    for (let i = 0; i < 5; i++) {
      const m = add(cyl(0.035, 0.05, 0.11, 6), MAT.charcoal,
        F.x + (rnd() - 0.5) * 0.42, bodyBottom + 0.18 + rnd() * 0.04, F.z + (rnd() - 0.5) * 0.30);
      m.rotation.set(rnd(), rnd() * 3, rnd());
    }
  }

  /* ================= 铁砧与铁坯 ================= */

  let billet = null;
  {
    add(cyl(A.stumpR, A.stumpR * 1.08, A.stumpH, 18), MAT.woodDark, A.x, A.stumpH / 2, A.z);
    add(box(A.baseW, A.baseH, A.baseD), MAT.anvil, A.x, A.baseY, A.z);
    add(box(A.waistW, A.waistH, A.waistD), MAT.anvil, A.x, A.waistY, A.z);
    add(box(A.topW, A.topH, A.topD), MAT.anvil, A.x, A.topY, A.z);
    // 角
    const horn = add(cyl(0.0, A.hornR, A.hornLen, 12), MAT.anvil,
      A.x + A.topW / 2 + A.hornLen / 2, A.topY, A.z);
    horn.rotation.z = -Math.PI / 2;
    // 烧红的铁坯
    billet = add(box(A.billet.w, A.billet.h, A.billet.d), MAT.billet,
      A.x, A.billet.y, A.z);
  }
  const anvilTopY = A.topY + A.topH / 2;

  /* ================= 锤与木架 ================= */

  const hammerPivot = new THREE.Group();
  hammerPivot.position.set(H.x, H.pivotY, H.pivotZ);
  root.add(hammerPivot);

  let hammerHead = null;
  {
    const handle = new THREE.Mesh(cyl(0.036, 0.042, H.handleLen, 10), MAT.woodDark);
    handle.position.y = -H.handleLen / 2;
    handle.castShadow = true;
    hammerPivot.add(handle);

    hammerHead = new THREE.Mesh(box(H.headW, H.headH, H.headD), MAT.hammerHead);
    hammerHead.position.y = -H.handleLen;
    hammerHead.castShadow = true;
    hammerHead.receiveShadow = true;
    hammerPivot.add(hammerHead);

    // 木架：两根立柱 + 横梁（锤绕横梁处的轴起落）
    for (const sx of [-1, 1]) {
      add(box(0.12, H.pivotY, 0.12), MAT.wood, H.x + sx * H.frameHalfX, H.pivotY / 2, H.frameZ);
      add(box(0.30, 0.10, 0.30), MAT.woodDark, H.x + sx * H.frameHalfX, 0.05, H.frameZ);
    }
    add(box(H.frameHalfX * 2 + 0.24, 0.14, 0.14), MAT.woodDark, H.x, H.pivotY, H.frameZ);
  }

  /* ================= 水桶（淬火 / 退火） ================= */

  let waterMesh = null;
  {
    const bucket = add(new THREE.CylinderGeometry(Q.r, Q.r * 0.86, Q.h, 22, 1, true), MAT.woodBucket,
      Q.x, Q.h / 2, Q.z);
    bucket.castShadow = true;
    add(new THREE.CircleGeometry(Q.r * 0.86, 28), MAT.woodDark, Q.x, 0.015, Q.z).rotation.x = -Math.PI / 2;
    // 桶箍
    for (const y of [0.14, Q.h - 0.12]) {
      const band = add(new THREE.TorusGeometry(Q.r * 0.97, 0.022, 6, 28), MAT.anvil,
        Q.x, y, Q.z);
      band.rotation.x = Math.PI / 2;
    }
    // 水面
    waterMesh = add(new THREE.CircleGeometry(Q.r * 0.84, 28), MAT.water,
      Q.x, Q.waterY, Q.z);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.castShadow = false;
    waterMesh.receiveShadow = false;
    // 桶口
    const rim = add(new THREE.TorusGeometry(Q.r * 0.98, 0.025, 6, 28), MAT.woodDark,
      Q.x, Q.h, Q.z);
    rim.rotation.x = Math.PI / 2;
  }

  /* ================= 成器台：刀、锄、针 ================= */

  {
    add(box(P.tableW, 0.08, P.tableD), MAT.wood, P.x, P.tableH - 0.04, P.z);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        add(box(0.08, P.tableH - 0.08, 0.08), MAT.woodDark,
          P.x + sx * (P.tableW / 2 - 0.10), (P.tableH - 0.08) / 2, P.z + sz * (P.tableD / 2 - 0.10));
      }
    }

    // 刀：薄刃 + 木柄
    {
      const g = new THREE.Group();
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(0.50, 0);
      shape.lineTo(0.60, 0.04);
      shape.lineTo(0.50, 0.09);
      shape.lineTo(0, 0.09);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.018, bevelEnabled: false });
      const blade = new THREE.Mesh(geo, MAT.productSteel);
      blade.rotation.x = -Math.PI / 2;
      blade.castShadow = true;
      blade.receiveShadow = true;
      g.add(blade);
      const handle = new THREE.Mesh(cyl(0.026, 0.031, 0.24, 8), MAT.woodDark);
      handle.rotation.z = Math.PI / 2;
      handle.position.set(-0.12, 0.028, -0.045);
      handle.castShadow = true;
      g.add(handle);
      const guard = new THREE.Mesh(box(0.035, 0.065, 0.13), MAT.productSteel);
      guard.position.set(0.0, 0.028, -0.045);
      g.add(guard);
      g.position.set(P.x - 0.34, P.tableH + 0.012, P.z - 0.10);
      g.rotation.y = 0.12;
      root.add(g);
    }

    // 锄：长柄 + 刃
    {
      const g = new THREE.Group();
      const handle = new THREE.Mesh(cyl(0.022, 0.025, 0.92, 8), MAT.woodDark);
      handle.rotation.z = Math.PI / 2;
      handle.position.y = 0.025;
      handle.castShadow = true;
      g.add(handle);
      const neck = new THREE.Mesh(cyl(0.025, 0.025, 0.16, 8), MAT.iron);
      neck.position.set(0.42, 0.025, 0);
      neck.rotation.z = Math.PI / 2;
      g.add(neck);
      const blade = new THREE.Mesh(box(0.28, 0.045, 0.18), MAT.iron);
      blade.position.set(0.47, 0.045, 0.035);
      blade.rotation.x = 0.32;
      blade.castShadow = true;
      g.add(blade);
      g.position.set(P.x + 0.10, P.tableH + 0.004, P.z + 0.16);
      g.rotation.y = -0.22;
      root.add(g);
    }

    // 针：一块深色布上的细针
    {
      add(box(0.38, 0.012, 0.20), MAT.cloth, P.x + 0.32, P.tableH + 0.01, P.z + 0.27);
      for (let i = 0; i < 5; i++) {
        const n = add(cyl(0.004, 0.004, 0.24, 6), MAT.needle,
          P.x + 0.32 + (i - 2) * 0.012, P.tableH + 0.025, P.z + 0.20 + i * 0.035);
        n.rotation.z = Math.PI / 2;
        n.rotation.y = (i - 2) * 0.12;
      }
    }
  }

  /* ================= 炉火、烟、火星、蒸汽 ================= */

  const fireGroup = new THREE.Group();
  root.add(fireGroup);
  const fireFlames = [];
  {
    const flameGeo = new THREE.ConeGeometry(0.065, 0.28, 6);
    const coreGeo = new THREE.ConeGeometry(0.035, 0.18, 6);
    const rnd = seeded(1013);
    for (let i = 0; i < 12; i++) {
      const f = new THREE.Mesh(flameGeo, MAT.fire);
      const fx = F.x + (rnd() - 0.5) * 0.46;
      const fz = F.fireZ + (rnd() - 0.5) * 0.26;
      const baseY = F.fireY - 0.06 + rnd() * 0.16;
      f.position.set(fx, baseY, fz);
      f.userData.baseY = baseY;
      f.userData.phase = rnd() * TAU;
      fireGroup.add(f);
      fireFlames.push(f);
    }
    for (let i = 0; i < 5; i++) {
      const f = new THREE.Mesh(coreGeo, MAT.fireCore);
      const fx = F.x + (rnd() - 0.5) * 0.24;
      const fz = F.fireZ + (rnd() - 0.5) * 0.14;
      const baseY = F.fireY - 0.02 + rnd() * 0.08;
      f.position.set(fx, baseY, fz);
      f.userData.baseY = baseY;
      f.userData.phase = rnd() * TAU;
      fireGroup.add(f);
      fireFlames.push(f);
    }
  }

  const fireLight = new THREE.PointLight(0xff7c32, 1.2, 8, 2);
  fireLight.position.set(F.x, F.fireY + 0.28, F.z + 0.55);
  root.add(fireLight);

  const billetLight = new THREE.PointLight(0xff5a1a, 0.0, 3.0, 2);
  billetLight.position.set(A.x, A.billet.y + 0.22, A.z + 0.20);
  root.add(billetLight);

  const smoke = [];
  {
    const sGeo = new THREE.SphereGeometry(0.17, 10, 8);
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(sGeo, MAT.smoke);
      m.position.set(F.x, bodyTop + F.hoodH + F.chimneyH + 0.18 + i * 0.16, F.z);
      m.userData.phase = i / 9;
      root.add(m);
      smoke.push(m);
    }
  }

  const SPARK_N = 42;
  const sparkGeo = new THREE.BufferGeometry();
  const sparkPos = new Float32Array(SPARK_N * 3);
  const sparkSeed = [];
  {
    const rnd = seeded(77);
    for (let i = 0; i < SPARK_N; i++) {
      sparkSeed.push({
        phase: rnd(),
        x: (rnd() - 0.5) * 0.46,
        z: (rnd() - 0.5) * 0.22,
        speed: 0.5 + rnd() * 0.7,
      });
    }
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    const sparks = new THREE.Points(sparkGeo, MAT.spark);
    sparks.frustumCulled = false;
    sparks.name = 'sparks';
    root.add(sparks);
  }

  const STEAM_N = 34;
  const steamGeo = new THREE.BufferGeometry();
  const steamPos = new Float32Array(STEAM_N * 3);
  const steamSeed = [];
  {
    const rnd = seeded(814);
    for (let i = 0; i < STEAM_N; i++) {
      steamSeed.push({
        phase: rnd(),
        r: 0.04 + rnd() * 0.27,
        a: rnd() * TAU,
        speed: 0.25 + rnd() * 0.35,
      });
    }
    steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPos, 3));
    const steam = new THREE.Points(steamGeo, MAT.steam);
    steam.frustumCulled = false;
    steam.name = 'steam';
    steam.visible = false;
    root.add(steam);
  }
  const steamPoints = root.getObjectByName('steam');

  /* ================= 热点 ================= */

  const hotspotGeo = new THREE.SphereGeometry(0.065, 16, 12);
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
    iron: addHotspot('iron', I.x, 0.78, I.z),
    fuel: addHotspot('fuel', B.x, 0.82, B.z),
    furnace: addHotspot('furnace', F.x, bodyTop + F.hoodH + 0.18, F.z),
    billet: addHotspot('billet', A.x, A.billet.y + 0.22, A.z),
    hammer: addHotspot('hammer', H.x,
      H.pivotY - H.handleLen * 0.55 * Math.cos(H.basePhi),
      H.pivotZ - H.handleLen * 0.55 * Math.sin(H.basePhi)),
    anvil: addHotspot('anvil', A.x, 0.45, A.z + 0.43),
    quench: addHotspot('quench', Q.x, 0.95, Q.z),
    product: addHotspot('product', P.x, P.tableH + 0.36, P.z),
  };

  /* ================= 剖切 ================= */

  // 沿 Z 切：法向 (0,0,−1)，常数 = 切面 z；保留 z ≤ 切面 的后半边。
  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.0);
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
    if (!o.isMesh) return;
    if (o === ground) { o.castShadow = false; return; }
    if (o.material && o.material.transparent) return;
    o.receiveShadow = true;
    if (o.material !== MAT.hotspot) o.castShadow = true;
  });
  ground.castShadow = false;

  /* ================= 每帧更新 ================= */

  function update(dt, d) {
    const time = sim.time;
    const fireOn = !!d.fire && d.burn > 1e-9;
    const hot = clamp((d.furnaceT - 500) / 700, 0, 1);

    // 火焰
    fireGroup.visible = fireOn;
    if (fireOn) {
      for (const f of fireFlames) {
        const k = 0.72 + 0.34 * Math.abs(Math.sin(time * 5.8 + f.userData.phase));
        f.scale.y = k;
        f.position.y = f.userData.baseY + 0.03 * Math.sin(time * 7.2 + f.userData.phase);
      }
    }
    fireLight.intensity = fireOn ? 0.95 + 0.35 * Math.sin(time * 8.0) : 0;
    emberBed.visible = fireOn;

    // 烟
    const smokeOn = fireOn && d.furnaceT > 120;
    for (const m of smoke) {
      m.visible = smokeOn;
      if (!smokeOn) continue;
      const t = (time * 0.13 + m.userData.phase) % 1;
      m.position.set(
        F.x + Math.sin(t * 6 + m.userData.phase * 20) * 0.24,
        bodyTop + F.hoodH + F.chimneyH + 0.16 + t * 1.75,
        F.z + Math.cos(t * 5 + m.userData.phase * 14) * 0.18,
      );
      const s = 0.55 + t * 1.2;
      m.scale.set(s, s, s);
    }
    MAT.smoke.opacity = 0.055 + 0.15 * clamp((d.furnaceT - 100) / 1400, 0, 1);

    // 火星
    const sparkAttr = sparkGeo.getAttribute('position');
    if (fireOn) {
      for (let i = 0; i < SPARK_N; i++) {
        const s = sparkSeed[i];
        const t = (time * s.speed + s.phase) % 1;
        sparkPos[i * 3] = F.x + s.x + Math.sin(t * 9 + s.phase * 30) * 0.05;
        sparkPos[i * 3 + 1] = F.fireY - 0.05 + t * 1.15;
        sparkPos[i * 3 + 2] = F.fireZ + 0.10 + s.z;
      }
      sparkAttr.needsUpdate = true;
    }
    MAT.spark.opacity = fireOn ? 0.9 : 0;

    // 铁坯：温度发红；锻打到位→变扁、变长
    const glow = fireOn ? hot : 0;
    MAT.billet.emissiveIntensity = 2.0 * glow;
    const p = clamp(d.progress, 0, 1);
    const sy = 1 - 0.25 * p;
    billet.scale.set(1 + 0.25 * p, sy, 1 + 0.08 * p);
    billet.position.y = anvilTopY + (A.billet.h * sy) / 2;
    billetLight.intensity = 0.55 * glow;
    billetLight.position.y = A.billet.y + 0.25;

    // 锤：theta 驱动起落；锤头大小随锤重
    const phi = H.basePhi + H.amp * (0.5 + 0.5 * Math.cos(sim.theta));
    hammerPivot.rotation.x = phi;
    const hScale = 0.85 + 0.35 * clamp((Number(sim.p.m) - 1) / 11, 0, 1);
    hammerHead.scale.set(1, hScale, 1);

    // 水桶与蒸汽
    if (waterMesh) {
      waterMesh.position.y = Q.waterY + 0.004 * Math.sin(time * 2.4);
    }
    const steamOn = !!d.quench && fireOn && p > 0.2;
    if (steamPoints) steamPoints.visible = steamOn;
    if (steamOn) {
      const steamAttr = steamGeo.getAttribute('position');
      for (let i = 0; i < STEAM_N; i++) {
        const s = steamSeed[i];
        const t = (time * s.speed + s.phase) % 1;
        const spread = 0.25 + t * 0.85;
        steamPos[i * 3] = Q.x + Math.cos(s.a) * s.r * spread;
        steamPos[i * 3 + 1] = Q.waterY + 0.03 + t * 1.55;
        steamPos[i * 3 + 2] = Q.z + Math.sin(s.a) * s.r * spread;
      }
      steamAttr.needsUpdate = true;
    }
    MAT.steam.opacity = steamOn ? 0.42 + 0.10 * Math.sin(time * 1.7) : 0;

    // 风箱拉杆
    if (bellowsHandle) {
      bellowsHandle.position.x = bellowsRodBaseX + (fireOn ? 0.045 * Math.sin(time * 3.2) : 0);
    }

    // 热点微动：铁坯随砧面；锤热点附在锤柄中点
    hs.billet.position.set(A.x, billet.position.y + 0.18, A.z);
    const handleT = -H.handleLen * 0.55;
    hs.hammer.position.set(
      H.x,
      H.pivotY + handleT * Math.cos(phi),
      H.pivotZ + handleT * Math.sin(phi),
    );
  }

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam(id) {
      if (id === 'fire') fireGroup.visible = !!sim.p.fire;
      if (id === 'quench' && steamPoints) steamPoints.visible = false;
    },
  };
}
