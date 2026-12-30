/**
 * 彰施（染色）仿真
 *
 * 主线（与原文章节对应）：
 *   蓝草 → 制靛（水浸、石灰沉淀）→ 染液（入缸、稻灰水、搅动）
 *        → 布（浸染）→ 色（媒染固色、靛白遇空气氧化）
 *
 * 模型（除注明外均为复原值 E，依据见 data.js 的 CONST 注释）：
 *
 *  1. 制靛
 *       浸泡发酵  S = hump(soakDays / 7, 1.5)       （A：水浸七日；形状 E）
 *       石灰沉淀  L = hump(limePct / 5, 1.2)         （A：五升/石；形状 E）
 *       蓝靛得率  Y = 0.7% · S · L                   （E）
 *       靛泥      M = leafKg · Y                      （kg/日，E）
 *       纯靛      P = M · 25% · 1000                  （g/日，E）
 *
 *  2. 染液
 *       实配浓度  C = min(concTarget, P / 80 L)       （E）
 *       浓度因子  f_C = C / (C + 2)                   （E，半饱和）
 *       时间因子  f_t = 1 − exp(−dipMin / 15)         （E）
 *       每次亲和  k = 1.4 · f_C · f_t · (mordant ? 1.15 : 1)
 *       上染率    A_n = 1 − (1 − k)^n                 （逐次递减，趋 1）
 *
 *  3. 色
 *       固色率    φ = mordant ? 0.92 : 0.68           （E）
 *       氧化显色  O = air ? 1 : 0.25                  （C 机理 / E 数值）
 *       色深      D = A_n · φ · O
 *       本次增深  ΔD = (A_n − A_{n−1}) · φ · O        （随 n 递减）
 *
 *  4. 布匹
 *       每匹耗靛  m = A_n · φ · 4 m² · 8 g/m²         （E）
 *       供靛可染  N_dye = P / m
 *       染缸可染  N_vat = 10 h · 60 / (dips · dipMin + 10 min)
 *       日染布    N = min(N_dye, N_vat)
 *
 *  5. 演示
 *     theta 驱动缸上布架的升降；抬出水面时布色由靛白（黄绿）转向靛蓝，
 *     这只影响动画观感，读数仍按 derive() 的公式。omega 以时间常数跟随。
 */
import { CONST } from './data.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** 单峰/饱和形状：r=1 时取 1；r<1 或 r>1 都下降。 */
function hump(r, shape) {
  const x = Math.max(0, r);
  if (x === 0) return 0;
  return Math.pow(x, shape) * Math.exp(shape * (1 - x));
}

/** 浸泡发酵度（0..1），默认 7 天为最佳。 */
export function soakFactorAt(days) {
  const C = CONST.indigo;
  return hump(Math.max(0, Number(days) || 0) / C.soakOptDays, C.soakShape);
}

/** 石灰沉淀效果（0..1），默认 5% 为最佳。 */
export function limeFactorAt(pct) {
  const C = CONST.indigo;
  return hump(Math.max(0, Number(pct) || 0) / C.limeOptPct, C.limeShape);
}

/** 单次浸染的亲和/吸附系数 k（已含浓度、时间与媒染）。 */
export function affinityAt(conc, dipMin, mordant = true) {
  const C = CONST.dye;
  const c = Math.max(0, Number(conc) || 0);
  const t = Math.max(0, Number(dipMin) || 0);
  const fC = c / (c + C.concHalf);
  const fT = 1 - Math.exp(-t / C.timeTauMin);
  return C.affinity * fC * fT * (mordant ? C.mordantAffinity : 1);
}

/** 浸染 n 次后的上染率 A_n = 1 − (1−k)^n。 */
export function uptakeAfter(dips, k) {
  const n = Math.max(0, Math.round(Number(dips) || 0));
  const kk = clamp(Number(k) || 0, 0, 1);
  return 1 - Math.pow(1 - kk, n);
}

/** 媒染开关对应的固色率。 */
export function fixationAt(mordant) {
  return mordant ? CONST.dye.fixationOn : CONST.dye.fixationOff;
}

/** 氧化开关对应的显色比例。 */
export function oxidationAt(air) {
  return air ? CONST.dye.oxidationOn : CONST.dye.oxidationOff;
}

export class ZhangshiSim {
  constructor(params = {}) {
    this.p = {
      leafKg: 100,
      soakDays: 7,
      limePct: 5,
      conc: 1.5,
      dips: 4,
      dipMin: 20,
      mordant: 1,
      air: 1,
      ...params,
    };
    this.theta = 0;
    this.omega = 0;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
  }

  set(key, value) { this.p[key] = value; }

  /** 3D 演示周期：只为让布架升降看得清，不影响读数。 */
  _visualPeriod() {
    const dips = Math.max(1, Math.round(Number(this.p.dips) || 1));
    const dipMin = Math.max(0, Number(this.p.dipMin) || 0);
    return clamp(0.3 * dipMin + 1.2 * dips, 5, 22);
  }

  /** 每帧跟随的目标角速度（只影响动画）。 */
  _targetOmega() {
    return TAU / this._visualPeriod();
  }

  _core() {
    const C = CONST;
    const p = this.p;

    // ---- 制靛 ----
    const leafKg = Math.max(0, Number(p.leafKg) || 0);
    const soakDays = Math.max(0, Number(p.soakDays) || 0);
    const limePct = Math.max(0, Number(p.limePct) || 0);
    const soak = soakFactorAt(soakDays);
    const limeEffect = limeFactorAt(limePct);
    const indigoYield = C.indigo.yieldFraction * soak * limeEffect;
    const pasteKg = leafKg * indigoYield;
    const pureIndigo = pasteKg * C.indigo.purity * 1000;       // g/日

    // ---- 染液 ----
    const concTarget = Math.max(0, Number(p.conc) || 0);
    const conc = concTarget > 0
      ? Math.min(concTarget, pureIndigo / C.production.vatVolumeL)
      : 0;
    const bathLiter = concTarget > 0 ? pureIndigo / concTarget : 0;

    // ---- 上染 ----
    const dips = Math.max(1, Math.round(Number(p.dips) || 1));
    const dipMin = Math.max(0, Number(p.dipMin) || 0);
    const mordant = !!p.mordant;
    const air = !!p.air;
    const k = affinityAt(conc, dipMin, mordant);
    const uptake = uptakeAfter(dips, k);
    const uptakePrev = uptakeAfter(dips - 1, k);
    const fixation = fixationAt(mordant);
    const oxidation = oxidationAt(air);
    const colorDepth = uptake * fixation * oxidation;
    const marginal = (uptake - uptakePrev) * fixation * oxidation;

    // ---- 布匹产能 ----
    const dyePerCloth = uptake * fixation *
      C.production.clothAreaM2 * C.production.dyeCapacityGPerM2;
    const nDye = dyePerCloth > 1e-9 ? pureIndigo / dyePerCloth : 0;
    const perClothMin = dips * dipMin + C.production.handlingMin;
    const nVat = perClothMin > 1e-9
      ? (C.production.workHours * 60) / perClothMin
      : 0;
    const clothPerDay = Math.min(nDye, nVat);

    return {
      C, p, leafKg, soakDays, limePct, soak, limeEffect, indigoYield,
      pasteKg, pureIndigo, concTarget, conc, bathLiter,
      dips, dipMin, mordant, air, k, uptake, uptakePrev, fixation, oxidation,
      colorDepth, marginal, dyePerCloth, nDye, nVat, perClothMin, clothPerDay,
      visualPeriod: this._visualPeriod(),
    };
  }

  derive() {
    const c = this._core();
    const { C, p, soak, limeEffect, indigoYield, pasteKg, pureIndigo, conc, concTarget,
      dips, dipMin, k, uptake, fixation, oxidation, colorDepth, marginal,
      dyePerCloth, nDye, nVat, clothPerDay, bathLiter } = c;

    let status = 'ok';
    let statusLevel = 'ok';
    let bottleneck = -1;
    let statusText = '';
    let chainNote = '';

    const indigoTargetG = concTarget * C.production.vatVolumeL;

    if (p.leafKg <= 0 || indigoYield <= 0) {
      status = 'noleaf';
      statusLevel = 'idle';
      bottleneck = indigoYield <= 0 && p.leafKg > 0 ? 1 : 0;
      statusText = indigoYield <= 0 && p.leafKg > 0
        ? `有蓝草，但不在「沤七日至石灰五升」的区间：浸泡/石灰效果为 0，造不出靛。`
        : '没有蓝草，沤不出靛，染缸里只有清水。';
      chainNote = bottleneck === 1
        ? '瓶颈在<b>制靛</b>：蓝草有，但浸草或石灰这一步没做成，后面的染液、布、色都无从谈起。'
        : '瓶颈在<b>蓝草</b>：没有原料，制靛、染液、布、色都空转。';
    } else if (soak < C.warn.soakMin) {
      status = 'soak';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = p.soakDays < C.indigo.soakOptDays
        ? `沤不透：浸 ${p.soakDays} 天，发酵度只有 ${(soak * 100).toFixed(0)}%，可用纯靛 ${pureIndigo.toFixed(0)} g；原文要「水浸七日」。`
        : `沤过头：浸 ${p.soakDays} 天，发酵度 ${(soak * 100).toFixed(0)}%，蓝草烂损（E 级假设），可用纯靛 ${pureIndigo.toFixed(0)} g。`;
      chainNote = '瓶颈在<b>制靛</b>：<b>水浸七日</b>是原文的工艺数字；本模型把泡得不足或过头都算作损失（单峰曲线，E）。';
    } else if (limeEffect < C.warn.limeMin) {
      status = 'lime';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `石灰不合适的比例：沉淀效果 ${(limeEffect * 100).toFixed(0)}%，可用纯靛 ${pureIndigo.toFixed(0)} g。原文「每水浆一石下石灰五升」，模型把 5% 作最佳（E）。`;
      chainNote = '瓶颈在<b>制靛</b>：<b>石灰</b>是沉淀剂。比例不足，靛结不出来；比例过头，石灰浪费且影响后续（E）。';
    } else if (pureIndigo < C.warn.dyeLimitRatio * indigoTargetG) {
      status = 'leaf';
      statusLevel = 'warn';
      bottleneck = 0;
      statusText = `蓝草限产：当日纯靛 ${pureIndigo.toFixed(0)} g，只够 80 L 缸配到 ${conc.toFixed(2)} g/L（目标 ${concTarget.toFixed(2)} g/L）；日染布 ${clothPerDay.toFixed(1)} 匹。`;
      chainNote = '瓶颈在<b>蓝草 / 制靛</b>：不是缸不够大，是原料不够。可以增加蓝草投料，或把浸泡与石灰调回「七日、五升」的区间。';
    } else if (indigoTargetG > 0 && pureIndigo < indigoTargetG) {
      status = 'short';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `靛不够：目标 ${concTarget.toFixed(2)} g/L，80 L 缸只能配到 ${conc.toFixed(2)} g/L（可用纯靛 ${pureIndigo.toFixed(0)} g）。`;
      chainNote = '瓶颈在<b>染液</b>：染液浓度上不去，上染与色深都被压住。原文说「靛水分深浅」，但水里的靛也要先够。';
    } else if (conc < C.warn.concMin) {
      status = 'dilute';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `染液太淡：实配 ${conc.toFixed(2)} g/L，上染率只有 ${(uptake * 100).toFixed(1)}%，色深 ${(colorDepth * 100).toFixed(1)}%。`;
      chainNote = '瓶颈在<b>染液</b>：同一口缸，水多靛少，颜色就上不去。可以提浓度，或缩短浸染时间/次数以省靛。';
    } else if (!c.air) {
      status = 'noair';
      statusLevel = 'warn';
      bottleneck = 4;
      statusText = `隔绝空气：氧化显色只有 ${(oxidation * 100).toFixed(0)}%，色深 ${(colorDepth * 100).toFixed(1)}%。布上的靛白没有变成靛蓝，颜色停在黄绿。`;
      chainNote = '瓶颈在<b>色</b>：靛白是还原态、可溶；上染后要接触空气氧化成靛蓝（C）。把「曝露空气」打开，颜色才固定。';
    } else if (!c.mordant) {
      status = 'nomordant';
      statusLevel = 'warn';
      bottleneck = 4;
      statusText = `不加明矾：固色率 ${(fixation * 100).toFixed(0)}%（加明矾为 ${(C.dye.fixationOn * 100).toFixed(0)}%），色深 ${(colorDepth * 100).toFixed(1)}%。`;
      chainNote = '瓶颈在<b>色</b>：明矾是媒染剂，原文在苏木、槐花等色里反复用它。本开关套在靛蓝上是 E 级教学简化：加明矾后固色与色深上升。';
    } else if (colorDepth < C.warn.colorMin) {
      status = 'light';
      statusLevel = 'warn';
      bottleneck = 4;
      statusText = `染得太浅：${dips} 次 × ${dipMin} 分，上染率 ${(uptake * 100).toFixed(1)}%，色深 ${(colorDepth * 100).toFixed(1)}%。`;
      chainNote = '瓶颈在<b>色</b>：次数或时间太少，或者浓度太低。原文的「浅染」可以很浅，但要出深色，就要多浸几次——代价是颜色增益越来越小。';
    } else if (nVat < C.warn.vatLimitRatio * nDye) {
      status = 'vat';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `染缸限产：${dips} 次 × ${dipMin} 分 + 整理，一天只能周转 ${nVat.toFixed(1)} 匹；靛够染 ${nDye.toFixed(1)} 匹。`;
      chainNote = '瓶颈在<b>布</b>（染缸周转）：次数越多、单次越久，一匹布占缸越久，日染布越少。这就是「深色」与「产量」的权衡。';
    } else {
      status = 'ok';
      statusLevel = 'ok';
      bottleneck = -1;
      statusText = `运转正常：染液 ${conc.toFixed(2)} g/L，浸 ${dips} 次 × ${dipMin} 分，上染 ${(uptake * 100).toFixed(1)}%，固色 ${(fixation * 100).toFixed(0)}%，色深 ${(colorDepth * 100).toFixed(1)}%；日染布 ${clothPerDay.toFixed(1)} 匹。`;
      chainNote = '蓝草 → 制靛（浸七日、石灰五升）→ 染液（入缸、稻灰水、搅动）→ 布（浸染）→ 色（媒染、氧化）。默认色深已接近饱和：第 4 次只增 ' + (marginal * 100).toFixed(1) + ' 个百分点。';
    }

    return {
      // READOUTS 的全部 id
      soak, limeEffect, indigoYield, pasteKg, pureIndigo, conc,
      uptake, fixation, oxidation, colorDepth, marginal, clothPerDay,
      dyePerCloth, bathLiter,
      // 诊断量
      status, statusText, statusLevel, bottleneck, chainNote,
      leafKg: c.leafKg, soakDays: c.soakDays, limePct: c.limePct,
      dips, dipMin, concTarget, mordant: c.mordant, air: c.air,
      k, nDye, nVat, perClothMin: c.perClothMin,
      vatVolumeL: C.production.vatVolumeL,
      clothAreaM2: C.production.clothAreaM2,
      dyeCapacityGPerM2: C.production.dyeCapacityGPerM2,
      visualPeriod: c.visualPeriod,
      i: 0,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    const target = this._targetOmega();
    const tau = 0.8; // E：布架跟随的一阶时间常数（s）
    const a = 1 - Math.exp(-dt / tau);
    this.omega += (target - this.omega) * a;
    if (this.omega < 0) this.omega = 0;

    this.theta += this.omega * dt;
    if (this.theta >= TAU) this.theta %= TAU;
    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：把布架带到稳定升降节奏，页面一打开就在动。 */
  spinUp(seconds = 60) {
    const ts = this.timeScale;
    const paused = this.paused;
    this.timeScale = 1;
    this.paused = false;
    const dt = 1 / 120;
    const n = Math.max(1, Math.round(seconds / dt));
    for (let i = 0; i < n; i++) this.step(dt);
    this.omega = this._targetOmega();
    this.timeScale = ts;
    this.paused = paused;
  }
}
