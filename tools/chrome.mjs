/**
 * 找到本机可用的 Chromium / Chrome。
 *
 * 优先级：
 *   1. 环境变量 CHROME
 *   2. playwright-core 自带的缓存（ms-playwright）
 *   3. 系统安装的 Chrome / Chromium / Edge
 *
 * 用法：import { findChrome } from '../tools/chrome.mjs';
 *        chromium.launch({ executablePath: findChrome() })
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HOME = os.homedir();

/** playwright 缓存目录（macOS / Linux / Windows 各一份） */
const PW_ROOTS = [
  path.join(HOME, 'Library/Caches/ms-playwright'),
  path.join(HOME, '.cache/ms-playwright'),
  path.join(HOME, 'AppData/Local/ms-playwright'),
  '/root/.cache/ms-playwright',
];

/** playwright 下载的浏览器可执行文件（相对缓存根） */
const PW_REL = [
  'chromium-*/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
  'chromium-*/chrome-mac-arm64/Chromium.app/Contents/MacOS/Chromium',
  'chromium-*/chrome-mac/Chromium.app/Contents/MacOS/Chromium',
  'chromium-*/chrome-linux/chrome',
  'chromium-*/chrome-linux64/chrome',
  'chromium_headless_shell-*/chrome-headless-shell-mac-arm64/chrome-headless-shell',
  'chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell',
  'chrome-win/chrome.exe',
];

/** 系统安装的浏览器 */
const SYS = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/snap/bin/chromium',
];

/** 把带一层通配的相对路径（如 chromium-xxx/chrome-linux64/chrome）展开成候选绝对路径 */
function expand(root, rel) {
  let dirs = [root];
  for (const part of rel.split('/')) {
    const next = [];
    for (const d of dirs) {
      if (part.includes('*')) {
        const rx = new RegExp(
          '^' + part.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$',
        );
        let entries = [];
        try { entries = fs.readdirSync(d); } catch { entries = []; }
        for (const e of entries) if (rx.test(e)) next.push(path.join(d, e));
      } else {
        next.push(path.join(d, part));
      }
    }
    dirs = next;
  }
  return dirs;
}

export function findChrome() {
  if (process.env.CHROME && fs.existsSync(process.env.CHROME)) return process.env.CHROME;

  for (const root of PW_ROOTS) {
    if (!fs.existsSync(root)) continue;
    for (const rel of PW_REL) {
      for (const p of expand(root, rel)) {
        if (fs.existsSync(p)) return p;
      }
    }
  }

  for (const p of SYS) {
    if (fs.existsSync(p)) return p;
  }

  return undefined;
}

/** playwright 启动无头浏览器时建议的参数（软件渲染，保证 CI/无显卡环境可用） */
export const HEADLESS_ARGS = [
  '--no-sandbox',
  '--disable-setuid-sandbox',
  '--use-gl=angle',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--disable-dev-shm-usage',
];

export default findChrome;
