/**
 * 窑（陶埏）仿真
 *
 * 陶与瓷的核心是「温度 + 气氛 + 时间」。本模型把《天工开物·陶埏第七》里
 * 靠火色、试样、时辰判断的经验，改写成一条可计算、可争论的链：
 *
 *   土 → 坯 → 窑 → 火 → 瓷
 *
 * 1. 燃料 × 风量
 *      空气因子 a = 风量 / (风量 + 0.15)                    （0–1）
 *      燃烧强度 p = 燃料 × a
 *      升温速率 r = 300 °C/h · p
 *      最高可达 Tcap = 20 + 1980 · p
 *      窑的实际最高温 Tpeak = min(目标温度, Tcap)
 *
 * 2. 一窑周期
 *      升温 t_h = (Tpeak − 20) / r
 *      保温 t_s = 保温时间
 *      冷却 t_c = (Tpeak − 20) / [90 · (8/厚度)^0.35]
 *      周期 t = t_h + t_s + t_c
 *      日烧窑数 = 24 / t
 *
 * 3. 成品率（非单调）
 *      温度窗口 W(T)：800 → 1280 上升，1280 → 1480 下降，1280 为 1
 *      保温系数 S = 1 − exp(−t_s / 1.2)
 *      安全升温速率 r_safe = 500 · (8/厚度) °C/h
 *      急火系数 K = exp(−1.2 · max(0, r/r_safe − 1))
 *      成品率 Y = W · S · K
 *
 * 4. 产量与燃料
 *      装器数 C = round(120 · (8/厚度)^0.5)
 *      日出窑 = C · Y · 日烧窑数
 *      每窑燃料 = 35 kg/h · 燃料 × (t_h + t_s)
 *      日耗燃料 = 每窑燃料 × 日烧窑数
 *
 * 5. 釉色与窑变（定性，E）
 *      釉色 = glazeSwatch(温度, 还原/氧化)
 *      还原偏青绿，氧化偏米白；过火向暗褐/铁褐偏移。
 *      同一窑里温度与气氛的微小差异 → 外观差异，这就是「窑变」可解释的一面。
 *
 * 6. 演示
 *      theta 驱动一窑的相位（升温 → 保温 → 冷却）。演示把窑时压缩：
 *      1 秒 = 0.12 窑时（仅影响动画，所有读数仍按真实小时计算）。
 *
 * 除原文直接给出的工序、火候判断与相对数量（A）外，以上数字均为复原值（E）。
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

/** 温度窗口：低于最佳温度是生烧，高于最佳温度是过火，峰值在 1280°C。 */
export function temperatureFactor(T) {
  const C = CONST.target;
  if (T <= C.floorT || T >= C.overT) return 0;
  if (T <= C.optT) {
    const t = (T - C.floorT) / (C.optT - C.floorT);
    return Math.pow(t, 1.5);
  }
  const t = (T - C.optT) / (C.overT - C.optT);
  return 1 - Math.pow(t, 1.5);
}

/* 釉色色板（E，定性）：还原偏青绿，氧化偏米白；高温向暗褐/铁褐走。 */
const RAW_CLAY = [0.70, 0.61, 0.48];
const GLAZE = {
  reduce: { under: [0.50, 0.55, 0.43], mature: [0.43, 0.63, 0.52], over: [0.28, 0.31, 0.24] },
  oxidize: { under: [0.80, 0.72, 0.55], mature: [0.93, 0.88, 0.73], over: [0.61, 0.39, 0.26] },
};

/**
 * 釉色：返回 {r,g,b}，各分量 0–1（sRGB）。
 * T 为当前温度 °C；reducing=true 为还原焰，false 为氧化焰。
 */
export function glazeSwatch(T, reducing) {
  const color = reducing ? GLAZE.reduce : GLAZE.oxidize;
  const fired = smooth(700, 1100, T);       // 釉开始熔融、由土色转为釉色
  const mature = smooth(950, 1280, T);      // 成熟釉色
  let col = mix3(color.under, color.mature, mature);
  col = mix3(RAW_CLAY, col, fired);
  const over = smooth(1280, 1480, T);       // 过火
  col = mix3(col, color.over, over * 0.85);
  return { r: col[0], g: col[1], b: col[2] };
}

/** 两个釉色的 RGB 欧氏距离（0–√3），用于「釉色色差 / 窑变」。 */
export function colorDistance(a, b) {
  const dr = a.r - b.r, dg = a.g - b.g, db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

export class YaoSim {
  constructor(params = {}) {
    this.p = {
      targetT: CONST.target.defaultT,
      air: 70,
      fuel: 80,
      soak: 3,
      thick: 8,
      atmosphere: 1,   // 1 = 还原焰，0 = 氧化焰
      fire: 1,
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
    const C = CONST, p = this.p;
    const airFrac = clamp(Number(p.air), 0, 100) / 100;
    const fuelFrac = clamp(Number(p.fuel), 0, 100) / 100;
    const airFactor = airFrac > 0 ? airFrac / (airFrac + C.heat.airHalf) : 0;
    const heatPower = fuelFrac * airFactor;
    const combustionOn = !!p.fire && heatPower > 1e-6;

    const targetT = Number(p.targetT);
    const Tcap = C.ambientT + C.heat.tScale * heatPower;
    const peakT = combustionOn ? Math.min(targetT, Tcap) : C.ambientT;
    const heatRate = combustionOn ? C.heat.rateBase * heatPower : 0;
    const heatUpH = combustionOn && heatRate > 0
      ? Math.max(0, (peakT - C.ambientT) / heatRate)
      : 0;

    const thick = Math.max(1, Number(p.thick) || 1);
    const soakH = combustionOn ? Math.max(0, Number(p.soak) || 0) : 0;
    const coolRate = C.cool.rateBase *
      Math.pow(C.cool.thickRef / thick, C.cool.thickExponent);
    const coolH = combustionOn && peakT > C.ambientT
      ? (peakT - C.ambientT) / coolRate
      : 0;
    const cycleH = combustionOn ? heatUpH + soakH + coolH : 0;
    const batchesPerDay = cycleH > 0 ? 24 / cycleH : 0;
    const visualPeriod = cycleH > 0
      ? cycleH / C.visual.hoursPerSecond
      : 20;

    const tempFactor = temperatureFactor(peakT);
    const soakFactor = combustionOn
      ? 1 - Math.exp(-Math.max(0, Number(p.soak) || 0) / C.soak.tau)
      : 0;
    const safeRate = C.heat.safeRateBase * (C.heat.safeThickRef / thick);
    const crackFactor = combustionOn
      ? (heatRate > safeRate
        ? Math.exp(-C.crack.exponent * (heatRate / safeRate - 1))
        : 1)
      : 0;
    const yieldRate = combustionOn ? tempFactor * soakFactor * crackFactor : 0;

    const charge = Math.max(1, Math.round(
      C.kiln.capacity * Math.pow(C.kiln.refThick / thick, C.kiln.chargeExponent),
    ));
    const goodPerCycle = charge * yieldRate;
    const piecesPerDay = goodPerCycle * batchesPerDay;
    const piecesPerMonth = piecesPerDay * 30;
    const fuelPerCycle = combustionOn
      ? C.fuel.kgPerHour * fuelFrac * (heatUpH + soakH)
      : 0;
    const fuelPerDay = fuelPerCycle * batchesPerDay;
    const fuelPer1000 = piecesPerDay > 1e-9
      ? (fuelPerDay * 1000) / piecesPerDay
      : 0;

    return {
      C, p, airFrac, fuelFrac, airFactor, heatPower, combustionOn,
      targetT, Tcap, peakT, heatRate, heatUpH, soakH, coolRate, coolH,
      cycleH, batchesPerDay, visualPeriod,
      thick, tempFactor, soakFactor, safeRate, crackFactor, yieldRate,
      charge, goodPerCycle, piecesPerDay, piecesPerMonth,
      fuelPerCycle, fuelPerDay, fuelPer1000,
    };
  }

  /** 当前相位的窑温：升温段线性升，保温段恒定，冷却段线性降。 */
  _kilnTempAt(c, phase) {
    if (!c.combustionOn || c.cycleH <= 0) return CONST.ambientT;
    const fH = c.heatUpH / c.cycleH;
    const fS = c.soakH / c.cycleH;
    if (phase < fH) {
      return CONST.ambientT + (c.peakT - CONST.ambientT) * (phase / fH);
    }
    if (phase < fH + fS) return c.peakT;
    const fC = 1 - fH - fS;
    if (fC <= 1e-9) return CONST.ambientT;
    const v = (phase - fH - fS) / fC;
    return CONST.ambientT + (c.peakT - CONST.ambientT) * (1 - v);
  }

  derive() {
    const c = this._core();
    const { C, p } = c;
    const phase = ((this.theta % TAU) + TAU) % TAU / TAU;
    const kilnTemp = this._kilnTempAt(c, phase);
    const fH = c.cycleH > 0 ? c.heatUpH / c.cycleH : 1;
    const fS = c.cycleH > 0 ? c.soakH / c.cycleH : 0;
    let phaseName = 'idle';
    if (c.combustionOn) {
      phaseName = phase < fH ? 'heating' : (phase < fH + fS ? 'soak' : 'cooling');
    }

    const reducing = !!p.atmosphere;
    const peakSwatch = glazeSwatch(c.peakT, reducing);
    const altSwatch = glazeSwatch(c.peakT, !reducing);
    const glazeShift = colorDistance(peakSwatch, altSwatch);
    const currentSwatch = glazeSwatch(kilnTemp, reducing);

    let status = 'ok';
    let statusLevel = 'ok';
    let bottleneck = 2;          // 默认：周转（窑）是限产环
    let statusText = '';
    let chainNote = '';

    if (!p.fire) {
      status = 'idle';
      statusLevel = 'idle';
      bottleneck = 3;
      statusText = `停火：窑里没有新柴，温度回落到 ${kilnTemp.toFixed(0)}°C，这一窑不出成品。坯还在窑里，举火才能烧成。`;
      chainNote = '瓶颈在<b>火</b>：不举火，温度上不去，链的最后一段接不上。';
    } else if (!c.combustionOn) {
      status = 'stalled';
      statusLevel = 'idle';
      bottleneck = 3;
      statusText = `烧不起来：燃料 ${Math.round(p.fuel)}% × 风量 ${Math.round(p.air)}%，燃烧强度为 0，最高只能到 ${C.ambientT}°C。`;
      chainNote = '瓶颈在<b>火</b>：柴或风缺一项，窑里就没有火。';
    } else if (c.crackFactor < C.quality.warnCrack) {
      status = 'crack';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `急火：升温 ${c.heatRate.toFixed(0)}°C/h 超过 ${c.thick} mm 器的安全速率 ${c.safeRate.toFixed(0)}°C/h，急火系数 ${(c.crackFactor * 100).toFixed(0)}%，成品率只有 ${(c.yieldRate * 100).toFixed(1)}%。`;
      chainNote = '瓶颈在<b>坯</b>：器壁越厚，内外温差越大，安全升温速率越低；厚器要慢火。';
    } else if (c.targetT > c.Tcap + C.quality.reachTolerance) {
      status = 'lowfire';
      statusLevel = 'warn';
      bottleneck = 3;
      const short = c.targetT - c.Tcap;
      statusText = `火候不够：目标 ${c.targetT.toFixed(0)}°C，这个燃料/风量最多烧到 ${c.Tcap.toFixed(0)}°C（差 ${short.toFixed(0)}°C），最高窑温只有 ${c.peakT.toFixed(0)}°C，成品率 ${(c.yieldRate * 100).toFixed(1)}%。`;
      chainNote = '瓶颈在<b>火</b>：不是不想烧到，是柴与风合起来只能到这一步。加风、加柴，或把目标降到能到达的范围。';
    } else if (c.tempFactor < C.quality.warnTemp) {
      const under = c.peakT < C.target.optT;
      status = under ? 'underfire' : 'overfire';
      statusLevel = 'warn';
      bottleneck = 3;
      if (under) {
        statusText = `生烧：最高窑温 ${c.peakT.toFixed(0)}°C，低于最佳窗口 ${C.target.optT}°C；釉色发木，成品率 ${(c.yieldRate * 100).toFixed(1)}%。`;
        chainNote = '瓶颈在<b>火</b>：温度不够，釉与胎没有充分烧结。原文说的「嫩火砖」就是这一类——颜色不亮，一遇风雨就散。';
      } else {
        statusText = `过火：最高窑温 ${c.peakT.toFixed(0)}°C，高于最佳窗口 ${C.target.optT}°C；可能变形、流釉，成品率 ${(c.yieldRate * 100).toFixed(1)}%。`;
        chainNote = '瓶颈在<b>火</b>：温度太高，坯体变软、釉料流动。原文说的「缩小拆裂」就是这一类——不是越高温越好。';
      }
    } else if (c.soakFactor < C.quality.warnSoak) {
      status = 'soakshort';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `保温不足：只保温 ${c.soakH.toFixed(1)} h，保温系数 ${(c.soakFactor * 100).toFixed(0)}%，釉与胎还没充分烧结，成品率 ${(c.yieldRate * 100).toFixed(1)}%。`;
      chainNote = '瓶颈在<b>火</b>：有了温度还要有时间。原文「火以十二时辰为足」——「足」就是保温到位；但也不是越久越好，周期和柴会一直涨。';
    } else {
      status = 'ok';
      statusText = `火候正好：最高 ${c.peakT.toFixed(0)}°C，保温 ${c.soakH.toFixed(1)} h，升温 ${c.heatRate.toFixed(0)}°C/h，成品率 ${(c.yieldRate * 100).toFixed(1)}%；一窑约 ${c.cycleH.toFixed(1)} h，日出窑 ${c.piecesPerDay.toFixed(0)} 件。`;
      chainNote = `链的五环都通；限产的是<b>窑</b>的周转：一窑约 ${c.cycleH.toFixed(1)} h（升温 ${c.heatUpH.toFixed(1)} + 保温 ${c.soakH.toFixed(1)} + 冷却 ${c.coolH.toFixed(1)}），一天约 ${c.batchesPerDay.toFixed(2)} 窑。`;
    }

    return {
      // READOUTS 的全部 id
      kilnTemp,
      peakT: c.peakT,
      heatRate: c.heatRate,
      cycleHours: c.cycleH,
      yieldRate: c.yieldRate,
      piecesPerDay: c.piecesPerDay,
      batchesPerDay: c.batchesPerDay,
      piecesPerMonth: c.piecesPerMonth,
      fuelPerCycle: c.fuelPerCycle,
      fuelPerDay: c.fuelPerDay,
      fuelPer1000: c.fuelPer1000,
      chargePerCycle: c.charge,
      soakHours: c.soakH,
      crackLoss: c.combustionOn ? 1 - c.crackFactor : 0,
      glazeShift,
      // 诊断量
      status,
      statusText,
      statusLevel,
      bottleneck,
      chainNote,
      phase,
      phaseName,
      atmosphere: reducing ? 1 : 0,
      atmoLabel: reducing ? '还原焰' : '氧化焰',
      glazeColor: currentSwatch,
      peakGlazeColor: peakSwatch,
      tempFactor: c.tempFactor,
      soakFactor: c.soakFactor,
      crackFactor: c.crackFactor,
      Tcap: c.Tcap,
      targetT: c.targetT,
      combustionOn: c.combustionOn,
      heatPower: c.heatPower,
      airFactor: c.airFactor,
      safeRate: c.safeRate,
      heatUpH: c.heatUpH,
      coolH: c.coolH,
      visualPeriod: c.visualPeriod,
      goodPerCycle: c.goodPerCycle,
      thick: c.thick,
      shichenHours: C.shichenHours,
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

  /** 预热：把动画推到首屏可见的保温段（默认约 7.2 窑时，落在升温与保温之间）。 */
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
