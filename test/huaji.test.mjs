/** 花机（提花织机）仿真自检：node test/huaji.test.mjs */
import fs from 'node:fs';
import huaji from '../src/artifacts/huaji/index.js';
import { HuajiSim } from '../src/artifacts/huaji/sim.js';
import {
  CONST, META, PASSAGE, PARTS, PARAM_DEFS, READOUTS, CHAIN, QUESTIONS,
  BOOKS, makeBook, HISTORICAL, SOURCES,
} from '../src/artifacts/huaji/data.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(6)} vs ${b.toFixed(6)})`);
const TAU = Math.PI * 2;

console.log('\n【1】数据契约');
{
  const s = new HuajiSim();
  const d = s.derive();
  const missing = READOUTS.map((r) => r.id).filter((id) => typeof d[id] !== 'number' || !Number.isFinite(d[id]));
  ok(missing.length === 0, 'derive() 覆盖 READOUTS 全部 id', missing.join(',') || `${READOUTS.length}/${READOUTS.length}`);
  ok(typeof d.statusText === 'string' && d.statusText.length > 0, '有 statusText');
  ok(['ok', 'warn', 'idle'].includes(d.statusLevel), 'statusLevel ∈ {ok,warn,idle}', d.statusLevel);
  ok(Number.isInteger(d.bottleneck) && d.bottleneck >= -1 && d.bottleneck < CHAIN.length,
    'bottleneck 是 CHAIN 下标或 -1', String(d.bottleneck));
  ok(typeof d.chainNote === 'string' && d.chainNote.length > 0, '有 chainNote');
  ok(JSON.stringify(CHAIN) === JSON.stringify(['花本', '综', '经线', '梭', '布面']), 'CHAIN = 花本→综→经线→梭→布面');
  ok(PARAM_DEFS.some((p) => p.toggle), '至少一个 toggle 开关（单梭）');
  ok(PARAM_DEFS.some((p) => p.id === 'single' && p.toggle), '有「连织 / 单梭」开关');
  ok(PARTS.length >= 6 && PARTS.every((p) => p.id && p.name && p.ev), 'PARTS 结构完整');
  ok(PARTS[0].id === 'book', '默认部件卡从花本开始');
  {
    const hotspotIds = ['book', 'tower', 'harness', 'warp', 'reed', 'shuttle', 'cloth', 'frame', 'treadle'];
    ok(hotspotIds.every((id) => PARTS.some((p) => p.id === id)), 'PARTS 覆盖 3D 热点 id');
    ok(PARTS.every((p) => hotspotIds.includes(p.id)), '3D 热点都有对应部件卡');
  }
  ok(QUESTIONS.length >= 5 && QUESTIONS.every((q) => q.q && q.a && q.why), '思考题 ≥ 5，且都有 a/why');
  ok(PASSAGE.length >= 4 && PASSAGE.every((p) => p.text && p.note && p.ev), 'PASSAGE 都有 note 与 ev');
  ok(PASSAGE.some((p) => p.text.includes('结本者以丝线随画量度')) && PASSAGE.some((p) => p.text.includes('梭过之后居然花现')),
    '原文包含结花本核心句');
  ok(PASSAGE.some((p) => p.text.includes('通身度长一丈六尺')), '原文包含花机尺度');
  ok(PASSAGE.some((p) => p.text.includes('穿综度经')), '原文包含穿经');
  ok(META.image.src === 'assets/huaji-tiangong.jpg', '使用指定文物图');
  ok(META.image.caption === '《天工开物》花机图', '图注为「《天工开物》花机图」');
  ok(/书格 shuge\.org/.test(META.image.credit) && /CC BY 4\.0/.test(META.image.credit), '插图署名含书格与 CC BY 4.0');
  ok(fs.existsSync(new URL('../assets/huaji-tiangong.jpg', import.meta.url)), '插图文件存在');
  ok(huaji.id === 'huaji' && huaji.title === '花机（提花织机）' && huaji.chapter === '乃服第二 · 花机', 'index 契约 id/title/chapter');
  ok(typeof huaji.build === 'function' && typeof huaji.Sim === 'function', 'index 暴露 Sim 与 build');
  ok(Array.isArray(huaji.views) && huaji.views.length >= 3, '至少 3 个视角预设');
  ok(huaji.views.some((v) => v.clip) && huaji.clip && huaji.clip.min < huaji.clip.max, '有剖视视角与 clip 范围');
  ok(HISTORICAL.length >= 6 && HISTORICAL.every((h) => h.ev && h.source), 'HISTORICAL 条目有来源/等级');
  ok(SOURCES.length >= 4 && SOURCES.every((x) => x.cite), 'SOURCES 条目完整');
}

console.log('\n【2】花本 = rows × cols 的 0/1 矩阵');
{
  const s = new HuajiSim();
  const b = s.book;
  ok(b.rows === 16 && b.cols === 48, '默认 16 行 × 48 列');
  ok(b.data.length === b.rows && b.data.every((row) => row.length === b.cols), '矩阵行数/列数正确');
  ok(b.data.every((row) => row.every((x) => x === 0 || x === 1)), '矩阵元素只取 0/1');
  ok(b.rowSums.every((n, r) => n === b.data[r].reduce((a, x) => a + x, 0)), 'rowSums 与行内 1 的个数一致');
  ok(b.totalOnes === b.rowSums.reduce((a, x) => a + x, 0), 'totalOnes = 各行 1 之和');
  ok(BOOKS.length === 3, '内置 3 套花本');
  for (const book of [1, 2, 3]) {
    const mb = makeBook(book, 16, 48);
    ok(mb.name === BOOKS[book - 1].name && mb.bookId === book, `makeBook(${book}) 名称正确`);
    ok(mb.data.every((row) => row.length === 48), `makeBook(${book}) 列数 48`);
    ok(mb.totalOnes > 0 && mb.totalOnes < 16 * 48, `makeBook(${book}) 既有提经也有不提`);
  }
  const a = makeBook(1, 16, 48), c = makeBook(2, 16, 48), e = makeBook(3, 16, 48);
  const flat = (m) => m.data.flat().join('');
  ok(flat(a) !== flat(c) && flat(c) !== flat(e) && flat(a) !== flat(e), '三套花本的 0/1 分布彼此不同');
}

console.log('\n【3】WARP 列数 = 幅宽 × 经密；经密改变花本列数');
{
  const s = new HuajiSim();
  near(CONST.loom.widthCun, 4, 1e-12, '教学缩样幅宽 4 寸');
  near(CONST.loom.widthCm, 4 * 3.2, 1e-12, '4 寸 = 12.8 cm');
  near(s.derive().warpCount, Math.round(CONST.loom.widthCun * s.p.warpDensity), 1e-9, '经线数 = 幅宽(寸) × 经密');
  const low = new HuajiSim({ warpDensity: 10 });
  const high = new HuajiSim({ warpDensity: 16 });
  ok(low.book.cols === 40 && high.book.cols === 64, '经密 10→40 根，16→64 根', `${low.book.cols} / ${high.book.cols}`);
  ok(low.derive().rowBits.length === 40 && high.derive().rowBits.length === 64, '当前行 bits 长度随列数变');
  ok(low.derive().warpCount === 40 && high.derive().warpCount === 64, 'warpCount 随经密变');
}

console.log('\n【4】行 = 投梭；行号循环；行数 = 程序长度');
{
  const s = new HuajiSim({ rows: 8 });
  ok(s.derive().patternRows === 8, '花本总行 = 8');
  ok(s.derive().rowNow === 1 && s.derive().rowIndex === 0, '初始当前行 1（0 基下标 0）');
  ok(s.derive().rowBits.length === 48, '当前行 bits 有 48 列');
  s.pickOnce();
  ok(s.derive().rowNow === 2 && s.derive().rowIndex === 1, '投一梭，行号前进 1');
  for (let i = 0; i < 8; i++) s.pickOnce();
  ok(s.woven === 9 && s.derive().rowNow === 2, '8 梭一循环，行号回绕', `woven=${s.woven} row=${s.derive().rowNow}`);
  const r8 = new HuajiSim({ rows: 8 }).derive();
  const r32 = new HuajiSim({ rows: 32 }).derive();
  ok(r32.patternRows === 32 && r32.cycleCm > r8.cycleCm, '行数越多，图案循环越长',
    `${r8.cycleCm.toFixed(3)} → ${r32.cycleCm.toFixed(3)} cm`);
  near(r32.cycleCm / r8.cycleCm, 4, 1e-9, '循环长度与行数成正比');
}

console.log('\n【5】换花本 = 换图案（同样机器，只换程序）');
{
  const s = new HuajiSim();
  const d1 = s.derive();
  const bits1 = d1.rowBits.join('');
  s.set('book', 2);
  const d2 = s.derive();
  const bits2 = d2.rowBits.join('');
  ok(d2.bookId === 2 && d2.bookName === '菱格', 'book 2 → 菱格');
  ok(bits1 !== bits2, '同机器、同一行，提经 bits 不同');
  ok(d2.patternRows === 16 && d2.warpCount === 48, '机器设定不变');
  s.set('book', 3);
  ok(s.derive().bookName === '回纹', 'book 3 → 回纹');
  ok(s.book.data.flat().join('') !== bits2, '回纹与菱格矩阵不同');
  ok(s.derive().liftCount === s.book.rowSums[s.derive().rowIndex], 'liftCount 与当前行 1 的个数一致');
}

console.log('\n【6】产量公式与单位换算');
{
  const s = new HuajiSim();
  const d = s.derive();
  near(d.pickRate, 40, 1e-9, '默认实际投梭 40 梭/分');
  near(d.cunPerDay, d.pickRate * 60 * CONST.day.workHours / d.weftDensity, 1e-9,
    '日产量 = 投梭/分 × 60 × 日时 ÷ 每寸纬数');
  near(d.cmPerHour, d.pickRate * 60 / d.weftDensity * CONST.cunCm, 1e-9,
    '织速 = 投梭/分 × 60 ÷ 纬密 × 3.2 cm/寸');
  near(d.cunPerDay * CONST.cunCm, d.cmPerHour * CONST.day.workHours, 1e-9,
    '日产量(寸) × 3.2 = 日时 × cm/h');
  near(d.cunPerDay, 160, 1e-9, '默认 160 寸/日');
  near(d.cmPerHour, 64, 1e-9, '默认 64 cm/h');
  near(d.cycleCm, d.patternRows / d.weftDensity * CONST.cunCm, 1e-12, '循环长 = 行数 ÷ 纬密 × 3.2');
  near(d.weftPerCm, d.weftDensity / CONST.cunCm, 1e-12, '每 cm 纬数 = 每寸纬数 ÷ 3.2');
  near(d.widthCm, d.widthCun * CONST.cunCm, 1e-12, '幅宽 cm = 幅宽寸 × 3.2');
}

console.log('\n【7】转速 ↑ 产量 ↑；纬密 ↑ 产量 ↓；撞上限后不再线性');
{
  const slow = new HuajiSim({ rpm: 20 }).derive();
  const fast = new HuajiSim({ rpm: 40 }).derive();
  ok(fast.pickRate > slow.pickRate, '转速 20→40，实际投梭上升');
  near(fast.pickRate / slow.pickRate, 2, 1e-9, '未撞上限时投梭线性翻倍');
  near(fast.cunPerDay / slow.cunPerDay, 2, 1e-9, '日产量随转速翻倍');
  near(fast.cmPerHour / slow.cmPerHour, 2, 1e-9, 'cm/h 随转速翻倍');

  const dense = new HuajiSim({ weftDensity: 240 }).derive();
  near(dense.cunPerDay * 2, fast.cunPerDay, 1e-9, '纬密 120→240，日产量减半');
  near(dense.cmPerHour * 2, fast.cmPerHour, 1e-9, '纬密 120→240，织速减半');

  const high = new HuajiSim({ rpm: 60 }).derive();
  ok(high.pickRate < high.rpm, '转速太高时被投梭上限卡住', `${high.pickRate.toFixed(2)} < ${high.rpm}`);
  ok(high.bottleneck === 3 && high.status === 'shuttle' && high.statusLevel === 'warn', '瓶颈指向梭');
  near(high.pickRate, high.shuttleLimit, 1e-9, '实际投梭 = 投梭上限');
}

console.log('\n【8】瓶颈：梭、综、停织');
{
  const slowShuttle = new HuajiSim({ shuttle: 0.2 }).derive();
  near(slowShuttle.shuttleLimit, 60 / (CONST.shuttle.widthM / 0.2 + CONST.shuttle.handleTime), 1e-9, '投梭上限公式');
  ok(slowShuttle.pickRate === slowShuttle.shuttleLimit && slowShuttle.bottleneck === 3, '慢梭 → 瓶颈在梭');
  ok(slowShuttle.status === 'shuttle' && slowShuttle.statusLevel === 'warn', '状态 shuttle/warn');

  // 菱格平均每行提经更多，先撞「综」的上限。
  const heavy = new HuajiSim({ rpm: 60, shuttle: 2.0, book: 2 }).derive();
  ok(heavy.harnessLimit < heavy.shuttleLimit, '菱格的提综上限低于投梭上限',
    `${heavy.harnessLimit.toFixed(2)} < ${heavy.shuttleLimit.toFixed(2)}`);
  ok(heavy.pickRate === heavy.harnessLimit && heavy.bottleneck === 1, '重花本 → 瓶颈在综');
  ok(heavy.status === 'harness' && heavy.statusLevel === 'warn', '状态 harness/warn');
  ok(heavy.avgLiftCount > 24, '菱格平均提经数高于斜纹', heavy.avgLiftCount.toFixed(1));

  const light = new HuajiSim({ rpm: 60, shuttle: 2.0, book: 1 }).derive();
  ok(light.harnessLimit > heavy.harnessLimit, '斜纹的平均提经少，提综上限更高');

  const stopped = new HuajiSim({ rpm: 0 }).derive();
  ok(stopped.pickRate === 0 && stopped.cunPerDay === 0 && stopped.cmPerHour === 0, '转速 0 → 产量 0');
  ok(stopped.status === 'stop' && stopped.statusLevel === 'idle' && stopped.bottleneck === -1, '停织状态 idle');
}

console.log('\n【9】单梭模式：切一次只投一梭');
{
  const s = new HuajiSim({ rpm: 60 });
  s.set('single', 1);
  const d = s.derive();
  ok(d.pickRate === 0 && d.cunPerDay === 0 && d.cmPerHour === 0, '单梭模式下连续产量为 0');
  ok(d.status === 'single' && d.statusLevel === 'idle' && d.pickPhase === 0, '单梭状态 idle、相位归零');
  s.step(0.1);
  ok(s.woven === 1, '切到单梭后第一步投一梭', String(s.woven));
  s.step(1);
  s.step(1);
  ok(s.woven === 1, '保持单梭不再自动投梭', String(s.woven));
  s.set('single', 0);
  s.set('single', 1);
  s.step(0.1);
  ok(s.woven === 2, '切回连织再切单梭，又投一梭', String(s.woven));
  s.set('single', 0);
  s.step(2); // 默认投梭约 44.8 梭/分（受投梭上限约束），2 s 内超过 1 梭
  ok(s.woven === 3, '切回连织后恢复自动投梭', String(s.woven));
}

console.log('\n【10】动力学、时间与暂停');
{
  const s = new HuajiSim();
  s.spinUp(60);
  const d = s.derive();
  ok(s.woven >= 39 && s.woven <= 41, 'spinUp(60) 默认约织 40 梭', String(s.woven));
  near(s.time, 60, 0.05, 'spinUp 推进仿真时间 60 s');
  near(s.omega, (40 / 60) * TAU, 1e-6, '主轴角速度与投梭频率一致');
  ok(s.theta >= 0 && s.theta < TAU + 1e-9, 'theta 归一化在 0..2π');
  ok(d.status === 'ok' || d.status === 'harness' || d.status === 'shuttle', '自检后仍是可运行状态');

  const p = new HuajiSim();
  p.paused = true;
  p.step(1);
  ok(p.woven === 0 && p.time === 0, '暂停时 step 不推进');
  p.paused = false;

  const ts = new HuajiSim();
  ts.timeScale = 0.25;
  ts.step(4); // 有效 1 s
  near(ts.time, 1, 1e-9, 'timeScale 缩放有效时间');
  ok(ts.woven === 0, '1 秒内不足一梭（默认 40 梭/分）');
  ts.step(6); // 累计有效 2.5 s
  ok(ts.woven >= 1, '累计到 1.5 s 后完成第一梭');
  ok(Array.isArray(ts.drainImpacts()) && ts.drainImpacts().length === 0, 'drainImpacts() 返回 []');
}

console.log('\n【11】原文尺寸与换算');
{
  near(CONST.loom.lengthChi, 16, 1e-12, '一丈六尺 = 16 尺（A）');
  near(CONST.loom.lengthM, CONST.loom.lengthChi * CONST.chiM, 1e-12, '16 尺 × 0.32 m/尺 = 5.12 m（E 换算）');
  near(CONST.loom.lengthM, 5.12, 1e-12, '整机长 5.12 m');
  near(CONST.loom.pitDepthChi, 2, 1e-12, '花楼下坑二尺（A）');
  near(CONST.loom.stackingWoodChi, 4, 1e-12, '叠助木约四尺（A）');
  ok(PASSAGE.some((p) => p.text.includes('计一千八百根')), '原文记衢脚一千八百根');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
