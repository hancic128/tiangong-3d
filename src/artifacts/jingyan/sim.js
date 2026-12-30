/**
 * 井盐仿真
 *
 * 这不是一台机器，而是一条「工艺链」：
 *   井（凿井） → 卤水（竹筒 + 牛拉盘） → 灶（中釜煎炼） → 盐
 *
 * 模型（除注明外均为复原值 E，依据见 data.js 的 CONST 注释）：
 *
 *  1. 凿井：进尺随深度递减
 *     v(D) = v0 · exp(−D / depthTau)                m/日
 *     积分得 D(days) = depthTau · ln(1 + v0·days / depthTau)
 *     → 井越深，日进尺越小；工期与井深不是直线。
 *     井深 D < 十丈（32 m）时未得卤性，整条链无卤可汲。
 *
 *  2. 汲卤：竹筒容积 × 次数/日 → 日卤量
 *     V_lift = bucketL · trips                       L/日
 *     Q      = (V_lift/1000) / (workHours·3600)      m³/s（按每日工时取平均）
 *     提卤功率 P_h = ρ · g · Q · H，H 即井深 D       W
 *     卤水密度 ρ = rhoWater + rhoSalinity · w        （w 为盐质量分数）
 *     → 同样汲卤次数下，井越深，提卤功率越大。
 *
 *  3. 煮盐：中釜的产能与火候
 *     每锅卤量  V_pot = potL · fill                  L
 *     灶日能力  V_stove = floor(workHours/batchHours) · V_pot
 *     日煮卤    V_boil = min(V_lift, V_stove)
 *     火候比    r = heat / heatOptimum
 *     成盐率    r ≤ 1：1 − underLoss·(1−r)²
 *               r > 1：1 − overLoss·(r−1)²
 *               → 单峰：欠火稀、过火焦；两端都低。
 *     每锅出盐 = V_pot/1000 · ρ · w · 成盐率         kg
 *     日盐量   = V_boil/1000 · ρ · w · 成盐率        kg
 *     日耗柴   = V_boil · fuelKgPerL                 kg
 *     → 浓度越低，同样一锅卤水出盐越少，单位盐耗柴越高。
 *
 *  4. 3D 演示
 *     theta 驱动竹筒升降、倾倒与牛拉盘；每转一圈 = 一次提筒。
 *     演示周期是实际每筒秒数（workHours·3600/trips）压缩后的结果，
 *     只影响动画；所有产量、功率读数仍按实际值计算。
 */
import { CONST } from './data.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export class JingyanSim {
  constructor(params = {}) {
    this.p = {
      days: 180,
      trips: 20,
      salinity: 18,
      heat: 60,
      fire: 1,
      ...params,
    };
    this.theta = 0;
    this.omega = 0;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
    this.liftCount = 0;
  }

  set(key, value) { this.p[key] = value; }

  /** 3D 演示周期：真实每筒秒数压缩，只影响动画，不影响读数。 */
  _visualPeriod() {
    const C = CONST.visual;
    const trips = Math.max(1, Number(this.p.trips) || 1);
    const actual = (CONST.brine.workHours * 3600) / trips;
    return clamp(actual / C.divisor, C.min, C.max);
  }

  _core() {
    const C = CONST;
    const p = this.p;

    // ---- 凿井 ----
    const days = Math.max(0, Number(p.days) || 0);
    const depth = C.drill.depthTau *
      Math.log1p((C.drill.v0 * days) / C.drill.depthTau);
    const advanceNow = C.drill.v0 * Math.exp(-depth / C.drill.depthTau);
    const brineBearing = depth >= C.drill.minDepth - 1e-9;

    // ---- 卤水物性 ----
    const salinityPct = clamp(Number(p.salinity) || 0, 0, 100);
    const w = salinityPct / 100;                       // 盐质量分数
    const rho = C.brine.rhoWater + C.brine.rhoSalinity * w;

    // ---- 汲卤 ----
    const trips = Math.max(0, Number(p.trips) || 0);
    const liftL = brineBearing ? C.brine.bucketL * trips : 0;
    const Q = (liftL / 1000) / (C.brine.workHours * 3600);
    const liftPower = rho * C.brine.g * Q * depth;
    const liftPowerInput = liftPower / C.brine.liftEta;
    const tubeWorkJ = rho * C.brine.g * (C.brine.bucketL / 1000) * depth;

    // ---- 火候与成盐率 ----
    const heat = Math.max(0, Number(p.heat) || 0);
    const heatRatio = heat / C.stove.heatOptimum;
    const recovery = heatRatio <= 1
      ? Math.max(0, 1 - C.stove.underLoss * (1 - heatRatio) * (1 - heatRatio))
      : Math.max(0, 1 - C.stove.overLoss * (heatRatio - 1) * (heatRatio - 1));

    // ---- 煮盐 ----
    const fire = !!Number(p.fire);
    const potBrine = C.stove.potL * C.stove.fill;
    const maxBatches = fire ? Math.floor(C.stove.workHours / C.stove.batchHours) : 0;
    const stoveCap = maxBatches * potBrine;
    const processed = Math.min(liftL, stoveCap);
    const batches = potBrine > 0 ? processed / potBrine : 0;

    const saltPerPot = brineBearing
      ? (potBrine / 1000) * rho * w * recovery
      : 0;
    const saltPerDay = brineBearing
      ? (processed / 1000) * rho * w * recovery
      : 0;
    const fuelPerDay = processed * C.stove.fuelKgPerL;
    const fuelPerSalt = saltPerDay > 0 ? fuelPerDay / saltPerDay : 0;

    return {
      C, p, days, depth, advanceNow, brineBearing,
      salinityPct, w, rho, trips, liftL, Q, liftPower, liftPowerInput, tubeWorkJ,
      heat, heatRatio, recovery, fire,
      potBrine, maxBatches, stoveCap, processed, batches,
      saltPerPot, saltPerDay, fuelPerDay, fuelPerSalt,
      visualPeriod: this._visualPeriod(),
    };
  }

  derive() {
    const c = this._core();
    const {
      C, p, days, depth, advanceNow, brineBearing,
      salinityPct, w, rho, trips, liftL, Q, liftPower, liftPowerInput, tubeWorkJ,
      heat, heatRatio, recovery, fire,
      potBrine, maxBatches, stoveCap, processed, batches,
      saltPerPot, saltPerDay, fuelPerDay, fuelPerSalt,
    } = c;

    let status = 'ok';
    let statusLevel = 'ok';
    let bottleneck = -1;
    let statusText = '';
    let chainNote = '';

    if (!brineBearing) {
      status = 'nodepth';
      statusLevel = 'warn';
      bottleneck = 0;
      statusText = `井深 ${depth.toFixed(1)} m，还没到「十丈以外」的得卤门槛（${C.drill.minDepth} m）：井里没有卤水，后面的灶也煮不出盐。`;
      chainNote = '瓶颈在<b>井</b>：凿井日子不够，井还没到得卤的深度。原文：「深必十丈以外乃得卤性。」';
    } else if (!fire) {
      status = 'nofire';
      statusLevel = 'idle';
      bottleneck = 2;
      statusText = `停火：日汲卤 ${liftL.toFixed(0)} L 仍能提上来，但灶不煮卤，日盐量为 0。`;
      chainNote = '瓶颈在<b>灶</b>：火一停，卤水只能存在缸里；井和辘轳还在转，整条链却出不了盐。';
    } else if (recovery < C.stove.warnRecovery) {
      const under = heatRatio < 1;
      status = under ? 'underheat' : 'overheat';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = under
        ? `欠火：卤水还没结晶，盐留在卤水里。火候 ${heat.toFixed(0)}%，成盐率 ${(recovery * 100).toFixed(0)}%，日盐量 ${saltPerDay.toFixed(1)} kg。`
        : `过火：盐焦了，可用盐变少。火候 ${heat.toFixed(0)}%，成盐率 ${(recovery * 100).toFixed(0)}%，日盐量 ${saltPerDay.toFixed(1)} kg。`;
      chainNote = '瓶颈在<b>灶</b>：火候有一个窗口，欠火稀、过火焦，单位盐耗柴都会升高。';
    } else if (liftL + 1e-9 < stoveCap) {
      status = 'lift';
      statusLevel = 'ok';
      bottleneck = 1;
      statusText = `卤水限产：日汲卤 ${liftL.toFixed(0)} L，灶一天能煮 ${stoveCap.toFixed(0)} L；日盐量 ${saltPerDay.toFixed(1)} kg。`;
      chainNote = '瓶颈在<b>卤水</b>：灶还没吃饱。加汲卤次数（或延长工时）才能多出盐；井再深则只是让每筒提得更费功。';
    } else {
      status = 'stove';
      statusLevel = 'ok';
      bottleneck = 2;
      statusText = `灶限产：日汲卤 ${liftL.toFixed(0)} L，灶一天只能煮 ${stoveCap.toFixed(0)} L；日盐量 ${saltPerDay.toFixed(1)} kg、耗柴 ${fuelPerDay.toFixed(0)} kg。`;
      chainNote = '瓶颈在<b>灶</b>：井里的卤水够，锅一次只煮得下一釜。日盐量由锅、火候与工时决定。';
    }

    return {
      // READOUTS 的全部 id
      depth,
      advanceNow,
      brinePerDay: liftL,
      liftPower,
      perPotSalt: saltPerPot,
      saltPerDay,
      boiledPerDay: processed,
      batches,
      fuelPerDay,
      fuelPerSalt,
      recovery,
      stoveCap,
      // 诊断量
      status,
      statusText,
      statusLevel,
      bottleneck,
      chainNote,
      brineBearing,
      minDepth: C.drill.minDepth,
      days,
      trips,
      salinity: w,
      salinityPct,
      rho,
      Q,
      liftPowerInput,
      tubeWorkJ,
      heat,
      heatRatio,
      fire,
      potBrine,
      maxBatches,
      bucketL: C.brine.bucketL,
      fuelKgPerL: C.stove.fuelKgPerL,
      workHours: C.brine.workHours,
      stoveWorkHours: C.stove.workHours,
      batchHours: C.stove.batchHours,
      visualPeriod: c.visualPeriod,
      liftCount: this.liftCount,
      i: 0,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    // 一筒一个演示周期；周期随「日汲卤次数」变化，但产量仍按真实日量计算。
    const period = this._visualPeriod();
    this.omega = TAU / period;
    this.theta += this.omega * dt;

    if (this.theta >= TAU) {
      const n = Math.floor(this.theta / TAU);
      this.liftCount += n;
      this.theta -= n * TAU;
    }

    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：让首屏的竹筒、牛拉盘与盐灶已经处在工作节奏中。 */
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
