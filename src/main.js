/**
 * 入口：渲染器、场景、相机、交互、主循环。
 *
 * 渲染器说明：刻意使用 WebGLRenderer 而非 WebGPURenderer。
 * three r186 起官方文档默认 WebGPU + TSL，但自定义 GLSL ShaderMaterial
 * 在 WebGPURenderer 上不渲染，迁移意味着整段着色器改写为 TSL。
 * 本教具的水面用了自写 GLSL，故保留 WebGL2 路径以保证开箱即用。
 * 详见 README「迁移说明」。
 */

import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { findArtifact, DEFAULT_ARTIFACT } from './artifacts/index.js';
import { initUI } from './ui.js';
import { initDropdown, initSwitch, syncRangeFill } from './widgets.js';

const $ = (s) => document.querySelector(s);

/* ---------------- 渲染器 ---------------- */

const canvas = $('#view');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  $('#loading').innerHTML = '<span>当前浏览器无法创建 WebGL 上下文。</span>';
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.28;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.localClippingEnabled = true;

/* ---------------- 场景 ---------------- */

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa8b6b8);
scene.fog = new THREE.Fog(0xa8b6b8, 30, 96);

const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 200);
camera.position.set(7.2, 3.05, 7.6);

const controls = new OrbitControls(camera, canvas);
controls.target.set(2.0, 1.30, -0.85);
controls.enableDamping = true;
controls.dampingFactor = 0.075;
controls.minDistance = 1.4;
controls.maxDistance = 34;
controls.maxPolarAngle = Math.PI * 0.495;

/* ---------------- 光照 ---------------- */

const hemi = new THREE.HemisphereLight(0xc6dce8, 0x8a7454, 0.72);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xffe4bb, 3.05);
sun.position.set(6.5, 11.5, 9.5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -14;
sun.shadow.camera.right = 14;
sun.shadow.camera.top = 14;
sun.shadow.camera.bottom = -10;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 48;
sun.shadow.bias = -0.0008;
sun.shadow.normalBias = 0.022;
scene.add(sun);
scene.add(sun.target);
sun.target.position.set(2, 0.8, -1);

const fill = new THREE.DirectionalLight(0xa8c6da, 0.85);
fill.position.set(-7, 4.5, -7);
scene.add(fill);

/* ---------------- 模型与仿真 ---------------- */

// ?a=<id> 选择器物；未指定则用默认件
const params = new URLSearchParams(location.search);
const ART = findArtifact(params.get('a') || DEFAULT_ARTIFACT);
const { data: DATA } = ART;

document.title = `${DATA.META.title} · ${DATA.META.book}`;
// 按器物更新 meta（viewer.html 里的静态文案只是兜底）
{
  const desc = DATA.META.description || DATA.META.subtitle || '';
  const md = document.querySelector('meta[name="description"]');
  if (md) md.setAttribute('content', desc);
  const ogT = document.querySelector('meta[property="og:title"]');
  if (ogT) ogT.setAttribute('content', `${DATA.META.title} · ${DATA.META.book}`);
  const ogD = document.querySelector('meta[property="og:description"]');
  if (ogD) ogD.setAttribute('content', desc);
}
const h1 = document.querySelector('.titles h1');
const sub = document.querySelector('.titles p');
if (h1) h1.textContent = DATA.META.title;
if (sub) sub.textContent = `${DATA.META.subtitle} · ${DATA.META.author}`;

// 反馈入口：按器物标题与地址预填 GitHub Issue
{
  const fb = document.getElementById('btnFeedback');
  if (fb) {
    const title = `[${DATA.META.title}] 反馈`;
    const body = [
      `**器物**：${DATA.META.title}（${DATA.META.chapter}）`,
      `**页面**：${location.origin}${location.pathname}${location.search}`,
      '',
      '**我看到的**：',
      '',
      '**我期望的**：',
      '',
      '**浏览器 / 设备**：',
    ].join('\n');
    fb.href = 'https://github.com/hancic128/tiangong-3d/issues/new?title=' +
      encodeURIComponent(title) + '&body=' + encodeURIComponent(body) + '&labels=feedback';
  }
}

const sim = new ART.Sim();
const world = ART.build(scene, sim);

const ui = initUI({
  sim,
  data: DATA,
  hooks: {
    onParam(id, value) { world.onParam?.(id, value); },
    onPassage() {},
  },
});

/* ---------------- 热点标签 ---------------- */

const labelsBox = $('#labels');
const labelEls = world.hotspots.map((m) => {
  const d = document.createElement('div');
  d.className = 'hot';
  d.innerHTML = `<div class="dot"></div><div class="lb">${DATA.PARTS.find((p) => p.id === m.userData.hotspot)?.name || ''}</div>`;
  d.addEventListener('click', (e) => { e.stopPropagation(); selectPart(m.userData.hotspot); });
  labelsBox.appendChild(d);
  return { el: d, mesh: m };
});

let selected = null;
function selectPart(id) {
  selected = id;
  ui.showPart(id);
  labelEls.forEach((l) => l.el.classList.toggle('sel', l.mesh.userData.hotspot === id));
}

/* ---------------- 射线拾取 ---------------- */

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let downXY = null;

canvas.addEventListener('pointerdown', (e) => { downXY = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', (e) => {
  if (!downXY) return;
  const moved = Math.hypot(e.clientX - downXY[0], e.clientY - downXY[1]);
  downXY = null;
  if (moved > 5) return;
  ndc.x = (e.clientX / innerWidth) * 2 - 1;
  ndc.y = -(e.clientY / innerHeight) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(world.hotspots, false);
  if (hits.length) selectPart(hits[0].object.userData.hotspot);
});

/* ---------------- 视角预设 ---------------- */

const VIEWS = Object.fromEntries((ART.views || []).map((v) => [v.id, v]));
const VIEW_LIST = ART.views || [];

let camAnim = null;
function goView(name) {
  const v = VIEWS[name];
  if (!v) return;
  camAnim = {
    t: 0, dur: 0.85,
    p0: camera.position.clone(), p1: new THREE.Vector3(...v.pos),
    t0: controls.target.clone(), t1: new THREE.Vector3(...v.tgt),
  };
  document.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
  const clipOn = $('#clipOn');
  if (v.clip && !clipOn.checked) { clipOn.checked = true; applyClip(); }
}
// 视角按钮由器物提供，动态生成
{
  const box = $('#viewBtns');
  for (const v of VIEW_LIST) {
    const b = document.createElement('button');
    b.className = 'chip';
    b.dataset.view = v.id;
    b.textContent = v.label;
    b.addEventListener('click', () => goView(v.id));
    box.appendChild(b);
  }
}

/** 立即到位（不做过渡），供截图与程序化调用。 */
function snapView(name) {
  const v = VIEWS[name];
  if (!v) return;
  camAnim = null;
  camera.position.set(...v.pos);
  controls.target.set(...v.tgt);
  controls.update();
  document.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
}

/* ---------------- 剖切 ---------------- */

const clipOn = $('#clipOn');
const clipPos = $('#clipPos');
initSwitch(clipOn);
if (ART.clip) {
  clipPos.min = ART.clip.min;
  clipPos.max = ART.clip.max;
  if (ART.clip.def != null) clipPos.value = ART.clip.def;
}
function applyClip() {
  world.setClipping(clipOn.checked, parseFloat(clipPos.value));
}
clipOn.addEventListener('change', applyClip);
clipPos.addEventListener('input', applyClip);

/* ---------------- 播放控制 ---------------- */

const btnPlay = $('#btnPlay');
btnPlay.addEventListener('click', () => {
  sim.paused = !sim.paused;
  btnPlay.textContent = sim.paused ? '播放' : '暂停';
});
// 倍速：自定义下拉，不用原生 <select>
const speedDD = initDropdown($('#speedDD'), {
  value: '0.25',
  onChange: (v) => { sim.timeScale = parseFloat(v); },
});
sim.timeScale = parseFloat(speedDD.value);

// 滑块进度填充（--p 驱动主题色轨道）
syncRangeFill(document);

/* ---------------- 面板开关 ---------------- */

const btnLeft = $('#btnPanelLeft');
const btnRight = $('#btnPanelRight');
const isNarrow = () => window.matchMedia('(max-width: 900px)').matches;

/* 窄屏上两块面板叠在一起会挡住模型，起手先都收起来 */
if (isNarrow()) {
  $('#left').classList.add('hidden');
  $('#right').classList.add('hidden');
}

/* 窄屏上两侧面板都是底部抽屉，同开互相压住 —— 打开一个就把另一个收起来 */
function syncPanels() {
  const leftOpen = !$('#left').classList.contains('hidden');
  const rightOpen = !$('#right').classList.contains('hidden');
  btnLeft.setAttribute('aria-pressed', String(leftOpen));
  btnRight.setAttribute('aria-pressed', String(rightOpen));
}
btnLeft.addEventListener('click', () => {
  const p = $('#left');
  const willOpen = p.classList.contains('hidden');
  p.classList.toggle('hidden');
  if (willOpen && isNarrow()) $('#right').classList.add('hidden');
  syncPanels();
});
btnRight.addEventListener('click', () => {
  const p = $('#right');
  const willOpen = p.classList.contains('hidden');
  p.classList.toggle('hidden');
  if (willOpen && isNarrow()) $('#left').classList.add('hidden');
  syncPanels();
});

const btnLabels = $('#btnLabels');
btnLabels.addEventListener('click', () => {
  const off = labelsBox.classList.toggle('off');
  btnLabels.setAttribute('aria-pressed', String(!off));
});

const btnRoof = $('#btnRoof');
if (typeof world.setRoofVisible !== 'function') btnRoof.style.display = 'none';
btnRoof.addEventListener('click', () => {
  const on = btnRoof.getAttribute('aria-pressed') !== 'true';
  btnRoof.setAttribute('aria-pressed', String(on));
  world.setRoofVisible?.(on);
});

/* ---------------- 键盘 ---------------- */

addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  const key = e.key;
  if (/^[1-9]$/.test(key)) {
    const v = VIEW_LIST[Number(key) - 1];
    if (v) { goView(v.id); return; }
  }
  if (e.key === ' ') { e.preventDefault(); btnPlay.click(); }
  if (e.key === 'c' || e.key === 'C') { clipOn.checked = !clipOn.checked; applyClip(); }
  if (e.key === 'l' || e.key === 'L') btnLabels.click();
});

/* ---------------- 主循环 ---------------- */

const clock = new THREE.Clock();
const v3 = new THREE.Vector3();
let uiAccum = 0;

function animate() {
  requestAnimationFrame(animate);
  const rawDt = clock.getDelta();
  const dt = Math.min(0.05, rawDt);

  // 相机过渡
  if (camAnim) {
    camAnim.t += rawDt;
    const k = Math.min(1, camAnim.t / camAnim.dur);
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    camera.position.lerpVectors(camAnim.p0, camAnim.p1, e);
    controls.target.lerpVectors(camAnim.t0, camAnim.t1, e);
    if (k >= 1) camAnim = null;
  }

  sim.step(dt);
  const d = sim.derive();

  // 撞击 → 谷壳飞溅
  const impacts = sim.drainImpacts();
  if (impacts.length) {
    for (const im of impacts) world.burstHusks?.(im.pestle);
  }

  world.update(dt, d);
  controls.update();

  // 热点标签投影
  for (const l of labelEls) {
    l.mesh.getWorldPosition(v3);
    v3.project(camera);
    const behind = v3.z > 1;
    const x = (v3.x * 0.5 + 0.5) * innerWidth;
    const y = (-v3.y * 0.5 + 0.5) * innerHeight;
    const vis = !behind && x > -40 && x < innerWidth + 40 && y > -40 && y < innerHeight + 40;
    l.el.style.display = vis ? '' : 'none';
    if (vis) l.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%,-50%)`;
  }

  // 读数节流
  uiAccum += dt;
  if (uiAccum > 0.1) { uiAccum = 0; ui.update(d); }

  renderer.render(scene, camera);
}

/* ---------------- 尺寸 ---------------- */

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

/* ---------------- 启动 ---------------- */

sim.spinUp(60);   // 先把水轮带到稳态，打开页面机器就在转

ui.showPart((DATA.PARTS[0] || {}).id);
goView('overview');
ui.update(sim.derive());
renderer.render(scene, camera);
requestAnimationFrame(() => {
  $('#loading').classList.add('gone');
  setTimeout(() => $('#loading').remove(), 600);
});
animate();

// 调试出口
window.__tg = { sim, world, camera, controls, renderer, scene, ui, goView, snapView, selectPart };
