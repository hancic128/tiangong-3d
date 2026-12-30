/**
 * 池盐仿真
 *
 * 这不是一台机器，而是一条「工艺链」：
 *   池水（盐湖卤水） → 畦陇日晒 → 盐层结晶 → 捞盐 → 盐堆
 *
 * 原文给的是地理、季节与工序：
 *   「池傍耕地为畦陇，引清水入所耕畦中」
 *   「春间即为之，久则水成赤色」
 *   「待夏秋之交，南风大起，则一宵结成，名曰颗盐」
 *   「其盐凝结之后，扫起即成食味」
 * 没有现代意义上的盐度、蒸发量、面积、回收率与日产量。
 * 以下模型除注明外均为 E 级复原，依据见 data.js 的 CONST 注释。
 *
 *  1. 卤水物性
 *     ρ(w) = 1000 + 700·w                      kg/m³，w 为盐的质量分数
 *     池水盐度 w 是参数；海水约 3.5% 只作对照，不进入本模型。
 *
 *  2. 每 L 卤水要蒸发多少水
 *     结晶回收率 r 表示卤水中盐有多大部分被收为盐；剩下的盐留在
 *     饱和卤水里。设饱和质量分数 w_sat，则
 *       e(w,r) = ρ·[(1−w) − w(1−r)(1−w_sat)/w_sat] / 1000   kg/L
 *     → 盐度越高，要蒸的水越少。
 *
 *  3. 日晒：太阳 + 风 + 南风
 *     E = 0.075·日照% + 0.30·风力(m/s) + 2.2·南风
 *     南风是原文「夏秋之交，南风大起」的开关（1/0）。
 *     畦陇活性面积 A = 4.5·畦数（m²）。
 *     日晒能力 Q_sun = A·E / e(w,r)             L/日
 *     每批周期   t = 畦深(m)·1000·e(w,r) / E   日
 *     → 面积决定一天能蒸多少；畦深决定一批要晒多久。
 *
 *  4. 边界与天气
 *     池水盐度 < 6%：判「卤淡」，不结晶（E）。
 *     畦水深 < 3 cm：判「池浅」，回收率乘 0.65（E）。
 *     南风起：回收率 0.90；无南风：0.80（E）。
 *     无日照、无风、无南风：E=0，蒸发停止（idle）。
 *
 *  5. 供给与收获
 *     日引卤水 B（L/日）来自盐湖；日处理 V = min(B, Q_sun)。
 *     池里能结出的盐 = V·ρ·w·r/1000             kg/日
 *     日盐量 = min(池里能结出的盐, 日捞盐能力)     kg/日
 *     → 池水、晒、晶、捞，哪一环最慢，产量就停在哪。
 *
 *  6. 3D 演示
 *     theta 驱动畦上的盐耙、水面与盐粒；产量读数按日稳态计算，
 *     演示周期只影响观感，不反过来影响读数。
 */
import { CONST } from './data.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export class ChiyanSim {
  constructor(params = {}) {
    this.p = {
      ponds: CONST.defaults.ponds,
      salinity: CONST.defaults.salinityPct,
      depth: CONST.defaults.depthCm,
      sunlight: CONST.defaults.sunlight,
      wind: CONST.defaults.wind,
      south: CONST.defaults.south,
      brine: CONST.defaults.brineL,
      harvest: CONST.defaults.harvestKg,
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
  _visualPeriod(cycleDays) {
    const C = CONST.visual;
    const actual = cycleDays > 0 ? cycleDays * 86400 : 8 * 3600;
    return clamp(actual / C.divisor, C.min, C.max);
  }

  _core() {
    const C = CONST;
    const p = this.p;

    // ---- 池水/卤水 ----
    const salinityPct = clamp(Number(p.salinity) || 0, 0, 100);
    const w = salinityPct / 100;
    const rho = C.brine.rhoWater + C.brine.rhoSalinity * w;

    const south = !!Number(p.south);
    const ponds = Math.round(clamp(Number(p.ponds) || 0, 0, C.evaporation.pondMax));
    const pondArea = ponds * C.evaporation.pondSingleArea;
    const depthCm = Math.max(0, Number(p.depth) || 0);
    const depthM = depthCm / 100;
    const pondVolume = pondArea * depthM * 1000;   // L

    // ---- 天气：日照 + 风 + 南风 ----
    const sunlight = clamp(Number(p.sunlight) || 0, 0, 100);
    const wind = Math.max(0, Number(p.wind) || 0);
    const southAdd = south ? C.evaporation.southK : 0;
    const evapRate = Math.max(0,
      C.evaporation.sunK * sunlight + C.evaporation.windK * wind + southAdd);

    // ---- 结晶与边界 ----
    const shallow = depthM + 1e-12 < C.limits.minDepthM;
    const dilute = w + 1e-12 < C.limits.minSalinity;
    const recoveryBase = south
      ? C.crystallization.recoverySouth
      : C.crystallization.recoveryCalm;
    const recovery = shallow
      ? recoveryBase * C.crystallization.shallowFactor
      : recoveryBase;
    const crystallizes = !dilute && w > 0;

    // ---- 每 L 卤水要蒸发的水、每 L 出盐 ----
    const wSat = C.crystallization.wSat;
    const evapPerL = Math.max(0,
      rho * ((1 - w) - w * (1 - recovery) * (1 - wSat) / wSat) / 1000);
    const saltPerL = crystallizes ? rho * w * recovery / 1000 : 0;

    // ---- 日晒能力与每批周期 ----
    const sunCap = evapPerL > 1e-12 && evapRate > 1e-12
      ? pondArea * evapRate / evapPerL
      : 0;
    const cycleDays = evapPerL > 1e-12 && evapRate > 1e-12
      ? depthM * 1000 * evapPerL / evapRate
      : 0;

    // ---- 供给、结晶量、捞盐 ----
    const feed = Math.max(0, Number(p.brine) || 0);
    const harvest = Math.max(0, Number(p.harvest) || 0);
    const processed = Math.min(feed, sunCap);
    const saltPotential = crystallizes ? processed * saltPerL : 0;
    const harvested = crystallizes ? Math.min(saltPotential, harvest) : 0;
    const saltPerBatch = crystallizes ? pondVolume * saltPerL : 0;
    const evapWaterPerDay = processed * evapPerL;
    const harvestUseRatio = harvest > 0 ? harvested / harvest : 0;
    const saturation = wSat > 0 ? w / wSat : 0;

    return {
      C, p,
      salinityPct, w, rho, south, ponds, pondArea, depthCm, depthM, pondVolume,
      sunlight, wind, southAdd, evapRate,
      shallow, dilute, recoveryBase, recovery, crystallizes, wSat,
      evapPerL, saltPerL, sunCap, cycleDays,
      feed, harvest, processed, saltPotential, harvested, saltPerBatch,
      evapWaterPerDay, harvestUseRatio, saturation,
      visualPeriod: this._visualPeriod(cycleDays),
    };
  }

  derive() {
    const c = this._core();
    const {
      C, w, rho, south, ponds, pondArea, depthCm, depthM, pondVolume,
      sunlight, wind, evapRate, shallow, dilute, recovery, crystallizes,
      evapPerL, saltPerL, sunCap, cycleDays,
      feed, harvest, processed, saltPotential, harvested, saltPerBatch,
      evapWaterPerDay, saturation,
    } = c;

    let status = 'ok';
    let statusLevel = 'ok';
    let bottleneck = -1;
    let statusText = '';
    let chainNote = '';

    if (ponds <= 0) {
      status = 'nopond';
      statusLevel = 'idle';
      bottleneck = 1;
      statusText = '没有可用的畦陇：面积与日晒能力为 0，后面没有盐可结晶。';
      chainNote = '瓶颈在<b>晒</b>：先把池旁的畦陇耕出来，才有摊开卤水的地方。';
    } else if (feed <= 1e-9) {
      status = 'nobrine';
      statusLevel = 'idle';
      bottleneck = 0;
      statusText = '没有卤水下链：日引卤水为 0，畦陇无料可晒。';
      chainNote = '瓶颈在<b>池水</b>：盐湖的卤水没有引进畦里，后面的日晒、结晶、捞盐都无从谈起。';
    } else if (evapRate <= 1e-9 || sunCap <= 1e-9) {
      status = 'still';
      statusLevel = 'idle';
      bottleneck = 1;
      statusText = '无蒸发：日照、风力与南风都为 0，畦面水汽不动，日盐量为 0。';
      chainNote = '瓶颈在<b>晒</b>：池盐不烧火，全靠太阳与风把水带走；没有蒸发，就没有结晶。';
    } else if (!crystallizes) {
      status = 'dilute';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `卤淡：池水盐度只有 ${(w * 100).toFixed(0)}%，低于模型 ${(C.limits.minSalinity * 100).toFixed(0)}% 的结晶下限，日盐量为 0。`;
      chainNote = '瓶颈在<b>晶</b>：卤水太淡，模型判不能在一批里结成颗盐；原文的「引清水」也有个限度，池水要有盐脉。';
    } else if (shallow) {
      status = 'shallow';
      statusLevel = 'warn';
      bottleneck = 0;
      statusText = `池浅：畦水深只有 ${depthCm.toFixed(0)} cm，低于 ${(C.limits.minDepthM * 100).toFixed(0)} cm；回收率折为 ${(recovery * 100).toFixed(0)}%，日盐量 ${harvested.toFixed(1)} kg。`;
      chainNote = `瓶颈在<b>池水</b>：畦水太浅，盐层薄、易破碎，模型把回收率乘 ${C.crystallization.shallowFactor.toFixed(2)}（E）；先把畦水灌到 3 cm 以上。`;
    } else if (evapRate + 1e-9 < C.evaporation.scarcity) {
      status = 'weather';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `天时不利：蒸发强度只有 ${evapRate.toFixed(1)} mm/日，低于 ${C.evaporation.scarcity.toFixed(1)} mm/日的警戒；畦陇日晒处理 ${sunCap.toFixed(0)} L、日盐量 ${harvested.toFixed(1)} kg。`;
      chainNote = '瓶颈在<b>晒</b>：日照、风力与南风同时弱，畦面蒸得慢；原文「待夏秋之交，南风大起」不是每年、每天都有的。';
    } else if (harvest + 1e-9 < saltPotential) {
      status = 'harvest';
      statusLevel = 'ok';
      bottleneck = 3;
      statusText = `捞盐限产：池里一天能结 ${saltPotential.toFixed(1)} kg，耙筐一天只能捞 ${harvest.toFixed(0)} kg；日盐量 ${harvested.toFixed(1)} kg。`;
      chainNote = '瓶颈在<b>捞</b>：畦里结得出，手上捞不走；原文说「扫起即成食味」，这最后一道人力活也会限产。';
    } else if (feed + 1e-9 < sunCap) {
      status = 'feed';
      statusLevel = 'ok';
      bottleneck = 0;
      statusText = `池水限产：日引卤水 ${feed.toFixed(0)} L，畦陇一天能晒 ${sunCap.toFixed(0)} L；日盐量 ${harvested.toFixed(1)} kg。`;
      chainNote = '瓶颈在<b>池水</b>：盐湖的卤水引进来的不够，畦陇吃不饱；多引水，或减少畦数，才能让每一畦都晒满。';
    } else {
      status = 'sun';
      statusLevel = 'ok';
      bottleneck = 1;
      statusText = `晒限产：蒸发强度 ${evapRate.toFixed(1)} mm/日，畦陇日晒处理 ${sunCap.toFixed(0)} L、日盐量 ${harvested.toFixed(1)} kg、每批约 ${cycleDays.toFixed(1)} 日；${south ? '南风大起' : '无南风'}，回收率 ${(recovery * 100).toFixed(0)}%。`;
      chainNote = '瓶颈在<b>晒</b>：面积、日照、风力与南风一起决定每天能蒸掉多少水；原文「待夏秋之交，南风大起，则一宵结成」说的就是这一环的天气条件。';
    }

    return {
      // READOUTS 的全部 id
      pondArea,
      pondVolume,
      evapRate,
      evapWaterPerDay,
      cycleDays,
      brinePerDay: feed,
      sunCap,
      processedPerDay: processed,
      saltPerBatch,
      saltPerDay: harvested,
      harvestCap: harvest,
      recovery,
      brineDensity: rho,
      evapPerL,

      // 诊断量
      status,
      statusText,
      statusLevel,
      bottleneck,
      chainNote,
      ponds,
      pondCount: ponds,
      depthCm,
      depthM,
      w,
      salinityPct: w * 100,
      rho,
      south,
      sunlight,
      wind,
      southAdd: c.southAdd,
      wSat: c.wSat,
      saturation,
      shallow,
      dilute,
      crystallizes,
      recoveryBase: c.recoveryBase,
      saltPerL,
      saltPotential,
      harvest,
      harvestUseRatio: c.harvestUseRatio,
      processed,
      feed,
      capacity: Math.min(sunCap, harvest > 0 && saltPerL > 0 ? harvest / saltPerL : sunCap),
      cycleHours: cycleDays * 24,
      visualPeriod: c.visualPeriod,
      cycles: this.cycles,
      i: 0,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    const c = this._core();
    const period = c.visualPeriod;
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

  /** 预热：让首屏的畦面水汽、盐耙与盐粒已经处在工作节奏中。 */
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
