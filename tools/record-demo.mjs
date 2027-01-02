/**
 * 生成 README 用的演示录屏。
 *
 *   node tools/record-demo.mjs [输出目录]
 *
 * 做法：用 Playwright 依次走一遍「目录页 → 几件器物 → 交互 → 回目录」，
 * 期间连续截图（page.screenshot），再用系统 ffmpeg 拼成 mp4 / gif。
 * 之所以不用 Playwright 的 recordVideo：它自带 ffmpeg 要另装，而系统里通常已经有 ffmpeg。
 *
 * 产出：
 *   docs/demo.mp4        H.264，小体积，README 里直接可播
 *   docs/demo.gif        缩略动图（一段 12 秒的精华）
 *
 * 需要系统 ffmpeg（macOS: brew install ffmpeg）。
 */
import { chromium } from 'playwright-core';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findChrome, HEADLESS_ARGS } from './chrome.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'docs'));
const MP4 = path.join(OUT, 'demo.mp4');
const GIF = path.join(OUT, 'demo.gif');

const W = 1600, H = 900;
const PORT = 8390 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT}`;
const FRAMES = path.join(OUT, '.frames');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- 起静态服务 ---------- */

const server = spawn(process.execPath, [path.join(ROOT, 'tools/serve.mjs'), String(PORT)], { stdio: 'ignore' });
await sleep(900);

/* ---------- 准备帧目录 ---------- */

fs.rmSync(FRAMES, { recursive: true, force: true });
fs.mkdirSync(FRAMES, { recursive: true });
const KEPT = path.join(OUT, '.frames-kept');
fs.rmSync(KEPT, { recursive: true, force: true });

let nFrames = 0;

const browser = await chromium.launch({ executablePath: findChrome(), args: HEADLESS_ARGS });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });

/* CDP 截屏流：比 page.screenshot 快得多，能跟上 WebGL 的实时动画 */
const cdp = await page.context().newCDPSession(page);
let capturing = false;
cdp.on('Page.screencastFrame', async (frame) => {
  if (capturing) {
    fs.writeFileSync(
      path.join(FRAMES, `f${String(nFrames).padStart(5, '0')}.jpg`),
      Buffer.from(frame.data, 'base64'),
    );
    nFrames++;
  }
  try { await cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }); } catch { /* ignore */ }
});

await cdp.send('Page.startScreencast', {
  format: 'jpeg', quality: 82, maxWidth: 1280, maxHeight: 720, everyNthFrame: 1,
});
capturing = true;

const tStart = Date.now();

/** 等等页面稳定：__tg 就绪（目录页没有 __tg，等 load 即可） */
async function go(url, waitForTg = true) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  if (waitForTg) {
    await page.waitForFunction(() => window.__tg !== undefined, { timeout: 60000 }).catch(() => {});
  }
  await sleep(400);
}

try {
  /* 1 · 目录页 */
  await page.goto(`${BASE}/`, { waitUntil: 'load', timeout: 60000 });
  await sleep(2600);
  await page.evaluate(() => window.scrollTo({ top: 420, behavior: 'smooth' }));
  await sleep(1800);
  await page.evaluate(() => window.scrollTo({ top: 0 }));
  await sleep(700);

  /* 2 · 水碓：全景 → 拨板 → 剖视 */
  await go(`${BASE}/viewer.html?a=shuidui`);
  await sleep(3600);
  await page.evaluate(() => window.__tg.goView('cam'));
  await sleep(2400);
  await page.evaluate(() => window.__tg.goView('section'));
  await sleep(2800);
  await page.evaluate(() => {
    const c = document.querySelector('#clipOn');
    if (c.checked) c.click();
    window.__tg.goView('overview');
  });
  await sleep(1500);
  await page.evaluate(() => window.__tg.selectPart('pestle'));
  await sleep(1600);

  /* 3 · 石碾（新） */
  await go(`${BASE}/viewer.html?a=shinian`);
  await sleep(3000);
  await page.evaluate(() => window.__tg.goView('roller'));
  await sleep(3000);

  /* 4 · 矾（新） */
  await go(`${BASE}/viewer.html?a=fan`);
  await sleep(3000);
  await page.evaluate(() => window.__tg.goView('section'));
  await sleep(2500);

  /* 5 · 铜（新） */
  await go(`${BASE}/viewer.html?a=tong`);
  await sleep(3000);

  /* 6 · 红花（新） */
  await go(`${BASE}/viewer.html?a=honghua`);
  await sleep(2800);

  /* 7 · 倍速下拉 */
  await page.click('#speedDD .ddBtn');
  await sleep(1100);
  await page.keyboard.press('Escape');
  await sleep(500);

  /* 8 · 回目录收尾 */
  await page.goto(`${BASE}/`, { waitUntil: 'load', timeout: 60000 });
  await sleep(2000);
} finally {
  capturing = false;
  try { await cdp.send('Page.stopScreencast'); } catch { /* ignore */ }
  await browser.close();
  try { server.kill(); } catch { /* ignore */ }
}

const seconds = (Date.now() - tStart) / 1000;
console.log(`捕获 ${nFrames} 帧 / ${seconds.toFixed(1)} s`);

/* 去掉「正在构建场景…」的转场帧（软件渲染下每次载入要好几秒，留着太拖沓）。
   判据：载入画面几乎纯黑，jpeg 文件明显比真实场景小。 */
const files = fs.readdirSync(FRAMES).filter((f) => f.endsWith('.jpg')).sort();
const kept = files.filter((f) => fs.statSync(path.join(FRAMES, f)).size > 30000);
console.log(`去掉 ${files.length - kept.length} 张载入帧，留下 ${kept.length} 张`);
const SHOT_FPS = 12;

/* ---------- ffmpeg 合成 ---------- */

const run = (args) => {
  const r = spawnSync('ffmpeg', ['-y', ...args], { stdio: ['ignore', 'ignore', 'pipe'] });
  if (r.status !== 0) console.warn('ffmpeg 失败:', r.stderr?.toString().slice(-600));
  return r.status === 0;
};

// 把留下的帧重命名成一个连续序列，按固定帧率编码
fs.mkdirSync(KEPT, { recursive: true });
kept.forEach((f, i) => fs.copyFileSync(path.join(FRAMES, f), path.join(KEPT, `f${String(i).padStart(5, '0')}.jpg`)));

// mp4
run([
  '-framerate', String(SHOT_FPS),
  '-i', path.join(KEPT, 'f%05d.jpg'),
  '-vf', 'scale=1280:-2,fps=30',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '26',
  '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an',
  MP4,
]);
console.log('mp4 ->', MP4);

// gif：取「目录 → 水碓 → 剖视」这一段做封面动图
run([
  '-ss', '1.5', '-t', '13',
  '-i', MP4,
  '-vf', 'fps=12,scale=680:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=4',
  '-loop', '0', GIF,
]);
console.log('gif ->', GIF);

fs.rmSync(FRAMES, { recursive: true, force: true });
fs.rmSync(KEPT, { recursive: true, force: true });

for (const f of [MP4, GIF]) {
  if (fs.existsSync(f)) console.log(`  ${path.basename(f)}  ${(fs.statSync(f).size / 1024 / 1024).toFixed(2)} MB`);
}
