/**
 * 铜（《天工开物·五金第十四·铜》）仿真
 *
 * 工艺链：矿石（铜璞）→ 淘洗去土滓 → 煎炼（自然铜／石髓铅）
 *        → 分质（洪炉单炼 / 高低二孔）→ 配伍成合金（黄铜／响铜／白铜）。
 *
 * 除注明外，以下全部是 E 级复原值（常数详见 data.js 的 CONST 注释）。
 * A 级原文只提供**相对数量与现象**：
 *   「淘洗去土滓」「烘蒸傍溢者为自然铜」「洪炉单炼」「傍通高低二孔，铅质先化，
 *     从上孔流出，铜质后化从下孔流出」「每红铜六斤，入倭铅四斤」「低者均分两，
 *     甚至铅六铜四；高者……则铜七而铅三也」「倭铅每见烈火，必耗四分之一」
 *   （《冶铸第八·钱》）「唯本色红铜可入，一受倭铅、砒、矾等气，则永不和合」。
 *
 * 1. 矿石与品位
 *      矿石质量 = 投料 × (1 − 土滓比例)
 *      矿中铜   = 矿石质量 × 含铜率
 *
 * 2. 淘洗（去土滓 ↔ 细粒铜流失，两者方向相反 ⇒ 品位对水流与时长都是驼峰）
 *      水流因子 w = flow/(flow + 0.15)
 *      去土率   W = 1 − exp(−0.25 · w · t)
 *      流失因子 l = flow/(flow + 0.30)
 *      铜流失   L = 0.60 · l⁵ · (1 − exp(−t/70)) · (1 + 0.5·W)
 *      洗后铜   = 矿中铜 × (1 − L)
 *      洗后料重 = 矿石质量 × (1 − 0.35·L) + 土滓 × (1 − W)
 *      入炉品位 = 洗后铜 ÷ 洗后料重
 *
 * 3. 煎炼（还原成自然铜）
 *      鼓风因子 a = blast/(blast + 0.18) × 1.18
 *      实际炉温 T = 设定炉温 − 150 × (1 − a)          （风不足则炉子不热）
 *      温度窗口 W(T) = smooth(880,1060,T) × [1 − 0.85·smooth(1200,1380,T)]
 *      还原进度   = 1 − exp(−0.030 · a · smooth(750,1050,T) · t)
 *      过度消耗   = 0.60 · smooth(1150,1400,T) · smooth(60,180,t)
 *      过氧化损   = 0.25 · smooth(0.78,1.0,blast%)
 *      金属铜     = 洗后铜 × 还原进度 × (1 − 过度消耗) × (1 − 过氧化损)
 *
 * 4. 分质（洪炉单炼 vs 高低二孔）
 *      共生铅 ≥ 2%（E）→ 高低二孔；否则洪炉单炼（不夹铅银，无残铅）
 *      分质清浊度 = smooth(950,1083,T) × [1 − 0.70·smooth(1250,1400,T)]
 *      出铅率     = smooth(320,450,T) × [1 − 0.50·smooth(1200,1420,T)]
 *      铜产出     = 金属铜 × 温度窗口 × 分质清浊度（单炼路不分质）
 *      上孔出铅   = 共生铅 × 出铅率
 *      铜中残铅   = (共生铅 − 上孔出铅) × (1 − 分质清浊度)
 *      守恒：投入金属 = 铜流 + 铅流 + 损耗
 *
 * 5. 配伍成合金
 *      名义配料比例 f：合金投料 = 铜 ÷ (1 − f)，配料投 = 铜 × f/(1 − f)
 *      倭铅路线：每次留存 0.75（A：必耗四分之一），与炉温无关 ⇒ 稳定
 *      炉甘石路线：每次留存 0.66 − 0.30×热度因子（E：烟洪飞损）⇒ 不稳定
 *      铜每次留存 0.97（E；「每火十耗其一」是 10% 的上限）
 *      有效配料含量 = 留存配料 ÷ (留存铜 + 留存配料)
 *      色泽随有效含量上升；延性随有效含量**下降**（铅多则脆，A 级依据见治铜篇）
 *
 * 6. 辨伪
 *      和合性 = 100 × (1 − max(掺料 ? 1 : 0, smooth(0.002,0.015,铜中残铅率)))
 */
import { CONST } from './data.js';

const TAU = Math.PI * 2;
const EPS = 1e-9;

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** 三次 smoothstep：x ≤ a 为 0，x ≥ b 为 1。 */
export function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/** 炉温窗口（0–1）：低温欠还原、高温结渣，中间是平台。 */
export function temperatureWindow(T) {
  const C = CONST.heat;
  if (!(T > C.winLow)) return 0;
  const low = smooth(C.winLow, C.winPlateLow, T);
  const high = 1 - (1 - C.winFloor) * smooth(C.winPlateHigh, C.winHigh, T);
  return low * high;
}

/** 分质清浊度（0–1）：铜要化（≥1083 °C），又不能过热。 */
export function separationQuality(T) {
  const C = CONST.sep;
  return smooth(C.tLow, C.tGood, T) *
    (1 - (1 - C.sepFloor) * smooth(C.tBad, C.tBadEnd, T));
}

/** 上孔出铅率（0–1）：铅要熔（>327 °C），又不能挥发光。 */
export function leadFlowRate(T) {
  const C = CONST.sep;
  return smooth(C.leadLow, C.leadGood, T) *
    (1 - (1 - C.leadFloor) * smooth(C.leadBad, C.leadBadEnd, T));
}

/** 倭铅每次留存率（A：必耗四分之一，与炉温无关）。 */
export function leadRetainPerFire() {
  return CONST.alloy.leadRetain;
}

/** 炉甘石每次留存率（E：随炉温「烟洪飞损」）。 */
export function calamineRetainPerFire(T) {
  const C = CONST.alloy;
  const heat = smooth(C.calamineHeatLow, C.calamineHeatHigh, T);
  return clamp(C.calamineBase - C.calamineHeat * heat, 0.25, 0.75);
}

export class TongSim {
  constructor(params = {}) {
    this.p = {
      charge: 300,        // 矿石投料 kg（E）
      oreGrade: 6,        // 矿石含铜 %（E）
      leadShare: 8,       // 矿中共生铅 %（E）
      washTime: 20,       // 淘洗时长 min（E）
      waterFlow: 45,      // 水流强度 %（E）
      furnaceT: 1120,     // 设定炉温 °C（E）
      blast: 65,          // 鼓风强度 %（E）
      smeltTime: 100,     // 煎炼时长 min（E）
      route: 1,           // 1 = 倭铅路线，0 = 炉甘石路线
      allyFrac: 40,       // 名义配料比例 %（A 相对数量）
      fires: 2,           // 炼次（过火次数）
      pure: 0,            // 1 = 本色红铜（不掺料），0 = 掺倭铅·砒·矾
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
    const C = CONST;
    const p = this.p;

    const charge = Math.max(0, Number(p.charge) || 0);
    const gradePct = clamp(Number(p.oreGrade) || 0, 0, 100);
    const leadPct = clamp(Number(p.leadShare) || 0, 0, 100);
    const washT = Math.max(0, Number(p.washTime) || 0);
    const flowPct = clamp(Number(p.waterFlow) || 0, 0, 100);
    const setT = clamp(Number(p.furnaceT) || 0, 0, 2000);
    const blastPct = clamp(Number(p.blast) || 0, 0, 100);
    const smeltT = Math.max(0, Number(p.smeltTime) || 0);
    const routeLead = !!p.route;
    const allyPct = clamp(Number(p.allyFrac) || 0, 0, 90);
    const fires = clamp(Math.round(Number(p.fires) || 0), 0, 12);
    const pure = !!p.pure;

    /* ---------- 1. 矿石与品位 ---------- */
    const matrixMass = charge * C.ore.matrixFrac;
    const oreMass = charge - matrixMass;
    const cuInRaw = oreMass * gradePct / 100;

    /* ---------- 2. 淘洗 ---------- */
    const flowFrac = flowPct / 100;
    const washFlow = flowFrac / (flowFrac + C.wash.washHalf);
    const lossFlow = flowFrac / (flowFrac + C.wash.lossHalf);
    const washEff = 1 - Math.exp(-C.wash.washK * washFlow * washT);
    const cuLost = Math.min(0.95,
      C.wash.lossMax * Math.pow(lossFlow, C.wash.lossExp) *
      (1 - Math.exp(-washT / C.wash.lossTau)) *
      (1 + C.wash.lossBoost * washEff));
    const cuWashed = cuInRaw * (1 - cuLost);
    const oreKept = oreMass * (1 - C.ore.carryLoss * cuLost);
    const matrixKept = matrixMass * (1 - washEff);
    const feedMass = Math.max(EPS, oreKept + matrixKept);
    const feedGrade = (cuWashed / feedMass) * 100;

    /* ---------- 3. 煎炼 ---------- */
    const blastFrac = blastPct / 100;
    const blastFactor = blastFrac / (blastFrac + C.heat.blastHalf) * C.heat.blastNorm;
    const furnaceT = setT - (1 - blastFactor) * C.heat.blastPenalty;
    const tempWin = temperatureWindow(furnaceT);
    const redTFactor = smooth(C.heat.redTLow, C.heat.redTHigh, furnaceT);
    const redK = C.heat.redK * blastFactor * redTFactor;
    const reduction = 1 - Math.exp(-redK * smeltT);
    const overCook = C.heat.overCookMax *
      smooth(C.heat.overCookTLow, C.heat.overCookTHigh, furnaceT) *
      smooth(C.heat.overCookMin, C.heat.overCookMaxMin, smeltT);
    const oxidLoss = C.heat.oxidMax *
      smooth(C.heat.oxidStart, C.heat.oxidEnd, blastFrac);
    const cuMetal = cuWashed * reduction * (1 - overCook) * (1 - oxidLoss);

    /* ---------- 4. 分质 ---------- */
    const leadFrac = leadPct / 100;
    const leadIn = cuWashed * leadFrac;
    const twoHole = leadFrac >= C.ore.sepThreshold;
    const sepQ = separationQuality(furnaceT);
    const leadYield = leadFlowRate(furnaceT);
    const cuOut = twoHole
      ? cuMetal * tempWin * sepQ
      : cuMetal * tempWin;
    const leadOut = twoHole ? leadIn * leadYield : 0;
    const residualPb = twoHole ? (leadIn - leadOut) * (1 - sepQ) : 0;
    const cuStream = cuOut + residualPb;
    const metalIn = cuWashed + leadIn;
    const smeltLoss = Math.max(0, metalIn - cuStream - leadOut);
    const residualFrac = cuOut > EPS ? residualPb / cuOut : 0;
    const cuRecovery = cuWashed > EPS ? cuOut / cuWashed : 0;
    const chainYield = cuInRaw > EPS ? cuOut / cuInRaw : 0;
    const slagMass = matrixKept + smeltLoss;

    /* ---------- 5. 配伍成合金 ---------- */
    const allyFrac = allyPct / 100;
    const heatFrac = smooth(C.alloy.calamineHeatLow, C.alloy.calamineHeatHigh, furnaceT);
    const retainPerFire = routeLead
      ? leadRetainPerFire()
      : calamineRetainPerFire(furnaceT);
    const retainTotal = Math.pow(retainPerFire, fires);

    let allyIn = 0;
    let alloyCharge = cuOut;
    let cuEff = cuOut;
    let allyEff = 0;
    let effFrac = 0;
    let color = 0;
    let ductility = 1;
    let stability = 1;
    let alloyLoss = 0;
    let productKg = cuOut;

    if (!pure && cuOut > EPS && allyFrac < 1) {
      allyIn = cuOut * allyFrac / (1 - allyFrac);
      alloyCharge = cuOut + allyIn;
      allyEff = allyIn * retainTotal;
      cuEff = cuOut * Math.pow(C.alloy.cuRetain, fires);
      effFrac = (allyEff + cuEff) > EPS ? allyEff / (allyEff + cuEff) : 0;
      productKg = cuEff + allyEff;
      alloyLoss = Math.max(0, alloyCharge - productKg);
      if (routeLead) {
        color = smooth(C.alloy.colorLeadLo, C.alloy.colorLeadHi, effFrac);
        ductility = 1 - C.alloy.brittleLeadMax *
          smooth(C.alloy.brittleLeadLo, C.alloy.brittleLeadHi, effFrac);
        stability = C.alloy.stabilityLead / 100;
      } else {
        color = smooth(C.alloy.colorZnLo, C.alloy.colorZnHi, effFrac);
        ductility = 1 - C.alloy.brittleZnMax *
          smooth(C.alloy.brittleZnLo, C.alloy.brittleZnHi, effFrac);
        stability = Math.max(0,
          (C.alloy.stabilityCalBase - C.alloy.stabilityCalHeat * heatFrac) / 100);
      }
    } else if (pure) {
      // 本色红铜：不配伍，颜色为红，延性与稳定度满分
      color = 0;
      ductility = 1;
      stability = 1;
    }

    /* ---------- 6. 辨伪 ---------- */
    const impure = !pure;
    const silverUse = 1 - Math.max(
      impure ? 1 : 0,
      smooth(C.alloy.silverLeadFloor, C.alloy.silverLeadFull, residualFrac),
    );

    return {
      C, p,
      charge, gradePct, leadPct, washT, flowPct, setT, blastPct, smeltT,
      routeLead, allyPct, fires, pure,
      matrixMass, oreMass, cuInRaw,
      washFlow, lossFlow, washEff, cuLost, cuWashed,
      oreKept, matrixKept, feedMass, feedGrade,
      blastFactor, furnaceT, tempWin, redTFactor, redK, reduction,
      overCook, oxidLoss, cuMetal,
      leadFrac, leadIn, twoHole, sepQ, leadYield,
      cuOut, leadOut, residualPb, cuStream, metalIn, smeltLoss,
      residualFrac, cuRecovery, chainYield, slagMass,
      allyFrac, heatFrac, retainPerFire, retainTotal,
      allyIn, alloyCharge, cuEff, allyEff, effFrac,
      color, ductility, stability, alloyLoss, productKg,
      impure, silverUse,
    };
  }

  derive() {
    const c = this._core();
    const tf = (x, d = 0) => Number(x).toFixed(d);

    let status = 'ok';
    let statusLevel = 'ok';
    let bottleneck = -1;
    let statusText = '';
    let chainNote = '';

    if (c.charge <= EPS) {
      status = 'no-ore';
      statusLevel = 'idle';
      bottleneck = 0;
      statusText = '没有矿石：炉里没有料，淘洗、煎炼、分质、合金全都无从谈起。';
      chainNote = '瓶颈在<b>矿石</b>：链头没有料，后面的四环都停。';
    } else if (c.feedGrade < 1.2) {
      status = 'lowgrade';
      statusLevel = 'warn';
      bottleneck = 0;
      statusText = `入炉品位只有 ${tf(c.feedGrade, 2)}%：矿石太贫，或淘洗把细粒铜冲走了太多；铜已经所剩无几。`;
      chainNote = '瓶颈在<b>矿石</b>：原文说铜矿「不似银矿之为弃物」，但品位再低也要先把土滓洗掉。';
    } else if (c.washEff < 0.25) {
      status = 'nowash';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `几乎没淘洗：去土率只有 ${tf(c.washEff * 100, 1)}%，土滓还大量留在料里，入炉品位 ${tf(c.feedGrade, 2)}%。`;
      chainNote = '瓶颈在<b>淘洗</b>：原文「淘洗去土滓，然后入炉煎炼」——土滓不清，炉里就是一半土。';
    } else if (c.blastPct <= 0) {
      status = 'no-air';
      statusLevel = 'idle';
      bottleneck = 2;
      statusText = `没有鼓风：炉温掉到 ${tf(c.furnaceT, 0)} °C（设定 ${tf(c.setT, 0)} °C），还原不动，铜留成氧化铜。`;
      chainNote = '瓶颈在<b>煎炼</b>：风是炉子的呼吸；没有风，还原气氛为零。';
    } else if (c.tempWin < 0.2 && c.furnaceT < CONST.heat.winPlateLow) {
      status = 'underfire';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `欠火：炉温 ${tf(c.furnaceT, 0)} °C，温度窗口只有 ${tf(c.tempWin * 100, 0)}%；铜没化透，还原进度 ${tf(c.reduction * 100, 1)}%，炼出铜 ${tf(c.cuOut, 2)} kg。`;
      chainNote = '瓶颈在<b>煎炼</b>：纯铜熔点 1083 °C（C 级常识）；温度不到，自然铜就凝不出来。';
    } else if (c.tempWin < 0.2) {
      status = 'overfire';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `过火：炉温 ${tf(c.furnaceT, 0)} °C，温度窗口只剩 ${tf(c.tempWin * 100, 0)}%；炉料结渣黏结，铜被渣吃掉，炼出铜只有 ${tf(c.cuOut, 2)} kg。`;
      chainNote = '瓶颈在<b>煎炼</b>：炉温不是越高越好——太高，铜就进了渣。';
    } else if (c.reduction < 0.55) {
      status = 'undercooked';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `还原不透：还原进度只有 ${tf(c.reduction * 100, 1)}%（${tf(c.smeltT, 0)} min，鼓风 ${tf(c.blastPct, 0)}%）；铜收率 ${tf(c.cuRecovery * 100, 1)}%。`;
      chainNote = '瓶颈在<b>煎炼</b>：还原进度随时间与鼓风推进；时间不够，矿石里剩下的还是氧化铜。';
    } else if (c.twoHole && c.sepQ < 0.55) {
      status = 'muddled';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `清浊不分：炉温 ${tf(c.furnaceT, 0)} °C，分质清浊度只有 ${tf(c.sepQ * 100, 0)}%；铜没能从下孔分出来，铜中残铅 ${tf(c.residualFrac * 100, 3)}%。`;
      chainNote = '瓶颈在<b>分质</b>：分质不是把火加旺，是让铅先化先走、铜后化后走——时刻错了就分不开。';
    } else if (c.twoHole && c.residualFrac > CONST.alloy.silverLeadFull) {
      status = 'leadleft';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `铜里留了铅：残铅 ${tf(c.residualFrac * 100, 3)}%，超过 ${tf(CONST.alloy.silverLeadFull * 100, 1)}%；「一受倭铅、砒、矾等气，则永不和合」，这批铜已经不能造伪银。`;
      chainNote = '瓶颈在<b>分质</b>：残铅直接决定这批铜是不是「本色红铜」。';
    } else if (!c.pure && c.effFrac > 0.46 && c.ductility < 0.35) {
      status = 'brittle';
      statusLevel = 'warn';
      bottleneck = 4;
      statusText = `太脆：有效配料含量 ${tf(c.effFrac * 100, 1)}%，延性只剩 ${tf(c.ductility * 100, 0)} 分；颜色是好看的（${tf(c.color * 100, 0)} 分），但「唯人打造」时会开裂。`;
      chainNote = '瓶颈在<b>合金</b>：原文「从倭铅升者出炉退火性，以受冷锤」——倭铅多了要退火才经得起锤。';
    } else if (!c.pure && !c.routeLead && c.stability < 0.45) {
      status = 'unstable';
      statusLevel = 'warn';
      bottleneck = 4;
      statusText = `炉甘石路线不稳：炉温 ${tf(c.furnaceT, 0)} °C，炉甘石「烟洪飞损」，稳定度只剩 ${tf(c.stability * 100, 0)} 分、有效配料含量 ${tf(c.effFrac * 100, 1)}%。`;
      chainNote = '瓶颈在<b>合金</b>：原文「后人因炉甘石烟洪飞损，改用倭铅」——飞多少全看火多大，所以配方不可复现。';
    } else if (c.cuOut <= EPS) {
      status = 'nocopper';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = '没有炼出铜：前面的淘洗、炉温或还原有一环没跟上。';
      chainNote = '瓶颈在<b>分质</b>：链上没有可分的铜。';
    } else {
      status = 'ok';
      statusLevel = 'ok';
      bottleneck = -1;
      statusText = `运转正常：入炉品位 ${tf(c.feedGrade, 2)}%，炉温 ${tf(c.furnaceT, 0)} °C（窗口 ${tf(c.tempWin * 100, 0)}%），还原 ${tf(c.reduction * 100, 1)}%，炼出铜 ${tf(c.cuOut, 2)} kg；${c.twoHole ? `上孔出铅 ${tf(c.leadOut, 3)} kg` : '洪炉单炼（不夹铅银）'}，成品 ${tf(c.productKg, 2)} kg，有效配料含量 ${tf(c.effFrac * 100, 1)}%。`;
      chainNote = `矿石 ${tf(c.cuInRaw, 2)} kg 铜 → 淘洗去土 ${tf(c.washEff * 100, 1)}% → 煎炼 ${tf(c.furnaceT, 0)} °C 炼出 ${tf(c.cuOut, 2)} kg → ${c.twoHole ? '高低二孔分质' : '洪炉单炼'} → 配伍成锭 ${tf(c.productKg, 2)} kg。没有单一瓶颈（−1）。`;
    }

    return {
      /* ---------- READOUTS 的全部 id ---------- */
      feedGrade: c.feedGrade,
      washRemove: c.washEff,
      cuLost: c.cuLost,
      cuIn: c.cuWashed,
      furnaceT: c.furnaceT,
      tempWin: c.tempWin,
      reduction: c.reduction,
      cuRecovery: c.cuRecovery,
      cuOut: c.cuOut,
      sepQuality: c.sepQ,
      leadOut: c.leadOut,
      residualPb: c.residualFrac,
      metalIn: c.metalIn,
      smeltLoss: c.smeltLoss,
      retainRate: c.retainTotal,
      effFrac: c.effFrac,
      color: c.color,
      ductility: c.ductility,
      stability: c.stability,
      productKg: c.productKg,
      silverUse: c.silverUse,

      /* ---------- 状态 ---------- */
      status,
      statusText,
      statusLevel,
      bottleneck,
      chainNote,

      /* ---------- 诊断量：测试与场景用 ---------- */
      charge: c.charge,
      gradePct: c.gradePct,
      leadPct: c.leadPct,
      washT: c.washT,
      flowPct: c.flowPct,
      setT: c.setT,
      blastPct: c.blastPct,
      smeltT: c.smeltT,
      routeLead: c.routeLead,
      allyPct: c.allyPct,
      fires: c.fires,
      pure: c.pure,
      cuInRaw: c.cuInRaw,
      matrixMass: c.matrixMass,
      oreMass: c.oreMass,
      feedMass: c.feedMass,
      washEff: c.washEff,
      cuLostFrac: c.cuLost,
      cuWashed: c.cuWashed,
      blastFactor: c.blastFactor,
      overCook: c.overCook,
      oxidLoss: c.oxidLoss,
      cuMetal: c.cuMetal,
      twoHole: c.twoHole,
      leadIn: c.leadIn,
      leadYield: c.leadYield,
      residualPbKg: c.residualPb,
      cuStream: c.cuStream,
      slagMass: c.slagMass,
      chainYield: c.chainYield,
      heatFrac: c.heatFrac,
      retainPerFire: c.retainPerFire,
      retainTotal: c.retainTotal,
      allyIn: c.allyIn,
      alloyCharge: c.alloyCharge,
      cuEff: c.cuEff,
      allyEff: c.allyEff,
      alloyLoss: c.alloyLoss,
      impure: c.impure,
      phase: ((this.theta % TAU) + TAU) % TAU / TAU,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || !(dt > 0)) return;

    const c = this._core();
    // 演示相位：有火在烧就慢慢转，停火就停。
    const running = c.blastPct > 0 && c.charge > EPS;
    this.omega = running ? TAU / 18 : 0;
    this.theta += this.omega * dt;
    if (this.theta >= TAU) this.theta %= TAU;
    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：把演示相位推进到「炉火正旺」的一段，页面一打开就有烟有火。 */
  spinUp(seconds = 60) {
    const ts = this.timeScale;
    const paused = this.paused;
    this.timeScale = 1;
    this.paused = false;
    this.step(seconds);
    this.timeScale = ts;
    this.paused = paused;
    if (this.theta >= TAU) this.theta %= TAU;
  }
}
