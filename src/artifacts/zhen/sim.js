/**
 * 针（《天工开物·锤锻第十 · 针》）仿真
 *
 * 主线：细铁线 → 拉丝（减径）→ 逐寸剪断 → 锉末成颖 → 钢锥穿鼻
 *        → 入釜炒熬/入水 → 淬火/不淬 → 针。
 *
 * 模型（除注明外均为 E 级复原）：
 *
 * 1. 直径与应变
 *      d_n = d_0·(1−r)^(n/2)              （r 为单道面缩率，n 为道次）
 *      ε   = −n·ln(1−r)                   （真应变）
 *      每道减径 Δd_n = d_{n−1}−d_n，逐道递减（细度收益递减）
 *
 * 2. 断线风险
 *      thin      = 1 − smooth(0.30, 0.55, d)       （过细）
 *      strainPct = smooth(1.4, 3.4, ε)             （加工硬化累积）
 *      breakRisk = 0.03 + 0.55·strainPct + 0.25·thin
 *      取 0–1，过细时线也容易断；d < 0.55 mm 之后快速上升。
 *
 * 3. 成针合格
 *      size      = (1 − smooth(1.2, 1.8, d)) · smooth(0.30, 0.55, d)
 *      tip       = smooth(0, 80, grind)
 *      eyeD      = d · eye% / 100
 *      hole      = smooth(0.10, 0.24, eyeD)
 *      nose      = 1 − 0.60·smooth(0.50, 0.80, eye%)
 *      yieldRate = (1 − breakRisk)·size·tip·hole·nose
 *
 * 4. 硬度 / 韧性（与锤锻同源：冷作 + 淬火）
 *      workHard = 1 − exp(−ε/1.6)
 *      H = 120 + 150·workHard + 淬火 ? 160·(0.5+0.5·workHard) : 0
 *      T = 0.92 − 0.35·workHard − 淬火 ? 0.30·(0.5+0.5·workHard) : 0
 *      （均限 0.02–1）
 *
 * 5. 工时与产量
 *      grinsSec = 8 + 40·grind/100
 *      eyeSec   = 8 + 10·eye% + 14·(1−hole)
 *      drawSec  = n · (针长 / 0.05 m/s)
 *      heatSec  = (45 + (淬火 ? 10 : 35))·60 / 400
 *      cycleSec = drawSec + 1.5 + grindSec + eyeSec + heatSec
 *      perJin   = (1 明斤 / 单枚质量) · yieldRate
 *      perDay   = (24 h / cycleSec) · yieldRate
 *
 * 宋应星没有给出这些数字；它们是把原文的工序与「水火健法」变成可测因果的
 * 复原值（E），不能当作史料引用。
 */
import { CONST } from './data.js';

const TAU = Math.PI * 2;
const EPS = 1e-9;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** 三次平滑：0 到 1，端点导数为 0。 */
export function smoothstep(a, b, x) {
  if (b <= a) return x >= b ? 1 : 0;
  const t = clamp((Number(x) - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/** d_n = d_0·(1−r)^(n/2)（mm）。 */
export function drawDiameterMm(d0Mm, passes, redPct) {
  const n = Math.max(0, Math.floor(Number(passes) || 0));
  const r = clamp(Number(redPct) || 0, 0, 95) / 100;
  const d0 = Math.max(0, Number(d0Mm) || 0);
  return Math.max(1e-6, d0 * Math.pow(1 - r, n / 2));
}

/** 真应变 ε = −n·ln(1−r)。 */
export function trueStrain(passes, redPct) {
  const n = Math.max(0, Math.floor(Number(passes) || 0));
  const r = clamp(Number(redPct) || 0, 0, 95) / 100;
  if (n === 0 || r === 0) return 0;
  return -n * Math.log(1 - r);
}

/** 加工硬化饱和项（0–1）。 */
export function workHardening(strain) {
  const e = Math.max(0, Number(strain) || 0);
  return 1 - Math.exp(-e / CONST.drawing.strainRef);
}

/** 成品直径合格窗口（0–1）。太粗、太细都被扣。 */
export function sizeFactorMm(dMm) {
  const d = Number(dMm) || 0;
  const thick = smoothstep(CONST.window.thickLo, CONST.window.thickHi, d);
  const thinOk = smoothstep(CONST.window.thinLo, CONST.window.thinHi, d);
  return (1 - thick) * thinOk;
}

/** 断线风险（0–1）。 */
export function breakRiskOf(dMm, strain) {
  const D = CONST.drawing;
  const thin = 1 - smoothstep(CONST.window.thinLo, CONST.window.thinHi, Number(dMm) || 0);
  const strainPct = smoothstep(D.riskStrainLo, D.riskStrainHi, Number(strain) || 0);
  return clamp(D.riskBase + D.riskStrain * strainPct + D.riskThin * thin, 0, 1);
}

/** 针尖成颖系数：smooth(0, 80, grind)。 */
export function tipFactorOf(grindPct) {
  return smoothstep(CONST.finish.tipLo, CONST.finish.tipHi, clamp(Number(grindPct) || 0, 0, 100));
}

/** 针鼻孔可行性（0–1）：孔太小就穿不了。 */
export function holeFeasibilityMm(eyeDmm) {
  return smoothstep(CONST.finish.holeLoMm, CONST.finish.holeHiMm, Number(eyeDmm) || 0);
}

/** 针鼻强度：孔径比太大，针鼻两侧变薄（0–1）。 */
export function noseStrengthOf(eyePct) {
  const F = CONST.finish;
  return 1 - F.noseLoss * smoothstep(F.noseLo, F.noseHi, clamp(Number(eyePct) || 0, 0, 100) / 100);
}

/** 穿鼻合格系数 = 孔可行性 × 针鼻强度。 */
export function eyeFactorOf(dMm, eyePct) {
  const d = Number(dMm) || 0;
  const p = clamp(Number(eyePct) || 0, 0, 100);
  return holeFeasibilityMm(d * p / 100) * noseStrengthOf(p);
}

/** 单枚针质量（kg）：ρ·π/4·d²·L。 */
export function needleMassKg(dMm, lenM = CONST.stock.needleLenM, rho = CONST.stock.densityKgM3) {
  const dm = Math.max(0, Number(dMm) || 0) / 1000;
  return rho * Math.PI / 4 * dm * dm * Math.max(0, lenM);
}

/** 硬度 HB：基体 + 冷作 + 淬火（与锤锻同源）。 */
export function hardnessOf(strain, quench) {
  const D = CONST.drawing;
  const w = workHardening(strain);
  let h = D.hardBase + D.hardCold * w;
  if (quench) h += D.hardQuench * (D.quenchWorkMin + (1 - D.quenchWorkMin) * w);
  return h;
}

/** 韧性（0–1）：冷作与淬火都会让它变脆。 */
export function toughnessOf(strain, quench) {
  const D = CONST.drawing;
  const w = workHardening(strain);
  let t = D.toughBase - D.toughCold * w;
  if (quench) t -= D.toughQuench * (D.quenchWorkMin + (1 - D.quenchWorkMin) * w);
  return clamp(t, D.minToughness, 1);
}

export class ZhenSim {
  constructor(params = {}) {
    this.p = {
      passes: 8,
      red: 18,
      grind: 60,
      eye: 45,
      wire: 0,
      quench: 1,
      ...params,
    };
    this.theta = 0;
    this.omega = 0;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
  }

  set(key, value) { this.p[key] = value; }

  /** 核心计算：与动画相位无关；derive 与 step 共用。 */
  _core() {
    const C = CONST;
    const p = this.p;
    const wire = !!Number(p.wire);
    const d0 = wire ? C.stock.d0CoarseMm : C.stock.d0FineMm;
    const passes = Math.max(0, Math.min(60, Math.floor(Number(p.passes) || 0)));
    const red = clamp(Number(p.red) || 0, 0, 95);
    const d = drawDiameterMm(d0, passes, red);
    const previousD = passes > 0 ? drawDiameterMm(d0, passes - 1, red) : d0;
    const lastReduction = Math.max(0, previousD - d);
    const strain = trueStrain(passes, red);
    const areaReduction = d0 > EPS ? clamp(1 - (d / d0) * (d / d0), 0, 1) : 0;

    const workHard = workHardening(strain);
    const size = sizeFactorMm(d);
    const thin = 1 - smoothstep(C.window.thinLo, C.window.thinHi, d);
    const breakRisk = breakRiskOf(d, strain);

    const grind = clamp(Number(p.grind) || 0, 0, 100);
    const tipFactor = tipFactorOf(grind);
    const eyePct = clamp(Number(p.eye) || 0, 0, 100);
    const eyeD = d * eyePct / 100;
    const holeFeas = holeFeasibilityMm(eyeD);
    const noseStrength = noseStrengthOf(eyePct);
    const eyeFactor = holeFeas * noseStrength;

    const quench = !!Number(p.quench);
    const hardness = hardnessOf(strain, quench);
    const toughness = toughnessOf(strain, quench);

    const massKg = needleMassKg(d);
    const yieldRate = clamp((1 - breakRisk) * size * tipFactor * eyeFactor, 0, 1);
    const perJin = massKg > EPS ? (C.units.jinKg / massKg) * yieldRate : 0;
    const batchYield = C.finish.batchSize * yieldRate;

    /* ---------- 工时（E） ---------- */
    const drawSec = passes * (C.stock.needleLenM / C.finish.drawSpeed);
    const cutSec = C.finish.cutSec;
    const grindSec = C.finish.grindBase + C.finish.grindGain * (grind / 100);
    const holeHard = 1 - holeFeas;
    const eyeSec = C.finish.eyeBase
      + C.finish.eyeRatioGain * (eyePct / 100)
      + C.finish.eyeHoleGain * holeHard;
    const coolBatchMin = quench ? C.finish.coolQuenchMin : C.finish.coolAnnealMin;
    const heatSec = (C.finish.heatBatchMin + coolBatchMin) * 60 / C.finish.batchSize;
    const cycleSec = drawSec + cutSec + grindSec + eyeSec + heatSec;
    const cycleMin = cycleSec / 60;
    const perDay = cycleSec > EPS ? (86400 / cycleSec) * yieldRate : 0;

    /* ---------- 演示相位 ---------- */
    const phase = (((this.theta % TAU) + TAU) % TAU) / TAU;

    return {
      C, p,
      wire, d0, passes, red, d, previousD, lastReduction, strain, areaReduction,
      workHard, size, thin, breakRisk,
      grind, tipFactor, eyePct, eyeD, holeFeas, noseStrength, eyeFactor,
      quench, hardness, toughness, massKg, yieldRate, perJin, batchYield,
      drawSec, cutSec, grindSec, holeHard, eyeSec, coolBatchMin, heatSec,
      cycleSec, cycleMin, perDay, phase,
    };
  }

  derive() {
    const c = this._core();
    const C = CONST;
    const f = (x, d = 0) => Number(x).toFixed(d);

    let status = 'ok';
    let statusLevel = 'ok';
    let bottleneck = -1;
    let statusText = '';
    let chainNote = '';

    if (c.passes <= 0) {
      status = 'nodraw';
      statusLevel = 'idle';
      bottleneck = 1;
      statusText = `未拉丝：线坯仍是 ${f(c.d0, 2)} mm 的粗条，拉丝道次为 0。先锤细、再过模，才成针线。`;
      chainNote = '瓶颈在<b>拉</b>：没有道次，线径不会变细；先给「拉丝道次」。';
    } else if (c.d > C.window.dMaxMm) {
      status = 'underdraw';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `线还太粗：${f(c.d, 3)} mm，超过可作针的 ${C.window.dMaxMm} mm 上限；再加几道，或换细线坯。`;
      chainNote = '瓶颈在<b>拉</b>：道次不够，线还没细到针的尺寸。';
    } else if (c.breakRisk > C.drawing.warnRisk || c.d < C.window.dMinMm) {
      status = 'breakrisk';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `断线风险高：累计应变 ${f(c.strain, 2)}，断线风险 ${f(c.breakRisk * 100, 0)}%，线径 ${f(c.d, 3)} mm。过细会先断，不是越细越好。`;
      chainNote = '瓶颈在<b>拉</b>：道次或面缩率过多，加工硬化与过细一起把线拉断。';
    } else if (c.tipFactor < C.finish.warnTip) {
      status = 'blunt';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `针尖未成颖：锉磨 ${f(c.grind, 0)}%，成颖系数 ${f(c.tipFactor * 100, 0)}%；针尖不利，穿不了布。`;
      chainNote = '瓶颈在<b>尖</b>：「先锉其末成颖」；把锉磨精细加上去。';
    } else if (c.eyeFactor < C.finish.warnEye) {
      status = 'eye';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `穿鼻不合格：针鼻孔径 ${f(c.eyeD, 3)} mm（线径的 ${f(c.eyePct, 0)}%），穿鼻合格 ${f(c.eyeFactor * 100, 0)}%。孔太小难穿线，太大针鼻变薄。`;
      chainNote = '瓶颈在<b>孔</b>：「钢锥穿鼻」的孔有上下两个边界，不是越小或越大越好。';
    } else if (!c.quench) {
      status = 'soft';
      statusLevel = 'warn';
      bottleneck = 4;
      statusText = `未淬火（缓冷）：硬度 ${f(c.hardness, 0)} HB、韧性 ${f(c.toughness * 100, 0)} 分；若做缝衣、刺绣的刚针，还须「入水健之」。`;
      chainNote = '瓶颈在<b>针</b>：硬度不足。「分别之妙，在于水火健法」——缝衣、刺绣要刚针。';
    } else if (c.yieldRate < C.quality.warnYield) {
      status = 'lowyield';
      statusLevel = 'warn';
      bottleneck = 4;
      statusText = `针合格率偏低：${f(c.yieldRate * 100, 0)}%。检查断线风险、线径窗口、成颖与穿鼻。`;
      chainNote = '瓶颈在<b>针</b>：前四环各自合格，但合起来的合格率仍低；看总账。';
    } else {
      status = 'ok';
      statusText = `正常：${c.passes} 道拉到 ${f(c.d, 3)} mm，断线风险 ${f(c.breakRisk * 100, 0)}%，针鼻 ${f(c.eyeD, 3)} mm；${c.quench ? '淬火' : '未淬'}后 ${f(c.hardness, 0)} HB、韧性 ${f(c.toughness * 100, 0)} 分；每斤约 ${f(c.perJin, 0)} 枚，日产约 ${f(c.perDay, 0)} 枚。`;
      chainNote = '五环全通：线 → 拉 → 尖 → 孔 → 针。没有单一瓶颈（−1）。';
    }

    return {
      // READOUTS 全部 id
      wireD: c.d,
      lastReduction: c.lastReduction,
      strain: c.strain,
      breakRisk: c.breakRisk,
      tipFactor: c.tipFactor,
      eyeD: c.eyeD,
      eyeFactor: c.eyeFactor,
      hardness: c.hardness,
      toughness: c.toughness,
      grindSec: c.grindSec,
      eyeSec: c.eyeSec,
      cycleMin: c.cycleMin,
      massMg: c.massKg * 1e6,
      perJin: c.perJin,
      batchYield: c.batchYield,
      perDay: c.perDay,
      yieldRate: c.yieldRate,

      // 诊断量
      status, statusText, statusLevel, bottleneck, chainNote,
      phase: c.phase,
      passes: c.passes,
      red: c.red,
      grind: c.grind,
      eye: c.eyePct,
      wire: c.wire,
      d0: c.d0,
      quench: c.quench,
      areaReduction: c.areaReduction,
      previousD: c.previousD,
      workHard: c.workHard,
      sizeFactor: c.size,
      thin: c.thin,
      holeFeas: c.holeFeas,
      noseStrength: c.noseStrength,
      holeHard: c.holeHard,
      massKg: c.massKg,
      drawSec: c.drawSec,
      cutSec: c.cutSec,
      heatSec: c.heatSec,
      coolBatchMin: c.coolBatchMin,
      cycleSec: c.cycleSec,
      needleLenM: C.stock.needleLenM,
      jinKg: C.units.jinKg,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    const c = this._core();
    // 有可拉的线坯时，演示相位才走；磨盘、钢锥、线卷都由 theta 驱动。
    const active = c.passes > 0;
    this.omega = active ? TAU / CONST.visual.period : 0;
    this.theta += this.omega * dt;
    if (this.theta >= TAU) this.theta %= TAU;
    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：把演示推进一个完整周期，并把相位停在 theta = 0。 */
  spinUp(seconds = 60) {
    const ts = this.timeScale;
    const paused = this.paused;
    this.timeScale = 1;
    this.paused = false;
    this.step(seconds);
    this.timeScale = ts;
    this.paused = paused;
    this.theta = 0;
    this.omega = 0;
  }
}
