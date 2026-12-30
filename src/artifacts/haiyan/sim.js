/**
 * 海盐仿真
 *
 * 这不是一台机器，而是一条「工艺链」：
 *   海水 → 淋卤 → 晒/煎 → 结晶 → 盐
 *
 * 模型（除注明外均为复原值 E，依据见 data.js 的 CONST 注释）：
 *
 *  1. 卤水物性
 *     ρ(w) = 1000 + 700·w                     kg/m³，w 为盐的质量分数
 *     海水含盐约 3.5%（E/C，参考值）；模型以参数「卤水浓度」直接给出
 *     淋卤后进入晒场/牢盆的卤水浓度。
 *
 *  2. 蒸发：把水蒸发到什么程度
 *     结晶回收率 r 表示卤水中盐有多大部分被收为盐；剩下的盐留在
 *     饱和苦卤里。设饱和质量分数为 w_sat，则每 L 卤水要蒸发的水为
 *       e(w,r) = ρ·[(1−w) − w·(1−r)·(1−w_sat)/w_sat] / 1000   kg/L
 *     → 卤水越浓（w↑），要蒸发的水越少；回收率越高（r↑），要蒸发的水越多。
 *
 *  3. 日晒：太阳 + 风的蒸发能力
 *     E = 0.075·日照% + 0.35·风力(m/s)            mm/日（≈ kg/m²/日）
 *     晒场日处理  Q_sun = A · E / e(w,r)           L/日
 *     晒池周期    t_sun = 池深·1000·e(w,r) / E    日（每池一批）
 *     → 阴天/无风，E 小，晒得慢；连续阴雨判「盐荒」。
 *
 *  4. 煎盐：牢盆的产量与燃料
 *     每锅卤量    V_pot = potL · fill              L
 *     灶日处理    Q_boil = floor(workHours/batchHours) · V_pot
 *     日处理      V = min(日淋卤量, 当前路线能力)
 *     日盐量      = V · ρ · w · r / 1000           kg
 *     日耗柴      = V · e(w,r) · latentHeat / (efficiency·fuelEnergy)
 *     → 同样的盐，卤水越淡、回收率越低，单位盐耗柴越高。
 *
 *  5. 3D 演示
 *     theta 驱动牢盆里的搅拌桨（煎）与晒池上的盐耙（晒）；所有产量、
 *     耗柴读数按日稳态计算，动画周期只影响观感。
 */
import { CONST } from './data.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export class HaiyanSim {
  constructor(params = {}) {
    this.p = {
      salinity: CONST.defaults.salinityPct,
      leach: CONST.defaults.leachL,
      sunlight: CONST.defaults.sunlight,
      wind: CONST.defaults.wind,
      solar: 0,
      seed: 1,
      ...params,
    };
    this.theta = 0;
    this.omega = 0;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
    this.cycles = 0;
  }

  set(key, value) { this.p[key] = value; }

  /** 3D 演示周期：真实每批秒数压缩，只影响动画，不影响读数。 */
  _visualPeriod() {
    const C = CONST.visual;
    const solar = !!Number(this.p.solar);
    const actual = solar ? 24 * 3600 : CONST.boiling.batchHours * 3600;
    return clamp(actual / C.divisor, C.min, C.max);
  }

  _core() {
    const C = CONST;
    const p = this.p;

    const salinityPct = clamp(Number(p.salinity) || 0, 0, 100);
    const w = salinityPct / 100;
    const rho = C.brine.rhoWater + C.brine.rhoSalinity * w;

    const solar = !!Number(p.solar);
    const seed = !!Number(p.seed);
    const recovery = solar
      ? C.crystallization.recoverySun
      : (seed ? C.crystallization.recoveryBoilSeed : C.crystallization.recoveryBoilPlain);
    const wSat = C.crystallization.wSat;

    // 每 L 卤水要蒸发掉的水量（kg/L）
    const evapPerL = Math.max(0,
      rho * ((1 - w) - w * (1 - recovery) * (1 - wSat) / wSat) / 1000);

    // 天气：只影响日晒
    const sunlight = clamp(Number(p.sunlight) || 0, 0, 100);
    const wind = Math.max(0, Number(p.wind) || 0);
    const evapRate = Math.max(0,
      C.evaporation.sunK * sunlight + C.evaporation.windK * wind);

    // 日晒能力与每池周期
    const sunCap = evapPerL > 1e-12 && evapRate > 1e-12
      ? C.evaporation.panArea * evapRate / evapPerL
      : 0;
    const cycleDaysSun = evapPerL > 1e-12 && evapRate > 1e-12
      ? C.evaporation.panDepth * 1000 * evapPerL / evapRate
      : 0;

    // 煎盐能力
    const boilCap = C.boiling.capL;
    const boilBatchL = C.boiling.potL * C.boiling.fill;

    const feed = Math.max(0, Number(p.leach) || 0);
    const capacity = solar ? sunCap : boilCap;
    const processed = Math.min(feed, capacity);

    const batchL = solar ? C.evaporation.panBatchL : boilBatchL;
    const saltPerL = rho * w * recovery / 1000;   // kg salt / L brine
    const saltPerBatch = batchL * saltPerL;
    const saltPerDay = processed * saltPerL;

    const fuelPerKgWater = C.boiling.latentHeat /
      (C.boiling.efficiency * C.boiling.fuelEnergy);
    const fuelPerDay = solar ? 0 : processed * evapPerL * fuelPerKgWater;
    const fuelPerSalt = saltPerDay > 0 ? fuelPerDay / saltPerDay : 0;
    const evapWaterPerDay = processed * evapPerL;
    const cycleHours = solar
      ? (evapRate > 1e-12 ? cycleDaysSun * 24 : 0)
      : C.boiling.batchHours;

    const saturation = wSat > 0 ? w / wSat : 0;
    const solarScarce = solar && evapRate < C.evaporation.scarcity;

    return {
      C, p,
      salinityPct, w, rho, solar, seed, recovery, wSat,
      evapPerL, sunlight, wind, evapRate, sunCap, cycleDaysSun,
      boilCap, boilBatchL, feed, capacity, processed, batchL,
      saltPerL, saltPerBatch, saltPerDay,
      fuelPerKgWater, fuelPerDay, fuelPerSalt,
      evapWaterPerDay, cycleHours, saturation, solarScarce,
      visualPeriod: this._visualPeriod(),
    };
  }

  derive() {
    const c = this._core();
    const {
      C, salinityPct, w, rho, solar, seed, recovery, wSat,
      evapPerL, sunlight, wind, evapRate, sunCap, cycleDaysSun,
      boilCap, feed, capacity, processed,
      saltPerBatch, saltPerDay, fuelPerDay, fuelPerSalt,
      evapWaterPerDay, cycleHours, saturation, solarScarce,
    } = c;

    let status = 'ok';
    let statusLevel = 'ok';
    let bottleneck = -1;
    let statusText = '';
    let chainNote = '';

    if (feed <= 1e-9) {
      status = 'noleach';
      statusLevel = 'idle';
      bottleneck = 1;
      statusText = '没有卤水下链：日淋卤量为 0，晒场与灶都无料可做。';
      chainNote = '瓶颈在<b>淋卤</b>：把灰场、浅坑、深缸这一段停掉，后面的晒/煎再能干也出不了盐。';
    } else if (solarScarce) {
      status = 'saltfamine';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `阴雨/无风：日蒸发强度只有 ${evapRate.toFixed(1)} mm/日，晒场日处理约 ${sunCap.toFixed(0)} L、日盐 ${saltPerDay.toFixed(1)} kg。原文：若淫雨连旬，则谓之盐荒。`;
      chainNote = '瓶颈在<b>晒/煎</b>：日晒靠天，日照与风同时低时，蒸发能力掉下来；这正是原文「功在晴霁」的意思。';
    } else if (recovery < C.crystallization.warnRecovery) {
      status = 'crystal';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `结晶不旺：未加皂角糠，结晶回收率只有 ${(recovery * 100).toFixed(0)}%，日盐量 ${saltPerDay.toFixed(1)} kg、单位盐耗柴 ${fuelPerSalt.toFixed(2)} kg/kg。`;
      chainNote = '瓶颈在<b>结晶</b>：一部分盐留在饱和苦卤里；原文用皂角、粟米糠帮助成核，盐就「顷刻结成」。';
    } else if (processed + 1e-9 < capacity) {
      status = 'leach';
      statusLevel = 'ok';
      bottleneck = 1;
      statusText = `淋卤限产：日淋卤 ${feed.toFixed(0)} L，${solar ? '晒场' : '牢盆'}一天能处理 ${capacity.toFixed(0)} L；日盐量 ${saltPerDay.toFixed(1)} kg。`;
      chainNote = '瓶颈在<b>淋卤</b>：灰场与浅坑、深缸送出的卤水不够，晒场/牢盆吃不饱；多淋卤才能多出盐。';
    } else if (solar) {
      status = 'sun';
      statusLevel = 'ok';
      bottleneck = 2;
      statusText = `日晒限产：日照 ${sunlight.toFixed(0)}%、风 ${wind.toFixed(1)} m/s，蒸发强度 ${evapRate.toFixed(1)} mm/日；晒场日处理 ${sunCap.toFixed(0)} L、日盐量 ${saltPerDay.toFixed(1)} kg，不耗柴。`;
      chainNote = '瓶颈在<b>晒/煎</b>：日晒不用柴，但要用面积和时间换；晒场一天蒸掉的水，决定了一天能出多少盐。';
    } else {
      status = 'boil';
      statusLevel = 'ok';
      bottleneck = 2;
      statusText = `煎盐限产：牢盆一天 ${C.boiling.batchesPerDay} 锅、共 ${boilCap.toFixed(0)} L；日盐量 ${saltPerDay.toFixed(1)} kg，日耗柴 ${fuelPerDay.toFixed(0)} kg，单位盐耗柴 ${fuelPerSalt.toFixed(2)} kg/kg。`;
      chainNote = '瓶颈在<b>晒/煎</b>：牢盆与灶一天只能煮这么多卤水；卤水越淡，要蒸发的水越多，单位盐耗柴越高。';
    }

    return {
      // READOUTS 的全部 id
      leachPerDay: feed,
      processedPerDay: processed,
      saltPerBatch,
      saltPerDay,
      fuelPerDay,
      fuelPerSalt,
      recovery,
      evapRate,
      evapPerL,
      evapWaterPerDay,
      cycleHours,
      boilCap,
      sunCap,
      brineDensity: rho,

      // 诊断量
      status,
      statusText,
      statusLevel,
      bottleneck,
      chainNote,
      solar,
      seed,
      salinityPct,
      w,
      rho,
      wSat,
      saturation,
      sunlight,
      wind,
      feed,
      capacity,
      processed,
      batchL: c.batchL,
      saltPerL: c.saltPerL,
      fuelPerKgWater: c.fuelPerKgWater,
      cycleDaysSun,
      boilBatchesPerDay: C.boiling.batchesPerDay,
      visualPeriod: c.visualPeriod,
      solarScarce,
      cycles: this.cycles,
      i: 0,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    const period = this._visualPeriod();
    this.omega = TAU / period;
    this.theta += this.omega * dt;

    if (this.theta >= TAU) {
      const n = Math.floor(this.theta / TAU);
      this.cycles += n;
      this.theta -= n * TAU;
    }

    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：让首屏的水面、蒸气与盐耙已经处在工作节奏中。 */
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
