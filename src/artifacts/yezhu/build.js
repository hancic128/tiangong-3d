/**
 * 冶铸（铸钟）三维场景
 *
 * 坐标：X 自左向右为工序列
 *   铜锡料 → 木炭/风箱 → 熔炉 → 泥范（外范两半 + 内范）→ 浇道 → 成钟/校音
 * Y 向上，Z 为前后。泥范与成钟的尺寸都由 CONST.layout 推出。
 *
 * 剖切沿 Z 切：保留 z ≤ 切面 的后半边，从 +Z 看进去可看见炉膛、范腔与钟体。
 * 火焰、烟、火星、铜液流由 sim.time 驱动；铜液流只在「浇注」相位且参数允许时显示。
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

function bronzeTexture() {
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  g.fillStyle = '#b18a4d';
  g.fillRect(0, 0, 256, 256);
  const rnd = seeded(1637);
  for (let i = 0; i < 820; i++) {
    const v = rnd();
    g.globalAlpha = 0.035 + rnd() * 0.075;
    g.fillStyle = v < 0.34 ? '#6f8064' : (v < 0.7 ? '#8b693b' : '#d4b273');
    g.beginPath();
    g.arc(rnd() * 256, rnd() * 256, 0.6 + rnd() * 3.0, 0, TAU);
    g.fill();
  }
  // 细小的纵向磨痕
  for (let i = 0; i < 90; i++) {
    g.globalAlpha = 0.03 + rnd() * 0.05;
    g.strokeStyle = rnd() > 0.5 ? '#e2c082' : '#6c5131';
    g.lineWidth = 0.6 + rnd() * 1.1;
    const x = rnd() * 256;
    g.beginPath();
    g.moveTo(x, rnd() * 90);
    g.lineTo(x + (rnd() - 0.5) * 6, 160 + rnd() * 100);
    g.stroke();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function lathe(points, segments = 32, phiStart = 0, phiLength = TAU) {
  return new THREE.LatheGeometry(
    points.map(([r, y]) => new THREE.Vector2(r, y)),
    segments, phiStart, phiLength,
  );
}

/* 泥模剖面：外壁与内腔连成闭合截面（外范壁厚约 0.06 m，范腔到内范之间留钟壁） */
const MOLD_SHELL_RAW = [
  [0.20, 0.82], [0.20, 0.76], [0.20, 0.62], [0.27, 0.40],
  [0.32, 0.18], [0.36, 0.04], [0.36, 0.00],
  [0.42, 0.00], [0.42, 0.04], [0.40, 0.18], [0.37, 0.40],
  [0.32, 0.62], [0.28, 0.76], [0.26, 0.82], [0.20, 0.82],
];
const CORE_RAW = [
  [0.00, 0.78], [0.15, 0.77], [0.18, 0.72], [0.20, 0.62],
  [0.27, 0.40], [0.32, 0.18], [0.32, 0.04], [0.32, 0.00], [0.00, 0.00],
];
const BELL_RAW = [
  [0.00, 0.00], [0.12, -0.02], [0.16, -0.06], [0.20, -0.16],
  [0.27, -0.36], [0.32, -0.54], [0.36, -0.70], [0.36, -0.72],
];

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const L = CONST.layout;
  const F = L.furnace;
  const M = L.mold;
  const B = L.bell;

  /* ================= 材质 ================= */

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texStone = stoneTexture();
  const texStoneDark = stoneTexture('#7f776a', '#575148');
  const texClay = stoneTexture('#9c8062', '#6f5843');
  const texClayDark = stoneTexture('#7e654d', '#564232');
  const texFurnace = stoneTexture('#8d735c', '#5d4a38');
  const texMold = stoneTexture('#a48969', '#725a43');
  const texSand = stoneTexture('#b9a47f', '#8e7a5a');
  const texGround = groundTexture();
  const texBronze = bronzeTexture();

  const MAT = {
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1 }),
    rock: new THREE.MeshStandardMaterial({ map: texStone, color: 0x9b9488, roughness: 1 }),
    grass: new THREE.MeshStandardMaterial({ color: 0x6e7a4a, roughness: 1, side: THREE.DoubleSide }),

    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.95 }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStoneDark, roughness: 0.98 }),
    sand: new THREE.MeshStandardMaterial({ map: texSand, roughness: 1 }),
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.88, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),

    clay: new THREE.MeshStandardMaterial({ map: texClay, roughness: 1 }),
    clayDark: new THREE.MeshStandardMaterial({ map: texClayDark, roughness: 1, side: THREE.DoubleSide }),
    furnace: new THREE.MeshStandardMaterial({
      map: texFurnace, roughness: 1, side: THREE.DoubleSide,
    }),
    furnaceInner: new THREE.MeshStandardMaterial({
      color: 0x2b2118, roughness: 1, side: THREE.DoubleSide,
    }),
    mold: new THREE.MeshStandardMaterial({
      map: texMold, roughness: 1, side: THREE.DoubleSide,
    }),
    core: new THREE.MeshStandardMaterial({
      map: texClayDark, color: 0x9a7f62, roughness: 1, side: THREE.DoubleSide,
    }),
    basin: new THREE.MeshStandardMaterial({
      map: texMold, roughness: 1, side: THREE.DoubleSide,
    }),

    copper: new THREE.MeshStandardMaterial({ color: 0xb87333, roughness: 0.38, metalness: 0.75 }),
    tin: new THREE.MeshStandardMaterial({ color: 0xc3c6cb, roughness: 0.25, metalness: 0.88 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.5, metalness: 0.7 }),
    bronze: new THREE.MeshStandardMaterial({
      map: texBronze, color: 0xffffff, roughness: 0.34, metalness: 0.78,
      side: THREE.DoubleSide,
    }),
    scrap: new THREE.MeshStandardMaterial({
      color: 0x5e4a32, roughness: 0.85, metalness: 0.45,
    }),
    charcoal: new THREE.MeshStandardMaterial({ color: 0x231d18, roughness: 1 }),
    ember: new THREE.MeshBasicMaterial({ color: 0xff7a2a }),
    molten: new THREE.MeshBasicMaterial({ color: 0xff7a2a, toneMapped: false }),
    flow: new THREE.MeshBasicMaterial({
      color: 0xff7a1a, transparent: true, opacity: 0.92, depthWrite: false,
      toneMapped: false,
    }),
    fire: new THREE.MeshBasicMaterial({
      color: 0xff7a2a, transparent: true, opacity: 0.84, depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    smoke: new THREE.MeshBasicMaterial({
      color: 0x6f6a62, transparent: true, opacity: 0.12, depthWrite: false,
    }),
    crack: new THREE.MeshBasicMaterial({ color: 0x1b1209 }),
    hotspot: new THREE.MeshBasicMaterial({
      color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false,
    }),
  };
  MAT.spark = new THREE.PointsMaterial({
    color: 0xffb04a, size: 0.07, sizeAttenuation: true, transparent: true,
    opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  MAT.pourPoints = new THREE.PointsMaterial({
    color: 0xffb347, size: 0.05, sizeAttenuation: true, transparent: true,
    opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending,
  });

  const clipMats = [];
  const reg = (m) => { if (m && !clipMats.includes(m)) clipMats.push(m); return m; };
  // 剖切只切炉、范、槽这些“内部有东西”的部件；成品钟、木架、料堆与展示品保留完整。
  for (const k of [
    'stone', 'stoneDark', 'sand', 'clay', 'clayDark',
    'furnace', 'furnaceInner', 'mold', 'core', 'basin',
    'charcoal', 'ember', 'molten', 'flow',
  ]) reg(MAT[k]);

  /* ================= 地面与远景 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(44, 30), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  root.add(ground);

  {
    const rnd = seeded(715);
    const rockGeo = new THREE.IcosahedronGeometry(0.18, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, MAT.rock, 34);
    const grassGeo = new THREE.ConeGeometry(0.045, 0.28, 4);
    const grass = new THREE.InstancedMesh(grassGeo, MAT.grass, 64);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const blocked = (x, z) => x > -6.5 && x < 6.0 && z > -2.9 && z < 2.9;
    for (let i = 0; i < 34; i++) {
      let x, z;
      do { x = -10 + rnd() * 20; z = -5 + rnd() * 10; } while (blocked(x, z));
      const s = 0.35 + rnd() * 0.9;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3); q.setFromEuler(e);
      v.set(x, s * 0.06, z); sc.set(s, s * (0.45 + rnd() * 0.5), s);
      m4.compose(v, q, sc); rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    rocks.castShadow = true; rocks.receiveShadow = true;
    root.add(rocks);
    for (let i = 0; i < 64; i++) {
      let x, z;
      do { x = -10 + rnd() * 20; z = -5 + rnd() * 10; } while (blocked(x, z));
      m4.makeTranslation(x, 0.13, z);
      grass.setMatrixAt(i, m4);
    }
    grass.instanceMatrix.needsUpdate = true;
    root.add(grass);
  }

  /* ================= 铜锡料 ================= */

  {
    const pallet = new THREE.Mesh(box(1.2, 0.12, 0.9), MAT.woodDark);
    pallet.position.set(L.alloy.x, 0.06, L.alloy.z);
    pallet.castShadow = true; pallet.receiveShadow = true;
    root.add(pallet);

    const ingotGeo = box(0.36, 0.12, 0.16);
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(ingotGeo, MAT.copper);
      m.position.set(L.alloy.x, 0.18, L.alloy.z - 0.19 + i * 0.19);
      m.castShadow = true; m.receiveShadow = true;
      root.add(m);
    }
    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(ingotGeo, MAT.copper);
      m.position.set(L.alloy.x + 0.04, 0.30, L.alloy.z - 0.095 + i * 0.19);
      m.rotation.y = 0.06;
      m.castShadow = true; m.receiveShadow = true;
      root.add(m);
    }
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(box(0.26, 0.10, 0.14), MAT.tin);
      m.position.set(L.alloy.x + 0.55 + (i % 2) * 0.05, 0.17 + Math.floor(i / 2) * 0.10, L.alloy.z - 0.16 + i * 0.16);
      m.rotation.y = -0.12;
      m.castShadow = true; m.receiveShadow = true;
      root.add(m);
    }
  }

  /* ================= 木炭与风箱 ================= */

  const bellows = L.bellows;
  let rodBaseX = 0;
  let rodGroup = null;
  {
    const body = new THREE.Mesh(box(bellows.w, bellows.h, bellows.d), MAT.wood);
    body.position.set(bellows.x, bellows.h / 2, bellows.z);
    body.castShadow = true; body.receiveShadow = true;
    root.add(body);
    const lid = new THREE.Mesh(box(bellows.w * 0.92, 0.035, bellows.d * 0.9), MAT.woodDark);
    lid.position.set(bellows.x, bellows.h + 0.02, bellows.z);
    root.add(lid);

    rodBaseX = bellows.x - bellows.w / 2 - 0.25;
    rodGroup = new THREE.Group();
    rodGroup.position.set(rodBaseX, bellows.h / 2 + 0.06, bellows.z);
    const rod = new THREE.Mesh(cyl(0.028, 0.028, 0.52, 8), MAT.woodDark);
    rod.rotation.z = Math.PI / 2;
    rod.castShadow = true;
    rodGroup.add(rod);
    const handle = new THREE.Mesh(cyl(0.028, 0.028, 0.26, 8), MAT.woodDark);
    handle.position.set(-0.27, 0.10, 0);
    handle.castShadow = true;
    rodGroup.add(handle);
    root.add(rodGroup);

    // 从风箱到炉膛的风管
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(bellows.x + 0.26, 0.20, bellows.z),
      new THREE.Vector3(bellows.x + 0.55, 0.26, bellows.z - 0.28),
      new THREE.Vector3(F.x - F.rBottom - 0.10, 0.34, F.z + 0.18),
    ]);
    const pipe = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.035, 6, false), MAT.clayDark);
    pipe.castShadow = true;
    root.add(pipe);
  }

  {
    const rnd = seeded(831);
    const chunkGeo = cyl(0.05, 0.065, 0.15, 6);
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(chunkGeo, MAT.charcoal);
      m.rotation.set((rnd() - 0.5) * 1.4, rnd() * 3, (rnd() - 0.5) * 1.4);
      m.position.set(
        L.charcoal.x + (rnd() - 0.5) * 0.55,
        0.10 + rnd() * 0.12,
        L.charcoal.z + (rnd() - 0.5) * 0.45,
      );
      m.castShadow = true;
      root.add(m);
    }
    // 几块红炭
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.045, 0), MAT.ember);
      m.position.set(
        L.charcoal.x + (rnd() - 0.5) * 0.45,
        0.09 + rnd() * 0.05,
        L.charcoal.z + (rnd() - 0.5) * 0.35,
      );
      root.add(m);
    }
  }

  /* ================= 熔炉 ================= */

  const furnaceRadiusAt = (y) => {
    const t = clamp((y - F.platformH) / F.bodyH, 0, 1);
    return lerp(F.rBottom, F.rTop, t);
  };

  {
    const platform = new THREE.Mesh(box(F.platformW, F.platformH, F.platformD), MAT.stone);
    platform.position.set(F.x, F.platformH / 2, F.z);
    platform.castShadow = true; platform.receiveShadow = true;
    root.add(platform);

    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(F.rTop, F.rBottom, F.bodyH, 36, 1, true),
      MAT.furnace,
    );
    body.position.set(F.x, F.platformH + F.bodyH / 2, F.z);
    body.castShadow = true; body.receiveShadow = true;
    root.add(body);

    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(F.rTop - 0.075, F.rBottom - 0.075, F.bodyH - 0.02, 36, 1, true),
      MAT.furnaceInner,
    );
    inner.position.set(F.x, F.platformH + F.bodyH / 2, F.z);
    root.add(inner);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(F.rTop, 0.055, 8, 40), MAT.stoneDark);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(F.x, F.platformH + F.bodyH, F.z);
    rim.castShadow = true;
    root.add(rim);

    // 火门：黑口 + 泥拱
    const frontZ = F.z + furnaceRadiusAt(F.fireY);
    const mouth = new THREE.Mesh(box(0.32, 0.28, 0.06), MAT.furnaceInner);
    mouth.position.set(F.x, F.fireY, frontZ + 0.005);
    root.add(mouth);
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(0.17, 0.035, 6, 16, Math.PI),
      MAT.stoneDark,
    );
    arch.position.set(F.x, F.fireY - 0.02, frontZ + 0.035);
    root.add(arch);

    // 炉顶看得见的坩埚 / 熔池
    const cruH = 0.26;
    const cruTop = F.platformH + F.bodyH + 0.02;
    const cru = new THREE.Mesh(
      new THREE.CylinderGeometry(0.30, 0.25, cruH, 28, 1, true),
      MAT.clayDark,
    );
    cru.position.set(F.x, cruTop - cruH / 2, F.z);
    cru.castShadow = true;
    root.add(cru);
    const cruRim = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.02, 6, 28), MAT.clay);
    cruRim.rotation.x = Math.PI / 2;
    cruRim.position.set(F.x, cruTop, F.z);
    root.add(cruRim);
    const meltDisk = new THREE.Mesh(cyl(0.255, 0.255, 0.035, 28), MAT.molten);
    meltDisk.position.set(F.x, cruTop - 0.035, F.z);
    root.add(meltDisk);

    // 出铜嘴，接泥槽
    const spout = new THREE.Mesh(box(0.14, 0.09, 0.16), MAT.clayDark);
    spout.position.set(F.x + furnaceRadiusAt(F.spoutY) + 0.04, F.spoutY, F.z + 0.01);
    spout.castShadow = true;
    root.add(spout);
  }

  /* ================= 泥范（外范两半 + 内范） ================= */

  const mr = M.mouthR;
  const mh = M.bodyH;
  const moldProfile = MOLD_SHELL_RAW.map(([r, y]) => [r * (mr / 0.42), y * (mh / 0.82)]);
  const coreProfile = CORE_RAW.map(([r, y]) => [r * (mr / 0.42), y * (mh / 0.82)]);
  const moldHalfGeoA = lathe(moldProfile, 32, 0, Math.PI);
  const moldHalfGeoB = lathe(moldProfile, 32, Math.PI, Math.PI);
  const coreGeo = lathe(coreProfile, 30);

  const moldGroup = new THREE.Group();
  moldGroup.position.set(M.x, M.baseH, M.z);
  root.add(moldGroup);

  const moldBase = new THREE.Mesh(box(M.baseW, M.baseH, M.baseW), MAT.sand);
  moldBase.position.set(M.x, M.baseH / 2, M.z);
  moldBase.castShadow = true; moldBase.receiveShadow = true;
  root.add(moldBase);

  let moldHalfA = null;
  let moldHalfB = null;
  {
    moldHalfA = new THREE.Mesh(moldHalfGeoA, MAT.mold);
    moldHalfA.position.x = 0.008;
    moldHalfA.castShadow = true; moldHalfA.receiveShadow = true;
    moldGroup.add(moldHalfA);

    moldHalfB = new THREE.Mesh(moldHalfGeoB, MAT.mold);
    moldHalfB.position.x = -0.008;
    moldHalfB.castShadow = true; moldHalfB.receiveShadow = true;
    moldGroup.add(moldHalfB);

    const core = new THREE.Mesh(coreGeo, MAT.core);
    core.castShadow = true; core.receiveShadow = true;
    moldGroup.add(core);

    const basinH = 0.14;
    const basinBottom = mh;
    const funnel = new THREE.Mesh(
      new THREE.CylinderGeometry(mr * 0.66, mr * 0.46, basinH, 28, 1, true),
      MAT.basin,
    );
    funnel.position.set(0, basinBottom + basinH / 2, 0);
    funnel.castShadow = true; funnel.receiveShadow = true;
    moldGroup.add(funnel);

    const funnelRim = new THREE.Mesh(
      new THREE.TorusGeometry(mr * 0.66, 0.022, 6, 30),
      MAT.mold,
    );
    funnelRim.rotation.x = Math.PI / 2;
    funnelRim.position.set(0, basinBottom + basinH, 0);
    moldGroup.add(funnelRim);

    const sprue = new THREE.Mesh(
      new THREE.CylinderGeometry(mr * 0.40, mr * 0.40, 0.02, 24),
      MAT.furnaceInner,
    );
    sprue.position.set(0, basinBottom + 0.005, 0);
    moldGroup.add(sprue);
  }

  // 旁边展示的「外范两半 + 内范」：一半露腔，一半露背
  {
    const D = M.display;
    const g = new THREE.Group();
    g.position.set(D.x, 0.1, D.z);
    g.scale.setScalar(D.scale);
    root.add(g);

    const halfA = new THREE.Mesh(moldHalfGeoA, MAT.mold);
    halfA.position.set(-0.34, 0, 0);
    halfA.rotation.y = Math.PI / 2;
    halfA.castShadow = true; halfA.receiveShadow = true;
    g.add(halfA);

    const halfB = new THREE.Mesh(moldHalfGeoA, MAT.mold);
    halfB.position.set(0.34, 0, 0);
    halfB.rotation.y = -Math.PI / 2;
    halfB.castShadow = true; halfB.receiveShadow = true;
    g.add(halfB);

    const core = new THREE.Mesh(coreGeo, MAT.core);
    core.position.set(0.0, 0, 0.62);
    core.castShadow = true; core.receiveShadow = true;
    g.add(core);
  }

  /* ================= 泥槽（浇道）与铜液 ================= */

  const ch = L.channel;
  const chMidX = (ch.x0 + ch.x1) / 2;
  const chMidY = (ch.y0 + ch.y1) / 2;
  const chDx = ch.x1 - ch.x0;
  const chDy = ch.y1 - ch.y0;
  const chLen = Math.hypot(chDx, chDy);
  const chAngle = Math.atan2(chDy, chDx);

  const channelGroup = new THREE.Group();
  channelGroup.position.set(chMidX, chMidY, ch.z);
  channelGroup.rotation.z = chAngle;
  root.add(channelGroup);

  let flowMesh = null;
  let streamMesh = null;
  {
    const bottom = new THREE.Mesh(box(chLen, 0.025, ch.w), MAT.clayDark);
    bottom.position.y = 0.0125;
    bottom.castShadow = true; bottom.receiveShadow = true;
    channelGroup.add(bottom);
    for (const sz of [-1, 1]) {
      const rail = new THREE.Mesh(box(chLen, ch.railH, 0.026), MAT.clay);
      rail.position.set(0, ch.railH / 2, sz * (ch.w / 2 - 0.013));
      rail.castShadow = true; rail.receiveShadow = true;
      channelGroup.add(rail);
    }
    flowMesh = new THREE.Mesh(box(chLen * 0.96, 0.014, ch.w * 0.68), MAT.flow);
    flowMesh.name = 'channelFlow';
    flowMesh.position.y = 0.044;
    flowMesh.visible = false;
    channelGroup.add(flowMesh);

    streamMesh = new THREE.Mesh(cyl(0.035, 0.045, 0.14, 10), MAT.flow);
    streamMesh.position.set(ch.x1, ch.y1 - 0.03, ch.z);
    streamMesh.name = 'pourStream';
    streamMesh.visible = false;
    root.add(streamMesh);
  }

  /* ================= 成钟与校音 ================= */

  // 钟体框架
  {
    const beamY = B.frame.beamY;
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(box(0.10, beamY, 0.10), MAT.wood);
      post.position.set(B.x + sx * B.frame.halfSpan, beamY / 2, B.z);
      post.castShadow = true; post.receiveShadow = true;
      root.add(post);
    }
    const beam = new THREE.Mesh(box(B.frame.halfSpan * 2 + 0.22, 0.12, 0.12), MAT.woodDark);
    beam.position.set(B.x, beamY, B.z);
    beam.castShadow = true; beam.receiveShadow = true;
    root.add(beam);
    const tie = new THREE.Mesh(box(B.frame.halfSpan * 2 + 0.35, 0.10, 0.55), MAT.woodDark);
    tie.position.set(B.x, 0.05, B.z);
    tie.castShadow = true; tie.receiveShadow = true;
    root.add(tie);
  }

  const bellProfile = BELL_RAW.map(([r, y]) => [
    r * (B.mouthR / 0.36),
    y * (B.bodyH / 0.72),
  ]);
  const bellGroup = new THREE.Group();
  bellGroup.position.set(B.x, B.hangTopY, B.z);
  root.add(bellGroup);

  let crackGroup = null;
  {
    const bellBody = new THREE.Mesh(lathe(bellProfile, 40), MAT.bronze);
    bellBody.castShadow = true; bellBody.receiveShadow = true;
    bellGroup.add(bellBody);

    const bellRim = new THREE.Mesh(
      new THREE.TorusGeometry(B.mouthR, 0.018, 6, 40),
      MAT.bronze,
    );
    bellRim.rotation.x = Math.PI / 2;
    bellRim.position.y = -B.bodyH;
    bellGroup.add(bellRim);

    // 蒲牢（简化为一竖环）
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 6, 20), MAT.bronze);
    loop.position.y = 0.085;
    loop.castShadow = true;
    bellGroup.add(loop);

    // 裂纹（失败时可见）
    crackGroup = new THREE.Group();
    const crackGeo = box(0.020, 0.15, 0.013);
    const c1 = new THREE.Mesh(crackGeo, MAT.crack);
    c1.position.set(0.02, -0.38, 0.285);
    c1.rotation.z = 0.42;
    const c2 = new THREE.Mesh(crackGeo, MAT.crack);
    c2.position.set(0.00, -0.53, 0.310);
    c2.rotation.z = -0.36;
    const c3 = new THREE.Mesh(crackGeo, MAT.crack);
    c3.position.set(0.035, -0.66, 0.325);
    c3.rotation.z = 0.30;
    crackGroup.add(c1, c2, c3);
    crackGroup.visible = false;
    bellGroup.add(crackGroup);
  }

  // 吊绳
  {
    const bellTop = B.hangTopY + 0.17;
    const ropeLen = Math.max(0.05, B.frame.beamY - bellTop);
    const rope = new THREE.Mesh(cyl(0.009, 0.009, ropeLen, 6), MAT.woodDark);
    rope.position.set(B.x, bellTop + ropeLen / 2, B.z);
    root.add(rope);
  }

  // 校音用的小案与槌
  {
    const S = L.strike;
    const top = new THREE.Mesh(box(0.58, 0.06, 0.42), MAT.wood);
    top.position.set(S.x, S.tableH, S.z);
    top.castShadow = true; top.receiveShadow = true;
    root.add(top);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(box(0.06, S.tableH, 0.06), MAT.woodDark);
        leg.position.set(S.x + sx * 0.22, S.tableH / 2, S.z + sz * 0.15);
        leg.castShadow = true;
        root.add(leg);
      }
    }
    const mallet = new THREE.Group();
    const handle = new THREE.Mesh(cyl(0.022, 0.026, 0.44, 8), MAT.woodDark);
    handle.rotation.z = 0.9;
    mallet.add(handle);
    const head = new THREE.Mesh(cyl(0.065, 0.065, 0.16, 12), MAT.wood);
    head.rotation.z = 0.9;
    head.position.set(0.12, 0.17, 0);
    mallet.add(head);
    mallet.position.set(S.x - 0.08, S.tableH + 0.18, S.z + 0.02);
    mallet.rotation.y = 0.25;
    mallet.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    root.add(mallet);
  }

  // 废钟料
  const scrapGroup = new THREE.Group();
  {
    const rnd = seeded(404);
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.10 + rnd() * 0.06, 0), MAT.scrap);
      m.position.set(
        L.scrap.x + (rnd() - 0.5) * 0.55,
        0.10 + rnd() * 0.15,
        L.scrap.z + (rnd() - 0.5) * 0.45,
      );
      m.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      m.castShadow = true; m.receiveShadow = true;
      scrapGroup.add(m);
    }
    scrapGroup.visible = false;
    root.add(scrapGroup);
  }

  // 校音声波环
  const ringData = [];
  {
    const ringGroup = new THREE.Group();
    ringGroup.position.set(B.x, L.soundRings.y, B.z);
    ringGroup.visible = false;
    root.add(ringGroup);
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffd27a, transparent: true, opacity: 0, depthWrite: false,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(L.soundRings.r * (0.86 + i * 0.22), 0.006, 5, 44),
        mat,
      );
      ring.rotation.x = Math.PI / 2;
      ringGroup.add(ring);
      ringData.push({ mesh: ring, mat, phase: i / 3 });
    }
    ringGroup.userData.isRingGroup = true;
    ringGroup.name = 'soundRings';
    root.add(ringGroup);
  }

  /* ================= 火、烟、火星 ================= */

  const fireGroup = new THREE.Group();
  root.add(fireGroup);
  const fireFlames = [];
  const fireFrontZ = F.z + furnaceRadiusAt(F.fireY);
  {
    const flameGeo = new THREE.ConeGeometry(0.065, 0.28, 6);
    const rnd = seeded(1637);
    for (let i = 0; i < 14; i++) {
      const f = new THREE.Mesh(flameGeo, MAT.fire);
      const gx = (i % 5) - 2;
      const gz = Math.floor(i / 5);
      const baseY = F.fireY - 0.05 + rnd() * 0.20;
      f.position.set(
        F.x + gx * 0.11 + (rnd() - 0.5) * 0.05,
        baseY,
        fireFrontZ + 0.05 + gz * 0.08 + (rnd() - 0.5) * 0.03,
      );
      f.userData.baseY = baseY;
      f.userData.phase = rnd() * TAU;
      fireGroup.add(f);
      fireFlames.push(f);
    }
  }

  const fireLight = new THREE.PointLight(0xff7c32, 1.2, 8, 2);
  fireLight.position.set(F.x, F.fireY, fireFrontZ + 0.6);
  root.add(fireLight);

  const crucibleLight = new THREE.PointLight(0xff5a1a, 0.8, 5, 2);
  crucibleLight.position.set(F.x, F.platformH + F.bodyH + 0.25, F.z);
  root.add(crucibleLight);

  const moldLight = new THREE.PointLight(0xff7a2a, 0.15, 4.5, 2);
  moldLight.position.set(M.x, M.basinTopY + 0.15, M.z + 0.15);
  root.add(moldLight);

  const smoke = [];
  {
    const sGeo = new THREE.SphereGeometry(0.17, 10, 8);
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(sGeo, MAT.smoke);
      m.position.set(F.x, F.platformH + F.bodyH + 0.3 + i * 0.16, F.z);
      m.userData.phase = i / 9;
      root.add(m);
      smoke.push(m);
    }
  }

  const SPARK_N = 38;
  const sparkGeo = new THREE.BufferGeometry();
  const sparkPos = new Float32Array(SPARK_N * 3);
  const sparkSeed = [];
  {
    const rnd = seeded(77);
    for (let i = 0; i < SPARK_N; i++) {
      sparkSeed.push({
        phase: rnd(),
        x: (rnd() - 0.5) * 0.48,
        z: (rnd() - 0.5) * 0.20,
        speed: 0.5 + rnd() * 0.7,
      });
    }
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    const sparks = new THREE.Points(sparkGeo, MAT.spark);
    sparks.frustumCulled = false;
    root.add(sparks);
  }

  /* ================= 铜液流粒子 ================= */

  const POUR_N = 42;
  const pourGeo = new THREE.BufferGeometry();
  const pourPos = new Float32Array(POUR_N * 3);
  const pourSeed = [];
  {
    const rnd = seeded(814);
    for (let i = 0; i < POUR_N; i++) {
      pourSeed.push({
        phase: rnd(),
        jx: (rnd() - 0.5) * 0.10,
        jz: (rnd() - 0.5) * 0.06,
        speed: 0.35 + rnd() * 0.35,
      });
    }
    pourGeo.setAttribute('position', new THREE.BufferAttribute(pourPos, 3));
    const pp = new THREE.Points(pourGeo, MAT.pourPoints);
    pp.frustumCulled = false;
    pp.visible = false;
    pp.name = 'pourPoints';
    root.add(pp);
  }
  const pourPoints = root.getObjectByName('pourPoints');
  const ringGroup = root.getObjectByName('soundRings');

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
  addHotspot('alloy', L.alloy.x, 0.76, L.alloy.z);
  addHotspot('fuel', L.bellows.x, L.bellows.h + 0.26, L.bellows.z);
  addHotspot('furnace', F.x, F.platformH + F.bodyH + 0.22, F.z);
  addHotspot('mold', M.x, M.basinTopY + 0.18, M.z);
  addHotspot('pour', (ch.x0 + ch.x1) / 2, (ch.y0 + ch.y1) / 2 + 0.26, ch.z);
  addHotspot('bell', B.x, 1.08, B.z);
  addHotspot('tune', L.strike.x, L.strike.tableH + 0.42, L.strike.z);

  /* ================= 剖切 ================= */

  // 沿 Z 切：法向 (0,0,−1)，常数 = 切面 z；保留 z ≤ 切面 的后半边。
  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.25);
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
    const fireOn = !!sim.p.fire && !!d.combustionOn;

    // 火焰
    fireGroup.visible = fireOn;
    if (fireOn) {
      for (const f of fireFlames) {
        const k = 0.72 + 0.34 * Math.abs(Math.sin(time * 5.8 + f.userData.phase));
        f.scale.y = k;
        f.position.y = f.userData.baseY + 0.03 * Math.sin(time * 7.2 + f.userData.phase);
      }
    }
    fireLight.intensity = fireOn ? 1.05 + 0.35 * Math.sin(time * 8.0) : 0;

    // 坩埚里的铜液
    const glow = fireOn
      ? clamp((d.furnaceT - (d.meltPoint - 200)) / 500, 0, 1)
      : 0;
    MAT.molten.color.setRGB(
      0.30 + 0.65 * glow, 0.14 + 0.31 * glow, 0.06 + 0.06 * glow,
      THREE.SRGBColorSpace,
    );
    crucibleLight.intensity = fireOn ? 0.35 + 1.25 * glow : 0;

    // 烟
    const smokeOn = fireOn && d.combustionOn && d.furnaceT > 120;
    for (const m of smoke) {
      m.visible = smokeOn;
      if (!smokeOn) continue;
      const t = (time * 0.13 + m.userData.phase) % 1;
      m.position.set(
        F.x + Math.sin(t * 6 + m.userData.phase * 20) * 0.24,
        F.platformH + F.bodyH + 0.26 + t * 1.85,
        F.z + Math.cos(t * 5 + m.userData.phase * 14) * 0.18,
      );
      const s = 0.55 + t * 1.2;
      m.scale.set(s, s, s);
    }
    MAT.smoke.opacity = 0.055 + 0.16 * clamp((d.furnaceT - 100) / 1400, 0, 1);

    // 火星
    const sparkAttr = sparkGeo.getAttribute('position');
    if (fireOn) {
      for (let i = 0; i < SPARK_N; i++) {
        const s = sparkSeed[i];
        const t = (time * s.speed + s.phase) % 1;
        sparkPos[i * 3] = F.x + s.x + Math.sin(t * 9 + s.phase * 30) * 0.05;
        sparkPos[i * 3 + 1] = F.fireY - 0.05 + t * 1.25;
        sparkPos[i * 3 + 2] = fireFrontZ + 0.10 + s.z;
      }
      sparkAttr.needsUpdate = true;
    }
    MAT.spark.opacity = fireOn ? 0.9 : 0;

    // 泥范开合：浇注与冷却时合范
    const closed = !!d.melted && (d.phaseName === 'pour' || d.phaseName === 'cool');
    const gap = closed ? 0.008 : 0.038;
    moldHalfA.position.x = gap;
    moldHalfB.position.x = -gap;

    // 浇注：泥槽内的铜液、入范流、粒子
    const pouring = fireOn && !!d.melted && d.phaseName === 'pour' && !!d.continuous;
    flowMesh.visible = pouring;
    streamMesh.visible = pouring;
    if (pourPoints) pourPoints.visible = pouring;
    if (pouring) {
      for (let i = 0; i < POUR_N; i++) {
        const s = pourSeed[i];
        const t = (time * s.speed + s.phase) % 1;
        if (t < 0.82) {
          const u = t / 0.82;
          pourPos[i * 3] = lerp(ch.x0, ch.x1, u) + s.jx * 0.5;
          pourPos[i * 3 + 1] = lerp(ch.y0, ch.y1, u) + 0.045;
          pourPos[i * 3 + 2] = ch.z + s.jz;
        } else {
          const u = (t - 0.82) / 0.18;
          pourPos[i * 3] = ch.x1 + s.jx * 0.35;
          pourPos[i * 3 + 1] = ch.y1 - u * 0.12;
          pourPos[i * 3 + 2] = ch.z + s.jz * 0.45;
        }
      }
      pourGeo.getAttribute('position').needsUpdate = true;
      MAT.flow.opacity = 0.74 + 0.22 * Math.abs(Math.sin(time * 8.5));
    }

    // 范顶的红光：浇注时最亮，冷却时渐暗
    let coolProg = 0;
    if (d.phaseName === 'cool' && d.melted) {
      const start = d.heatShare + d.pourShare;
      coolProg = clamp((d.phase - start) / Math.max(d.coolShare, 1e-6), 0, 1);
    }
    let moldGlow = 0;
    if (d.melted) {
      if (d.phaseName === 'pour') moldGlow = 1.0;
      else if (d.phaseName === 'cool') moldGlow = 0.7 * (1 - coolProg) + 0.08;
      else moldGlow = 0.20;
    }
    moldLight.intensity = 1.4 * moldGlow;

    // 成钟：按成品率显示成功/报废
    const showBell = !!d.melted && d.yieldRate > 0.05;
    bellGroup.visible = showBell;
    scrapGroup.visible = !d.melted || d.yieldRate < 0.15;
    if (showBell) {
      const shrinkScale = 1 - d.shrink / 100;
      bellGroup.scale.setScalar(shrinkScale);
      const q = clamp((d.yieldRate - 0.15) / 0.65, 0, 1);
      const tint = 0.40 + 0.60 * q;
      MAT.bronze.color.setRGB(tint, tint * 0.97, tint * 0.90, THREE.SRGBColorSpace);
      crackGroup.visible = d.yieldRate < 0.60;
    }

    // 校音声波
    const ringOn = !!d.phaseName && d.phaseName === 'cool' && !!d.melted &&
      d.yieldRate > 0.60 && d.tone > 0.60;
    if (ringGroup) ringGroup.visible = ringOn;
    if (ringOn) {
      for (const r of ringData) {
        const t = (time * 0.55 + r.phase) % 1;
        const s = 0.85 + t * 0.60;
        r.mesh.scale.set(s, s, s);
        r.mat.opacity = (1 - t) * 0.22 * clamp(d.tone, 0, 1);
      }
    } else {
      for (const r of ringData) r.mat.opacity = 0;
    }

    // 风箱杆
    if (rodGroup) {
      rodGroup.position.x = rodBaseX + (fireOn ? 0.045 * Math.sin(time * 4.2) : 0);
    }
  }

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam(id) {
      if (id === 'fire') fireGroup.visible = !!sim.p.fire;
    },
  };
}
