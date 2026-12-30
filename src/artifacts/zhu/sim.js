/**
 * 朱（朱砂）仿真
 *
 * 这不是一台机器，而是一条「砂 → 磨 → 水飞 → 沉 → 朱」的工艺链。
 * 模型（除注明外均为复原值 E；依据见 data.js 的 CONST 注释）：
 *
 *  1. 研磨
 *     朱砂中位径 d_c = d0_c / (1 + p/τ_c)，脉石 d_g = d0_g / (1 + p/τ_g)
 *     两头都服从对数正态分布（ln σ = 0.65 / 0.90）。
 *     研磨保留率 r = 1 − min(0.12, 0.004·p)。
 *     碾磨产能 = 10 h / (0.4 h + 0.10 h·p) × 30 kg（kg 矿/日）。
 *     → 遍数越多，粒径越细，但碾磨产能下降；朱砂软、脉石硬，
 *       所以两者的 d50 下降速度不同。
 *
 *  2. 水飞（Stokes 分级）
 *     Stokes：v = (ρ_p − ρ_w) g d² / (18μ)（C）。
 *     一缸深 H、澄浸 t，能沉下去的最小粒径：
 *       d_cut = √(18μH / ((ρ_p − ρ_w) g t))。
 *     第 N 遍的切割粒径 d_cut,N = d_cut,1 · N^(−0.35)（E；原文只记一次
 *     「过三日夜」，反复水飞是教学扩展）。
 *     粒子服从对数正态分布，悬浮（上浮）质量比例 = Φ(ln(d_cut/d50)/ln σ)。
 *     → 澄浸越长、水飞越多，切割粒径越小，上浮细浆越细、越纯；
 *       但每遍都要占缸与时间，产量下降（边际递减）。
 *
 *  3. 纯度与产率
 *     上浮细浆里 HgS 与脉石的细粒同时入选；由于朱砂磨得更细，
 *     细浆中 HgS 占比（纯度）高于原矿品位。
 *     细料产率 = 研磨保留 × (w_HgS·Φ_c + (1−w_HgS)·Φ_g)。
 *     头朱沉料 = 处理矿量 × 研磨保留 − 上浮细朱（E；原文两朱皆产品，
 *     本教具把粗沉料作为返磨料，突出上浮细朱的分级）。
 *
 *  4. 细度 → 颜色 / 遮盖力
 *     细度指数 = 1 − ln(d50/0.05)/ln(50/0.05)（E）。
 *     朱色评分 = 100 × (0.55·细度 + 0.45·纯度)（C/E，教学近似）。
 *     遮盖力 = 100 × (0.65·细度 + 0.35·纯度)（C/E）。
 *     → 越细、越纯，颜色越正、遮盖力越强。这是正相关模型的简化。
 *
 *  5. 产能链
 *     砂：日投矿 × 细料产率
 *     磨：碾磨产能 × 细料产率
 *     水飞：水飞缸数 × 每缸矿量 × 24 / (遍数 × 每遍工时) × 细料产率
 *     沉：澄浸缸数 × 每缸细朱 × 24 / (遍数 × 澄浸小时)
 *     朱：收粉晒干能力 = 60 × (d50/0.30)^0.25（越细越难干，E）
 *     日产二朱 = min(五环产能)。
 *
 *  6. 银朱支线（不并入主线）
 *     每斤水银 + 二斤石亭脂 → 朱十四两 + 次朱三两五钱（A）。
 *     17.5 两 = 1.09375 斤，比 1 斤水银多；原文「出数借硫质而生」。
 *     本教具按 1 明斤 ≈ 596.8 g 换算成 kg（C）。
 *
 *  7. 3D 演示
 *     theta 驱动碾轮来回滚动、搅拌桨转动与水流；所有产量读数按日稳态
 *     计算，动画节拍只影响观感。
 */
import { CONST } from './data.js';

const TAU = Math.PI * 2;
const VISUAL_PERIOD = 4.2;            // 3D 演示周期 s（只影响动画）
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** Abramowitz–Stegun 7.1.26 的 erf 近似；用于对数正态分布的累积概率。 */
function erf(x) {
  const s = Math.sign(x);
  x = Math.abs(x);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;
  const t = 1 / (1 + p * x);
  const y = 1 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return s * y;
}

/** 标准正态分布的累积分布函数。 */
export function normalCdf(x) {
  return 0.5 * (1 + erf(x / Math.SQRT2));
}

/** 对数正态分布中，粒径 d 以下的累积质量比例。 */
function cdfLog(d, d50, sigma) {
  if (!(d > 0) || !(d50 > 0)) return 0;
  return normalCdf((Math.log(d) - Math.log(d50)) / sigma);
}

/**
 * Stokes 沉降速度（m/s）。
 * v = (ρ_p − ρ_w) g d² / (18 μ)
 * 默认取朱砂/水、20 °C 水的黏度。
 */
export function stokesVelocity(
  d,
  rhoP = CONST.stokes.rhoCinnabar,
  rhoF = CONST.stokes.rhoWater,
  mu = CONST.stokes.mu,
) {
  return (rhoP - rhoF) * CONST.stokes.g * d * d / (18 * mu);
}

/**
 * 给定澄浸时间 t（h）与缸内有效沉降高度 H（m），能沉到底的最小粒径（m）。
 * 由 v = H/t 反解 d：d = √(18 μ H / ((ρ_p − ρ_w) g t))。
 */
export function settlingDiameter(
  hours,
  rhoP = CONST.stokes.rhoCinnabar,
  depth = CONST.vat.depth,
) {
  const { g, mu, rhoWater } = CONST.stokes;
  const t = Math.max(1e-9, Number(hours));
  return Math.sqrt(18 * mu * depth / ((rhoP - rhoWater) * g * t * 3600));
}

/** 粒径离散箱：0.03–600 μm，对数等分（E）。 */
const BINS = (() => {
  const { min, max, n } = CONST.bins;
  const out = [];
  const edges = [];
  for (let i = 0; i <= n; i++) edges.push(min * Math.pow(max / min, i / n));
  for (let i = 0; i < n; i++) out.push({ lo: edges[i], hi: edges[i + 1] });
  return out;
})();

export class ZhuSim {
  constructor(params = {}) {
    this.p = { ...CONST.defaults, ...params };
    this.theta = 0;
    this.omega = TAU / VISUAL_PERIOD;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
  }

  set(key, value) { this.p[key] = value; }

  /** 某个对数正态组分落在一个粒径箱内、且小于切割粒径的质量（kg/日）。 */
  _binMass(bin, mass, d50, sigma, cut) {
    if (!(mass > 0)) return 0;
    const mu = Math.log(d50);
    const cLo = normalCdf((Math.log(bin.lo) - mu) / sigma);
    const cHi = normalCdf((Math.log(bin.hi) - mu) / sigma);
    const binMass = cHi - cLo;
    if (!(binMass > 0)) return 0;
    let below;
    if (!Number.isFinite(cut) || cut >= bin.hi) below = binMass;
    else if (cut <= bin.lo) below = 0;
    else below = Math.max(0, cdfLog(cut, d50, sigma) - cLo);
    return mass * below;
  }

  _core() {
    const C = CONST;
    const p = this.p;
    const G = C.grind;
    const W = C.wash;
    const S = C.stokes;

    const feed = Math.max(0, Number(p.feed) || 0);
    const gradePct = clamp(Number(p.grade) || 0, 0, 100);
    const grade = gradePct / 100;
    const passes = Math.max(0, Number(p.grindPasses) || 0);
    const washCount = Math.max(1, Math.round(Number(p.washCount) || 1));
    const settleHours = Math.max(0.1, Number(p.settleHours) || 72);
    const wet = !!Number(p.wet);
    const silverOn = !!Number(p.silver);
    const hgFeed = Math.max(0, Number(p.hgFeed) || 0);

    /* ---------- 1. 研磨 ---------- */
    const d50Cinnabar = G.d0Cinnabar / (1 + passes / G.tauCinnabar);
    const d50Gangue = G.d0Gangue / (1 + passes / G.tauGangue);
    const grindRet = 1 - Math.min(G.lossMax, G.lossPerPass * passes);
    const millCapOre = (G.workHours / (G.baseHours + G.hoursPerPass * passes)) * G.batchKg;

    /* ---------- 2. 水飞：Stokes 切割 ---------- */
    const cut1 = settlingDiameter(settleHours, S.rhoCinnabar);
    const cutD = wet
      ? cut1 * Math.pow(washCount, -W.cutExponent) * 1e6   // μm
      : Infinity;
    const rhoRatio = Math.sqrt(
      (S.rhoCinnabar - S.rhoWater) / (S.rhoGangue - S.rhoWater),
    );
    const cutGangue = cutD * rhoRatio;

    const fC = wet ? cdfLog(cutD, d50Cinnabar, G.sigmaCinnabar) : 1;
    const fG = wet ? cdfLog(cutGangue, d50Gangue, G.sigmaGangue) : 1;

    const hgSFeed = feed * grade;
    const gangueFeed = feed * (1 - grade);
    const hgSFine = hgSFeed * grindRet * fC;
    const gangueFine = gangueFeed * grindRet * fG;
    const fineMass = hgSFine + gangueFine;
    const finePerOre = feed > 0 ? fineMass / feed : 0;
    const purity = fineMass > 0 ? hgSFine / fineMass : 0;

    /* ---------- 3. 细浆中位径（离散箱 + 对数插值） ---------- */
    let d50 = 0;
    if (feed > 0 && fineMass > 0) {
      const half = fineMass * 0.5;
      let cum = 0;
      for (const bin of BINS) {
        const m = this._binMass(
          bin, hgSFeed * grindRet, d50Cinnabar, G.sigmaCinnabar, cutD,
        ) + this._binMass(
          bin, gangueFeed * grindRet, d50Gangue, G.sigmaGangue, cutGangue,
        );
        if (cum + m >= half) {
          const frac = (half - cum) / Math.max(1e-30, m);
          d50 = Math.exp(
            Math.log(bin.lo) + frac * (Math.log(bin.hi) - Math.log(bin.lo)),
          );
          break;
        }
        cum += m;
      }
    }

    const vSettle = d50 > 0
      ? stokesVelocity(d50 * 1e-6, S.rhoCinnabar) * 1e6   // μm/s
      : 0;
    const fineness = d50 > 0
      ? clamp(
        1 - Math.log(d50 / C.fineness.refMinD)
          / Math.log(C.fineness.refMaxD / C.fineness.refMinD), 0, 1,
      )
      : 0;
    const colorScore = 100 * clamp(
      C.quality.colorFineness * fineness + C.quality.colorPurity * purity, 0, 1,
    );
    const hiding = 100 * clamp(
      C.quality.hidingFineness * fineness + C.quality.hidingPurity * purity, 0, 1,
    );

    /* ---------- 4. 产能链 ---------- */
    const waterCapOre = (W.nWashVats * W.washChargeKg * 24)
      / (washCount * W.washHours);
    const settleCapProd = wet
      ? (W.nSettleVats * W.settleBatchKg * 24) / (washCount * settleHours)
      : Infinity;
    const sandCapProd = feed * finePerOre;
    const millCapProd = millCapOre * finePerOre;
    const waterCapProd = wet ? waterCapOre * finePerOre : Infinity;
    const finishCapProd = W.finishBaseKg
      * Math.pow(Math.max(0.01, d50) / W.finishRefD50, W.finishExponent);

    const caps = [sandCapProd, millCapProd, waterCapProd, settleCapProd, finishCapProd];
    let bottleneck = 0;
    for (let i = 1; i < caps.length; i++) if (caps[i] < caps[bottleneck]) bottleneck = i;
    const productPerDay = Math.min(...caps);

    const oreUsed = finePerOre > 0 ? productPerDay / finePerOre : 0;
    const headRed = wet
      ? Math.max(0, oreUsed * grindRet - productPerDay)
      : 0;
    const yieldPct = feed > 0 ? productPerDay / feed : 0;
    const finePct = grindRet > 0 ? finePerOre / grindRet : 0;
    const hgSRecovery = feed > 0 ? grindRet * fC : 0;

    /* ---------- 5. 银朱支线（原文比例；不并入主线） ---------- */
    const liangPerJin = C.silver.liangPerJin;
    const silverJin = hgFeed * C.silver.firstLiangPerJin / liangPerJin;
    const silverTailJin = hgFeed * C.silver.tailLiangPerJin / liangPerJin;
    const silverRed = silverOn ? silverJin * C.silver.mingJinKg : 0;
    const silverTail = silverOn ? silverTailJin * C.silver.mingJinKg : 0;
    const sulfurPerDay = silverOn
      ? hgFeed * C.silver.sulfurPerHg * C.silver.mingJinKg
      : 0;
    const silverMassRatio = (
      C.silver.firstLiangPerJin + C.silver.tailLiangPerJin
    ) / liangPerJin;   // 1.09375

    return {
      C, p, feed, gradePct, grade, passes, washCount, settleHours, wet,
      silverOn, hgFeed,
      d50Cinnabar, d50Gangue, grindRet, millCapOre,
      cut1, cutD, cutGangue, rhoRatio, fC, fG,
      hgSFeed, gangueFeed, hgSFine, gangueFine, fineMass, finePerOre, purity,
      d50, vSettle, fineness, colorScore, hiding,
      waterCapOre, sandCapProd, millCapProd, waterCapProd, settleCapProd,
      finishCapProd, caps, productPerDay, oreUsed, headRed,
      yieldPct, finePct, hgSRecovery,
      silverJin, silverTailJin, silverRed, silverTail, sulfurPerDay,
      silverMassRatio,
    };
  }

  derive() {
    const c = this._core();
    const {
      C, feed, gradePct, passes, washCount, settleHours, wet, silverOn, hgFeed,
      d50Cinnabar, d50Gangue, cut1, cutD, cutGangue, fC, fG,
      hgSFeed, gangueFeed, hgSFine, gangueFine, fineMass, finePerOre,
      d50, purity, colorScore, hiding, millCapOre, waterCapOre, sandCapProd,
      millCapProd, waterCapProd, settleCapProd, finishCapProd, caps,
      productPerDay, oreUsed, headRed, yieldPct, finePct, hgSRecovery,
      silverJin, silverTailJin, silverRed, silverTail, sulfurPerDay,
      silverMassRatio, vSettle, fineness, grindRet,
    } = c;

    let status = 'ok';
    let statusLevel = 'ok';
    let bottleneck = 0;
    for (let i = 1; i < caps.length; i++) if (caps[i] < caps[bottleneck]) bottleneck = i;
    let statusText = '';
    let chainNote = '';

    if (feed <= 0) {
      status = 'idle';
      statusLevel = 'idle';
      bottleneck = 0;
      statusText = '停碾：日投朱砂为 0，碾槽、水飞缸、澄浸缸都没有料，日产二朱为 0。';
      chainNote = '瓶颈在<b>砂</b>：入口没有料，后面所有环节都空转。';
    } else if (!wet) {
      status = 'dry';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `干磨未水飞：中位径 ${d50.toFixed(2)} μm、纯度只有原矿品位 ${(purity * 100).toFixed(0)}%，朱色评分 ${colorScore.toFixed(0)}；粗细不分、砂石未去。`;
      chainNote = '瓶颈在<b>水飞</b>：这不是产能瓶颈，而是工序缺失。没有水飞，Stokes 分级与砂石去除都无从谈起；切回水飞再看瓶颈落在哪一环。';
    } else if (purity < C.warn.purityMin) {
      status = 'impure';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `水飞未净：二朱纯度只有 ${(purity * 100).toFixed(1)}%，朱色评分 ${colorScore.toFixed(0)}；原矿品位 ${gradePct.toFixed(0)}%，砂石混进了细浆。`;
      chainNote = `瓶颈在<b>水飞</b>：细浆里仍带砂石。原文要「澄浸三日夜」，本模型当前澄浸 ${settleHours.toFixed(0)} h、水飞 ${washCount} 遍；把澄浸拉长、或提高原矿品位，能把纯度提上来。`;
    } else if (d50 > C.warn.d50Max) {
      status = 'coarse';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `澄浸偏短：二朱中位径 ${d50.toFixed(2)} μm，超过本模型细朱参考上限 ${C.warn.d50Max} μm；纯度 ${(purity * 100).toFixed(1)}%，朱色评分 ${colorScore.toFixed(0)}。`;
      chainNote = `瓶颈在<b>沉</b>：原文「过三日夜」。澄浸只有 ${settleHours.toFixed(0)} h，切割粒径变大，粗粒进到上浮液里；延长时间或增加水飞遍数可把粒度拉回，但产量会下降。`;
    } else {
      if (bottleneck === 0) {
        statusText = `细料限产：日投 ${feed.toFixed(0)} kg 只能产出 ${fineMass.toFixed(2)} kg 细朱胚（产率 ${(finePct * 100).toFixed(2)}%）；可水飞的细料只有这么多。`;
        chainNote = '瓶颈在<b>砂</b>（可水飞的细料）：不是后面三环不干，而是磨出来的细料不够。把研磨遍数提高、或放宽水飞条件，细料产率才会上升；单加原矿不一定有用。';
      } else if (bottleneck === 1) {
        statusText = `研磨限产：每遍 ${passes} 遍的碾磨一天只能处理 ${millCapOre.toFixed(0)} kg 矿；细料胚 ${millCapProd.toFixed(2)} kg，产能 ${millCapOre.toFixed(0)} kg/日。`;
        chainNote = '瓶颈在<b>磨</b>：每遍都要时间，遍数越多越细，但一天碾不了那么多矿。减少遍数可增产，代价是粒径变粗、细料比例下降。';
      } else if (bottleneck === 2) {
        statusText = `水飞限产：${C.wash.nWashVats} 只水飞缸、每遍 ${C.wash.washHours} h、共 ${washCount} 遍，一天只能处理 ${waterCapOre.toFixed(0)} kg 矿，产 ${waterCapProd.toFixed(2)} kg 二朱。`;
        chainNote = '瓶颈在<b>水飞</b>：换缸、搅水、撇取都要工时；遍数越多，缸越不够周转。水飞遍数提高细度，却压低日产量。';
      } else if (bottleneck === 3) {
        statusText = `澄浸限产：${C.wash.nSettleVats} 只澄浸缸、每遍澄浸 ${settleHours.toFixed(0)} h、共 ${washCount} 遍，一天只能周转 ${settleCapProd.toFixed(2)} kg 二朱；原文要「过三日夜」。`;
        chainNote = '瓶颈在<b>沉</b>：原文「过三日夜」——每遍水飞都要在缸里澄浸这么久。缩短澄浸或减少遍数可以增产，但切割粒径变粗、纯度与朱色下降。';
      } else {
        statusText = `收粉限产：细朱越细越难干，一天收粉晒干只能 ${finishCapProd.toFixed(2)} kg；前面的细料已经够多。`;
        chainNote = '瓶颈在<b>朱</b>：细浆收粉、晒干也有上限。细度越高，颗粒越难脱水（E）；这一环卡住时，再加水飞或研磨也不会多出成品。';
      }
    }

    return {
      // READOUTS 的全部 id
      d50,
      vSettle,
      fineness,
      purity,
      pigmentPerDay: productPerDay,
      yieldPct,
      hgSRecovery,
      finePct,
      colorScore,
      hiding,
      millCap: millCapOre,
      oreUsed,
      silverRed,
      silverTail,
      sulfurPerDay,

      // 诊断量
      status,
      statusText,
      statusLevel,
      bottleneck,
      chainNote,
      wet,
      silverOn,
      feed,
      gradePct,
      grade: c.grade,
      grindPasses: passes,
      washCount,
      settleHours,
      hgFeed,
      d50Cinnabar,
      d50Gangue,
      cut1,
      cutD,
      cutGangue,
      fC,
      fG,
      hgSFeed,
      gangueFeed,
      hgSFine,
      gangueFine,
      fineMass,
      finePerOre,
      grindRet,
      millCapOre,
      waterCapOre,
      sandCap: sandCapProd,
      millCapProd,
      waterCap: waterCapProd,
      settleCap: settleCapProd,
      finishCap: finishCapProd,
      caps,
      productPerDay,
      headRed,
      silverJin,
      silverTailJin,
      silverMassRatio,
      silverRawKg: silverRed,
      sulfurKg: sulfurPerDay,
      visualPeriod: VISUAL_PERIOD,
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

  /** 预热：让碾轮、搅拌与水流在首屏就处在稳定节奏中。 */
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
