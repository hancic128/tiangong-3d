/** 曲糵仿真自检：node test/qunie.test.mjs */
import { QunieSim } from '../src/artifacts/qunie/sim.js';
import {
  CONST, PASSAGE, PARTS, PARAM_DEFS, READOUTS, CHAIN, QUESTIONS,
  HISTORICAL, SOURCES, META,
} from '../src/artifacts/qunie/data.js';
import art from '../src/artifacts/qunie/index.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(4)} vs ${b.toFixed(4)})`);
const finite = (x) => Number.isFinite(x);

console.log('\n【1】默认参数：五环链自洽');
{
  const s = new QunieSim(); const d = s.derive();
  console.log(`    品质 ${(d.quality * 100).toFixed(0)}% | 出曲率 ${(d.yieldRate * 100).toFixed(1)}% | 日产 ${d.outputPerDay.toFixed(1)} kg | 糖化力 ${d.saccharification.toFixed(0)} U/g`);
  console.log(`    曲房实温 ${d.effTemp.toFixed(0)}°C | 曲房产能 ${d.roomCap.toFixed(0)} kg/日 | 在架 ${d.batchKg.toFixed(0)} kg | 瓶颈 ${d.limName}`);
  ok(d.quality === 1, '默认品质满格');
  near(d.yieldRate, CONST.yieldMax, 1e-12, '默认出曲率 = yieldMax');
  near(d.outputPerDay, 60, 1e-9, '默认日产成曲 60 kg/日');
  near(d.saccharification, CONST.sacchMax, 1e-9, '默认糖化力 = sacchMax');
  near(d.roomCap, CONST.capacity.roomBatchKg / s.p.days, 1e-12, '曲房产能 = 一批容量 ÷ 周期');
  near(d.feedUsed, CONST.capacity.roomBatchKg / s.p.days, 1e-12, '默认被曲房产能限住');
  near(d.batchKg, d.feedUsed * s.p.days, 1e-9, '在架曲料 = 日用曲料 × 天数');
  ok(d.bottleneck === 2, '默认瓶颈在「发酵」', String(d.bottleneck));
  ok(d.status === 'room' && d.statusLevel === 'ok', '默认状态正常');
  ok(typeof d.chainNote === 'string' && d.chainNote.length > 0, '有链上说明');
  ok(typeof d.statusText === 'string' && d.statusText.length > 0, '有状态文案');
  for (const r of READOUTS) ok(finite(d[r.id]), `读数 ${r.id} 存在且有限`, String(d[r.id]));
  ok(['ok', 'warn', 'idle'].includes(d.statusLevel), 'statusLevel 合法');
}

console.log('\n【2】温度窗口非单调：低不发、高烧曲');
{
  const at = (T) => new QunieSim({ temp: T }).derive();
  const d15 = at(15), d25 = at(25), d30 = at(30), d35 = at(35), d45 = at(45);
  console.log(`    15°C 活性 ${(d15.tempActivity * 100).toFixed(1)}% | 25°C ${(d25.tempActivity * 100).toFixed(0)}% | 30°C ${(d30.tempActivity * 100).toFixed(0)}% | 35°C ${(d35.tempActivity * 100).toFixed(0)}% | 45°C ${(d45.tempActivity * 100).toFixed(1)}%`);
  ok(d30.tempActivity > d25.tempActivity && d25.tempActivity > d15.tempActivity, '低温侧随温度升高而上升');
  ok(d30.tempActivity > d35.tempActivity && d35.tempActivity > d45.tempActivity, '高温侧随温度升高而下降');
  near(d30.tempActivity, 1, 1e-12, '30°C 为峰值');
  ok(d15.tempActivity < 0.1, '15°C 温度活性很低');
  ok(d45.tempActivity < 0.05, '45°C 温度活性很低');
  ok(d15.status === 'cold' && (d15.statusLevel === 'idle' || d15.statusLevel === 'warn'), '15°C 判「不发」');
  ok(d45.status === 'burn' && d45.statusLevel === 'warn', '45°C 判「烧曲」');
  ok(at(39).status === 'hot', '39°C 判「逼近烧曲」');
  ok(d30.quality > d15.quality && d30.quality > d45.quality, '品质在 30°C 最高');
  ok(d45.outputPerDay < d30.outputPerDay, '烧曲时产量下降');
  ok(d15.bottleneck === 2 && d45.bottleneck === 2, '温度失败时瓶颈指向发酵');
}

console.log('\n【3】时间窗口非单调：先升后降，过长老化');
{
  const at = (t) => new QunieSim({ days: t }).derive();
  const d2 = at(2), d3 = at(3), d7 = at(7), d14 = at(14), d21 = at(21);
  near(d7.timeWindow, 1, 1e-12, '7 天时间窗口为 1');
  ok(d7.timeWindow > d3.timeWindow && d3.timeWindow > d2.timeWindow, '7 天前时间因子随天数上升');
  ok(d7.timeWindow > d14.timeWindow && d14.timeWindow > d21.timeWindow, '7 天后时间因子随天数下降');
  near(d3.timeWindow, Math.pow(3 / 7, 2) * Math.exp(2 * (1 - 3 / 7)), 1e-12, '3 天： (t/7)^2·e^{2(1−t/7)}');
  ok(d2.status === 'young', '2 天判「曲未熟」');
  ok(d14.status === 'old' && d21.status === 'old', '14/21 天判「过老」');
  ok(d7.saccharification > d14.saccharification, '过老后糖化力下降');
  ok(d14.outputPerDay < d7.outputPerDay, '过老后日产下降（品质与周转双降）');
  ok(d14.roomCap < d7.roomCap, '周期变长，曲房产能下降');
}

console.log('\n【4】吹变（凉风）开关：闷曲升温、品质与产能下降');
{
  const on = new QunieSim({ wind: 1 }).derive();
  const off = new QunieSim({ wind: 0 }).derive();
  near(off.effTemp, on.effTemp + CONST.temp.stuffyRiseC, 1e-12, '闷曲实温 = 设定温度 + 4°C');
  near(off.windQuality, CONST.wind.offQuality, 1e-12, '闷曲通风品质 = 0.62');
  near(off.windCap, CONST.capacity.windOffKgPerDay, 1e-12, '闷曲凉风产能 = 52 kg/日');
  near(on.windCap, CONST.capacity.windOnKgPerDay, 1e-12, '吹变凉风产能 = 140 kg/日');
  ok(off.quality < on.quality, '闷曲品质下降', `${on.quality.toFixed(3)} → ${off.quality.toFixed(3)}`);
  ok(off.outputPerDay < on.outputPerDay, '闷曲日产下降');
  ok(off.status === 'stuffy' && off.bottleneck === 3, '闷曲瓶颈在「凉风」');
  ok(off.statusLevel === 'warn', '闷曲状态为 warn');
}

console.log('\n【5】曲种开关：最佳周期移动，效力下降');
{
  const seed = new QunieSim({ seed: 1, days: 7 }).derive();
  const noSeed = new QunieSim({ seed: 0, days: 7 }).derive();
  const noSeed9 = new QunieSim({ seed: 0, days: 9 }).derive();
  ok(noSeed.tOpt === CONST.time.optNoSeedDays && seed.tOpt === CONST.time.optSeedDays, '加/不加曲种的最佳天数 7 / 9 天');
  near(noSeed9.timeWindow, 1, 1e-12, '不加曲种时 9 天时间窗口为 1');
  near(noSeed.seedQuality, CONST.seed.offQuality, 1e-12, '不加曲种效力 = 0.80');
  ok(noSeed.quality < seed.quality, '不加曲种品质下降');
  ok(noSeed.outputPerDay < seed.outputPerDay, '不加曲种日产下降');
  ok(noSeed.status === 'weak' && noSeed.bottleneck === 2, '7 天不加曲种判「曲质偏弱」');
  ok(noSeed9.quality >= 0.8 - 1e-12, '9 天不加曲种回到最佳时间');
}

console.log('\n【6】产能链：各环切换瓶颈');
{
  const at = (p) => new QunieSim(p).derive();
  const lowFeed = at({ feed: 40 });
  const highFeed = at({ feed: 160 });
  const turn = at({ feed: 110, days: 5 });
  const short = at({ feed: 90, days: 5 });
  const empty = at({ feed: 0 });
  console.log(`    投 40：${lowFeed.status}/${lowFeed.limName}/${lowFeed.outputPerDay.toFixed(1)} kg | 投 160：${highFeed.status}/${highFeed.limName}/${highFeed.outputPerDay.toFixed(1)} kg`);
  console.log(`    投 110、5 天：${turn.status}/${turn.limName}/${turn.outputPerDay.toFixed(1)} kg | 投 90、5 天：${short.status}/${short.limName}/${short.outputPerDay.toFixed(1)} kg`);
  ok(lowFeed.bottleneck === 0, '投料低时瓶颈在「麦米」');
  near(lowFeed.outputPerDay, 40 * CONST.yieldMax, 1e-9, '投料低时 日产 = 投料 × 出曲率');
  ok(highFeed.bottleneck === 2, '加料不加房，瓶颈仍是「发酵」');
  near(highFeed.outputPerDay, 80 * CONST.yieldMax, 1e-9, '加料不增产');
  ok(turn.bottleneck === 1, '投 110、5 天时瓶颈在「踏曲」', `${turn.bottleneck}/${turn.limName}`);
  ok(turn.status === 'turn', '踏曲限产状态');
  ok(short.bottleneck === 0, '投 90、5 天时瓶颈在「麦米」');
  ok(short.outputPerDay > 60, '缩短周期能略提日产（周转换品质）');
  ok(empty.status === 'empty' && empty.statusLevel === 'idle' && empty.outputPerDay === 0, '无料时停产');
}

console.log('\n【7】单位换算与守恒');
{
  const s = new QunieSim(); const d = s.derive();
  near(d.rawPerKg, 1 / d.yieldRate, 1e-12, '原料单耗 = 1 / 出曲率');
  near(d.blocksPerDay, d.outputPerDay / CONST.qu.blockMassKg, 1e-12, '曲块数 = 日产成曲 ÷ 每块质量');
  near(d.batchKg, d.feedUsed * s.p.days, 1e-12, '在架曲料 = 日用曲料 × 天数');
  near(d.quality, d.tempActivity * d.timeWindow * d.windQuality * d.seedQuality, 1e-12, '品质 = 四项因子连乘（默认烧曲为 0）');
  near(d.saccharification, CONST.sacchMax * d.quality, 1e-12, '糖化力 = 满格糖化力 × 品质');
  near(d.outputPerDay, d.feedUsed * d.yieldRate, 1e-12, '日产成曲 = 日用曲料 × 出曲率');
  const room = 560, days = 7;
  near(room / days, d.roomCap, 1e-12, '560 kg 一批、7 天 → 80 kg/日');
  near(d.feedUsed, Math.min(s.p.feed, CONST.capacity.turnKgPerDay, d.roomCap, d.windCap, CONST.capacity.finishKgPerDay), 1e-12, '日用曲料 = 五环产能取最小');
}

console.log('\n【8】动力学接口：step / spinUp / drainImpacts');
{
  const s = new QunieSim();
  ok(s.theta === 0 && s.omega === 0 && s.time === 0 && s.timeScale === 1 && s.paused === false, '初始状态字段齐全');
  s.step(1);
  ok(s.time === 1, 'step 推进 time');
  ok(s.theta > 0 && s.omega > 0, 'step 推进 theta / omega');
  const t1 = s.time;
  s.paused = true;
  s.step(1);
  ok(s.time === t1, 'paused 时不推进');
  s.paused = false;
  s.timeScale = 2;
  s.step(0.5);
  near(s.time, t1 + 1, 1e-12, 'timeScale 生效');
  s.timeScale = 1;
  s.timeScale = 3;
  s.spinUp(10);
  ok(s.timeScale === 3, 'spinUp 恢复 timeScale');
  ok(Number.isFinite(s.theta) && s.theta >= 0 && s.theta < Math.PI * 2, 'spinUp 后 theta 有效');
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts 返回 []');
}

console.log('\n【9】数据层与契约');
{
  ok(art.id === 'qunie' && art.title === '曲糵' && art.chapter === '曲糵第十七', 'index 契约 id/title/chapter');
  ok(typeof art.Sim === 'function' && typeof art.build === 'function', 'index 提供 Sim / build');
  ok(Array.isArray(art.views) && art.views.some((v) => v.clip === true), 'views 含剖视');
  ok(art.clip && finite(art.clip.min) && finite(art.clip.max) && finite(art.clip.def), 'clip 有 min/max/def');
  ok(art.views.some((v) => v.id === 'overview'), 'views 含 overview');
  ok(META.image.src === 'assets/qunie-tiangong.jpg', '插图用 assets/qunie-tiangong.jpg');
  ok(META.image.caption.includes('吹变凉风'), 'caption 写吹变凉风');
  ok(META.image.credit.includes('CC BY 4.0') && META.image.credit.includes('shuge.org'), 'credit 署名完整');
  ok(PASSAGE.length >= 8, '原文分句足够');
  for (const p of PASSAGE) {
    ok(!!p.text && !!p.note && !!p.ev && 'ABCDE'.includes(p.ev), `原文 ${p.id} 有 text/note/ev`);
  }
  const allText = PASSAGE.map((p) => p.text).join('\n');
  for (const q of [
    '必资麹药成信', '经四十九日取用', '必用已成麹、酒糟为媒合',
    '待生黄衣', '每糟一斗，入马蓼自然汁三升', '登架乘风',
    '后此风力为政，水火无功', '七日之中',
  ]) ok(allText.includes(q), `原文含「${q}」`);
  ok(PARTS.length >= 8, '部件卡片足够');
  const ids = new Set(PARTS.map((p) => p.id));
  ok(ids.size === PARTS.length, '部件 id 唯一');
  for (const need of ['steamer', 'mold', 'rack', 'wind', 'finished']) ok(ids.has(need), `部件含 ${need}`);
  ok(PARTS.every((p) => 'ABCDE'.includes(p.ev) && p.basis && p.role && p.tech), '部件卡片字段完整');
  ok(PARAM_DEFS.some((p) => p.toggle), '至少一个 toggle 参数');
  ok(PARAM_DEFS.some((p) => p.id === 'wind' && p.toggle), 'toggle 含吹变/凉风');
  ok(READOUTS.length >= 10, '读数足够');
  ok(new Set(READOUTS.map((r) => r.id)).size === READOUTS.length, '读数 id 唯一');
  ok(READOUTS.every((r) => r.label.includes('（E）')), '复原读数标 E');
  ok(CHAIN.length === 5 && CHAIN[0] === '麦米' && CHAIN[4] === '酒曲', 'CHAIN 顺序');
  ok(QUESTIONS.length >= 5, '思考题至少 5 道');
  for (const q of QUESTIONS) ok(!!q.a && !!q.why, `思考题 ${q.id} 有 a/why`);
  ok(HISTORICAL.length >= 8 && HISTORICAL.every((h) => h.ev === 'A'), '史料对照为 A 级');
  ok(SOURCES.length >= 4, '引用文献足够');
  ok(SOURCES.some((s) => s.url.includes('zh.wikisource.org')), '引用维基文库');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
