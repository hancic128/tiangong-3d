/** 饴饧（麦芽糖）仿真自检：node test/yixi.test.mjs */
import { YixiSim } from '../src/artifacts/yixi/sim.js';
import {
  CONST, READOUTS, CHAIN, PASSAGE, PARTS, PARAM_DEFS, QUESTIONS, META,
  HISTORICAL, HISTORICAL_NOTE, SOURCES,
} from '../src/artifacts/yixi/data.js';
import art from '../src/artifacts/yixi/index.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(6)} vs ${b.toFixed(6)})`);
const finite = Number.isFinite;

const at = (p) => new YixiSim(p).derive();

console.log('\n【1】默认参数与数据契约');
{
  const s = new YixiSim();
  const d = s.derive();
  console.log(`    糖化率 ${(d.sacchRate * 100).toFixed(1)}% | 出糖率 ${(d.sugarYield * 100).toFixed(1)}% | 日产饴糖 ${d.syrupOut.toFixed(1)} kg/日`);
  console.log(`    实温 ${d.effTemp.toFixed(0)}°C | 酶量 ${(d.enzymeFactor * 100).toFixed(0)}% | 糖度 ${(d.brix * 100).toFixed(1)} °Bx | 熬糖收率 ${(d.boilYield * 100).toFixed(0)}%`);
  console.log(`    瓶颈 ${d.bottleneck} (${d.status}) | ${d.statusLevel} | ${d.statusText}`);
  for (const r of READOUTS) ok(finite(d[r.id]), `读数 ${r.id} 有有限值`, String(d[r.id]));
  ok(READOUTS.length >= 15, '读数项不少于 15', String(READOUTS.length));
  near(d.sacchRate, 0.7693068, 1e-6, '默认糖化率约 76.9%');
  near(d.sugarYield, 0.5379220, 1e-6, '默认出糖率约 53.8%');
  near(d.syrupOut, 31.068768, 1e-6, '默认日产饴糖约 31.1 kg');
  near(d.riceUsed, 60, 1e-9, '默认过缸糯米 = 糖化产能 60 kg');
  near(d.maltPerDay, 4.8, 1e-9, '默认日耗麦芽 4.8 kg');
  near(d.brix, 0.7443925, 1e-6, '默认熬后糖度约 74.4 °Bx');
  near(d.boilYield, 0.9626169, 1e-6, '默认熬糖收率约 96.3%');
  near(d.whiteness, 0.8016667, 1e-6, '默认白度约 80.2%');
  ok(d.status === 'sacch' && d.statusLevel === 'ok', '默认状态正常，瓶颈为糖化');
  ok(d.bottleneck === 2, '默认瓶颈在「糖化」');
  ok(typeof d.statusText === 'string' && d.statusText.length > 0, '有状态文案');
  ok(typeof d.chainNote === 'string' && d.chainNote.length > 0, '有链上说明');
  ok(['ok', 'warn', 'idle'].includes(d.statusLevel), 'statusLevel 合法');

  ok(CHAIN.length === 5, 'CHAIN 五环', String(CHAIN.length));
  ok(JSON.stringify(CHAIN) === JSON.stringify(['麦芽', '米', '糖化', '熬', '饧']), 'CHAIN 与任务约定一致');
  ok(PARTS.length === 7, 'PARTS 七项', String(PARTS.length));
  ok(PARTS.every((p) => p.id && p.name && p.role && p.basis && p.tech && p.highlight), 'PARTS 字段齐全');
  ok(PARTS.every((p) => ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), 'PARTS 证据等级合法');
  ok(new Set(PARTS.map((p) => p.id)).size === PARTS.length, 'PARTS id 不重复');
  ok(PARTS.some((p) => p.id === 'malt' && p.ev === 'A'), '麦芽部件 A 级');
  ok(PARTS.some((p) => p.id === 'vat' && p.ev === 'C'), '糖化缸标 C 级（现代工艺）');

  ok(PASSAGE.length >= 5, 'PASSAGE 至少 5 段', String(PASSAGE.length));
  ok(PASSAGE.every((p) => p.text && p.note && p.sec && p.ev), 'PASSAGE 均带 sec/text/note/ev');
  ok(PASSAGE.every((p) => ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), 'PASSAGE 证据等级合法');
  const all = PASSAGE.map((p) => p.text).join('|');
  for (const phrase of [
    '稻、麦、黍、粟，皆可为之',
    '浸湿，生芽，暴干，然后煎炼调化而成',
    '色以白者为上',
    '赤色者名曰「胶饴」',
    '南方造饼饵者谓饴饧为小糖',
    '惟尚方用者名「一窝丝」',
  ]) {
    ok(all.includes(phrase), `原文覆盖「${phrase}」`);
  }
  ok(PASSAGE.some((p) => p.sec.includes('蔗种')), '有蔗浆对照');
  ok(PASSAGE.some((p) => p.sec.includes('蜂蜜')), '有蜂蜜对照');

  ok(QUESTIONS.length >= 5, '思考题 ≥5', String(QUESTIONS.length));
  ok(QUESTIONS.every((q) => q.q && q.a && q.why), '思考题均带 q/a/why');
  ok(PARAM_DEFS.some((p) => p.toggle === true), '至少一个 toggle 开关');
  ok(PARAM_DEFS.filter((p) => p.toggle).length >= 2, '提供两个 toggle（加麦芽/保温）');
  ok(PARAM_DEFS.find((p) => p.id === 'malt')?.toggle === true, '加麦芽是 toggle');
  ok(PARAM_DEFS.find((p) => p.id === 'warm')?.toggle === true, '保温是 toggle');
  ok(PARAM_DEFS.every((p) => p.id && p.name && p.hint), '参数带 name/hint');
  ok(PARAM_DEFS.every((p) => p.toggle || (finite(p.min) && finite(p.max) && finite(p.def))), '数值参数范围与默认值齐全');

  ok(META.title === '饴饧（麦芽糖）', 'META.title 正确');
  ok(META.chapter === '甘嗜第六 · 饴饧', 'META.chapter 正确');
  ok(META.image.src === '', 'META.image.src 为空');
  ok(META.image.caption === '', 'META.image.caption 为空');
  ok(META.image.note === '《天工开物·甘嗜》原刊本有饴饧图；本项目暂未取得可用的公有领域数字化版本，本页以 3D 复原为主，未放原图。', 'META.image.note 按要求注明缺图');
  ok(SOURCES.some((s) => s.url && s.url.includes('zh.wikisource.org')), '有维基文库来源');
  ok(SOURCES.some((s) => s.url && s.url.includes('ajol.info')), '有现代酶解研究（C）来源');
  ok(HISTORICAL.length >= 7 && HISTORICAL.every((h) => h.ev === 'A'), '史料表均 A 级');
  ok(/A 级/.test(HISTORICAL_NOTE) && /E 级/.test(HISTORICAL_NOTE), '史料说明区分 A/E');
  ok(/C/.test(HISTORICAL_NOTE), '史料说明提到 C 级现代研究');

  ok(art.id === 'yixi', 'index.id = yixi');
  ok(art.title === '饴饧（麦芽糖）', 'index.title 与目录一致');
  ok(art.chapter === '甘嗜第六 · 饴饧', 'index.chapter 与目录一致');
  ok(Array.isArray(art.views) && art.views.some((v) => v.id === 'overview'), '有 overview 视角');
  ok(art.views.some((v) => v.clip === true), '有一个 clip:true 的特写视角');
  ok(art.clip && finite(art.clip.min) && finite(art.clip.max) && finite(art.clip.def), 'clip 范围齐全');
  ok(art.views.filter((v) => !v.clip).length >= 6, '全景+特写视角不少于 6 个', String(art.views.length));
  ok(typeof art.Sim === 'function' && typeof art.build === 'function', 'index 暴露 Sim 与 build');
}

console.log('\n【2】麦芽（酶量）：比例上升但边际递减');
{
  const ratio = [0.02, 0.04, 0.08, 0.16];
  const xs = ratio.map((r) => at({ maltRatio: r * 100 }));
  console.log(`    r: ${ratio.map((r) => (r * 100) + '%').join(' / ')}`);
  console.log(`    酶量因子: ${xs.map((d) => (d.enzymeFactor * 100).toFixed(0) + '%').join(' / ')}`);
  console.log(`    糖化率: ${xs.map((d) => (d.sacchRate * 100).toFixed(1) + '%').join(' / ')}`);
  ok(xs[0].enzymeFactor < xs[1].enzymeFactor && xs[1].enzymeFactor < xs[2].enzymeFactor && xs[2].enzymeFactor < xs[3].enzymeFactor, '酶量因子随麦芽比例上升');
  near(xs[2].enzymeFactor, 0.08 / (0.08 + CONST.enzyme.km), 1e-12, 'a_E = r/(r+km)');
  ok(xs[0].sacchRate < xs[1].sacchRate && xs[1].sacchRate < xs[2].sacchRate && xs[2].sacchRate < xs[3].sacchRate, '糖化率随麦芽比例上升');
  const g1 = xs[1].sacchRate - xs[0].sacchRate;
  const g2 = xs[2].sacchRate - xs[1].sacchRate;
  const g3 = xs[3].sacchRate - xs[2].sacchRate;
  ok(g1 > g2 && g2 > g3, '糖化率增量边际递减', `${g1.toFixed(4)} / ${g2.toFixed(4)} / ${g3.toFixed(4)}`);
  ok(xs[3].syrupOut < xs[2].syrupOut, '16% 时麦芽产能成为短板，日产反而下降', `${xs[2].syrupOut.toFixed(1)} → ${xs[3].syrupOut.toFixed(1)}`);
  ok(xs[3].bottleneck === 0 && xs[3].status === 'malt', '16% 时瓶颈指向麦芽');
  near(xs[3].maltCap, 8 / 0.16, 1e-9, '麦芽产能 = 8 kg ÷ 16%');

  const no = at({ malt: 0 });
  near(no.enzymeFactor, 0, 1e-12, '不加麦芽酶量因子为 0');
  near(no.sacchRate, 0, 1e-12, '不加麦芽糖化率为 0');
  near(no.syrupOut, 0, 1e-12, '不加麦芽日产饴糖为 0');
  ok(no.status === 'nomalt' && no.bottleneck === 0 && no.statusLevel === 'warn', '不加麦芽告警，瓶颈指向麦芽');

  const formula = 1 - Math.exp(-CONST.enzyme.kMax * 4 * (0.08 / (0.08 + CONST.enzyme.km)));
  near(xs[2].sacchRate, formula, 1e-12, 'X = 1−e^(−k·a_T·a_E·t)');
}

console.log('\n【3】糖化温度窗口：60°C 附近有峰，非单调');
{
  const temps = [40, 50, 60, 70, 80];
  const ds = temps.map((T) => at({ mashTemp: T }));
  console.log(`    ${temps.map((T, i) => `${T}°C: 活性 ${(ds[i].mashTempAct * 100).toFixed(1)}% / 糖化 ${(ds[i].sacchRate * 100).toFixed(1)}%`).join(' | ')}`);
  ok(ds[2].mashTempAct > ds[1].mashTempAct && ds[1].mashTempAct > ds[0].mashTempAct, '低温侧随温度上升');
  ok(ds[2].mashTempAct > ds[3].mashTempAct && ds[3].mashTempAct > ds[4].mashTempAct, '高温侧随温度下降');
  near(ds[2].mashTempAct, 1, 1e-12, '60°C 活性 = 1');
  near(ds[0].mashTempAct, Math.exp(-Math.pow(20 / CONST.mash.sigmaLowC, 2)), 1e-12, '40°C 活性公式');
  near(ds[3].mashTempAct, Math.exp(-Math.pow(10 / CONST.mash.sigmaHighC, 2)), 1e-12, '70°C 活性公式');
  ok(ds[0].status === 'lowtemp' && ds[0].statusLevel === 'warn', '40°C 判温度偏低');
  ok(ds[3].status === 'hightemp' && ds[3].statusLevel === 'warn', '70°C 判温度偏高');
  ok(ds[4].status === 'hightemp' && ds[4].statusLevel === 'idle', '80°C 酶几乎失活');
  ok(ds[2].sacchRate > ds[1].sacchRate && ds[1].sacchRate > ds[0].sacchRate, '糖化率低温侧递增');
  ok(ds[2].sacchRate > ds[3].sacchRate && ds[3].sacchRate > ds[4].sacchRate, '糖化率高温侧递减');
  near(ds[4].mashTempAct, Math.exp(-Math.pow(20 / CONST.mash.sigmaHighC, 2)), 1e-12, '80°C 活性公式');
  ok(ds[2].syrupOut > ds[1].syrupOut && ds[2].syrupOut > ds[3].syrupOut, '60°C 日产高于两侧');

  const warmOff = at({ warm: 0 });
  near(warmOff.effTemp, CONST.mash.ambientC, 1e-12, '不保温时实温 = 25°C');
  ok(warmOff.mashTempAct < 0.001, '不保温时酶几乎不活动', String(warmOff.mashTempAct));
  ok(warmOff.sacchRate < 0.001 && warmOff.syrupOut < 0.02, '不保温时几乎不出糖');
  ok(warmOff.status === 'cold' && warmOff.statusLevel === 'idle', '不保温判 cold/idle');
  ok(warmOff.bottleneck === 2, '不保温时瓶颈指向糖化');

  const exact = new YixiSim().derive();
  near(exact.effTemp, new YixiSim().p.mashTemp, 1e-12, '保温时实温 = 设定温度');
}

console.log('\n【4】糖化时间：充分度上升，但边际递减');
{
  const ts = [1, 2, 4, 8];
  const ds = ts.map((t) => at({ mashHours: t }));
  console.log(`    1h ${(ds[0].sacchRate * 100).toFixed(1)}% | 2h ${(ds[1].sacchRate * 100).toFixed(1)}% | 4h ${(ds[2].sacchRate * 100).toFixed(1)}% | 8h ${(ds[3].sacchRate * 100).toFixed(1)}%`);
  console.log(`    日产: ${ds.map((d) => d.syrupOut.toFixed(1)).join(' / ')} kg/日`);
  ok(ds[0].sacchRate < ds[1].sacchRate && ds[1].sacchRate < ds[2].sacchRate && ds[2].sacchRate < ds[3].sacchRate, '糖化率随时间上升');
  near(ds[2].sacchRate, 1 - Math.exp(-CONST.enzyme.kMax * 4 * (0.08 / 0.12)), 1e-12, '4h 糖化度公式');
  const d1 = at({ mashHours: 1 }).sacchRate;
  const d2 = at({ mashHours: 2 }).sacchRate;
  const d3 = at({ mashHours: 3 }).sacchRate;
  const d4 = at({ mashHours: 4 }).sacchRate;
  ok(d2 - d1 > d3 - d2 && d3 - d2 > d4 - d3, '单位时间糖化增量递减');
  near(ds[2].timeFactor, 1 - Math.exp(-CONST.enzyme.kMax * 4), 1e-12, '时间因子 = 1 − e^(−k t)');
  ok(ds[0].status === 'short', '1h 判时间不够');
  ok(ds[2].syrupOut > ds[0].syrupOut && ds[3].syrupOut > ds[2].syrupOut, '时间越长日产越高（在本模型范围内）');
  ok(ds[3].bottleneck === 4, '8h 时收贮环成为瓶颈', String(ds[3].bottleneck));
}

console.log('\n【5】熬糖温度：浓度上升、焦化上升，收率非单调');
{
  const temps = [90, 100, 112, 120, 130, 140];
  const ds = temps.map((T) => at({ boilTemp: T }));
  console.log(`    ${temps.map((T, i) => `${T}°C: ${(ds[i].brix * 100).toFixed(1)}Bx / 收率 ${(ds[i].boilYield * 100).toFixed(0)}% / 白度 ${(ds[i].whiteness * 100).toFixed(0)}%`).join(' | ')}`);
  ok(ds[0].brix < ds[1].brix && ds[1].brix < ds[2].brix && ds[2].brix < ds[3].brix, '糖度随温度上升');
  ok(ds[3].boilYield > ds[0].boilYield && ds[3].boilYield > ds[4].boilYield, '收率先升后降');
  near(ds[2].boilYield, 0.9626169, 1e-6, '112°C 收率约 96.3%');
  near(ds[4].burn, Math.pow(10 / 20, 2), 1e-12, '130°C 焦化 = (10/20)^2');
  near(ds[5].burn, 1, 1e-12, '140°C 焦化饱和');
  near(ds[5].boilYield, 0, 1e-12, '140°C 收率为 0');
  ok(ds[2].whiteness > ds[3].whiteness && ds[3].whiteness > ds[4].whiteness && ds[4].whiteness > ds[5].whiteness, '白度随温度下降');
  near(ds[2].whiteness, 1 - 0.85 * (7 / 30), 1e-12, '112°C 白度公式');
  near(ds[5].whiteness, CONST.boil.colorMin, 1e-12, '140°C 白度到达下限');
  ok(ds[0].status === 'thinboil' && ds[0].statusLevel === 'warn', '90°C 判熬得不够浓');
  ok(ds[2].status === 'sacch' && ds[2].statusLevel === 'ok', '112°C 状态正常');
  ok(ds[3].status === 'dark' && ds[3].statusLevel === 'warn', '120°C 判火深（白度下降）');
  ok(ds[4].status === 'dark', '130°C 判火深');
  let best = { T: 0, y: 0 };
  for (let T = 80; T <= 140; T += 0.25) {
    const y = at({ boilTemp: T }).boilYield;
    if (y > best.y) best = { T, y };
  }
  ok(best.T >= 114 && best.T <= 120, '数值扫描峰值落在 114–120°C', `${best.T}°C`);
  near(best.y, 1, 1e-9, '峰值熬糖收率为 100%');
  near(ds[0].brix, 0.60 + 0.20 * (1 - Math.exp(-(90 - 80) / 25)), 1e-12, '糖度公式');
}

console.log('\n【6】五环产能与瓶颈');
{
  const d = at({});
  near(d.maltCap, 8 / 0.08, 1e-9, '麦芽产能 = 8 kg ÷ 8%');
  near(d.sacchCap, 60, 1e-12, '糖化产能 = 60 kg 米/日');
  near(d.boilCap, 55 / d.syrupPerRice, 1e-9, '熬糖产能 = 55 kg饴糖/日 ÷ 单位产率');
  near(d.finishCap, 36 / d.syrupPerRice, 1e-9, '收贮产能 = 36 kg饴糖/日 ÷ 单位产率');
  near(d.riceUsed, Math.min(d.maltCap, 70, d.sacchCap, d.boilCap, d.finishCap), 1e-9, '过缸糯米 = 五环最小值');
  ok(d.bottleneck === 2 && d.limiter === 2, '默认瓶颈 = 糖化');
  near(d.syrupOut, d.riceUsed * d.sugarYield * d.boilYield, 1e-9, '日产 = 过缸米 × 出糖率 × 熬糖收率');

  const r120 = at({ rice: 120 });
  ok(r120.bottleneck === 2, '加米到 120 仍卡在糖化', String(r120.bottleneck));
  near(r120.syrupOut, d.syrupOut, 1e-9, '加米不改变日产（糖化已满）');
  const r20 = at({ rice: 20 });
  ok(r20.bottleneck === 1 && r20.status === 'rice', '米太少时瓶颈回到米');
  near(r20.syrupOut, 20 * d.sugarYield * d.boilYield, 1e-9, '米 20 kg 时日产按 20 kg 计');
  const malt20 = at({ maltRatio: 20 });
  ok(malt20.bottleneck === 0 && malt20.status === 'malt', '麦芽 20% 时瓶颈移到麦芽');
  near(malt20.maltCap, 40, 1e-9, '麦芽产能 8/0.2 = 40 kg 米/日');
  near(malt20.syrupOut, 40 * malt20.sugarYield * malt20.boilYield, 1e-9, '麦芽限产时日产按 40 kg 米计');
  const no = at({ malt: 0 });
  ok(no.bottleneck === 0 && no.riceUsed === 0, '无麦芽时整链停止');
  ok(no.status === 'nomalt' && no.statusLevel === 'warn', '无麦芽告警');
  const empty = at({ rice: 0 });
  ok(empty.status === 'empty' && empty.statusLevel === 'idle' && empty.syrupOut === 0, '无米时链停住');
  ok(empty.bottleneck === 1, '无米时瓶颈指向米');
}

console.log('\n【7】质量守恒与单位换算');
{
  const s = new YixiSim();
  const d = s.derive();
  near(d.sugarYield, d.sacchRate * 0.72 * 1.0556 * 0.92, 1e-12, '出糖率 = 糖化率 × 0.72 × 1.0556 × 0.92');
  near(d.sugarMass, d.riceUsed * d.sugarYield, 1e-9, '滤出糖 = 过缸米 × 出糖率');
  near(d.syrupOut, d.sugarMass * d.boilYield, 1e-9, '饴糖 = 滤出糖 × 熬糖收率');
  near(d.maltPerDay, d.riceUsed * 0.08, 1e-9, '日耗麦芽 = 过缸米 × 8%');
  near(d.syrupYield, d.syrupOut / s.p.rice, 1e-12, '饴糖得率 = 日产 / 日投糯米');
  near(d.ricePerSyrup, s.p.rice / d.syrupOut, 1e-9, '米单耗 = 日投糯米 / 日产饴糖');
  near(d.maltPerDay, 4.8, 1e-9, '默认 60 kg 米 × 8% = 4.8 kg 麦芽');
  near(CONST.enzyme.maltoseFactor, 342.30 / (2 * 162.14), 1e-4, '淀粉→麦芽糖质量比 1.0556');
  near(CONST.enzyme.starchFrac * CONST.enzyme.maltoseFactor * CONST.enzyme.extractFrac, 0.6991, 0.001, '每 kg 糯米出糖上限约 0.699 kg');
  ok(CONST.mash.optC === 60, '最适糖化温度取 60°C');
  ok(CONST.capacity.maltKgPerDay === 8 && CONST.capacity.sacchKgRicePerDay === 60, '产能常量取值与说明一致');
  ok(READOUTS.find((r) => r.id === 'sacchRate').scale === 100, '糖化率按 100 倍显示');
  ok(READOUTS.find((r) => r.id === 'brix').scale === 100, '糖度按 100 倍显示');
  ok(READOUTS.find((r) => r.id === 'whiteness').scale === 100, '白度按 100 倍显示');
}

console.log('\n【8】步进、预热与暂停');
{
  const s = new YixiSim();
  const t0 = s.time;
  s.step(1);
  ok(s.time > t0, 'step 推进 time');
  ok(s.theta > 0 && s.omega > 0, 'step 推进 theta/omega', `θ=${s.theta.toFixed(2)} ω=${s.omega.toFixed(2)}`);
  near(s.time, 1, 1e-12, 'timeScale=1 时步进 1 秒');
  const th1 = s.theta;
  s.paused = true;
  s.step(2);
  near(s.theta, th1, 1e-12, '暂停后 theta 不动');
  s.paused = false;
  s.timeScale = 2;
  const t1 = s.time;
  s.step(1);
  near(s.time, t1 + 2, 1e-12, 'timeScale=2 时 1 秒走 2 秒');
  const n = new YixiSim();
  n.spinUp(60);
  ok(n.time >= 59.9, '预热推进时间', n.time.toFixed(2));
  ok(n.theta >= 0 && n.theta < Math.PI * 2, 'theta 保持在 [0, 2π)');
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts 返回空数组');
}

console.log('\n【9】几何与模型常量自洽');
{
  const L = CONST.layout;
  ok(L.malt.x < L.steamer.x && L.steamer.x < L.vat.x, '工艺链：麦芽在甑左，甑在糖化缸左');
  ok(L.vat.x < L.filter.x && L.filter.x < L.boil.x && L.boil.x < L.finish.x, '工艺链：糖化缸 → 过滤 → 熬糖 → 拉糖');
  ok(L.steamer.baseY > L.stove.topY, '甑坐在灶台之上');
  ok(L.steamer.h > 0 && L.steamer.r > 0, '甑尺寸为正');
  ok(L.vat.r > 0 && L.vat.h > 0, '糖化缸尺寸为正');
  ok(L.filter.bagY > L.filter.jar.h, '滤袋高于接糖缸');
  ok(L.filter.postH > L.filter.bagY, '滤架高于滤袋');
  ok(L.boil.potTopY > L.boil.stoveH, '锅口高于灶台');
  ok(L.finish.tableH > 0 && L.finish.hookTopY > L.finish.tableH, '拉糖钩高于桌面');
  ok(L.finish.hookZ < L.finish.z, '拉糖钩在桌后侧（Z 方向）');
  ok(CONST.mash.sigmaLowC > 0 && CONST.mash.sigmaHighC > 0, '温度窗口两侧宽度为正');
  ok(CONST.mash.lowC < CONST.mash.optC && CONST.mash.optC < CONST.mash.highC, '温度窗口有上下界');
  ok(CONST.boil.burnStartC < CONST.boil.burnFullC, '焦化温度区间为正');
  ok(CONST.boil.colorStartC > CONST.boil.tRefC, '白度下降前先经历浓缩');
  const zs = [L.malt.z, L.steamer.z, L.vat.z, L.filter.z, L.boil.z, L.finish.z];
  ok(art.clip.min < Math.min(...zs) && art.clip.max > Math.max(...zs), 'clip 范围覆盖整条链（Z 向剖切）');
  ok(art.views.some((v) => v.id === 'section' && v.clip === true), '剖视视角存在');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
