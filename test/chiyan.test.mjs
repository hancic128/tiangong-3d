/** 池盐仿真自检：node test/chiyan.test.mjs */
import * as THREE from 'three';
import { ChiyanSim } from '../src/artifacts/chiyan/sim.js';
import {
  CONST, READOUTS, CHAIN, PASSAGE, PARTS, PARAM_DEFS, QUESTIONS,
  META, HISTORICAL, HISTORICAL_NOTE, SOURCES,
} from '../src/artifacts/chiyan/data.js';
import ART from '../src/artifacts/chiyan/index.js';
import { buildWorld } from '../src/artifacts/chiyan/build.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${Number(a).toFixed(6)} vs ${Number(b).toFixed(6)})`);

const at = (params = {}) => new ChiyanSim(params).derive();
const rhoAt = (w) => CONST.brine.rhoWater + CONST.brine.rhoSalinity * w;
const evapPerLAt = (w, r, rho = rhoAt(w)) => rho *
  ((1 - w) - w * (1 - r) * (1 - CONST.crystallization.wSat) / CONST.crystallization.wSat) / 1000;

console.log('\n【1】默认参数与数据契约');
{
  const s = new ChiyanSim();
  const d = s.derive();
  console.log(`    畦 ${d.pondCount} 畦 / ${d.pondArea} m² | 卤水 ${d.pondVolume} L | 盐度 ${d.salinityPct}%`);
  console.log(`    蒸发 ${d.evapRate.toFixed(1)} mm/日 | 每批 ${d.cycleDays.toFixed(2)} 日 | 日晒 ${d.sunCap.toFixed(0)} L/日`);
  console.log(`    每批盐 ${d.saltPerBatch.toFixed(1)} kg | 日盐 ${d.saltPerDay.toFixed(1)} kg | 回收率 ${(d.recovery * 100).toFixed(0)}%`);
  for (const r of READOUTS) ok(Number.isFinite(d[r.id]), `读数 ${r.id} 有有限值`, String(d[r.id]));
  ok(d.pondArea === 36, '默认畦田面积 36 m²', String(d.pondArea));
  ok(d.pondVolume === 1800, '默认畦中卤水 1800 L', String(d.pondVolume));
  near(d.evapRate, 7.9, 1e-12, '默认蒸发强度 = 0.075×70+0.30×1.5+2.2 = 7.9 mm/日');
  near(d.cycleDays, 5.65215765, 1e-6, '默认每批约 5.65 日');
  near(d.sunCap, 318.4624546, 1e-6, '默认日晒能力约 318.5 L/日');
  near(d.saltPerDay, 47.5066367, 1e-6, '默认日盐量约 47.5 kg');
  near(CONST.layout.salt.refKg, d.saltPerDay, 1e-9, '盐堆参考量 = 默认日盐量');
  ok(d.status === 'sun', '默认状态为晒限产', d.status);
  ok(d.statusLevel === 'ok', '默认状态等级 ok', d.statusLevel);
  ok(d.bottleneck === 1, '默认瓶颈在晒（第 1 环）', String(d.bottleneck));
  ok(CHAIN.length === 5 && CHAIN.join('→') === '池水→晒→晶→捞→盐', 'CHAIN 五环');
  ok(Array.isArray(PARTS) && PARTS.length === 6, 'PARTS 六项');
  ok(PARTS.every((p) => p.id && p.name && p.role), 'PARTS 字段齐全');
  ok(PARTS.map((p) => p.id).join(',') === 'lake,pond,sun,crystal,rake,salt', 'PARTS 顺序与热点链一致');
  ok(PASSAGE.length === 9 && PASSAGE.every((p) => p.text && p.note && p.ev), 'PASSAGE 均带 note 与 ev');
  ok(PASSAGE.every((p) => p.ev === 'A'), '池盐原文各句均为 A 级');
  ok(QUESTIONS.length >= 5 && QUESTIONS.every((q) => q.q && q.a && q.why), '思考题 ≥5 且带 a/why');
  ok(PARAM_DEFS.some((p) => p.toggle), '至少一个 toggle 开关');
  ok(PARAM_DEFS.find((p) => p.id === 'south')?.toggle === true, '南风是 toggle 开关');
  ok(READOUTS.every((r) => /E/.test(r.label)), '读数标签全部标 E');
  ok(META.image.src === '', 'META.image.src 为空（未放原图）');
  ok(META.image.caption === '', 'META.image.caption 为空');
  ok(META.image.note === '《天工开物·作咸》原刊本有池盐图；本项目暂未取得可用的公有领域数字化版本，本页以 3D 复原为主，未放原图。',
    'META.image.note 与要求一致');
  ok(META.image.note.includes('暂未取得'), '插图说明写明暂未取得数字化版本');
  ok(HISTORICAL.every((h) => h.ev === 'A'), '史料表全部 A 级');
  ok(SOURCES.length >= 4 && SOURCES.some((s) => s.id === 'tgkw-chiyan'), '来源含维基文库池盐页');
  ok(!SOURCES.some((s) => /image|shuge/i.test(s.id)), '未放版权不明的图片源');
  ok(typeof HISTORICAL_NOTE === 'string' && /E/.test(HISTORICAL_NOTE), 'HISTORICAL_NOTE 说明 E 级复原');
  ok(/E/.test(META.disclaimer), 'META.disclaimer 说明 E 级复原');

  ok(ART.id === 'chiyan' && ART.title === '池盐', 'index 的 id/title 正确');
  ok(ART.chapter === '作咸第五 · 池盐', 'index 的 chapter 正确');
  ok(Array.isArray(ART.views) && ART.views.length >= 5, 'views ≥5');
  ok(ART.views.some((v) => v.clip === true), '至少一个剖视视角');
  ok(ART.views.some((v) => v.id === 'overview'), '有 overview 视角');
  ok(ART.clip && Number.isFinite(ART.clip.min) && Number.isFinite(ART.clip.max) &&
    Number.isFinite(ART.clip.def), 'clip 有 min/max/def');
  ok(ART.Sim === ChiyanSim, 'index 导出 Sim');
  ok(typeof ART.build === 'function', 'index 导出 build');

  const src = PASSAGE.map((p) => p.text).join('');
  ok(src.includes('凡池盐，宇内有二'), '原文：池盐二处');
  ok(src.includes('一出宁夏，供食边镇'), '原文：宁夏');
  ok(src.includes('一出山西解池，供晋豫诸郡县'), '原文：解池');
  ok(src.includes('其池外有城堞，周遭禁御'), '原文：城堞');
  ok(src.includes('池水深聚处，其色绿沉'), '原文：池水色');
  ok(src.includes('池傍耕地为畦陇，引清水入所耕畦中'), '原文：畦陇引水');
  ok(src.includes('忌浊水，参入即淤淀盐脉'), '原文：忌浊水');
  ok(src.includes('凡引水种盐，春间即为之，久则水成赤色'), '原文：春间引水');
  ok(src.includes('待夏秋之交，南风大起，则一宵结成，名曰颗盐'), '原文：南风一宵');
  ok(src.includes('以海水煎者细碎，而此成粒颗'), '原文：颗盐与海盐');
  ok(src.includes('其盐凝结之后，扫起即成食味'), '原文：扫起即食');
  ok(src.includes('积扫一石交官，得钱数十文而已'), '原文：一石交官');
  ok(src.includes('其海丰、深州，引海水入池晒成者'), '原文：海丰深州');
  ok(src.includes('但成盐时日，与不借南风，则大异也'), '原文：时日与南风');
  ok(!src.includes('煎盐') && !src.includes('牢盆') && !src.includes('堀坑'), '池盐原文不含海盐/井盐的煎、牢盆、淋坑');
}

console.log('\n【2】默认公式与量纲');
{
  const d = at();
  const C = CONST;
  const w = 0.15;
  near(d.brineDensity, rhoAt(w), 1e-12, 'ρ = 1000 + 700·w');
  near(d.evapPerL, evapPerLAt(w, d.recovery), 1e-12, 'e(w,r) 公式');
  near(d.evapRate, C.evaporation.sunK * 70 + C.evaporation.windK * 1.5 + C.evaporation.southK,
    1e-12, 'E = 0.075×日照% + 0.30×风力 + 2.2×南风');
  near(d.cycleDays, C.evaporation.defaultDepthM * 1000 * d.evapPerL / d.evapRate,
    1e-12, '每批周期 = 畦深×1000·e / E');
  near(d.pondVolume, d.pondArea * C.evaporation.defaultDepthM * 1000,
    1e-9, '畦中卤水 = 面积 × 畦深 × 1000');
  near(d.sunCap, d.pondArea * d.evapRate / d.evapPerL,
    1e-9, '日晒能力 = 面积 × E / e');
  near(d.processedPerDay, Math.min(d.brinePerDay, d.sunCap),
    1e-9, '日处理卤水 = min(日引卤水, 日晒能力)');
  near(d.saltPerDay, Math.min(d.processedPerDay * rhoAt(w) * w * d.recovery / 1000,
    d.harvestCap), 1e-9, '日盐量 = min(日处理×ρ·w·r/1000, 日捞盐能力)');
  near(d.saltPerBatch, d.pondVolume * rhoAt(w) * w * d.recovery / 1000,
    1e-9, '全池一批出盐 = 畦中卤水 × ρ·w·r/1000');
  near(d.evapWaterPerDay, d.processedPerDay * d.evapPerL,
    1e-9, '日蒸发水 = 日处理卤水 × 每 L 蒸发水');
  near(d.evapWaterPerDay, d.pondArea * d.evapRate, 1e-9,
    '守恒：日蒸发水 = 面积 × 蒸发强度（1 mm×1 m² = 1 L）');
  near(d.harvestUseRatio, d.saltPerDay / d.harvestCap, 1e-12,
    '捞盐能力利用率 = 日盐量 / 日捞盐能力');
  near(d.saltPerBatch, 268.515, 1e-6, '默认全池一批出盐 268.515 kg');
  near(d.saltPerDay, 47.5066367, 1e-6, '默认日盐量 47.5066 kg');
  near(d.pondVolume / 1000, d.pondArea * d.depthM, 1e-12, '1 m³ = 1000 L，面积×畦深单位换算');
  // 单位换算：面积(m²)×蒸发(mm/日) 即 L/日（水密度 1 kg/L）
  near(36 * 7.9, 284.4, 1e-9, '36 m² × 7.9 mm/日 = 284.4 L/日');
}

console.log('\n【3】盐度：每升卤水、周期与结晶下限');
{
  const lo = at({ salinity: 6 });
  const mid = at({ salinity: 15 });
  const hi = at({ salinity: 26 });
  const bad = at({ salinity: 4 });
  console.log(`    6%：每升蒸发 ${lo.evapPerL.toFixed(3)} kg / 周期 ${lo.cycleDays.toFixed(1)} 日 / 日盐 ${lo.saltPerDay.toFixed(1)} kg`);
  console.log(`    15%：` + `${mid.evapPerL.toFixed(3)} kg / ${mid.cycleDays.toFixed(1)} 日 / ${mid.saltPerDay.toFixed(1)} kg`);
  console.log(`    26%：` + `${hi.evapPerL.toFixed(3)} kg / ${hi.cycleDays.toFixed(1)} 日 / ${hi.saltPerDay.toFixed(1)} kg`);
  ok(lo.evapPerL > mid.evapPerL && mid.evapPerL > hi.evapPerL, '盐度越高，每 L 卤水要蒸发的水越少');
  ok(lo.cycleDays > mid.cycleDays && mid.cycleDays > hi.cycleDays, '盐度越高，每批周期越短');
  ok(lo.saltPerDay < mid.saltPerDay && mid.saltPerDay < hi.saltPerDay, '盐度越高，日盐量越大');
  ok(lo.brineDensity < mid.brineDensity && mid.brineDensity < hi.brineDensity, '卤水密度随盐度上升');
  near(lo.cycleDays, 6.088925, 1e-6, '6% 周期约 6.1 日');
  near(lo.saltPerDay, 16.633872, 1e-6, '6% 日盐约 16.6 kg');
  near(hi.cycleDays, 4.993689, 1e-6, '26% 周期约 5.0 日');
  near(hi.saltPerDay, 99.697512, 1e-6, '26% 日盐约 99.7 kg');
  ok(bad.saltPerDay === 0 && bad.saltPerBatch === 0, '4% 卤淡：日盐与每批盐为 0');
  ok(bad.status === 'dilute' && bad.statusLevel === 'warn' && bad.bottleneck === 2,
    '4% 判「卤淡」告警、瓶颈在晶（第 2 环）');
  ok(mid.crystallizes && !bad.crystallizes, '6% 以上可结晶，4% 不可结晶');
  ok(mid.saturation < 1 && hi.saturation < 1, '参数范围内池水未过饱和（26% < 26.4%）');
}

console.log('\n【4】天气：日照、风力、南风与天时');
{
  const solar = [0, 20, 40, 60, 80, 100].map((sunlight) =>
    at({ sunlight, wind: 0, south: 0 }));
  ok(solar.every((d, i) => i === 0 || d.evapRate > solar[i - 1].evapRate),
    '固定风与南风时，日照越强蒸发越快');
  ok(solar.every((d, i) => i === 0 || d.sunCap > solar[i - 1].sunCap),
    '固定风与南风时，日照越强日晒能力越大');
  ok(solar.every((d, i) => i === 0 || d.saltPerDay > solar[i - 1].saltPerDay),
    '日照越强，日盐量越大（无南风段）');
  ok(at({ sunlight: 0, wind: 0, south: 0 }).status === 'still', '无光无风无南风：状态 still');
  ok(at({ sunlight: 0, wind: 0, south: 0 }).statusLevel === 'idle', '无蒸发：状态等级 idle');
  const low = at({ sunlight: 20, wind: 0, south: 0 });
  ok(low.status === 'weather' && low.statusLevel === 'warn' && low.bottleneck === 1,
    '日照 20% 无风无南风：判「天时不利」、瓶颈在晒');
  ok(low.evapRate < CONST.evaporation.scarcity, '低日照低于天时警戒值');

  const windSeq = [0, 1.5, 3, 6].map((wind) => at({ wind, south: 0 }));
  ok(windSeq.every((d, i) => i === 0 || d.evapRate > windSeq[i - 1].evapRate),
    '固定日照与南风时，风越大蒸发越快');
  ok(windSeq.every((d, i) => i === 0 || d.sunCap > windSeq[i - 1].sunCap),
    '固定日照与南风时，风越大日晒能力越大');
  ok(windSeq.every((d, i) => i === 0 || d.saltPerDay > windSeq[i - 1].saltPerDay),
    '固定日照与南风时，风越大日盐量越大');

  const on = at();
  const off = at({ south: 0 });
  console.log(`    南风开：E ${on.evapRate.toFixed(1)}，周期 ${on.cycleDays.toFixed(1)} 日，回收率 ${(on.recovery * 100).toFixed(0)}%，日盐 ${on.saltPerDay.toFixed(1)} kg`);
  console.log(`    南风关：E ${off.evapRate.toFixed(1)}，周期 ${off.cycleDays.toFixed(1)} 日，回收率 ${(off.recovery * 100).toFixed(0)}%，日盐 ${off.saltPerDay.toFixed(1)} kg`);
  ok(on.evapRate > off.evapRate, '南风提高蒸发强度');
  ok(on.recovery > off.recovery, '南风提高结晶回收率');
  ok(on.saltPerDay > off.saltPerDay, '南风提高日盐量');
  near(off.evapRate, 5.7, 1e-12, '无南风蒸发强度 5.7 mm/日');
  near(off.recovery, 0.8, 1e-12, '无南风回收率 80%');
  near(off.cycleDays, 7.428349, 1e-6, '无南风周期约 7.4 日');
  near(off.saltPerDay, 32.130961, 1e-6, '无南风日盐约 32.1 kg');
  ok(off.status === 'sun' && off.statusLevel === 'ok', '无南风仍为晒限产（ok）');
}

console.log('\n【5】畦深与池浅边界');
{
  const shallow = at({ depth: 2 });
  const def = at();
  const deep = at({ depth: 12 });
  console.log(`    浅 2 cm：回收率 ${(shallow.recovery * 100).toFixed(1)}%，周期 ${shallow.cycleDays.toFixed(1)} 日，日盐 ${shallow.saltPerDay.toFixed(1)} kg，状态 ${shallow.status}`);
  console.log(`    深 12 cm：周期 ${deep.cycleDays.toFixed(1)} 日，畦中卤水 ${deep.pondVolume} L，日盐 ${deep.saltPerDay.toFixed(1)} kg`);
  ok(shallow.status === 'shallow' && shallow.statusLevel === 'warn' && shallow.bottleneck === 0,
    '2 cm 判「池浅」告警、瓶颈在池水');
  near(shallow.recovery, 0.9 * 0.65, 1e-12, '池浅回收率 = 0.90×0.65 = 58.5%');
  ok(shallow.pondVolume < def.pondVolume && def.pondVolume < deep.pondVolume, '畦越深，畦中卤水越多');
  ok(shallow.cycleDays < def.cycleDays && def.cycleDays < deep.cycleDays, '畦越深，每批周期越长');
  ok(shallow.saltPerBatch < def.saltPerBatch && def.saltPerBatch < deep.saltPerBatch,
    '畦越深，一批出盐越多');
  near(shallow.saltPerDay, 36.892501, 1e-6, '2 cm 日盐约 36.9 kg（浅畦折减后）');
  near(shallow.pondVolume, 720, 1e-9, '2 cm 畦中卤水 720 L');
  ok(at({ depth: 3 }).status !== 'shallow', '3 cm 不再判池浅（边界）');
  near(def.saltPerDay, deep.saltPerDay, 1e-9,
    '不触发浅畦折减时，畦深只改一批水量与周期，不改日盐量');
}

console.log('\n【6】供给与捞盐：谁是最慢一环');
{
  const def = at();
  const lowFeed = at({ brine: 200 });
  const highFeed = at({ brine: 1200 });
  const lowHarvest = at({ harvest: 30 });
  console.log(`    日引卤水 200 L：日盐 ${lowFeed.saltPerDay.toFixed(1)} kg，瓶颈 ${lowFeed.bottleneck}（${lowFeed.status}）`);
  console.log(`    日捞盐 30 kg：日盐 ${lowHarvest.saltPerDay.toFixed(1)} kg，瓶颈 ${lowHarvest.bottleneck}（${lowHarvest.status}）`);
  ok(lowFeed.status === 'feed' && lowFeed.bottleneck === 0, '引水量少：瓶颈移到池水');
  ok(lowFeed.processedPerDay === 200, '引水量少时处理量 = 日引卤水');
  near(lowFeed.saltPerDay, 29.835, 1e-6, '引水 200 L/日时日盐约 29.8 kg');
  ok(highFeed.status === 'sun' && highFeed.bottleneck === 1, '引水充足：瓶颈回到晒');
  near(highFeed.processedPerDay, def.sunCap, 1e-9, '引水超过日晒能力时处理量 = 日晒能力');
  near(highFeed.saltPerDay, def.saltPerDay, 1e-9, '多引卤水不改日盐量');
  ok(lowHarvest.status === 'harvest' && lowHarvest.bottleneck === 3, '捞盐能力低：瓶颈在捞（第 3 环）');
  near(lowHarvest.saltPerDay, 30, 1e-9, '日盐量被日捞盐能力限制为 30 kg');
  ok(def.status === 'sun' && def.bottleneck === 1, '默认瓶颈在晒');
  const noFeed = at({ brine: 0 });
  ok(noFeed.status === 'nobrine' && noFeed.statusLevel === 'idle' && noFeed.bottleneck === 0,
    '无卤水：idle、瓶颈在池水');
  const noPond = at({ ponds: 0 });
  ok(noPond.status === 'nopond' && noPond.statusLevel === 'idle', '无畦：idle、无面积');
}

console.log('\n【7】畦数（面积）与链条');
{
  const four = at({ ponds: 4 });
  const eight = at({ ponds: 8 });
  console.log(`    4 畦：面积 ${four.pondArea} m²，日晒 ${four.sunCap.toFixed(0)} L/日，日盐 ${four.saltPerDay.toFixed(1)} kg，周期 ${four.cycleDays.toFixed(2)} 日`);
  ok(four.pondArea === 18 && eight.pondArea === 36, '面积 = 4.5×畦数');
  near(four.sunCap, four.pondArea * four.evapRate / four.evapPerL, 1e-9, '4 畦日晒能力公式');
  near(four.saltPerDay, eight.saltPerDay / 2, 1e-9, '畦数减半，日盐量减半');
  near(four.cycleDays, eight.cycleDays, 1e-12, '畦数不改每批周期');
  ok(four.status === 'sun' && four.bottleneck === 1, '4 畦仍为晒限产');
  // 畦数少到引水不再是限制
  const fourLowFeed = at({ ponds: 4, brine: 600 });
  ok(fourLowFeed.status === 'sun', '4 畦、600 L/日引水时仍由日晒限产');
  // 面积大、引水少 → 池水限制；面积小、引水多 → 日晒限制
  ok(at({ ponds: 8, brine: 100 }).status === 'feed', '大畦少水：池水限制');
  ok(at({ ponds: 2, brine: 600 }).status === 'sun', '小畦足水：日晒限制');
}

console.log('\n【8】步进、预热与暂停');
{
  const s = new ChiyanSim();
  const t0 = s.time;
  s.step(1);
  ok(s.time > t0, 'step 推进 time');
  ok(s.theta > 0 && s.omega > 0, 'step 推进 theta/omega',
    `θ=${s.theta.toFixed(2)} ω=${s.omega.toFixed(3)}`);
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

  const n = new ChiyanSim();
  n.spinUp(60);
  ok(n.time >= 59.9, '预热推进时间', n.time.toFixed(2));
  ok(n.cycles >= 7, '预热 60 秒后已积多批', String(n.cycles));
  ok(n.theta >= 0 && n.theta < Math.PI * 2, 'theta 保持在 [0, 2π)');
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts 返回空数组');

  const d = at();
  near(d.visualPeriod,
    Math.min(CONST.visual.max, Math.max(CONST.visual.min,
      (d.cycleDays * 86400) / CONST.visual.divisor)),
    1e-12, '演示周期 = 每批实际秒数 / divisor（夹在上下限）');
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
    const s = new ChiyanSim();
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
    ok(world.hotspots.every((h) => PARTS.some((p) => p.id === h.userData.hotspot)),
      '热点 userData.hotspot 全部对应 PARTS');
    const hsIds = world.hotspots.map((h) => h.userData.hotspot);
    ok(hsIds.join(',') === PARTS.map((p) => p.id).join(','), '热点顺序与 PARTS 一致');
    ok(typeof world.update === 'function' && typeof world.setClipping === 'function' &&
      typeof world.onParam === 'function', 'world 提供 update / setClipping / onParam');
    const d = s.derive();
    world.update(1 / 60, d);
    world.onParam('ponds', 4);
    world.update(1 / 60, s.derive());
    world.onParam('south', 0);
    world.update(1 / 60, s.derive());
    world.onParam('south', 1);
    world.onParam('ponds', 8);
    world.update(1 / 60, s.derive());
    world.setClipping(true, 0.7);
    world.setClipping(false, 0.7);
    ok(true, 'update / onParam / setClipping 可调用');
    // 状态颜色/等级取值
    for (const p of [
      {}, { salinity: 4 }, { depth: 2 }, { sunlight: 20, wind: 0, south: 0 },
      { sunlight: 0, wind: 0, south: 0 }, { harvest: 30 }, { brine: 200 },
      { brine: 0 }, { ponds: 0 }, { south: 0 },
    ]) {
      const x = at(p);
      ok(['ok', 'warn', 'idle'].includes(x.statusLevel), `状态等级合法：${JSON.stringify(p)}`, x.statusLevel);
      ok(Number.isInteger(x.bottleneck) && x.bottleneck >= -1 && x.bottleneck < CHAIN.length,
        `瓶颈下标合法：${JSON.stringify(p)}`, String(x.bottleneck));
      ok(typeof x.statusText === 'string' && x.statusText.length > 0 &&
        typeof x.chainNote === 'string' && x.chainNote.length > 0,
        `状态文案齐全：${JSON.stringify(p)}`);
    }
  } finally {
    delete globalThis.document;
  }
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
