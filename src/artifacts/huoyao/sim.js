/**
 * 火药（《天工开物·佳兵第十五》火药料/硝石/硫黄）仿真
 *
 * 主线：硝石提纯（溶解—过滤—结晶）→ 硝/硫/炭配比 → 威力与燃速。
 *
 *  1. 硝石提纯（E）
 *       P(n) = 1 − (1 − P₀) · kⁿ
 *       P₀ = 0.55（土硝原始纯度，E），k = 0.4（每一遍残留杂质比例，E）
 *       n = 0..4；提纯关闭时强制 n = 0。
 *       边际：P(1)−P(0) > P(2)−P(1) > …（收益递减）
 *
 *  2. 归一化配比
 *       n,s,c 为滑杆读数（百分比，不必相加为 100）
 *       N = 100n/(n+s+c) 等；等价于先化成相对份数
 *
 *  3. 配比匹配度（E，限制性组分）
 *       x_mix = min(N/75, S/10, C/15)              （只看配比）
 *       x     = min(N·P/75, S/10, C/15)            （再计入有效硝）
 *       75:10:15 是现代黑火药参照（C）；x=1 只在 P=1 且配比恰为参照时达到。
 *       任何一味为 0，则 x=0 —— 三味缺一不可。
 *       硝加多会把硫、炭的相对份数挤小，所以 x 随硝先升后降（非单调）。
 *
 *  4. 细度与受潮（E）
 *       g = 0.8 + 0.2·f，f = 细度/100
 *       受潮：含水 5%，威力 ×0.65、燃速 ×0.55；干燥：含水 0.5%
 *
 *  5. 威力 / 燃速 / 爆燃（E）
 *       威力   = 100 · x · g · h_pow
 *       燃速   = 100 · (0.25 + 0.75f) · h_burn · (0.5 + 0.5x)
 *       爆燃   = 威力 · 燃速 / 100
 *       三者都是教学指数，不是实测爆速、爆压或 TNT 当量。
 *
 *  6. 状态 / 瓶颈
 *       瓶颈下标对应 CHAIN = ['硝','硫','炭','配比','力']
 *       缺硝/缺硫/缺炭 → idle；纯度低 → 0；配比偏 → 3；受潮/过粗 → 4。
 *
 *  7. 动画
 *       theta 以周期 CONST.anim.period 循环；build.js 用 theta 驱动引线、
 *       火星、烟与火药颗粒。derive() 只依赖参数，与 theta 无关。
 */
import { CONST } from './data.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** 硝石提纯后的纯度（0–1）。n 为提纯遍数；refined=false 时强制未提纯。 */
export function purityAfter(passes, refined = true) {
  if (!refined) return CONST.refine.rawPurity;
  const n = clamp(Number(passes) || 0, 0, CONST.refine.maxPasses);
  return clamp(1 - (1 - CONST.refine.rawPurity) * Math.pow(CONST.refine.impurityKeep, n), 0, 1);
}

/** 把任意正数配比归一化成百分比；全 0 时返回全 0。 */
export function normalizeMix(niter, sulfur, charcoal) {
  const n = Math.max(0, Number(niter) || 0);
  const s = Math.max(0, Number(sulfur) || 0);
  const c = Math.max(0, Number(charcoal) || 0);
  const total = n + s + c;
  if (total <= 0) return { niter: 0, sulfur: 0, charcoal: 0, total: 0 };
  return {
    niter: (n / total) * 100,
    sulfur: (s / total) * 100,
    charcoal: (c / total) * 100,
    total,
  };
}

/**
 * 配比匹配度（0–1）：限制性组分。
 * 传入的是百分比；niterEff 已经乘过纯度时，就是「有效硝」。
 */
export function mixtureMatch(niter, sulfur, charcoal) {
  const I = CONST.ideal;
  const rn = Math.max(0, Number(niter) || 0) / I.niter;
  const rs = Math.max(0, Number(sulfur) || 0) / I.sulfur;
  const rc = Math.max(0, Number(charcoal) || 0) / I.charcoal;
  return clamp(Math.min(rn, rs, rc), 0, 1);
}

/** 颗粒细度因子：0 → 0.8，100 → 1.0。 */
export function grainFactor(fineness) {
  const f = clamp(Number(fineness) || 0, 0, 100) / 100;
  return CONST.grain.baseFactor + (CONST.grain.maxFactor - CONST.grain.baseFactor) * f;
}

/**
 * 给定原始配比与工艺条件，返回威力/燃速/爆燃（Percent，0–100）。
 * 这是纯函数，测试与 derive 共用。
 */
export function powderIndices({
  niter = 75, sulfur = 10, charcoal = 15,
  purity = 1, fineness = 100, damp = false,
} = {}) {
  const m = normalizeMix(niter, sulfur, charcoal);
  const f = clamp(Number(fineness) || 0, 0, 100) / 100;
  const p = clamp(Number(purity), 0, 1);
  const g = grainFactor(fineness);
  const hp = damp ? CONST.moisture.dampPower : 1;
  const hb = damp ? CONST.moisture.dampBurn : 1;
  const mixRaw = m.total > 0 ? mixtureMatch(m.niter, m.sulfur, m.charcoal) : 0;
  const x = m.total > 0 ? mixtureMatch(m.niter * p, m.sulfur, m.charcoal) : 0;
  const power = 100 * x * g * hp;
  const burnRate = 100
    * (CONST.burn.fineFloor + (1 - CONST.burn.fineFloor) * f)
    * hb
    * (CONST.burn.mixFloor + (1 - CONST.burn.mixFloor) * x);
  const blast = (power * burnRate) / 100;
  return {
    normalized: m,
    mixRaw,
    x,
    power,
    burnRate,
    blast,
  };
}

export class HuoyaoSim {
  constructor(params = {}) {
    this.p = {
      refinePasses: 2,
      fineness: 80,
      niter: 75,
      sulfur: 10,
      charcoal: 15,
      refined: 1,
      damp: 0,
      ignite: 0,
      ...params,
    };
    this.theta = 0;
    this.omega = TAU / CONST.anim.period;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
    this._cacheKey = null;
    this._cache = null;
  }

  set(key, value) {
    this.p[key] = value;
    this._cacheKey = null;
    this._cache = null;
    this.theta = 0;
  }

  /** 核心计算：不依赖动画相位。 */
  _core() {
    const p = this.p;
    const refined = !!p.refined;
    const refinePasses = clamp(Number(p.refinePasses) || 0, 0, CONST.refine.maxPasses);
    const usedPasses = refined ? refinePasses : 0;
    const purity = purityAfter(refinePasses, refined);

    const fineness = clamp(Number(p.fineness) || 0, 0, 100);
    const damp = !!p.damp;
    const idx = powderIndices({
      niter: p.niter, sulfur: p.sulfur, charcoal: p.charcoal,
      purity, fineness, damp,
    });
    const m = idx.normalized;

    const moisturePct = damp ? CONST.moisture.dampPct : CONST.moisture.dryPct;
    const effNiter = m.niter * purity;
    const sulfurShare = (m.niter + m.sulfur) > 0
      ? (100 * m.sulfur) / (m.niter + m.sulfur)
      : 0;

    return {
      p, refined, refinePasses, usedPasses, purity, fineness, damp,
      moisturePct, effNiter, sulfurShare,
      m, mixRaw: idx.mixRaw, x: idx.x, power: idx.power,
      burnRate: idx.burnRate, blast: idx.blast,
    };
  }

  derive() {
    const p = this.p;
    const key = [
      p.refinePasses, p.fineness, p.niter, p.sulfur, p.charcoal,
      p.refined, p.damp, p.ignite,
    ].join('|');
    if (this._cacheKey === key && this._cache) return this._cache;

    const c = this._core();
    const m = c.m;
    const rawTotal = m.total;
    const missingNiter = rawTotal <= 0 || m.niter <= 0;
    const missingSulfur = !missingNiter && m.sulfur <= 0;
    const missingCharcoal = !missingNiter && !missingSulfur && m.charcoal <= 0;

    let status = 'ok';
    let statusLevel = 'ok';
    let bottleneck = -1;
    let statusText = '';
    let chainNote = '';

    if (missingNiter) {
      status = 'missing-niter';
      statusLevel = 'idle';
      bottleneck = 0;
      statusText = rawTotal <= 0
        ? '三种原料全为 0：没有硝，也没有硫和炭，火药链断在起点。先把硝石调到 0 以上。'
        : `硝石为 0：没有氧化剂，硫和炭烧不出火药的爆燃。威力 ${c.power.toFixed(1)}%，瓶颈在链条第 1 节「硝」。`;
      chainNote = '瓶颈在<b>硝</b>：硝石（硝酸钾）是氧化剂，受热放出氧；没有它，硫与炭只能缓慢燃烧，不能「成声」。';
    } else if (missingSulfur) {
      status = 'missing-sulfur';
      statusLevel = 'idle';
      bottleneck = 1;
      statusText = `硫黄为 0：配比里少了「主横」的一味，威力 ${c.power.toFixed(1)}%，瓶颈在「硫」。`;
      chainNote = '瓶颈在<b>硫</b>：原文「硫性主横」，硫黄配硝而后「火药成声」；本模型把硫设为不可缺的一味，硫为 0 则配比匹配度为 0。';
    } else if (missingCharcoal) {
      status = 'missing-charcoal';
      statusLevel = 'idle';
      bottleneck = 2;
      statusText = `木炭（草木灰）为 0：少了燃料，硝和硫也「爆」不起来。威力 ${c.power.toFixed(1)}%，瓶颈在「炭」。`;
      chainNote = '瓶颈在<b>炭</b>：原文「草木灰为辅」——「辅」是不可缺的一味；没有炭，硝放出的氧没有东西可烧，配比匹配度为 0。';
    } else if (c.purity < CONST.warn.purity) {
      status = 'impure';
      statusLevel = 'warn';
      bottleneck = 0;
      statusText = `硝石纯度只有 ${(c.purity * 100).toFixed(1)}%：有效硝 ${c.effNiter.toFixed(1)}%，威力 ${c.power.toFixed(1)}%。${c.refined ? `把「提纯次数」加到 2 遍可到约 92.8%。` : '当前是未提纯土硝，打开「硝石提纯」可提高纯度。'}`;
      chainNote = '瓶颈在<b>硝</b>：原文「欲去杂还纯，再入水煎炼」。本模型 P(n) = 1 − (1−0.55)·0.4ⁿ，提纯关闭时按 0 遍算；提纯不足会把有效硝拉低。';
    } else if (c.mixRaw < CONST.warn.mix) {
      status = 'off-ratio';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `配比偏离：硝 ${m.niter.toFixed(1)}% · 硫 ${m.sulfur.toFixed(1)}% · 炭 ${m.charcoal.toFixed(1)}%，配比效率 ${(c.mixRaw * 100).toFixed(1)}%，威力 ${c.power.toFixed(1)}%。最缺的一味卡住了整锅药。`;
      chainNote = '瓶颈在<b>配比</b>：本模型用限制性组分 x = min(硝有效/75, 硫/10, 炭/15)。现代 75:10:15 是 C 级参照；硝、硫、炭任何一味偏离，最缺的那一项就把 x 压下去。';
    } else if (c.damp) {
      status = 'damp';
      statusLevel = 'warn';
      bottleneck = 4;
      statusText = `火药受潮（含水约 ${c.moisturePct.toFixed(1)}%）：威力 ${c.power.toFixed(1)}%（干燥时约 ${(c.power / CONST.moisture.dampPower).toFixed(1)}%），燃速 ${c.burnRate.toFixed(1)}%。`;
      chainNote = '瓶颈在<b>力</b>：原文「硝既焙之后，经久潮性复生。使用巨炮，多从临期装载也」。水在燃烧时吸热、妨碍传火；本模型取威力 ×0.65、燃速 ×0.55（E）。';
    } else if (c.fineness < CONST.grain.warnBelow) {
      status = 'coarse';
      statusLevel = 'warn';
      bottleneck = 4;
      statusText = `颗粒太粗（细度 ${c.fineness.toFixed(0)}%）：威力 ${c.power.toFixed(1)}%，燃速 ${c.burnRate.toFixed(1)}%。原文「潮气一干，即取研末」「立成微尘细末」。`;
      chainNote = '瓶颈在<b>力</b>：本模型细度因子 g = 0.8 + 0.2f；颗粒太粗，燃烧不充分、燃速也上不去。原文警告「研消不以铁碾入石臼，相激火生」——研细不等于可以乱研。';
    } else {
      status = 'ok';
      statusLevel = 'ok';
      bottleneck = -1;
      statusText = `硝 ${m.niter.toFixed(1)}% · 硫 ${m.sulfur.toFixed(1)}% · 炭 ${m.charcoal.toFixed(1)}%；纯度 ${(c.purity * 100).toFixed(1)}%，配比效率 ${(c.mixRaw * 100).toFixed(1)}%，威力 ${c.power.toFixed(1)}%，燃速 ${c.burnRate.toFixed(1)}%。三味齐全，配比在窗口内。`;
      chainNote = `硝 → 硫 → 炭 → 配比 → 力：有效硝 ${c.effNiter.toFixed(1)}%，限制性组分匹配度 x = ${c.x.toFixed(3)}，细度因子 ${grainFactor(c.fineness).toFixed(2)}；`
        + `现代 75:10:15 是 C 级参照，不是明代配方。原文只给硝:硫（9:1 / 7:3），草木灰份数未载；`
        + `当前硫占硝硫 ${c.sulfurShare.toFixed(1)}%（爆击偏向）。`;
    }

    const result = {
      // READOUTS 的全部 id
      purity: c.purity * 100,
      power: c.power,
      burnRate: c.burnRate,
      blast: c.blast,
      mixMatch: c.mixRaw * 100,
      effNiter: c.effNiter,
      sulfurShare: c.sulfurShare,
      niterPct: m.niter,
      sulfurPct: m.sulfur,
      charcoalPct: m.charcoal,
      moisture: c.moisturePct,
      grain: c.fineness,
      refinePasses: c.usedPasses,

      // 附加诊断量
      rawTotal,
      purityFraction: c.purity,
      x: c.x,
      mixRaw: c.mixRaw,
      grainFactor: grainFactor(c.fineness),
      refined: c.refined,
      damp: c.damp,
      fineness: c.fineness,
      ignite: !!p.ignite,
      raw: {
        niter: Math.max(0, Number(p.niter) || 0),
        sulfur: Math.max(0, Number(p.sulfur) || 0),
        charcoal: Math.max(0, Number(p.charcoal) || 0),
      },
      sulfurOfNS: m.niter + m.sulfur > 0 ? (100 * m.sulfur) / (m.niter + m.sulfur) : 0,

      status,
      statusText,
      statusLevel,
      bottleneck,
      chainNote,
    };

    this._cacheKey = key;
    this._cache = result;
    return result;
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;
    this.time += dt;
    this.theta += this.omega * dt;
    if (this.theta >= TAU) this.theta %= TAU;
  }

  drainImpacts() { return []; }

  /** 预热：这里没有稳态，停在一个「引线刚烧完」的相位，便于截图。 */
  spinUp(seconds = 30) {
    const ts = this.timeScale;
    this.timeScale = 1;
    const dt = 1 / 120;
    const n = Math.round(seconds / dt);
    for (let i = 0; i < n; i++) this.step(dt);
    this.timeScale = ts;
    this.omega = TAU / CONST.anim.period;
    this.theta = TAU * (CONST.anim.fuseEnd + 0.01);
  }
}
