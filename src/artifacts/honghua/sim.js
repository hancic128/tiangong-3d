/**
 * 红花（红花饼）仿真
 *
 * 主线（与《天工开物·彰施第三·造红花饼法》逐句对应）：
 *   花（带露采）→ 捣（捣熟）→ 淘（以水淘、又淘）→ 绞（布袋绞去黄汁）
 *                 → 覆（青蒿覆一宿）→ 饼（捏成薄饼、阴干收贮）→ 染（染猩红）
 *
 * 模型（除注明外均为复原值 E，依据见 data.js 的 CONST 注释）：
 *
 *  1. 采收（时辰窗口 —— 本件最有意思的一条）
 *       露水残留   dew(t)   ：6 时前不干、9 时全干（E）
 *       花开放度   open(t)  ：6.5 时前张开、9 时闭合成实（E）
 *       采收质量   Q = open × (0.15 + 0.85 × dew)     （E）
 *       → 清晨窗口内几乎不掉；露干后陡降（非线性，见 pickStateAt）
 *
 *  2. 捣（破碎）
 *       破碎度单峰 grindFactor(level) = hump(level / 60, 1.3)   （E）
 *       逐遍递减   p_k = 0.55 × 0.35^k × grindFactor，释出率 = 1 − Π(1 − p_k) （E）
 *
 *  3. 淘（水洗）
 *       每次淘洗：残黄 yRet、留色 cRet、留水 wRet（E）
 *       去黄率与失色率方向相反 → 最优次数、最优强度都是驼峰
 *
 *  4. 绞（布袋绞汁）
 *       有效绞压时间 te = 时长 × 力度；残液率 = exp(−te / 12)      （E）
 *       残液越少，黄汁去得越净；但随滤液带走的色素也越多（E）
 *
 *  5. 覆（青蒿覆一宿 —— 静置转化）
 *       转化率 = 1 − exp(−rate(T) × t)，rate(T) 呈钟形（最佳 25 ℃）  （E）
 *       降解率随时长与温度上升（E）→ 存在窗口
 *
 *  6. 捏饼与阴干
 *       干燥时间常数 τ ∝ 饼厚² ÷ 温度因子（扩散控制，E）
 *       饼心残水 = exp(−天数 / τ)；超过 8% 判「饼心未干」（E）
 *       干饼质量 = 色素 + 残黄 + 花渣 + 残水（守恒）
 *
 *  7. 染
 *       单次亲和 k = 1.6 · f_C · f_t · 媒染倍率（E）
 *       上染率 A_n = 1 − (1 − k)^n（收益递减）
 *       固色率 φ = 加明矾 0.85 / 不加 0.55（E）
 *       色深 D = A_n · φ · 饼色强度归一 × (鲜红花直染 ? 0.05 : 1)
 */
import { CONST } from './data.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** 单峰/饱和形状：r=1 时取 1；r<1 或 r>1 都下降。 */
function hump(r, shape) {
  const x = Math.max(0, r);
  if (x === 0) return 0;
  return Math.pow(x, shape) * Math.exp(shape * (1 - x));
}

/**
 * 采收状态：露水残留率、花开放度、采收质量。
 * 原文只有「侵晨带露」与「日高露旰，其花即已结闭成实」；钟点与曲线形状是 E。
 */
export function pickStateAt(hour) {
  const C = CONST.pick;
  const h = num(hour);
  const dew = h <= C.dewFullUntilHour
    ? 1
    : h >= C.dewDryByHour
      ? 0
      : 1 - Math.pow((h - C.dewFullUntilHour) / (C.dewDryByHour - C.dewFullUntilHour), C.dewShape);
  const open = h <= C.openFullUntilHour
    ? 1
    : h >= C.closedByHour
      ? 0
      : 1 - Math.pow((h - C.openFullUntilHour) / (C.closedByHour - C.openFullUntilHour), 2);
  const quality = open * (C.freshBase + C.dewWeight * dew);
  return { dew, open, quality };
}

/** 破碎度单峰：太粗出不来，过细也白费。 */
export function grindFactorAt(level) {
  const C = CONST.pound;
  return hump(num(level) / C.grindOpt, C.grindShape);
}

/** 捣 n 遍后的色素释出率（0..1）。逐遍增益递减。 */
export function releaseAt(level, cycles) {
  const C = CONST.pound;
  const g = grindFactorAt(level);
  const n = Math.max(0, Math.round(num(cycles)));
  let remain = 1;
  for (let k = 0; k < n; k++) {
    const p = clamp(C.relBase * Math.pow(C.decay, k) * g, 0, 0.999);
    remain *= 1 - p;
  }
  return 1 - remain;
}

/** 每次淘洗后的残留系数（黄汁 / 色素 / 水分）。 */
export function washFactors(strength, level) {
  const W = CONST.wash;
  const w = Math.max(0, num(strength));
  const ratio = num(level) / CONST.pound.grindOpt;
  const yellow = Math.pow(W.yellowRetain, w);
  const pigment = Math.pow(W.pigmentRetain, w)
    * (1 - W.overWashLoss * Math.max(0, w - 1))
    * (1 - W.fineLoss * Math.max(0, ratio - 1));
  const water = Math.pow(W.waterRetain, w);
  return {
    yellow: clamp(yellow, 0, 1),
    pigment: clamp(pigment, 0, 1),
    water: clamp(water, 0, 1),
  };
}

/** 绞压后的残液率（指数衰减）。 */
export function squeezeResidualAt(minutes, strength) {
  const te = Math.max(0, num(minutes)) * Math.max(0, num(strength));
  return Math.exp(-te / CONST.squeeze.tauMin);
}

/** 青蒿覆置：转化率与降解率（窗口）。 */
export function coverStateAt(hours, tempC) {
  const C = CONST.cover;
  const t = Math.max(0, num(hours));
  const T = num(tempC);
  const rate = (1 / C.tauH) * Math.exp(-Math.pow((T - C.tempOpt) / C.tempSigma, 2));
  const conversion = 1 - Math.exp(-rate * t);
  const overAt = C.degradeStartH * Math.exp(-(T - C.tempOpt) / C.degradeTempScale);
  const degradation = clamp((t - overAt) / C.degradeScaleH, 0, 1);
  return { conversion, degradation, rate, overAt };
}

/** 阴干：饼心与表层的残水率。 */
export function dryStateAt(days, thickMm, tempC) {
  const C = CONST.dry;
  const d = Math.max(0, num(days));
  const h = Math.max(0.5, num(thickMm));
  const T = num(tempC);
  const f = Math.max(0.1, 1 + C.tempCoef * (T - C.refTempC));
  const tau = C.tau0Days * Math.pow(h / C.refThickMm, 2) / f;
  return {
    tau,
    center: Math.exp(-d / tau),
    surface: Math.exp(-d / (tau / C.surfaceFactor)),
  };
}

export class HonghuaSim {
  constructor(params = {}) {
    this.p = {
      pickHour: 5,
      flowerKg: 60,
      grindLevel: 60,
      poundCycles: 2,
      washTimes: 2,
      washStrength: 1,
      squeezeStrength: 1,
      squeezeMin: 15,
      coverHours: 12,
      coverTemp: 25,
      cakeThick: 8,
      dryDays: 7,
      dryTemp: 20,
      bathConc: 1.2,
      dips: 4,
      mordant: 1,
      freshFlower: 0,
      ...params,
    };
    this.theta = 0;
    this.omega = 0;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
  }

  set(key, value) { this.p[key] = value; }

  /** 3D 演示节奏：杵的捣动快慢。纯动画，不影响读数。 */
  _visualPeriod() {
    const n = Math.max(1, Math.round(num(this.p.poundCycles) || 1));
    return clamp(2.2 / n, 0.6, 4.5);
  }

  _targetOmega() { return TAU / this._visualPeriod(); }

  /** 全流程计算。返回所有读数与诊断量。 */
  _core() {
    const C = CONST;
    const p = this.p;

    /* ---------- 1. 采收 ---------- */
    const pick = pickStateAt(p.pickHour);
    const flowerKg = Math.max(0, num(p.flowerKg));
    const pickedKg = flowerKg * pick.quality;
    const potential = pickedKg * C.harvest.pigmentFrac;          // 潜在红花红
    const yellow0 = pickedKg * C.harvest.yellowFrac;             // 可溶黄汁
    const water0 = pickedKg * C.harvest.waterFrac;               // 水分
    const tissue = pickedKg - potential - yellow0 - water0;      // 花渣杂质

    /* ---------- 2. 捣 ---------- */
    const release = releaseAt(p.grindLevel, p.poundCycles);
    const pigment0 = potential * release;                        // 已释出的色素
    const bound = potential - pigment0;                           // 仍包在花组织里的

    /* ---------- 3. 淘 ---------- */
    const washN = Math.max(0, Math.round(num(p.washTimes)));
    const wf = washFactors(p.washStrength, p.grindLevel);
    const yellowW = yellow0 * Math.pow(wf.yellow, washN);
    const pigmentW = pigment0 * Math.pow(wf.pigment, washN);
    const waterW = water0 * Math.pow(wf.water, washN);

    /* ---------- 4. 绞 ---------- */
    const squeezeMin = Math.max(0, num(p.squeezeMin));
    const squeezeStrength = Math.max(0, num(p.squeezeStrength));
    const te = squeezeMin * squeezeStrength;
    const residual = Math.exp(-te / C.squeeze.tauMin);
    const fineRatio = Math.max(0, num(p.grindLevel) / C.pound.grindOpt - 1);
    const squeezeLoss = clamp(
      C.squeeze.pigmentLoss * (1 - residual) * (1 + C.squeeze.fineFactor * fineRatio),
      0, 0.95,
    );
    const yellowS = yellowW * (C.squeeze.boundYellow + (1 - C.squeeze.boundYellow) * residual);
    const pigmentS = pigmentW * (1 - squeezeLoss);
    const waterS = waterW * residual;

    /* ---------- 5. 覆（青蒿覆一宿） ---------- */
    const cover = coverStateAt(p.coverHours, p.coverTemp);
    const pigmentC = pigmentS * (1 - cover.degradation);
    const waterC = waterS * Math.exp(-C.cover.evapPerH * Math.max(0, num(p.coverHours)));

    /* ---------- 6. 捏饼与阴干 ---------- */
    const dry = dryStateAt(p.dryDays, p.cakeThick, p.dryTemp);
    const mold = clamp((dry.center - C.dry.wetThreshold) / 0.6, 0, 1);
    const dryOk = 1 - C.dry.moldPenalty * mold;
    const dryLoss = 1 - Math.exp(-Math.max(0, num(p.dryDays)) / C.dry.pigmentTauDays);
    const pigmentFinal = pigmentC * (1 - dryLoss);
    const waterFinal = waterC * dry.center;
    const solidsFinal = tissue + bound;                          // 花渣 + 仍包着的色素
    const cakeMass = pigmentFinal + yellowS + solidsFinal + waterFinal;

    // 去黄率与色素留存（相对最初与潜在值）
    const yellowLeft = yellow0 > 1e-12 ? yellowS / yellow0 : 0;
    const pigmentLeft = potential > 1e-12 ? pigmentS / potential : 0;
    const washYield = clamp(1 - yellowLeft, 0, 1);

    // 饼色强度：色素留存 × 去黄 × 转化 × 干燥完好
    const cakePotency = potential > 1e-12
      ? (pigmentFinal / potential) * washYield * cover.conversion * dryOk
      : 0;
    const potencyNorm = clamp(cakePotency / C.dye.referencePotency, 0, 1);

    /* ---------- 7. 染 ---------- */
    const bathTarget = Math.max(0, num(p.bathConc));
    const pigmentG = pigmentFinal * 1000;
    const bathConc = bathTarget > 0
      ? Math.min(bathTarget, pigmentG / C.production.bathL)
      : 0;
    const fresh = !!p.freshFlower;
    const mordant = !!p.mordant;

    // 鲜红花直接染：缸里没有饼，色素 hardly 溶出（原文「不然全无色」）
    const fC = bathConc / (bathConc + C.dye.concHalf);
    const fT = 1 - Math.exp(-C.dye.dipMin / C.dye.timeTauMin);
    let k = C.dye.affinity * fC * fT * (mordant ? C.dye.mordantAffinity : 1);
    if (fresh) k *= 0.12;                                   // E：鲜花汁几乎不上色
    k = clamp(k, 0, 0.999);
    const dips = Math.max(1, Math.round(num(p.dips)));
    const uptake = 1 - Math.pow(1 - k, dips);
    const uptakePrev = 1 - Math.pow(1 - k, Math.max(0, dips - 1));
    const fixation = mordant ? C.dye.fixationOn : C.dye.fixationOff;
    const freshFactor = fresh ? C.dye.freshFactor : 1;
    const colorDepth = uptake * fixation * potencyNorm * freshFactor;
    const marginal = (uptake - uptakePrev) * fixation * potencyNorm * freshFactor;

    // 产能
    const dyePerCloth = uptake * fixation
      * C.production.clothAreaM2 * C.production.dyeCapacityGPerM2 * freshFactor;
    const nDye = dyePerCloth > 1e-9 ? pigmentG / dyePerCloth : 0;
    const perClothMin = dips * C.dye.dipMin + C.production.handlingMin;
    const nVat = perClothMin > 1e-9 ? (C.production.workHours * 60) / perClothMin : 0;
    const clothPerDay = Math.min(nDye, nVat);

    // 工时
    const laborH = C.production.baseLaborH
      + washN * C.production.washLaborH
      + te * C.production.squeezeLaborH
      + Math.max(0, num(p.coverHours)) * C.production.coverLaborH
      + Math.max(0, num(p.dryDays)) * C.production.dryLaborH
      + C.production.moldLaborH;

    return {
      C, p, pick, flowerKg, pickedKg, potential, yellow0, water0, tissue,
      release, pigment0, bound, washN, wf, yellowW, pigmentW, waterW,
      te, residual, squeezeLoss, yellowS, pigmentS, waterS,
      cover, pigmentC, waterC, dry, mold, dryOk, dryLoss,
      pigmentFinal, waterFinal, solidsFinal, cakeMass,
      yellowLeft, pigmentLeft, washYield, cakePotency, potencyNorm,
      bathTarget, bathConc, pigmentG, fresh, mordant, k, dips,
      uptake, uptakePrev, fixation, freshFactor, colorDepth, marginal,
      dyePerCloth, nDye, nVat, perClothMin, clothPerDay, laborH,
      visualPeriod: this._visualPeriod(),
    };
  }

  derive() {
    const c = this._core();
    const {
      C, p, pick, pickedKg, release, yellowLeft, pigmentLeft, washYield,
      residual, squeezeLoss, cover, dry, dryOk, cakeMass, pigmentFinal,
      yellowS, waterFinal, cakePotency, bathConc, uptake, fixation,
      colorDepth, marginal, clothPerDay, laborH, nDye, nVat, k,
    } = c;

    let status = 'ok';
    let statusLevel = 'ok';
    let bottleneck = -1;
    let statusText = '';
    let chainNote = '';

    if (c.flowerKg <= 0) {
      status = 'noflower';
      statusLevel = 'idle';
      bottleneck = 0;
      statusText = '没有红花：花圃里一朵花也没有，后面的工序全都空转。';
      chainNote = '瓶颈在<b>花</b>：连原料都没有，捣、淘、绞、覆、饼、染都无从谈起。';
    } else if (pick.quality < C.warn.qualityMin) {
      status = 'pick';
      statusLevel = 'warn';
      bottleneck = 0;
      statusText = `采不得：${c.p.pickHour} 时采的，采收质量只有 ${(pick.quality * 100).toFixed(1)}%，当日只摘到 ${pickedKg.toFixed(1)} kg。原文：「若日高露旰，其花即已结闭成实，不可采矣。」`;
      chainNote = '瓶颈在<b>花</b>：不是花少，是时辰不对。露干了、花闭合结成实，就摘不动了；采收质量随时辰陡降，不是线性下降。';
    } else if (pick.dew < C.warn.dewMin) {
      status = 'dew';
      statusLevel = 'warn';
      bottleneck = 0;
      statusText = `非带露采：${c.p.pickHour} 时露水只剩 ${(pick.dew * 100).toFixed(1)}%。原文要「必侵晨带露摘取」。`;
      chainNote = '瓶颈在<b>花</b>：原文的两个条件是「侵晨」与「带露」，露干之后质量还会继续往下滑。';
    } else if (release < C.warn.releaseMin) {
      status = 'grind';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `捣不熟：破碎度 ${c.p.grindLevel}%、捣 ${c.p.poundCycles} 遍，色素只释出 ${(release * 100).toFixed(1)}%（低于 ${(C.warn.releaseMin * 100).toFixed(0)}%）。太粗出不来，太细则白费。`;
      chainNote = '瓶颈在<b>捣</b>：破碎度是单峰的（E）。捣完第二遍还有增益，第三遍几乎没有。';
    } else if (yellowLeft > C.warn.yellowMax) {
      status = 'yellow';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `黄汁未净：淘洗 ${c.washN} 次后仍残留 ${(yellowLeft * 100).toFixed(1)}%（需低于 ${(C.warn.yellowMax * 100).toFixed(0)}%）。原文：「黄汁净尽，而真红乃现也。」`;
      chainNote = '瓶颈在<b>淘</b>：原文「以水淘」之后还要「以酸粟或米泔清又淘」——一次水淘不够。';
    } else if (pigmentLeft < C.warn.pigmentMin) {
      status = 'loss';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `色已流失：淘洗 ${c.washN} 次、强度 ${c.p.washStrength}，色素只剩 ${(pigmentLeft * 100).toFixed(1)}%（低于 ${(C.warn.pigmentMin * 100).toFixed(0)}%）。洗过头了。`;
      chainNote = '瓶颈在<b>淘</b>：淘洗这一节是非单调的——黄汁要洗掉，色素也要留着，两头对拉。';
    } else if (residual > C.warn.residualMax) {
      status = 'squeeze';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `绞不干：有效绞压 ${c.te.toFixed(0)} min，残液率还有 ${(residual * 100).toFixed(1)}%（需低于 ${(C.warn.residualMax * 100).toFixed(0)}%）。`;
      chainNote = '瓶颈在<b>绞</b>：原文「布袋绞去黄汁」之后还要「又绞袋去汁」。绞不干，后面就捏不成饼。';
    } else if (cover.conversion < C.warn.conversionMin) {
      status = 'cover';
      statusLevel = 'warn';
      bottleneck = 4;
      statusText = `不显色：覆置 ${c.p.coverHours} h、${c.p.coverTemp} ℃，转化率只有 ${(cover.conversion * 100).toFixed(1)}%。原文「以青蒿覆一宿」——覆不足，颜色发暗。`;
      chainNote = '瓶颈在<b>覆</b>：转化不足则色暗。温度与时长是一对窗口参数，25 ℃ 附近最好。';
    } else if (cover.degradation > C.warn.degradeMax) {
      status = 'degrade';
      statusLevel = 'warn';
      bottleneck = 4;
      statusText = `色已降解：覆置 ${c.p.coverHours} h、${c.p.coverTemp} ℃，降解率 ${(cover.degradation * 100).toFixed(1)}%（超过 ${(C.warn.degradeMax * 100).toFixed(0)}%）。颜色发灰发褐。`;
      chainNote = '瓶颈在<b>覆</b>：覆得太久或太热，素色就降解了。一宿是窗口，不是越长越好。';
    } else if (dry.center > C.warn.centerWetMax) {
      status = 'wet';
      statusLevel = 'warn';
      bottleneck = 5;
      statusText = `饼心未干：饼厚 ${c.p.cakeThick} mm，阴干 ${c.p.dryDays} 天，饼心残水 ${(dry.center * 100).toFixed(1)}%（需低于 ${(C.warn.centerWetMax * 100).toFixed(0)}%），不可收贮。`;
      chainNote = '瓶颈在<b>饼</b>：干燥时间与饼厚平方成正比（E）。原文强调「捏成薄饼」，正是为了干得透。';
    } else if (laborH > C.warn.laborMaxH) {
      status = 'labor';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `人手不够：淘洗 ${c.washN} 次、绞压 ${c.te.toFixed(0)} min、覆 ${c.p.coverHours} h、阴干 ${c.p.dryDays} 天，一天要 ${laborH.toFixed(2)} 工时（上限 ${C.warn.laborMaxH} h）。`;
      chainNote = '瓶颈在<b>淘</b>：洗得越多越干净，也越费工。工序的代价要算进账里。';
    } else if (c.fresh) {
      status = 'fresh';
      statusLevel = 'warn';
      bottleneck = 6;
      statusText = `用鲜花直接染：上染率 ${(uptake * 100).toFixed(1)}%，布面色深只有 ${(colorDepth * 100).toFixed(1)}%。原文：「染纸吉礼用，亦必用制饼，不然全无色。」`;
      chainNote = '瓶颈在<b>染</b>：缸里倒的是鲜花汁，不是饼。这正是原文那句括号里的警告。';
    } else if (bathConc < C.warn.concMin) {
      status = 'dilute';
      statusLevel = 'warn';
      bottleneck = 6;
      statusText = `染液太淡：实配 ${bathConc.toFixed(2)} g/L，色深 ${(colorDepth * 100).toFixed(1)}%。原文「浅深分两加减而成」，可也得先有够浓的染液。`;
      chainNote = '瓶颈在<b>染</b>：浓度上不去，颜色就上不来。';
    } else if (colorDepth < C.warn.colorMin) {
      status = 'light';
      statusLevel = 'warn';
      bottleneck = 6;
      statusText = `染得太浅：上染 ${(uptake * 100).toFixed(1)}%、固色 ${(fixation * 100).toFixed(0)}%，色深 ${(colorDepth * 100).toFixed(1)}%。`;
      chainNote = '瓶颈在<b>染</b>：多浸一次深一点，但增量越来越小。';
    } else if (nVat < C.warn.vatLimitRatio * nDye) {
      status = 'vat';
      statusLevel = 'warn';
      bottleneck = 6;
      statusText = `染缸限产：${c.dips} 次 × ${C.dye.dipMin} min + 整理，一天只周转 ${nVat.toFixed(2)} 匹；饼里的色够染 ${nDye.toFixed(2)} 匹。`;
      chainNote = '瓶颈在<b>染</b>：染缸周转慢，深色与产量是一笔账。';
    } else {
      status = 'ok';
      statusLevel = 'ok';
      bottleneck = -1;
      statusText = `运转正常：${c.p.pickHour} 时带露采 ${pickedKg.toFixed(1)} kg，捣 ${c.p.poundCycles} 遍释色 ${(release * 100).toFixed(1)}%，淘 ${c.washN} 次后残黄 ${(yellowLeft * 100).toFixed(1)}%，绞后残液 ${(residual * 100).toFixed(1)}%，覆 ${c.p.coverHours} h 转化 ${(cover.conversion * 100).toFixed(1)}%，饼色强度 ${(cakePotency * 100).toFixed(1)}%；染液 ${bathConc.toFixed(2)} g/L，色深 ${(colorDepth * 100).toFixed(1)}%，日染布 ${clothPerDay.toFixed(2)} 匹。`;
      chainNote = '花（带露采）→ 捣（捣熟）→ 淘（去黄）→ 绞（去汁）→ 覆（青蒿一宿）→ 饼（捏薄阴干）→ 染（猩红）。' +
        `默认第 ${c.dips} 次浸染只增 ${(marginal * 100).toFixed(2)} 个百分点——深色是有代价的。`;
    }

    return {
      // READOUTS
      dew: pick.dew,
      pickQuality: pick.quality,
      pickedKg,
      release,
      yellowLeft,
      pigmentLeft,
      washYield,
      residualLiquid: residual,
      squeezeLoss,
      conversion: cover.conversion,
      degradation: cover.degradation,
      cakePotency,
      centerWet: dry.center,
      cakeKg: cakeMass,
      pigmentG: pigmentFinal * 1000,
      yellowG: yellowS * 1000,
      waterG: waterFinal * 1000,
      bathConc,
      uptake,
      fixation,
      colorDepth,
      marginal,
      clothPerDay,
      laborH,

      // 诊断量
      status, statusText, statusLevel, bottleneck, chainNote,
      pickHour: num(p.pickHour),
      flowerKg: c.flowerKg,
      grindLevel: num(p.grindLevel),
      poundCycles: Math.round(num(p.poundCycles)),
      washTimes: c.washN,
      washStrength: num(p.washStrength),
      squeezeStrength: num(p.squeezeStrength),
      squeezeMin: c.squeezeMin,
      coverHours: num(p.coverHours),
      coverTemp: num(p.coverTemp),
      cakeThick: num(p.cakeThick),
      dryDays: num(p.dryDays),
      dryTemp: num(p.dryTemp),
      bathTarget: c.bathTarget,
      dips: c.dips,
      mordant: c.mordant,
      freshFlower: c.fresh,
      open: pick.open,
      grindFactor: grindFactorAt(p.grindLevel),
      te: c.te,
      dryTau: dry.tau,
      surfaceWet: dry.surface,
      dryOk,
      solidsG: c.solidsFinal * 1000,
      k,
      nDye, nVat,
      perClothMin: c.perClothMin,
      dyePerCloth: c.dyePerCloth,
      bathL: C.production.bathL,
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
    const tau = 0.5;                       // E：杵跟随目标节奏的一阶时间常数（s）
    const a = 1 - Math.exp(-dt / tau);
    this.omega += (target - this.omega) * a;
    if (this.omega < 0) this.omega = 0;

    this.theta += this.omega * dt;
    if (this.theta >= TAU) this.theta %= TAU;
    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：让杵直接进入稳定的捣动节奏，页面一打开就在动。 */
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
