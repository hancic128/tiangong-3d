/**
 * 锤锻仿真
 *
 * 主线：毛铁 → 炉（燃料 × 鼓风）→ 锤（m、v、锤次）→ 砧（烧红铁坯成形）
 *       → 淬火/退火 → 成器。
 *
 * 模型（除原文直接给出的比例外，均为 E 级复原）：
 *
 * 1. 炉温
 *      a = (鼓风/(鼓风 + 0.15)) × 1.15            （满风归一化为 1）
 *      b = 燃料 × a                               （燃烧强度）
 *      T = 20 + 1500·b                            （炉温上限，°C）
 *      热因子  hot = smooth(750, 900, T)           （冷铁打不动）
 *      过烧    over = smooth(1200, 1400, T)        （氧化脱碳）
 *
 * 2. 锤击
 *      E = ½·m·v²
 *      totalE = E × 锤次
 *      progress = (1 − exp(−totalE/1200)) × hot      （饱和曲线：边际递减）
 *      overBlow = smooth(4, 8, totalE/1200)          （过锻）
 *
 * 3. 质量
 *      tempYield = 1 − 0.60·over
 *      blowYield = 1 − 0.35·overBlow
 *      yieldRate = progress × tempYield × blowYield
 *
 * 4. 淬火 / 退火
 *      hardness = 120 + 30·progress·(1−0.35·over)
 *                 + 淬火 ? 100·(0.4+0.6·progress)·(1−0.35·over)·hot : 0
 *      toughness = 0.92 − 淬火 ? 0.45·(0.4+0.6·progress) : 0
 *                  − 0.30·over − 0.20·(1−hot) − 0.20·overBlow
 *      淬火硬而脆；退火软而韧；退火缓冷占更长时间。
 *
 * 5. 铁耗与工时
 *      毛铁锻耗 0.30、劳铁 0.10（原文「十耗其三 / 十止耗去其一」）；
 *      过烧再加 0.15·over。铜耗 = 铁耗 × 0.10（原文「铁损其十者，铜只去其一」）。
 *      加热时间 = (min(T, 900) − 20) / (900·b)   （到锻造温度为止）
 *      锤击时间 = 锤次 / (50×60) h；冷却 = 0.10 h（淬火）/ 0.45 h（退火）
 *      日产 = 24 / 单件工时 × 成形合格率
 *
 * 物理上没有把「锤锻」当成一个万能公式；它只把宋应星反复强调的几件事
 * 变成可测的因果：先有火、再有锤、还要水火既济。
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

/** 单次冲击能 E = ½·m·v²（J）。 */
export function impactEnergy(massKg, speedMs) {
  const m = Math.max(0, Number(massKg) || 0);
  const v = Math.max(0, Number(speedMs) || 0);
  return 0.5 * m * v * v;
}

/** 炉温 → 热因子 / 过烧系数。 */
export function temperatureFactors(T) {
  return {
    hotFactor: smoothstep(CONST.forge.hotLow, CONST.forge.hotHigh, T),
    overFrac: smoothstep(CONST.forge.overT, CONST.forge.burnT, T),
  };
}

/** 累计锤击能 → 到位度（饱和曲线，边际递减）；乘上温度热因子。 */
export function forgeProgress(totalJ, hotFactor = 1) {
  const e = Math.max(0, Number(totalJ) || 0);
  const h = clamp(Number(hotFactor) || 0, 0, 1);
  return (1 - Math.exp(-e / CONST.hammer.ERef)) * h;
}

export class ChuiduanSim {
  constructor(params = {}) {
    this.p = {
      fuel: 70,
      air: 70,
      m: 5,
      v: 6,
      blows: 30,
      fire: 1,
      quench: 1,
      reuse: 0,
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
    const C = CONST, p = this.p;
    const fire = !!Number(p.fire);

    /* ---------- 炉 ---------- */
    const fuelFrac = clamp(Number(p.fuel) || 0, 0, 100) / 100;
    const airFrac = clamp(Number(p.air) || 0, 0, 100) / 100;
    const airFactor = airFrac > 0
      ? (airFrac / (airFrac + C.heat.airHalf)) * C.heat.airNorm
      : 0;
    const burn = fire ? fuelFrac * airFactor : 0;
    const T = C.ambientT + C.heat.tScale * burn;
    const { hotFactor, overFrac } = temperatureFactors(T);
    const heatRate = C.cycle.heatRateBase * burn;

    /* ---------- 锤 ---------- */
    const mass = Math.max(0, Number(p.m) || 0);
    const speed = Math.max(0, Number(p.v) || 0);
    const blows = Math.max(0, Math.floor(Number(p.blows) || 0));
    const energy = impactEnergy(mass, speed);
    const totalEnergy = energy * blows;
    const energyFrac = totalEnergy / C.hammer.ERef;
    const progress = forgeProgress(totalEnergy, hotFactor);
    const overBlow = smoothstep(C.hammer.overStart, C.hammer.overEnd, energyFrac);

    /* ---------- 质量 ---------- */
    const tempYield = 1 - C.quality.overLoss * overFrac;
    const overBlowYield = 1 - C.quality.overBlowLoss * overBlow;
    const yieldRate = progress * tempYield * overBlowYield;

    /* ---------- 淬火 / 退火 ---------- */
    const quench = !!Number(p.quench);
    const reuse = !!Number(p.reuse);
    const harden = quench
      ? C.quench.hardQuench * (0.4 + 0.6 * progress) *
        (1 - C.quench.hardOver * overFrac) * hotFactor
      : 0;
    const baseHardness = C.quench.hardBase +
      C.quench.hardForge * progress * (1 - C.quench.hardOver * overFrac);
    const hardness = baseHardness + harden;
    let toughness = C.quench.toughBase
      - (quench ? C.quench.toughQuench * (0.4 + 0.6 * progress) : 0)
      - C.quench.toughOver * overFrac
      - C.quench.toughCold * (1 - hotFactor)
      - C.quench.toughOverBlow * overBlow;
    toughness = clamp(toughness, C.quality.minToughness, 1);

    /* ---------- 料耗 ---------- */
    const baseLoss = reuse ? C.loss.reused : C.loss.raw;
    const ironLoss = fire && burn > EPS
      ? clamp(baseLoss + C.loss.overExtra * overFrac, 0, 0.95)
      : 0;
    const ironPerPiece = C.cycle.blankKg / Math.max(0.05, 1 - ironLoss);
    const copperLoss = ironLoss * C.loss.copperRatio;
    const scaleLoss = fire && burn > EPS
      ? C.loss.scaleBase + C.loss.scaleOver * overFrac
      : 0;

    /* ---------- 工时 ---------- */
    let heatTime = 0;
    if (fire && heatRate > EPS) {
      const targetT = Math.max(0, Math.min(T, C.forge.Tmin) - C.ambientT);
      heatTime = targetT / heatRate;                     // h
    }
    const hammerTime = blows / (C.hammer.blowRate * 60);  // h
    const coolTime = fire && burn > EPS
      ? (quench ? C.quench.coolQuench : C.quench.coolAnneal)
      : 0;
    const cycleH = fire && burn > EPS && heatRate > EPS
      ? heatTime + hammerTime + coolTime
      : 0;
    const cycleMin = cycleH * 60;
    const piecesPerDay = cycleH > EPS
      ? (24 / cycleH) * yieldRate
      : 0;

    /* ---------- 演示相位 ---------- */
    const phase = ((this.theta % TAU) + TAU) % TAU / TAU;

    return {
      C, p,
      fire, fuelFrac, airFrac, airFactor, burn, T, heatRate,
      hotFactor, overFrac,
      mass, speed, blows, energy, totalEnergy, energyFrac,
      progress, overBlow, tempYield, overBlowYield, yieldRate,
      quench, reuse, hardness, toughness,
      baseLoss, ironLoss, ironPerPiece, copperLoss, scaleLoss,
      heatTime, hammerTime, coolTime, cycleH, cycleMin, piecesPerDay,
      phase,
    };
  }

  derive() {
    const c = this._core();
    const C = CONST;
    const tf = (x, d = 0) => Number(x).toFixed(d);

    let status = 'ok';
    let statusLevel = 'ok';
    let bottleneck = -1;
    let statusText = '';
    let chainNote = '';

    if (!c.fire) {
      status = 'idle';
      statusLevel = 'idle';
      bottleneck = 1;
      statusText = `停火：炉温回落到 ${tf(c.T)}°C，铁坯冷下来，锤打无从谈起。`;
      chainNote = '瓶颈在<b>炉</b>：先有火，再有锤。把「炉火」打开，热才进得了铁。';
    } else if (c.burn <= EPS) {
      status = 'stalled';
      statusLevel = 'idle';
      bottleneck = 1;
      statusText = `烧不起来：燃料 ${tf(c.p.fuel)}% × 鼓风 ${tf(c.p.air)}%，燃烧强度为 0，炉温只有 ${tf(c.T)}°C。`;
      chainNote = '瓶颈在<b>炉</b>：燃料与鼓风缺一不可，两者相乘才决定炉温。';
    } else if (c.T < C.forge.Tmin) {
      status = 'underheat';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `欠热：炉温 ${tf(c.T)}°C，低于锻造下限 ${C.forge.Tmin}°C。铁坯打不动，硬打容易裂；锻打到位只有 ${tf(c.progress * 100, 0)}%。`;
      chainNote = '瓶颈在<b>炉</b>：炉温不到 900°C，锤只是把冷铁敲出裂纹。加炭、加风。';
    } else if (c.overFrac > C.quality.warnOver) {
      status = 'overburn';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `过烧：炉温 ${tf(c.T)}°C，越过 ${C.forge.overT}°C 起的氧化脱碳区；氧化烧损 ${tf(c.scaleLoss * 100, 1)}%，硬度/韧性下降，成形合格 ${tf(c.yieldRate * 100, 0)}%。`;
      chainNote = '瓶颈在<b>炉</b>：温度不是越高越好。越过 1200°C，氧化皮带走了钢的硬与韧。';
    } else if (c.blows <= 0) {
      status = 'noblow';
      statusLevel = 'idle';
      bottleneck = 2;
      statusText = `锤未动：锤击 0 次，累计能量 0 J；铁坯虽红，锻打到位 0%。`;
      chainNote = '瓶颈在<b>锤</b>：火已备好，锤还没落下。';
    } else if (c.progress < C.quality.warnProgress) {
      status = 'underworked';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `欠锤：累计 ${tf(c.totalEnergy / 1000, 2)} kJ，锤击 ${c.blows} 次，锻打到位 ${tf(c.progress * 100, 0)}%（低于 ${tf(C.quality.warnProgress * 100, 0)}%）。`;
      chainNote = '瓶颈在<b>锤</b>：锤击能量不够，铁还没打成器。加锤重、锤速或锤次，但要注意边际递减。';
    } else if (c.overBlow > C.quality.warnOverBlow) {
      status = 'overworked';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `过锻：累计 ${tf(c.totalEnergy / 1000, 2)} kJ，是参考变形功的 ${tf(c.energyFrac, 1)} 倍；铁在砧上锤过了头，韧性下降，成形合格 ${tf(c.yieldRate * 100, 0)}%。`;
      chainNote = '瓶颈在<b>砧</b>：锤过头，表面冷作硬化、氧化皮加重，反而伤韧性。';
    } else {
      status = 'ok';
      const treatment = c.quench ? '淬火' : '退火';
      statusText = `正常：炉温 ${tf(c.T)}°C，锤击 ${c.blows} 次 × ${tf(c.energy, 0)} J，锻打到位 ${tf(c.progress * 100, 0)}%，${treatment}后 ${tf(c.hardness)} HB、韧性 ${tf(c.toughness * 100, 0)} 分；成形合格 ${tf(c.yieldRate * 100, 0)}%，约 ${tf(c.piecesPerDay, 1)} 件/日。`;
      chainNote = '五环全通：毛铁 → 炉 → 锤 → 砧 → 器。没有单一瓶颈（−1）。';
    }

    return {
      // READOUTS 全部 id
      furnaceT: c.T,
      energy: c.energy,
      totalEnergy: c.totalEnergy,
      blows: c.blows,
      progress: c.progress,
      yieldRate: c.yieldRate,
      hardness: c.hardness,
      toughness: c.toughness,
      scaleLoss: c.scaleLoss,
      ironLoss: c.ironLoss,
      ironPerPiece: c.ironPerPiece,
      copperLoss: c.copperLoss,
      cycleMin: c.cycleMin,
      piecesPerDay: c.piecesPerDay,

      // 诊断量
      status, statusText, statusLevel, bottleneck, chainNote,
      phase: c.phase,
      fire: c.fire,
      burn: c.burn,
      airFactor: c.airFactor,
      fuelFrac: c.fuelFrac,
      airFrac: c.airFrac,
      hotFactor: c.hotFactor,
      overFrac: c.overFrac,
      overBlow: c.overBlow,
      energyFrac: c.energyFrac,
      tempYield: c.tempYield,
      overBlowYield: c.overBlowYield,
      quench: c.quench,
      reuse: c.reuse,
      baseLoss: c.baseLoss,
      heatRate: c.heatRate,
      heatTime: c.heatTime,
      hammerTime: c.hammerTime,
      coolTime: c.coolTime,
      cycleH: c.cycleH,
      blankKg: CONST.cycle.blankKg,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    const c = this._core();
    const active = c.fire && c.burn > EPS && c.blows > 0 && c.energy > 0;
    // 演示中锤的摆动快慢跟锤速走（E）：默认 6 m/s 时周期 2.4 s。
    const swingSpeed = Math.max(1, c.speed);
    const period = CONST.visual.period * CONST.visual.refSpeed / swingSpeed;
    this.omega = active ? TAU / period : 0;
    this.theta += this.omega * dt;
    if (this.theta >= TAU) this.theta %= TAU;
    this.time += dt;
  }

  drainImpacts() { return []; }

  /**
   * 预热：把演示推进一个完整周期，并让锤停在抬起的位置；
   * 真实读数仍由参数直接算，不受动画相位影响。
   */
  spinUp(seconds = 60) {
    const ts = this.timeScale;
    const paused = this.paused;
    this.timeScale = 1;
    this.paused = false;
    this.step(seconds);
    this.timeScale = ts;
    this.paused = paused;
    // theta = 0 时锤在最高点（见 build.js 的起落函数）
    this.theta = 0;
    this.omega = 0;
  }
}
