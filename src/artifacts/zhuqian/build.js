/**
 * 铸钱三维场景
 *
 * 坐标：X 自左向右为工序列
 *   铜铅料 → 母钱（百文）→ 空匡翻砂（面背两匡）→ 熔炉与坩埚 → 逐一倾入
 *   → 冷定开匡（钱树）→ 锉边锉面 → 成钱钱堆
 * Y 向上，Z 为前后。所有几何尺寸都由 CONST.layout 推出（单位 m，除注明外均为 E 级复原）。
 *
 * 剖切沿 Z 切：保留 z ≤ 切面 的后半边，从 +Z 看进去可看见炉膛、坩埚、砂型与钱树。
 * 火焰、烟、火星、浇注的铜液流、钱树的显现、锉边的滑动、收钱入盘，
 * 全部由 sim 的相位（heat → pour → cool → file → collect）驱动。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture,
  box, cyl, makeCanvas,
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

/** 铜钱：外圆 + 方孔的挤出体（宋钱形制）。 */
function coinGeometry(r = 0.028, thick = 0.005, holeRatio = 0.22) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, r, 0, TAU, false);
  const h = r * holeRatio;
  const hole = new THREE.Path();
  hole.moveTo(-h, -h);
  hole.lineTo(h, -h);
  hole.lineTo(h, h);
  hole.lineTo(-h, h);
  hole.closePath();
  shape.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
  geo.translate(0, 0, -thick / 2);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/** 母钱（锡雕）用稍大的素面钱形。 */
function motherCoinGeometry(r = 0.032, thick = 0.008) {
  return coinGeometry(r, thick, 0.24);
}

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const L = CONST.layout;
  const A = L.alloy, MO = L.mother, SA = L.sand;
  const F = L.furnace, BL = L.bellows, PO = L.pour;
  const CO = L.cool, FI = L.file, CI = L.coin;

  /* ================= 材质 ================= */

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texStone = stoneTexture();
  const texStoneDark = stoneTexture('#7f776a', '#575148');
  const texSand = stoneTexture('#b5a184', '#8a7858');
  const texGround = groundTexture();

  const MAT = {
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1 }),
    rock: new THREE.MeshStandardMaterial({ map: texStone, color: 0x9b9488, roughness: 1 }),
    grass: new THREE.MeshStandardMaterial({ color: 0x6e7a4a, roughness: 1, side: THREE.DoubleSide }),

    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.95 }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStoneDark, roughness: 0.98 }),
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.88, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),

    sand: new THREE.MeshStandardMaterial({ map: texSand, color: 0xffffff, roughness: 1 }),
    sandRim: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9 }),

    copper: new THREE.MeshStandardMaterial({ color: 0xb5642c, roughness: 0.42, metalness: 0.72 }),
    lead: new THREE.MeshStandardMaterial({ color: 0x70767a, roughness: 0.55, metalness: 0.62 }),
    tin: new THREE.MeshStandardMaterial({ color: 0xb9bec4, roughness: 0.3, metalness: 0.85 }),
    bronze: new THREE.MeshStandardMaterial({ color: 0xb08246, roughness: 0.36, metalness: 0.76 }),
    coin: new THREE.MeshStandardMaterial({ color: 0x9d7a45, roughness: 0.38, metalness: 0.72 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3c3a38, roughness: 0.52, metalness: 0.68 }),

    charcoal: new THREE.MeshStandardMaterial({ color: 0x231d18, roughness: 1 }),
    clay: new THREE.MeshStandardMaterial({ color: 0x8a7057, roughness: 1, side: THREE.DoubleSide }),
    clayDark: new THREE.MeshStandardMaterial({ color: 0x6a5544, roughness: 1, side: THREE.DoubleSide }),
    furnace: new THREE.MeshStandardMaterial({ color: 0x8d735c, roughness: 1, side: THREE.DoubleSide }),
    furnaceInner: new THREE.MeshStandardMaterial({ color: 0x2b2118, roughness: 1, side: THREE.DoubleSide }),

    molten: new THREE.MeshBasicMaterial({ color: 0xff7a2a, toneMapped: false }),
    flow: new THREE.MeshBasicMaterial({
      color: 0xff7a1a, transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false,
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
    color: 0xffb04a, size: 0.06, sizeAttenuation: true, transparent: true,
    opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  MAT.pourPoints = new THREE.PointsMaterial({
    color: 0xff9a3c, size: 0.022, sizeAttenuation: true, transparent: true,
    opacity: 0.6, depthWrite: false,
  });

  const clipMats = [];
  const reg = (m) => { if (m && !clipMats.includes(m)) clipMats.push(m); return m; };
  // 剖切只切「里面另有东西」的部件：炉、坩埚、砂框与砂型。
  for (const k of [
    'stone', 'stoneDark', 'sand', 'sandRim', 'clay', 'clayDark',
    'furnace', 'furnaceInner', 'charcoal', 'molten', 'flow',
  ]) reg(MAT[k]);

  /* ================= 地面与远景 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(48, 32), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  root.add(ground);

  {
    const rnd = seeded(1637);
    const rocks = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.18, 0), MAT.rock, L.background.rockCount,
    );
    const grass = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.045, 0.28, 4), MAT.grass, L.background.grassCount,
    );
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const blocked = (x, z) => x > -8.6 && x < 6.6 && z > -2.2 && z < 2.2;
    for (let i = 0; i < L.background.rockCount; i++) {
      let x, z;
      do { x = -11 + rnd() * 22; z = -5.5 + rnd() * 11; } while (blocked(x, z));
      const s = 0.35 + rnd() * 0.9;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3); q.setFromEuler(e);
      v.set(x, s * 0.06, z); sc.set(s, s * (0.45 + rnd() * 0.5), s);
      m4.compose(v, q, sc); rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    rocks.castShadow = true; rocks.receiveShadow = true;
    root.add(rocks);
    for (let i = 0; i < L.background.grassCount; i++) {
      let x, z;
      do { x = -11 + rnd() * 22; z = -5.5 + rnd() * 11; } while (blocked(x, z));
      m4.makeTranslation(x, 0.13, z);
      grass.setMatrixAt(i, m4);
    }
    grass.instanceMatrix.needsUpdate = true;
    root.add(grass);
  }

  /* ================= 铜铅料 ================= */

  {
    const pallet = new THREE.Mesh(box(A.w, 0.11, A.d), MAT.woodDark);
    pallet.position.set(A.x, 0.055, A.z);
    pallet.castShadow = true; pallet.receiveShadow = true;
    root.add(pallet);

    // 红铜锭
    const ingot = box(0.30, 0.10, 0.13);
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(ingot, MAT.copper);
      m.position.set(A.x - 0.42, 0.16, A.z - 0.28 + i * 0.14);
      m.rotation.y = (i % 2 ? 0.05 : -0.04);
      m.castShadow = true; m.receiveShadow = true;
      root.add(m);
    }
    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(ingot, MAT.copper);
      m.position.set(A.x - 0.10, 0.26, A.z - 0.21 + i * 0.14);
      m.rotation.y = 0.08;
      m.castShadow = true;
      root.add(m);
    }
    // 倭铅（京中名水锡）锭：暗灰
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(box(0.26, 0.09, 0.12), MAT.lead);
      m.position.set(A.x + 0.36, 0.155, A.z - 0.20 + i * 0.19);
      m.rotation.y = -0.10;
      m.castShadow = true; m.receiveShadow = true;
      root.add(m);
    }
    // 坩埚料：土末与炭末
    const rnd = seeded(29);
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.055 + rnd() * 0.03, 0),
        i % 3 === 0 ? MAT.clayDark : MAT.charcoal,
      );
      m.position.set(A.x + 0.58 + (rnd() - 0.5) * 0.3, 0.08 + rnd() * 0.1, A.z + 0.42 + (rnd() - 0.5) * 0.3);
      m.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      m.castShadow = true;
      root.add(m);
    }
  }

  /* ================= 母钱（百文） ================= */

  {
    const top = new THREE.Mesh(box(MO.tableW, 0.06, MO.tableD), MAT.wood);
    top.position.set(MO.x, MO.tableH, MO.z);
    top.castShadow = true; top.receiveShadow = true;
    root.add(top);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(box(0.07, MO.tableH, 0.07), MAT.woodDark);
        leg.position.set(MO.x + sx * (MO.tableW / 2 - 0.09), MO.tableH / 2, MO.z + sz * (MO.tableD / 2 - 0.09));
        leg.castShadow = true;
        root.add(leg);
      }
    }
    // 木盘
    const tray = new THREE.Mesh(box(MO.tableW - 0.16, 0.035, MO.tableD - 0.14), MAT.woodDark);
    tray.position.set(MO.x, MO.tableH + 0.048, MO.z);
    tray.castShadow = true; tray.receiveShadow = true;
    root.add(tray);

    // 百文母钱排成十行十列
    const geo = motherCoinGeometry();
    const inst = new THREE.InstancedMesh(geo, MAT.tin, 100);
    const m4 = new THREE.Matrix4();
    const pitch = 0.075;
    for (let i = 0; i < 10; i++) {
      for (let j = 0; j < 10; j++) {
        m4.makeTranslation(
          MO.x + (i - 4.5) * pitch,
          MO.tableH + 0.075,
          MO.z + (j - 4.5) * pitch,
        );
        inst.setMatrixAt(i * 10 + j, m4);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = true;
    root.add(inst);
  }

  /* ================= 翻砂：空匡、砂型、母钱压印 ================= */

  // 一只木匡（四根木条围成）
  function makeSandBox(cx, cz, w, d, h, rim, withSand = true) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const t = 0.05;
    const bars = [
      [0, -d / 2 + t / 2, w, t],
      [0, d / 2 - t / 2, w, t],
      [-w / 2 + t / 2, 0, t, d - t * 2],
      [w / 2 - t / 2, 0, t, d - t * 2],
    ];
    for (const [bx, bz, bw, bd] of bars) {
      const m = new THREE.Mesh(box(bw, h, bd), MAT.sandRim);
      m.position.set(bx, h / 2, bz);
      m.castShadow = true; m.receiveShadow = true;
      g.add(m);
    }
    if (withSand) {
      const s = new THREE.Mesh(box(w - t * 1.6, h * 0.72, d - t * 1.6), MAT.sand);
      s.position.set(0, h * 0.36, 0);
      s.castShadow = true; s.receiveShadow = true;
      g.add(s);
    }
    return g;
  }

  // 工作台上的空匡（正在填砂）
  {
    const frame = makeSandBox(SA.x, SA.z, SA.boxW, SA.boxD, SA.boxH, SA.rim, true);
    root.add(frame);

    // 筛子（原文「土、炭末筛令极细」）
    const sieve = new THREE.Group();
    sieve.position.set(SA.x + 0.82, 0.42, SA.z + 0.42);
    sieve.rotation.x = 0.35;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 6, 24), MAT.wood);
    ring.rotation.x = Math.PI / 2;
    sieve.add(ring);
    const net = new THREE.Mesh(
      new THREE.CircleGeometry(0.175, 24),
      new THREE.MeshStandardMaterial({ color: 0x3a3128, roughness: 1, side: THREE.DoubleSide }),
    );
    net.rotation.x = -Math.PI / 2;
    net.position.y = -0.01;
    sieve.add(net);
    sieve.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    root.add(sieve);

    // 炭灰罐（原文「微洒杉木炭灰或柳木炭灰」）
    const pot = new THREE.Mesh(cyl(0.09, 0.11, 0.16, 14), MAT.clay);
    pot.position.set(SA.x - 0.78, 0.08, SA.z + 0.46);
    pot.castShadow = true; pot.receiveShadow = true;
    root.add(pot);
    const ash = new THREE.Mesh(cyl(0.08, 0.08, 0.02, 14), MAT.charcoal);
    ash.position.set(SA.x - 0.78, 0.16, SA.z + 0.46);
    root.add(ash);
  }

  // 捆好的一摞砂型（原文「只合十余匡……以绳捆定」）
  {
    const st = SA.stack;
    for (let i = 0; i < st.n; i++) {
      const b = makeSandBox(st.x, st.z, st.w, st.d, st.h, 0.04, true);
      b.position.y = i * (st.h + 0.012);
      root.add(b);
    }
    // 捆绳
    const rope = new THREE.Mesh(
      new THREE.TorusGeometry(Math.max(st.w, st.d) * 0.56, 0.016, 6, 24),
      MAT.woodDark,
    );
    rope.rotation.x = Math.PI / 2;
    rope.position.set(st.x, st.n * (st.h + 0.012) * 0.55, st.z);
    rope.scale.set(1, 1, st.d / st.w);
    rope.castShadow = true;
    root.add(rope);
  }

  // 印在砂上的母钱（钱腔的阳模位置）
  const sandCoinGrid = (() => {
    const cg = SA.coinGrid;
    const geo = coinGeometry(cg.r, 0.006);
    const inst = new THREE.InstancedMesh(geo, MAT.tin, cg.n * cg.n);
    const m4 = new THREE.Matrix4();
    let k = 0;
    for (let i = 0; i < cg.n; i++) {
      for (let j = 0; j < cg.n; j++) {
        m4.makeTranslation(
          SA.x + (i - (cg.n - 1) / 2) * cg.pitch,
          cg.y,
          SA.z + (j - (cg.n - 1) / 2) * cg.pitch,
        );
        inst.setMatrixAt(k++, m4);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = true;
    root.add(inst);
    return inst;
  })();

  /* ================= 熔炉与坩埚 ================= */

  const furnaceRadiusAt = (y) => {
    const t = clamp((y - F.platformH) / F.bodyH, 0, 1);
    return lerp(F.rBottom, F.rTop, t);
  };

  let meltDisk = null;
  let crucibleRim = null;
  {
    const platform = new THREE.Mesh(box(F.platformW, F.platformH, F.platformD), MAT.stone);
    platform.position.set(F.x, F.platformH / 2, F.z);
    platform.castShadow = true; platform.receiveShadow = true;
    root.add(platform);

    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(F.rTop, F.rBottom, F.bodyH, 32, 1, true),
      MAT.furnace,
    );
    body.position.set(F.x, F.platformH + F.bodyH / 2, F.z);
    body.castShadow = true; body.receiveShadow = true;
    root.add(body);

    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(F.rTop - 0.08, F.rBottom - 0.08, F.bodyH - 0.02, 32, 1, true),
      MAT.furnaceInner,
    );
    inner.position.set(F.x, F.platformH + F.bodyH / 2, F.z);
    root.add(inner);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(F.rTop, 0.05, 8, 36), MAT.stoneDark);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(F.x, F.platformH + F.bodyH, F.z);
    rim.castShadow = true;
    root.add(rim);

    // 火门
    const frontZ = F.z + furnaceRadiusAt(F.fireY);
    const mouth = new THREE.Mesh(box(0.30, 0.26, 0.06), MAT.furnaceInner);
    mouth.position.set(F.x, F.fireY, frontZ + 0.005);
    root.add(mouth);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.032, 6, 16, Math.PI), MAT.stoneDark);
    arch.position.set(F.x, F.fireY - 0.02, frontZ + 0.035);
    root.add(arch);

    // 坩埚（熔铜之罐）：罐长八寸、口径二寸五分，按米制约 0.26 m 高、0.08 m 口径
    const cruH = 0.26, cruR = 0.115;
    const cru = new THREE.Mesh(new THREE.CylinderGeometry(cruR, cruR * 0.82, cruH, 22, 1, true), MAT.clayDark);
    cru.position.set(F.x, F.platformH + F.bodyH + cruH / 2 - 0.03, F.z);
    cru.castShadow = true;
    root.add(cru);
    crucibleRim = new THREE.Mesh(new THREE.TorusGeometry(cruR, 0.016, 6, 24), MAT.clay);
    crucibleRim.rotation.x = Math.PI / 2;
    crucibleRim.position.set(F.x, F.platformH + F.bodyH + cruH - 0.03, F.z);
    root.add(crucibleRim);
    meltDisk = new THREE.Mesh(cyl(cruR * 0.9, cruR * 0.9, 0.02, 22), MAT.molten);
    meltDisk.position.set(F.x, F.platformH + F.bodyH + cruH - 0.055, F.z);
    root.add(meltDisk);

    // 出铜嘴
    const spout = new THREE.Mesh(box(0.12, 0.08, 0.14), MAT.clayDark);
    spout.position.set(F.x + furnaceRadiusAt(F.spoutY) + 0.03, F.spoutY, F.z + 0.01);
    spout.castShadow = true;
    root.add(spout);
  }

  /* ================= 风箱与风管 ================= */

  let bellowsRod = null;
  {
    const body = new THREE.Mesh(box(BL.w, BL.h, BL.d), MAT.wood);
    body.position.set(BL.x, BL.h / 2, BL.z);
    body.castShadow = true; body.receiveShadow = true;
    root.add(body);
    const lid = new THREE.Mesh(box(BL.w * 0.9, 0.03, BL.d * 0.88), MAT.woodDark);
    lid.position.set(BL.x, BL.h + 0.015, BL.z);
    root.add(lid);

    bellowsRod = new THREE.Group();
    bellowsRod.position.set(BL.x - BL.w / 2 - 0.22, BL.h / 2 + 0.05, BL.z);
    const rod = new THREE.Mesh(cyl(0.026, 0.026, 0.48, 8), MAT.woodDark);
    rod.rotation.z = Math.PI / 2;
    rod.castShadow = true;
    bellowsRod.add(rod);
    const handle = new THREE.Mesh(cyl(0.026, 0.026, 0.24, 8), MAT.woodDark);
    handle.position.set(-0.24, 0.09, 0);
    handle.castShadow = true;
    bellowsRod.add(handle);
    root.add(bellowsRod);

    // 通向炉膛的风管
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(BL.x + BL.w / 2 - 0.02, 0.18, BL.z),
      new THREE.Vector3(BL.x + 0.5, 0.22, BL.z - 0.3),
      new THREE.Vector3(F.x - F.rBottom - 0.08, 0.42, F.z + 0.16),
    ]);
    const pipe = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.032, 6, false), MAT.clayDark);
    pipe.castShadow = true;
    root.add(pipe);
  }

  /* ================= 浇铸：逐一倾入铜眼孔 ================= */

  let pourCrucible = null;
  let pourStream = null;
  let pourPoints = null;
  const POUR_N = 34;
  const pourGeo = new THREE.BufferGeometry();
  const pourPos = new Float32Array(POUR_N * 3);
  pourGeo.setAttribute('position', new THREE.BufferAttribute(pourPos, 3));

  {
    // 被浇的砂型
    const moldBox = makeSandBox(PO.x, PO.z, PO.boxW, PO.boxD, PO.boxH, PO.rim, true);
    root.add(moldBox);

    // 后面叠着的几只砂型
    for (let i = 0; i < PO.stack; i++) {
      const b = makeSandBox(PO.x + 0.02, PO.z - 1.05 - i * 0.12, PO.boxW - 0.06, PO.boxD - 0.06, PO.boxH - 0.02, 0.04, true);
      b.position.y = i * 0.02;
      root.add(b);
    }

    // 铜眼孔：木匡上弦留孔
    const eye = new THREE.Mesh(cyl(0.035, 0.035, 0.04, 14), MAT.furnaceInner);
    eye.position.set(PO.x + 0.1, PO.boxH + 0.02, PO.z);
    root.add(eye);

    // 鹰嘴钳夹着的熔罐（浇注时倾倒）
    pourCrucible = new THREE.Group();
    const pc = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.085, 0.22, 18, 1, true), MAT.clayDark);
    pc.castShadow = true;
    pourCrucible.add(pc);
    const pr = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.014, 6, 20), MAT.clay);
    pr.rotation.x = Math.PI / 2;
    pr.position.y = 0.11;
    pourCrucible.add(pr);
    const pLip = new THREE.Mesh(box(0.09, 0.05, 0.09), MAT.clay);
    pLip.position.set(0.09, 0.06, 0);
    pourCrucible.add(pLip);
    const pm = new THREE.Mesh(cyl(0.085, 0.085, 0.015, 18), MAT.molten);
    pm.position.y = 0.08;
    pourCrucible.add(pm);
    pourCrucible.position.set(F.x + 0.55, F.spoutY + 0.12, F.z);
    root.add(pourCrucible);

    // 鹰嘴钳
    const tongs = new THREE.Group();
    for (const sz of [-1, 1]) {
      const arm = new THREE.Mesh(cyl(0.016, 0.02, 0.52, 8), MAT.iron);
      arm.position.set(0.02, -0.2, sz * 0.035);
      arm.rotation.z = 0.24;
      tongs.add(arm);
    }
    tongs.position.set(F.x + 0.55, F.spoutY + 0.24, F.z);
    root.add(tongs);

    pourStream = new THREE.Mesh(cyl(0.026, 0.034, 0.42, 10), MAT.flow);
    pourStream.visible = false;
    root.add(pourStream);

    pourPoints = new THREE.Points(pourGeo, MAT.pourPoints);
    pourPoints.frustumCulled = false;
    pourPoints.visible = false;
    root.add(pourPoints);
  }

  /* ================= 冷却开匡：钱树 ================= */

  const treeCoinCount = CO.tree.branches * CO.tree.coinsPerBranch;
  let treeCoins = null;
  let treeBranches = null;
  {
    const boxGroup = makeSandBox(CO.x, CO.z, CO.boxW, CO.boxD, CO.boxH, CO.rim, true);
    root.add(boxGroup);

    // 空梗（原印的浇口）：铜走成树枝样
    const stemH = CO.tree.branchY + CO.tree.branchStep * (CO.tree.branches - 1) + 0.12;
    const stem = new THREE.Mesh(cyl(0.016, 0.02, stemH, 10), MAT.bronze);
    stem.position.set(CO.x, CO.boxH + stemH / 2 - 0.06, CO.z);
    stem.castShadow = true;
    root.add(stem);

    // 树枝 + 挂钱
    treeBranches = new THREE.InstancedMesh(cyl(0.007, 0.009, 1, 6), MAT.bronze, CO.tree.branches);
    treeCoins = new THREE.InstancedMesh(coinGeometry(0.026, 0.005), MAT.coin, treeCoinCount);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const dir = new THREE.Vector3();
    let ci = 0;
    for (let b = 0; b < CO.tree.branches; b++) {
      const h = CO.boxH + CO.tree.branchY - b * CO.tree.branchStep;
      const len = 0.40 - b * 0.022;
      const ang = b * 2.399963;   // 黄金角，错落自然
      dir.set(Math.cos(ang), -0.08, Math.sin(ang)).normalize();
      q.setFromUnitVectors(up, dir);
      m4.compose(
        new THREE.Vector3(CO.x, h, CO.z),
        q,
        new THREE.Vector3(1, len, 1),
      );
      treeBranches.setMatrixAt(b, m4);
      for (let c = 0; c < CO.tree.coinsPerBranch; c++) {
        const t = (c + 0.6) / (CO.tree.coinsPerBranch + 0.2);
        const px = CO.x + dir.x * len * t;
        const py = h + dir.y * len * t - 0.014;
        const pz = CO.z + dir.z * len * t;
        m4.makeTranslation(px, py, pz);
        m4.multiply(new THREE.Matrix4().makeRotationY(ang));
        treeCoins.setMatrixAt(ci++, m4);
      }
    }
    treeBranches.instanceMatrix.needsUpdate = true;
    treeCoins.instanceMatrix.needsUpdate = true;
    treeCoins.count = 0;
    treeBranches.castShadow = true;
    treeCoins.castShadow = true;
    root.add(treeBranches, treeCoins);
  }

  /* ================= 锉边与锉面 ================= */

  let fileRod = null;
  let fileTool = null;
  let rodCoins = null;
  {
    const top = new THREE.Mesh(box(FI.tableW, 0.06, FI.tableD), MAT.wood);
    top.position.set(FI.x, FI.tableH, FI.z);
    top.castShadow = true; top.receiveShadow = true;
    root.add(top);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(box(0.08, FI.tableH, 0.08), MAT.woodDark);
        leg.position.set(FI.x + sx * (FI.tableW / 2 - 0.12), FI.tableH / 2, FI.z + sz * (FI.tableD / 2 - 0.12));
        leg.castShadow = true;
        root.add(leg);
      }
    }

    // 竹木条：一根直贯数百文的串
    fileRod = new THREE.Group();
    fileRod.position.set(FI.x, FI.rodY, FI.rodZ);
    const rod = new THREE.Mesh(cyl(0.012, 0.012, FI.rodLen, 8), MAT.wood);
    rod.rotation.z = Math.PI / 2;
    rod.castShadow = true;
    fileRod.add(rod);

    rodCoins = new THREE.InstancedMesh(coinGeometry(0.027, 0.005), MAT.coin, 30);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 30; i++) {
      m4.makeTranslation(-FI.rodLen / 2 + 0.18 + i * 0.038, 0, 0);
      m4.multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
      rodCoins.setMatrixAt(i, m4);
    }
    rodCoins.instanceMatrix.needsUpdate = true;
    rodCoins.castShadow = true;
    fileRod.add(rodCoins);
    root.add(fileRod);

    // 锉刀（后锉平面，逐一为之）
    fileTool = new THREE.Group();
    const handle = new THREE.Mesh(cyl(0.022, 0.026, 0.16, 10), MAT.woodDark);
    handle.rotation.z = Math.PI / 2;
    fileTool.add(handle);
    const blade = new THREE.Mesh(box(0.26, 0.012, 0.05), MAT.stoneDark);
    blade.position.set(-0.2, 0, 0);
    blade.castShadow = true;
    fileTool.add(blade);
    fileTool.position.set(FI.x - 0.34, FI.tableH + 0.10, FI.z + 0.22);
    root.add(fileTool);
  }

  /* ================= 成钱 ================= */

  let trayCoins = null;
  {
    const bottom = new THREE.Mesh(box(CI.trayW, 0.05, CI.trayD), MAT.woodDark);
    bottom.position.set(CI.x, 0.025, CI.z);
    bottom.castShadow = true; bottom.receiveShadow = true;
    root.add(bottom);
    for (const sz of [-1, 1]) {
      const wall = new THREE.Mesh(box(CI.trayW, CI.trayH, 0.05), MAT.wood);
      wall.position.set(CI.x, CI.trayH / 2, CI.z + sz * (CI.trayD / 2 - 0.025));
      wall.castShadow = true; wall.receiveShadow = true;
      root.add(wall);
    }
    for (const sx of [-1, 1]) {
      const wall = new THREE.Mesh(box(0.05, CI.trayH, CI.trayD - 0.1), MAT.wood);
      wall.position.set(CI.x + sx * (CI.trayW / 2 - 0.025), CI.trayH / 2, CI.z);
      wall.castShadow = true; wall.receiveShadow = true;
      root.add(wall);
    }

    const N = 72;
    trayCoins = new THREE.InstancedMesh(coinGeometry(0.027, 0.005), MAT.coin, N);
    const m4 = new THREE.Matrix4();
    const rnd = seeded(88);
    let k = 0;
    for (let layer = 0; layer < 4 && k < N; layer++) {
      const rows = 8 - layer;
      for (let i = 0; i < rows && k < N; i++) {
        for (let j = 0; j < rows && k < N; j++) {
          m4.makeTranslation(
            CI.x + (i - (rows - 1) / 2) * 0.062 + (rnd() - 0.5) * 0.01,
            0.055 + layer * 0.007 + rnd() * 0.004,
            CI.z + (j - (rows - 1) / 2) * 0.062 + (rnd() - 0.5) * 0.01,
          );
          m4.multiply(new THREE.Matrix4().makeRotationY(rnd() * TAU));
          trayCoins.setMatrixAt(k++, m4);
        }
      }
    }
    trayCoins.count = 0;
    trayCoins.instanceMatrix.needsUpdate = true;
    trayCoins.castShadow = true;
    root.add(trayCoins);
  }

  /* ================= 火、烟、火星 ================= */

  const fireGroup = new THREE.Group();
  root.add(fireGroup);
  const flameCount = 12;
  const flames = new THREE.InstancedMesh(new THREE.ConeGeometry(0.055, 0.24, 6), MAT.fire, flameCount);
  flames.frustumCulled = false;
  fireGroup.add(flames);

  const fireLight = new THREE.PointLight(0xff7c32, 1.1, 7, 2);
  fireLight.position.set(F.x, F.fireY, F.z + F.rBottom * 0.7);
  root.add(fireLight);

  const crucibleLight = new THREE.PointLight(0xff5a1a, 0.7, 4, 2);
  crucibleLight.position.set(F.x, F.platformH + F.bodyH + 0.25, F.z);
  root.add(crucibleLight);

  const smokeCount = 8;
  const smoke = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 8, 6), MAT.smoke, smokeCount);
  smoke.frustumCulled = false;
  root.add(smoke);

  const SPARK_N = 30;
  const sparkGeo = new THREE.BufferGeometry();
  const sparkPos = new Float32Array(SPARK_N * 3);
  const sparkSeed = [];
  {
    const rnd = seeded(77);
    for (let i = 0; i < SPARK_N; i++) {
      sparkSeed.push({
        phase: rnd(),
        x: (rnd() - 0.5) * 0.4,
        z: (rnd() - 0.5) * 0.16,
        speed: 0.5 + rnd() * 0.7,
      });
    }
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    const sparks = new THREE.Points(sparkGeo, MAT.spark);
    sparks.frustumCulled = false;
    root.add(sparks);
  }

  /* ================= 热点 ================= */

  const hotspotGeo = new THREE.SphereGeometry(0.07, 14, 10);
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
  addHotspot('alloy', A.x, 0.72, A.z);
  addHotspot('mother', MO.x, MO.tableH + 0.34, MO.z);
  addHotspot('sand', SA.x, SA.boxH + 0.42, SA.z);
  addHotspot('furnace', F.x, F.platformH + F.bodyH + 0.42, F.z);
  addHotspot('pour', PO.x, PO.boxH + 0.42, PO.z);
  addHotspot('cool', CO.x, CO.boxH + CO.tree.branchY + 0.30, CO.z);
  addHotspot('file', FI.x, FI.rodY + 0.30, FI.z);
  addHotspot('coin', CI.x, CI.trayH + 0.28, CI.z);

  /* ================= 剖切 ================= */

  // 沿 Z 切：法向 (0,0,−1)，常数 = 切面 z；保留 z ≤ 切面 的后半边。
  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.1);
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

  const m4 = new THREE.Matrix4();
  const qTmp = new THREE.Quaternion();
  const vTmp = new THREE.Vector3();
  const scTmp = new THREE.Vector3();

  // 演示循环里的产物状态：上一炉的钱树先挂在架上，钱堆留在盘里
  let treeCount = 100;
  let rodCount = 30;      // 竹木条上直贯的一串钱（先备好，锉边时整串推过去）
  let trayCount = 0;
  let fileReady = false;

  function update(dt, d) {
    const time = sim.time;
    const fireOn = !!sim.p.fire && !!d.combustionOn;
    const phase = d.phase;

    /* ---- 相位进度 ---- */
    const heatEnd = d.heatShare;
    const pourEnd = heatEnd + d.pourShare;
    const coolEnd = pourEnd + d.coolShare;
    const fileEnd = coolEnd + d.fileShare;
    const pourT = d.phaseName === 'pour' ? clamp((phase - heatEnd) / Math.max(d.pourShare, 1e-6), 0, 1) : 0;
    const coolT = d.phaseName === 'cool' ? clamp((phase - pourEnd) / Math.max(d.coolShare, 1e-6), 0, 1) : 0;
    const fileT = d.phaseName === 'file' ? clamp((phase - coolEnd) / Math.max(d.fileShare, 1e-6), 0, 1) : 0;
    const collectT = d.phaseName === 'collect' ? clamp((phase - fileEnd) / Math.max(d.collectShare, 1e-6), 0, 1) : 0;

    /* ---- 火焰 ---- */
    fireGroup.visible = fireOn;
    if (fireOn) {
      for (let i = 0; i < flameCount; i++) {
        const gx = (i % 4) - 1.5;
        const gz = Math.floor(i / 4) - 0.5;
        const ph = i * 0.7;
        const k = 0.7 + 0.36 * Math.abs(Math.sin(time * 5.8 + ph));
        const baseY = F.fireY - 0.06 + (i % 3) * 0.06;
        vTmp.set(F.x + gx * 0.09, baseY, F.z + F.rBottom * 0.72 + gz * 0.07);
        qTmp.setFromEuler(new THREE.Euler(0, 0, (i % 2 ? 0.1 : -0.1)));
        scTmp.set(1, k, 1);
        m4.compose(vTmp, qTmp, scTmp);
        flames.setMatrixAt(i, m4);
      }
      flames.instanceMatrix.needsUpdate = true;
    }
    fireLight.intensity = fireOn ? 0.95 + 0.32 * Math.sin(time * 8) : 0;

    /* ---- 坩埚里的铜液 ---- */
    const glow = fireOn ? clamp((d.furnaceT - (d.meltPoint - 220)) / 520, 0, 1) : 0;
    MAT.molten.color.setRGB(
      0.28 + 0.66 * glow, 0.13 + 0.32 * glow, 0.05 + 0.06 * glow, THREE.SRGBColorSpace,
    );
    crucibleLight.intensity = fireOn ? 0.3 + 1.2 * glow : 0;
    if (meltDisk) meltDisk.visible = fireOn && d.melted;

    /* ---- 烟 ---- */
    const smokeOn = fireOn && d.furnaceT > 120;
    smoke.visible = smokeOn;
    if (smokeOn) {
      for (let i = 0; i < smokeCount; i++) {
        const t = (time * 0.12 + i / smokeCount) % 1;
        vTmp.set(
          F.x + Math.sin(t * 6 + i) * 0.22,
          F.platformH + F.bodyH + 0.24 + t * 1.7,
          F.z + Math.cos(t * 5 + i * 1.4) * 0.16,
        );
        const s = 0.5 + t * 1.1;
        scTmp.set(s, s, s);
        qTmp.identity();
        m4.compose(vTmp, qTmp, scTmp);
        smoke.setMatrixAt(i, m4);
      }
      smoke.instanceMatrix.needsUpdate = true;
      MAT.smoke.opacity = 0.05 + 0.15 * clamp((d.furnaceT - 100) / 1400, 0, 1);
    }

    /* ---- 火星 ---- */
    const sparkAttr = sparkGeo.getAttribute('position');
    if (fireOn) {
      for (let i = 0; i < SPARK_N; i++) {
        const s = sparkSeed[i];
        const t = (time * s.speed + s.phase) % 1;
        sparkPos[i * 3] = F.x + s.x + Math.sin(t * 9 + s.phase * 30) * 0.05;
        sparkPos[i * 3 + 1] = F.fireY - 0.06 + t * 1.1;
        sparkPos[i * 3 + 2] = F.z + F.rBottom * 0.75 + s.z;
      }
      sparkAttr.needsUpdate = true;
    }
    MAT.spark.opacity = fireOn ? 0.9 : 0;

    /* ---- 风箱杆 ---- */
    if (bellowsRod) {
      bellowsRod.position.x = BL.x - BL.w / 2 - 0.22 + (fireOn ? 0.04 * Math.sin(time * 4.2) : 0);
    }

    /* ---- 浇注：熔罐提出、倾倒、铜液入型 ---- */
    const pouring = fireOn && d.melted && d.phaseName === 'pour' && d.pourFactor > 0.02;
    if (pourCrucible) {
      if (pouring) {
        // 从炉顶提到砂型上方，再翻转
        const lift = clamp(pourT * 2.4, 0, 1);
        const tip = clamp((pourT - 0.35) / 0.5, 0, 1);
        pourCrucible.position.set(
          lerp(F.x + 0.5, PO.x + 0.42, lift),
          lerp(F.spoutY + 0.2, PO.boxH + 0.46, lift),
          lerp(F.z, PO.z + 0.16, lift),
        );
        pourCrucible.rotation.z = -PO.tilt * tip;
      } else {
        pourCrucible.position.set(F.x + 0.55, F.spoutY + 0.12, F.z);
        pourCrucible.rotation.z = 0;
      }
      pourCrucible.updateMatrixWorld(true);
    }
    if (pourStream) {
      const on = pouring && pourT > 0.35;
      pourStream.visible = on;
      if (on) {
        // 铜液从罐口连续流到铜眼孔
        const lip = pourCrucible.localToWorld(new THREE.Vector3(0.105, 0.03, 0));
        const botY = PO.boxH + 0.20;
        const len = Math.max(0.06, lip.y - botY);
        pourStream.scale.set(1, len / 0.42, 1);
        pourStream.position.set(lip.x, lip.y - len / 2, lip.z);
      }
    }
    if (pourPoints) {
      pourPoints.visible = pouring && pourT > 0.35;
      if (pourPoints.visible) {
        const top = pourCrucible.position;
        const botY = PO.boxH + 0.18;
        for (let i = 0; i < POUR_N; i++) {
          const t = (time * 1.4 + i / POUR_N) % 1;
          pourPos[i * 3] = top.x + 0.105 + (i % 3 - 1) * 0.005;
          pourPos[i * 3 + 1] = lerp(top.y - 0.02, botY, t);
          pourPos[i * 3 + 2] = top.z + (i % 5 - 2) * 0.004;
        }
        pourGeo.getAttribute('position').needsUpdate = true;
      }
    }

    /* ---- 钱树：上一炉的成品先挂在架上，冷却段长出新的，锉边段被摘走 ---- */
    if (d.phaseName === 'cool') {
      treeCount = Math.floor(coolT * treeCoinCount);
    } else if (d.phaseName === 'file') {
      treeCount = treeCoinCount - Math.floor(fileT * treeCoinCount);
    } else if (d.phaseName === 'collect') {
      treeCount = 0;
    }
    if (treeCoins) treeCoins.count = clamp(treeCount, 0, treeCoinCount);
    if (treeBranches) treeBranches.visible = treeCount > 0;

    /* ---- 锉边：串钱在竹木条上滑动，锉刀来回 ---- */
    if (d.phaseName === 'file') {
      fileReady = true;
      rodCount = Math.max(rodCount, Math.floor(fileT * 30));
    } else if (fileReady) {
      rodCount = 30;
    }
    if (rodCoins) rodCoins.count = clamp(rodCount, 0, 30);
    if (fileRod) {
      const slide = d.phaseName === 'file'
        ? (fileT * 1.6 - 0.8) * 0.22
        : 0;
      fileRod.position.x = FI.x + slide;
    }
    if (fileTool) {
      const work = d.phaseName === 'file' ? 1 : 0;
      fileTool.position.x = FI.x - 0.34 + work * 0.26 * Math.sin(time * 6.5);
      fileTool.position.z = FI.z + 0.22 + work * 0.14 * Math.sin(time * 3.1);
    }

    /* ---- 收钱入盘（收过的钱留在盘里） ---- */
    if (d.phaseName === 'collect') {
      trayCount = Math.max(trayCount, Math.floor(collectT * 72));
    }
    if (trayCoins) trayCoins.count = clamp(trayCount, 0, 72);

    /* ---- 母钱压印的疏密：跟着每型钱数走 ---- */
    if (sandCoinGrid) {
      const want = Math.min(SA.coinGrid.n * SA.coinGrid.n, Math.max(1, d.coinsPerMold));
      sandCoinGrid.count = want;
    }
  }

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam(id) {
      if (id === 'fire') {
        fireGroup.visible = !!sim.p.fire;
        if (!sim.p.fire) {
          fireLight.intensity = 0;
          crucibleLight.intensity = 0;
          if (pourStream) pourStream.visible = false;
          if (pourPoints) pourPoints.visible = false;
        }
      }
    },
  };
}
