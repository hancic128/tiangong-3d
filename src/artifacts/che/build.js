/**
 * 车（《天工开物·舟车第九 · 车》）三维场景
 *
 * 坐标约定：
 *   · 车头 / 行进方向为 +X，轮轴沿 Z，Y 向上。
 *   · 车轮半径 R 来自 sim.p.R；车厢底板在轴心上方 0.40 m。
 *   · 两轮车：两轮在 Z = ±轮距/2，轴在 y = R；车厢、辕、衡、货袋都在车上。
 *   · 牛 / 骡马在 +X 前方，车辕伸到牲畜肩侧；卸车时牲畜隐藏、支木出现。
 *   · 剖切面用世界 Z = 0（车的纵中剖面），相机在 +Z，切掉近侧，
 *     露出轴、毂、车厢与箱内货物。
 *
 * 几何来源：
 *   · 毂长一尺五寸、三十辐、四轮大车五十石等为原文（A）；轴距、轮径、
 *     车厢、牛马、支木等处为 E 级复原（见 data.js）。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  makeCanvas, woodTexture, groundTexture, box, cyl,
} from '../../engine/three-kit.js';

/** 土路贴图：两条车辙沿 U 方向，随 theta 滚动。 */
function roadTexture() {
  const c = makeCanvas(512);
  const g = c.getContext('2d');
  g.fillStyle = '#7a6e5c';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 12000; i++) {
    const v = 95 + Math.random() * 70;
    g.fillStyle = `rgb(${v},${v - 7},${v - 19})`;
    g.globalAlpha = 0.10 + Math.random() * 0.20;
    g.beginPath();
    g.arc(Math.random() * 512, Math.random() * 512, Math.random() * 2.6, 0, Math.PI * 2);
    g.fill();
  }
  // 两条车辙（v ≈ 0.30 / 0.70，对应轮距 1.35 m、路宽 3.4 m）
  for (const v of [0.30, 0.70]) {
    const y = v * 512;
    for (let k = -18; k <= 18; k += 3) {
      g.globalAlpha = 0.16 - Math.abs(k) * 0.004;
      g.fillStyle = '#3e3528';
      g.fillRect(0, y + k, 512, 2);
    }
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(16, 1);          // 60 m 路长 / 16 = 3.75 m 一个循环
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 两点之间的木梁（box 长度沿 +Z，用 lookAt 对准）。 */
function beamBetween(a, b, w, h, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(box(w, h, Math.max(0.01, len)), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.lookAt(b);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const texWood = woodTexture('#7a5634', '#4a3018');
  const texWoodDark = woodTexture('#4a3522', '#2c1c0d');
  const texDeck = woodTexture('#a08156', '#705636');
  const texGround = groundTexture();
  const texRoad = roadTexture();

  const MAT = {
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    deck: new THREE.MeshStandardMaterial({ map: texDeck, roughness: 0.88, metalness: 0.02 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x34343a, roughness: 0.55, metalness: 0.72 }),
    cargo: new THREE.MeshStandardMaterial({ color: 0xd0ba82, roughness: 0.95 }),
    harness: new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.9 }),
    trace: new THREE.MeshStandardMaterial({ color: 0x8b7a58, roughness: 0.95 }),
    horse: new THREE.MeshStandardMaterial({ color: 0x8a5a36, roughness: 0.92 }),
    ox: new THREE.MeshStandardMaterial({ color: 0x5c4a3c, roughness: 0.95 }),
    horn: new THREE.MeshStandardMaterial({ color: 0xd8c9a8, roughness: 0.7 }),
    mane: new THREE.MeshStandardMaterial({ color: 0x2e1d12, roughness: 0.95 }),
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xbcae94, roughness: 1 }),
    road: new THREE.MeshStandardMaterial({ map: texRoad, roughness: 1 }),
    grass: new THREE.MeshStandardMaterial({ color: 0x6e7a4a, roughness: 1 }),
    rock: new THREE.MeshStandardMaterial({ color: 0x8b8880, roughness: 0.97 }),
    tree: new THREE.MeshStandardMaterial({ color: 0x5f7242, roughness: 1 }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x4a3522, roughness: 1 }),
  };

  /* ================= 剖切材料 ================= */
  const clipMats = [];
  const reg = (m) => { clipMats.push(m); return m; };
  for (const k of ['wood', 'woodDark', 'deck', 'iron', 'cargo']) reg(MAT[k]);

  /* ================= 地面、道路、坡 ================= */
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.03;
  ground.receiveShadow = true;
  root.add(ground);

  const road = new THREE.Mesh(new THREE.PlaneGeometry(60, 3.4), MAT.road);
  road.rotation.x = -Math.PI / 2;
  road.position.y = 0;
  road.receiveShadow = true;
  root.add(road);

  const slope = new THREE.Group();
  root.add(slope);

  // 短坡道：坡度 > 0 时出现，随车轮一起倾斜（仅作视觉，受力由 sim 计算）。
  const ramp = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.4), MAT.road);
  ramp.rotation.x = -Math.PI / 2;
  ramp.position.set(2.0, 0.006, 0);
  ramp.receiveShadow = true;
  ramp.visible = false;
  slope.add(ramp);

  /* ================= 草、石、树（静态） ================= */
  {
    const rnd = seeded(20261230);
    const grassGeo = new THREE.ConeGeometry(0.035, 0.42, 4);
    const grass = new THREE.InstancedMesh(grassGeo, MAT.grass, 80);
    const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion();
    const e = new THREE.Euler(); const v = new THREE.Vector3(); const sc = new THREE.Vector3();
    for (let i = 0; i < 80; i++) {
      const x = -18 + rnd() * 36;
      const side = rnd() > 0.5 ? 1 : -1;
      const z = side * (1.85 + rnd() * 5.5);
      e.set(0, rnd() * 3, 0.06 * (rnd() - 0.5)); q.setFromEuler(e);
      v.set(x, 0.18 + rnd() * 0.12, z);
      sc.set(0.8 + rnd() * 0.6, 0.7 + rnd() * 0.9, 0.8 + rnd() * 0.6);
      m4.compose(v, q, sc); grass.setMatrixAt(i, m4);
    }
    grass.instanceMatrix.needsUpdate = true;
    root.add(grass);

    const rockGeo = new THREE.IcosahedronGeometry(0.18, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, MAT.rock, 26);
    for (let i = 0; i < 26; i++) {
      const x = -16 + rnd() * 32;
      const side = rnd() > 0.5 ? 1 : -1;
      const z = side * (2.0 + rnd() * 4.5);
      const s = 0.35 + rnd() * 1.0;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3); q.setFromEuler(e);
      v.set(x, 0.05 + s * 0.08, z);
      sc.set(s, s * (0.5 + rnd() * 0.5), s);
      m4.compose(v, q, sc); rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    rocks.castShadow = true; rocks.receiveShadow = true;
    root.add(rocks);

    const trees = [[-12, -5.5, 1.05], [-9.5, 6.2, 0.9], [9.5, -6.0, 1.1], [13, 5.5, 0.95]];
    for (const [x, z, s] of trees) {
      const trunk = new THREE.Mesh(cyl(0.14 * s, 0.22 * s, 2.6 * s, 7), MAT.trunk);
      trunk.position.set(x, 1.3 * s, z);
      trunk.castShadow = true;
      root.add(trunk);
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.35 * s, 1), MAT.tree);
      crown.position.set(x, 3.0 * s, z);
      crown.scale.set(1.15, 0.85, 1.1);
      crown.castShadow = true;
      root.add(crown);
    }
  }

  /* ================= 动态组：车、牲畜 ================= */
  const cart = new THREE.Group();
  slope.add(cart);
  const hotspotCart = new THREE.Group();
  slope.add(hotspotCart);

  // 牲畜做两套，切换时只改 visible（不必重建几何）。
  const horse = new THREE.Group();
  const ox = new THREE.Group();
  slope.add(horse); slope.add(ox);

  let rig = {
    wheels: [], cargoMesh: null, cargoSlots: 0, prop: null,
    horse, ox,
  };

  function disposeGroup(g) {
    while (g.children.length) {
      const c = g.children.pop();
      c.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
      });
      if (c.parent) c.parent.remove(c);
    }
  }

  /* ---------------- 车轮 ---------------- */
  function makeWheel(R) {
    const g = new THREE.Group();
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(Math.max(0.08, R - 0.055), 0.055, 8, 36),
      MAT.woodDark,
    );
    rim.castShadow = true; rim.receiveShadow = true;
    g.add(rim);

    const hub = new THREE.Mesh(cyl(0.13, 0.13, 0.26, 12), MAT.woodDark);
    hub.rotation.x = Math.PI / 2;
    hub.castShadow = true;
    g.add(hub);

    for (const s of [-1, 1]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.017, 6, 16), MAT.iron);
      band.position.z = s * 0.10;
      g.add(band);
    }

    // 原文「辐计三十斤」，奎章阁本作「辐计三十根」；本模型按三十辐（C）。
    const n = CONST.original.spokeCount;
    const inner = 0.13;
    const outer = Math.max(inner + 0.12, R - 0.11);
    const len = outer - inner;
    const mid = (inner + outer) / 2;
    const spokeGeo = cyl(0.021, 0.028, len, 6);
    for (let i = 0; i < n; i++) {
      const sg = new THREE.Group();
      sg.rotation.z = (i / n) * Math.PI * 2;
      const m = new THREE.Mesh(spokeGeo, MAT.wood);
      m.position.y = mid;
      m.castShadow = true;
      sg.add(m);
      g.add(sg);
    }
    return g;
  }

  /* ---------------- 货物 ---------------- */
  function buildCargo(bedY) {
    const xs = [-0.70, -0.35, 0, 0.35, 0.70];
    const zs = [-0.30, 0, 0.30];
    const slots = [];
    for (let k = 0; k < 2; k++) {
      for (const z of zs) {
        for (const x of xs) slots.push([x, bedY + 0.10 + k * 0.16, z]);
      }
    }
    const geo = new THREE.SphereGeometry(0.5, 8, 6);
    const m = new THREE.InstancedMesh(geo, MAT.cargo, slots.length);
    const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion();
    const v = new THREE.Vector3(); const sc = new THREE.Vector3(0.42, 0.24, 0.30);
    slots.forEach((p, i) => {
      v.set(p[0], p[1], p[2]);
      m4.compose(v, q, sc);
      m.setMatrixAt(i, m4);
    });
    m.instanceMatrix.needsUpdate = true;
    m.count = 0;
    m.castShadow = true; m.receiveShadow = true;
    m.frustumCulled = false;
    cart.add(m);
    rig.cargoMesh = m;
    rig.cargoSlots = slots.length;
  }

  /* ---------------- 车 ---------------- */
  function buildCart() {
    disposeGroup(cart);
    rig.wheels = [];
    rig.cargoMesh = null;
    rig.cargoSlots = 0;
    rig.prop = null;
    const R = Math.max(0.3, Math.min(3, Number(sim.p.R) || 0.75));
    const track = CONST.cart.track;
    const bedY = R + CONST.cart.bedAboveAxle;

    // 两轮
    const wl = makeWheel(R);
    wl.position.set(0, R, -track / 2);
    cart.add(wl);
    const wr = makeWheel(R);
    wr.position.set(0, R, track / 2);
    cart.add(wr);
    rig.wheels = [wl, wr];

    // 轴
    const axle = new THREE.Mesh(cyl(0.055, 0.055, track + 0.22, 10), MAT.woodDark);
    axle.rotation.x = Math.PI / 2;
    axle.position.set(0, R, 0);
    axle.castShadow = true; axle.receiveShadow = true;
    cart.add(axle);

    // 轴上短柱起架直梁（原文「其上承载支架，皆从轴上穿斗而起」）
    const cross = new THREE.Mesh(box(0.16, 0.12, 1.0), MAT.woodDark);
    cross.position.set(0, R + 0.28, 0);
    cross.castShadow = true; cross.receiveShadow = true;
    cart.add(cross);
    for (const z of [-0.38, 0.38]) {
      const strut = new THREE.Mesh(box(0.10, 0.22, 0.08), MAT.woodDark);
      strut.position.set(0, R + 0.20, z);
      strut.castShadow = true;
      cart.add(strut);
    }

    // 车厢（底板 + 两侧板 + 前后板）
    const floor = new THREE.Mesh(box(2.0, 0.08, 1.15), MAT.deck);
    floor.position.set(0, bedY, 0);
    floor.castShadow = true; floor.receiveShadow = true;
    cart.add(floor);
    for (const s of [-1, 1]) {
      const side = new THREE.Mesh(box(2.0, 0.28, 0.06), MAT.wood);
      side.position.set(0, bedY + 0.20, s * 0.575);
      side.castShadow = true; side.receiveShadow = true;
      cart.add(side);
    }
    for (const x of [-1.0, 1.0]) {
      const end = new THREE.Mesh(box(0.06, 0.28, 1.15), MAT.wood);
      end.position.set(x, bedY + 0.20, 0);
      end.castShadow = true; end.receiveShadow = true;
      cart.add(end);
    }

    // 双辕：从车厢前缘伸到牲畜肩侧；辕高随轮半径变化。
    const shaftStartY = bedY + 0.12;
    const harnessY = 1.15;
    const shaftEndX = 3.35;
    for (const s of [-1, 1]) {
      const a = new THREE.Vector3(1.0, shaftStartY, s * 0.42);
      const b = new THREE.Vector3(shaftEndX, harnessY, s * 0.42);
      cart.add(beamBetween(a, b, 0.085, 0.11, MAT.woodDark));
    }
    // 衡（横木）
    const yoke = new THREE.Mesh(box(0.09, 0.10, 1.10), MAT.woodDark);
    yoke.position.set(shaftEndX, harnessY, 0);
    yoke.castShadow = true; yoke.receiveShadow = true;
    cart.add(yoke);

    // 货袋
    buildCargo(bedY);

    // 支木：脱马时支住车辕；套车时收起。
    const propX = 1.55;
    const t = (propX - 1.0) / (shaftEndX - 1.0);
    const propY = shaftStartY * (1 - t) + harnessY * t;
    const prop = new THREE.Group();
    const post = new THREE.Mesh(box(0.085, Math.max(0.2, propY), 0.085), MAT.woodDark);
    post.position.set(propX, Math.max(0.2, propY) / 2, 0);
    post.castShadow = true; post.receiveShadow = true;
    prop.add(post);
    const fork = new THREE.Mesh(box(0.28, 0.07, 0.10), MAT.woodDark);
    fork.position.set(propX, Math.max(0.2, propY), 0);
    fork.castShadow = true;
    prop.add(fork);
    prop.visible = !sim.p.hitch;
    cart.add(prop);
    rig.prop = prop;

    setHotspotPositions(R, propY);
  }

  /* ---------------- 牛 / 骡马 ---------------- */
  function makeLeg(hipY, rTop, rBot, x, z, darkMat) {
    const leg = new THREE.Group();
    leg.position.set(x, hipY, z);
    const shaftLen = Math.max(0.15, hipY - 0.06);
    const shaft = new THREE.Mesh(cyl(rTop, rBot, shaftLen, 6), darkMat);
    shaft.position.y = -shaftLen / 2;
    shaft.castShadow = true;
    leg.add(shaft);
    const hoof = new THREE.Mesh(box(0.11, 0.06, 0.13), MAT.mane);
    hoof.position.y = -hipY + 0.03;
    hoof.castShadow = true;
    leg.add(hoof);
    return leg;
  }

  function buildHorse() {
    const g = horse;
    const body = new THREE.Group();
    g.add(body);

    const torso = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), MAT.horse);
    torso.scale.set(0.62, 0.34, 0.30);
    torso.position.set(0, 1.0, 0);
    torso.castShadow = true; torso.receiveShadow = true;
    body.add(torso);

    const neck = new THREE.Mesh(cyl(0.16, 0.22, 0.65, 8), MAT.horse);
    neck.position.set(0.55, 1.20, 0);
    neck.rotation.z = -0.65;
    neck.castShadow = true;
    body.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), MAT.horse);
    head.scale.set(0.22, 0.18, 0.16);
    head.position.set(0.92, 1.42, 0);
    head.castShadow = true;
    body.add(head);

    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.16, 5), MAT.horse);
      ear.position.set(0.92, 1.60, s * 0.07);
      ear.rotation.z = -0.15;
      body.add(ear);
    }

    const mane = new THREE.Mesh(box(0.05, 0.48, 0.10), MAT.mane);
    mane.position.set(0.45, 1.35, 0);
    mane.rotation.z = -0.65;
    body.add(mane);

    const tail = new THREE.Mesh(cyl(0.035, 0.06, 0.55, 6), MAT.mane);
    tail.position.set(-0.66, 0.88, 0);
    tail.rotation.z = 0.25;
    tail.castShadow = true;
    body.add(tail);

    // 颈圈与挽绳
    const collar = new THREE.Mesh(cyl(0.23, 0.24, 0.10, 12), MAT.harness);
    collar.position.set(0.55, 1.20, 0);
    collar.rotation.z = -0.65;
    body.add(collar);

    for (const s of [-1, 1]) {
      const trace = new THREE.Mesh(box(0.025, 0.025, 0.70), MAT.trace);
      trace.position.set(0.35, 1.17, s * 0.40);
      trace.rotation.y = s * 0.28;
      body.add(trace);
    }

    const legs = [];
    const defs = [
      [0.38, 0.20, 0], [0.38, -0.20, Math.PI],
      [-0.38, 0.20, Math.PI], [-0.38, -0.20, 0],
    ];
    for (const [x, z, phase] of defs) {
      const leg = makeLeg(0.72, 0.05, 0.065, x, z, MAT.horse);
      leg.userData.phase = phase;
      legs.push(leg);
      g.add(leg);
    }

    g.userData = { legs, body, stride: 0.90, amp: 0.20, bob: 0.015 };
    g.position.set(3.0, 0, 0);
    g.visible = !!sim.p.animal;
  }

  function buildOx() {
    const g = ox;
    const body = new THREE.Group();
    g.add(body);

    const torso = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), MAT.ox);
    torso.scale.set(0.70, 0.38, 0.36);
    torso.position.set(0, 0.95, 0);
    torso.castShadow = true; torso.receiveShadow = true;
    body.add(torso);

    const hump = new THREE.Mesh(new THREE.SphereGeometry(0.20, 8, 6), MAT.ox);
    hump.position.set(0.25, 1.28, 0);
    hump.scale.set(0.9, 0.7, 1);
    body.add(hump);

    const neck = new THREE.Mesh(cyl(0.20, 0.26, 0.55, 8), MAT.ox);
    neck.position.set(0.55, 1.12, 0);
    neck.rotation.z = -0.50;
    neck.castShadow = true;
    body.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), MAT.ox);
    head.scale.set(0.24, 0.20, 0.18);
    head.position.set(0.88, 1.30, 0);
    head.castShadow = true;
    body.add(head);

    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.30, 6), MAT.horn);
      horn.position.set(0.90, 1.50, s * 0.12);
      horn.rotation.z = s * -0.35;
      horn.rotation.x = s * 0.15;
      body.add(horn);
    }

    const tail = new THREE.Mesh(cyl(0.035, 0.055, 0.50, 6), MAT.mane);
    tail.position.set(-0.72, 0.80, 0);
    tail.rotation.z = 0.25;
    tail.castShadow = true;
    body.add(tail);

    const collar = new THREE.Mesh(cyl(0.27, 0.28, 0.11, 12), MAT.harness);
    collar.position.set(0.55, 1.12, 0);
    collar.rotation.z = -0.50;
    body.add(collar);

    for (const s of [-1, 1]) {
      const trace = new THREE.Mesh(box(0.025, 0.025, 0.70), MAT.trace);
      trace.position.set(0.35, 1.10, s * 0.44);
      trace.rotation.y = s * 0.28;
      body.add(trace);
    }

    const legs = [];
    const defs = [
      [0.40, 0.24, 0], [0.40, -0.24, Math.PI],
      [-0.40, 0.24, Math.PI], [-0.40, -0.24, 0],
    ];
    for (const [x, z, phase] of defs) {
      const leg = makeLeg(0.66, 0.065, 0.085, x, z, MAT.ox);
      leg.userData.phase = phase;
      legs.push(leg);
      g.add(leg);
    }

    g.userData = { legs, body, stride: 0.72, amp: 0.16, bob: 0.012 };
    g.position.set(3.0, 0, 0);
    g.visible = !sim.p.animal;
  }

  /* ================= 热点 ================= */
  const hotspotGeo = new THREE.SphereGeometry(0.10, 14, 10);
  const hotspotMat = new THREE.MeshBasicMaterial({
    color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false,
  });
  const hotspots = [];
  const heat = {};
  function addHotspot(id, parent) {
    const m = new THREE.Mesh(hotspotGeo, hotspotMat);
    m.renderOrder = 999;
    m.userData.hotspot = id;
    parent.add(m);
    hotspots.push(m);
    heat[id] = m;
    return m;
  }
  for (const id of ['wheel', 'spoke', 'hub', 'axle', 'box', 'shaft', 'yoke', 'cargo', 'animal', 'prop']) {
    addHotspot(id, hotspotCart);
  }
  addHotspot('road', root).position.set(5.5, 0.12, -1.4);

  function setHotspotPositions(R, propY) {
    const track = CONST.cart.track;
    const bedY = R + CONST.cart.bedAboveAxle;
    const shaftStartY = bedY + 0.12;
    const harnessY = 1.15;
    const shaftX = 2.0;
    const shaftT = (shaftX - 1.0) / (3.35 - 1.0);
    const shaftY = shaftStartY * (1 - shaftT) + harnessY * shaftT;
    const set = (id, x, y, z) => { const h = heat[id]; if (h) h.position.set(x, y, z); };
    set('wheel', 0, R * 0.95, track / 2 + 0.22);
    set('spoke', 0.42, R + 0.20, track / 2 + 0.25);
    set('hub', 0, R, track / 2 + 0.33);
    set('axle', 0.0, R - 0.05, 0.0);
    set('box', 0.0, bedY + 0.55, 0.35);
    set('shaft', shaftX, shaftY + 0.04, 0.52);
    set('yoke', 3.35, harnessY + 0.10, 0.0);
    set('cargo', 0.0, bedY + 0.95, -0.25);
    set('animal', 3.0, 1.38, 0.0);
    set('prop', 1.55, Math.max(0.2, propY) * 0.5, 0.22);
  }

  /* ================= 初始化 ================= */
  buildHorse();
  buildOx();
  buildCart();

  /* ================= 剖切 ================= */
  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
  function setClipping(on, zPos) {
    clipPlane.constant = zPos;
    for (const m of clipMats) {
      m.clippingPlanes = on ? [clipPlane] : null;
      m.clipShadows = on;
      m.needsUpdate = true;
    }
  }

  /* ================= 每帧 ================= */
  function setCargoCount(d) {
    if (!rig.cargoMesh) return;
    const n = Math.max(0, Math.min(rig.cargoSlots, Math.round((sim.p.load || 0) / CONST.cart.bagShi)));
    rig.cargoMesh.count = n;
  }

  function update(dt, d) {
    const hitched = !!sim.p.hitch;

    // 坡度：整组（车 + 牲畜 + 坡道）绕 Z 倾起，车前方向上。
    slope.rotation.z = Math.atan(Math.max(0, Number(sim.p.slope) || 0) / 100);
    ramp.visible = (Number(sim.p.slope) || 0) > 0.005;

    // 车轮与地面：轮转 theta，路面贴图反向滚动。
    for (const w of rig.wheels) w.rotation.z = -sim.theta;
    if (MAT.road.map) {
      MAT.road.map.offset.x = ((sim.distance || 0) / CONST.visual.roadTile) % 1;
    }

    // 套车 / 卸车：牲畜隐藏、支木出现。
    rig.horse.visible = hitched && !!sim.p.animal;
    rig.ox.visible = hitched && !sim.p.animal;
    if (rig.prop) rig.prop.visible = !hitched;

    // 货袋数量（每袋 2 石，E）。
    setCargoCount(d);

    // 牛 / 马行走：由里程 sim.distance 驱动四条腿与身体起伏。
    const moving = hitched && sim.v > 0.05;
    for (const a of [rig.horse, rig.ox]) {
      if (!a || !a.userData) continue;
      const { legs, body, stride, amp, bob } = a.userData;
      const phase = moving ? ((sim.distance || 0) / stride) * Math.PI * 2 : 0;
      for (const leg of legs) {
        leg.rotation.z = moving ? Math.sin(phase + leg.userData.phase) * amp : 0;
      }
      if (body) body.position.y = moving ? Math.sin(phase * 2) * bob : 0;
    }
  }

  // 首次渲染前摆好车、牲畜与货袋。
  update(0, sim.derive());

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam(id) {
      if (id === 'R') buildCart();
      else if (id === 'load') setCargoCount();
    },
  };
}
