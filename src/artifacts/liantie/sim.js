/**
 * 炼铁（生熟炼铁炉）仿真
 *
 * 主线：
 *   铁矿 + 木炭 → 生铁炉 → 生铁 → 炒铁（方塘/熟铁炉）→ 熟铁
 *
 * 除注明外，以下全部是 E 级复原值（常数详见 data.js 的 CONST 注释）：
 *
 * 1. 炉温（燃料 × 风量）
 *      a = air/(air + 0.15) × 1.15                         （风量因子，满风=1）
 *      f = 1/ratio（炭/矿），F = f(1+0.5)/(f+0.5)            （燃料因子，ratio=1 时=1）
 *      T = min(1700, 25 + 1350 · F · a)                     （炉温 °C）
 *    温度窗口 W(T)：
 *      1050 → 1200 上升，1200–1400 平顶，1400 → 1600 下降，1600 以上保底 0.35。
 *    出铁水门槛：T ≥ 1150 °C。
 *
 * 2. 矿石 → 生铁
 *      charcoal = ore / ratio
 *      coverage = charcoal / (ore · 0.85) = 1/(ratio · 0.85)
 *      carbonF  = smooth(0.60, 1.05, coverage)
 *      redFactor = (T ≥ 1150) ? W(T)·carbonF : 0            （不到门槛不算已还原）
 *      pigIron  = ore · 0.50 · 0.90 · redFactor
 *      slag     = ore · 0.50 + charcoal · 0.04 + ore · 0.50 · (1 − redFactor)
 *
 * 3. 生铁 → 熟铁（氧化脱碳）
 *      k = 0.65 · (0.25 + 0.75 · stir)                      [1/min]
 *      C = 4.2% · exp(−k · t)                               （含碳量 %）
 *      brittle = smooth(0.10, 0.60, C)                       （欠炒脆性 0–1）
 *      burn    = 0.40 · smooth(10, 45, t) · (0.4 + 0.6 · stir)
 *      wrought = pigIron · (1 − 0.042) · (1 − brittle) · (1 − burn)
 *    于是熟铁量对时间非单调：时间短，C 高、脆；时间长，burn 大、铁损。
 *
 * 4. 产率
 *      ironYield   = pigIron / (ore · 0.50)
 *      wroughtYield = wrought / (pigIron · (1 − 0.042))
 *      chainYield  = wrought / (ore · 0.50)
 *      pigPerDay   = pigIron × 6；wroughtPerDay = wrought × 6
 *      6 来自原文「每旦昼六时，一时出铁一陀」的计数；把它当每日六炉次是 E 级读法。
 */
import { CONST } from './data.js';

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** 三次 smoothstep：x≤a 为 0，x≥b 为 1。 */
export function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/** 风量因子：满风 100% 归一化为 1。 */
export function airFactorOf(airFrac) {
  const f = clamp(Number(airFrac) || 0, 0, 1);
  return f <= 0 ? 0 : (f / (f + CONST.heat.airHalf)) * (1 + CONST.heat.airHalf);
}

/** 燃料因子：由炭矿比 1/ratio 归一化，ratio=1 时为 1。 */
export function fuelFactorOf(ratio) {
  const f = 1 / Math.max(Number(ratio) || 1e-6, 1e-6);
  const k = CONST.heat.fuelHalf;
  return (f * (1 + k)) / (f + k);
}

/**
 * 温度窗口 W(T)：1050→1200 上升，1200–1400 平顶，1400→1600 下降，
 * 1600 以上保底 0.35（过烧但未到完全不能用）。
 */
export function temperatureWindow(T) {
  const C = CONST.heat;
  if (!(T > C.winLowT)) return 0;
  if (T < C.winOptLowT) return smooth(C.winLowT, C.winOptLowT, T);
  if (T <= C.winOptHighT) return 1;
  if (T < C.winHighT) {
    return 1 - (1 - C.winHighFloor) * smooth(C.winOptHighT, C.winHighT, T);
  }
  return C.winHighFloor;
}

/** 炭量因子：炭/矿比不足时还原不完全。 */
export function carbonFactorOf(ratio) {
  const coverage = 1 / (Math.max(Number(ratio) || 1e-6, 1e-6) * CONST.ore.carbonNeed);
  return smooth(CONST.ore.carbonStart, CONST.ore.carbonFull, coverage);
}

/** 炒后含碳量（%）：C = C0 · exp(−k·t)。 */
export function carbonAfterStir(cookMin, stirFrac) {
  const t = Math.max(0, Number(cookMin) || 0);
  const s = clamp(Number(stirFrac) || 0, 0, 1);
  const k = CONST.puddle.decarbRate * (CONST.puddle.stirBase + CONST.puddle.stirGain * s);
  return CONST.pig.carbonPct * Math.exp(-k * t);
}

/** 欠炒脆性（0–1）：含碳越高越脆。 */
export function brittleOf(carbonPct) {
  return smooth(CONST.puddle.brittleStart, CONST.puddle.brittleEnd, carbonPct);
}

/** 过炒铁损（0–1）。 */
export function burnFractionOf(cookMin, stirFrac) {
  const t = Math.max(0, Number(cookMin) || 0);
  const s = clamp(Number(stirFrac) || 0, 0, 1);
  const over = smooth(CONST.puddle.burnStartMin, CONST.puddle.burnEndMin, t);
  return CONST.puddle.burnMax * over *
    (CONST.puddle.burnStirBase + CONST.puddle.burnStirGain * s);
}

export class LiantieSim {
  constructor(params = {}) {
    this.p = {
      ore: 1200,
      ratio: 1.0,
      air: 65,
      cook: 8,
      stir: 70,
      fire: 1,
      blast: 1,
      ...params,
    };
    this.theta = 0;
    this.omega = 0;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
  }

  set(key, value) { this.p[key] = value; }

  /** 核心计算：与动画相位无关，derive 与 step 共用。 */
  _core() {
    const C = CONST, p = this.p;

    const ore = Math.max(0, Number(p.ore) || 0);
    const ratio = Math.max(0.05, Number(p.ratio) || 0.05);
    const airPct = clamp(Number(p.air) || 0, 0, 100);
    const airFrac = airPct / 100;
    const cook = Math.max(0, Number(p.cook) || 0);
    const stir = clamp(Number(p.stir) || 0, 0, 100) / 100;
    const fireOn = !!p.fire;
    const blastOn = !!p.blast;

    /* ---------- 炉：燃料 × 风量 ---------- */
    const a = blastOn ? airFactorOf(airFrac) : 0;
    const F = fuelFactorOf(ratio);
    const combustionOn = fireOn && a > 1e-9;
    const burnPower = fireOn ? F * a : 0;
    const furnaceT = combustionOn
      ? Math.min(C.heat.capT, C.ambientT + C.heat.tScale * burnPower)
      : C.ambientT;
    const tempW = combustionOn ? temperatureWindow(furnaceT) : 0;
    const smelt = combustionOn && furnaceT >= C.heat.meltT;

    /* ---------- 矿 → 生铁 ---------- */
    const charcoal = ore / ratio;
    const carbonCoverage = ore > 1e-9
      ? charcoal / (ore * C.ore.carbonNeed)
      : 0;
    const carbonF = carbonFactorOf(ratio);
    // 不到出铁门槛时，本模型不计已还原铁：矿石仍按未还原计入炉渣。
    const redFactor = smelt ? tempW * carbonF : 0;
    const oreFe = ore * C.ore.feFrac;
    const pigIron = oreFe * C.ore.recovery * redFactor;
    const ironYield = oreFe > 1e-9 ? pigIron / oreFe : 0;

    const unredFe = oreFe * (1 - redFactor);
    const gangue = ore * (1 - C.ore.feFrac);
    const ash = charcoal * C.ore.ashFrac;
    const slag = gangue + ash + unredFe;

    /* ---------- 生铁 → 熟铁（炒炼） ---------- */
    const ironMass = pigIron * (1 - C.pig.carbonPct / 100);
    const puddleOn = combustionOn && smelt && pigIron > 1e-9;
    const decarbK = C.puddle.decarbRate *
      (C.puddle.stirBase + C.puddle.stirGain * stir);
    const decarbX = puddleOn ? 1 - Math.exp(-decarbK * cook) : 0;
    const carbonPct = puddleOn ? C.pig.carbonPct * (1 - decarbX) : 0;
    const brittle = puddleOn ? brittleOf(carbonPct) : 0;
    const quality = 1 - brittle;
    const burn = puddleOn ? burnFractionOf(cook, stir) : 0;
    const wroughtIron = puddleOn ? ironMass * quality * (1 - burn) : 0;
    const wroughtYield = ironMass > 1e-9 ? wroughtIron / ironMass : 0;
    const chainYield = oreFe > 1e-9 ? wroughtIron / oreFe : 0;

    const pigPerDay = pigIron * C.pig.tapsPerDay;
    const wroughtPerDay = wroughtIron * C.pig.tapsPerDay;

    return {
      C, p,
      ore, ratio, airPct, airFrac, cook, stir, fireOn, blastOn,
      airFactor: a, fuelFactor: F, combustionOn, burnPower,
      furnaceT, tempW, smelt,
      charcoal, carbonCoverage, carbonF, redFactor, oreFe,
      pigIron, ironYield, unredFe, gangue, ash, slag,
      puddleOn, ironMass, decarbK, decarbX, carbonPct, brittle, quality,
      burn, wroughtIron, wroughtYield, chainYield, pigPerDay, wroughtPerDay,
    };
  }

  derive() {
    const c = this._core();
    const C = CONST;
    const tf = (x, n = 0) => Number(x).toFixed(n);

    let status = 'ok';
    let statusLevel = 'ok';
    let bottleneck = -1;
    let statusText = '';
    let chainNote = '';

    if (c.ore <= 1e-9) {
      status = 'no-ore';
      statusLevel = 'idle';
      bottleneck = 0;
      statusText = '没有装矿：炉里只有炭，再旺也炼不出铁。';
      chainNote = '瓶颈在<b>矿</b>：链头没有料，后面的炉与炒铁都停。';
    } else if (!c.fireOn) {
      status = 'cold';
      statusLevel = 'idle';
      bottleneck = 2;
      statusText = `停火：炉温回落到 ${tf(C.ambientT)} °C；矿石不熔、不出铁，炒铁也无从谈起。`;
      chainNote = '瓶颈在<b>炉</b>：把「起火」打开，热才进得了炉料。';
    } else if (!c.blastOn || c.airFactor <= 1e-9) {
      status = 'no-air';
      statusLevel = 'idle';
      bottleneck = 2;
      statusText = `停风：没有空气，木炭烧不起来，炉温只有 ${tf(C.ambientT)} °C。`;
      chainNote = '瓶颈在<b>炉</b>：火与风缺一不可；把「鼓风」打开。';
    } else if (!c.smelt) {
      // 炭少矿多时，既缺燃料又缺还原剂；优先把瓶颈指到「炭」。
      if (c.ratio > 1.25 || c.carbonCoverage < C.ore.carbonStart) {
        status = 'starved';
        statusLevel = 'warn';
        bottleneck = 1;
        statusText = `矿多炭少：矿炭比 ${tf(c.ratio, 2)}，木炭 ${tf(c.charcoal)} kg，炉温 ${tf(c.furnaceT)} °C，还不到 ${C.heat.meltT} °C 的出铁门槛；炭不够，矿石里的铁还原不出来。`;
        chainNote = '瓶颈在<b>炭</b>：矿炭比越大，炭越少；既烧不到温，也没有足够的炭去夺氧。把矿炭比往 1.0 附近调。';
      } else {
        status = 'underfire';
        statusLevel = 'warn';
        bottleneck = 2;
        statusText = `欠火：炉温 ${tf(c.furnaceT)} °C，低于 ${C.heat.meltT} °C 的出铁门槛；风量因子只有 ${tf(c.airFactor * 100, 0)}%。矿石还没化成铁水。`;
        chainNote = '瓶颈在<b>炉</b>：风量不够，火就烧不到温。加风、加炭，或把矿炭比调小。';
      }
    } else if (c.furnaceT > C.heat.winOptHighT) {
      status = 'overburn';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `过烧：炉温 ${tf(c.furnaceT)} °C，越过 ${C.heat.winOptHighT} °C 的平台；温度窗口降到 ${tf(c.tempW * 100, 0)}%，每炉生铁只剩 ${tf(c.pigIron)} kg，炉渣 ${tf(c.slag)} kg。`;
      chainNote = '瓶颈在<b>炉</b>：炭太多、风太大，炉温冲过窗口；铁被氧化，炉衬也受不了。把矿炭比调大或风调小。';
    } else if (c.furnaceT < C.heat.winOptLowT) {
      status = 'edge';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `炉温刚过门槛：${tf(c.furnaceT)} °C（平台下沿 ${C.heat.winOptLowT} °C），温度窗口 ${tf(c.tempW * 100, 0)}%；每炉生铁 ${tf(c.pigIron)} kg，铁损风险高。`;
      chainNote = '瓶颈在<b>炉</b>：温度刚够出铁，还没进最佳平台。加一点风或炭，让炉温站上 1200 °C。';
    } else if (c.carbonF < 0.999) {
      status = 'carbonshort';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `炭量因子只有 ${tf(c.carbonF * 100, 0)}%：矿炭比 ${tf(c.ratio, 2)}，炭量不足以把矿里的铁完全还原；每炉生铁 ${tf(c.pigIron)} kg，炉渣升到 ${tf(c.slag)} kg。`;
      chainNote = '瓶颈在<b>炭</b>：温度够了，但炭/矿比还不够。把矿炭比往 1.0 附近调。';
    } else if (c.pigIron <= 1e-9) {
      status = 'empty';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = '没有生铁：炉温与炉料都不到位，出铁口没有铁水。';
      chainNote = '瓶颈在<b>生铁</b>：前面的矿、炭、炉有一环没跟上。';
    } else if (c.brittle >= 0.15) {
      status = 'undercooked';
      statusLevel = 'warn';
      bottleneck = 4;
      statusText = `欠炒：炒后含碳 ${tf(c.carbonPct, 2)}%，脆性 ${tf(c.brittle * 100, 0)}%，每炉熟铁只剩 ${tf(c.wroughtIron)} kg；铁还脆，不能当熟铁用。`;
      chainNote = '瓶颈在<b>熟铁</b>：柳棍搅得不够久，碳没脱干净。延长炒炼时间或加大搅拌。';
    } else if (c.burn > 0.05) {
      status = 'overcooked';
      statusLevel = 'warn';
      bottleneck = 4;
      statusText = `过炒：炒炼 ${tf(c.cook, 1)} min，过炒铁损 ${tf(c.burn * 100, 1)}%，每炉熟铁降到 ${tf(c.wroughtIron)} kg；时间越长，铁损越多。`;
      chainNote = '瓶颈在<b>熟铁</b>：炒过头，铁被氧化成渣。把时间收回 8–12 min 的窗口。';
    } else {
      status = 'ok';
      statusLevel = 'ok';
      bottleneck = -1;
      statusText = `炉温 ${tf(c.furnaceT)} °C，每炉生铁 ${tf(c.pigIron)} kg；炒 ${tf(c.cook, 1)} min 后含碳 ${tf(c.carbonPct, 2)}%，每炉熟铁 ${tf(c.wroughtIron)} kg，整链收率 ${tf(c.chainYield * 100, 1)}%。`;
      chainNote = `矿 ${tf(c.ore)} kg → 炭 ${tf(c.charcoal)} kg → 炉 ${tf(c.furnaceT)} °C → 生铁 ${tf(c.pigIron)} kg → 炒 ${tf(c.cook, 1)} min → 熟铁 ${tf(c.wroughtIron)} kg。没有单一瓶颈（−1）。`;
    }

    return {
      // READOUTS 的全部 id
      furnaceT: c.furnaceT,
      air: c.airPct,
      charcoal: c.charcoal,
      ratio: c.ratio,
      pigIron: c.pigIron,
      ironYield: c.ironYield,
      slag: c.slag,
      carbon: c.carbonPct,
      brittle: c.brittle,
      burnLoss: c.burn,
      wroughtIron: c.wroughtIron,
      wroughtYield: c.wroughtYield,
      chainYield: c.chainYield,
      pigPerDay: c.pigPerDay,
      wroughtPerDay: c.wroughtPerDay,

      // 诊断量
      status,
      statusText,
      statusLevel,
      bottleneck,
      chainNote,
      airFactor: c.airFactor,
      fuelFactor: c.fuelFactor,
      burnPower: c.burnPower,
      combustionOn: c.combustionOn,
      tempW: c.tempW,
      smelt: c.smelt,
      carbonF: c.carbonF,
      carbonCoverage: c.carbonCoverage,
      redFactor: c.redFactor,
      oreFe: c.oreFe,
      ironMass: c.ironMass,
      unredFe: c.unredFe,
      gangue: c.gangue,
      ash: c.ash,
      decarbK: c.decarbK,
      decarbX: c.decarbX,
      quality: c.quality,
      puddleOn: c.puddleOn,
      fireOn: c.fireOn,
      blastOn: c.blastOn,
      ore: c.ore,
      cook: c.cook,
      stir: c.stir,
      tapsPerDay: C.pig.tapsPerDay,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    const c = this._core();
    this.omega = c.combustionOn ? 0.6 + 3.0 * c.airFactor : 0;
    this.theta += this.omega * dt;
    if (this.theta >= Math.PI * 2) this.theta %= Math.PI * 2;
    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：让时间和相位先走一段，页面一打开就有转动。 */
  spinUp(seconds = 60) {
    const ts = this.timeScale;
    const paused = this.paused;
    this.timeScale = 1;
    this.paused = false;
    this.step(seconds);
    this.timeScale = ts;
    this.paused = paused;
    if (this.theta >= Math.PI * 2) this.theta %= Math.PI * 2;
  }
}
