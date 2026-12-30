/**
 * 《观象》缺卷 —— 三维场景
 *
 * 场景坐标：X = 东，Y = 天顶，Z = 南（所以北是 −Z）。
 * 这是一个「本地天球」：地平圈是 y=0，天球半径 R；天极、赤道、黄道随纬度和
 * 地方恒星时倾斜/旋转。星表坐标（J2000）先按岁差旋到「当年」，再按地方
 * 恒星时与纬度转到本地场景。
 *
 * 几何自洽：
 *   - 北天极高度 = 纬度（由 equatorialBasis 保证）
 *   - 恒星高度/方位与 sim.altAz 用的是同一组公式
 *   - 黄赤交角 ε 取 data.js 的 23.4392911°
 *   - 天极绕黄极的轨迹半径 = ε（小圆）
 *   - 岁差只转黄经，不改变黄纬
 */
import * as THREE from 'three';
import { CONST, STARS } from './data.js';
import {
  DEG, TAU,
  equatorialUnitVector, equatorialBasis, eclipticToEquatorial,
  horizonUnitVector, altAz, localSiderealTimeRad,
} from './sim.js';
import { makeCanvas, groundTexture } from '../../engine/three-kit.js';

const Z_AXIS = new THREE.Vector3(0, 0, 1);

/* ===================== 文字标签 ===================== */

function makeLabel(text, color = '#dbe7ff', height = 0.28, opts = {}) {
  const fontSize = opts.fontSize ?? 96;
  const c = makeCanvas(256);
  let g = c.getContext('2d');
  const font = `600 ${fontSize}px "Noto Serif CJK SC", "Songti SC", "SimSun", "Source Han Serif SC", serif`;
  g.font = font;
  const tw = Math.ceil(g.measureText(text).width);
  const pad = fontSize * 0.3;
  c.width = Math.max(32, tw + pad * 2);
  c.height = Math.ceil(fontSize * 1.45);
  g = c.getContext('2d');
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = Math.max(4, fontSize * 0.09);
  g.strokeStyle = 'rgba(2,5,11,0.9)';
  g.strokeText(text, c.width / 2, c.height / 2 + fontSize * 0.04);
  g.fillStyle = color;
  g.fillText(text, c.width / 2, c.height / 2 + fontSize * 0.04);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  const mat = new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false, depthTest: true, fog: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(height * (c.width / c.height), height, 1);
  sprite.renderOrder = 6;
  return sprite;
}

function makeReticle() {
  const c = makeCanvas(128);
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(126,214,255,0.95)';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(64, 64, 38, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    g.beginPath();
    g.moveTo(64 + Math.cos(a) * 45, 64 + Math.sin(a) * 45);
    g.lineTo(64 + Math.cos(a) * 57, 64 + Math.sin(a) * 57);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false, depthTest: true,
    fog: false, blending: THREE.AdditiveBlending,
  });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(0.62, 0.62, 1);
  sp.renderOrder = 5;
  return sp;
}

/* ===================== 主构建 ===================== */

export function buildWorld(scene, sim) {
  const root = new THREE.Group();
  root.name = 'guanxiang';
  scene.add(root);

  const R = CONST.sky.radius;
  const EPS = CONST.precession.obliquityDeg * DEG;
  const nStars = STARS.length;
  const starIndex = new Map(STARS.map((s, i) => [s.id, i]));

  const clipMats = [];
  const reg = (m) => { clipMats.push(m); return m; };
  const eq = new THREE.Group();
  eq.name = 'equatorial-frame';
  root.add(eq);

  /* ===================== 夜空与地面 ===================== */

  // 远景暗幕：把外壳的灰背景换成一间「暗室」，但不参与剖切。
  {
    const backdropMat = new THREE.MeshBasicMaterial({
      color: 0x02040a, side: THREE.BackSide, fog: false, depthWrite: false,
    });
    const backdrop = new THREE.Mesh(new THREE.SphereGeometry(60, 24, 16), backdropMat);
    backdrop.renderOrder = -20;
    root.add(backdrop);
  }

  const skyMat = reg(new THREE.MeshStandardMaterial({
    color: 0x0a1a30, roughness: 1.0, metalness: 0.0,
    emissive: 0x03060d, emissiveIntensity: 0.55,
    side: THREE.FrontSide, fog: false,
  }));
  const sky = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 32), skyMat);
  sky.name = 'sky-sphere';
  root.add(sky);

  const texGround = groundTexture();
  const groundMat = reg(new THREE.MeshStandardMaterial({
    map: texGround, color: 0x34404e, roughness: 1.0, metalness: 0.0,
  }));
  const ground = new THREE.Mesh(new THREE.CircleGeometry(R * 1.10, 96), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  ground.receiveShadow = true;
  ground.name = 'ground';
  root.add(ground);

  const bronze = reg(new THREE.MeshStandardMaterial({
    color: 0xb08a4a, roughness: 0.45, metalness: 0.65,
  }));
  const horizonMat = reg(new THREE.MeshStandardMaterial({
    color: 0xd0a65a, roughness: 0.35, metalness: 0.6,
  }));
  const equatorMat = reg(new THREE.MeshStandardMaterial({
    color: 0x78b6d8, roughness: 0.35, metalness: 0.3,
  }));
  const eclipticMat = reg(new THREE.MeshStandardMaterial({
    color: 0xe0b060, roughness: 0.35, metalness: 0.45,
  }));
  const meridianMat = reg(new THREE.MeshStandardMaterial({
    color: 0x9cb8a6, roughness: 0.4, metalness: 0.25,
  }));

  // 地平圈（本地地平，y=0）与外缘台座圈
  const horizonRing = new THREE.Mesh(new THREE.TorusGeometry(R * 1.02, 0.03, 8, 180), horizonMat);
  horizonRing.rotation.x = Math.PI / 2;
  horizonRing.name = 'horizon-ring';
  root.add(horizonRing);

  const rimRing = new THREE.Mesh(new THREE.TorusGeometry(R * 1.095, 0.018, 6, 180), bronze);
  rimRing.rotation.x = Math.PI / 2;
  root.add(rimRing);

  // 子午圈：本地 N–S 垂直大圆，法向为东–西（X）
  const meridianRing = new THREE.Mesh(new THREE.TorusGeometry(R * 1.006, 0.016, 6, 180), meridianMat);
  meridianRing.rotation.y = Math.PI / 2;
  meridianRing.name = 'meridian-ring';
  root.add(meridianRing);

  // 方位标记
  const compass = [];
  for (const [txt, x, z] of [
    ['北', 0, -R * 1.06], ['东', R * 1.06, 0], ['南', 0, R * 1.06], ['西', -R * 1.06, 0],
  ]) {
    const sp = makeLabel(txt, '#c9a86a', 0.46, { fontSize: 110 });
    sp.position.set(x, 0.06, z);
    root.add(sp);
    compass.push(sp);
  }

  /* ===================== 赤道框架：赤道环、黄道环 ===================== */

  const equatorRing = new THREE.Mesh(new THREE.TorusGeometry(R * 1.008, 0.017, 6, 180), equatorMat);
  equatorRing.rotation.x = Math.PI / 2;   // 平面 XZ，法向 Y
  equatorRing.name = 'equator-ring';
  eq.add(equatorRing);

  // 北黄极在赤道框架 v=(cosδ cosα, sinδ, −cosδ sinα) 中的方向：
  // RA=270°, Dec=90°−ε → (0, cosε, sinε)。
  const nepV = new THREE.Vector3(0, Math.cos(EPS), Math.sin(EPS));
  const eclipticRing = new THREE.Mesh(new THREE.TorusGeometry(R * 1.010, 0.017, 6, 180), eclipticMat);
  eclipticRing.quaternion.setFromUnitVectors(Z_AXIS, nepV.clone().normalize());
  eclipticRing.name = 'ecliptic-ring';
  eq.add(eclipticRing);

  // 赤道坐标网格（RA 每 30°，Dec 每 30°）
  {
    const positions = [];
    const r = R * 1.001;
    const addSeg = (a, b) => { positions.push(a.x, a.y, a.z, b.x, b.y, b.z); };
    const vec = (ra, dec) => {
      const v = equatorialUnitVector(ra * DEG, dec * DEG);
      return new THREE.Vector3(v[0] * r, v[1] * r, v[2] * r);
    };
    // 赤纬圈
    for (const dec of [-60, -30, 0, 30, 60]) {
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * 360;
        const b = ((i + 1) / 72) * 360;
        addSeg(vec(a, dec), vec(b, dec));
      }
    }
    // 时圈
    for (let ra = 0; ra < 360; ra += 30) {
      for (let i = 0; i < 48; i++) {
        const d0 = -90 + (i / 48) * 180;
        const d1 = -90 + ((i + 1) / 48) * 180;
        addSeg(vec(ra, d0), vec(ra, d1));
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const mat = reg(new THREE.LineBasicMaterial({
      color: 0x34506e, transparent: true, opacity: 0.42, depthWrite: false, fog: false,
    }));
    const grid = new THREE.LineSegments(g, mat);
    grid.name = 'equatorial-grid';
    eq.add(grid);
  }

  /* ===================== 岁差：天极、黄极、极轴轨迹 ===================== */

  const ncpMarker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.075, 0),
    new THREE.MeshBasicMaterial({ color: 0xfff0c8 }),
  );
  ncpMarker.position.set(0, R * 1.018, 0);
  ncpMarker.name = 'north-celestial-pole';
  eq.add(ncpMarker);

  const nepMarker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.065, 0),
    new THREE.MeshBasicMaterial({ color: 0xffcf78 }),
  );
  nepMarker.position.copy(nepV).multiplyScalar(R * 1.018);
  nepMarker.name = 'north-ecliptic-pole';
  eq.add(nepMarker);

  // 天极绕黄极的轨迹：黄纬 90°−ε 的小圆（半径 ε），与天赤道斜交 23.44°。
  {
    const pts = [];
    const beta = (90 - CONST.precession.obliquityDeg) * DEG;
    const r = R * 1.016;
    for (let i = 0; i < 120; i++) {
      const lon = (i / 120) * TAU;
      const p = eclipticToEquatorial(lon, beta);
      const v = equatorialUnitVector(p.ra, p.dec);
      pts.push(new THREE.Vector3(v[0] * r, v[1] * r, v[2] * r));
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = reg(new THREE.LineDashedMaterial({
      color: 0xd0a65a, dashSize: 0.16, gapSize: 0.12,
      transparent: true, opacity: 0.55, depthWrite: false, fog: false,
    }));
    const line = new THREE.LineLoop(g, mat);
    line.computeLineDistances();
    line.name = 'celestial-pole-path';
    eq.add(line);
  }

  const ncpLabel = makeLabel('天极', '#ffe0a0', 0.30, { fontSize: 96 });
  ncpLabel.position.set(0, R * 1.07, 0);
  eq.add(ncpLabel);
  const nepLabel = makeLabel('黄极', '#ffcf78', 0.30, { fontSize: 96 });
  nepLabel.position.copy(nepV).multiplyScalar(R * 1.07);
  eq.add(nepLabel);

  // 天极–勾陈一的虚线（勾陈一的距离随年份变）
  const poleLineGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, R * 1.015, 0),
    new THREE.Vector3(0, R * 1.015, 0),
  ]);
  const poleLineMat = reg(new THREE.LineDashedMaterial({
    color: 0xffd27a, dashSize: 0.10, gapSize: 0.08,
    transparent: true, opacity: 0.85, depthWrite: false, fog: false,
  }));
  const poleLine = new THREE.Line(poleLineGeo, poleLineMat);
  poleLine.name = 'ncp-polaris-line';
  eq.add(poleLine);

  /* ===================== 恒星点 ===================== */

  const starPositions = new Float32Array(nStars * 3);
  const starSizes = new Float32Array(nStars);
  const starColors = new Float32Array(nStars * 3);

  const RED_STARS = new Set(['betelgeuse', 'antares', 'aldebaran']);
  for (let i = 0; i < nStars; i++) {
    const s = STARS[i];
    let c;
    if (RED_STARS.has(s.id)) c = new THREE.Color(0xffb27a);
    else if (s.mansion) c = new THREE.Color(0xffd36a);
    else c = new THREE.Color(0xdbe8ff);
    starColors[i * 3] = c.r;
    starColors[i * 3 + 1] = c.g;
    starColors[i * 3 + 2] = c.b;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
  starGeo.setAttribute('aColor', new THREE.BufferAttribute(starColors, 3));

  const starMat = new THREE.ShaderMaterial({
    uniforms: {
      uScale: { value: 0.42 },
      uClipOn: { value: 0 },
      uClipZ: { value: 0 },
    },
    vertexShader: `
      attribute float aSize;
      attribute vec3 aColor;
      varying vec3 vColor;
      varying vec3 vWorld;
      uniform float uScale;
      void main() {
        vColor = aColor;
        if (aSize <= 0.0) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          vWorld = vec3(0.0);
          return;
        }
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = min(44.0, aSize * uScale * (300.0 / max(0.001, -mv.z)));
        gl_Position = projectionMatrix * mv;
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying vec3 vWorld;
      uniform float uClipOn;
      uniform float uClipZ;
      void main() {
        if (uClipOn > 0.5 && vWorld.z > uClipZ) discard;
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        float halo = smoothstep(0.5, 0.02, d);
        float core = smoothstep(0.22, 0.0, d);
        gl_FragColor = vec4(vColor * (0.65 + 0.9 * core), halo);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });

  const starPoints = new THREE.Points(starGeo, starMat);
  starPoints.name = 'stars';
  starPoints.frustumCulled = false;
  starPoints.renderOrder = 2;
  eq.add(starPoints);

  // 恒星名与宿名
  const nameLabels = new Array(nStars).fill(null);
  const mansionLabels = new Array(nStars).fill(null);
  for (let i = 0; i < nStars; i++) {
    const s = STARS[i];
    const nl = makeLabel(s.zh, '#dbe7ff', 0.20, { fontSize: 64 });
    eq.add(nl);
    nameLabels[i] = nl;
    if (s.mansion) {
      const ml = makeLabel(s.mansionZh, '#f2c45e', 0.32, { fontSize: 110 });
      eq.add(ml);
      mansionLabels[i] = ml;
    }
  }

  // 默认观测目标（天狼）的瞄准环
  const targetRing = makeReticle();
  eq.add(targetRing);

  // 北斗连线
  {
    const pairs = [
      ['dubhe', 'merak'], ['merak', 'phecda'], ['phecda', 'megrez'], ['megrez', 'dubhe'],
      ['megrez', 'alioth'], ['alioth', 'mizar'], ['mizar', 'alkaid'],
    ];
    const positions = new Float32Array(pairs.length * 2 * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = reg(new THREE.LineBasicMaterial({
      color: 0x9cc0e2, transparent: true, opacity: 0.55, depthWrite: false, fog: false,
    }));
    const line = new THREE.LineSegments(g, mat);
    line.name = 'big-dipper';
    line.frustumCulled = false;
    eq.add(line);
    line.userData.pairs = pairs.map(([a, b]) => [starIndex.get(a), starIndex.get(b)]);
  }

  /* ===================== 天顶轴、天极轴、中心观测者 ===================== */

  // 铅垂轴（天顶—天底）
  {
    const g = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -R * 1.02, 0), new THREE.Vector3(0, R * 1.02, 0),
    ]);
    const mat = reg(new THREE.LineDashedMaterial({
      color: 0xa9c4d6, dashSize: 0.14, gapSize: 0.10,
      transparent: true, opacity: 0.42, depthWrite: false, fog: false,
    }));
    const axis = new THREE.Line(g, mat);
    axis.computeLineDistances();
    axis.name = 'zenith-axis';
    root.add(axis);
  }

  // 天球极轴（NCP—SCP）
  {
    const g = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -R * 1.02, 0), new THREE.Vector3(0, R * 1.02, 0),
    ]);
    const mat = reg(new THREE.LineDashedMaterial({
      color: 0xffd27a, dashSize: 0.14, gapSize: 0.10,
      transparent: true, opacity: 0.48, depthWrite: false, fog: false,
    }));
    const axis = new THREE.Line(g, mat);
    axis.computeLineDistances();
    axis.name = 'polar-axis';
    eq.add(axis);
  }

  // 中心观测者（剖视时可见）
  const observer = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xffe2a0 }),
  );
  observer.name = 'observer';
  observer.renderOrder = 10;
  root.add(observer);

  // 纬度弧：北天极（或南天极）在本地子午面上的高度 = |φ|
  const latArc = (() => {
    const n = 48;
    const positions = new Float32Array(n * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = reg(new THREE.LineBasicMaterial({
      color: 0xd0a65a, transparent: true, opacity: 0.8, depthWrite: false, fog: false,
    }));
    const line = new THREE.Line(g, mat);
    line.name = 'latitude-arc';
    root.add(line);
    return line;
  })();

  /* ===================== 热点 ===================== */

  const hotspotGeo = new THREE.SphereGeometry(0.065, 14, 10);
  const hotspotMat = new THREE.MeshBasicMaterial({
    color: 0xe0b060, transparent: true, opacity: 0.94, depthTest: false,
  });
  const hotspots = [];
  function addHotspot(id, parent, x, y, z) {
    const m = new THREE.Mesh(hotspotGeo, hotspotMat);
    m.position.set(x, y, z);
    m.renderOrder = 999;
    m.userData.hotspot = id;
    parent.add(m);
    hotspots.push(m);
    return m;
  }

  const hs = {
    armillary: addHotspot('armillary', root, 0, R * 1.06, 0),
    sky: addHotspot('sky', eq, 0, 0, 0),
    equator: addHotspot('equator', root, 0, R * 0.9, 0),
    ecliptic: addHotspot('ecliptic', eq, 0, 0, 0),
    meridian: addHotspot('meridian', root, 0, 0.08, -R * 1.06),
    mansion: addHotspot('mansion', eq, 0, 0, 0),
    horizon: addHotspot('horizon', root, R * 1.06, 0.08, 0),
    precession: addHotspot('precession', eq, 0, R * 1.045, 0),
  };

  /* ===================== 剖切 ===================== */

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
  let clipOn = false;
  let clipZ = 0;
  let lastKey = '';

  function setClipping(on, zPos) {
    clipOn = !!on;
    clipZ = Number(zPos) || 0;
    clipPlane.constant = clipZ;
    for (const m of clipMats) {
      m.clippingPlanes = clipOn ? [clipPlane] : null;
      m.clipShadows = clipOn;
      m.needsUpdate = true;
    }
    starMat.uniforms.uClipOn.value = clipOn ? 1 : 0;
    starMat.uniforms.uClipZ.value = clipZ;
    lastKey = '';
  }

  /* ===================== 每帧/改参更新 ===================== */

  const _v1 = new THREE.Vector3();
  const _v2 = new THREE.Vector3();
  const _v3 = new THREE.Vector3();
  const _m4 = new THREE.Matrix4();

  function quatFromBasis(B) {
    _v1.set(B.x[0], B.x[1], B.x[2]);
    _v2.set(B.y[0], B.y[1], B.y[2]);
    _v3.set(B.z[0], B.z[1], B.z[2]);
    _m4.makeBasis(_v1, _v2, _v3);
    return new THREE.Quaternion().setFromRotationMatrix(_m4);
  }

  function starDir(star) {
    const v = equatorialUnitVector(star.ra * DEG, star.dec * DEG);
    return v;
  }

  function labelVisible(star, zoomed, B) {
    if (!star.visible) return false;
    if (!clipOn) return true;
    const v = starDir(star);
    const z = (B.x[2] * v[0] + B.y[2] * v[1] + B.z[2] * v[2]) * R * zoomed;
    return z <= clipZ;
  }

  function update(dt, d) {
    const key = [
      d.year, d.lat, d.hour, sim.p.names ? 1 : 0, sim.p.mansions ? 1 : 0, clipOn ? 1 : 0, clipZ,
    ].join('|');
    if (key === lastKey) return;
    lastKey = key;

    const latRad = d.lat * DEG;
    const lstRad = localSiderealTimeRad(d.hour);
    const B = equatorialBasis(latRad, lstRad);
    eq.quaternion.copy(quatFromBasis(B));

    // 恒星点：位置 / 大小
    for (let i = 0; i < nStars; i++) {
      const s = d.stars[i];
      const v = starDir(s);
      const rr = R * 1.004;
      starPositions[i * 3] = v[0] * rr;
      starPositions[i * 3 + 1] = v[1] * rr;
      starPositions[i * 3 + 2] = v[2] * rr;
      const magSize = Math.max(0.35, Math.min(1.6, 1.35 - 0.18 * s.mag));
      starSizes[i] = s.visible ? magSize : 0;
    }
    starGeo.attributes.position.needsUpdate = true;
    starGeo.attributes.aSize.needsUpdate = true;
    starGeo.computeBoundingSphere();

    // 恒星标签
    const showNames = !!sim.p.names;
    const showMansions = !!sim.p.mansions;
    for (let i = 0; i < nStars; i++) {
      const s = d.stars[i];
      const v = starDir(s);
      const nl = nameLabels[i];
      if (nl) {
        nl.position.set(v[0] * R * 1.04, v[1] * R * 1.04, v[2] * R * 1.04);
        nl.visible = showNames && labelVisible(s, 1.04, B);
      }
      const ml = mansionLabels[i];
      if (ml) {
        ml.position.set(v[0] * R * 1.09, v[1] * R * 1.09, v[2] * R * 1.09);
        ml.visible = showMansions && labelVisible(s, 1.09, B);
      }
    }

    // 默认观测目标（天狼）的瞄准环
    {
      const s = d.targetStar;
      const v = starDir(s);
      targetRing.position.set(v[0] * R * 1.02, v[1] * R * 1.02, v[2] * R * 1.02);
      targetRing.visible = labelVisible(s, 1.02, B);
    }

    // 北斗连线
    const dip = eq.getObjectByName('big-dipper');
    if (dip) {
      const pairs = dip.userData.pairs;
      const pos = dip.geometry.attributes.position;
      let allVisible = true;
      for (const [a, b] of pairs) {
        if (!d.stars[a].visible || !d.stars[b].visible) allVisible = false;
      }
      for (let k = 0; k < pairs.length; k++) {
        const [a, b] = pairs[k];
        const va = starDir(d.stars[a]);
        const vb = starDir(d.stars[b]);
        const rr = R * 1.004;
        pos.setXYZ(k * 2, va[0] * rr, va[1] * rr, va[2] * rr);
        pos.setXYZ(k * 2 + 1, vb[0] * rr, vb[1] * rr, vb[2] * rr);
      }
      pos.needsUpdate = true;
      dip.visible = allVisible;
    }

    // 天极—勾陈一
    {
      const p = d.polarisStar;
      const v = starDir(p);
      const a = poleLine.geometry.attributes.position;
      a.setXYZ(0, 0, R * 1.015, 0);
      a.setXYZ(1, v[0] * R * 1.015, v[1] * R * 1.015, v[2] * R * 1.015);
      a.needsUpdate = true;
      poleLine.geometry.computeBoundingSphere();
      poleLine.computeLineDistances();
    }

    // 标签（天极/黄极）在剖切时隐藏（按场景 z）
    {
      const nz = (B.x[2] * 0 + B.y[2] * 1 + B.z[2] * 0) * R * 1.07;
      ncpLabel.visible = !clipOn || nz <= clipZ;
      const nv = [nepV.x, nepV.y, nepV.z];
      const nz2 = (B.x[2] * nv[0] + B.y[2] * nv[1] + B.z[2] * nv[2]) * R * 1.07;
      nepLabel.visible = !clipOn || nz2 <= clipZ;
    }
    // 方位标签在剖切时隐藏（静态）
    for (const sp of compass) {
      sp.visible = !clipOn || sp.position.z <= clipZ;
    }

    // 纬度弧：从地平（0°）到可见天极（NCP 或 SCP）的高度
    {
      const n = latArc.geometry.attributes.position.count;
      const poleAlt = Math.abs(d.lat);
      const az = d.lat >= 0 ? 0 : 180;    // 北天极 / 南天极
      const rr = R * 1.08;
      for (let i = 0; i < n; i++) {
        const alt = (i / (n - 1)) * poleAlt;
        const h = horizonUnitVector(alt * DEG, az * DEG);
        latArc.geometry.attributes.position.setXYZ(i, h[0] * rr, h[1] * rr, h[2] * rr);
      }
      latArc.geometry.attributes.position.needsUpdate = true;
      latArc.geometry.computeBoundingSphere();
      latArc.visible = poleAlt > 0.05;
    }

    // 热点：可动的那几个
    {
      // 最亮的可见星
      let bright = null;
      for (const s of d.stars) {
        if (!s.visible) continue;
        if (!bright || s.mag < bright.mag) bright = s;
      }
      bright = bright || d.targetStar;
      let v = starDir(bright);
      hs.sky.position.set(v[0] * R * 1.04, v[1] * R * 1.04, v[2] * R * 1.04);

      // 最高的命中宿星
      let mstar = null;
      for (const s of d.stars) {
        if (!s.mansion || !s.visible) continue;
        if (!mstar || s.alt > mstar.alt) mstar = s;
      }
      mstar = mstar || d.mansionStars[0] || bright;
      v = starDir(mstar);
      hs.mansion.position.set(v[0] * R * 1.04, v[1] * R * 1.04, v[2] * R * 1.04);

      // 黄道上最高的点
      let best = null;
      for (let lon = 0; lon < 360; lon += 3) {
        const p = eclipticToEquatorial(lon * DEG, 0);
        const aa = altAz(p.ra, p.dec, latRad, lstRad);
        if (!best || aa.alt > best.alt) best = { p, alt: aa.alt };
      }
      const ev = equatorialUnitVector(best.p.ra, best.p.dec);
      hs.ecliptic.position.set(ev[0] * R * 1.04, ev[1] * R * 1.04, ev[2] * R * 1.04);

      // 赤道的上中天：h = 90° − |φ|，方位 180°（北纬）或 0°（南纬）
      {
        const alt = (90 - Math.abs(d.lat)) * DEG;
        const az = (d.lat >= 0 ? 180 : 0) * DEG;
        const h = horizonUnitVector(alt, az);
        hs.equator.position.set(h[0] * R * 1.03, h[1] * R * 1.03, h[2] * R * 1.03);
      }

      // 岁差热点：放在可见的那个天极
      if (d.lat >= 0) hs.precession.position.set(0, R * 1.045, 0);
      else hs.precession.position.set(0, -R * 1.045, 0);
    }
  }

  const world = {
    root,
    hotspots,
    eq,
    starPoints,
    update,
    setClipping,
    onParam() { lastKey = ''; },
  };

  // 先按初始参数摆好，保证首帧（在 animate 之前）就是对的。
  update(0, sim.derive());
  return world;
}
