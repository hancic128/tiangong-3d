/**
 * 渲染冒烟测试：无头 Chromium 载入页面，检查报错、读数是否刷新、交互是否可用，并截图。
 * 用法：node test/render.test.mjs
 */
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8137;
const EXEC = '/root/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const SHOTS = path.join(ROOT, 'test', 'shots');

let fails = 0;
const ok = (c, l, x = '') => {
  console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`);
  if (!c) fails++;
};

const server = spawn('node', [path.join(ROOT, 'tools', 'serve.mjs'), String(PORT)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 700));

fs.mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch({
  executablePath: EXEC,
  args: [
    '--no-sandbox', '--disable-setuid-sandbox',
    '--use-gl=angle', '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--disable-dev-shm-usage',
  ],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });

const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));

console.log('\n【A】载入');
await page.goto(`http://127.0.0.1:${PORT}/viewer.html`, { waitUntil: 'load', timeout: 30000 });
await page.waitForFunction(() => window.__tg !== undefined, { timeout: 25000 });
ok(true, '页面载入并完成初始化');

await page.waitForTimeout(2500);

console.log('\n【B】运行时无错误');
const fatal = errors.filter((e) => !/favicon|404/i.test(e));
ok(fatal.length === 0, '无控制台错误', fatal.slice(0, 4).join(' | '));

console.log('\n【B2】目录页');
{
  const p2 = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errs2 = [];
  p2.on('console', (m) => { if (m.type() === 'error') errs2.push(m.text()); });
  p2.on('pageerror', (e) => errs2.push(e.message));
  await p2.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load', timeout: 30000 });
  await p2.waitForTimeout(800);
  const n = await p2.evaluate(() => document.querySelectorAll('#grid .card').length);
  ok(n >= 12, '目录页渲染卡片', String(n));
  const ready = await p2.evaluate(() => [...document.querySelectorAll('#grid .card.ready')].map((c) => c.getAttribute('href')));
  for (const id of ['shuidui', 'tongche', 'shuipai', 'longgushuiche', 'fengche', 'zaozhu', 'huaji', 'yao', 'jingyan', 'zhouche', 'zaotang', 'guanxiang', 'yuelv', 'mo', 'qunie', 'fanshi', 'yezhu', 'zhisi', 'chuiduan', 'haiyan', 'gaoye', 'zhangshi', 'zhuyu', 'jiabing']) {
    ok(ready.some((h) => h.includes(id)), `目录已上线：${id}`);
  }
  const btns = await p2.evaluate(() => document.querySelectorAll('#filters .fbtn').length);
  ok(btns >= 2, '分类筛选按钮', String(btns));
  const img = await p2.evaluate(() => {
    const im = document.querySelector('#grid .card.ready img');
    return im ? im.getAttribute('src') : null;
  });
  ok(!!img, '预览图已配置', String(img));
  const clean = errs2.filter((e) => !/favicon|404/i.test(e));
  ok(clean.length === 0, '目录页无错误', clean.slice(0, 3).join(' | '));
  await p2.screenshot({ path: path.join(SHOTS, 'catalog.png') });
  await p2.close();
}

console.log('\n【C】场景有内容');
const counts = await page.evaluate(() => {
  let meshes = 0, points = 0;
  window.__tg.scene.traverse((o) => {
    if (o.isMesh) meshes++;
    if (o.isPoints) points++;
  });
  return { meshes, points, pestles: window.__tg.world.PESTLE_GROUPS.length, hotspots: window.__tg.world.hotspots.length };
});
ok(counts.meshes > 120, `场景网格数 ${counts.meshes}`, '');
ok(counts.pestles === 4, `生成 4 副碓`, String(counts.pestles));
ok(counts.hotspots === 10, `10 个热点标记`, String(counts.hotspots));

console.log('\n【D】仿真在跑');
const s1 = await page.evaluate(() => ({ t: window.__tg.sim.time, th: window.__tg.sim.theta }));
await page.waitForTimeout(5000);
const s2 = await page.evaluate(() => ({ t: window.__tg.sim.time, th: window.__tg.sim.theta }));
ok(s2.t > s1.t, '仿真时间推进', `${s1.t.toFixed(2)} → ${s2.t.toFixed(2)}`);
ok(s2.th !== s1.th, '轮轴在转', `θ ${s1.th.toFixed(2)} → ${s2.th.toFixed(2)}`);

console.log('\n【E】读数面板刷新');
const ro = await page.evaluate(() => {
  const out = {};
  document.querySelectorAll('#readouts .ro').forEach((n) => {
    out[n.querySelector('.k').textContent] = n.querySelector('.v').textContent;
  });
  return out;
});
ok(ro['水轮转速'] && ro['水轮转速'] !== '—', '转速读数有值', ro['水轮转速']);
ok(ro['舂击频率'] && ro['舂击频率'] !== '—', '舂击频率读数有值', ro['舂击频率']);
ok(ro['单次冲击能'] && ro['单次冲击能'] !== '—', '冲击能读数有值', ro['单次冲击能']);

console.log('\n【F】参数联动：改流量 → 转速变化');
const rpmOf = () => page.evaluate(() => window.__tg.sim.derive().rpm);
const before = await rpmOf();
await page.evaluate(() => {
  const s = window.__tg.sim;
  s.set('gate', 20);
});
await page.waitForTimeout(900);
const after = await rpmOf();
ok(after < before, '减小流量后转速下降', `${before.toFixed(2)} → ${after.toFixed(2)} rpm`);
await page.evaluate(() => window.__tg.sim.set('gate', 62));

console.log('\n【G】减少臼数 → 重建几何且转速上升');
await page.evaluate(() => {
  const s = window.__tg.sim;
  s.set('N', 2);
  window.__tg.world.rebuildPestles();
  window.__tg.world.rebuildCams();
});
await page.waitForTimeout(600);
const g2 = await page.evaluate(() => ({
  pestles: window.__tg.world.PESTLE_GROUPS.length,
  rpm: window.__tg.sim.derive().rpm,
}));
ok(g2.pestles === 2, '场景重建为 2 副碓', String(g2.pestles));
ok(g2.rpm > before, '减臼后转速上升', `${before.toFixed(2)} → ${g2.rpm.toFixed(2)} rpm`);
await page.evaluate(() => {
  window.__tg.sim.set('N', 4);
  window.__tg.world.rebuildPestles();
  window.__tg.world.rebuildCams();
});
await page.waitForTimeout(400);

console.log('\n【H】剖切');
await page.evaluate(() => { document.querySelector('#clipOn').click(); });
await page.waitForTimeout(400);
const clipped = await page.evaluate(() => {
  const m = window.__tg.world.root.getObjectByProperty('type', 'Group');
  let planes = 0;
  window.__tg.scene.traverse((o) => { if (o.material && o.material.clippingPlanes && o.material.clippingPlanes.length) planes++; });
  return planes;
});
ok(clipped > 20, '剖切面已施加到材质', `${clipped} 个材质`);
await page.evaluate(() => { document.querySelector('#clipOn').click(); });

console.log('\n【I】视角预设');
for (const v of ['wheel', 'cam', 'pestle', 'section', 'overview']) {
  await page.evaluate((n) => window.__tg.goView(n), v);
  await page.waitForTimeout(950);
}
ok(true, '五个视角切换无异常');

console.log('\n【J】热点拾取');
const picked = await page.evaluate(() => {
  window.__tg.selectPart('pestle');
  return document.querySelector('#tabPart').textContent.includes('石杵');
});
ok(picked, '点击热点后右栏切换到该部件');

console.log('\n【K】截图');
const views = [
  ['overview', null], ['wheel', null], ['cam', null], ['pestle', null], ['section', null],
];
for (const [name] of views) {
  await page.evaluate((n) => window.__tg.snapView(n), name);
  if (name === 'section') {
    await page.evaluate(() => { const c = document.querySelector('#clipOn'); if (!c.checked) c.click(); });
  }
  await page.waitForTimeout(1400);
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
  console.log(`  · ${name}.png`);
  if (name === 'section') {
    await page.evaluate(() => { const c = document.querySelector('#clipOn'); if (c.checked) c.click(); });
  }
}

await page.close();

console.log('\n【L】筒车器物页');
{
  const p3 = await browser.newPage({ viewport: { width: 1400, height: 800 } });
  const errs3 = [];
  p3.on('console', (m) => { if (m.type() === 'error') errs3.push(m.text()); });
  p3.on('pageerror', (e) => errs3.push(e.message));
  await p3.goto(`http://127.0.0.1:${PORT}/viewer.html?a=tongche`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p3.waitForFunction(() => window.__tg, { timeout: 30000 });
  await p3.waitForTimeout(1500);
  const info = await p3.evaluate(() => ({
    title: document.title,
    rpm: +window.__tg.sim.derive().rpm.toFixed(2),
    q: +window.__tg.sim.derive().qLiftH.toFixed(1),
    parts: document.querySelectorAll('#tabPart .partHead').length,
    views: document.querySelectorAll('[data-view]').length,
    meshes: (() => { let n = 0; window.__tg.scene.traverse((o) => { if (o.isMesh) n++; }); return n; })(),
  }));
  ok(info.title.includes('筒车'), '标题为筒车', info.title);
  ok(info.rpm > 0, '筒车在转', `${info.rpm} rpm`);
  ok(info.q > 0, '筒车在提水', `${info.q} m³/h`);
  ok(info.parts === 1, '默认显示部件卡');
  ok(info.views === 5, '视角按钮 5 个');
  ok(info.meshes > 100, '筒车场景网格数', String(info.meshes));
  await p3.evaluate(() => window.__tg.sim.set('brake', 1));
  await p3.waitForTimeout(400);
  const rpmBrake = await p3.evaluate(() => window.__tg.sim.derive().rpm);
  ok(rpmBrake === 0, '拴木止轮后不转');
  const clean3 = errs3.filter((e) => !/favicon|404/i.test(e));
  ok(clean3.length === 0, '筒车页无错误', clean3.slice(0, 3).join(' | '));
  await p3.screenshot({ path: path.join(SHOTS, 'tongche.png') });
  await p3.close();
}

console.log('\n【M】其余器物');
for (const id of ['shuipai', 'longgushuiche', 'fengche', 'zaozhu', 'huaji', 'yao', 'jingyan', 'zhouche', 'zaotang', 'guanxiang', 'yuelv', 'mo', 'qunie', 'fanshi', 'yezhu', 'zhisi', 'chuiduan', 'haiyan', 'gaoye', 'zhangshi', 'zhuyu', 'jiabing']) {
  const p4 = await browser.newPage({ viewport: { width: 1200, height: 720 } });
  const errs4 = [];
  p4.on('console', (m) => { if (m.type() === 'error') errs4.push(m.text()); });
  p4.on('pageerror', (e) => errs4.push(e.message));
  try {
    await p4.goto(`http://127.0.0.1:${PORT}/viewer.html?a=${id}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await p4.waitForFunction(() => window.__tg !== undefined, { timeout: 60000 });
    await p4.waitForTimeout(1500);
    const info4 = await p4.evaluate(() => ({
      title: document.title,
      rpm: window.__tg.sim.derive().rpm,
      parts: document.querySelectorAll('#tabPart .partHead').length,
      views: document.querySelectorAll('[data-view]').length,
      meshes: (() => { let n = 0; window.__tg.scene.traverse((o) => { if (o.isMesh || o.isPoints || o.isSprite || o.isLine || o.isLineSegments) n++; }); return n; })(),
    }));
    ok(info4.parts === 1, `${id}: 默认部件卡`, String(info4.parts));
    ok(info4.views >= 3, `${id}: 视角预设`, String(info4.views));
    ok(info4.meshes > 50, `${id}: 可渲染对象数`, String(info4.meshes));
    const clean4 = errs4.filter((e) => !/favicon|404/i.test(e));
    ok(clean4.length === 0, `${id}: 无运行时错误`, clean4.slice(0, 2).join(' | '));
  } catch (e) {
    ok(false, `${id}: 载入失败`, e.message.split('\n')[0]);
  } finally {
    await p4.close();
  }
}

const late = errors.filter((e) => !/favicon|404/i.test(e));
ok(late.length === 0, '全流程无运行时错误', late.slice(0, 4).join(' | '));

await browser.close();
server.kill();
console.log(fails === 0 ? '\n渲染测试全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
