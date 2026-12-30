/** 造皮纸仿真自检：node test/zaozhipi.test.mjs */
import { ZaozhipiSim } from '../src/artifacts/zaozhipi/sim.js';
import {
  CONST, READOUTS, CHAIN, PASSAGE, PARTS, PARAM_DEFS, QUESTIONS, META,
  HISTORICAL, SOURCES,
} from '../src/artifacts/zaozhipi/data.js';
import artifact from '../src/artifacts/zaozhipi/index.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(4)} vs ${b.toFixed(4)})`);

const beatParts = (B) => {
  const dispersion = 1 - Math.exp(-B / CONST.beat.dispTau);
  const lenKeep = 1 / (1 + Math.pow(B / CONST.beat.lenScale, CONST.beat.lenPower));
  return { dispersion, lenKeep, factor: Math.sqrt(dispersion * lenKeep) };
};

console.log('\n【1】默认参数与数据契约');
{
  const s = new ZaozhipiSim();
  const d = s.derive();
  console.log(`    有效纤维 ${d.fiberLength.toFixed(2)} mm | 拉力 ${d.tensile.toFixed(0)} N·m/g | 成浆率 ${(d.pulpYield * 100).toFixed(1)}%`);
  console.log(`    克重 ${d.grammage.toFixed(1)} g/m² | 纸厚 ${d.thickness.toFixed(0)} μm | 日产 ${d.sheetsPerDay.toFixed(0)} 张`);
  console.log(`    单耗 ${d.materialPer1000.toFixed(1)} kg/千张 | 成本指数 ${d.costIndex.toFixed(0)} | 瓶颈 ${d.bottleneck}`);
  for (const r of READOUTS) ok(Number.isFinite(d[r.id]), `读数 ${r.id} 有有限值`, String(d[r.id]));
  ok(d.statusLevel === 'ok', '默认状态正常', d.statusLevel);
  ok(d.status === 'dry', '默认瓶颈为焙干（纸）', d.status);
  ok(d.bottleneck === 4, '默认 bottleneck 指向 CHAIN[4] 纸', String(d.bottleneck));
  ok(d.bottleneck >= 0 && d.bottleneck < CHAIN.length, 'bottleneck 是 CHAIN 合法下标');
  ok(d.statusText.length > 0 && d.chainNote.length > 0, '状态与链说明不为空');
  near(CONST.fiber.defaultBastShare, 0.6, 1e-12, '原文配方默认皮六竹四');
  near(CONST.sheet.area, CONST.sheet.width * CONST.sheet.height, 1e-9, '纸幅面积 = 宽 × 高');
  near(CONST.sheet.area, 0.651, 1e-12, '纸幅面积 0.651 m²');
  ok(CHAIN.length === 5 && CHAIN[0] === '皮' && CHAIN[4] === '纸', 'CHAIN 五环（皮蒸浆抄纸）');
  ok(PARTS.length === 8, 'PARTS 八项');
  ok(PARTS.every((p) => p.id && p.name && p.role && p.basis && p.tech), 'PARTS 字段齐全');
  const ids = PARTS.map((p) => p.id);
  ok(['fiber', 'pot', 'wash', 'mortar', 'vat', 'screen', 'press', 'wall'].every((id) => ids.includes(id)), 'PARTS 覆盖场景各站');
  ok(PASSAGE.length >= 5 && PASSAGE.every((p) => p.text && p.note && p.ev), 'PASSAGE 均带 note 与 ev');
  ok(PASSAGE.every((p) => ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), 'PASSAGE 证据等级合法');
  ok(PASSAGE.some((p) => /楮皮六十斤/.test(p.text)) && PASSAGE.some((p) => /入釜煮糜/.test(p.text)), 'PASSAGE 含原文配方与煮糜');
  ok(PASSAGE.some((p) => /桑穰/.test(p.text)) && PASSAGE.some((p) => /巨帘/.test(p.text)), 'PASSAGE 含桑皮与巨帘');
  ok(QUESTIONS.length >= 5 && QUESTIONS.every((q) => q.q && q.a && q.why), '思考题 ≥5 且带 a/why');
  ok(PARAM_DEFS.some((p) => p.toggle), '至少一个 toggle 开关');
  ok(PARAM_DEFS.some((p) => p.id === 'bastShare'), '楮皮占比可调');
  ok(PARAM_DEFS.some((p) => p.id === 'beat'), '打浆度可调');
  ok(PARAM_DEFS.some((p) => p.id === 'dips'), '荡帘次数可调');
  ok(PARAM_DEFS.some((p) => p.id === 'boil'), '煮糜开关可调');
  ok(PARAM_DEFS.some((p) => p.id === 'fire'), '焙火开关可调');
  ok(META.image.src === '', 'META.image.src 为空（暂无公有领域数字化图）');
  ok(META.image.caption === '', 'META.image.caption 为空');
  ok(/原刊本有造皮纸图/.test(META.image.note) && /暂未取得可用的公有领域数字化版本/.test(META.image.note), 'META.image.note 按要求说明');
  ok(artifact.id === 'zaozhipi' && artifact.title === '造皮纸', '注册契约 id/title 正确');
  ok(artifact.chapter === '杀青第十三 · 造皮纸', '章节写法正确', artifact.chapter);
  ok(Array.isArray(artifact.views) && artifact.views.some((v) => v.id === 'overview'), 'views 含 overview');
  ok(artifact.views.some((v) => v.clip === true), 'views 含 clip:true 的剖视');
  ok(artifact.clip && artifact.clip.min < artifact.clip.max, 'clip 范围有效');
  ok(typeof artifact.build === 'function', 'build 是函数');
  ok(HISTORICAL.every((h) => ['A', 'B', 'C', 'D', 'E'].includes(h.ev)), 'HISTORICAL 证据等级合法');
  ok(SOURCES.length >= 2 && SOURCES.some((x) => /造皮纸/.test(x.cite)), 'SOURCES 含造皮纸');
}

console.log('\n【2】默认公式：配比、煮糜、打浆、克重与产能');
{
  const s = new ZaozhipiSim();
  const d = s.derive();
  const C = CONST;
  const share = 0.6;
  const rawYield = share * C.fiber.bast.yield + (1 - share) * C.fiber.bamboo.yield;
  const cook = 1 - Math.exp(-4 / C.cook.tauH);
  const beat = beatParts(40);
  const beatYield = 1 - C.beat.yieldLoss * 40 / 100;
  const processYield = rawYield * cook * C.wash.retention * beatYield;
  const fiberRaw = share * C.fiber.bast.lengthMm + (1 - share) * C.fiber.bamboo.lengthMm;
  const eff = fiberRaw * beat.lenKeep;
  near(d.rawYield, rawYield, 1e-12, '原料加权得率 = 0.6×0.46 + 0.4×0.50');
  near(d.cookFactor, cook, 1e-12, '煮糜完成度 = 1 − e^(−4/1.4)');
  near(d.cookCap, C.cook.potBatchKg * C.papermaking.workHours / (4 + C.cook.potTurnoverH), 1e-12, '煮糜产能 = 85×10/(4+1)');
  near(d.processedKg, Math.min(120, d.cookCap), 1e-12, '处理量 = min(日投料, 煮糜产能)');
  near(d.dispersion, beat.dispersion, 1e-12, '分散度 = 1 − e^(−B/24)');
  near(d.lenKeep, beat.lenKeep, 1e-12, '纤维保留 = 1/(1+(B/60)^4)');
  near(d.beatScore, beat.factor / d.beatPeak, 1e-12, '打浆适宜度按峰值归一化');
  near(d.beatYield, beatYield, 1e-12, '打浆损失 = 1 − 0.14×B/100');
  near(d.pulpYield, processYield, 1e-12, '成浆率 = 原料得率 × 煮糜 × 洗涤 × 打浆');
  near(d.fiberLengthRaw, fiberRaw, 1e-12, '原料纤维长按占比加权');
  near(d.fiberLength, eff, 1e-12, '有效纤维长 = 原料纤维长 × 纤维保留');
  near(d.tensile, C.fiber.strengthK * Math.sqrt(eff) * (beat.factor / d.beatPeak) * Math.sqrt(cook), 1e-9, '拉力指数公式');
  near(d.sheetMassG, 3 * C.sheet.massPerDipG, 1e-12, '每张绝干浆 = 荡帘次数 × 13 g');
  near(d.grammage, d.sheetMassG / C.sheet.area, 1e-12, '每张克重 = 每张浆质量 / 纸幅面积');
  near(d.thickness, d.grammage / C.sheet.bulkDensity, 1e-12, '纸厚 = 克重 / 紧度');
  near(d.tSheet, C.papermaking.baseSec + 3 * C.papermaking.perDipSec, 1e-12, '抄纸节拍 = 28 + 3×5 s');
  near(d.handCap, C.papermaking.workHours * 3600 / d.tSheet, 1e-9, '抄纸产能 = 工时 / 节拍');
  near(d.dryHours, C.drying.baseHours * Math.pow(d.grammage / C.sheet.refGrammage, C.drying.grammageExponent), 1e-12, '焙干时间 = 0.22 h × (克重/60)^0.5');
  near(d.dryCap, C.drying.positions * C.papermaking.workHours / d.dryHours, 1e-9, '焙干产能 = 18×10 h / 每张焙干时间');
  near(d.pressCap, C.press.batchSheets * C.papermaking.workHours / C.press.cycleHours, 1e-12, '压榨产能 = 80×10/0.5');
  near(d.pulpPerDay, d.processedKg * d.pulpYield, 1e-12, '日产浆 = 处理量 × 成浆率');
  near(d.pulpSheets, d.pulpPerDay * 1000 / d.sheetMassG, 1e-9, '纸浆可抄张数 = 干浆 / 每张浆质量');
  near(d.sheetsPerDay, Math.min(d.pulpSheets, d.handCap, d.pressCap, d.dryCap), 1e-9, '日产 = 各环产能最小值');
  near(d.paperPerDay, d.sheetsPerDay * d.sheetMassG / 1000, 1e-12, '日产干纸 = 张数 × 每张质量 / 1000');
  near(d.yieldRate, d.paperPerDay / s.p.feed, 1e-12, '实际出纸率 = 日产干纸 / 日投料');
  near(d.materialPer1000, s.p.feed * 1000 / d.sheetsPerDay, 1e-9, '皮竹料单耗 = 日投料 / 日产张数 × 1000');
  near(d.materialPer1000 * d.sheetsPerDay / 1000, s.p.feed, 1e-9, '质量守恒：单耗 × 日产张数 = 日投料');
  near(d.sheetMassG, d.grammage * C.sheet.area, 1e-12, '每张质量 = 克重 × 面积');

  // 竹纸对照
  const bambooYield = C.fiber.bamboo.yield * cook * C.wash.retention * beatYield;
  near(d.bambooTensile, C.fiber.strengthK * Math.sqrt(C.fiber.bamboo.lengthMm * beat.lenKeep) * (beat.factor / d.beatPeak) * Math.sqrt(cook), 1e-9, '竹纸拉力对照公式');
  near(d.bambooSheets, d.processedKg * bambooYield * 1000 / d.sheetMassG, 1e-9, '竹纸浆可抄 = 同处理量 × 竹纸成浆率');
  near(d.costIndex, (d.pricePerKg / d.pulpYield) / (C.fiber.bamboo.price / bambooYield) * 100, 1e-9, '成本指数 = 当前原料价/成浆率 相对 竹纸');
}

console.log('\n【3】纤维长与配比：皮纸比竹纸长、贵、强');
{
  const z = new ZaozhipiSim({ bastShare: 0 }).derive();
  const m = new ZaozhipiSim({ bastShare: 60 }).derive();
  const p = new ZaozhipiSim({ bastShare: 100 }).derive();
  console.log(`    0% ${z.fiberLength.toFixed(2)} mm / ${z.tensile.toFixed(0)} N·m/g / 成本 ${z.costIndex.toFixed(0)}`);
  console.log(`    60% ${m.fiberLength.toFixed(2)} mm / ${m.tensile.toFixed(0)} N·m/g / 成本 ${m.costIndex.toFixed(0)}`);
  console.log(`    100% ${p.fiberLength.toFixed(2)} mm / ${p.tensile.toFixed(0)} N·m/g / 成本 ${p.costIndex.toFixed(0)}`);
  ok(z.fiberLength < m.fiberLength && m.fiberLength < p.fiberLength, '楮皮占比越高，有效纤维越长');
  ok(z.tensile < m.tensile && m.tensile < p.tensile, '楮皮占比越高，拉力越大');
  ok(z.pulpYield > m.pulpYield && m.pulpYield > p.pulpYield, '竹麻更多时成浆率略高');
  ok(z.costIndex < m.costIndex && m.costIndex < p.costIndex, '楮皮占比越高，原料成本指数越高');
  near(z.costIndex, 100, 1e-9, '纯竹纸成本指数为 100');
  near(z.tensile, z.bambooTensile, 1e-9, '纯竹时当前拉力等于竹纸对照');
  ok(m.tensile > m.bambooTensile, '默认皮六竹四比纯竹纸拉力强');
  ok(m.bambooSheets > m.pulpSheets, '同处理量下竹纸浆可抄更多张（产率略高）');
  ok(m.costIndex > 100, '皮纸原料成本指数高于竹纸');
  // 纤维长度对拉力的方向：只改纤维长（配方）时，T 随 √L 上升
  const p2 = new ZaozhipiSim({ bastShare: 100, feed: 120 }).derive();
  ok(p2.tensile > m.tensile, '更多长纤维进入配比 → 拉力更高');
}

console.log('\n【4】打浆窗口：欠打则粗、过打则短');
{
  const C = CONST;
  const def = new ZaozhipiSim().derive();
  const low = new ZaozhipiSim({ beat: 10 }).derive();
  const b20 = new ZaozhipiSim({ beat: 20 }).derive();
  const b24 = new ZaozhipiSim({ beat: 24 }).derive();
  const high = new ZaozhipiSim({ beat: 90 }).derive();
  console.log(`    10 °SR：适宜度 ${(low.beatScore * 100).toFixed(0)}% / 纤维 ${low.fiberLength.toFixed(2)} mm / 拉力 ${low.tensile.toFixed(0)}`);
  console.log(`    40 °SR：适宜度 ${(def.beatScore * 100).toFixed(0)}% / 纤维 ${def.fiberLength.toFixed(2)} mm / 拉力 ${def.tensile.toFixed(0)}`);
  console.log(`    90 °SR：适宜度 ${(high.beatScore * 100).toFixed(0)}% / 纤维 ${high.fiberLength.toFixed(2)} mm / 拉力 ${high.tensile.toFixed(0)}`);

  ok(def.beatScore >= C.beat.warnScore, '默认打浆度在窗口内');
  ok(low.beatScore < C.beat.warnScore && high.beatScore < C.beat.warnScore, '两端都低于 92% 适宜度');
  ok(low.status === 'underbeat' && low.statusLevel === 'warn' && low.bottleneck === 2, '10 °SR 判欠打且瓶颈在浆');
  ok(high.status === 'overbeat' && high.statusLevel === 'warn' && high.bottleneck === 2, '90 °SR 判过打且瓶颈在浆');
  ok(def.statusLevel === 'ok' && def.bottleneck !== 2, '默认不因打浆告警');
  ok(b20.beatScore < C.beat.warnScore && b24.beatScore >= C.beat.warnScore, '窗口下缘约在 20–24 °SR');
  // 纤维保留随 B 单调下降：过打则短
  let last = Infinity;
  let mono = true;
  for (let b = 0; b <= 100; b += 5) {
    const d = new ZaozhipiSim({ beat: b }).derive();
    if (d.fiberLength > last + 1e-12) mono = false;
    last = d.fiberLength;
  }
  ok(mono, '纤维长度随打浆度单调下降（过打则短）');
  // 拉力在中间有峰值，不是单调
  let best = { b: 0, t: 0 };
  for (let b = 10; b <= 90; b += 1) {
    const d = new ZaozhipiSim({ beat: b }).derive();
    if (d.tensile > best.t) best = { b, t: d.tensile };
  }
  ok(best.b > 15 && best.b < 60, '拉力峰值落在窗口中段', `${best.b} °SR`);
  ok(def.tensile > low.tensile && def.tensile > high.tensile, '默认拉力高于欠打与过打两端');
  ok(Math.abs(def.beatOpt - 35.5) <= 1, '扫描出的打浆最优点约 35.5 °SR', def.beatOpt.toFixed(1));
  ok(def.tensile > 0 && high.tensile > 0, '两端拉力仍为正（不是除零）');
  // 分散度与保留率的量纲/边界
  near(low.dispersion, 1 - Math.exp(-10 / C.beat.dispTau), 1e-12, '分散度公式');
  ok(low.lenKeep > def.lenKeep && low.lenKeep <= 1, '低打浆保留更多长纤维');
  ok(def.beatScore <= 1 + 1e-12, '归一化适宜度不超过 1');
}

console.log('\n【5】煮糜：时长、冷水与产量');
{
  const C = CONST;
  const h1 = new ZaozhipiSim({ cookHours: 1 }).derive();
  const h2 = new ZaozhipiSim({ cookHours: 2 }).derive();
  const h3 = new ZaozhipiSim({ cookHours: 3 }).derive();
  const h4 = new ZaozhipiSim({ cookHours: 4 }).derive();
  const h8 = new ZaozhipiSim({ cookHours: 8 }).derive();
  const cold = new ZaozhipiSim({ boil: 0 }).derive();
  console.log(`    1h ${(h1.cookFactor * 100).toFixed(0)}% / 成浆 ${(h1.pulpYield * 100).toFixed(1)}% / 拉力 ${h1.tensile.toFixed(0)}`);
  console.log(`    4h ${(h4.cookFactor * 100).toFixed(0)}% / 成浆 ${(h4.pulpYield * 100).toFixed(1)}% / 拉力 ${h4.tensile.toFixed(0)}`);
  console.log(`    8h ${(h8.cookFactor * 100).toFixed(0)}% / 成浆 ${(h8.pulpYield * 100).toFixed(1)}% / 拉力 ${h8.tensile.toFixed(0)}`);
  near(h1.cookFactor, 1 - Math.exp(-1 / C.cook.tauH), 1e-12, '1h 完成度 = 1 − e^(−1/1.4)');
  ok(h1.cookFactor < C.cook.warnFactor, '1h 低于 85% 完成度门槛');
  ok(h1.status === 'undercook' && h1.statusLevel === 'warn' && h1.bottleneck === 1, '1h 判煮得不够且瓶颈在蒸');
  ok(h2.status === 'undercook', '2h 仍判煮得不够');
  ok(h3.status !== 'undercook' && h3.statusLevel === 'ok', '3h 已过完成度门槛');
  ok(h1.pulpYield < h4.pulpYield && h4.pulpYield < h8.pulpYield, '煮得越久，成浆率越高并趋于饱和');
  ok(h1.tensile < h4.tensile && h4.tensile < h8.tensile, '煮得越久，拉力越高并趋于饱和');
  near(cold.cookFactor, C.cook.coldFactor, 1e-12, '冷水不煮的完成度 = 0.25');
  ok(cold.status === 'boil' && cold.statusLevel === 'warn' && cold.bottleneck === 1, '关掉入釜煮糜判蒸煮瓶颈');
  ok(cold.pulpYield < h1.pulpYield && cold.tensile < h1.tensile, '冷水不煮比 1h 还差');
  near(h4.cookCap, C.cook.potBatchKg * C.papermaking.workHours / (4 + C.cook.potTurnoverH), 1e-12, '4h 煮糜产能 170 kg/日');
  near(h8.cookCap, C.cook.potBatchKg * C.papermaking.workHours / (8 + C.cook.potTurnoverH), 1e-12, '8h 煮糜产能 94.4 kg/日');
}

console.log('\n【6】荡帘、克重、纸厚与产量权衡');
{
  const C = CONST;
  const d1 = new ZaozhipiSim({ dips: 1 }).derive();
  const d2 = new ZaozhipiSim({ dips: 2 }).derive();
  const d3 = new ZaozhipiSim({ dips: 3 }).derive();
  const d4 = new ZaozhipiSim({ dips: 4 }).derive();
  const d5 = new ZaozhipiSim({ dips: 5 }).derive();
  console.log(`    1 荡 ${d1.grammage.toFixed(1)} g/m² / 厚 ${d1.thickness.toFixed(0)} μm / ${d1.sheetsPerDay.toFixed(0)} 张`);
  console.log(`    3 荡 ${d3.grammage.toFixed(1)} g/m² / 厚 ${d3.thickness.toFixed(0)} μm / ${d3.sheetsPerDay.toFixed(0)} 张`);
  console.log(`    5 荡 ${d5.grammage.toFixed(1)} g/m² / 厚 ${d5.thickness.toFixed(0)} μm / ${d5.sheetsPerDay.toFixed(0)} 张`);
  ok(d1.grammage < d2.grammage && d2.grammage < d3.grammage && d3.grammage < d4.grammage && d4.grammage < d5.grammage, '荡数越多，每张克重越大');
  ok(d1.thickness < d2.thickness && d5.thickness > d3.thickness, '越厚的纸，纸厚越大');
  ok(d1.sheetsPerDay > d3.sheetsPerDay && d3.sheetsPerDay > d5.sheetsPerDay, '荡数越多，日产张数越少');
  ok(d1.materialPer1000 < d3.materialPer1000 && d3.materialPer1000 < d5.materialPer1000, '荡数越多，皮竹料单耗越高');
  near(d1.grammage, 1 * C.sheet.massPerDipG / C.sheet.area, 1e-12, '1 荡克重 = 13 g / 0.651 m²');
  near(d5.grammage, 5 * C.sheet.massPerDipG / C.sheet.area, 1e-12, '5 荡克重 = 65 g / 0.651 m²');
  near(d5.thickness, d5.grammage / C.sheet.bulkDensity, 1e-12, '5 荡纸厚 = 克重 / 0.65');
  near(d5.tSheet, 28 + 5 * 5, 1e-12, '5 荡抄纸节拍 = 53 s');
  ok(d3.bottleneck === 4, '默认克重下瓶颈在焙干');
  ok(d1.status === 'hand' && d1.bottleneck === 3, '1 荡时抄纸限产');
  ok(d2.status === 'hand' && d2.bottleneck === 3, '2 荡时抄纸限产');
  ok(d3.status === 'dry' && d3.bottleneck === 4, '3 荡时焙墙限产');
  ok(d5.status === 'dry' && d5.bottleneck === 4, '5 荡时焙墙限产');
  near(d1.sheetsPerDay, d1.handCap, 1e-9, '1 荡时产量 = 抄纸产能');
  near(d2.sheetsPerDay, d2.handCap, 1e-9, '2 荡时产量 = 抄纸产能');
  near(d5.sheetsPerDay, d5.dryCap, 1e-9, '5 荡时产量 = 焙干产能');
}

console.log('\n【7】瓶颈转移：皮料、煮糜、抄纸、焙干与停火');
{
  const lowFeed = new ZaozhipiSim({ feed: 40 }).derive();
  const hand = new ZaozhipiSim({ feed: 240, cookHours: 4, dips: 1, beat: 40 }).derive();
  const pot = new ZaozhipiSim({ feed: 240, cookHours: 8, dips: 5, beat: 40 }).derive();
  const fireOff = new ZaozhipiSim({ fire: 0 }).derive();
  console.log(`    日投 40：${lowFeed.sheetsPerDay.toFixed(0)} 张，瓶颈 ${lowFeed.bottleneck}（${lowFeed.status}）`);
  console.log(`    高投 + 1 荡：${hand.sheetsPerDay.toFixed(0)} 张，瓶颈 ${hand.bottleneck}（${hand.status}）`);
  console.log(`    高投 + 8h + 5 荡：${pot.sheetsPerDay.toFixed(0)} 张，瓶颈 ${pot.bottleneck}（${pot.status}）`);
  console.log(`    停火：${fireOff.sheetsPerDay.toFixed(0)} 张，瓶颈 ${fireOff.bottleneck}（${fireOff.status}）`);
  ok(lowFeed.status === 'fiber' && lowFeed.bottleneck === 0, '日投 40 kg 时瓶颈在皮竹料');
  ok(lowFeed.sheetsPerDay < hand.sheetsPerDay, '料少则产量少');
  ok(hand.status === 'hand' && hand.bottleneck === 3, '高投、薄纸时瓶颈转移到抄纸');
  ok(pot.status === 'cook' && pot.bottleneck === 1, '高投、长煮、厚纸时瓶颈在煮糜');
  near(pot.cookCap, 85 * 10 / 9, 1e-9, '8h 煮糜产能 94.4 kg/日');
  ok(pot.cookCap < 240, '8h 煮糜产能小于日投 240 kg');
  ok(fireOff.sheetsPerDay === 0, '停火后日产为 0');
  ok(fireOff.dryCap === 0, '停火后焙干产能为 0');
  ok(fireOff.status === 'nofire' && fireOff.statusLevel === 'idle', '停火状态 idle');
  ok(fireOff.bottleneck === 4, '停火瓶颈在焙干');
  ok(fireOff.pulpYield > 0.35, '停火前段成浆仍然正常', fireOff.pulpYield.toFixed(3));
  near(fireOff.materialPer1000, 0, 1e-12, '停火时单耗记为 0（避免除零）');
  near(fireOff.yieldRate, 0, 1e-12, '停火时实际出纸率为 0');
  // 提高投料但不改变其他参数：默认焙墙限产，产量不变
  const base = new ZaozhipiSim().derive();
  const moreFeed = new ZaozhipiSim({ feed: 240 }).derive();
  near(base.sheetsPerDay, moreFeed.sheetsPerDay, 1e-9, '默认焙墙限产时，加料到 240 kg 不增产');
}

console.log('\n【8】步进、预热、暂停与演示周期');
{
  const s = new ZaozhipiSim();
  const t0 = s.time;
  s.step(1);
  ok(s.time > t0, 'step 推进 time');
  ok(s.theta > 0 && s.omega > 0, 'step 推进 theta/omega', `θ=${s.theta.toFixed(2)} ω=${s.omega.toFixed(2)}`);
  near(s.time, 1, 1e-12, 'timeScale=1 时步进 1 秒');
  near(s.omega, Math.PI * 2 / s._visualPeriod(), 1e-12, 'omega = 2π / 演示周期');
  near(s._visualPeriod(), clampLocal(43 / CONST.papermaking.visualDivisor, CONST.papermaking.visualMin, CONST.papermaking.visualMax), 1e-12, '默认演示周期 = 43/5 = 8.6 s');
  const th1 = s.theta;
  s.paused = true;
  s.step(2);
  near(s.theta, th1, 1e-12, '暂停后 theta 不动');
  s.paused = false;
  s.timeScale = 2;
  s.step(1);
  const n = new ZaozhipiSim();
  n.spinUp(60);
  ok(n.sheetCount >= 5, '预热 60 秒后已抄出多张', String(n.sheetCount));
  ok(n.time >= 59.9, '预热推进时间', n.time.toFixed(2));
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts 返回空数组');
  ok(n.theta >= 0 && n.theta < Math.PI * 2, 'theta 保持在 [0, 2π)');
  const short = new ZaozhipiSim({ dips: 1 }).derive();
  const long = new ZaozhipiSim({ dips: 5 }).derive();
  ok(short.visualPeriod < long.visualPeriod, '厚纸演示周期更长（节拍更慢）');
  ok(short.visualPeriod >= CONST.papermaking.visualMin && long.visualPeriod <= CONST.papermaking.visualMax, '演示周期夹在 3–10 s');
}

console.log('\n【9】几何与模型常量自洽');
{
  const L = CONST.layout, S = CONST.sheet;
  ok(CONST.drying.positions === L.wallCols * L.wallRows, '焙墙挂点数 = 6 列 × 3 行 = 18');
  ok(L.wallCols * S.width <= L.wall.w + 1e-9, '六列纸幅不超出焙墙宽');
  const topPaper = L.wallPaperY0 + (L.wallRows - 1) * L.wallPaperStepY + S.height / 2;
  ok(topPaper <= L.wall.h, '顶层纸幅不超出焙墙高', `${topPaper.toFixed(3)} ≤ ${L.wall.h}`);
  const bottomPaper = L.wallPaperY0 - S.height / 2;
  ok(bottomPaper > 0, '底层纸幅在墙面上', bottomPaper.toFixed(3));
  ok(S.width + 0.16 < L.vat.w && S.height + 0.16 < L.vat.d, '巨帘能放进抄纸槽');
  ok(S.width + 0.12 < L.press.w && S.height + 0.12 < L.press.d, '纸幅能放进压榨架');
  ok(L.fiber.x < L.stove.x && L.stove.x < L.wash.x && L.wash.x < L.mortar.x &&
    L.mortar.x < L.vat.x && L.vat.x < L.press.x, '工序沿 X 顺序排列');
  ok(L.wall.z < L.vat.z && L.wall.z < L.press.z, '焙墙立在后方（−Z）');
  ok(L.screen.yLow < L.screen.yHigh, '抄纸帘有升降行程');
  ok(L.pot.baseY > L.stove.h, '锅底高于灶面');
  ok(CONST.fiber.bast.lengthMm > CONST.fiber.bamboo.lengthMm, '皮纤维长于竹纤维');
  ok(CONST.fiber.bast.price > CONST.fiber.bamboo.price, '皮料贵于竹麻');
  ok(CONST.beat.warnScore > 0 && CONST.beat.warnScore < 1, '打浆告警阈值在 (0,1)');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);

function clampLocal(x, lo, hi) {
  return Math.min(hi, Math.max(lo, x));
}
