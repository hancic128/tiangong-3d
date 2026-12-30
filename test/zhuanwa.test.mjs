/** 砖瓦（陶埏第七）仿真自检：node test/zhuanwa.test.mjs */
import {
  ZhuanwaSim, formFactor, dryFactor, temperatureFactor, uniformityFactor,
  dryTauOf, residualMoistureOf, burnHoursOf, fireTauOf, coolRateOf,
  capacityOf, spreadToleranceOf, temperatureSpreadOf, wareSwatch, productOf,
} from '../src/artifacts/zhuanwa/sim.js';
import {
  CONST, READOUTS, CHAIN, PASSAGE, PARTS, PARAM_DEFS, QUESTIONS, META, SOURCES, HISTORICAL,
} from '../src/artifacts/zhuanwa/data.js';
import artifact from '../src/artifacts/zhuanwa/index.js';

let fails = 0;
const ok = (c, l, x = '') => {
  console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`);
  if (!c) fails++;
};
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(4)} vs ${b.toFixed(4)})`);
const sum3 = (c) => c.r + c.g + c.b;

console.log('\n【1】默认参数与数据契约');
{
  const s = new ZhuanwaSim();
  const d = s.derive();
  console.log(`    最高 ${d.peakT.toFixed(0)}°C | 烧火 ${d.burnHours.toFixed(1)}h | 周期 ${d.cycleHours.toFixed(1)}h | 成品率 ${(d.yieldRate * 100).toFixed(1)}%`);
  console.log(`    装件 ${d.chargePieces} | 日出窑 ${d.piecesPerDay.toFixed(0)} | 每窑柴 ${d.fuelPerCycle.toFixed(0)}kg | 入窑含水率 ${d.residualMoisture.toFixed(2)}%`);
  for (const r of READOUTS) ok(Number.isFinite(d[r.id]), `读数 ${r.id} 有有限值`, String(d[r.id]));
  ok(d.status === 'ok', '默认状态正常', d.status);
  ok(d.bottleneck === 3, '默认瓶颈在窑（周转）', String(d.bottleneck));
  ok(d.yieldRate > 0.95 && d.yieldRate < 1, '默认砖成品率合理', d.yieldRate.toFixed(4));
  ok(d.piecesPerDay > 380 && d.piecesPerDay < 450, '默认日产量合理', d.piecesPerDay.toFixed(1));
  ok(d.chargePieces === 716, '100 钧砖约 716 件/窑', String(d.chargePieces));
  ok(CHAIN.length === 5 && CHAIN.join('') === '泥坯干窑砖瓦', 'CHAIN 五环：泥坯干窑砖瓦');
  ok(Array.isArray(PARTS) && PARTS.length === 8, 'PARTS 八项');
  ok(PARTS.every((p) => p.id && p.name && p.role && p.basis && p.highlight), 'PARTS 字段齐全');
  ok(PARTS.every((p) => ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), 'PARTS 证据等级合法');
  ok(PASSAGE.length >= 12 && PASSAGE.every((p) => p.text && p.note && p.ev), 'PASSAGE 均带 note 与 ev');
  ok(PASSAGE.every((p) => ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), 'PASSAGE 证据等级合法');
  ok(PASSAGE.some((p) => /圆桶为模骨/.test(p.text)), '原文含瓦「圆桶为模骨」');
  ok(PASSAGE.some((p) => /百钧则火力一昼夜/.test(p.text)), '原文含砖「百钧则火力一昼夜」');
  ok(PASSAGE.some((p) => /火候少一两/.test(p.text)), '原文含砖「火候少一两」');
  ok(PASSAGE.some((p) => /砖瓦百钧，用水四十石/.test(p.text)), '原文含「砖瓦百钧，用水四十石」');
  ok(PASSAGE.some((p) => /火以十二时辰为足/.test(p.text)), '原文含白瓷「火以十二时辰为足」');
  ok(PASSAGE.some((p) => /陶器一百三十斤，费薪百斤/.test(p.text)), '原文含罂瓮「陶器一百三十斤，费薪百斤」');
  ok(QUESTIONS.length >= 5 && QUESTIONS.every((q) => q.q && q.a && q.why), '思考题 ≥5 且带 a/why');
  ok(PARAM_DEFS.some((p) => p.toggle), '至少一个 toggle 开关');
  ok(PARAM_DEFS.some((p) => p.id === 'tile' && p.toggle), '有砖/瓦 toggle');
  ok(PARAM_DEFS.some((p) => p.id === 'fire' && p.toggle), '有起火/停火 toggle');
  ok(PARAM_DEFS.some((p) => p.id === 'quench' && p.toggle), '有转锈 toggle');
  ok(PARAM_DEFS.find((p) => p.id === 'targetT').def === CONST.products.brick.optT, '默认目标温度与砖的峰值一致');
  ok(PARAM_DEFS.find((p) => p.id === 'charge').def === CONST.load.defJun, '默认装窑量与 CONST 一致');
  ok(META.image.src === '', 'META.image.src 为空');
  ok(META.image.caption === '', 'META.image.caption 为空');
  ok(/原刊本有砖瓦图/.test(META.image.note) && /暂未取得可用的公有领域数字化版本/.test(META.image.note), '插图说明如实说明无图');
  ok(!/AI|生成/.test(META.image.note), '没有用 AI 生成文物图的说法');
  ok(SOURCES.length >= 5 && SOURCES.every((s) => s.cite && s.url), 'SOURCES 齐全');
  ok(HISTORICAL.length >= 12 && HISTORICAL.every((h) => h.value && h.source && h.ev), 'HISTORICAL 条目齐全');
  ok(artifact.id === 'zhuanwa' && artifact.title === '砖瓦' && artifact.chapter === '陶埏第七', 'index 契约字段正确');
  ok(Array.isArray(artifact.views) && artifact.views.some((v) => v.clip === true), 'views 含剖视');
  ok(artifact.clip && artifact.clip.min < artifact.clip.def && artifact.clip.def < artifact.clip.max, 'clip 范围自洽');
}

console.log('\n【2】成型与干燥窗口');
{
  ok(formFactor(22) === 1, '22% 泥料在成型窗口内为 1');
  ok(formFactor(18) === 1 && formFactor(26) === 1, '18% 与 26% 在窗口边沿仍为 1');
  ok(formFactor(12) === 0 && formFactor(32) === 0, '12% / 32% 成型窗口为 0');
  ok(formFactor(14) < 1 && formFactor(14) > 0, '14% 偏干，窗口下降');
  ok(formFactor(30) < 1 && formFactor(30) > 0, '30% 偏湿，窗口下降');
  ok(formFactor(14) > formFactor(12) && formFactor(30) > formFactor(32), '两端单调');

  ok(dryFactor(4) === 1 && dryFactor(1.2) === 1 && dryFactor(7) === 1, '1.2–7% 干燥窗口为 1');
  ok(dryFactor(12) === 0 && dryFactor(0.3) === 0, '12% / 0.3% 干燥窗口为 0');
  ok(dryFactor(0.9) > 0 && dryFactor(0.9) < 1, '0.9% 偏干，窗口下降');
  ok(dryFactor(8) > 0 && dryFactor(8) < 1, '8% 偏湿，窗口下降');

  near(residualMoistureOf(22, 0), 22, 1e-12, '0 h 时残余含水率 = 泥料含水率');
  ok(residualMoistureOf(22, 12) > residualMoistureOf(22, 24), '晾得越久含水率越低（12→24 h）');
  ok(residualMoistureOf(22, 24) > residualMoistureOf(22, 48), '晾得越久含水率越低（24→48 h）');
  ok(dryTauOf(true) < dryTauOf(false), '瓦薄，干燥时间常数更小');
  ok(residualMoistureOf(22, 24, true) < residualMoistureOf(22, 24, false), '同样晾 24 h，瓦比砖更干');
  ok(dryFactor(residualMoistureOf(22, 0)) === 0, '0 h 入窑含水率过高，干燥窗口为 0');
  ok(dryFactor(residualMoistureOf(22, 72)) < 1, '72 h 砖已偏干，干燥窗口下降');

  const wet = new ZhuanwaSim({ dryHours: 0 }).derive();
  const dry = new ZhuanwaSim({ dryHours: 72 }).derive();
  ok(wet.status === 'underdry' && wet.bottleneck === 2, '0 h 判为干燥不足，瓶颈在干');
  ok(dry.status === 'overdry' && dry.bottleneck === 2, '72 h 判为过干，瓶颈在干');
  ok(wet.yieldRate === 0, '干燥不足时成品率为 0');
  console.log(`    砖 12/24/48/72 h：含水率 ${[12, 24, 48, 72].map((h) => residualMoistureOf(22, h).toFixed(2)).join(' / ')}%`);
}

console.log('\n【3】窑温窗口：过低欠火，过高过火，非单调');
{
  ok(temperatureFactor(900, false) === 0, '砖 900°C 窗口为 0');
  ok(temperatureFactor(1280, false) === 0, '砖 1280°C 窗口为 0');
  ok(temperatureFactor(1050, false) === 1, '砖 1050°C 窗口为 1');
  ok(temperatureFactor(1000, false) > 0 && temperatureFactor(1000, false) < 1, '砖 1000°C 在上升段');
  ok(temperatureFactor(1150, false) > 0 && temperatureFactor(1150, false) < 1, '砖 1150°C 在下降段');
  ok(temperatureFactor(850, true) === 0 && temperatureFactor(1200, true) === 0, '瓦两端窗口为 0');
  ok(temperatureFactor(1030, true) === 1, '瓦 1030°C 窗口为 1');
  ok(temperatureFactor(1050, true) < 1 && temperatureFactor(1050, true) > 0.85, '瓦默认 1050°C 略高于峰值但不至于过火');

  const low = new ZhuanwaSim({ targetT: 1000, fuel: 100, air: 100 }).derive();
  const mid = new ZhuanwaSim({ targetT: 1050, fuel: 100, air: 100 }).derive();
  const high = new ZhuanwaSim({ targetT: 1200, fuel: 100, air: 100 }).derive();
  console.log(`    1000°C ${(low.yieldRate * 100).toFixed(1)}% | 1050°C ${(mid.yieldRate * 100).toFixed(1)}% | 1200°C ${(high.yieldRate * 100).toFixed(1)}%`);
  ok(mid.tempFactor > low.tempFactor, '砖 1050°C 温度窗口高于 1000°C');
  ok(mid.tempFactor > high.tempFactor, '砖 1050°C 温度窗口高于 1200°C');
  ok(low.status === 'underfire', '砖 1000°C 判为欠火', low.status);
  ok(high.status === 'overfire', '砖 1200°C 判为过火', high.status);
  ok(low.bottleneck === 3 && high.bottleneck === 3, '欠火/过火瓶颈在窑');

  let best = { T: 0, y: 0 };
  for (let T = 900; T <= 1300; T += 5) {
    const y = new ZhuanwaSim({ targetT: T, fuel: 100, air: 100 }).derive().tempFactor;
    if (y > best.y) best = { T, y };
  }
  console.log(`    砖数值扫描峰值 ${best.T}°C / 窗口 ${best.y.toFixed(3)}`);
  ok(Math.abs(best.T - 1050) <= 5, '砖数值扫描峰值落在 1050°C 附近', `${best.T}°C`);

  let bestTile = { T: 0, y: 0 };
  for (let T = 850; T <= 1250; T += 5) {
    const y = new ZhuanwaSim({ tile: 1, targetT: T, fuel: 100, air: 100 }).derive().tempFactor;
    if (y > bestTile.y) bestTile = { T, y };
  }
  console.log(`    瓦数值扫描峰值 ${bestTile.T}°C / 窗口 ${bestTile.y.toFixed(3)}`);
  ok(Math.abs(bestTile.T - 1030) <= 5, '瓦数值扫描峰值落在 1030°C 附近', `${bestTile.T}°C`);
}

console.log('\n【4】砖与瓦：厚薄 → 干燥、烧成、冷却、均匀性与产量');
{
  const pb = productOf(false), pt = productOf(true);
  ok(pb.thick === 50 && pt.thick === 12, '砖厚 50 mm、瓦厚 12 mm');
  ok(pb.thick > pt.thick, '砖比瓦厚');
  ok(burnHoursOf(100, true) < burnHoursOf(100, false), '同样 100 钧，瓦烧火时间更短');
  ok(fireTauOf(true) < fireTauOf(false), '瓦的烧成时间常数更小');
  ok(coolRateOf(true) > coolRateOf(false), '瓦冷却更快');
  ok(dryTauOf(true) < dryTauOf(false), '瓦干燥更快');
  ok(spreadToleranceOf(true) < spreadToleranceOf(false), '瓦对窑内温差的容限更低');
  ok(capacityOf(100, true) > capacityOf(100, false), '同样 100 钧，瓦的件数更多');

  const b = new ZhuanwaSim().derive();
  const t = new ZhuanwaSim({ tile: 1 }).derive();
  console.log(`    砖：周期 ${b.cycleHours.toFixed(1)}h、成品率 ${(b.yieldRate * 100).toFixed(1)}%、日 ${b.piecesPerDay.toFixed(0)} 件`);
  console.log(`    瓦：周期 ${t.cycleHours.toFixed(1)}h、成品率 ${(t.yieldRate * 100).toFixed(1)}%、日 ${t.piecesPerDay.toFixed(0)} 件`);
  ok(t.cycleHours < b.cycleHours, '默认瓦的一窑周期比砖短');
  ok(t.piecesPerDay > b.piecesPerDay, '默认瓦的日出窑比砖多');
  ok(t.yieldRate > 0.85 && t.yieldRate < 1, '默认瓦成品率合理');
  ok(t.tempFactor < b.tempFactor, '默认 1050°C 时瓦的温度窗口低于砖');

  near(temperatureSpreadOf(100), CONST.kiln.spreadBase, 1e-12, '100 钧时窑内温差 = spreadBase');
  near(temperatureSpreadOf(200), CONST.kiln.spreadBase * 2, 1e-12, '200 钧时温差翻倍');
  const spread = temperatureSpreadOf(220);
  const ub = uniformityFactor(spread, false);
  const ut = uniformityFactor(spread, true);
  console.log(`    220 钧：温差 ${spread.toFixed(0)}°C，砖均匀 ${ub.toFixed(2)} / 瓦均匀 ${ut.toFixed(2)}`);
  ok(ut < ub, '同样装窑量，瓦的均匀系数低于砖');
  ok(ub < 1 && ut < 1, '220 钧时均匀系数都已下降');
  ok(ut < 0.5, '220 钧时瓦的均匀系数下降明显');

  const b220 = new ZhuanwaSim({ charge: 220 }).derive();
  const t220 = new ZhuanwaSim({ tile: 1, charge: 220 }).derive();
  ok(b220.status === 'uneven' && t220.status === 'uneven', '220 钧时砖瓦都报窑温不匀');
  ok(t220.yieldRate < b220.yieldRate, '220 钧时瓦的成品率低于砖');
}

console.log('\n【5】烧成时间、周期、装窑量与单位换算');
{
  near(burnHoursOf(100, false), 24, 1e-12, '砖 100 钧 → 24 h（原文百钧一昼夜）');
  near(burnHoursOf(200, false), 48, 1e-12, '砖 200 钧 → 48 h（原文二百钧倍时）');
  near(burnHoursOf(100, true), 24 * Math.pow(12 / 50, CONST.fire.thickExp), 1e-12, '瓦 100 钧的厚度修正');
  near(burnHoursOf(200, false) / burnHoursOf(100, false), 2, 1e-12, '装窑量翻倍，烧火时间严格翻倍');
  near(capacityOf(100, false), Math.round(100 * 30 * 0.5968 / 2.5), 1e-12, '每窑装件 = 钧 × 30 斤 × 0.5968 kg/斤 ÷ 2.5 kg');
  near(capacityOf(100, true), Math.round(100 * 30 * 0.5968 / 1.6), 1e-12, '瓦按 1.6 kg/件换算');

  const d = new ZhuanwaSim().derive();
  near(d.heatUpH, (d.peakT - CONST.ambientT) / d.heatRate, 1e-12, '升温时间 = 温升 / 升温速率');
  near(d.soakHours, d.burnHours - d.heatUpH, 1e-12, '保温时间 = 烧火时长 − 升温时间');
  near(d.cycleHours, d.burnHours + d.coolH, 1e-12, '一窑周期 = 烧火 + 冷却');
  near(d.coolH, (d.peakT - CONST.ambientT) / d.coolRate, 1e-12, '冷却时间 = 温降 / 冷却速率');
  near(d.batchesPerDay, 24 / d.cycleHours, 1e-12, '日烧窑数 = 24 / 一窑周期');
  near(d.piecesPerDay, d.chargePieces * d.yieldRate * d.batchesPerDay, 1e-9, '日出窑 = 装件 × 成品率 × 日烧窑数');
  near(d.piecesPerMonth, d.piecesPerDay * 30, 1e-9, '月出窑 = 日出窑 × 30');
  near(d.fuelPerCycle, CONST.fuel.kgPerHour * (new ZhuanwaSim().p.fuel / 100) * d.burnHours, 1e-9, '每窑燃料 = 80 kg/h × 燃料 × 烧火时长');
  near(d.fuelPerDay, d.fuelPerCycle * d.batchesPerDay, 1e-9, '日耗燃料 = 每窑燃料 × 日烧窑数');

  const low = new ZhuanwaSim({ charge: 40 }).derive();
  const mid = new ZhuanwaSim({ charge: 160 }).derive();
  ok(low.soakHours < d.soakHours, '装得少，保温时间短');
  ok(low.cycleHours < d.cycleHours, '装得少，一窑周期短');
  ok(mid.cycleHours > d.cycleHours, '装得多，一窑周期长');
  ok(low.chargePieces < d.chargePieces && d.chargePieces < mid.chargePieces, '装窑量与每窑装件成正比');
  ok(low.status === 'soakshort', '40 钧砖烧成时间不足', low.status);
  ok(mid.yieldRate > low.yieldRate, '160 钧的烧成时间更充分');
  console.log(`    装窑 40/100/160/220 钧：周期 ${[40, 100, 160, 220].map((c) => new ZhuanwaSim({ charge: c }).derive().cycleHours.toFixed(1)).join(' / ')} h`);
}

console.log('\n【6】转锈、用水与出窑颜色');
{
  const d100 = new ZhuanwaSim({ charge: 100 }).derive();
  const d200 = new ZhuanwaSim({ charge: 200 }).derive();
  const off = new ZhuanwaSim({ charge: 200, quench: 0 }).derive();
  ok(d100.quench === true && d100.quenchWater === 40, '100 钧转锈用水 40 石（原文比例）');
  ok(d200.quenchWater === 80, '200 钧转锈用水 80 石');
  ok(off.quenchWater === 0, '不转锈用水为 0');
  ok(d100.quenchWater === CONST.quench.waterShiPer100Jun, '用水基准与 CONST 一致');

  const red = wareSwatch(1050, false, false);
  const grey = wareSwatch(1050, false, true);
  console.log(`    砖不转锈 (${red.r.toFixed(2)}, ${red.g.toFixed(2)}, ${red.b.toFixed(2)}) | 转锈 (${grey.r.toFixed(2)}, ${grey.g.toFixed(2)}, ${grey.b.toFixed(2)})`);
  ok(red.r > red.g && red.g > red.b, '不转锈的砖偏砖红/赭色');
  ok(grey.b > grey.r && grey.g > grey.r, '转锈的砖偏青灰');
  ok(sum3(wareSwatch(1250, false, true)) < sum3(wareSwatch(1050, false, true)), '过火后砖色变暗');
  ok(sum3(wareSwatch(900, false, true)) > sum3(wareSwatch(1050, false, true)), '欠火时砖色更浅');
  ok(wareSwatch(1050, true, true).b > wareSwatch(1050, true, true).r, '转锈的瓦也偏青灰');
}

console.log('\n【7】燃料、风量与停火');
{
  const off = new ZhuanwaSim({ fire: 0 }).derive();
  ok(off.status === 'idle' && off.statusLevel === 'idle', '停火状态为 idle');
  ok(off.yieldRate === 0 && off.piecesPerDay === 0, '停火不出成品');
  ok(off.bottleneck === 3, '停火瓶颈在窑');
  const noFuel = new ZhuanwaSim({ fuel: 0 }).derive();
  const noAir = new ZhuanwaSim({ air: 0 }).derive();
  ok(noFuel.status === 'stalled' && noAir.status === 'stalled', '燃料 0 / 风量 0 判为烧不起来');
  ok(noFuel.yieldRate === 0 && noAir.yieldRate === 0, '烧不起来时不出成品');

  const lowAir = new ZhuanwaSim({ air: 20 }).derive();
  const hiAir = new ZhuanwaSim({ air: 70 }).derive();
  console.log(`    风 20%：Tcap ${lowAir.Tcap.toFixed(0)}°C / 速率 ${lowAir.heatRate.toFixed(0)}°C/h / 成品率 ${(lowAir.yieldRate * 100).toFixed(1)}% / ${lowAir.status}`);
  ok(lowAir.Tcap < hiAir.Tcap, '风量小，最高可达温度低');
  ok(lowAir.heatRate < hiAir.heatRate, '风量小，升温速率低');
  ok(lowAir.peakT < lowAir.targetT, '风量 20% 烧不到 1050°C');
  ok(lowAir.status === 'lowfire' && lowAir.bottleneck === 3, '风量不足判为火候不够');
  near(hiAir.Tcap, CONST.ambientT + CONST.heat.tScale * hiAir.heatPower, 1e-9, 'Tcap = 20 + 2200·燃烧强度');
  near(hiAir.airFactor, (0.7) / (0.7 + CONST.heat.airHalf), 1e-12, '空气因子 = a/(a+0.15)');

  const full = new ZhuanwaSim({ fuel: 100, air: 100 }).derive();
  ok(full.Tcap > hiAir.Tcap && full.heatRate > hiAir.heatRate, '燃料/风量全开，温升更强');
  const highTarget = new ZhuanwaSim({ targetT: 1300 }).derive();
  ok(highTarget.status === 'overfire', '默认火候下目标 1300°C 判为过火', highTarget.status);
  ok(highTarget.peakT === 1300, '目标 1300°C 可达');
}

console.log('\n【8】步进、预热、暂停与相位');
{
  const s = new ZhuanwaSim();
  const t0 = s.time;
  s.step(1);
  ok(s.time > t0, 'step 推进 time');
  ok(s.theta > 0 && s.omega > 0, 'step 推进 theta/omega', `θ=${s.theta.toFixed(2)} ω=${s.omega.toFixed(4)}`);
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

  const n = new ZhuanwaSim();
  n.spinUp(60);
  const nd = n.derive();
  ok(n.time >= 59.9, '预热推进时间', n.time.toFixed(2));
  ok(nd.phaseName === 'soak', '默认砖预热 60 秒后落在保温段', nd.phaseName);
  ok(Math.abs(nd.kilnTemp - nd.peakT) < 1e-6, '预热后窑温到达峰值', `${nd.kilnTemp.toFixed(1)}°C`);
  ok(n.theta >= 0 && n.theta < Math.PI * 2, 'theta 保持在 [0, 2π)');

  const m = new ZhuanwaSim();
  m.step(200);
  ok(m.batchCount >= 1, '步进一个演示周期后会跨过一窑', String(m.batchCount));
  ok(m.theta >= 0 && m.theta < Math.PI * 2, '跨窑后 theta 仍在 [0, 2π)');
}

console.log('\n【9】几何与模型常量自洽');
{
  const L = CONST.layout;
  const K = L.kiln;
  const topY = 0.18 + K.wallH + K.domeH;
  ok(CONST.products.brick.floorT < CONST.products.brick.optT && CONST.products.brick.optT < CONST.products.brick.overT, '砖温度窗口端点有序');
  ok(CONST.products.tile.floorT < CONST.products.tile.optT && CONST.products.tile.optT < CONST.products.tile.overT, '瓦温度窗口端点有序');
  ok(CONST.mix.min < CONST.mix.optLow && CONST.mix.optLow < CONST.mix.optHigh && CONST.mix.optHigh < CONST.mix.max, '泥料窗口端点有序');
  ok(CONST.dry.low < CONST.dry.optLow && CONST.dry.optLow < CONST.dry.optHigh && CONST.dry.optHigh < CONST.dry.high, '干燥窗口端点有序');
  ok(CONST.load.minJun < CONST.load.refJun && CONST.load.refJun < CONST.load.maxJun, '装窑量范围包含 100 钧');
  ok(CONST.jun.jinPerJun === 30 && CONST.jun.kgPerJin > 0.5 && CONST.jun.kgPerJin < 0.7, '钧/斤换算在合理范围');
  ok(L.dryRack.shelves.every((y) => y > 0 && y < L.dryRack.h), '晾坯架层高在架内');
  ok(L.table.x < L.dryRack.x && L.dryRack.x < K.x && K.x < L.stack.x, '工序从泥到出窑沿 +X 排列');
  ok(L.flue.y > topY, '烟囱在窑顶之上');
  ok(L.quenchPool.r < K.r, '窑顶转锈池半径小于窑半径');
  ok(L.vat.x > K.x + K.r, '水缸在窑外');
  ok(CONST.visual.hoursPerSecond > 0, '演示速度为正');
  ok(CONST.fuel.kgPerHour > 0, '燃料消耗常量为正');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
