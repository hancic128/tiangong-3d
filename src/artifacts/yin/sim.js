/**
 * 银（《天工开物·五金第十四·银》）仿真
 *
 * 主线：
 *   礁砂 + 栗木炭 → 土墩炉熔成「银隐铅中」的团 → 分金炉（虾蟆炉）灰吹
 *   → 铅氧化成铅灰沉底 → 生银 → 成色 / 称量
 *
 * 除注明外，以下全部是 E 级复原值（常数详见 data.js 的 CONST 注释）：
 *
 * 1. 熔炼炉（燃料 × 风量）
 *      a = air/(air + 0.15) × 1.15                        （风量因子，满风 = 1）
 *      F = f(1+0.5)/(f+0.5)，f = 栗木炭量/200 斤          （燃料因子，200 斤 = 1）
 *      T = min(1450, 25 + 1250 · F · a)                   （熔炼炉温 °C）
 *    温度窗口 W(T)：900 → 1050 上升，1050–1250 平顶，1250 → 1400 下降，
 *      1400 以上保底 0.40。T ≥ 900 °C 才熔成团。
 *
 * 2. 礁砂 → 团（银隐铅中）
 *      矿中银   = 装料斗数 × 品位(两/斗) × 0.0373 kg/两     （品位 A，换算 C）
 *      入炉铅   = 礁重 × 0.1061（自带，E）+ 礁重 × 配铅比/100（外购，A 楚雄法）
 *      载银充足度 = smooth(0.35, 0.85, 入炉铅 ÷ (矿中银 × 18))   （E）
 *      团中银 = 矿中银 × 熔化率 × 0.92 × 载银充足度
 *      团中铅 = 入炉铅 × 熔化率 × 0.92 × 0.97
 *      团重   = 团中银 + 团中铅 + 伴生金属
 *    默认工况：团 ≈ 59.7 kg ≈ 100 斤（原文「礁砂二石熔出團約重百斤」的计数）
 *
 * 3. 灰吹（分金炉 / 虾蟆炉）：铅氧化成 PbO，银留下来
 *      T₂ = min(1150, 25 + 1000 × 吹风因子)                （分金炉温 °C）
 *      氧化能力 = smooth(780, 860, T₂)                     （E，低于 860 铅氧化不起来）
 *      银侵蚀因子 = smooth(960, 1100, T₂)                  （E，960 ≈ 银熔点）
 *      k = 0.18 × 吹风因子 × 氧化能力                      [1/min]（E）
 *      残余铅 = 团中铅 · exp(−k · t)                        （E）
 *      「铅气净尽」判据：残余铅 ≤ 2% × 团中银 → 洁净时刻
 *          t_clean = ln(团中铅 / (0.02 × 团中银)) / k
 *      过吹银损（洁净之后仍继续吹）：
 *          agBurn = 1 − exp(−(0.003 + 0.012 × 银侵蚀因子) · max(0, t − t_clean))
 *          得银 = 团中银 × (1 − agBurn)；其中 25% 的损失留成氧化银（E）
 *      成色 = 得银 ÷ (得银 + 残余铅 + 氧化银 + 其他杂质)
 *    于是成色与得银对吹炼时间都是非单调的：欠吹残铅高，过吹银被铅灰带走。
 *
 * 4. 铅灰
 *      氧化铅质量 = 被氧化的铅 × 1.0773（M(PbO)/M(Pb)，C）
 *      多出来的 7.7% 质量是从空气里来的氧——这一步是氧化，不是还原。
 */
import { CONST } from './data.js';

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** 三次 smoothstep：x ≤ a 为 0，x ≥ b 为 1。 */
export function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/** 风量因子：满风 100% 归一化为 1。 */
export function airFactorOf(airFrac) {
  const f = clamp(Number(airFrac) || 0, 0, 1);
  return f <= 0 ? 0 : (f / (f + CONST.smelt.airHalf)) * (1 + CONST.smelt.airHalf);
}

/** 燃料因子：栗木炭 200 斤时为 1。 */
export function fuelFactorOf(charcoalJin) {
  const ref = CONST.smelt.charcoalRef;
  const f = Math.max(Number(charcoalJin) || 0, 0) / ref;
  const k = CONST.smelt.fuelHalf;
  return (f * (1 + k)) / (f + k);
}

/** 熔炼炉温度窗口 W(T)。 */
export function temperatureWindow(T) {
  const C = CONST.smelt;
  if (!(T > C.winLowT)) return 0;
  if (T < C.winOptLowT) return smooth(C.winLowT, C.winOptLowT, T);
  if (T <= C.winOptHighT) return 1;
  if (T < C.winHighT) {
    return 1 - (1 - C.winHighFloor) * smooth(C.winOptHighT, C.winHighT, T);
  }
  return C.winHighFloor;
}

/**
 * 载银充足度：铅够不够当「船」把银从渣里带进团。
 * ratio = 入炉铅 ÷ (矿中银 × carrierK)
 */
export function leadSufficiency(ratio) {
  return smooth(0.35, 0.85, clamp(Number(ratio) || 0, 0, 10));
}

/** 分金炉温度（°C）。 */
export function cupelTemperature(blowAirFrac) {
  const a = airFactorOf(blowAirFrac);
  return Math.min(CONST.cupel.capT, CONST.ambientT + CONST.cupel.tScale * a);
}

/** 铅的氧化能力（0–1）：低于 860 °C 铅氧化不起来。 */
export function oxidationFactor(T2) {
  return smooth(CONST.cupel.oxLowT, CONST.cupel.oxFullT, T2);
}

/** 银被铅灰侵蚀的因子（0–1）：960 °C 以下基本不侵蚀。 */
export function silverAttackFactor(T2) {
  return smooth(CONST.cupel.agLowT, CONST.cupel.agHighT, T2);
}

/** 吹炼 k（1/min）。 */
export function oxidationRate(blowAirFrac, T2) {
  return CONST.cupel.k0 * airFactorOf(blowAirFrac) * oxidationFactor(T2);
}

/** 残余铅（kg）：团中铅 × exp(−k·t)。 */
export function residualLead(pbButton, k, tMin) {
  if (pbButton <= 0) return 0;
  return pbButton * Math.exp(-k * Math.max(0, Number(tMin) || 0));
}

/** 「铅气净尽」的洁净时刻（min）。 */
export function cleanPoint(pbButton, agButton, k) {
  if (!(pbButton > 0) || !(agButton > 0) || !(k > 0)) return Infinity;
  return Math.log(pbButton / (CONST.cupel.oxResid * agButton)) / k;
}

/** 过吹银损比例（0–1）。 */
export function agBurnFraction(tMin, tClean, T2) {
  const rate = CONST.cupel.kAg + CONST.cupel.kAgHot * silverAttackFactor(T2);
  const over = Math.max(0, (Number(tMin) || 0) - tClean);
  if (!Number.isFinite(over)) return 0;
  return 1 - Math.exp(-rate * over);
}

/** 成色（0–1）。 */
export function finenessOf(agMetal, pbLeft, agOx, otherLeft) {
  const total = agMetal + pbLeft + agOx + otherLeft;
  return total > 1e-12 ? agMetal / total : 0;
}

export class YinSim {
  constructor(params = {}) {
    this.p = {
      charge: 20,
      grade: 4,
      leadRatio: 0,
      charcoal: 200,
      wind: 70,
      blow: 50,
      blowAir: 60,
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

    const charge = Math.max(0, Number(p.charge) || 0);
    const grade = Math.max(0, Number(p.grade) || 0);
    const leadRatio = Math.max(0, Number(p.leadRatio) || 0);
    const charcoalJin = Math.max(0, Number(p.charcoal) || 0);
    const windPct = clamp(Number(p.wind) || 0, 0, 100);
    const blowMin = Math.max(0, Number(p.blow) || 0);
    const blowAirPct = clamp(Number(p.blowAir) || 0, 0, 100);
    const fireOn = !!p.fire;
    const blastOn = !!p.blast;

    /* ---------- 矿：礁砂 → 矿中银、入炉铅 ---------- */
    const oreKg = charge * C.douKg;
    const silverOre = charge * grade * C.liangKg;
    const oreLead = oreKg * C.smelt.oreLeadFrac;
    const addedLead = oreKg * (leadRatio / 100);
    const totalLead = oreLead + addedLead;
    const charcoalKg = charcoalJin * C.mingJinKg;

    /* ---------- 炉：燃料 × 风量 ---------- */
    const a = blastOn ? airFactorOf(windPct / 100) : 0;
    const F = fuelFactorOf(charcoalJin);
    const combustionOn = fireOn && a > 1e-9;
    const furnaceT = combustionOn
      ? Math.min(C.smelt.capT, C.ambientT + C.smelt.tScale * F * a)
      : C.ambientT;
    const tempW = combustionOn ? temperatureWindow(furnaceT) : 0;
    const melt = furnaceT >= C.smelt.meltT ? tempW : 0;

    /* ---------- 铅：熔成团（银隐铅中） ---------- */
    const needLead = silverOre * C.smelt.carrierK;
    const leadRatioActual = needLead > 1e-12 ? totalLead / needLead : 10;
    const leadSuff = leadSufficiency(leadRatioActual);

    const agButton = silverOre * melt * C.smelt.yield * leadSuff;
    const pbButton = totalLead * melt * C.smelt.yield * C.smelt.leadJoin;
    const otherButton = oreKg * C.smelt.oreOtherFrac * melt * C.smelt.yield;
    const button = agButton + pbButton + otherButton;
    const slag = oreKg + addedLead - button + charcoalKg * C.smelt.charcoalAsh;

    /* ---------- 吹：分金炉灰吹 ---------- */
    const blowAirFrac = blowAirPct / 100;
    const a2 = blastOn ? airFactorOf(blowAirFrac) : 0;
    const blowT = a2 > 1e-9
      ? Math.min(C.cupel.capT, C.ambientT + C.cupel.tScale * a2)
      : C.ambientT;
    const oxF = oxidationFactor(blowT);
    const agF = silverAttackFactor(blowT);
    const k = oxidationRate(blowAirFrac, blowT);

    const pbLeft = residualLead(pbButton, k, blowMin);
    const otherLeft = otherButton * Math.exp(-k * C.cupel.kOther * blowMin);
    const pbOxidized = Math.max(0, pbButton - pbLeft);
    const pbOxide = pbOxidized * C.cupel.pbO;

    const tClean = cleanPoint(pbButton, agButton, k);
    const agBurn = agBurnFraction(blowMin, tClean, blowT);
    const agMetal = agButton * (1 - agBurn);
    const agOx = agButton * agBurn * C.cupel.agOxShare;
    const agLoss = agButton - agMetal;

    const fineness = finenessOf(agMetal, pbLeft, agOx, otherLeft);
    const agYield = silverOre > 1e-12 ? agMetal / silverOre : 0;
    const silverLiang = C.liangKg > 0 ? agMetal / C.liangKg : 0;

    const leadClean = agButton > 0 && pbLeft <= C.cupel.oxResid * agButton;

    return {
      C, p,
      charge, grade, leadRatio, charcoalJin, windPct, blowMin, blowAirPct,
      fireOn, blastOn,
      oreKg, silverOre, oreLead, addedLead, totalLead, charcoalKg,
      airFactor: a, fuelFactor: F, combustionOn, furnaceT, tempW, melt,
      needLead, leadRatioActual, leadSuff,
      agButton, pbButton, otherButton, button, slag,
      blowAirFrac, airFactor2: a2, blowT, oxF, agF, k,
      pbLeft, otherLeft, pbOxidized, pbOxide,
      tClean, agBurn, agMetal, agOx, agLoss,
      fineness, agYield, silverLiang, leadClean,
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

    if (c.charge <= 1e-9) {
      status = 'no-ore';
      statusLevel = 'idle';
      bottleneck = 0;
      statusText = '没有装礁砂：炉里只有炭，再旺也熔不出团。';
      chainNote = '瓶颈在<b>矿</b>：链头没有料，后面的炉、铅、吹、银都停。';
    } else if (!c.fireOn) {
      status = 'cold';
      statusLevel = 'idle';
      bottleneck = 1;
      statusText = `停火：熔炼炉温回落到 ${tf(C.ambientT)} °C；礁砂熔不成团，铅团、灰吹、成银全部归零。`;
      chainNote = '瓶颈在<b>炉</b>：把「起火」打开，热才进得了炉料。';
    } else if (!c.blastOn) {
      status = 'no-air';
      statusLevel = 'idle';
      bottleneck = 1;
      statusText = `停风：风箱停摆，熔炼炉与分金炉同时失去空气；熔炼炉温只有 ${tf(C.ambientT)} °C，铅也氧化不了。`;
      chainNote = '瓶颈在<b>炉</b>：风箱在墙背，两三个人拉一辈子；风停则两炉同熄。';
    } else if (c.furnaceT > C.smelt.winOptHighT) {
      status = 'overfire';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `过热：熔炼炉温 ${tf(c.furnaceT)} °C，越过 ${C.smelt.winOptHighT} °C 的平台；温度窗口降到 ${tf(c.tempW * 100, 0)}%，团只剩 ${tf(c.button, 1)} kg。`;
      chainNote = '瓶颈在<b>炉</b>：风太大或炭太多，土墩炉受不了；把鼓风或栗木炭调回来。';
    } else if (c.melt < 0.6) {
      const starved = c.charcoalJin < C.smelt.charcoalRef * 0.8;
      status = 'underfire';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = starved
        ? `欠火：栗木炭只有 ${tf(c.charcoalJin)} 斤，熔炼炉温 ${tf(c.furnaceT)} °C，温度窗口只剩 ${tf(c.tempW * 100, 0)}%，礁砂熔不成团（团仅 ${tf(c.button, 1)} kg）。`
        : `欠火：熔炼炉温 ${tf(c.furnaceT)} °C，温度窗口只有 ${tf(c.tempW * 100, 0)}%，礁砂只熔出 ${tf(c.button, 1)} kg 的团；温度窗口 ${C.smelt.winLowT}–${C.smelt.winOptLowT} °C 才开始有产出。`;
      chainNote = '瓶颈在<b>炉</b>：炉温是「栗木炭 × 风量」乘出来的；加栗木炭、加风，或把鼓风调大。';
    } else if (c.button <= 1e-9) {
      status = 'nobutton';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = '没有铅团：炉温与炉料不到位，「银隐铅中」的那一団没有结成。';
      chainNote = '瓶颈在<b>铅</b>：前面的矿与炉有一环没跟上。';
    } else if (c.leadSuff < 0.98) {
      status = 'shortlead';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `铅不足载银：矿中银 ${tf(c.silverOre, 2)} kg，按每 kg 银约 ${tf(C.smelt.carrierK, 0)} kg 铅计需要 ${tf(c.needLead, 1)} kg 铅，实际入炉 ${tf(c.totalLead, 1)} kg；载银充足度只有 ${tf(c.leadSuff * 100, 0)}%，约 ${tf((1 - c.leadSuff) * 100, 0)}% 的银留在渣里。`;
      chainNote = '瓶颈在<b>铅</b>：铅是载银的船。这正是楚雄遇到的问题——「彼硐砂鉛氣甚少，向諸郡購鉛佐煉」；把「配铅」调到 200。';
    } else if (c.blowMin <= 1e-9) {
      status = 'noblow';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = '没有吹炼：铅还没有氧化，坩里仍是铅与银的合金，「世宝」出不来。';
      chainNote = '瓶颈在<b>吹</b>：把「吹炼时间」从 0 拖起来，让柳枝照出铅气。';
    } else if (c.blowT < C.cupel.oxFullT) {
      status = 'lowheat';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `火色未到：分金炉温只有 ${tf(c.blowT)} °C（氧化能力饱和在 ${C.cupel.oxFullT} °C），氧化速率 ${tf(c.k * 1000, 1)}‰ /min；${tf(c.blowMin, 0)} min 后残余铅还有 ${tf(c.pbLeft, 1)} kg，成色只有 ${tf(c.fineness * 100, 1)}%。`;
      chainNote = '瓶颈在<b>吹</b>：原文「透一门以辨火色」——火色不到，铅根本不动；把「吹风」调大。';
    } else if (!c.leadClean) {
      status = 'underblow';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `欠吹：吹炼 ${tf(c.blowMin, 0)} min，残余铅还有 ${tf(c.pbLeft, 2)} kg（约为团中银的 ${tf(c.pbLeft / Math.max(c.agButton, 1e-9) * 100, 1)}%），成色只有 ${tf(c.fineness * 100, 1)}%；「鉛氣淨盡」还没到。`;
      chainNote = '瓶颈在<b>吹</b>：欠吹则残铅高；延长吹炼时间，或加大吹风让氧化快些。';
    } else if (c.agBurn > 0.04) {
      status = 'overblow';
      statusLevel = 'warn';
      bottleneck = 4;
      statusText = `过吹：铅气早已净尽（洁净点约 ${tf(c.tClean, 1)} min），却还吹到 ${tf(c.blowMin, 0)} min；银被铅灰带走 ${tf(c.agLoss, 3)} kg，得银降到 ${tf(c.agMetal, 2)} kg，成色 ${tf(c.fineness * 100, 1)}%。`;
      chainNote = '瓶颈在<b>银</b>：吹过了头，熔融的铅灰会把银溶走；把吹炼时间收回窗口内。';
    } else {
      status = 'ok';
      statusLevel = 'ok';
      bottleneck = -1;
      statusText = `熔炼炉温 ${tf(c.furnaceT)} °C（窗口 ${tf(c.tempW * 100, 0)}%），熔出团 ${tf(c.button, 1)} kg；分金炉温 ${tf(c.blowT)} °C，吹炼 ${tf(c.blowMin, 0)} min 后残余铅 ${tf(c.pbLeft, 3)} kg，得银 ${tf(c.agMetal, 2)} kg（≈${tf(c.silverLiang, 0)} 两），成色 ${tf(c.fineness * 100, 1)}%，银回收率 ${tf(c.agYield * 100, 1)}%。`;
      chainNote = `礁砂 ${tf(c.charge, 0)} 斗（矿中银 ${tf(c.silverOre, 2)} kg）→ 炉 ${tf(c.furnaceT)} °C → 团 ${tf(c.button, 1)} kg → 吹 ${tf(c.blowMin, 0)} min @ ${tf(c.blowT)} °C → 银 ${tf(c.agMetal, 2)} kg。没有单一瓶颈（−1）。`;
    }

    return {
      // READOUTS 的全部 id
      furnaceT: c.furnaceT,
      wind: c.windPct,
      oreMass: c.oreKg,
      silverOre: c.silverOre,
      button: c.button,
      leadCharge: c.totalLead,
      blowT: c.blowT,
      blowAir: c.blowAirPct,
      pbLeft: c.pbLeft,
      pbOxide: c.pbOxide,
      agLoss: c.agLoss,
      silver: c.agMetal,
      silverLiang: c.silverLiang,
      fineness: c.fineness,
      agYield: c.agYield,
      slag: c.slag,

      // 诊断量
      status,
      statusText,
      statusLevel,
      bottleneck,
      chainNote,
      airFactor: c.airFactor,
      fuelFactor: c.fuelFactor,
      combustionOn: c.combustionOn,
      tempW: c.tempW,
      melt: c.melt,
      leadSuff: c.leadSuff,
      needLead: c.needLead,
      leadRatioActual: c.leadRatioActual,
      agButton: c.agButton,
      pbButton: c.pbButton,
      otherButton: c.otherButton,
      addedLead: c.addedLead,
      oreLead: c.oreLead,
      charcoalKg: c.charcoalKg,
      blowAirFrac: c.blowAirFrac,
      airFactor2: c.airFactor2,
      oxF: c.oxF,
      agF: c.agF,
      k: c.k,
      tClean: c.tClean,
      agBurn: c.agBurn,
      agOx: c.agOx,
      pbOxidized: c.pbOxidized,
      leadClean: c.leadClean,
      fireOn: c.fireOn,
      blastOn: c.blastOn,
      charge: c.charge,
      grade: c.grade,
      leadRatio: c.leadRatio,
      charcoal: c.charcoalJin,
      blow: c.blowMin,
      blowsPerDay: 3,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    const c = this._core();
    this.omega = c.combustionOn ? 0.5 + 2.4 * c.airFactor : 0;
    this.theta += this.omega * dt;
    if (this.theta >= Math.PI * 2) this.theta %= Math.PI * 2;
    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：让时间和相位先走一段，页面一打开就有火在烧。 */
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
