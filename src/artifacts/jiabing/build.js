/**
 * 佳兵（弓弩）三维场景
 *
 * 坐标：X 指向靶场，Y 向上，Z 为横向。弓在 XY 平面（竖弓），弩翼转到 XZ 平面（横弩）。
 * 箭沿 +X 飞行；弓心/箭线高度 = CONST.arrow.launchH。
 *
 * 距离是「示意压缩」：物理 x 乘 scene.xScale，物理高度相对发射点乘 scene.yScale。
 * 靶位（50 步 / 200 步）由 CONST.targets 与 scene.xScale 推出；靶面为了看得见而放大。
 * 这不是 1:1 的靶场，而是把「步」变成一眼能比较的标尺；真实数字在读数里。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import {
  woodTexture, stoneTexture, groundTexture, makeCanvas, box, cyl,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;
const S = CONST.scene;
const ARROW_Y = CONST.arrow.launchH;
const LANDING_Y = ARROW_Y + (0 - ARROW_Y) * S.yScale;
const TARGET_FIFTY_X = CONST.targets.fifty * S.xScale;
const TARGET_TWO_X = CONST.targets.twoHundred * S.xScale;

const toScene = (x, y) => new THREE.Vector3(x * S.xScale, ARROW_Y + (y - ARROW_Y) * S.yScale, 0);

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texBamboo = woodTexture('#b89a52', '#8a7038');
  const texStone = stoneTexture();
  const texGround = groundTexture();

  const clipMats = [];
  const reg = (m) => { clipMats.push(m); return m; };

  const MAT = {
    wood: reg(new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.86, metalness: 0.02 })),
    woodDark: reg(new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 })),
    bamboo: reg(new THREE.MeshStandardMaterial({ map: texBamboo, roughness: 0.8, metalness: 0.02 })),
    stone: reg(new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.94, metalness: 0 })),
    iron: reg(new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.55, metalness: 0.75 })),
    brass: reg(new THREE.MeshStandardMaterial({ color: 0xb08b3e, roughness: 0.42, metalness: 0.65 })),
    leather: reg(new THREE.MeshStandardMaterial({ color: 0x6b3f2a, roughness: 0.85 })),
    feather: reg(new THREE.MeshStandardMaterial({ color: 0xe8e1cf, roughness: 0.9, side: THREE.DoubleSide })),
    niter: reg(new THREE.MeshStandardMaterial({ color: 0xf1efe6, roughness: 0.92 })),
    sulfur: reg(new THREE.MeshStandardMaterial({ color: 0xdfc23a, roughness: 0.9 })),
    charcoal: reg(new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 0.95 })),
  };

  MAT.ground = new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1.0 });
  MAT.lane = new THREE.MeshStandardMaterial({ color: 0xb9a56d, roughness: 1.0 });
  MAT.earth = new THREE.MeshStandardMaterial({ map: texStone, color: 0x8d8370, roughness: 0.98 });
  MAT.grass = new THREE.MeshStandardMaterial({ color: 0x6e7a4a, roughness: 1.0, side: THREE.DoubleSide });
  MAT.rock = new THREE.MeshStandardMaterial({ map: texStone, color: 0x9b9488, roughness: 0.98 });
  MAT.string = reg(new THREE.LineBasicMaterial({ color: 0xe9dfc6 }));
  MAT.traj = new THREE.LineBasicMaterial({ color: 0xf0cf86, transparent: true, opacity: 0.62 });
  MAT.trajVac = new THREE.LineDashedMaterial({
    color: 0x9fc4d8, dashSize: 0.25, gapSize: 0.18, transparent: true, opacity: 0.6,
  });
  MAT.flame = new THREE.MeshBasicMaterial({ color: 0xff8a3c, transparent: true, opacity: 0.8 });
  MAT.hotspot = new THREE.MeshBasicMaterial({ color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false });
  MAT.wrap = new THREE.MeshStandardMaterial({ map: texWoodDark, color: 0x8a5a34, roughness: 0.9 });
  MAT.targetBack = reg(new THREE.MeshStandardMaterial({ map: texWoodDark, color: 0xbfae8a, roughness: 0.9 }));
  MAT.targetFace = reg(new THREE.MeshBasicMaterial({ map: makeTargetTexture(), side: THREE.DoubleSide }));

  /* ================= 地面与靶场 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(48, 28), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(12, -0.02, 0);
  ground.receiveShadow = true;
  root.add(ground);

  const lane = new THREE.Mesh(new THREE.PlaneGeometry(28, 2.8), MAT.lane);
  lane.rotation.x = -Math.PI / 2;
  lane.position.set(13, 0.005, 0);
  lane.receiveShadow = true;
  root.add(lane);

  const backstop = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.6, 1.25, 18), MAT.earth);
  backstop.position.set(26.2, 0.62, 0);
  backstop.castShadow = true; backstop.receiveShadow = true;
  root.add(backstop);

  // 草丛与石块（实例化，固定种子）
  {
    let seed = 771;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();

    const grassGeo = new THREE.ConeGeometry(0.04, 0.28, 3);
    const grass = new THREE.InstancedMesh(grassGeo, MAT.grass, 110);
    for (let i = 0; i < 110; i++) {
      const x = -7 + rnd() * 34;
      const side = rnd() < 0.5 ? -1 : 1;
      const z = side * (1.7 + rnd() * 9.5);
      const s = 0.6 + rnd() * 1.3;
      e.set(0, rnd() * 3, 0); q.setFromEuler(e);
      v.set(x, 0.12 * s, z); sc.set(s, s, s);
      m4.compose(v, q, sc); grass.setMatrixAt(i, m4);
    }
    grass.instanceMatrix.needsUpdate = true;
    grass.receiveShadow = true;
    root.add(grass);

    const rockGeo = new THREE.IcosahedronGeometry(0.16, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, MAT.rock, 34);
    for (let i = 0; i < 34; i++) {
      const x = -8 + rnd() * 36;
      const side = rnd() < 0.5 ? -1 : 1;
      const z = side * (2.0 + rnd() * 10.0);
      const s = 0.5 + rnd() * 1.8;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3); q.setFromEuler(e);
      v.set(x, 0.06 * s, z); sc.set(s, s * (0.55 + rnd() * 0.5), s);
      m4.compose(v, q, sc); rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    rocks.castShadow = true; rocks.receiveShadow = true;
    root.add(rocks);
  }

  /* ================= 文字牌与靶 ================= */

  function makeLabelSprite(text, w = 1.6, h = 0.4) {
    const c = makeCanvas(512);
    c.width = 512; c.height = 128;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 512, 128);
    g.fillStyle = 'rgba(24,19,12,0.66)';
    g.fillRect(6, 22, 500, 84);
    g.strokeStyle = 'rgba(224,176,96,0.75)';
    g.lineWidth = 3;
    g.strokeRect(6, 22, 500, 84);
    g.fillStyle = '#f1e4c4';
    const fontSize = Math.min(56, Math.max(28, Math.floor(470 / Math.max(1, text.length))));
    g.font = `600 ${fontSize}px "Noto Serif SC", "Songti SC", "SimSun", "WenQuanYi Zen Hei", serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 256, 66);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false });
    const spr = new THREE.Sprite(mat);
    spr.scale.set(w, h, 1);
    spr.renderOrder = 20;
    return spr;
  }

  function makeTarget(x, text) {
    const g = new THREE.Group();

    const face = new THREE.Mesh(new THREE.CircleGeometry(S.targetRadius, 48), MAT.targetFace);
    face.rotation.y = -Math.PI / 2;
    face.position.set(x, LANDING_Y, 0);
    face.castShadow = true;
    g.add(face);

    const backing = new THREE.Mesh(
      new THREE.CylinderGeometry(S.targetRadius * 1.045, S.targetRadius * 1.045, 0.05, 32),
      MAT.targetBack,
    );
    backing.rotation.z = Math.PI / 2;
    backing.position.set(x + 0.045, LANDING_Y, 0);
    backing.castShadow = true; backing.receiveShadow = true;
    g.add(backing);

    const post = new THREE.Mesh(box(0.08, LANDING_Y, 0.08), MAT.woodDark);
    post.position.set(x + 0.085, LANDING_Y / 2, 0);
    post.castShadow = true; post.receiveShadow = true;
    g.add(post);

    const base = new THREE.Mesh(box(0.55, 0.07, 0.55), MAT.wood);
    base.position.set(x + 0.085, 0.035, 0);
    base.receiveShadow = true;
    g.add(base);

    const label = makeLabelSprite(text, 1.7, 0.42);
    label.position.set(x, LANDING_Y + S.targetRadius + 0.42, 0);
    g.add(label);

    root.add(g);
    return g;
  }

  makeTarget(TARGET_FIFTY_X, '五十步 · 80 m');
  makeTarget(TARGET_TWO_X, '二百步 · 320 m');

  // 百步 / 百五十步的标尺
  function makeRangePost(meters, text) {
    const x = meters * S.xScale;
    const post = new THREE.Mesh(box(0.06, 0.75, 0.06), MAT.woodDark);
    post.position.set(x, 0.375, 0);
    post.castShadow = true;
    root.add(post);
    const club = new THREE.Mesh(box(0.03, 0.16, 0.22), MAT.feather);
    club.position.set(x, 0.72, 0.12);
    root.add(club);
    const label = makeLabelSprite(text, 1.15, 0.28);
    label.position.set(x, 0.62, 0.42);
    root.add(label);
  }
  makeRangePost(100 * CONST.stepM, '一百步 · 160 m');
  makeRangePost(150 * CONST.stepM, '一百五十步 · 240 m');

  /* ================= 弓 / 弩 ================= */

  // 一套「弓臂 + 弦」：本地 XY 平面，+Y 为上梢；弩翼组整体绕 X 转 90° 变成横弩。
  function makeLimbSystem({ span, braceH, riser = 0, radius = 0.026, mat, includeRiser = false }) {
    const group = new THREE.Group();
    const half = span / 2;
    const y0 = includeRiser ? riser / 2 : 0.02;
    const N = 8;
    const limbGeo = new THREE.CylinderGeometry(0.8, 1.0, 1, 6);
    const limbs = [];
    for (const side of [1, -1]) {
      const meshes = [];
      for (let i = 0; i < N; i++) {
        const mesh = new THREE.Mesh(limbGeo, mat);
        mesh.castShadow = true; mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        group.add(mesh);
        meshes.push(mesh);
      }
      limbs.push({ side, meshes });
    }
    if (includeRiser) {
      const r = new THREE.Mesh(box(0.10, riser, 0.12), mat);
      r.castShadow = true; r.receiveShadow = true;
      group.add(r);
      const wrap = new THREE.Mesh(box(0.125, 0.15, 0.14), MAT.wrap);
      wrap.castShadow = true;
      group.add(wrap);
    }
    const stringGeo = new THREE.BufferGeometry();
    stringGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    const string = new THREE.Line(stringGeo, MAT.string);
    string.frustumCulled = false;
    group.add(string);

    const halfString = Math.sqrt(half * half + braceH * braceH);
    const up = new THREE.Vector3(0, 1, 0);
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const mid = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const p = new THREE.Vector3();

    function update(drawFrac, fullDraw) {
      const draw = fullDraw * drawFrac;
      const nockX = -(braceH + draw);
      const yTip = half * (1 - 0.25 * drawFrac);
      const xTip = nockX + Math.sqrt(Math.max(0, halfString * halfString - yTip * yTip));

      for (const limb of limbs) {
        const sign = limb.side;
        for (let i = 0; i <= N; i++) {
          const t = i / N;
          p.set(xTip * t * t, sign * (y0 + (yTip - y0) * t), 0);
          if (i === 0) { a.copy(p); continue; }
          b.copy(p);
          mid.copy(a).add(b).multiplyScalar(0.5);
          dir.copy(b).sub(a);
          const len = dir.length();
          dir.multiplyScalar(1 / Math.max(len, 1e-6));
          const mesh = limb.meshes[i - 1];
          mesh.position.copy(mid);
          mesh.quaternion.setFromUnitVectors(up, dir);
          mesh.scale.set(radius, len, radius);
          a.copy(b);
        }
      }

      const arr = string.geometry.attributes.position.array;
      arr[0] = xTip; arr[1] = yTip; arr[2] = 0;
      arr[3] = nockX; arr[4] = 0; arr[5] = 0;
      arr[6] = xTip; arr[7] = -yTip; arr[8] = 0;
      string.geometry.attributes.position.needsUpdate = true;
      return { nockX, xTip, yTip };
    }

    return { group, update, half, braceH, riser, y0 };
  }

  const bowSystem = makeLimbSystem({
    span: CONST.bow.span, braceH: CONST.bow.braceH, riser: CONST.bow.riser,
    radius: 0.026, mat: MAT.wood, includeRiser: true,
  });
  bowSystem.group.position.set(0, ARROW_Y, 0);
  root.add(bowSystem.group);

  const crossbowSystem = makeLimbSystem({
    span: CONST.crossbow.span, braceH: CONST.crossbow.braceH, riser: 0,
    radius: 0.030, mat: MAT.woodDark, includeRiser: false,
  });
  crossbowSystem.group.position.set(0, ARROW_Y, 0);
  crossbowSystem.group.rotation.x = Math.PI / 2;
  root.add(crossbowSystem.group);

  // 弩身（木臂）与弩机
  const crossbowStock = new THREE.Group();
  root.add(crossbowStock);
  {
    const stock = new THREE.Mesh(box(0.76, 0.08, 0.07), MAT.woodDark);
    stock.position.set(-0.22, ARROW_Y - 0.045, 0);
    stock.castShadow = true; stock.receiveShadow = true;
    crossbowStock.add(stock);
    const butt = new THREE.Mesh(box(0.10, 0.12, 0.09), MAT.woodDark);
    butt.position.set(-0.62, ARROW_Y - 0.06, 0);
    butt.castShadow = true;
    crossbowStock.add(butt);
    const groove = new THREE.Mesh(box(0.68, 0.012, 0.025), MAT.charcoal);
    groove.position.set(-0.22, ARROW_Y - 0.001, 0);
    crossbowStock.add(groove);
    const nutX = -(CONST.crossbow.braceH + CONST.crossbow.drawFull);
    const nut = new THREE.Mesh(box(0.09, 0.055, 0.09), MAT.brass);
    nut.position.set(nutX, ARROW_Y - 0.045, 0);
    nut.castShadow = true;
    crossbowStock.add(nut);
    const lever = new THREE.Mesh(box(0.035, 0.20, 0.035), MAT.iron);
    lever.position.set(nutX - 0.02, ARROW_Y - 0.16, 0);
    lever.rotation.z = 0.28;
    lever.castShadow = true;
    crossbowStock.add(lever);
    const stirrup = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.012, 6, 16), MAT.iron);
    stirrup.position.set(0.18, ARROW_Y - 0.05, 0);
    stirrup.rotation.y = Math.PI / 2;
    stirrup.castShadow = true;
    crossbowStock.add(stirrup);
  }

  // 弓架
  {
    const base = new THREE.Mesh(box(0.9, 0.08, 2.0), MAT.woodDark);
    base.position.set(0, 0.04, 0);
    base.receiveShadow = true; base.castShadow = true;
    root.add(base);
    for (const z of [-0.85, 0.85]) {
      const post = new THREE.Mesh(box(0.10, 1.2, 0.10), MAT.woodDark);
      post.position.set(0, 0.6, z);
      post.castShadow = true; post.receiveShadow = true;
      root.add(post);
    }
    const bar = new THREE.Mesh(box(0.10, 0.10, 1.8), MAT.woodDark);
    bar.position.set(0, 1.2, 0);
    bar.castShadow = true;
    root.add(bar);
  }

  /* ================= 箭 ================= */

  const arrow = new THREE.Group();
  root.add(arrow);
  {
    const shaftLen = 2 * CONST.chiM;
    const shaft = new THREE.Mesh(cyl(0.012, 0.012, shaftLen, 8), MAT.wood);
    shaft.rotation.z = -Math.PI / 2;
    shaft.position.x = shaftLen / 2;
    shaft.castShadow = true;
    arrow.add(shaft);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.018, CONST.cunM, 8), MAT.iron);
    tip.rotation.z = -Math.PI / 2;
    tip.position.x = shaftLen + CONST.cunM / 2;
    tip.castShadow = true;
    arrow.add(tip);

    for (let i = 0; i < 3; i++) {
      const vane = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.055), MAT.feather);
      vane.position.set(0.11, 0.034, 0);
      const g = new THREE.Group();
      g.add(vane);
      g.rotation.x = (i * TAU) / 3;
      arrow.add(g);
    }
  }

  /* ================= 弩机展示台 ================= */

  const triggerDisplay = new THREE.Group();
  root.add(triggerDisplay);
  {
    const pedestal = new THREE.Mesh(box(0.5, 0.70, 0.5), MAT.woodDark);
    pedestal.position.set(-0.9, 0.35, 1.3);
    pedestal.castShadow = true; pedestal.receiveShadow = true;
    triggerDisplay.add(pedestal);
    const top = new THREE.Mesh(box(0.56, 0.05, 0.56), MAT.wood);
    top.position.set(-0.9, 0.725, 1.3);
    top.castShadow = true;
    triggerDisplay.add(top);
    const block = new THREE.Mesh(box(0.20, 0.11, 0.14), MAT.brass);
    block.position.set(-0.9, 0.81, 1.3);
    block.castShadow = true;
    triggerDisplay.add(block);
    const lever = new THREE.Mesh(box(0.04, 0.24, 0.04), MAT.iron);
    lever.position.set(-0.83, 0.70, 1.36);
    lever.rotation.x = -0.35;
    lever.castShadow = true;
    triggerDisplay.add(lever);
    const label = makeLabelSprite('弩机', 0.8, 0.22);
    label.position.set(-0.9, 1.05, 1.3);
    triggerDisplay.add(label);
  }

  /* ================= 火药支线 ================= */

  const powderPiles = [];
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 8), MAT.flame);
  root.add(flame);
  {
    const table = new THREE.Mesh(box(1.5, 0.08, 0.9), MAT.wood);
    table.position.set(-2.6, 0.62, 1.9);
    table.castShadow = true; table.receiveShadow = true;
    root.add(table);
    for (const [dx, dz] of [[-0.65, -0.33], [0.65, -0.33], [-0.65, 0.33], [0.65, 0.33]]) {
      const leg = new THREE.Mesh(box(0.08, 0.58, 0.08), MAT.woodDark);
      leg.position.set(-2.6 + dx, 0.29, 1.9 + dz);
      leg.castShadow = true;
      root.add(leg);
    }

    const defs = [
      { key: 'niter', mat: MAT.niter, x: -3.10, label: '硝石' },
      { key: 'sulfur', mat: MAT.sulfur, x: -2.60, label: '硫黄' },
      { key: 'charcoal', mat: MAT.charcoal, x: -2.10, label: '木炭' },
    ];
    for (const def of defs) {
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.08, 16), MAT.leather);
      bowl.position.set(def.x, 0.70, 1.9);
      bowl.castShadow = true; bowl.receiveShadow = true;
      root.add(bowl);
      const pile = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1, 12), def.mat);
      pile.position.set(def.x, 0.74, 1.9);
      pile.castShadow = true;
      root.add(pile);
      powderPiles.push({ mesh: pile, key: def.key, baseY: 0.74 });
      const label = makeLabelSprite(def.label, 0.55, 0.15);
      label.position.set(def.x, 0.94, 1.9);
      root.add(label);
    }

    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.10, 0.08, 12), MAT.leather);
    dish.position.set(-1.75, 0.70, 1.9);
    dish.castShadow = true;
    root.add(dish);
    flame.position.set(-1.75, 0.83, 1.9);
  }

  function updatePowder() {
    const vals = [sim.p.niter, sim.p.sulfur, sim.p.charcoal].map((v) => Math.max(0, Number(v) || 0));
    const tot = vals.reduce((a, b) => a + b, 0);
    const props = tot > 0 ? vals.map((v) => v / tot) : [0, 0, 0];
    powderPiles.forEach((p, i) => {
      const h = 0.045 + 0.34 * props[i];
      p.mesh.scale.set(1, h, 1);
      p.mesh.position.y = p.baseY + h / 2;
    });
  }
  updatePowder();

  /* ================= 干（盾） ================= */

  const shield = new THREE.Group();
  root.add(shield);
  {
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.32, 32), MAT.woodDark);
    face.position.z = 0.03;
    face.castShadow = true;
    shield.add(face);
    const back = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 32), MAT.wood);
    back.rotation.x = Math.PI / 2;
    back.position.z = -0.01;
    back.castShadow = true;
    shield.add(back);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.022, 8, 32), MAT.iron);
    rim.position.z = 0.04;
    rim.castShadow = true;
    shield.add(rim);
    const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.06, 12), MAT.iron);
    boss.rotation.x = Math.PI / 2;
    boss.position.z = 0.06;
    boss.castShadow = true;
    shield.add(boss);
    shield.position.set(-0.75, 0.36, -1.35);
    shield.rotation.set(0.05, 0.65, 0.16);
  }

  /* ================= 弹道线 ================= */

  const TRAJ_POINTS = 160;
  function makeTrajLine(mat) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(TRAJ_POINTS * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    root.add(line);
    return { line, pos, dashed: mat.isLineDashedMaterial === true };
  }
  const trajLine = makeTrajLine(MAT.traj);
  const vacLine = makeTrajLine(MAT.trajVac);

  function updateTraj(obj, samples) {
    if (!samples || samples.length < 2) { obj.line.visible = false; return; }
    obj.line.visible = true;
    const N = TRAJ_POINTS;
    for (let i = 0; i < N; i++) {
      const f = i / (N - 1);
      const idx = f * (samples.length - 1);
      const i0 = Math.floor(idx);
      const i1 = Math.min(samples.length - 1, i0 + 1);
      const u = idx - i0;
      const a = samples[i0], b = samples[i1];
      obj.pos[i * 3] = (a.x + (b.x - a.x) * u) * S.xScale;
      obj.pos[i * 3 + 1] = ARROW_Y + ((a.y + (b.y - a.y) * u) - ARROW_Y) * S.yScale;
      obj.pos[i * 3 + 2] = 0;
    }
    obj.line.geometry.attributes.position.needsUpdate = true;
    if (obj.dashed) obj.line.computeLineDistances();
  }

  /* ================= 热点 ================= */

  const hotspotGeo = new THREE.SphereGeometry(0.06, 16, 12);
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
    bow: addHotspot('bow', 0, ARROW_Y + 0.55, 0.10),
    string: addHotspot('string', -0.3, ARROW_Y, 0),
    arrow: addHotspot('arrow', 0.25, ARROW_Y, 0),
    trigger: addHotspot('trigger', -0.9, 0.92, 1.3),
    target: addHotspot('target', TARGET_FIFTY_X, LANDING_Y, 0),
    powder: addHotspot('powder', -2.6, 1.02, 1.9),
    shield: addHotspot('shield', -0.84, 0.44, -1.28),
  };

  /* ================= 剖切 ================= */

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.02);
  function setClipping(on, zPos) {
    clipPlane.constant = zPos;
    for (const m of clipMats) {
      m.clippingPlanes = on ? [clipPlane] : null;
      m.clipShadows = on;
      m.needsUpdate = true;
    }
  }

  /* ================= 每帧更新 ================= */

  const tmpArrowPos = new THREE.Vector3();
  const anim = CONST.anim;

  function update(dt, d) {
    const phase = (((sim.theta / TAU) % 1) + 1) % 1;
    let drawFrac = 0;
    let flightP = 0;
    let inFlight = false;
    if (phase < anim.drawEnd) {
      drawFrac = phase / anim.drawEnd;
    } else if (phase < anim.holdEnd) {
      drawFrac = 1;
    } else if (phase < anim.flightEnd) {
      drawFrac = 0;
      flightP = (phase - anim.holdEnd) / (anim.flightEnd - anim.holdEnd);
      inFlight = true;
    } else {
      drawFrac = 0;
      flightP = 1;
    }
    const eased = drawFrac * drawFrac * (3 - 2 * drawFrac);

    const crossbow = !!sim.p.crossbow;
    bowSystem.group.visible = !crossbow;
    crossbowSystem.group.visible = crossbow;
    crossbowStock.visible = crossbow;

    const bowInfo = bowSystem.update(crossbow ? 0 : eased, CONST.bow.drawFull);
    const xbowInfo = crossbowSystem.update(crossbow ? eased : 0, CONST.crossbow.drawFull);
    const active = crossbow ? xbowInfo : bowInfo;

    // 箭：拉弦/待发时在弦扣处，飞行时按 traj 走，歇拍隐藏
    const showArrow = phase < anim.flightEnd;
    if (phase < anim.holdEnd) {
      arrow.visible = true;
      arrow.position.set(active.nockX, ARROW_Y, 0);
      arrow.rotation.z = 0;
    } else if (inFlight && d.traj && d.traj.length > 1) {
      const tTarget = flightP * d.flightTime;
      const pts = d.traj;
      let i = 0;
      while (i < pts.length - 2 && pts[i + 1].t < tTarget) i++;
      const a = pts[i];
      const b = pts[i + 1] || a;
      const u = b.t > a.t ? Math.min(1, Math.max(0, (tTarget - a.t) / (b.t - a.t))) : 0;
      const x = a.x + (b.x - a.x) * u;
      const y = a.y + (b.y - a.y) * u;
      const vx = a.vx + (b.vx - a.vx) * u;
      const vy = a.vy + (b.vy - a.vy) * u;
      arrow.visible = true;
      arrow.position.set(x * S.xScale, ARROW_Y + (y - ARROW_Y) * S.yScale, 0);
      arrow.rotation.z = Math.atan2(vy * S.yScale, vx * S.xScale);
    } else {
      arrow.visible = false;
    }

    // 弹道线
    updateTraj(trajLine, d.traj);
    updateTraj(vacLine, d.trajVac);

    // 火药堆与火苗
    updatePowder();
    const q = Math.min(1, Math.max(0, (d.powderPower || 0) / 100));
    flame.scale.set(1, 0.5 + 0.8 * q, 1);
    flame.material.opacity = 0.35 + 0.55 * q;

    // 热点随模式/箭移动
    hs.bow.position.set(0, ARROW_Y + (crossbow ? 0.02 : 0.55), crossbow ? 0.46 : 0.10);
    hs.string.position.set(active.nockX, ARROW_Y, 0);
    if (showArrow) {
      hs.arrow.position.copy(arrow.position);
      hs.arrow.position.x += 0.30;
    } else {
      hs.arrow.position.set(active.nockX + 0.30, ARROW_Y, 0);
    }
    hs.trigger.position.set(
      crossbow ? -(CONST.crossbow.braceH + CONST.crossbow.drawFull) : -0.9,
      crossbow ? ARROW_Y - 0.02 : 0.92,
      crossbow ? 0 : 1.3,
    );
  }

  // 先摆好初始姿势（main.js 在第一帧前就会 render）
  update(0, sim.derive());

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam(id) {
      if (id === 'niter' || id === 'sulfur' || id === 'charcoal') updatePowder();
    },
  };
}

/** 靶面：外圈深红、白、蓝、红，中心金；用 CircleGeometry 的 UV 映射。 */
function makeTargetTexture() {
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  const cx = 128, cy = 128;
  g.clearRect(0, 0, 256, 256);
  const rings = [
    [126, '#e7dfc8'],
    [118, '#3f6b8a'],
    [108, '#e7dfc8'],
    [98, '#b6412f'],
    [86, '#e7dfc8'],
    [76, '#b6412f'],
    [64, '#e7dfc8'],
    [54, '#b6412f'],
    [42, '#e7dfc8'],
    [32, '#d8a83a'],
    [18, '#b6412f'],
  ];
  for (const [r, col] of rings) {
    g.fillStyle = col;
    g.beginPath();
    g.arc(cx, cy, r, 0, TAU);
    g.fill();
  }
  g.strokeStyle = 'rgba(20,16,12,0.35)';
  g.lineWidth = 2;
  for (const [r] of rings) {
    g.beginPath();
    g.arc(cx, cy, r, 0, TAU);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
