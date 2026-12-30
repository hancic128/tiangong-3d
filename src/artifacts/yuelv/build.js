/**
 * 《乐律》缺卷 三维场景
 *
 * 布局（全部由 CONST.layout 推出，E 级复原）：
 *   · 圆台（平台）半径 platformR、高 platformH；十二根竹律管立在半径 ringR 的圆周上。
 *   · 律管按音高序（黄钟→应钟）顺时针排列；第 i 根的角度 = π/2 + (i+0.5)·2π/12，
 *     正前方与正后方各留一个缺口，好让中央波带和圆台中心露出来。
 *   · 地面金色星形线：按隔八相生的生成次序连接十二根律管（11 段）；
 *     仲吕→黄钟的红色虚线是「不能还宫」的狼五度（不是纯五度，差 23.46 音分）。
 *   · 律管外圈：12 根音分偏差柱（高度 ∝ 相对十二平均律的音分，0–23.46 音分）。
 *   · 中央：一条正弦波带（shader 顶点位移），波长 ∝ 1/频率；相位来自 sim.theta（慢放）。
 *   · 选中律：金色环 + 半透明光柱；以选中律为宫的五声音阶用 4 个色环标出
 *     （宫是选中环；徵若为狼五度则变红）。
 *
 * 剖切：沿高度 y 截管（保留 y < clipPos），切掉管顶，露出管壁、管腔和空气柱。
 * 点击：3 个总说热点走 main.js 的标签；十二根律管由本文件的拾取监听选中，
 *       并调用 window.__tg.selectPart 打开该律的部件卡。
 */
import * as THREE from 'three';
import {
  CONST, computeLus, LU_IDS, GENERATION_PITCH_INDICES,
} from './data.js';
import {
  woodTexture, stoneTexture, groundTexture, box, cyl, makeCanvas,
} from '../../engine/three-kit.js';

const TAU = Math.PI * 2;

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  scene.add(root);

  const L = CONST.layout;
  const baseY = L.platformH;
  const RING_R = L.ringR;
  const PIPE_R = CONST.pipe.rOuter;
  const PIPE_INNER_R = CONST.pipe.rInner;

  // 音高序的十二根律管角度：正前/正后各留一个缺口。
  const PIPE_ANGLES = LU_IDS.map((_, i) => Math.PI / 2 + (i + 0.5) * TAU / 12);
  const pipeXZ = (i) => ({
    x: RING_R * Math.cos(PIPE_ANGLES[i]),
    z: RING_R * Math.sin(PIPE_ANGLES[i]),
  });

  /* ================= 贴图与材质 ================= */

  const texBamboo = woodTexture('#b89a52', '#8a7038');
  const texBambooDark = woodTexture('#7a5f2e', '#4a3618');
  const texPlatform = stoneTexture('#6f6658', '#4b443a');
  const texGround = groundTexture();

  const clipMats = [];
  const reg = (m) => { clipMats.push(m); return m; };

  const MAT = {
    bamboo: reg(new THREE.MeshStandardMaterial({
      map: texBamboo, color: 0xffffff, roughness: 0.78, metalness: 0.02, side: THREE.DoubleSide,
    })),
    bambooInner: reg(new THREE.MeshStandardMaterial({
      map: texBamboo, color: 0xdcc99a, roughness: 0.86, metalness: 0.02, side: THREE.DoubleSide,
    })),
    bambooDark: reg(new THREE.MeshStandardMaterial({
      map: texBambooDark, color: 0xffffff, roughness: 0.85, metalness: 0.02, side: THREE.DoubleSide,
    })),
    air: reg(new THREE.MeshBasicMaterial({
      color: 0x6fd8ff, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide,
    })),
    platform: new THREE.MeshStandardMaterial({
      map: texPlatform, color: 0x8b8170, roughness: 0.94, metalness: 0.02,
    }),
    ground: new THREE.MeshStandardMaterial({
      map: texGround, color: 0x8f8574, roughness: 1.0,
    }),
    bronze: new THREE.MeshStandardMaterial({
      color: 0xb08a4a, roughness: 0.38, metalness: 0.72,
    }),
    selRing: new THREE.MeshBasicMaterial({ color: 0xffd27a }),
    selTop: reg(new THREE.MeshBasicMaterial({ color: 0xffe6a8 })),
    beam: reg(new THREE.MeshBasicMaterial({
      color: 0xffd27a, transparent: true, opacity: 0.10, depthWrite: false,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    })),
    scale: new THREE.MeshBasicMaterial({ color: 0x8fe8ff, transparent: true, opacity: 0.9 }),
    scaleWolf: new THREE.MeshBasicMaterial({ color: 0xff5a45, transparent: true, opacity: 0.95 }),
    hotspot: new THREE.MeshBasicMaterial({
      color: 0xe0b060, transparent: true, opacity: 0.92, depthTest: false,
    }),
  };

  /* ================= 地面与圆台 ================= */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), MAT.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  ground.receiveShadow = true;
  root.add(ground);

  const platform = new THREE.Mesh(cyl(L.platformR, L.platformR + 0.08, L.platformH, 64), MAT.platform);
  platform.position.y = L.platformH / 2;
  platform.castShadow = true;
  platform.receiveShadow = true;
  root.add(platform);

  // 圆台口沿的铜环与两道示意圆线。
  const rim = new THREE.Mesh(new THREE.TorusGeometry(L.platformR, 0.045, 8, 96), MAT.bronze);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = baseY;
  rim.castShadow = true;
  root.add(rim);

  const makeFloorRing = (radius, opacity) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.02, radius + 0.02, 128),
      new THREE.MeshBasicMaterial({
        color: 0xe0b060, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = baseY + 0.006;
    root.add(ring);
    return ring;
  };
  makeFloorRing(RING_R, 0.22);
  makeFloorRing(L.centsRingR, 0.16);

  /* ================= 隔八相生星形线 ================= */

  const floorPoint = (i) => {
    const p = pipeXZ(i);
    return new THREE.Vector3(p.x, baseY + 0.012, p.z);
  };

  const starSegments = [];
  const starMats = [];
  for (let i = 0; i < 11; i++) {
    const a = GENERATION_PITCH_INDICES[i];
    const b = GENERATION_PITCH_INDICES[i + 1];
    const geo = new THREE.BufferGeometry().setFromPoints([floorPoint(a), floorPoint(b)]);
    const hue = 0.42 - (i / 10) * 0.34; // 青绿 → 橙
    const mat = new THREE.LineBasicMaterial({
      color: new THREE.Color().setHSL(hue, 0.75, 0.55),
      transparent: true, opacity: 0.22,
    });
    const line = new THREE.Line(geo, mat);
    line.renderOrder = 1;
    root.add(line);
    starSegments.push(line);
    starMats.push(mat);
  }

  // 仲吕 → 黄钟：应回而回不去的那一段（红色虚线，狼五度）。
  const wolfGeo = new THREE.BufferGeometry().setFromPoints([floorPoint(5), floorPoint(0)]);
  const wolfMat = new THREE.LineDashedMaterial({
    color: 0xff5a45, dashSize: 0.16, gapSize: 0.12, transparent: true, opacity: 0.45,
  });
  const wolfLine = new THREE.Line(wolfGeo, wolfMat);
  wolfLine.computeLineDistances();
  root.add(wolfLine);

  /* ================= 十二律管（中空竹管） ================= */

  let pipesGroup = null;
  let pipeHitMeshes = [];

  function disposeGroup(g) {
    g.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  }

  function rebuildPipes() {
    if (pipesGroup) {
      root.remove(pipesGroup);
      disposeGroup(pipesGroup);
    }
    pipesGroup = new THREE.Group();
    root.add(pipesGroup);
    pipeHitMeshes = [];

    const lus = computeLus(sim.p.len0);
    for (let i = 0; i < 12; i++) {
      const h = lus[i].len * L.worldPerCun;
      const { x, z } = pipeXZ(i);
      const g = new THREE.Group();
      g.position.set(x, baseY, z);

      const outer = new THREE.Mesh(
        new THREE.CylinderGeometry(PIPE_R, PIPE_R, h, 18, 1, true), MAT.bamboo,
      );
      outer.position.y = h / 2;
      outer.castShadow = true;
      outer.receiveShadow = true;
      outer.userData.luIndex = i;
      g.add(outer);
      pipeHitMeshes.push(outer);

      const inner = new THREE.Mesh(
        new THREE.CylinderGeometry(PIPE_INNER_R, PIPE_INNER_R, h, 18, 1, true), MAT.bambooInner,
      );
      inner.position.y = h / 2;
      inner.userData.luIndex = i;
      g.add(inner);
      pipeHitMeshes.push(inner);

      const topRim = new THREE.Mesh(
        new THREE.TorusGeometry((PIPE_R + PIPE_INNER_R) / 2, (PIPE_R - PIPE_INNER_R) / 2, 8, 24),
        MAT.bambooDark,
      );
      topRim.rotation.x = Math.PI / 2;
      topRim.position.y = h;
      topRim.castShadow = true;
      topRim.userData.luIndex = i;
      g.add(topRim);
      pipeHitMeshes.push(topRim);

      const bottom = new THREE.Mesh(
        new THREE.CylinderGeometry(PIPE_R, PIPE_R, CONST.pipe.bottomH, 18), MAT.bambooDark,
      );
      bottom.position.y = CONST.pipe.bottomH / 2;
      bottom.castShadow = true;
      bottom.receiveShadow = true;
      bottom.userData.luIndex = i;
      g.add(bottom);
      pipeHitMeshes.push(bottom);

      for (const frac of CONST.pipe.nodeFractions) {
        const node = new THREE.Mesh(
          new THREE.TorusGeometry(PIPE_R + 0.005, 0.011, 6, 24), MAT.bambooDark,
        );
        node.rotation.x = Math.PI / 2;
        node.position.y = h * frac;
        node.castShadow = true;
        node.userData.luIndex = i;
        g.add(node);
        pipeHitMeshes.push(node);
      }

      // 管腔里的空气柱（剖切时可见）。
      const air = new THREE.Mesh(
        new THREE.CylinderGeometry(PIPE_INNER_R * 0.84, PIPE_INNER_R * 0.84, h * 0.92, 14, 1, true),
        MAT.air,
      );
      air.position.y = h * 0.5;
      air.userData.luIndex = i;
      g.add(air);
      pipeHitMeshes.push(air);

      pipesGroup.add(g);
    }
  }

  rebuildPipes();

  /* ================= 律名标签（3D sprite） ================= */

  function makeNameTexture(name, genStep) {
    const c = makeCanvas(512);
    c.height = 256;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 512, 256);

    const r = 28;
    g.fillStyle = 'rgba(16, 20, 22, 0.74)';
    g.strokeStyle = 'rgba(224, 176, 96, 0.92)';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(20 + r, 20);
    g.lineTo(492 - r, 20);
    g.quadraticCurveTo(492, 20, 492, 20 + r);
    g.lineTo(492, 236 - r);
    g.quadraticCurveTo(492, 236, 492 - r, 236);
    g.lineTo(20 + r, 236);
    g.quadraticCurveTo(20, 236, 20, 236 - r);
    g.lineTo(20, 20 + r);
    g.quadraticCurveTo(20, 20, 20 + r, 20);
    g.closePath();
    g.fill();
    g.stroke();

    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#f4e4bd';
    g.font = 'bold 108px "Songti SC", "STSong", "Noto Serif CJK SC", "SimSun", serif';
    g.fillText(name, 256, 108);

    g.fillStyle = 'rgba(224, 176, 96, 0.95)';
    g.font = '44px "Songti SC", "STSong", "Noto Serif CJK SC", "SimSun", serif';
    g.fillText(`第 ${genStep} 步`, 256, 194);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  }

  const defaultLus = computeLus(CONST.len0);
  const nameSprites = [];
  for (let i = 0; i < 12; i++) {
    const mat = new THREE.SpriteMaterial({
      map: makeNameTexture(defaultLus[i].name, defaultLus[i].genStep),
      transparent: true,
      depthWrite: false,
      depthTest: true,
    });
    const sp = new THREE.Sprite(mat);
    sp.userData.luIndex = i;
    sp.renderOrder = 5;
    root.add(sp);
    nameSprites.push(sp);
  }

  /* ================= 音分偏差柱 ================= */

  const barGeo = box(0.06, 1, 0.06);
  const centsBars = [];
  for (let i = 0; i < 12; i++) {
    const lu = defaultLus[i];
    const t = Math.max(0, Math.min(1, lu.cents / CONST.commaCents));
    const height = Math.max(0.02, t * L.centsBarMaxH);
    const color = new THREE.Color().setHSL(0.36 * (1 - t), 0.78, 0.52);
    const mat = new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 0.3, roughness: 0.45, metalness: 0.12,
    });
    const mesh = new THREE.Mesh(barGeo, mat);
    const a = PIPE_ANGLES[i];
    const x = L.centsRingR * Math.cos(a);
    const z = L.centsRingR * Math.sin(a);
    mesh.position.set(x, baseY + height / 2, z);
    mesh.scale.y = height;
    mesh.castShadow = true;
    root.add(mesh);
    centsBars.push({ mesh, mat, height, x, z, cents: lu.cents });
  }

  const centsMarker = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0xffe6a8 }),
  );
  root.add(centsMarker);

  /* ================= 中央正弦波带 ================= */

  const waveUniforms = {
    uK: { value: 4.3 },
    uPhase: { value: 0 },
    uAmp: { value: L.waveAmp },
    uColorA: { value: new THREE.Color(0x6fe3ff) },
    uColorB: { value: new THREE.Color(0xffd27a) },
  };
  const waveMat = new THREE.ShaderMaterial({
    uniforms: waveUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      uniform float uK;
      uniform float uPhase;
      uniform float uAmp;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.y += uAmp * sin(uK * p.x - uPhase);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      void main() {
        vec3 col = mix(uColorA, uColorB, vUv.x);
        float edge = smoothstep(0.0, 0.28, vUv.y) * (1.0 - smoothstep(0.72, 1.0, vUv.y));
        gl_FragColor = vec4(col, edge);
      }
    `,
  });
  const wave = new THREE.Mesh(new THREE.PlaneGeometry(L.waveLen, 0.10, 240, 1), waveMat);
  wave.position.set(0, L.waveY, 0);
  wave.renderOrder = 3;
  root.add(wave);

  const zeroLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-L.waveLen / 2, L.waveY, 0),
      new THREE.Vector3(L.waveLen / 2, L.waveY, 0),
    ]),
    new THREE.LineBasicMaterial({ color: 0x9fd7e6, transparent: true, opacity: 0.25 }),
  );
  root.add(zeroLine);

  /* ================= 选中环 / 光柱 / 五声色环 ================= */

  const selectionRing = new THREE.Mesh(
    new THREE.TorusGeometry(PIPE_R + 0.09, 0.022, 8, 32), MAT.selRing,
  );
  selectionRing.rotation.x = Math.PI / 2;
  root.add(selectionRing);

  const selectionTop = new THREE.Mesh(
    new THREE.TorusGeometry(PIPE_R + 0.035, 0.018, 8, 32), MAT.selTop,
  );
  selectionTop.rotation.x = Math.PI / 2;
  root.add(selectionTop);

  const selectionBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 1, 24, 1, true), MAT.beam,
  );
  selectionBeam.renderOrder = 2;
  root.add(selectionBeam);

  const scaleRings = [];
  for (let i = 0; i < 4; i++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(PIPE_R + 0.13, 0.018, 8, 32), MAT.scale,
    );
    ring.rotation.x = Math.PI / 2;
    root.add(ring);
    scaleRings.push(ring);
  }

  /* ================= 热点（三个总说） ================= */

  const hotspotGeo = new THREE.SphereGeometry(0.075, 16, 12);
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
  addHotspot('sanjin', 0, baseY + 0.42, 0);
  addHotspot('lvguan', 0, baseY + 0.30, RING_R + 0.85);
  addHotspot('shengbo', 0, L.waveY + 0.35, 0);

  /* ================= 剖切 ================= */

  let clipping = false;
  let clipY = 0;
  const clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);

  function setClipping(on, yPos) {
    clipping = !!on;
    clipY = yPos;
    clipPlane.constant = yPos;
    for (const m of clipMats) {
      m.clippingPlanes = on ? [clipPlane] : null;
      m.clipShadows = on;
      m.needsUpdate = true;
    }
  }

  /* ================= Web Audio 试听 ================= */

  let audioCtx = null;
  let currentOsc = null;
  let currentGain = null;

  function getAudioCtx() {
    if (typeof window === 'undefined') return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    return audioCtx;
  }

  function stopTone() {
    if (!currentOsc || !audioCtx) return;
    const now = audioCtx.currentTime;
    try {
      currentGain.gain.cancelScheduledValues(now);
      currentGain.gain.setValueAtTime(Math.max(0.0001, currentGain.gain.value), now);
      currentGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
      currentOsc.stop(now + 0.08);
    } catch (e) { /* 已经停了 */ }
    currentOsc = null;
    currentGain = null;
  }

  function playTone(freq) {
    const ctx = getAudioCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    stopTone();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(Math.max(20, freq), now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.02);
    gain.gain.setValueAtTime(0.14, now + 0.55);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.95);
    const thisOsc = osc;
    osc.onended = () => {
      try { osc.disconnect(); gain.disconnect(); } catch (e) { /* ignore */ }
      if (currentOsc === thisOsc) {
        currentOsc = null;
        currentGain = null;
      }
    };
    currentOsc = osc;
    currentGain = gain;
  }

  /* ================= 每帧更新 ================= */

  let lastLu = sim.p.lu;
  // 与外壳的「标记」按钮联动：DOM 标签关掉时，3D 律名也一起收起来。
  const labelsBox = (typeof document !== 'undefined') ? document.getElementById('labels') : null;

  function selectLu(idx) {
    if (!Number.isInteger(idx) || idx < 0 || idx > 11) return;
    sim.set('lu', idx);
    lastLu = idx;
    if (sim.p.sound) {
      const lus = computeLus(sim.p.len0);
      playTone(sim.p.f0 * lus[idx].ratio);
    }
    const tg = window.__tg;
    if (tg?.ui?.syncParams) tg.ui.syncParams();
    if (tg?.selectPart) tg.selectPart(LU_IDS[idx]);
    update(0, sim.derive());
  }

  function update(dt, d) {
    const lu = d.luIndex;
    const sel = d.sel;
    const h = sel.len * L.worldPerCun;
    const a = PIPE_ANGLES[lu];
    const px = RING_R * Math.cos(a);
    const pz = RING_R * Math.sin(a);

    // 选中环、管顶环与光柱。
    selectionBeam.scale.set(PIPE_R + 0.14, h, PIPE_R + 0.14);
    selectionBeam.position.set(px, baseY + h / 2, pz);
    selectionRing.position.set(px, baseY + 0.035, pz);
    selectionTop.position.set(px, baseY + h, pz);
    MAT.beam.opacity = 0.09 + 0.03 * (0.5 + 0.5 * Math.sin(sim.time * 2.2));

    // 星形路径：走到选中律为止的段点亮。
    for (let i = 0; i < starMats.length; i++) {
      starMats[i].opacity = i < sel.genIndex ? 0.82 : 0.22;
    }
    wolfMat.opacity = d.wolf ? 0.95 : 0.45;

    // 律名标签：随基准长移动；截管时把被切掉的标签藏起来；外壳「标记」关掉时一起藏。
    const showNames = !(labelsBox && labelsBox.classList.contains('off'));
    for (let i = 0; i < nameSprites.length; i++) {
      const sp = nameSprites[i];
      const hh = d.lus[i].len * L.worldPerCun;
      const { x, z } = pipeXZ(i);
      sp.position.set(x, baseY + hh + L.spriteYOffset, z);
      const selected = i === lu;
      sp.scale.set(selected ? 0.76 : 0.58, selected ? 0.38 : 0.29, 1);
      sp.material.opacity = selected ? 1 : 0.78;
      sp.visible = showNames && !(clipping && (baseY + hh) > clipY + 0.01);
    }

    // 五声色环（宫是选中环；徵若为狼五度则变红）。
    for (let i = 0; i < scaleRings.length; i++) {
      const idx = d.scale[i + 1].pitchIndex;
      const { x, z } = pipeXZ(idx);
      scaleRings[i].position.set(x, baseY + 0.03, z);
      scaleRings[i].visible = !!sim.p.scale;
      if (i === 3) scaleRings[i].material = d.wolf ? MAT.scaleWolf : MAT.scale;
    }

    // 音分柱与选中标记。
    const showCents = !!sim.p.cents;
    for (const b of centsBars) b.mesh.visible = showCents;
    centsMarker.visible = showCents;
    if (showCents) {
      const b = centsBars[lu];
      centsMarker.position.set(b.x, baseY + b.height + 0.05, b.z);
    }

    // 中央声波。
    waveUniforms.uK.value = d.waveK;
    waveUniforms.uPhase.value = sim.theta;
    waveUniforms.uAmp.value = L.waveAmp;

    // 自动轮播或点击换了律：同步滑块；若开着发声则播新律。
    if (d.luIndex !== lastLu) {
      lastLu = d.luIndex;
      if (sim.p.sound) playTone(d.freq);
      const tg = window.__tg;
      if (tg?.ui?.syncParams) tg.ui.syncParams();
    }
  }

  /* ================= 参数回调 ================= */

  function onParam(id, value) {
    if (id === 'len0') {
      rebuildPipes();
      update(0, sim.derive());
      return;
    }
    if (id === 'lu') {
      lastLu = sim.p.lu;
      if (sim.p.sound) {
        const lus = computeLus(sim.p.len0);
        playTone(sim.p.f0 * lus[sim.p.lu].ratio);
      }
      update(0, sim.derive());
      return;
    }
    if (id === 'sound') {
      const on = value != null ? !!value : !!sim.p.sound;
      if (on) {
        const lus = computeLus(sim.p.len0);
        playTone(sim.p.f0 * lus[sim.p.lu].ratio);
      } else {
        stopTone();
      }
      return;
    }
    update(0, sim.derive());
  }

  /* ================= 点击律管：选中 + 打开部件卡 ================= */

  if (typeof document !== 'undefined') {
    const canvas = document.querySelector('#view');
    if (canvas) {
      let down = null;
      canvas.addEventListener('pointerdown', (e) => {
        if (e.button === 0) down = [e.clientX, e.clientY];
      });
      canvas.addEventListener('pointerup', (e) => {
        if (!down) return;
        const moved = Math.hypot(e.clientX - down[0], e.clientY - down[1]);
        down = null;
        if (moved > 5) return;
        const tg = window.__tg;
        if (!tg?.camera) return;

        const rect = canvas.getBoundingClientRect();
        const ndc = new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1,
        );
        const ray = new THREE.Raycaster();
        ray.setFromCamera(ndc, tg.camera);
        const targets = [...hotspots, ...pipeHitMeshes, ...nameSprites];
        const hits = ray.intersectObjects(targets, false);
        if (!hits.length) return;
        const obj = hits[0].object;
        if (obj.userData.hotspot) return; // 总说热点交给 main.js
        const idx = obj.userData.luIndex;
        if (idx == null) return;
        e.stopImmediatePropagation(); // 避免 main.js 再选中背后的总说热点
        selectLu(idx);
      });
    }
  }

  // 先摆一次：主循环第一帧之前就能看到正确的选中环、标签与波形。
  update(0, sim.derive());

  return {
    root,
    hotspots,
    update,
    setClipping,
    onParam,
    selectLu,
    rebuildPipes,
  };
}
