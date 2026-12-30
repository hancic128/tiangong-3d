/**
 * 墨仿真
 *
 * 这不是一台机器，而是一条「取烟 → 和胶 → 杵捣 → 成型 → 晾干」的工艺链。
 * 模型（除注明外均为复原值 E，依据见 data.js 的 CONST 注释）：
 *
 *  1. 取烟
 *     燃料收率    y0 = source ? 松烟 0.032 : 油烟 0.065
 *     火候系数    hYield = 0.55 + 0.45·u，hFine = 1.10 − 0.30·u
 *                 u = (heat − 40) / 60
 *     水浸分烟    wash ? ×0.94（收率） : ×1
 *     收烟率      η = y0 · hYield · washLoss
 *     日收烟炱    S = feed · η
 *     烟细度      F_soot = clamp(y0_fine · hFine · washGain, 0, 1)
 *                 → 火候越高，收得越多但烟越粗；淘洗提高细度但损失产量。
 *
 *  2. 和胶
 *     胶比        g = 胶质量 / 烟炱质量 × 100%
 *     黏合度      bind = 1 − exp(−g/7)
 *     胶多滞性    over = smoothstep(18, 32, g)
 *     胶质评分    glueScore = bind · (1 − 0.55·over)
 *     → 胶少则脆，胶多则滞；墨质对 g 非单调。
 *
 *  3. 杵捣
 *     细腻度      fineness = 1 − (1 − F_soot)·exp(−pounds/2500)
 *     均匀度      uniformity = 1 − exp(−pounds/1800)
 *     每臼耗时    t_batch = 0.2 h + 0.0002 h·pounds
 *     杵捣产能    P_pound = (10 h / t_batch) · 0.6 kg
 *                 → 细度与均匀度边际递减，产能却随杵数下降。
 *
 *  4. 成型
 *     每锭 15 g；日可压 300 锭（E）。
 *
 *  5. 晾干
 *     成品率      green = 1 − exp(−dryDays/2.5)
 *     晾架周转    dryCap = 1800 / dryDays（锭/日）
 *     → 晾得越久成品率越高，但晾架周转越慢。
 *
 *  6. 整链
 *     可制墨量    inkRaw = S·(1 + g/100)
 *     日成墨      inkPerDay = min(inkRaw, 和胶, 杵捣, 成型, 晾干) · green
 *     日产墨锭    cakes = inkPerDay·1000 / 15
 *     → 最少的一环决定日产；质量评分另由烟细度、胶、杵捣合成。
 */
import { CONST } from './data.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** 3D 演示周期（s）：杵、压板、搅拌的公共节拍。只影响动画，不影响读数。 */
const VISUAL_PERIOD = 3.2;

export class MoSim {
  constructor(params = {}) {
    this.p = {
      source: 1,        // 1 松烟 / 0 桐油烟
      wash: 1,          // 1 入水久浸 / 0 不淘洗
      heat: 70,
      feed: 120,
      glue: 18,
      pounds: 3000,
      dryDays: 10,
      ...params,
    };
    this.theta = 0;
    this.omega = TAU / VISUAL_PERIOD;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
  }

  set(key, value) { this.p[key] = value; }

  _core() {
    const C = CONST;
    const p = this.p;

    /* ---------- 1. 取烟 ---------- */
    const oil = !p.source;
    const baseYield = oil ? C.soot.oilYield : C.soot.pineYield;
    const baseFine = oil ? C.soot.oilFineness : C.soot.pineFineness;
    const heat = clamp(Number(p.heat), C.heat.min, C.heat.max);
    const hu = heat / 100;
    const heatYield = C.heat.yieldAt0 + (C.heat.yieldAt100 - C.heat.yieldAt0) * hu;
    const heatFine = C.heat.finenessAt0 + (C.heat.finenessAt100 - C.heat.finenessAt0) * hu;
    const wash = !!p.wash;
    const sootYield = baseYield * heatYield * (wash ? C.soot.washLoss : 1);
    const sootFineness = clamp(baseFine * heatFine * (wash ? C.soot.washGain : 1), 0, 1);
    const feed = Math.max(0, Number(p.feed) || 0);
    const sootPerDay = feed * sootYield;

    /* ---------- 2. 和胶 ---------- */
    const g = Math.max(0, Number(p.glue) || 0);
    const gluePerDay = sootPerDay * g / 100;
    const inkRaw = sootPerDay * (1 + g / 100);
    const bind = 1 - Math.exp(-g / C.glue.bindTau);
    const overGlue = smoothstep(C.glue.overStart, C.glue.overStart + C.glue.overSpan, g);
    const glueScore = bind * (1 - C.glue.excessPenalty * overGlue);
    const hardness = 0.30 + 0.70 * bind;

    /* ---------- 3. 杵捣 ---------- */
    const pounds = Math.max(0, Number(p.pounds) || 0);
    const fineness = 1 - (1 - sootFineness) * Math.exp(-pounds / C.pound.fineTau);
    const uniformity = 1 - Math.exp(-pounds / C.pound.uniformTau);
    const batchHours = C.pound.baseHours + C.pound.hoursPerPound * pounds;
    const batchesPerDay = C.pound.workHours / batchHours;
    const poundCap = batchesPerDay * C.pound.batchKg;

    /* ---------- 4. 成型 ---------- */
    const cakeMassG = C.mold.cakeMassG;
    const moldCapCakes = C.mold.cakesPerDay;
    const moldCapKg = moldCapCakes * cakeMassG / 1000;

    /* ---------- 5. 晾干 ---------- */
    const dryDays = Math.max(0.1, Number(p.dryDays) || 0);
    const greenYield = 1 - Math.exp(-dryDays / C.dry.tauDays);
    const dryCapCakes = C.dry.slots / dryDays;
    const dryCapKg = dryCapCakes * cakeMassG / 1000;

    /* ---------- 6. 整链 ---------- */
    const mixCap = C.mix.baseKgInk * (1 - C.mix.excessDrop * overGlue);
    const cands = [
      { i: 0, key: 'smoke', cap: inkRaw, name: '松烟' },
      { i: 1, key: 'mix', cap: mixCap, name: '和胶' },
      { i: 2, key: 'pound', cap: poundCap, name: '杵捣' },
      { i: 3, key: 'mold', cap: moldCapKg, name: '成型' },
      { i: 4, key: 'dry', cap: dryCapKg, name: '晾干' },
    ];
    let lim = cands[0];
    for (const c of cands) if (c.cap < lim.cap) lim = c;
    const inkPerDay = lim.cap * greenYield;
    const cakesPerDay = inkPerDay * 1000 / cakeMassG;

    /* ---------- 质量 ---------- */
    const blackness = clamp(
      0.35 + 0.45 * sootFineness + 0.20 * bind - 0.25 * overGlue, 0, 1,
    );
    const brittle = clamp(1 - bind, 0, 1);
    const inkQuality = 100 * clamp(
      0.30 * sootFineness + 0.25 * glueScore + 0.30 * fineness + 0.15 * uniformity,
      0, 1,
    );

    return {
      C, p, oil, heat, sootYield, sootFineness, feed, sootPerDay,
      g, gluePerDay, inkRaw, bind, hardness, overGlue, glueScore,
      pounds, fineness, uniformity, batchHours, batchesPerDay, poundCap,
      cakeMassG, moldCapCakes, moldCapKg,
      dryDays, greenYield, dryCapCakes, dryCapKg,
      mixCap, cands, lim, inkPerDay, cakesPerDay,
      blackness, brittle, inkQuality,
    };
  }

  derive() {
    const c = this._core();
    const {
      C, p, oil, sootYield, sootPerDay, g, gluePerDay, inkRaw,
      bind, hardness, overGlue, fineness, uniformity, poundCap,
      dryDays, greenYield, dryCapCakes, dryCapKg, mixCap,
      moldCapKg, moldCapCakes, cands, lim, inkPerDay, cakesPerDay,
      blackness, brittle, inkQuality, sootFineness, inkQuality: quality,
    } = c;

    let status = 'ok';
    let statusLevel = 'ok';
    let bottleneck = lim.i;
    let statusText = '';
    let chainNote = '';

    const limText = (key) => {
      switch (key) {
        case 'smoke':
          return `烟炱供不上：日投 ${p.feed.toFixed(0)} kg，收烟率 ${(sootYield * 100).toFixed(1)}%，只有 ${sootPerDay.toFixed(2)} kg 烟炱，可制墨 ${inkRaw.toFixed(2)} kg；后段产能够用。`;
        case 'mix':
          return `和胶限产：胶锅一天只能和 ${mixCap.toFixed(0)} kg 墨料，烟炱可配出 ${inkRaw.toFixed(2)} kg，后面接不住。`;
        case 'pound':
          return `杵捣限产：每臼 ${p.pounds.toFixed(0)} 杵、约 ${c.batchHours.toFixed(2)} 小时，一天只能捣 ${poundCap.toFixed(2)} kg 墨料。`;
        case 'mold':
          return `成型限产：一天只能压 ${moldCapCakes.toFixed(0)} 锭（${moldCapKg.toFixed(2)} kg 墨料）。`;
        default:
          return `晾架限产：${C.dry.slots} 个晾位晾 ${dryDays.toFixed(0)} 天，周转 ${dryCapCakes.toFixed(0)} 锭/日；成品率 ${(greenYield * 100).toFixed(0)}%，日产约 ${cakesPerDay.toFixed(0)} 锭。`;
      }
    };

    const limNote = (key) => {
      switch (key) {
        case 'smoke':
          return '瓶颈在<b>松烟</b>：入口的烟炱不够，后面再快也没用。可加大日投燃料，或提高收烟率。';
        case 'mix':
          return '瓶颈在<b>胶</b>：烟炱、胶都在，但胶锅和不过来。可减少投料，或加一口胶锅。';
        case 'pound':
          return '瓶颈在<b>杵</b>：杵数越多墨越细，但一臼越费时。要增产，得减少每臼杵数或加臼。';
        case 'mold':
          return '瓶颈在<b>墨</b>（成型）：墨料够，但模子一天只能压这么多锭。';
        default:
          return '瓶颈在<b>晾</b>：晾位不够周转。晾得越久成品率越高，但日产越低——这是一对硬权衡。';
      }
    };

    if ((Number(p.feed) || 0) <= 0) {
      status = 'idle';
      statusLevel = 'idle';
      bottleneck = 0;
      statusText = '停火：日投燃料为 0，烟炱收不到，整条墨链没有料。';
      chainNote = '瓶颈在<b>松烟</b>：取烟是入口，入口一停，后面全停。';
    } else if (bind < 0.7) {
      status = 'brittle';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `胶少则脆：胶比 ${g.toFixed(0)}%，黏合度只有 ${(bind * 100).toFixed(0)}%，脆裂风险 ${(brittle * 100).toFixed(0)}%，墨质评分 ${quality.toFixed(0)}。`;
      chainNote = '瓶颈在<b>胶</b>：胶太少，烟炱粘不住。把胶比调到 12–24% 的窗口再看。';
    } else if (overGlue > 0.45) {
      status = 'sticky';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `胶多则滞：胶比 ${g.toFixed(0)}%，胶多滞性 ${(overGlue * 100).toFixed(0)}%，黑度 ${(blackness * 100).toFixed(0)}%，墨质评分 ${quality.toFixed(0)}。`;
      chainNote = '瓶颈在<b>胶</b>：胶过多，墨料发滞，细腻感和黑度一起下降。';
    } else if (greenYield < 0.8) {
      status = 'underdry';
      statusLevel = 'warn';
      bottleneck = 4;
      statusText = `未干易裂：只晾 ${c.dryDays.toFixed(0)} 天，成品率 ${(greenYield * 100).toFixed(0)}%，日产墨锭只剩 ${cakesPerDay.toFixed(0)} 锭。`;
      chainNote = '瓶颈在<b>晾</b>：天潮未干，墨锭容易开裂。延长时间或加晾架。';
    } else if (fineness < 0.65) {
      status = 'coarse';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `杵捣不足：细腻度只有 ${(fineness * 100).toFixed(0)}%，均匀度 ${(uniformity * 100).toFixed(0)}%，烟与胶还没捣匀。`;
      chainNote = '瓶颈在<b>杵</b>：原文「以捶敲多寡分脆坚」——捶得少，烟与胶不匀。';
    } else {
      statusText = limText(lim.key);
      chainNote = limNote(lim.key);
      if (lim.key === 'smoke') {
        // 供烟是入口；此时不是质量问题，保持 ok。
      }
    }

    return {
      // READOUTS 的全部 id
      sootYield,
      sootPerDay,
      glueRatio: g,
      bind,
      hardness,
      brittle,
      fineness,
      uniformity,
      blackness,
      inkQuality: quality,
      greenYield,
      cakesPerDay,
      inkPerDay,
      poundCap,
      dryCap: dryCapCakes * greenYield,

      // 附加诊断量
      status,
      statusText,
      statusLevel,
      bottleneck,
      chainNote,
      source: oil ? 'oil' : 'pine',
      oil,
      sootFineness,
      gluePerDay,
      inkRaw,
      overGlue,
      mixCap,
      moldCap: moldCapKg,
      dryCapCakes,
      dryCapKg,
      batchHours: c.batchHours,
      batchesPerDay: c.batchesPerDay,
      limitKey: lim.key,
      limitName: lim.name,
      cakesCapacity: lim.cap * 1000 / C.mold.cakeMassG,
      i: 0,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    this.omega = TAU / VISUAL_PERIOD;
    this.theta += this.omega * dt;
    if (this.theta >= TAU) this.theta %= TAU;
    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：把动画节拍推进到稳态（页面一打开，杵与压板就在动）。 */
  spinUp(seconds = 60) {
    const ts = this.timeScale;
    const paused = this.paused;
    this.timeScale = 1;
    this.paused = false;
    const dt = 1 / 120;
    const n = Math.round(seconds / dt);
    for (let i = 0; i < n; i++) this.step(dt);
    this.timeScale = ts;
    this.paused = paused;
    if (this.theta >= TAU) this.theta %= TAU;
  }
}
