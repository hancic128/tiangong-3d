/**
 * 砖瓦（陶埏第七）三维场景
 *
 * 坐标：X 自左向右为工序列
 *   泥（和泥池、泥堆） → 坯（木框、瓦桶、铁线弓） → 晾坯架 → 圆顶窑（火膛、烟囱、窑顶转锈池） → 出窑砖垛/瓦垛
 * Y 向上，Z 为前后；窑在 x=1.2，正面窑门朝 +Z。
 * 剖切面沿 X 切：法向 (−1,0,0)，保留 x < 切面的一侧，从 +X 看进去可见窑内砖瓦。
 *
 * 几何自洽：窑的半径、窑壁高、穹顶高、晾坯架层高、砖瓦坯与成品堆的位置都从 CONST.layout 推出；
 * 出窑颜色由 wareSwatch(peakT, 砖/瓦, 转锈) 动态给出；火焰、烟、火星、蒸汽由 sim.time 驱动。
 */
import * as THREE from 'three';
import { CONST } from './data.js';
import { wareSwatch } from './sim.js';
import {
  woodTexture, stoneTexture, groundTexture, box, cyl, makeCanvas,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 窑壁的砖纹 + 烟熏。 */
function kilnTexture() {
  const c = makeCanvas(256);
  const g = c.getContext('2d');
  g.fillStyle = '#8a725c';
  g.fillRect(0, 0, 256, 256);
  const rowH = 32;
  const brickW = 58;
  for (let r = 0; r < 8; r++) {
    const y = r * rowH;
    const off = (r % 2) * (brickW / 2);
    for (let col = -1; col < 6; col++) {
      const x = col * brickW + off;
      const v = 0.82 + ((r * 11 + col * 17) % 13) / 60;
      g.fillStyle = `rgb(${Math.round(150 * v)},${Math.round(114 * v)},${Math.round(88 * v)})`;
      g.fillRect(x + 2, y + 2, brickW - 4, rowH - 4);
    }
  }
  g.strokeStyle = '#b39e86';
  g.lineWidth = 2;
  for (let r = 0; r <= 8; r++) {
    g.beginPath();
    g.moveTo(0, r * rowH);
    g.lineTo(256, r * rowH);
    g.stroke();
  }
  const grad = g.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0, 'rgba(30,24,20,0.36)');
  grad.addColorStop(0.55, 'rgba(30,24,20,0.06)');
  grad.addColorStop(1, 'rgba(30,24,20,0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 弧形瓦：拱起的一片，双面渲染。 */
function makeTileGeometry() {
  const R = 0.18;
  const alpha = 1.12;
  const L = 0.34;
  const segArc = 10;
  const segLen = 2;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let j = 0; j <= segLen; j++) {
    const z = -L / 2 + (L * j) / segLen;
    for (let i = 0; i <= segArc; i++) {
      const th = -alpha + (2 * alpha * i) / segArc;
      positions.push(R * Math.sin(th), R * Math.cos(th) - R * Math.cos(alpha), z);
      uvs.push(i / segArc, j / segLen);
    }
  }
  const row = segArc + 1;
  for (let j = 0; j < segLen; j++) {
    for (let i = 0; i < segArc; i++) {
      const a = j * row + i;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/** 用一组变换生成 InstancedMesh。 */
function makeInstanced(geo, mat, items) {
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  const dummy = new THREE.Object3D();
  items.forEach((it, i) => {
    dummy.position.set(it.x, it.y, it.z);
    dummy.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
    const s = it.s || 1;
    dummy.scale.set(it.sx ?? s, it.sy ?? s, it.sz ?? s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const L = CONST.layout;
  const K = L.kiln;
  const topY = 0.18 + K.wallH + K.domeH;

  /* ================= 材质 ================= */

  const texKiln = kilnTexture();
  const texWood = woodTexture();
  const texWoodDark = woodTexture('#54402a', '#332515');
  const texStone = stoneTexture();
  const texGround = groundTexture();

  const MAT = {
    kiln: new THREE.MeshStandardMaterial({
      map: texKiln, color: 0x9a8169, roughness: 0.96, side: THREE.DoubleSide,
    }),
    kilnDome: new THREE.MeshStandardMaterial({
      map: texKiln, color: 0x826b55, roughness: 0.98, side: THREE.DoubleSide,
    }),
    kilnInner: new THREE.MeshStandardMaterial({
      color: 0x241b14, roughness: 1, side: THREE.DoubleSide,
    }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.95 }),
    stoneDark: new THREE.MeshStandardMaterial({ map: texStone, color: 0x8b8376, roughness: 0.98 }),
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.88, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ map: texWoodDark, roughness: 0.9, metalness: 0.02 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.55, metalness: 0.75 }),
    clay: new THREE.MeshStandardMaterial({ color: 0x9a7652, roughness: 1 }),
    clayWet: new THREE.MeshStandardMaterial({ color: 0x7f5e42, roughness: 0.8 }),
    mud: new THREE.MeshStandardMaterial({ color: 0x6b4b33, roughness: 0.85 }),
    greenBrick: new THREE.MeshStandardMaterial({ color: 0xb7a88d, roughness: 1 }),
    greenTile: new THREE.MeshStandardMaterial({ color: 0xb9ab90, roughness: 1, side: THREE.DoubleSide }),
    charge: new THREE.MeshStandardMaterial({
      color: 0xb7a88d, roughness: 1,
      emissive: 0xff7a2a, emissiveIntensity: 0, side: THREE.DoubleSide,
    }),
    wareBrick: new THREE.MeshStandardMaterial({ color: 0x8f6a52, roughness: 0.92 }),
    wareTile: new THREE.MeshStandardMaterial({ color: 0x77746a, roughness: 0.9, side: THREE.DoubleSide }),
    water: new THREE.MeshStandardMaterial({
      color: 0x5f7f86, transparent: true, opacity: 0.8, roughness: 0.2,
      metalness: 0.05, depthWrite: false, side: THREE.DoubleSide,
    }),
    fire: new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.93 }),
    ember: new THREE.MeshBasicMaterial({ color: 0xffb04a }),
    smoke: new THREE.MeshBasicMaterial({
      color: 0x74706a, transparent: true, opacity: 0.16, depthWrite: false,
    }),
    steam: new THREE.MeshBasicMaterial({
      color: 0xe8ecea, transparent: true, opacity: 0.42, depthWrite: false,
    }),
    grass: new THREE.MeshStandardMaterial({ color: 0x6e7a4a, roughness: 1, side: THREE.DoubleSide }),
    rock: new THREE.MeshStandardMaterial({ map: texStone, color: 0x9b9488, roughness: 0.98 }),
    ground: new THREE.MeshStandardMaterial({ map: texGround, color: 0xc4b094, roughness: 1.0 }),
    hotspot: new THREE.MeshBasicMaterial({
      color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false,
    }),
  };
  MAT.spark = new THREE.PointsMaterial({
    color: 0xffb04a, size: 0.075, sizeAttenuation: true, transparent: true,
    opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending,
  });

  const clipMats = [];
  const reg = (m) => { if (m && !clipMats.includes(m)) clipMats.push(m); return m; };
  for (const k of [
    'kiln', 'kilnDome', 'kilnInner', 'stone', 'stoneDark', 'wood', 'woodDark',
    'iron', 'clay', 'clayWet', 'mud', 'greenBrick', 'greenTile', 'charge',
    'wareBrick', 'wareTile', 'water',
  ]) reg(MAT[k]);

  /* ================= 地面与环境 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(46, 30), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  root.add(ground);

  {
    const rnd = seeded(1637);
    const rockGeo = new THREE.IcosahedronGeometry(0.22, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, MAT.rock, 42);
    const grassGeo = new THREE.ConeGeometry(0.045, 0.28, 4);
    const grass = new THREE.InstancedMesh(grassGeo, MAT.grass, 80);
    rocks.castShadow = true; rocks.receiveShadow = true;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const occupied = (x, z) => x > -9.2 && x < 5.7 && z > -2.9 && z < 2.7;
    for (let i = 0; i < 42; i++) {
      let x, z;
      do { x = -12 + rnd() * 24; z = -7 + rnd() * 14; } while (occupied(x, z));
      const s = 0.35 + rnd() * 0.85;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3); q.setFromEuler(e);
      v.set(x, s * 0.08, z); sc.set(s, s * (0.5 + rnd() * 0.5), s);
      m4.compose(v, q, sc);
      rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    root.add(rocks);
    for (let i = 0; i < 80; i++) {
      let x, z;
      do { x = -12 + rnd() * 24; z = -7 + rnd() * 14; } while (occupied(x, z));
      m4.makeTranslation(x, 0.14, z);
      grass.setMatrixAt(i, m4);
    }
    grass.instanceMatrix.needsUpdate = true;
    root.add(grass);
  }

  /* ================= 泥：和泥池与泥堆 ================= */

  const brickGeo = box(0.26, 0.07, 0.13);
  const tileGeo = makeTileGeometry();

  {
    const rnd = seeded(2026);
    const lumpGeo = new THREE.IcosahedronGeometry(0.22, 1);
    const lumps = new THREE.InstancedMesh(lumpGeo, MAT.clay, 12);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 12; i++) {
      const x = L.clay.x + (rnd() - 0.5) * L.clay.spreadX;
      const z = L.clay.z + (rnd() - 0.5) * L.clay.spreadZ;
      const s = 0.45 + rnd() * 0.55;
      m4.makeScale(s, s * 0.62, s);
      m4.setPosition(x, 0.08, z);
      lumps.setMatrixAt(i, m4);
    }
    lumps.instanceMatrix.needsUpdate = true;
    lumps.castShadow = true; lumps.receiveShadow = true;
    root.add(lumps);

    // 和泥池：石砌矮池 + 稠泥面
    const pit = L.mudPit;
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(pit.r, pit.r * 1.05, pit.h, 28, 1, true),
      MAT.stone,
    );
    wall.position.set(pit.x, pit.h / 2, pit.z);
    wall.castShadow = true; wall.receiveShadow = true;
    root.add(wall);
    const mud = new THREE.Mesh(cyl(pit.r * 0.88, pit.r * 0.88, 0.05, 28), MAT.mud);
    mud.position.set(pit.x, pit.h - 0.04, pit.z);
    mud.receiveShadow = true;
    root.add(mud);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(pit.r, 0.055, 8, 28), MAT.stoneDark);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(pit.x, pit.h, pit.z);
    root.add(rim);

    // 搅泥的木杆
    const pole = new THREE.Mesh(cyl(0.035, 0.045, 1.25, 8), MAT.woodDark);
    pole.position.set(pit.x + 0.18, 0.66, pit.z + 0.08);
    pole.rotation.z = 0.62;
    pole.rotation.x = 0.15;
    pole.castShadow = true;
    root.add(pole);

    // 切好的泥块
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(box(0.30, 0.22, 0.22), MAT.clay);
      b.position.set(L.clay.x + 0.9, 0.12 + i * 0.21, L.clay.z + 0.5);
      b.rotation.y = i * 0.18;
      b.castShadow = true; b.receiveShadow = true;
      root.add(b);
    }
  }

  /* ================= 坯：工作台、砖模、瓦桶、铁线弓 ================= */

  {
    const t = L.table;
    const top = new THREE.Mesh(box(t.w, 0.08, t.d), MAT.wood);
    top.position.set(t.x, t.h, t.z);
    top.castShadow = true; top.receiveShadow = true;
    root.add(top);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(box(0.08, t.h, 0.08), MAT.woodDark);
        leg.position.set(t.x + sx * (t.w / 2 - 0.11), t.h / 2, t.z + sz * (t.d / 2 - 0.10));
        leg.castShadow = true; leg.receiveShadow = true;
        root.add(leg);
      }
    }

    // 木框：四边 + 框内稠泥
    const bm = L.brickMold;
    const frameH = 0.12;
    const yF = t.h + 0.04 + frameH / 2;
    const longSide = box(bm.w, frameH, 0.035);
    for (const sz of [-1, 1]) {
      const side = new THREE.Mesh(longSide, MAT.woodDark);
      side.position.set(bm.x, yF, bm.z + sz * (bm.d / 2 - 0.018));
      side.castShadow = true; side.receiveShadow = true;
      root.add(side);
    }
    const shortSide = box(0.035, frameH, bm.d);
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(shortSide, MAT.woodDark);
      side.position.set(bm.x + sx * (bm.w / 2 - 0.018), yF, bm.z);
      side.castShadow = true; side.receiveShadow = true;
      root.add(side);
    }
    const fill = new THREE.Mesh(box(bm.w - 0.08, 0.10, bm.d - 0.08), MAT.clayWet);
    fill.position.set(bm.x, t.h + 0.10, bm.z);
    fill.castShadow = true; fill.receiveShadow = true;
    root.add(fill);

    // 瓦桶：木桶 + 包在桶外的泥片
    const tb = L.tileBarrel;
    const barrel = new THREE.Mesh(cyl(tb.r, tb.r * 0.94, tb.h, 22), MAT.wood);
    barrel.position.set(tb.x, t.h + 0.04 + tb.h / 2, tb.z);
    barrel.castShadow = true; barrel.receiveShadow = true;
    root.add(barrel);
    for (const yy of [0.08, tb.h - 0.08]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(tb.r * 1.02, 0.018, 6, 24), MAT.iron);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.set(tb.x, t.h + 0.04 + yy, tb.z);
      root.add(hoop);
    }
    const sheet = new THREE.Mesh(
      new THREE.CylinderGeometry(tb.r * 1.07, tb.r * 1.07, tb.h * 0.9, 22, 1, true, 0, Math.PI * 1.55),
      MAT.greenTile,
    );
    sheet.position.set(tb.x, t.h + 0.04 + tb.h / 2, tb.z);
    sheet.rotation.y = 0.35;
    sheet.castShadow = true;
    root.add(sheet);

    // 铁线弓：一根木弓 + 一条细铁线
    const bowY = t.h + 0.23;
    const stave = new THREE.Mesh(cyl(0.022, 0.026, 0.62, 8), MAT.woodDark);
    stave.rotation.z = Math.PI / 2;
    stave.position.set(t.x - 0.05, bowY, t.z - 0.28);
    stave.castShadow = true;
    root.add(stave);
    const wire = new THREE.Mesh(cyl(0.006, 0.006, 0.56, 6), MAT.iron);
    wire.rotation.z = Math.PI / 2;
    wire.position.set(t.x - 0.05, bowY - 0.09, t.z - 0.28);
    root.add(wire);
  }

  /* ================= 晾坯架 ================= */

  const rack = L.dryRack;
  let rackBricks, rackTiles;
  {
    const rackGroup = new THREE.Group();
    root.add(rackGroup);
    const postGeo = box(0.08, rack.h, 0.08);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(postGeo, MAT.woodDark);
        post.position.set(
          rack.x + sx * (rack.w / 2 - 0.06),
          rack.h / 2,
          rack.z + sz * (rack.d / 2 - 0.06),
        );
        post.castShadow = true; post.receiveShadow = true;
        rackGroup.add(post);
      }
    }
    for (const sy of rack.shelves) {
      const board = new THREE.Mesh(box(rack.w, 0.05, rack.d), MAT.wood);
      board.position.set(rack.x, sy, rack.z);
      board.castShadow = true; board.receiveShadow = true;
      rackGroup.add(board);
    }

    const brickItems = [];
    for (const sy of rack.shelves) {
      for (let i = 0; i < 5; i++) {
        for (let j = 0; j < 2; j++) {
          brickItems.push({
            x: rack.x - 0.74 + i * 0.37,
            y: sy + 0.07,
            z: rack.z - 0.22 + j * 0.44,
            ry: 0.02 * (i - 2),
          });
        }
      }
    }
    rackBricks = makeInstanced(brickGeo, MAT.greenBrick, brickItems);
    rackBricks.visible = !sim.p.tile;
    rackGroup.add(rackBricks);

    const tileItems = [];
    for (const sy of rack.shelves) {
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 2; j++) {
          tileItems.push({
            x: rack.x - 0.66 + i * 0.44,
            y: sy + 0.09,
            z: rack.z - 0.22 + j * 0.44,
          });
        }
      }
    }
    rackTiles = makeInstanced(tileGeo, MAT.greenTile, tileItems);
    rackTiles.visible = !!sim.p.tile;
    rackGroup.add(rackTiles);
  }

  /* ================= 窑：圆顶窑、火膛、烟囱、转锈池 ================= */

  const baseRing = new THREE.Mesh(cyl(K.r * 1.05, K.r * 1.08, 0.18, 40), MAT.stone);
  baseRing.position.set(K.x, 0.09, K.z);
  baseRing.castShadow = true; baseRing.receiveShadow = true;
  root.add(baseRing);

  const kilnWall = new THREE.Mesh(
    new THREE.CylinderGeometry(K.r, K.r * 1.02, K.wallH, 40, 1, true),
    MAT.kiln,
  );
  kilnWall.position.set(K.x, 0.18 + K.wallH / 2, K.z);
  kilnWall.castShadow = true; kilnWall.receiveShadow = true;
  root.add(kilnWall);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(K.r * 0.99, 40, 20, 0, TAU, 0, Math.PI / 2),
    MAT.kilnDome,
  );
  dome.position.set(K.x, 0.18 + K.wallH, K.z);
  dome.scale.y = K.domeH / K.r;
  dome.castShadow = true; dome.receiveShadow = true;
  root.add(dome);

  const wallBand = new THREE.Mesh(
    new THREE.TorusGeometry(K.r * 0.995, 0.055, 8, 44),
    MAT.stoneDark,
  );
  wallBand.rotation.x = Math.PI / 2;
  wallBand.position.set(K.x, 0.18 + K.wallH, K.z);
  root.add(wallBand);

  const kilnFloor = new THREE.Mesh(cyl(K.r * 0.94, K.r * 0.94, 0.08, 36), MAT.kilnInner);
  kilnFloor.position.set(K.x, 0.14, K.z);
  kilnFloor.receiveShadow = true;
  root.add(kilnFloor);

  const doorZ = K.z + K.r * 0.99;
  const doorHole = new THREE.Mesh(box(0.64, 0.80, 0.10), MAT.kilnInner);
  doorHole.position.set(K.x, 0.45, doorZ + 0.005);
  root.add(doorHole);

  const doorArch = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.075, 8, 20, Math.PI),
    MAT.stoneDark,
  );
  doorArch.position.set(K.x, 0.46, doorZ + 0.06);
  root.add(doorArch);
  for (const sx of [-1, 1]) {
    const jamb = new THREE.Mesh(box(0.10, 0.46, 0.16), MAT.stoneDark);
    jamb.position.set(K.x + sx * 0.42, 0.23, doorZ + 0.05);
    jamb.castShadow = true; jamb.receiveShadow = true;
    root.add(jamb);
  }
  const sill = new THREE.Mesh(box(1.0, 0.12, 0.28), MAT.stone);
  sill.position.set(K.x, 0.06, doorZ + 0.10);
  sill.receiveShadow = true;
  root.add(sill);

  // 火膛前的柴堆
  {
    const rnd = seeded(2025);
    const logGeo = cyl(0.055, 0.07, 1, 7);
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(logGeo, MAT.woodDark);
      m.rotation.z = Math.PI / 2;
      m.rotation.y = (rnd() - 0.5) * 0.8;
      m.position.set(
        K.x - 0.55 + i * 0.18,
        0.16 + (i % 2) * 0.09,
        L.firebox.z + 0.48 + rnd() * 0.14,
      );
      m.castShadow = true; m.receiveShadow = true;
      root.add(m);
    }
  }

  // 烟囱
  const chimney = new THREE.Mesh(cyl(0.20, 0.27, 0.62, 20), MAT.kilnDome);
  chimney.position.set(K.x, topY + 0.14, K.z);
  chimney.castShadow = true; chimney.receiveShadow = true;
  root.add(chimney);
  const chimneyMouth = new THREE.Mesh(cyl(0.15, 0.15, 0.024, 20), MAT.kilnInner);
  chimneyMouth.position.set(K.x, topY + 0.455, K.z);
  root.add(chimneyMouth);

  // 窑顶转锈池：一个平田样的浅池
  const pool = L.quenchPool;
  const terrace = new THREE.Mesh(
    new THREE.CylinderGeometry(pool.r * 1.12, pool.r * 1.2, 0.08, 32),
    MAT.stoneDark,
  );
  terrace.position.set(pool.x, topY - 0.03, pool.z);
  terrace.castShadow = true; terrace.receiveShadow = true;
  root.add(terrace);
  const poolRim = new THREE.Mesh(
    new THREE.TorusGeometry(pool.r, 0.045, 8, 32),
    MAT.stoneDark,
  );
  poolRim.rotation.x = Math.PI / 2;
  poolRim.position.set(pool.x, topY + 0.02, pool.z);
  root.add(poolRim);
  const quenchWater = new THREE.Mesh(new THREE.RingGeometry(0.30, pool.r - 0.02, 32), MAT.water);
  quenchWater.rotation.x = -Math.PI / 2;
  quenchWater.position.set(pool.x, topY + 0.018, pool.z);
  quenchWater.visible = !!sim.p.quench;
  root.add(quenchWater);

  // 水缸（转锈取水）
  {
    const v = L.vat;
    const vat = new THREE.Mesh(
      new THREE.CylinderGeometry(v.r, v.r * 0.86, v.h, 22, 1, true),
      MAT.wood,
    );
    vat.position.set(v.x, v.h / 2 + 0.02, v.z);
    vat.castShadow = true; vat.receiveShadow = true;
    root.add(vat);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(v.r, 0.04, 8, 22), MAT.woodDark);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(v.x, v.h + 0.02, v.z);
    root.add(rim);
    const w = new THREE.Mesh(cyl(v.r * 0.86, v.r * 0.86, 0.03, 22), MAT.water);
    w.position.set(v.x, v.h - 0.06, v.z);
    root.add(w);
  }

  /* ================= 窑内装坯（砖/瓦可切换） ================= */

  let chargeBricks, chargeTiles;
  {
    const brickItems = [];
    const rows = [-0.70, -0.35, 0.0, 0.35, 0.70];
    for (let layer = 0; layer < 2; layer++) {
      for (const zz of rows) {
        for (const xx of rows) {
          if (Math.hypot(xx, zz) > 0.86) continue;
          brickItems.push({
            x: K.x + xx,
            y: 0.22 + layer * 0.08,
            z: K.z + zz,
            ry: layer % 2 ? Math.PI / 2 : 0,
          });
        }
      }
    }
    chargeBricks = makeInstanced(brickGeo, MAT.charge, brickItems);
    chargeBricks.visible = !sim.p.tile;
    root.add(chargeBricks);

    const tileItems = [];
    for (let layer = 0; layer < 3; layer++) {
      for (let i = -2; i <= 2; i++) {
        for (let j = -2; j <= 2; j++) {
          const xx = i * 0.34;
          const zz = j * 0.30;
          if (Math.hypot(xx, zz) > 0.86) continue;
          tileItems.push({
            x: K.x + xx,
            y: 0.22 + layer * 0.085,
            z: K.z + zz,
            ry: (layer % 2) ? Math.PI / 2 : 0,
          });
        }
      }
    }
    chargeTiles = makeInstanced(tileGeo, MAT.charge, tileItems);
    chargeTiles.visible = !!sim.p.tile;
    root.add(chargeTiles);
  }

  /* ================= 出窑：砖垛 / 瓦垛 ================= */

  const S = L.stack;
  let stackBricks, stackTiles;
  {
    const brickItems = [];
    for (let layer = 0; layer < 6; layer++) {
      for (let i = 0; i < 5; i++) {
        for (let j = 0; j < 3; j++) {
          brickItems.push({
            x: S.x - 0.52 + i * 0.26,
            y: 0.13 + layer * 0.075,
            z: S.z - 0.16 + j * 0.16,
            ry: layer % 2 ? Math.PI / 2 : 0,
          });
        }
      }
    }
    stackBricks = makeInstanced(brickGeo, MAT.wareBrick, brickItems);
    stackBricks.visible = !sim.p.tile;
    root.add(stackBricks);

    const tileItems = [];
    for (let layer = 0; layer < 6; layer++) {
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 2; j++) {
          tileItems.push({
            x: S.x - 0.48 + i * 0.32,
            y: 0.12 + layer * 0.085,
            z: S.z - 0.18 + j * 0.36,
          });
        }
      }
    }
    stackTiles = makeInstanced(tileGeo, MAT.wareTile, tileItems);
    stackTiles.visible = !!sim.p.tile;
    root.add(stackTiles);
  }

  /* ================= 火、烟、火星、蒸汽 ================= */

  const fireGroup = new THREE.Group();
  root.add(fireGroup);
  const fireFlames = [];
  {
    const flameGeo = new THREE.ConeGeometry(0.075, 0.30, 6);
    const rnd = seeded(831);
    for (let i = 0; i < 14; i++) {
      const f = new THREE.Mesh(flameGeo, MAT.fire);
      const gx = (i % 5) - 2;
      const gz = Math.floor(i / 5);
      const baseY = 0.27 + rnd() * 0.20;
      f.position.set(
        K.x + gx * 0.14 + (rnd() - 0.5) * 0.06,
        baseY,
        doorZ + 0.06 + gz * 0.10 + (rnd() - 0.5) * 0.04,
      );
      f.userData.baseY = baseY;
      f.userData.phase = rnd() * TAU;
      fireGroup.add(f);
      fireFlames.push(f);
    }
  }

  const fireLight = new THREE.PointLight(0xff7c32, 1.2, 8, 2);
  fireLight.position.set(K.x, 0.78, doorZ + 0.6);
  root.add(fireLight);
  const kilnLight = new THREE.PointLight(0xff6a2a, 0, 7, 2);
  kilnLight.position.set(K.x, 1.0, K.z);
  root.add(kilnLight);

  const smoke = [];
  {
    const sGeo = new THREE.SphereGeometry(0.18, 10, 8);
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(sGeo, MAT.smoke);
      m.position.set(K.x, topY + 0.5 + i * 0.16, K.z);
      m.userData.phase = i / 9;
      root.add(m);
      smoke.push(m);
    }
  }

  const steam = [];
  {
    const stGeo = new THREE.SphereGeometry(0.14, 10, 8);
    const rnd = seeded(77);
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(stGeo, MAT.steam);
      m.userData.phase = rnd();
      m.userData.ang = rnd() * TAU;
      m.userData.r = 0.35 + rnd() * 0.35;
      m.position.set(pool.x, topY + 0.2, pool.z);
      root.add(m);
      steam.push(m);
    }
  }

  const SPARK_N = 36;
  const sparkGeo = new THREE.BufferGeometry();
  const sparkPos = new Float32Array(SPARK_N * 3);
  const sparkSeed = [];
  {
    const rnd = seeded(78);
    for (let i = 0; i < SPARK_N; i++) {
      sparkSeed.push({
        phase: rnd(),
        x: (rnd() - 0.5) * 0.72,
        z: (rnd() - 0.5) * 0.28,
        speed: 0.5 + rnd() * 0.6,
      });
    }
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    const sparks = new THREE.Points(sparkGeo, MAT.spark);
    sparks.frustumCulled = false;
    root.add(sparks);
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
  addHotspot('clay', L.clay.x, 0.78, L.clay.z);
  addHotspot('mould', L.table.x, L.table.h + 0.36, L.table.z);
  addHotspot('dry', L.dryRack.x, L.dryRack.h + 0.18, L.dryRack.z);
  addHotspot('kiln', K.x, 0.18 + K.wallH + K.domeH * 0.62, K.z + K.r * 0.62);
  addHotspot('fire', L.firebox.x, 0.96, L.firebox.z);
  addHotspot('flue', K.x, topY + 0.63, K.z);
  addHotspot('water', pool.x - 0.55, topY + 0.25, pool.z);
  addHotspot('ware', S.x, 0.86, S.z);

  /* ================= 剖切 ================= */

  const clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 1.15);
  function setClipping(on, xPos) {
    clipPlane.constant = xPos;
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
    if (o.material !== MAT.hotspot && o.material !== MAT.fire && o.material !== MAT.ember) {
      o.castShadow = true;
    }
  });
  ground.castShadow = false;

  /* ================= 每帧更新 ================= */

  const tmpColor = new THREE.Color();
  function applyProductVisibility() {
    const tile = !!sim.p.tile;
    rackBricks.visible = !tile;
    rackTiles.visible = tile;
    chargeBricks.visible = !tile;
    chargeTiles.visible = tile;
    stackBricks.visible = !tile;
    stackTiles.visible = tile;
  }
  applyProductVisibility();

  function applyQuench() {
    quenchWater.visible = !!sim.p.quench;
  }
  applyQuench();

  function update(dt, d) {
    const time = sim.time;
    const T = d.kilnTemp ?? CONST.ambientT;
    const tile = !!d.tile;
    const quench = !!sim.p.quench;

    // 火：升温/保温段可见，冷却段熄火
    const fireOn = !!sim.p.fire && !!d.combustionOn && d.phaseName !== 'cooling';
    fireGroup.visible = fireOn;
    for (const f of fireFlames) {
      if (!fireOn) continue;
      const k = 0.72 + 0.34 * Math.abs(Math.sin(time * 5.8 + f.userData.phase));
      f.scale.y = k;
      f.position.y = f.userData.baseY + 0.03 * Math.sin(time * 7.2 + f.userData.phase);
      f.material.opacity = 0.82 + 0.14 * Math.abs(Math.sin(time * 6.1 + f.userData.phase));
    }
    fireLight.intensity = fireOn ? 1.15 + 0.35 * Math.sin(time * 8.0) : 0;
    kilnLight.intensity = 2.1 * clamp((T - 200) / 1100, 0, 1);

    // 窑内装坯：随当前窑温与转锈变色（未烧的土色 → 青灰/砖红）
    const sw = wareSwatch(T, tile, quench);
    tmpColor.setRGB(sw.r, sw.g, sw.b, THREE.SRGBColorSpace);
    MAT.charge.color.copy(tmpColor);
    MAT.charge.emissiveIntensity = 0.5 * clamp((T - 650) / 600, 0, 1);

    // 出窑成品：按本窑峰值温度与转锈变色
    const out = wareSwatch(d.peakT, tile, quench);
    tmpColor.setRGB(out.r, out.g, out.b, THREE.SRGBColorSpace);
    MAT.wareBrick.color.copy(tmpColor);
    MAT.wareTile.color.copy(tmpColor);

    // 烟：随窑温升高
    const smokeOn = fireOn && T > 80;
    for (const m of smoke) {
      m.visible = smokeOn;
      if (!smokeOn) continue;
      const t = (time * 0.13 + m.userData.phase) % 1;
      m.position.set(
        K.x + Math.sin(t * 6 + m.userData.phase * 20) * 0.20,
        topY + 0.50 + t * 1.65,
        K.z + Math.cos(t * 5 + m.userData.phase * 14) * 0.16,
      );
      const s = 0.55 + t * 1.15;
      m.scale.set(s, s, s);
    }
    MAT.smoke.opacity = 0.055 + 0.16 * clamp((T - 100) / 1200, 0, 1);

    // 蒸汽：转锈在冷却段（火足止薪、封孔之后）才出现
    const steamOn = quench && T > 120 && d.phaseName === 'cooling';
    for (const m of steam) {
      m.visible = steamOn;
      if (!steamOn) continue;
      const t = (time * 0.22 + m.userData.phase) % 1;
      m.position.set(
        pool.x + Math.cos(m.userData.ang) * m.userData.r,
        topY + 0.14 + t * 1.15,
        pool.z + Math.sin(m.userData.ang) * m.userData.r,
      );
      const s = 0.45 + t * 1.1;
      m.scale.set(s, s * 1.2, s);
    }
    MAT.steam.opacity = steamOn
      ? 0.16 + 0.30 * clamp((T - 100) / 800, 0, 1)
      : 0;

    // 火星
    const sparksAttr = sparkGeo.getAttribute('position');
    if (fireOn) {
      for (let i = 0; i < SPARK_N; i++) {
        const s = sparkSeed[i];
        const t = (time * s.speed + s.phase) % 1;
        sparkPos[i * 3] = K.x + s.x + Math.sin(t * 9 + s.phase * 30) * 0.05;
        sparkPos[i * 3 + 1] = 0.28 + t * 1.15;
        sparkPos[i * 3 + 2] = L.firebox.z + s.z + 0.10;
      }
      sparksAttr.needsUpdate = true;
    }
    MAT.spark.opacity = fireOn ? 0.9 : 0;
  }

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam(id) {
      if (id === 'tile') applyProductVisibility();
      if (id === 'quench') applyQuench();
    },
  };
}
