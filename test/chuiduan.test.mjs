/** 锤锻仿真自检：node test/chuiduan.test.mjs */
import {
  ChuiduanSim, impactEnergy, forgeProgress, temperatureFactors,
} from '../src/artifacts/chuiduan/sim.js';
import {
  CONST, READOUTS, CHAIN, PASSAGE, PARTS, PARAM_DEFS, QUESTIONS,
  META, SOURCES, HISTORICAL, HISTORICAL_NOTE, EVIDENCE,
} from '../src/artifacts/chuiduan/data.js';
import ART from '../src/artifacts/chuiduan/index.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${Number(a).toFixed(6)} vs ${Number(b).toFixed(6)})`);
const UNIT = CONST.units;

console.log('\n【1】默认参数与数据契约');
{
  const s = new ChuiduanSim();
  const d = s.derive();
  console.log(`    炉温 ${d.furnaceT.toFixed(0)}°C | 到位 ${(d.progress * 100).toFixed(1)}% | 单次能 ${d.energy.toFixed(0)} J`);
  console.log(`    硬度 ${d.hardness.toFixed(0)} HB | 韧性 ${(d.toughness * 100).toFixed(0)} 分 | 成型合格 ${(d.yieldRate * 100).toFixed(1)}% | 日产 ${d.piecesPerDay.toFixed(1)} 件`);
  for (const r of READOUTS) ok(Number.isFinite(d[r.id]), `读数 ${r.id} 有有限值`, String(d[r.id]));
  ok(d.status === 'ok', '默认状态正常', d.status);
  ok(d.statusLevel === 'ok', '默认 statusLevel 为 ok', d.statusLevel);
  ok(d.bottleneck === -1, '默认没有单一瓶颈', String(d.bottleneck));
  ok(d.progress > 0.85 && d.progress < 0.95, '默认锻打到位约 89%', d.progress.toFixed(4));
  ok(d.yieldRate > 0.85 && d.yieldRate < 0.95, '默认成形合格率约 89%', d.yieldRate.toFixed(4));
  ok(d.quench === true, '默认淬火');
  ok(d.reuse === false, '默认毛铁');
  ok(d.piecesPerDay > 5 && d.piecesPerDay < 30, '默认日产在合理区间', d.piecesPerDay.toFixed(2));

  ok(Array.isArray(READOUTS) && READOUTS.length >= 12, 'READOUTS 数量充足');
  ok(CHAIN.length === 5 && CHAIN.join('') === '铁炉锤砧器', 'CHAIN 五环：铁、炉、锤、砧、器');
  ok(Array.isArray(PARTS) && PARTS.length === 8, 'PARTS 八项');
  ok(PARTS.every((p) => p.id && p.name && p.role && p.basis && p.highlight && p.ev), 'PARTS 字段齐全');
  ok(new Set(PARTS.map((p) => p.id)).size === PARTS.length, 'PARTS id 不重复');
  ok(PARTS.every((p) => EVIDENCE[p.ev]), 'PARTS 证据等级合法');
  ok(PASSAGE.length >= 12, 'PASSAGE 至少 12 段', String(PASSAGE.length));
  ok(PASSAGE.every((p) => p.text && p.note && p.ev), 'PASSAGE 均带 note 与 ev');
  ok(PASSAGE.every((p) => p.ev === 'A'), 'PASSAGE 原文均为 A 级');
  ok(PASSAGE.some((p) => /十耗其三/.test(p.text) && /十止耗去其一/.test(p.text)), '原文含毛铁/劳铁锻耗句');
  ok(PASSAGE.some((p) => /入清水淬之/.test(p.text) && /健钢、健铁/.test(p.text)), '原文含淬火「入清水淬之」');
  ok(PASSAGE.some((p) => /生铁淋口/.test(p.text) && /入水淬健/.test(p.text)), '原文含锄镈生铁淋口与淬健');
  ok(PASSAGE.some((p) => /淋生铁三钱为率/.test(p.text)), '原文含「淋生铁三钱为率」');
  ok(PASSAGE.some((p) => /不钢，亦不淬健/.test(p.text)), '原文含锯「不钢，亦不淬健」');
  ok(PASSAGE.some((p) => /先成四爪/.test(p.text) && /合药不用黄泥/.test(p.text)), '原文含锚的逐节接身与合药');
  ok(PASSAGE.some((p) => /留针二三口/.test(p.text) || /留针二三/.test(p.text)), '原文含针的外针试火候');
  ok(PASSAGE.some((p) => /铁损其十者，铜只去其一/.test(p.text)), '原文含铜耗与铁耗之比');
  ok(PASSAGE.some((p) => /声俱从冷锤点发/.test(p.text)), '原文含冷锤开声');
  ok(PASSAGE.some((p) => /入火退去健性/.test(p.text)), '锉条有「入火退去健性」的退火再用');
  ok(QUESTIONS.length >= 5 && QUESTIONS.every((q) => q.q && q.a && q.why), '思考题 ≥5 且带 a/why');
  const toggles = PARAM_DEFS.filter((p) => p.toggle);
  ok(toggles.length >= 1, '至少一个 toggle 开关');
  ok(PARAM_DEFS.some((p) => p.id === 'fire' && p.toggle), '有起火/停火 toggle');
  ok(PARAM_DEFS.some((p) => p.id === 'quench' && p.toggle), '有淬火/退火 toggle');
  ok(PARAM_DEFS.some((p) => p.id === 'reuse' && p.toggle), '有毛铁/劳铁 toggle');
  ok(PARAM_DEFS.find((p) => p.id === 'fuel').def === 70, '默认燃料 70%');
  ok(PARAM_DEFS.find((p) => p.id === 'air').def === 70, '默认鼓风 70%');
  ok(PARAM_DEFS.find((p) => p.id === 'm').def === 5, '默认锤重 5 kg');
  ok(PARAM_DEFS.find((p) => p.id === 'v').def === 6, '默认锤速 6 m/s');
  ok(PARAM_DEFS.find((p) => p.id === 'blows').def === 30, '默认锤击 30 次');
  ok(META.title === '锤锻', 'META.title 为锤锻');
  ok(META.chapter === '锤锻第十', 'META.chapter 正确');
  ok(META.image.src === '', 'META.image.src 为空（无可用原图）');
  ok(/暂未取得可用的公有领域数字化版本/.test(META.image.note), 'META.image.note 说明缺图原因');
  ok(META.image.caption === '', 'META.image.caption 为空');
  ok(SOURCES.length >= 10 && SOURCES.every((s) => s.cite && s.url), 'SOURCES 齐全');
  ok(SOURCES.some((s) => /Project Gutenberg/.test(s.cite)), 'SOURCES 含互校本');
  ok(SOURCES.filter((s) => /天工开物·锤锻第十/.test(s.cite)).length >= 8, 'SOURCES 覆盖多个分节');
  ok(HISTORICAL.length >= 20 && HISTORICAL.every((h) => h.label && h.value && h.source && h.ev), 'HISTORICAL 齐全');
  ok(HISTORICAL.every((h) => h.ev === 'A'), 'HISTORICAL 均为 A 级');
  ok(/复原/.test(HISTORICAL_NOTE), 'HISTORICAL_NOTE 说明复原值');
  ok(ART.id === 'chuiduan' && ART.title === '锤锻' && ART.chapter === '锤锻第十', 'index 契约正确');
  ok(Array.isArray(ART.views) && ART.views.length >= 2, 'views ≥2');
  ok(ART.views.some((v) => v.id === 'overview' && v.clip === false), '有 overview 视角');
  ok(ART.views.some((v) => v.clip === true), '有 clip:true 的剖视');
  ok(ART.clip && ART.clip.min < ART.clip.max && ART.clip.def >= ART.clip.min && ART.clip.def <= ART.clip.max, 'clip 范围与默认值合法');
  ok(typeof ART.Sim === 'function' && typeof ART.build === 'function', 'index 暴露 Sim/build');
}

console.log('\n【2】锤击能量、锤次与边际递减');
{
  near(impactEnergy(5, 6), 90, 1e-12, 'E = ½·5·6² = 90 J');
  near(impactEnergy(8, 8), 256, 1e-12, 'E = ½·8·8² = 256 J');
  near(impactEnergy(8, 6) / impactEnergy(4, 6), 2, 1e-12, '锤重加倍，能量加倍');
  near(impactEnergy(5, 12) / impactEnergy(5, 6), 4, 1e-12, '锤速加倍，能量变四倍');
  near(impactEnergy(5, 0), 0, 1e-12, '锤速为 0，能量为 0');

  const p0 = forgeProgress(0);
  const p1 = forgeProgress(1200);
  const p2 = forgeProgress(2400);
  console.log(`    0/1200/2400 J：${(p0 * 100).toFixed(1)}% / ${(p1 * 100).toFixed(1)}% / ${(p2 * 100).toFixed(1)}%`);
  ok(p2 - p1 < p1 - p0, '等量加能量，到位度增量递减');
  near(p1, 1 - Math.exp(-1), 1e-12, 'forgeProgress(1200) = 1 − e⁻¹');
  near(forgeProgress(2700), 1 - Math.exp(-2.25), 1e-12, '默认 2700 J 到位度 = 1 − e⁻²·²⁵');
  near(forgeProgress(2700, 0.5), 0.5 * (1 - Math.exp(-2.25)), 1e-12, '欠热热因子把到位度打折');

  const d30 = new ChuiduanSim({ blows: 30 }).derive();
  const d60 = new ChuiduanSim({ blows: 60 }).derive();
  const d80 = new ChuiduanSim({ blows: 80 }).derive();
  near(d30.totalEnergy, 2700, 1e-9, '30 次累计 2700 J');
  near(d60.totalEnergy, 5400, 1e-9, '60 次累计 5400 J');
  ok(d60.progress > d30.progress, '锤次多，到位度高');
  ok(d60.progress - d30.progress < d30.progress, '后 30 锤的增益小于前 30 锤');
  ok(d80.status === 'overworked', '80 次进入过锻状态', d80.status);
  ok(d80.overBlow > d60.overBlow, '过锻系数随累计能量上升');
  ok(d80.yieldRate < d60.yieldRate, '过锻使成形合格率下降');
  ok(d60.piecesPerDay > d30.piecesPerDay, '60 次时日产略高于 30 次');
  ok(d80.piecesPerDay < d60.piecesPerDay, '80 次过锻时日产反而下降');
  ok(new ChuiduanSim({ blows: 0 }).derive().status === 'noblow', '0 次为 noblow');
}

console.log('\n【3】温度窗口：欠热与过烧');
{
  const d = new ChuiduanSim().derive();
  const low = new ChuiduanSim({ fuel: 50, air: 50 }).derive();
  const high = new ChuiduanSim({ fuel: 100, air: 100 }).derive();
  const noFire = new ChuiduanSim({ fire: 0 }).derive();
  const noAir = new ChuiduanSim({ air: 0 }).derive();
  console.log(`    默认 ${d.furnaceT.toFixed(0)}°C ${d.status} | 50/50 ${low.furnaceT.toFixed(0)}°C ${low.status} | 100/100 ${high.furnaceT.toFixed(0)}°C ${high.status}`);
  near(d.furnaceT, 20 + 1500 * 0.7 * ((0.7 / 0.85) * 1.15), 1e-9, '默认炉温 = 20 + 1500·燃料·归一化风量');
  near(low.furnaceT, 20 + 1500 * 0.5 * ((0.5 / 0.65) * 1.15), 1e-9, '50/50 炉温符合乘积式');
  near(high.furnaceT, 1520, 1e-9, '满燃料满风炉温 1520°C');
  ok(d.furnaceT >= CONST.forge.Tmin && d.furnaceT <= CONST.forge.overT, '默认炉温在锻造窗口内');
  ok(low.status === 'underheat' && low.bottleneck === 1, '50/50 欠热，瓶颈在炉');
  ok(low.yieldRate < 0.01, '欠热时成形合格率接近 0', low.yieldRate.toFixed(3));
  ok(high.status === 'overburn' && high.bottleneck === 1, '100/100 过烧，瓶颈在炉');
  ok(high.overFrac > 0.9, '满火过烧系数接近 1');
  ok(high.scaleLoss > d.scaleLoss, '过烧增加氧化烧损', `${high.scaleLoss.toFixed(2)} vs ${d.scaleLoss.toFixed(2)}`);
  ok(high.hardness < d.hardness, '过烧后硬度下降');
  ok(high.toughness < d.toughness, '过烧后韧性下降');
  ok(high.yieldRate < d.yieldRate, '过烧后成形合格率下降');
  ok(noFire.status === 'idle' && noFire.statusLevel === 'idle' && noFire.bottleneck === 1, '停火→idle，瓶颈在炉');
  ok(noFire.yieldRate === 0 && noFire.piecesPerDay === 0, '停火不出器');
  ok(noAir.status === 'stalled' && noAir.furnaceT === CONST.ambientT, '风量 0 烧不起来');
  ok(noAir.yieldRate === 0, '烧不起来不出器');

  // 温度窗口的非单调：热因子与过烧系数直接扫描
  const qAt = (T) => {
    const f = temperatureFactors(T);
    return forgeProgress(2700, f.hotFactor) * (1 - 0.60 * f.overFrac);
  };
  const q850 = qAt(850), q1014 = qAt(1014), q1350 = qAt(1350), q500 = qAt(500);
  console.log(`    质量(T)：500°C ${(q500 * 100).toFixed(0)}% | 850°C ${(q850 * 100).toFixed(0)}% | 1014°C ${(q1014 * 100).toFixed(0)}% | 1350°C ${(q1350 * 100).toFixed(0)}%`);
  ok(q1014 > q850 && q1014 > q1350, '窗口内质量高于两侧');
  ok(q1014 > q500, '太冷打不动');
  let best = { T: -1, q: -1 };
  for (let T = 400; T <= 1500; T += 10) {
    const q = qAt(T);
    if (q > best.q) best = { T, q };
  }
  console.log(`    扫描峰值：T≈${best.T}°C，质量 ${(best.q * 100).toFixed(1)}%`);
  ok(best.T >= 900 && best.T <= 1200, '温度窗口峰值在 900–1200°C');
  ok(best.q > q850 && best.q > q1350, '峰值高于两端');
}

console.log('\n【4】淬火 / 退火的硬与韧');
{
  const q = new ChuiduanSim({ quench: 1 }).derive();
  const a = new ChuiduanSim({ quench: 0 }).derive();
  console.log(`    淬火：${q.hardness.toFixed(0)} HB / 韧性 ${(q.toughness * 100).toFixed(0)} | 退火：${a.hardness.toFixed(0)} HB / 韧性 ${(a.toughness * 100).toFixed(0)}`);
  ok(q.hardness > a.hardness, '淬火硬度高于退火');
  ok(q.toughness < a.toughness, '淬火韧性低于退火');
  ok(q.status === 'ok' && a.status === 'ok', '两种处理都判为正常（取舍，不是好坏）');
  near(a.hardness, CONST.quench.hardBase + CONST.quench.hardForge * a.progress, 1e-9, '退火硬度 = 基体 + 锤打硬化');
  near(q.hardness, CONST.quench.hardBase + CONST.quench.hardForge * q.progress +
    CONST.quench.hardQuench * (0.4 + 0.6 * q.progress), 1e-9, '淬火硬度 = 基体 + 锤打 + 淬火增硬');
  near(q.toughness, 0.92 - 0.45 * (0.4 + 0.6 * q.progress), 1e-9, '淬火韧性 = 0.92 − 0.45·(0.4+0.6·到位)');
  near(a.toughness, 0.92, 1e-9, '退火韧性回到基体 0.92');
  ok(a.cycleMin > q.cycleMin, '退火缓冷使单件工时更长');
  ok(a.piecesPerDay < q.piecesPerDay, '退火日产低于淬火', `${a.piecesPerDay.toFixed(2)} < ${q.piecesPerDay.toFixed(2)}`);

  const overBurnQ = new ChuiduanSim({ fuel: 100, air: 100 }).derive();
  const overBurnA = new ChuiduanSim({ fuel: 100, air: 100, quench: 0 }).derive();
  ok(overBurnQ.hardness < q.hardness && overBurnQ.toughness < q.toughness, '过烧使淬火后的硬与韧同时受损');
  ok(overBurnA.hardness < a.hardness, '过烧也让退火态硬度下降');
}

console.log('\n【5】铁耗、铜耗与明代单位换算');
{
  const raw = new ChuiduanSim().derive();
  const reused = new ChuiduanSim({ reuse: 1 }).derive();
  near(raw.ironLoss, 0.30, 1e-12, '毛铁锻耗 = 十耗其三 = 30%');
  near(reused.ironLoss, 0.10, 1e-12, '劳铁锻耗 = 十止耗去其一 = 10%');
  near(raw.ironPerPiece, 1.2 / 0.7, 1e-12, '毛铁每件耗铁 = 1.2 kg / 0.7');
  near(reused.ironPerPiece, 1.2 / 0.9, 1e-12, '劳铁每件耗铁 = 1.2 kg / 0.9');
  near(raw.copperLoss, 0.03, 1e-12, '默认铜锤耗 = 铁耗 × 1/10 = 3%');
  near(reused.copperLoss, 0.01, 1e-12, '劳铁时铜锤耗 = 1%');
  ok(raw.ironPerPiece > reused.ironPerPiece, '毛铁比劳铁更费料');

  near(UNIT.jinKg, UNIT.liangKg * UNIT.liangPerJin, 1e-12, '1 斤 = 16 两（约 596.8 g）');
  near(UNIT.liangKg / UNIT.qianPerLiang, 0.00373, 1e-12, '1 钱 ≈ 3.73 g');
  const qianPerJin = 3 / (UNIT.liangPerJin * UNIT.qianPerLiang);
  near(qianPerJin, 0.01875, 1e-12, '3 钱 / 1 斤 = 1.875%');
  near(3 * UNIT.liangKg / UNIT.qianPerLiang * 1000, 11.19, 1e-9, '3 钱 ≈ 11.19 g');
  near(2 * UNIT.chiM / UNIT.fenPerChi * 1000, 6.4, 1e-12, '2 分 ≈ 6.4 mm');
  near(7 / 10, 0.7, 1e-12, '「煤炭居十七」读作 70%');
  near(3 / 10, 0.3, 1e-12, '「木炭居十三」读作 30%');
  ok(CONST.loss.copperRatio === 0.1, '铜耗比 = 铁耗的 1/10');
}

console.log('\n【6】工时、步进与预热');
{
  const s = new ChuiduanSim();
  const d = s.derive();
  near(d.cycleMin, (d.heatTime + d.hammerTime + d.coolTime) * 60, 1e-9, '单件工时 = 加热 + 锤击 + 冷却');
  near(d.heatTime, (900 - 20) / (900 * 0.7 * ((0.7 / 0.85) * 1.15)), 1e-9, '加热时间 = (900−20)/(900·燃烧强度)');
  near(d.hammerTime, 30 / (50 * 60), 1e-12, '锤击时间 = 30 次 /(50 次/分)');
  near(d.coolTime, 0.10, 1e-12, '淬火冷却时间 0.10 h');
  near(d.piecesPerDay, 24 / d.cycleH * d.yieldRate, 1e-9, '日产 = 24 h / 工时 × 成形合格率');

  const t0 = s.time;
  s.step(1);
  ok(s.time > t0, 'step 推进 time');
  ok(s.omega > 0 && s.theta >= 0, 'step 推进 theta/omega');
  near(s.time, 1, 1e-12, 'timeScale=1 时步进 1 秒');
  const th1 = s.theta;
  s.paused = true;
  s.step(2);
  near(s.theta, th1, 1e-12, '暂停后 theta 不动');
  s.paused = false;
  s.timeScale = 2;
  const t1 = s.time;
  s.step(1);
  near(s.time, t1 + 2, 1e-12, 'timeScale=2 时步进 2 秒');
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts 返回空数组');

  const n = new ChuiduanSim();
  n.spinUp(60);
  ok(n.time >= 59.9, '预热推进时间', n.time.toFixed(2));
  ok(n.theta >= 0 && n.theta < Math.PI * 2, 'theta 保持在 [0,2π)');
  near(n.theta, 0, 1e-12, '预热后锤停在抬起位置');
  near(n.omega, 0, 1e-12, '预热后 omega 归零（等待下一帧）');

  const noBlow = new ChuiduanSim({ blows: 0 });
  noBlow.step(2);
  near(noBlow.theta, 0, 1e-12, '锤次为 0 时锤不动');
  near(noBlow.omega, 0, 1e-12, '锤次为 0 时 omega 为 0');
  const off = new ChuiduanSim({ fire: 0 });
  off.step(3);
  near(off.theta, 0, 1e-12, '停火后演示相位冻结');
  const m = new ChuiduanSim();
  m.step(200);
  ok(m.theta >= 0 && m.theta < Math.PI * 2, '长时间步进后 theta 仍在 [0,2π)');

  const slow = new ChuiduanSim({ v: 2 });
  const fast = new ChuiduanSim({ v: 12 });
  slow.step(0.1); fast.step(0.1);
  ok(fast.omega > slow.omega, '锤速越高，演示中摆得越快');
  ok(fast.theta > slow.theta, '同样 0.1 s，锤速高时相位走得更多');
}

console.log('\n【7】状态与瓶颈索引');
{
  const cases = [
    ['ok', {}, -1],
    ['underheat', { fuel: 50, air: 50 }, 1],
    ['overburn', { fuel: 100, air: 100 }, 1],
    ['idle', { fire: 0 }, 1],
    ['stalled', { air: 0 }, 1],
    ['noblow', { blows: 0 }, 2],
    ['underworked', { blows: 15 }, 2],
    ['overworked', { blows: 80 }, 3],
  ];
  for (const [want, params, bn] of cases) {
    const d = new ChuiduanSim(params).derive();
    ok(d.status === want, `状态 ${want}`, d.status);
    ok(d.bottleneck === bn, `${want} 的瓶颈索引 ${bn}`, String(d.bottleneck));
    ok(typeof d.statusText === 'string' && d.statusText.length > 10, `${want} 有 statusText`);
    ok(typeof d.chainNote === 'string' && d.chainNote.length > 5, `${want} 有 chainNote`);
    ok(['ok', 'warn', 'idle'].includes(d.statusLevel), `${want} 的 statusLevel 合法`, d.statusLevel);
  }
}

console.log('\n【8】几何常量与画面自洽');
{
  const A = CONST.layout.anvil;
  const topSurface = A.topY + A.topH / 2;
  near(topSurface, 0.87, 1e-12, '砧面高程 = 0.87 m');
  near(A.billet.y, topSurface + A.billet.h / 2, 1e-12, '铁坯中心 = 砧面 + 半高');
  const Q = CONST.layout.quench;
  ok(Q.waterY > 0 && Q.waterY < Q.h, '水面在桶内');
  const F = CONST.layout.furnace;
  ok(F.fireZ > F.z - F.bodyD / 2 && F.fireZ < F.z + F.bodyD / 2, '炉火在炉膛内部');
  ok(F.fireY > 0 && F.fireY < F.plinthH + F.bodyH, '炉火高度在炉膛内');
  const H = CONST.layout.hammer;
  const headBaseY = H.pivotY - H.handleLen * Math.cos(H.basePhi);
  const headBaseZ = H.pivotZ - H.handleLen * Math.sin(H.basePhi);
  near(headBaseZ, A.z, 0.02, '锤头最低点大致在砧子上方');
  ok(headBaseY > topSurface, '锤头最低点高于砧面');
  ok(Math.abs(headBaseY - (topSurface + A.billet.h + H.headH / 2)) < 0.06, '锤头与铁坯顶面的间隙合理');
  ok(H.frameHalfX > 0 && H.pivotZ > A.z, '锤架在砧后上方');
  const P = CONST.layout.product;
  ok(P.tableH > 0.5 && P.tableW > 0.8, '成器台为米级');
  ok(CONST.visual.period > 0, '锤起落演示周期为正');
  ok(CONST.heat.tScale > 0 && CONST.forge.Tmin < CONST.forge.overT, '温度窗口边界有序');
  ok(CONST.hammer.overStart < CONST.hammer.overEnd, '过锻边界有序');
  ok(CONST.quality.minToughness > 0 && CONST.quality.minToughness < 0.1, '韧性下限合理');
  ok(CONST.cycle.blankKg > 0, '坯料重为正');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
