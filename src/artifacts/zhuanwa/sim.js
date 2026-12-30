/**
 * 砖瓦（陶埏第七）仿真
 *
 * 主线：和泥 → 制坯 → 干燥 → 入窑 → 烧成 → 出窑。
 * 原文给的是土色、模具、装窑量与火力时间；本模型把「手艺人看得见的火候」
 * 改写成一条可计算、可争论的链：
 *
 *  1. 和泥与成型
 *       成型窗口 F(m) 在 18–26% 为 1，低于 12% 或高于 32% 为 0（E）
 *       残余含水率 m_r = m_eq + (m − m_eq)·exp(−t_dry / τ_dry)
 *       τ_dry = 18 h · (厚度/50 mm)^0.6
 *       干燥窗口 D(m_r) 在 1.2–7.0% 为 1，低于 0.5% 或高于 12% 为 0（E）
 *
 *  2. 火与窑温
 *       空气因子 a = 风量/(风量+0.15)，燃烧强度 p = 燃料 × a
 *       最高可达 T_cap = 20 + 2200·p
 *       升温速率 r = 200·p °C/h
 *       烧火时长 t_burn = 24 h × (装窑量/100 钧) × (厚度/50 mm)^0.4
 *          （原文「百钧则火力一昼夜，二百钧则倍时」为 A；24 h 与厚度修正为 C/E）
 *       时间可达 T_time = 20 + r·t_burn
 *       峰值 T_peak = min(目标温度, T_cap, T_time)
 *
 *  3. 烧成与周期
 *       升温 t_h = (T_peak − 20)/r；保温 t_s = max(0, t_burn − t_h)
 *       烧成时间系数 S = 1 − exp(−t_s / τ_fire)，τ_fire = 3.5 h·(厚度/50 mm)^0.5
 *       冷却速率 r_c = 60 °C/h · (50 mm/厚度)^0.35
 *       一窑周期 t = t_burn + (T_peak − 20)/r_c
 *
 *  4. 温度窗口（非单调）
 *       砖：900→1050 上升，1050→1280 下降；瓦：850→1030 上升，1030→1200 下降
 *       W(T) 在窗口中心为 1，两端为 0
 *
 *  5. 窑温均匀性
 *       窑内温差 ΔT = 45 °C × 装窑量/100 钧
 *       容限随厚度减小：tol = 140 °C · (厚度/50 mm)^0.35
 *       均匀系数 U = 1 − loss·smooth(0.5 tol, tol, ΔT)
 *       瓦薄而平，容限更低、损失更大（E）
 *
 *  6. 成品率与产量
 *       Y = F · D · W · S · U
 *       每窑装件 = 装窑量(钧) × 30 斤/钧 × 0.5968 kg/斤 ÷ 单件质量
 *       日出窑 = 每窑装件 · Y · 24/周期
 *       每窑燃料 = 80 kg/h · 燃料 × t_burn
 *
 *  7. 转锈
 *       原文「砖瓦百钧，用水四十石」：用水 = 40 石 × 装窑量/100 钧（A）
 *       转锈开关只改颜色（青灰/砖红），不改成品率（E）。
 *
 * 除注明为 A（原文）、C（换算/今人研究）者外，所有数字均为复原值（E）。
 */
import { CONST } from './data.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const mix3 = (a, b, t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** 砖或瓦的产品参数。tile=true 取瓦。 */
export function productOf(tile) {
  return tile ? CONST.products.tile : CONST.products.brick;
}

/** 成型窗口：泥料含水率 18–26% 为 1。 */
export function formFactor(mixWater) {
  const M = CONST.mix;
  return smooth(M.min, M.optLow, mixWater) *
    (1 - smooth(M.optHigh, M.max, mixWater));
}

/** 干燥窗口：残余含水率 1.2–7.0% 为 1。 */
export function dryFactor(residual, tile = false) {
  const D = CONST.dry;
  return smooth(D.low, D.optLow, residual) *
    (1 - smooth(D.optHigh, D.high, residual));
}

/** 温度窗口：窗口中心为 1，两端为 0。 */
export function temperatureFactor(T, tile = false) {
  const P = productOf(tile);
  if (T <= P.floorT || T >= P.overT) return 0;
  if (T <= P.optT) {
    return Math.pow((T - P.floorT) / (P.optT - P.floorT), 1.5);
  }
  return 1 - Math.pow((T - P.optT) / (P.overT - P.optT), 1.5);
}

/** 干燥时间常数（h）：厚砖干得慢。 */
export function dryTauOf(tile = false) {
  const D = CONST.dry;
  return D.tauRef * Math.pow(productOf(tile).thick / D.refThick, D.thickExp);
}

/** 给定泥料含水率与晾坯时间，算出入窑前的残余含水率（%）。 */
export function residualMoistureOf(mixWater, dryHours, tile = false) {
  const D = CONST.dry;
  const tau = dryTauOf(tile);
  return D.eq + Math.max(0, mixWater - D.eq) * Math.exp(-Math.max(0, dryHours) / tau);
}

/** 原文「百钧一昼夜」的烧火时长（h，含厚度修正）。 */
export function burnHoursOf(chargeJun, tile = false) {
  const F = CONST.fire;
  return F.hoursPer100Jun * (chargeJun / CONST.load.refJun) *
    Math.pow(productOf(tile).thick / F.refThick, F.thickExp);
}

/** 烧成时间常数（h）：薄瓦更快达到烧成。 */
export function fireTauOf(tile = false) {
  const F = CONST.fire;
  return F.tauRef * Math.pow(productOf(tile).thick / F.refThick, F.tauThickExp);
}

/** 冷却速率（°C/h）：薄瓦冷得快。 */
export function coolRateOf(tile = false) {
  const C = CONST.cool;
  return C.rateRef * Math.pow(C.refThick / productOf(tile).thick, C.thickExp);
}

/** 窑内温差（°C），随装窑量线性增大。 */
export function temperatureSpreadOf(chargeJun) {
  return CONST.kiln.spreadBase * (chargeJun / CONST.load.refJun);
}

/** 瓦/砖对窑内温差的容限（°C）。 */
export function spreadToleranceOf(tile = false) {
  const K = CONST.kiln;
  return K.spreadTolRef *
    Math.pow(productOf(tile).thick / CONST.fire.refThick, K.spreadTolThickExp);
}

/** 窑温均匀系数：温差超过容限就下降；瓦的容限更低、损失更大。 */
export function uniformityFactor(spread, tile = false) {
  const K = CONST.kiln;
  const tol = spreadToleranceOf(tile);
  const loss = K.spreadLossRef *
    Math.pow(CONST.fire.refThick / productOf(tile).thick, K.spreadLossThickExp);
  return 1 - loss * smooth(0.5 * tol, tol, spread);
}

/** 每窑装件数：装窑量(钧) × 17.904 kg/钧 ÷ 单件质量。 */
export function capacityOf(chargeJun, tile = false) {
  const P = productOf(tile);
  return Math.max(0, Math.round(
    chargeJun * CONST.jun.jinPerJun * CONST.jun.kgPerJin / P.massKg,
  ));
}

/** 出窑颜色（E，定性）：未烧的土色 → 烧结后的砖红/青灰；欠火更浅，过火更暗。 */
export function wareSwatch(peakT, tile = false, quench = true) {
  const P = productOf(tile);
  const raw = tile ? [0.80, 0.72, 0.58] : [0.77, 0.69, 0.54];
  const fired = tile
    ? (quench ? [0.43, 0.47, 0.48] : [0.72, 0.46, 0.32])
    : (quench ? [0.39, 0.43, 0.45] : [0.70, 0.38, 0.25]);
  const under = [0.82, 0.69, 0.48];
  const over = [0.27, 0.20, 0.16];

  const matured = smooth(650, 1000, peakT);
  let col = mix3(raw, fired, matured);
  if (peakT < P.optT) {
    const k = smooth(P.floorT, P.optT, peakT);
    col = mix3(under, col, k);
  } else {
    const k = smooth(P.optT, P.overT, peakT);
    col = mix3(col, over, k * 0.85);
  }
  return { r: col[0], g: col[1], b: col[2] };
}

export class ZhuanwaSim {
  constructor(params = {}) {
    this.p = {
      tile: 0,
      mixWater: CONST.mix.def,
      dryHours: CONST.dry.defHours,
      charge: CONST.load.defJun,
      fuel: 80,
      air: 70,
      targetT: CONST.products.brick.optT,
      fire: 1,
      quench: 1,
      ...params,
    };
    this.theta = 0;
    this.omega = 0;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
    this.batchCount = 0;
  }

  set(key, value) { this.p[key] = value; }

  /** 核心计算：不依赖动画相位，供 derive 与 step 共用。 */
  _core() {
    const p = this.p, C = CONST;
    const tile = !!p.tile;
    const prod = productOf(tile);
    const mixWater = Number(p.mixWater);
    const dryHours = Math.max(0, Number(p.dryHours));
    const charge = Math.max(0, Number(p.charge));
    const fuelFrac = clamp(Number(p.fuel), 0, 100) / 100;
    const airFrac = clamp(Number(p.air), 0, 100) / 100;
    const airFactor = airFrac > 0 ? airFrac / (airFrac + C.heat.airHalf) : 0;
    const heatPower = fuelFrac * airFactor;
    const combustionOn = !!p.fire && heatPower > 1e-6;

    const targetT = Number(p.targetT);
    const Tcap = C.ambientT + C.heat.tScale * heatPower;
    const heatRate = combustionOn ? C.heat.rateBase * heatPower : 0;

    const residual = residualMoistureOf(mixWater, dryHours, tile);
    const dryTau = dryTauOf(tile);
    const formF = formFactor(mixWater);
    const dryF = dryFactor(residual, tile);

    const spread = temperatureSpreadOf(charge);
    const spreadTol = spreadToleranceOf(tile);
    const uniformF = uniformityFactor(spread, tile);

    const burnHoursPlanned = burnHoursOf(charge, tile);
    const burnHours = combustionOn ? burnHoursPlanned : 0;
    const timeCap = combustionOn && heatRate > 0
      ? C.ambientT + heatRate * burnHours
      : C.ambientT;
    const peakT = combustionOn
      ? Math.min(targetT, Tcap, timeCap)
      : C.ambientT;
    const heatUpH = combustionOn && heatRate > 0
      ? Math.max(0, (peakT - C.ambientT) / heatRate)
      : 0;
    const soakH = combustionOn ? Math.max(0, burnHours - heatUpH) : 0;

    const fireTau = fireTauOf(tile);
    const soakF = combustionOn ? 1 - Math.exp(-soakH / fireTau) : 0;
    const tempF = temperatureFactor(peakT, tile);

    const coolRate = coolRateOf(tile);
    const coolH = combustionOn
      ? Math.max(0, (peakT - C.ambientT) / coolRate)
      : 0;
    const cycleH = combustionOn ? burnHours + coolH : 0;
    const batchesPerDay = cycleH > 0 ? 24 / cycleH : 0;

    const capacity = capacityOf(charge, tile);
    const quality = formF * dryF * tempF * soakF * uniformF;
    const yieldRate = combustionOn ? quality : 0;
    const piecesPerDay = capacity * yieldRate * batchesPerDay;
    const piecesPerMonth = piecesPerDay * 30;

    const fuelPerCycle = combustionOn
      ? C.fuel.kgPerHour * fuelFrac * burnHours
      : 0;
    const fuelPerDay = fuelPerCycle * batchesPerDay;
    const fuelPer1000 = piecesPerDay > 1e-9
      ? (fuelPerDay * 1000) / piecesPerDay
      : 0;
    const quenchWater = p.quench
      ? C.quench.waterShiPer100Jun * (charge / C.load.refJun)
      : 0;

    const visualPeriod = cycleH > 0
      ? cycleH / C.visual.hoursPerSecond
      : 20;

    return {
      p, C, tile, prod, mixWater, dryHours, charge, fuelFrac, airFrac,
      airFactor, heatPower, combustionOn, targetT, Tcap, heatRate,
      residual, dryTau, formF, dryF, spread, spreadTol, uniformF,
      burnHoursPlanned, burnHours, timeCap, peakT, heatUpH, soakH,
      fireTau, soakF, tempF, coolRate, coolH, cycleH, batchesPerDay,
      capacity, quality, yieldRate, piecesPerDay, piecesPerMonth,
      fuelPerCycle, fuelPerDay, fuelPer1000, quenchWater, visualPeriod,
    };
  }

  /** 当前相位的窑温：升温段线性升，保温段恒定，冷却段线性降。 */
  _kilnTempAt(c, phase) {
    if (!c.combustionOn || c.cycleH <= 0) return CONST.ambientT;
    const fH = c.heatUpH / c.cycleH;
    const fS = c.soakH / c.cycleH;
    if (phase < fH) {
      const f = fH > 1e-9 ? phase / fH : 1;
      return CONST.ambientT + (c.peakT - CONST.ambientT) * f;
    }
    if (phase < fH + fS) return c.peakT;
    const fC = 1 - fH - fS;
    if (fC <= 1e-9) return CONST.ambientT;
    return CONST.ambientT +
      (c.peakT - CONST.ambientT) * (1 - (phase - fH - fS) / fC);
  }

  derive() {
    const c = this._core();
    const q = CONST.quality;
    const phase = ((this.theta % TAU) + TAU) % TAU / TAU;
    const kilnTemp = this._kilnTempAt(c, phase);
    const fH = c.cycleH > 0 ? c.heatUpH / c.cycleH : 1;
    const fS = c.cycleH > 0 ? c.soakH / c.cycleH : 0;
    let phaseName = 'idle';
    if (c.combustionOn) {
      phaseName = phase < fH ? 'heating' : (phase < fH + fS ? 'soak' : 'cooling');
    }

    let status = 'ok';
    let statusLevel = 'ok';
    let bottleneck = 3;                 // 默认：窑的周转是限产环
    let statusText = '';
    let chainNote = '';

    if (!c.p.fire) {
      status = 'idle';
      statusLevel = 'idle';
      bottleneck = 3;
      statusText = `停火：窑里没有新的燃料，温度回落到 ${kilnTemp.toFixed(0)}°C，这一窑不出成品。原文「燃薪举火，或一昼夜，或二昼夜」。`;
      chainNote = '瓶颈在<b>窑</b>：不举火，泥坯还是泥坯。';
    } else if (!c.combustionOn) {
      status = 'stalled';
      statusLevel = 'idle';
      bottleneck = 3;
      statusText = `烧不起来：燃料 ${Math.round(c.p.fuel)}% × 风量 ${Math.round(c.p.air)}%，燃烧强度为 0，最高只能到 ${CONST.ambientT}°C。`;
      chainNote = '瓶颈在<b>窑</b>：柴与风缺一项，燃烧强度为 0。';
    } else if (c.formF < q.warnForm) {
      status = 'badmix';
      statusLevel = 'warn';
      bottleneck = 0;
      const tooDry = c.mixWater < CONST.mix.optLow;
      statusText = tooDry
        ? `泥太干：泥料含水率 ${c.mixWater}% 低于成型窗口 ${CONST.mix.optLow}–${CONST.mix.optHigh}%，泥粘不拢、坯易散；成型窗口 ${(c.formF * 100).toFixed(0)}%。`
        : `泥太湿：泥料含水率 ${c.mixWater}% 高于成型窗口 ${CONST.mix.optLow}–${CONST.mix.optHigh}%，粘模、收缩大；成型窗口 ${(c.formF * 100).toFixed(0)}%。`;
      chainNote = '瓶颈在<b>泥</b>：泥料含水率有成型窗口，太干粘不拢，太湿粘模、收缩大。';
    } else if (c.dryF < q.warnDry) {
      const wet = c.residual > CONST.dry.optHigh;
      status = wet ? 'underdry' : 'overdry';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = wet
        ? `干燥不足：入窑含水率 ${c.residual.toFixed(2)}%，高于窗口上沿 ${CONST.dry.optHigh}%；入窑后水汽在坯内汽化，容易爆裂。`
        : `过干：入窑含水率 ${c.residual.toFixed(2)}%，低于窗口下沿 ${CONST.dry.optLow}%；坯体发脆、易掉角，入窑与搬运都可能开裂。`;
      chainNote = wet
        ? '瓶颈在<b>干</b>：坯里还带着水，入窑后水汽在坯内汽化，容易爆裂。原文只说「干燥之后」，没给含水率数字。'
        : '瓶颈在<b>干</b>：晾得太久，坯体发脆掉角——干也有上限。';
    } else if (c.targetT > c.Tcap + q.reachTolerance) {
      status = 'lowfire';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `火候不够：目标 ${c.targetT.toFixed(0)}°C，这个燃料/风量最多烧到 ${c.Tcap.toFixed(0)}°C，最高窑温只有 ${c.peakT.toFixed(0)}°C；成品率 ${(c.yieldRate * 100).toFixed(1)}%。`;
      chainNote = '瓶颈在<b>窑</b>：燃料 × 风量决定能到达的温度；目标高于这个上限。';
    } else if (c.targetT > c.timeCap + q.reachTolerance) {
      status = 'shortfire';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `烧火时间不够：按装窑量给的火力只有 ${c.burnHours.toFixed(1)} h，只能升到 ${c.peakT.toFixed(0)}°C，没到目标 ${c.targetT.toFixed(0)}°C。原文「视窑中多少为熄火久暂」。`;
      chainNote = '瓶颈在<b>窑</b>：原文「视窑中多少为熄火久暂」——装窑量决定火力时间；时间到了还没升到目标。';
    } else if (c.tempF < q.warnTemp) {
      const under = c.peakT < c.prod.optT;
      status = under ? 'underfire' : 'overfire';
      statusLevel = 'warn';
      bottleneck = 3;
      if (under) {
        statusText = `欠火：最高窑温 ${c.peakT.toFixed(0)}°C，低于最佳 ${c.prod.optT}°C；温度窗口 ${(c.tempF * 100).toFixed(0)}%，成品率 ${(c.yieldRate * 100).toFixed(1)}%。原文说这叫「嫩火砖」——本色杂现，经霜冒雪就散。`;
        chainNote = '瓶颈在<b>窑</b>：温度低于窗口，坯体没有烧结，原文叫「嫩火砖」。';
      } else {
        statusText = `过火：最高窑温 ${c.peakT.toFixed(0)}°C，高于最佳 ${c.prod.optT}°C；温度窗口 ${(c.tempF * 100).toFixed(0)}%，成品率 ${(c.yieldRate * 100).toFixed(1)}%。砖面开裂、缩小拆裂；瓦更薄，更怕过火。`;
        chainNote = '瓶颈在<b>窑</b>：温度高于窗口，砖面开裂、缩小拆裂；瓦更薄，更怕过火。';
      }
    } else if (c.soakF < q.warnSoak) {
      status = 'soakshort';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `烧成时间不足：最高温度到了，但保温只有 ${c.soakH.toFixed(1)} h，烧成时间系数 ${(c.soakF * 100).toFixed(0)}%；装窑量与厚度决定烧成时间。`;
      chainNote = '瓶颈在<b>窑</b>：温度到了，时间不够；原文「百钧则火力一昼夜」就是烧成时间随装窑量走。';
    } else if (c.uniformF < q.warnUniform) {
      status = 'uneven';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `窑温不匀：窑内温差约 ${c.spread.toFixed(0)}°C，超过${c.tile ? '瓦' : '砖'}的容限 ${c.spreadTol.toFixed(0)}°C，均匀系数 ${(c.uniformF * 100).toFixed(0)}%；瓦薄而平，最怕这一点。`;
      chainNote = '瓶颈在<b>窑</b>：窑内温差太大。砖厚尚可忍，瓦薄而平，温度一不匀就翘曲/开裂。';
    } else {
      status = 'ok';
      statusLevel = 'ok';
      bottleneck = 3;
      statusText = `链通：${c.prod.label} ${c.prod.thick} mm，装 ${c.charge} 钧，烧火 ${c.burnHours.toFixed(1)} h，保温 ${c.soakH.toFixed(1)} h，最高 ${c.peakT.toFixed(0)}°C；成品率 ${(c.yieldRate * 100).toFixed(1)}%，一窑 ${c.cycleH.toFixed(1)} h，日出窑 ${c.piecesPerDay.toFixed(0)} 件。`;
      chainNote = `链的五环都通；限产的是<b>窑</b>的周转：一窑 ${c.cycleH.toFixed(1)} h（烧火 ${c.burnHours.toFixed(1)} + 冷却 ${c.coolH.toFixed(1)}），日烧 ${c.batchesPerDay.toFixed(2)} 窑。原文「视窑中多少为熄火久暂」——装得越多，烧得越久。`;
    }

    return {
      // READOUTS 的全部 id
      kilnTemp,
      peakT: c.peakT,
      burnHours: c.burnHours,
      soakHours: c.soakH,
      residualMoisture: c.residual,
      formFactor: c.formF,
      dryFactor: c.dryF,
      tempFactor: c.tempF,
      soakFactor: c.soakF,
      uniformFactor: c.uniformF,
      temperatureSpread: c.spread,
      yieldRate: c.yieldRate,
      chargePieces: c.capacity,
      cycleHours: c.cycleH,
      batchesPerDay: c.batchesPerDay,
      piecesPerDay: c.piecesPerDay,
      piecesPerMonth: c.piecesPerMonth,
      fuelPerCycle: c.fuelPerCycle,
      fuelPerDay: c.fuelPerDay,
      quenchWater: c.quenchWater,
      // 诊断量
      status,
      statusText,
      statusLevel,
      bottleneck,
      chainNote,
      phase,
      phaseName,
      tile: c.tile,
      productLabel: c.prod.label,
      thick: c.prod.thick,
      charge: c.charge,
      mixWater: c.mixWater,
      dryHours: c.dryHours,
      targetT: c.targetT,
      Tcap: c.Tcap,
      timeCap: c.timeCap,
      combustionOn: c.combustionOn,
      heatPower: c.heatPower,
      airFactor: c.airFactor,
      heatRate: c.heatRate,
      coolRate: c.coolRate,
      heatUpH: c.heatUpH,
      coolH: c.coolH,
      fireTau: c.fireTau,
      dryTau: c.dryTau,
      spreadTol: c.spreadTol,
      quench: !!c.p.quench,
      fuelFrac: c.fuelFrac,
      visualPeriod: c.visualPeriod,
      capacity: c.capacity,
      quality: c.quality,
      fuelPer1000: c.fuelPer1000,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    const c = this._core();
    this.omega = TAU / c.visualPeriod;
    this.theta += this.omega * dt;
    if (this.theta >= TAU) {
      const n = Math.floor(this.theta / TAU);
      this.batchCount += n;
      this.theta -= n * TAU;
    }
    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：把动画推进一段，页面一打开就有火可见。 */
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
