/**
 * 冶铸（铸钟）仿真
 *
 * 《天工开物·冶铸第八》把「铸钟」拆成配料、做模、熔铜、浇注、成器几段；
 * 宋应星写的多是操作经验（油蜡分两、槽道、连浇、内模缩小分寸），
 * 没有现代合金相图、炉温与成品率。本模型把这些经验改写成一条可算的链：
 *
 *   铜锡 → 熔炉 → 泥范 → 浇铸 → 钟
 *
 * 1. 合金
 *      T_m = 1083 − 600·f_Sn                     （铜锡熔点线性近似，C/E）
 *      HB  = 50 + 700·f_Sn                      （硬度指标，C/E）
 *      音色 = exp[−((f_Sn − 1/6)/0.12)²]          （钟鼎之齐 1/6 为峰，A 比值 / E 曲线）
 *
 * 2. 熔炉
 *      空气因子 a = [风量/(风量 + 0.12)] · 1.12   （满风归一化为 1）
 *      燃烧强度 p = 木炭 × a
 *      最高可达 T_cap = 20 + 1500·p
 *      过热度 = T_cap − T_m；要浇注，还须 T_cap ≥ T_m + 80°C
 *      过火：T_cap > 1250°C 后铜、锡氧化烧损；锡先走，实际锡比下降
 *
 * 3. 泥范
 *      含水率 m：m > 0.5% 起水汽风险，气孔系数 = 1 − 0.9·smooth(0.5, 8, m)
 *
 * 4. 浇铸
 *      充型时间 t_fill = 60 kg / (12 kg/s · 浇注速度)
 *      可流动时间 t_flow = 3 s + 0.05·过热度
 *      t_fill / t_flow 越大，冷隔风险越高；浇速过高又生卷气/冲范
 *      中断浇注 → 冷隔系数直接归零（对应「先入之质欲冻，后者不粘」）
 *
 * 5. 冷却与收缩
 *      冷却强度 c（0 缓冷 … 1 水淬）：
 *        太慢：晶粒粗大、声木（系数降到 0.55）
 *        太快：热应力开裂（系数降到 0.10）
 *        中速（约 0.45–0.55）最高 —— 成品率对冷却速度非单调
 *      收缩率 = 1.4% + 1.2%·f_Sn（E）；成钟口径 = 范口径 × (1 − 收缩率)
 *
 * 6. 成品率
 *      Y = 熔透 × 范干 × 浇铸系数 × 冷却系数 × 过火系数 × 合金合格系数
 *
 * 除原文直接给出的配比、工序、物性方向与相对数量（A）外，
 * 以上温度、速率、百分比与时间全部为复原值（E）。
 */
import { CONST } from './data.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** 铜锡合金熔点：原文无温标，这里用线性近似（C/E）。 */
export function meltingPoint(tinFrac) {
  return CONST.alloy.meltCu - CONST.alloy.tinMeltSlope * clamp(tinFrac, 0, 1);
}

/** 音色评分 0–1：峰在《考工记》「钟鼎之齐」的 1/6，锡过多变脆、过少声木。 */
export function toneScore(tinFrac) {
  const x = (tinFrac - CONST.alloy.optTin) / CONST.alloy.toneWidth;
  return Math.exp(-x * x);
}

/** 布氏硬度指标 HB：纯铜约 50，随锡增加（C/E）。 */
export function hardnessHB(tinFrac) {
  return CONST.alloy.hardBase + CONST.alloy.hardTin * clamp(tinFrac, 0, 1);
}

export class YezhuSim {
  constructor(params = {}) {
    this.p = {
      sn: 17,
      fire: 1,
      fuel: 80,
      air: 70,
      moist: 2,
      pour: 80,
      cool: 45,
      continuous: 1,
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

  /** 核心计算：与动画相位无关，derive 与 step 共用。 */
  _core() {
    const C = CONST, p = this.p;

    /* ---------- 合金 ---------- */
    const snFrac = clamp(Number(p.sn) || 0, 0, 40) / 100;
    const meltPoint = meltingPoint(snFrac);
    const meltNeedT = meltPoint + C.heat.superheat;

    /* ---------- 熔炉：燃料 × 风量 ---------- */
    const airFrac = clamp(Number(p.air) || 0, 0, 100) / 100;
    const fuelFrac = clamp(Number(p.fuel) || 0, 0, 100) / 100;
    // 归一化：满风（100%）时空气因子为 1，便于把「满炭满风」读成可达温升。
    const airFactor = airFrac > 0
      ? (airFrac / (airFrac + C.heat.airHalf)) * (1 + C.heat.airHalf)
      : 0;
    const heatPower = fuelFrac * airFactor;
    const combustionOn = !!p.fire && heatPower > 1e-6;
    const Tcap = C.ambientT + C.heat.tScale * heatPower;
    const furnaceT = combustionOn ? Tcap : C.ambientT;
    const heatRate = combustionOn ? C.heat.rateBase * heatPower : 0;
    const melted = combustionOn && furnaceT >= meltNeedT;
    const superheat = furnaceT - meltPoint;

    /* ---------- 过火氧化烧损 ---------- */
    const overFrac = combustionOn
      ? clamp((furnaceT - C.heat.overT) / (C.heat.burnRef - C.heat.overT), 0, 1)
      : 0;
    const burnCu = combustionOn ? C.heat.burnCu * overFrac : 0;
    const burnSn = combustionOn ? C.heat.burnSn * overFrac : 0;
    const remaining = (1 - snFrac) * (1 - burnCu) + snFrac * (1 - burnSn);
    const metalLoss = combustionOn ? Math.max(0, 1 - remaining) : 0;
    const snActual = remaining > 1e-12
      ? (snFrac * (1 - burnSn)) / remaining
      : 0;

    const hardness = hardnessHB(snActual);
    const tone = toneScore(snActual);
    const brittle = clamp(
      (snActual - C.alloy.brittleTin) / C.alloy.brittleSpan, 0, 1,
    );
    const alloyFactor = (C.alloy.acceptFloor + (1 - C.alloy.acceptFloor) * tone) *
      (1 - C.alloy.brittleLoss * brittle);

    /* ---------- 泥范：含水率 ---------- */
    const moisture = clamp(Number(p.moist) || 0, 0, 20);
    const steamRisk = smooth(
      C.mold.moistCrit, C.mold.moistCrit + C.mold.moistSpan, moisture,
    );
    const steamFactor = 1 - C.mold.steamMax * steamRisk;
    const steamLoss = 1 - steamFactor;

    /* ---------- 浇铸：充型时间 / 冷隔 / 卷气 ---------- */
    const metalKg = C.pour.metalKg;
    const pourFrac = clamp(Number(p.pour) || 0, 0, 100) / 100;
    const fillTime = pourFrac > 1e-6
      ? metalKg / (C.pour.capacity * pourFrac)
      : Infinity;
    const flowTime = C.pour.flowBase +
      C.pour.flowPerSuperheat * Math.max(0, superheat);
    const fillRatio = Number.isFinite(fillTime) ? fillTime / flowTime : 99;
    const coldLap = C.pour.coldMax * smooth(
      C.pour.coldStart, C.pour.coldStart + C.pour.coldSpan, fillRatio,
    );
    const turbulence = smooth(C.pour.turbStart, 1, pourFrac);
    const turbLoss = C.pour.turbMax * turbulence;
    const continuous = Number(p.continuous) ? 1 : 0;
    const pourFactor = continuous ? (1 - coldLap) * (1 - turbLoss) : 0;
    const pourLoss = 1 - (1 - coldLap) * (1 - turbLoss);
    const pourTime = Number.isFinite(fillTime) ? fillTime : 0;

    /* ---------- 冷却与收缩 ---------- */
    const coolFrac = clamp(Number(p.cool) || 0, 0, 100) / 100;
    const slow = smooth(C.cool.slowStart, C.cool.slowEnd, coolFrac);
    const fast = smooth(C.cool.fastStart, C.cool.fastEnd, coolFrac);
    const grainFactor = C.cool.slowFloor + (1 - C.cool.slowFloor) * slow;
    const crackFactor = 1 - C.cool.crackMax * fast;
    const coolFactor = grainFactor * crackFactor;
    const crackLoss = 1 - coolFactor;
    const shrink = C.cool.shrinkBase + C.cool.shrinkTin * snActual; // %
    const finishedDia = C.cool.moldDia * (1 - shrink / 100);

    /* ---------- 成品率 ---------- */
    const oxFactor = combustionOn ? 1 - C.heat.overLoss * overFrac : 0;
    const meltedFactor = melted ? 1 : 0;
    const yieldRate = meltedFactor * steamFactor * pourFactor * coolFactor *
      oxFactor * alloyFactor;

    /* ---------- 演示相位（真实时长仍按小时计） ---------- */
    const heatTarget = melted ? meltNeedT : furnaceT;
    const heatH = combustionOn && heatRate > 0
      ? Math.max(0, heatTarget - C.ambientT) / heatRate
      : 0;
    const coolRate = C.cool.rateBase * (C.cool.rateFloor + C.cool.rateSpan * coolFrac);
    const coolH = combustionOn
      ? Math.max(0, furnaceT - C.ambientT) / Math.max(coolRate, 1e-9)
      : 0;
    const pourH = melted && Number.isFinite(fillTime) ? fillTime / 3600 : 0;
    const cycleH = heatH + pourH + coolH;

    let pourShare = 0;
    let heatShare = 0.5;
    let coolShare = 0.5;
    if (cycleH > 0) {
      pourShare = melted
        ? clamp((pourH / cycleH) * C.visual.pourBoost,
          C.visual.minPourShare, C.visual.maxPourShare)
        : 0;
      const rest = 1 - pourShare;
      const denom = heatH + coolH;
      heatShare = denom > 0 ? rest * (heatH / denom) : rest * 0.5;
      coolShare = rest - heatShare;
    }
    const visualPeriod = cycleH > 0 ? cycleH / C.visual.hoursPerSecond : 40;

    return {
      C, p,
      snFrac, meltPoint, meltNeedT,
      airFrac, fuelFrac, airFactor, heatPower, combustionOn,
      Tcap, furnaceT, heatRate, melted, superheat,
      overFrac, burnCu, burnSn, remaining, metalLoss, snActual,
      hardness, tone, brittle, alloyFactor,
      moisture, steamRisk, steamFactor, steamLoss,
      metalKg, pourFrac, fillTime, flowTime, fillRatio, coldLap,
      turbulence, turbLoss, continuous, pourFactor, pourLoss, pourTime,
      coolFrac, slow, fast, grainFactor, crackFactor, coolFactor, crackLoss,
      shrink, finishedDia,
      oxFactor, meltedFactor, yieldRate,
      heatH, coolRate, coolH, pourH, cycleH, pourShare, heatShare, coolShare,
      visualPeriod,
    };
  }

  derive() {
    const c = this._core();
    const phase = ((this.theta % TAU) + TAU) % TAU / TAU;

    let phaseName = 'idle';
    if (c.combustionOn) {
      if (!c.melted) {
        phaseName = phase < c.heatShare ? 'heat' : 'cool';
      } else if (phase < c.heatShare) {
        phaseName = 'heat';
      } else if (phase < c.heatShare + c.pourShare) {
        phaseName = 'pour';
      } else {
        phaseName = 'cool';
      }
    }

    let status = 'ok';
    let statusLevel = 'ok';
    let bottleneck = -1;
    let statusText = '';
    let chainNote = '';

    const tf = (x, d = 0) => Number(x).toFixed(d);

    if (!this.p.fire) {
      status = 'idle';
      statusLevel = 'idle';
      bottleneck = 1;
      statusText = `停火：炉里没有新炭，炉温回落到 ${tf(c.furnaceT)}°C；铜锡不熔，后面的范与浇都无从谈起。`;
      chainNote = '瓶颈在<b>熔炉</b>：把「起火」打开，热才进得了铜液。';
    } else if (!c.combustionOn) {
      status = 'stalled';
      statusLevel = 'idle';
      bottleneck = 1;
      statusText = `烧不起来：木炭 ${tf(this.p.fuel)}% × 风量 ${tf(this.p.air)}%，燃烧强度为 0，炉温只有 ${tf(CONST.ambientT)}°C。`;
      chainNote = '瓶颈在<b>熔炉</b>：燃料与风缺一不可。';
    } else if (!c.melted) {
      status = 'underfire';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `欠火：炉温 ${tf(c.furnaceT)}°C，低于 ${tf(c.snFrac * 100)}% 锡青铜所需的 ${tf(c.meltNeedT)}°C（熔点 ${tf(c.meltPoint)}°C + 过热度 ${CONST.heat.superheat}°C）。铜水没化开，浇不了。`;
      chainNote = '瓶颈在<b>熔炉</b>：木炭与风合起来只能烧到这一步。加炭、加风，或把锡比调高以降低熔点。';
    } else if (c.overFrac > CONST.quality.warnOverFrac) {
      status = 'overfire';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `过火：炉温 ${tf(c.furnaceT)}°C，越过 ${CONST.heat.overT}°C 氧化门槛；金属烧损 ${tf(c.metalLoss * 100, 1)}%，实际锡比由 ${tf(c.snFrac * 100, 1)}% 降到 ${tf(c.snActual * 100, 1)}%，成品率 ${tf(c.yieldRate * 100, 1)}%。`;
      chainNote = '瓶颈在<b>熔炉</b>：高温不是越久越好。锡先氧化，合金反而变贫、钟声发木。';
    } else if (c.steamFactor < CONST.quality.warnSteam) {
      status = 'damp';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `范没干透：含水 ${tf(c.moisture, 1)}%，铜液入范后水汽化，气孔损失 ${tf(c.steamLoss * 100, 1)}%，成品率 ${tf(c.yieldRate * 100, 1)}%。`;
      chainNote = '瓶颈在<b>泥范</b>：原文说「使其内外透体干坚」；范不干，铜里就留下气孔。';
    } else if (!c.continuous) {
      status = 'interrupted';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `浇注中断：先入的铜液已经开始凝固，后入的不粘，形成冷隔；这一炉成品率归 0。`;
      chainNote = '瓶颈在<b>浇铸</b>：原文「甲炉既倾，乙炉疾继之……若相承迂缓，则先入之质欲冻，后者不粘」——连浇必须一气呵成。';
    } else if (c.pourFactor < CONST.quality.warnPour) {
      const cold = c.coldLap >= c.turbLoss;
      status = cold ? 'coldlap' : 'turbulent';
      statusLevel = 'warn';
      bottleneck = 3;
      if (cold) {
        statusText = `浇得太慢：充型要 ${tf(c.fillTime, 1)} s，而铜液 ${tf(c.flowTime, 1)} s 就开始凝固；冷隔损失约 ${tf(c.coldLap * 100, 0)}%，成品率 ${tf(c.yieldRate * 100, 1)}%。`;
        chainNote = '瓶颈在<b>浇铸</b>：浇速低，铜液在范里先冻住，后入的接不上。原文的「相承迂缓，则先入之质欲冻」正是此病。';
      } else {
        statusText = `浇得太急：充型只有 ${tf(c.fillTime, 1)} s，铜液卷气、冲蚀范壁；卷气损失约 ${tf(c.turbLoss * 100, 0)}%，成品率 ${tf(c.yieldRate * 100, 1)}%。`;
        chainNote = '瓶颈在<b>浇铸</b>：太快也有代价。连续不等于猛灌，浇速有一个中间窗口。';
      }
    } else if (c.coolFactor < CONST.quality.warnCool) {
      const fastCool = c.crackFactor < c.grainFactor;
      status = fastCool ? 'crack' : 'coarse';
      statusLevel = 'warn';
      bottleneck = 4;
      if (fastCool) {
        statusText = `冷得太急：热应力把钟体拉裂，冷却损失 ${tf(c.crackLoss * 100, 1)}%，成品率 ${tf(c.yieldRate * 100, 1)}%。`;
        chainNote = '瓶颈在<b>钟</b>：冷得太快，内外温差大，先在薄处开裂。要缓冷。';
      } else {
        statusText = `冷得太慢：晶粒粗大、锡易偏析，钟声发木；冷却损失 ${tf(c.crackLoss * 100, 1)}%，成品率 ${tf(c.yieldRate * 100, 1)}%。`;
        chainNote = '瓶颈在<b>钟</b>：太慢也不是好事。钟声要清，晶粒不能太粗；中速冷却最好。';
      }
    } else if (c.alloyFactor < CONST.quality.warnAlloy) {
      status = 'offalloy';
      statusLevel = 'warn';
      bottleneck = 0;
      statusText = `合金不合钟齐：实际锡比 ${tf(c.snActual * 100, 1)}%，音色评分 ${tf(c.tone * 100, 0)} 分，合金合格系数 ${tf(c.alloyFactor * 100, 0)}%。`;
      chainNote = '瓶颈在<b>铜锡</b>：原文引《考工记》「钟鼎之齐，六分其金而锡居一」；锡太少声木、太多又脆。';
    } else {
      status = 'ok';
      statusLevel = 'ok';
      bottleneck = -1;
      statusText = `火候正好、范干、浇得连续、冷却适度：炉温 ${tf(c.furnaceT)}°C（熔点 ${tf(c.meltPoint)}°C），锡比 ${tf(c.snActual * 100, 1)}%，硬度 ${tf(c.hardness)} HB，音色 ${tf(c.tone * 100, 0)} 分，成品率 ${tf(c.yieldRate * 100, 1)}%。`;
      chainNote = `五环全通：铜锡 ${tf(c.snFrac * 100)}% → 熔炉 ${tf(c.furnaceT)}°C → 泥范含水 ${tf(c.moisture, 1)}% → 浇注 ${tf(c.fillTime, 1)} s → 钟口径 ${tf(c.finishedDia, 2)} m。没有单一瓶颈（−1）。`;
    }

    return {
      // READOUTS 的全部 id
      furnaceT: c.furnaceT,
      meltPoint: c.meltPoint,
      snActual: c.snActual,
      hardness: c.hardness,
      tone: c.tone,
      yieldRate: c.yieldRate,
      metalLoss: c.metalLoss,
      steamLoss: c.steamLoss,
      crackLoss: c.crackLoss,
      pourTime: c.pourTime,
      shrink: c.shrink,
      finishedDia: c.finishedDia,
      meltTime: c.heatH,

      // 诊断量
      status,
      statusText,
      statusLevel,
      bottleneck,
      chainNote,
      Tcap: c.Tcap,
      meltNeedT: c.meltNeedT,
      superheat: c.superheat,
      overFrac: c.overFrac,
      burnCu: c.burnCu,
      burnSn: c.burnSn,
      alloyFactor: c.alloyFactor,
      brittle: c.brittle,
      steamFactor: c.steamFactor,
      pourFactor: c.pourFactor,
      coolFactor: c.coolFactor,
      coldLap: c.coldLap,
      turbulence: c.turbulence,
      turbLoss: c.turbLoss,
      pourLoss: c.pourLoss,
      fillTime: c.fillTime,
      flowTime: c.flowTime,
      continuous: c.continuous,
      grainFactor: c.grainFactor,
      crackFactor: c.crackFactor,
      oxFactor: c.oxFactor,
      melted: c.melted,
      combustionOn: c.combustionOn,
      heatPower: c.heatPower,
      airFactor: c.airFactor,
      phase,
      phaseName,
      cycleH: c.cycleH,
      visualPeriod: c.visualPeriod,
      heatH: c.heatH,
      coolH: c.coolH,
      pourShare: c.pourShare,
      heatShare: c.heatShare,
      coolShare: c.coolShare,
      snFrac: c.snFrac,
      moisture: c.moisture,
      coolFrac: c.coolFrac,
      pourFrac: c.pourFrac,
      metalKg: c.metalKg,
      targetT: c.meltNeedT,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    const c = this._core();
    this.omega = c.combustionOn ? TAU / c.visualPeriod : 0;
    this.theta += this.omega * dt;
    if (this.theta >= TAU) {
      const n = Math.floor(this.theta / TAU);
      this.batchCount += n;
      this.theta -= n * TAU;
    }
    this.time += dt;
  }

  drainImpacts() { return []; }

  /**
   * 预热：把演示推进到浇注段中段，页面一打开就能看到铜液入范。
   * 真实读数仍由参数直接算，不受动画相位影响。
   */
  spinUp(seconds = 60) {
    const ts = this.timeScale;
    const paused = this.paused;
    this.timeScale = 1;
    this.paused = false;
    this.step(seconds);
    const c = this._core();
    if (c.combustionOn) {
      if (c.melted && c.pourShare > 0) {
        this.theta = TAU * (c.heatShare + 0.5 * c.pourShare);
      } else {
        this.theta = TAU * Math.max(0, Math.min(0.45, c.heatShare * 0.6));
      }
    }
    this.timeScale = ts;
    this.paused = paused;
    if (this.theta >= TAU) this.theta %= TAU;
  }
}
