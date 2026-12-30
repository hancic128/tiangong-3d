/** 海盐仿真自检：node test/haiyan.test.mjs */
import * as THREE from 'three';
import { HaiyanSim } from '../src/artifacts/haiyan/sim.js';
import {
  CONST, READOUTS, CHAIN, PASSAGE, PARTS, PARAM_DEFS, QUESTIONS,
  META, HISTORICAL, HISTORICAL_NOTE, SOURCES,
} from '../src/artifacts/haiyan/data.js';
import ART from '../src/artifacts/haiyan/index.js';
import { buildWorld } from '../src/artifacts/haiyan/build.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${Number(a).toFixed(6)} vs ${Number(b).toFixed(6)})`);

const at = (params = {}) => new HaiyanSim(params).derive();
const rhoAt = (w) => CONST.brine.rhoWater + CONST.brine.rhoSalinity * w;
const evapPerLAt = (w, r, rho = rhoAt(w)) => rho *
  ((1 - w) - w * (1 - r) * (1 - CONST.crystallization.wSat) / CONST.crystallization.wSat) / 1000;

console.log('\n【1】默认参数与数据契约');
{
  const s = new HaiyanSim();
  const d = s.derive();
  console.log(`    卤水 ${d.salinityPct}% | 密度 ${d.rho.toFixed(0)} kg/m³ | 日淋卤 ${d.leachPerDay.toFixed(0)} L`);
  console.log(`    每锅盐 ${d.saltPerBatch.toFixed(1)} kg | 日盐 ${d.saltPerDay.toFixed(1)} kg | 柴 ${d.fuelPerDay.toFixed(1)} kg | 单位耗柴 ${d.fuelPerSalt.toFixed(2)} kg/kg`);
  console.log(`    日蒸发 ${d.evapRate.toFixed(2)} mm | 晒场日处理 ${d.sunCap.toFixed(0)} L | 灶日煮卤 ${d.boilCap.toFixed(0)} L`);
  for (const r of READOUTS) ok(Number.isFinite(d[r.id]), `读数 ${r.id} 有有限值`, String(d[r.id]));
  ok(d.statusLevel === 'ok', '默认状态正常', d.statusLevel);
  ok(d.bottleneck === 2, '默认瓶颈在晒/煎（第 2 环）', String(d.bottleneck));
  ok(d.status === 'boil', '默认状态为煎盐限产', d.status);
  ok(CHAIN.length === 5 && CHAIN.join('→') === '海水→淋卤→晒/煎→结晶→盐', 'CHAIN 五环');
  ok(Array.isArray(PARTS) && PARTS.length === 7, 'PARTS 七项');
  ok(PARTS.every((p) => p.id && p.name && p.role), 'PARTS 字段齐全');
  ok(PARTS.map((p) => p.id).join(',') === 'sea,ash,leach,pan,stove,crystal,salt', 'PARTS 顺序与热点链一致');
  ok(PASSAGE.length >= 12 && PASSAGE.every((p) => p.text && p.note && p.ev), 'PASSAGE 均带 note 与 ev');
  ok(PASSAGE.every((p) => p.ev === 'A'), '海盐原文各句均为 A 级');
  ok(QUESTIONS.length >= 5 && QUESTIONS.every((q) => q.q && q.a && q.why), '思考题 ≥5 且带 a/why');
  ok(PARAM_DEFS.some((p) => p.toggle), '至少一个 toggle 开关');
  ok(PARAM_DEFS.find((p) => p.id === 'solar')?.toggle === true, '晒/煎是 toggle 开关');
  ok(PARAM_DEFS.find((p) => p.id === 'seed')?.toggle === true, '皂角糠是 toggle 开关');
  ok(READOUTS.every((r) => /E/.test(r.label)), '读数标签全部标 E');
  ok(META.image.src === 'assets/haiyan-tiangong.jpg', 'META.image.src 正确');
  ok(META.image.caption === '《天工开物》作咸·布灰种盐图', '插图 caption 正确');
  ok(META.image.credit === '原版木刻插图，数字化自书格 shuge.org（法国国家图书馆藏涂本），CC BY 4.0',
    '插图 credit 与要求一致');
  ok(HISTORICAL.every((h) => h.ev === 'A'), '史料表全部 A 级');
  ok(SOURCES.length >= 6 && SOURCES.some((s) => s.id === 'shuge-image'), '来源含书格插图');
  ok(typeof HISTORICAL_NOTE === 'string' && /E/.test(HISTORICAL_NOTE), 'HISTORICAL_NOTE 说明 E 级复原');

  ok(ART.id === 'haiyan' && ART.title === '海盐', 'index 的 id/title 正确');
  ok(ART.chapter === '作咸第五 · 海水盐', 'index 的 chapter 正确');
  ok(Array.isArray(ART.views) && ART.views.length >= 5, 'views ≥5');
  ok(ART.views.some((v) => v.clip === true), '至少一个剖视视角');
  ok(ART.views.some((v) => v.id === 'overview'), '有 overview 视角');
  ok(ART.clip && Number.isFinite(ART.clip.min) && Number.isFinite(ART.clip.max) &&
    Number.isFinite(ART.clip.def), 'clip 有 min/max/def');
  ok(ART.Sim === HaiyanSim, 'index 导出 Sim');
  ok(typeof ART.build === 'function', 'index 导出 build');

  const src = PASSAGE.map((p) => p.text).join('');
  ok(src.includes('凡海水自具咸质'), '原文：海水咸质');
  ok(src.includes('广布稻麦稿灰及芦茅灰寸许于地上'), '原文：布灰种盐');
  ok(src.includes('度诘朝无雨'), '原文：先看天');
  ok(src.includes('半日晒出盐霜'), '原文：浅滩晒霜');
  ok(src.includes('以灯烛之，卤气冲灯即灭'), '原文：灯试卤');
  ok(src.includes('若淫雨连旬，则谓之盐荒'), '原文：盐荒');
  ok(src.includes('大晒盐不由煎炼，扫起即食'), '原文：大晒盐');
  ok(src.includes('堀坑二个，一浅一深'), '原文：淋煎二坑');
  ok(src.includes('浅者尺许'), '原文：浅坑尺许');
  ok(src.includes('深者深七、八尺'), '原文：深坑七八尺');
  ok(src.includes('古谓之牢盆'), '原文：牢盆');
  ok(src.includes('多者十二、三眼，少者七、八眼'), '原文：灶眼');
  ok(src.includes('将皂角椎碎，和粟米糠二味'), '原文：皂角糠');
  ok(src.includes('淮场者一升重十两'), '原文：盐质轻重');
  ok(src.includes('盐性畏风不畏湿'), '原文：盐性');
  ok(src.includes('南风大起，则一宵结成'), '原文：池盐南风');
  ok(src.includes('只用中釜，不用牢盆'), '原文：井盐中釜');
  ok(src.includes('不假煎练'), '原文：崖盐不假煎练');
}

console.log('\n【2】默认公式与量纲');
{
  const d = at();
  const w = 0.12;
  const C = CONST;
  near(d.rho, rhoAt(w), 1e-12, 'ρ = 1000 + 700·w');
  near(d.saltPerL, d.rho * w * d.recovery / 1000, 1e-12, '每 L 卤水出盐 = ρ·w·r/1000');
  near(d.evapPerL, evapPerLAt(w, d.recovery), 1e-12, 'e(w,r) 公式');
  near(d.processedPerDay, Math.min(d.leachPerDay, d.boilCap), 1e-9, '煎盐日处理 = min(日淋卤, 灶能力)');
  near(d.saltPerDay, d.processedPerDay * d.saltPerL, 1e-9, '日盐量 = 日处理 × 每 L 出盐');
  near(d.saltPerBatch,
    C.boiling.potL * C.boiling.fill * d.saltPerL, 1e-9,
    '每锅出盐 = 牢盆装卤 × 每 L 出盐');
  near(d.fuelPerKgWater,
    C.boiling.latentHeat / (C.boiling.efficiency * C.boiling.fuelEnergy), 1e-12,
    '每 kg 水耗柴 = 潜热 / (热效率 × 柴热值)');
  near(d.fuelPerDay, d.processedPerDay * d.evapPerL * d.fuelPerKgWater, 1e-9,
    '日耗柴 = 日处理 × 每 L 蒸发水 × 每 kg 水耗柴');
  near(d.fuelPerSalt, d.fuelPerDay / d.saltPerDay, 1e-12, '单位盐耗柴 = 日耗柴 / 日盐量');
  near(d.evapWaterPerDay, d.processedPerDay * d.evapPerL, 1e-9, '日蒸发水 = 日处理 × 每 L 蒸发水');
  near(d.cycleHours, C.boiling.batchHours, 1e-12, '煎盐每批周期 = 4 h');
  near(d.boilCap,
    Math.floor(C.boiling.workHours / C.boiling.batchHours) * C.boiling.potL * C.boiling.fill,
    1e-9, '灶日煮卤 = 锅数 × 每锅装卤');
  near(d.boilCap, 864, 1e-9, '默认灶日煮卤 864 L');
  near(d.saltPerBatch, 32.218, 0.01, '默认每锅出盐约 32.2 kg');
  near(d.saltPerDay, 96.655, 0.001, '默认日盐量约 96.7 kg');
  near(d.fuelPerSalt, 3.564, 0.002, '默认单位盐耗柴约 3.56 kg/kg');
  near(CONST.layout.salt.refKg, d.saltPerDay, 1e-9, '盐堆参考量 = 默认日盐量');
  near(d.saturation, w / CONST.crystallization.wSat, 1e-12, '饱和比 = w / w_sat');
  ok(d.saturation < 1, '默认 12% 卤水尚未饱和');
  near(d.evapRate, 0.075 * 80 + 0.35 * 3, 1e-12, '默认蒸发强度 7.05 mm/日');
  near(d.sunCap, CONST.evaporation.panArea * d.evapRate / d.evapPerL, 1e-9,
    '晒场日处理 = 面积 × 蒸发强度 / 每 L 蒸发水');
  near(CONST.evaporation.panArea, 8 * 2.0 * 1.7, 1e-12, '晒场面积 = 8 池 × 2.0 × 1.7 = 27.2 m²');
  near(CONST.evaporation.panBatchL, 2.0 * 1.7 * 0.06 * 1000, 1e-9, '每池卤水 204 L');
  // 单位换算：1 L = 0.001 m³，ρ 用 kg/m³
  const perL = d.rho * 0.001 * w * d.recovery;
  near(d.saltPerL, perL, 1e-12, '单位换算：ρ(kg/m³)×0.001(m³/L)×w×r');
  ok(d.saltPerL > 0.1 && d.saltPerL < 0.12, '默认每 L 卤水约 0.112 kg 盐');
}

console.log('\n【3】浓度：每锅出盐与单位盐耗柴');
{
  const lo = at({ salinity: 6 });
  const mid = at({ salinity: 12 });
  const hi = at({ salinity: 24 });
  console.log(`    6%：每锅 ${lo.saltPerBatch.toFixed(1)} kg / 日盐 ${lo.saltPerDay.toFixed(1)} kg / 耗柴 ${lo.fuelPerSalt.toFixed(2)} kg/kg`);
  console.log(`    12%：每锅 ${mid.saltPerBatch.toFixed(1)} kg / 日盐 ${mid.saltPerDay.toFixed(1)} kg / 耗柴 ${mid.fuelPerSalt.toFixed(2)} kg/kg`);
  console.log(`    24%：每锅 ${hi.saltPerBatch.toFixed(1)} kg / 日盐 ${hi.saltPerDay.toFixed(1)} kg / 耗柴 ${hi.fuelPerSalt.toFixed(2)} kg/kg`);
  ok(lo.saltPerBatch < mid.saltPerBatch && mid.saltPerBatch < hi.saltPerBatch, '浓度越高，每锅出盐越多');
  ok(lo.saltPerDay < mid.saltPerDay && mid.saltPerDay < hi.saltPerDay, '浓度越高，日盐量越大');
  ok(lo.fuelPerSalt > mid.fuelPerSalt && mid.fuelPerSalt > hi.fuelPerSalt, '浓度越低，单位盐耗柴越高');
  ok(lo.evapPerL > mid.evapPerL && mid.evapPerL > hi.evapPerL, '浓度越高，每 L 卤水要蒸发的水越少');
  ok(lo.fuelPerDay > mid.fuelPerDay && mid.fuelPerDay > hi.fuelPerDay, '同样处理量下，越浓日耗柴越少');
  ok(lo.rho < mid.rho && mid.rho < hi.rho, '卤水密度随含盐量上升');
  near(lo.saltPerDay, 46.45, 0.05, '6% 日盐约 46.5 kg');
  near(mid.saltPerDay, 96.65, 0.05, '12% 日盐约 96.7 kg');
  near(hi.saltPerDay, 208.29, 0.05, '24% 日盐约 208.3 kg');
  near(lo.fuelPerSalt, 7.84, 0.02, '6% 单位耗柴约 7.84 kg/kg');
  near(hi.fuelPerSalt, 1.43, 0.01, '24% 单位耗柴约 1.43 kg/kg');
}

console.log('\n【4】日晒：省柴但慢；蒸发量、周期与面积自洽');
{
  const boil = at();
  const sun = at({ solar: 1 });
  console.log(`    煎盐：日处理 ${boil.processedPerDay.toFixed(0)} L，日盐 ${boil.saltPerDay.toFixed(1)} kg，柴 ${boil.fuelPerDay.toFixed(0)} kg`);
  console.log(`    日晒：日处理 ${sun.processedPerDay.toFixed(0)} L，日盐 ${sun.saltPerDay.toFixed(1)} kg，每池 ${sun.saltPerBatch.toFixed(1)} kg，周期 ${sun.cycleHours.toFixed(0)} h`);
  ok(sun.fuelPerDay === 0 && sun.fuelPerSalt === 0, '日晒不耗柴');
  ok(sun.saltPerDay < boil.saltPerDay, '日晒日盐量低于煎盐');
  ok(sun.cycleHours > boil.cycleHours, '日晒每批周期长于煎盐');
  ok(sun.status === 'sun' && sun.statusLevel === 'ok' && sun.bottleneck === 2, '默认日晒：状态 sun、瓶颈晒/煎');
  near(sun.processedPerDay, Math.min(sun.leachPerDay, sun.sunCap), 1e-9, '日晒日处理 = min(日淋卤, 晒场能力)');
  near(sun.saltPerDay, sun.processedPerDay * sun.saltPerL, 1e-9, '日晒日盐量 = 日处理 × 每 L 出盐');
  near(sun.saltPerBatch,
    CONST.evaporation.panBatchL * sun.saltPerL, 1e-9,
    '日晒每池出盐 = 每池 204 L × 每 L 出盐');
  const cycleDays = CONST.evaporation.panDepth * 1000 * sun.evapPerL / sun.evapRate;
  near(sun.cycleHours, cycleDays * 24, 1e-9, '日晒周期 = 池深 × 1000 × e / E × 24');
  near(sun.sunCap, CONST.evaporation.panArea * CONST.evaporation.panDepth * 1000 / cycleDays,
    1e-6, '晒场日处理 = 总面积 × 池深 × 1000 / 周期');
  near(sun.cycleHours, 180.0, 0.1, '默认日晒每池约 180 h（7.5 天）');
  near(sun.sunCap, 218.0, 0.5, '默认晒场日处理约 218 L');
  ok(sun.saltPerDay < boil.saltPerDay * 0.3, '默认日晒日盐量不到煎盐的 30%');
  // 浓度对日晒能力的影响（不是盐量单调问题的另一面）：越浓，e 越小，处理能力越大
  const sunHi = at({ solar: 1, salinity: 24 });
  ok(sunHi.sunCap > sun.sunCap && sunHi.saltPerDay > sun.saltPerDay, '日晒：越浓，晒场处理与日盐量越大');
}

console.log('\n【5】天气：日照、风力、阴雨与盐荒');
{
  const seq = [0, 20, 40, 60, 80, 100].map((sunlight) => at({ solar: 1, sunlight }));
  ok(seq.every((d, i) => i === 0 || d.evapRate > seq[i - 1].evapRate), '固定风时，日照越强蒸发越快');
  ok(seq.every((d, i) => i === 0 || d.sunCap > seq[i - 1].sunCap), '固定风时，日照越强晒场日处理越大');
  ok(seq.every((d, i) => i === 0 || d.saltPerDay > seq[i - 1].saltPerDay), '固定风时，日照越强日盐量越大');
  ok(seq.every((d, i) => i === 0 || d.cycleHours < seq[i - 1].cycleHours), '固定风时，日照越强周期越短');

  const windSeq = [0, 1, 3, 5, 8].map((wind) => at({ solar: 1, wind }));
  ok(windSeq.every((d, i) => i === 0 || d.evapRate > windSeq[i - 1].evapRate), '固定日照时，风越大蒸发越快');
  ok(windSeq.every((d, i) => i === 0 || d.sunCap > windSeq[i - 1].sunCap), '固定日照时，风越大晒场日处理越大');
  ok(windSeq.every((d, i) => i === 0 || d.cycleHours < windSeq[i - 1].cycleHours), '固定日照时，风越大周期越短');

  const calm = at({ solar: 1, sunlight: 0, wind: 0 });
  const dim = at({ solar: 1, sunlight: 20, wind: 0 });
  const dimBreezy = at({ solar: 1, sunlight: 20, wind: 3 });
  console.log(`    无光无风：${calm.evapRate.toFixed(2)} mm/日，日处理 ${calm.processedPerDay.toFixed(0)} L，状态 ${calm.status}`);
  console.log(`    日照 20% 无风：${dim.evapRate.toFixed(2)} mm/日，状态 ${dim.status}`);
  console.log(`    日照 20% 风 3：${dimBreezy.evapRate.toFixed(2)} mm/日，状态 ${dimBreezy.status}`);
  ok(calm.evapRate === 0 && calm.processedPerDay === 0 && calm.saltPerDay === 0, '无光无风：不蒸发、无盐');
  ok(calm.status === 'saltfamine' && calm.statusLevel === 'warn' && calm.bottleneck === 2,
    '无光无风判「盐荒」告警、瓶颈晒/煎');
  ok(dim.evapRate < CONST.evaporation.scarcity, '日照 20% 无风低于盐荒阈值');
  ok(dim.status === 'saltfamine' && dim.statusLevel === 'warn', '日照 20% 无风判盐荒');
  ok(dimBreezy.evapRate > CONST.evaporation.scarcity && dimBreezy.status === 'sun',
    '有风后脱离盐荒阈值');
  ok(at({ solar: 1, sunlight: 80, wind: 0 }).status === 'sun', '日照充足无风仍可日晒');
  // 天气不影响煎盐
  const b1 = at({ sunlight: 0, wind: 0 });
  const b2 = at({ sunlight: 100, wind: 8 });
  near(b1.saltPerDay, b2.saltPerDay, 1e-9, '天气不改变煎盐日盐量');
  near(b1.fuelPerDay, b2.fuelPerDay, 1e-9, '天气不改变煎盐日耗柴');
  ok(b2.evapRate > b1.evapRate, '但天气仍改变「日蒸发强度」这一潜在读数');
}

console.log('\n【6】皂角糠与结晶窗口');
{
  const seed = at();
  const plain = at({ seed: 0 });
  console.log(`    加皂角糠：回收率 ${(seed.recovery * 100).toFixed(0)}%，日盐 ${seed.saltPerDay.toFixed(1)} kg，单位耗柴 ${seed.fuelPerSalt.toFixed(2)}`);
  console.log(`    不加：    回收率 ${(plain.recovery * 100).toFixed(0)}%，日盐 ${plain.saltPerDay.toFixed(1)} kg，单位耗柴 ${plain.fuelPerSalt.toFixed(2)}，状态 ${plain.status}`);
  ok(seed.recovery > plain.recovery, '加皂角糠提高结晶回收率');
  ok(seed.saltPerDay > plain.saltPerDay, '加皂角糠提高日盐量');
  ok(seed.fuelPerSalt < plain.fuelPerSalt, '不加皂角糠时单位盐耗柴更高');
  ok(plain.status === 'crystal' && plain.statusLevel === 'warn' && plain.bottleneck === 3,
    '不加皂角糠：状态 crystal、瓶颈在结晶');
  near(seed.recovery, CONST.crystallization.recoveryBoilSeed, 1e-12, '煎盐 + 皂角糠回收率 86%');
  near(plain.recovery, CONST.crystallization.recoveryBoilPlain, 1e-12, '煎盐不加回收率 74%');
  ok(seed.evapPerL > plain.evapPerL, '回收率越高，要蒸发的水越多');
  ok(seed.fuelPerDay > plain.fuelPerDay, '回收率越高，日耗柴略增');
  // 日晒不用皂角糠：原文的皂角是「煎卤」时投入，模型只对煎盐生效
  const sunSeed = at({ solar: 1 });
  const sunPlain = at({ solar: 1, seed: 0 });
  near(sunSeed.recovery, CONST.crystallization.recoverySun, 1e-12, '日晒回收率 80%');
  near(sunPlain.recovery, CONST.crystallization.recoverySun, 1e-12, '日晒不受皂角糠开关影响');
  near(sunSeed.saltPerDay, sunPlain.saltPerDay, 1e-9, '日晒开关皂角糠不改日盐量');
}

console.log('\n【7】瓶颈：淋卤、晒/煎、结晶与断料');
{
  const low = at({ leach: 600 });
  const def = at();
  const high = at({ leach: 1200 });
  console.log(`    600 L/日：日盐 ${low.saltPerDay.toFixed(1)} kg，瓶颈 ${low.bottleneck}（${low.status}）`);
  console.log(`    900 L/日：日盐 ${def.saltPerDay.toFixed(1)} kg，瓶颈 ${def.bottleneck}（${def.status}）`);
  console.log(`    1200 L/日：日盐 ${high.saltPerDay.toFixed(1)} kg，瓶颈 ${high.bottleneck}（${high.status}）`);
  ok(low.bottleneck === 1 && low.status === 'leach', '淋卤少时瓶颈在淋卤');
  ok(def.bottleneck === 2 && def.status === 'boil', '默认瓶颈在牢盆');
  near(high.saltPerDay, def.saltPerDay, 1e-9, '超过牢盆能力后，多加淋卤不再增加日盐量');
  near(high.processedPerDay, def.boilCap, 1e-9, '高淋卤量时处理量等于灶能力');
  near(low.fuelPerSalt, def.fuelPerSalt, 1e-9, '单位盐耗柴不随淋卤量变化（浓度不变）');
  const none = at({ leach: 0 });
  ok(none.saltPerDay === 0 && none.fuelPerDay === 0, '断料：无盐、无柴');
  ok(none.status === 'noleach' && none.statusLevel === 'idle' && none.bottleneck === 1,
    '断料：idle、瓶颈在淋卤');
  // 日晒的瓶颈
  const sunLow = at({ solar: 1, leach: 100 });
  const sunHigh = at({ solar: 1, leach: 900 });
  ok(sunLow.bottleneck === 1 && sunLow.status === 'leach', '日晒：淋卤少时瓶颈在淋卤');
  ok(sunHigh.bottleneck === 2 && sunHigh.status === 'sun', '日晒：淋卤足时瓶颈在晒场');
  near(sunLow.processedPerDay, 100, 1e-9, '日晒淋卤少时处理量 = 日淋卤量');
}

console.log('\n【8】步进、预热与暂停');
{
  const s = new HaiyanSim();
  const t0 = s.time;
  s.step(1);
  ok(s.time > t0, 'step 推进 time');
  ok(s.theta > 0 && s.omega > 0, 'step 推进 theta/omega', `θ=${s.theta.toFixed(2)} ω=${s.omega.toFixed(3)}`);
  near(s.time, 1, 1e-12, 'timeScale=1 时步进 1 秒');
  const th1 = s.theta;
  s.paused = true;
  s.step(2);
  near(s.theta, th1, 1e-12, '暂停后 theta 不动');
  s.paused = false;
  s.timeScale = 2;
  const t1 = s.time;
  s.step(1);
  near(s.time - t1, 2, 1e-12, 'timeScale=2 时步进 2 秒');
  s.timeScale = 1;
  s.timeScale = 0;
  const t2 = s.time;
  s.step(1);
  near(s.time, t2, 1e-12, 'timeScale=0 时不推进');
  s.timeScale = 1;

  const n = new HaiyanSim();
  n.spinUp(60);
  ok(n.time >= 59.9, '预热推进时间', n.time.toFixed(2));
  ok(n.cycles >= 10, '预热 60 秒后已积多批', String(n.cycles));
  ok(n.theta >= 0 && n.theta < Math.PI * 2, 'theta 保持在 [0, 2π)');
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts 返回空数组');

  const boilV = new HaiyanSim().derive();
  const sunV = new HaiyanSim({ solar: 1 }).derive();
  near(boilV.visualPeriod,
    Math.min(CONST.visual.max, Math.max(CONST.visual.min,
      (CONST.boiling.batchHours * 3600) / CONST.visual.divisor)),
    1e-12, '煎盐演示周期 = 每批实际秒数 / divisor（夹在上下限）');
  near(sunV.visualPeriod,
    Math.min(CONST.visual.max, Math.max(CONST.visual.min,
      (24 * 3600) / CONST.visual.divisor)),
    1e-12, '日晒演示周期 = 24 h / divisor（夹在上下限）');
  ok(sunV.visualPeriod > boilV.visualPeriod, '日晒演示周期长于煎盐（只影响动画）');
}

console.log('\n【9】build 契约（mock canvas，不渲染）');
{
  const ctx = new Proxy({}, {
    get(_t, prop) {
      if (prop === 'createRadialGradient' || prop === 'createLinearGradient') {
        return () => ({ addColorStop() {} });
      }
      return () => {};
    },
    set() { return true; },
  });
  globalThis.document = {
    createElement(tag) {
      if (tag === 'canvas') return { width: 0, height: 0, getContext() { return ctx; } };
      return {};
    },
  };
  try {
    const scene = new THREE.Scene();
    const s = new HaiyanSim();
    const world = buildWorld(scene, s);
    let meshes = 0;
    let lights = 0;
    world.root.traverse((o) => {
      if (o.isMesh) meshes++;
      if (o.isLight) lights++;
    });
    console.log(`    mesh ${meshes} | lights ${lights} | hotspots ${world.hotspots.length}`);
    ok(meshes > 100, '场景有足够网格', String(meshes));
    ok(meshes < 600, '总 mesh 控制在 600 以内', String(meshes));
    ok(world.hotspots.length === PARTS.length, '热点数与 PARTS 数一致');
    ok(world.hotspots.every((h) => PARTS.some((p) => p.id === h.userData.hotspot)), '热点 userData.hotspot 全部对应 PARTS');
    const hsIds = world.hotspots.map((h) => h.userData.hotspot);
    ok(hsIds.join(',') === PARTS.map((p) => p.id).join(','), '热点顺序与 PARTS 一致');
    ok(typeof world.update === 'function' && typeof world.setClipping === 'function' &&
      typeof world.onParam === 'function', 'world 提供 update / setClipping / onParam');
    const d = s.derive();
    world.update(1 / 60, d);
    world.onParam('solar', 1);
    world.update(1 / 60, s.derive());
    world.onParam('seed', 0);
    world.update(1 / 60, s.derive());
    world.onParam('seed', 1);
    world.onParam('solar', 0);
    world.update(1 / 60, s.derive());
    world.setClipping(true, 0.95);
    world.setClipping(false, 0.95);
    ok(true, 'update / onParam / setClipping 可调用');
  } finally {
    delete globalThis.document;
  }
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
