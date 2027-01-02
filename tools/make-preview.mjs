/**
 * 生成器物目录预览图：
 *   node tools/make-preview.mjs <artifact-id> [宽] [高]
 *
 * 行为：起本地静态服务 → 打开 viewer.html?a=<id> → 隐藏全部 UI 与热点 → snapView('overview')
 *      → 截图 PNG → 用 PIL 转成 800x450 的 JPG 存到 assets/previews/<id>.jpg
 *
 * 需要：playwright-core（devDependency）+ 本机 Chromium。
 * 可用环境变量 CHROME 指定浏览器路径；默认用 ms-playwright 缓存里的 chromium。
 */
import { chromium } from 'playwright-core';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findChrome, HEADLESS_ARGS } from './chrome.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const id = process.argv[2];
if (!id) { console.error('用法: node tools/make-preview.mjs <artifact-id>'); process.exit(1); }

const W = Number(process.argv[3] || 1600);
const H = Number(process.argv[4] || 900);
const PORT = 8400 + Math.floor(Math.random() * 300);
const CHROME = findChrome();
if (!CHROME) {
  console.error('找不到 Chromium。请安装 Chrome，或用 CHROME=/path/to/chrome 指定。');
  process.exit(1);
}

const srv = spawn(process.execPath, [path.join(ROOT, 'tools/serve.mjs'), String(PORT)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 700));

let browser;
try {
  browser = await chromium.launch({
    executablePath: CHROME,
    args: HEADLESS_ARGS,
  });
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${PORT}/viewer.html?a=${encodeURIComponent(id)}`,
    { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.__tg !== undefined, { timeout: 60000 });
  await page.waitForTimeout(2000);
  await page.evaluate(() => {
    for (const sel of ['#topbar', '#bottom', '#left', '#right', '#labels', '#loading']) {
      const el = document.querySelector(sel); if (el) el.style.display = 'none';
    }
    window.__tg.world.hotspots?.forEach((m) => { m.visible = false; });
    window.__tg.snapView?.('overview');
  });
  await page.waitForTimeout(1500);
  const previewDir = path.join(ROOT, 'assets/previews');
  fs.mkdirSync(previewDir, { recursive: true });
  const pngPath = path.join(previewDir, `${id}.png`);
  await page.screenshot({ path: pngPath });
  if (errors.length) console.warn('页面错误:', errors.slice(0, 3));
  await browser.close();

  // PNG -> 800x450 JPG（用 PIL，避免再装依赖）
  const r = spawnSync('python3', ['-c', `
from PIL import Image
im = Image.open(r"${pngPath}").convert("RGB").resize((800, 450), Image.LANCZOS)
im.save(r"${path.join(previewDir, id + '.jpg')}", "JPEG", quality=86, optimize=True)
`], { stdio: 'inherit' });
  if (r.status !== 0) console.warn('PIL 转换失败，保留 PNG');
  console.log(`preview -> assets/previews/${id}.jpg`);
} finally {
  try { await browser?.close(); } catch {}
  srv.kill();
}
