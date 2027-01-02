/**
 * 矾（明矾 / 皂矾）仿真
 *
 * 史料只给了工序、燃料配比、时间与相对数量（见 data.js 的 PASSAGE 与 HISTORICAL）。
 * 下面的炉温窗口、动力学常数、浸解速率、蒸发系数、饱和度与结晶驼峰全部是
 * E 级复原，不是《天工开物》原载数字。
 *
 * 模型：
 *
 *  1. 煅烧（炉）——「层叠煤炭饼锻炼，如烧石灰样」
 *     空气因子   a   = 风量 / (风量 + 0.15)                   [0,1]
 *     燃料当量   f   = 煤矿比 / 基准煤矿比                      （基准 2.1 倍）
 *     壅火折减   ch  = clamp((煤矿比 − 3.0)/1.0, 0, 1) × 0.35
 *     当量       p   = clamp(f × (风量/60) × (1 − ch), 0, 1.70)
 *     炉温       T   = 20 + 530 · p                            [°C]
 *     火候窗口   W(T)：<340 为 0；340→480 升；480–640 为 1；640→820 降；>820 为 0
 *     充分度     X   = 1 − exp(−k(T)·日数)，k(T) = k0·exp(−Ea/(R·(T+273.15)))
 *     可用煅烧率 = X · W
 *     质量守恒：原石 = 失重 + 煅烧矾滓 + 不溶杂质 + 煅石
 *
 *  2. 浸解（缸）——「取入缸中，浸三个时」
 *     浸解率 S = 1 − exp(−k·时长·水温因子)，k = 0.62 /时辰，水温因子 = exp(0.035·(T−20))
 *     溶出矾质 = 精粹中的可溶矾质 × S；溶出杂质同理；余者为澄渣。
 *
 *  3. 煎炼（釜）——「每水十石，煎至一石，火候方足」
 *     蒸发速率 E = r0 · 火力因子 · (max(0, 1 − 饱和度) + 残底)
 *       —— 越接近饱和越难蒸发（残底代表汤仍在沸腾，只是浓缩变慢）。
 *     过饱和时按核晶速率在釜中析出（故母液可短暂过饱和）：
 *       析出量 = min(过饱和量, S · precipK · 火力因子 · dt)
 *
 *  4. 结晶（澄缸）——「入水缸内澄，其上隆结曰吊矾」
 *     冷却因子 = 1 + coolGain·(1 − exp(−冷却日/coolTau))
 *     有效饱和度 σ_eff = 釜中饱和度 × 冷却因子
 *     结晶率 = 驼峰(σ_eff)：太稀结晶不出，太浓晶粒裹住杂质
 *     缸中结晶 = 母液矾质 × 结晶率；其中 floatFrac 浮起为吊矾，余下沉为缸矾
 *     洁白度 = 1 − 杂质折算 − 欠火折减 − 焦糊折减
 *
 *  5. 副产物
 *     时矾（半酥杂碎，从煅烧矾滓中拣出）→ 每斤入黄土四两 → 熬炼成矾红
 *     黄矾：炉侧土墙受火石精气，秋冬之交爆出（本教具按煅烧时长给读数）
 */
import { CONST } from './data.js';

const EPS = 1e-9;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** 火候窗口 W(T)：太低煅不透，太高则过火烧结。 */
export function tempWindow(T) {
  const r = CONST.roast;
  if (T < r.tCold) return 0;
  if (T < r.tGoodLo) return (T - r.tCold) / (r.tGoodLo - r.tCold);
  if (T <= r.tGoodHi) return 1;
  if (T < r.tOver) return (r.tOver - T) / (r.tOver - r.tGoodHi);
  return 0;
}

/** 结晶率驼峰：太稀不出，太浓裹杂。 */
export function crystRate(sigEff) {
  const k = CONST.cryst;
  if (sigEff <= k.sigmaMin) return 0;
  if (sigEff <= k.sigmaPeak) return (sigEff - k.sigmaMin) / (k.sigmaPeak - k.sigmaMin);
  if (sigEff <= k.sigmaMax) {
    return 1 - (1 - k.trough) * (sigEff - k.sigmaPeak) / (k.sigmaMax - k.sigmaPeak);
  }
  return k.trough;
}

/**
 * 蒸发速率（斤/时）随饱和度递减：越接近饱和越难蒸发。
 * 与 boilPan 里的 evap 公式同源，单独导出便于自检与教学。
 *
 * @param {number} sigma 饱和度（S/(S+W) / cSat）
 * @param {number} [heatFactor=1] 火力因子（boilHeat / heatRef）
 */
export function evapRate(sigma, heatFactor = 1) {
  const C = CONST.boil;
  return C.r0 * heatFactor * (Math.max(0, 1 - sigma) + C.floor);
}

/**
 * 釜内连续蒸发。
 * 返回水、溶解矾质、溶解杂质、釜中结晶（上结好矾 / 下者矾滓）、末态饱和度、蒸发速率。
 *
 * 结晶按核晶速率析出，故母液可以短暂过饱和；过饱和越深，析出的晶体里裹的
 * 杂质越多——原文说「煎干之后，上结皆佳好皂矾，下者为矾滓」，正是这个分品。
 */
export function boilPan({ water, alum, impurity, hours, heatFactor }) {
  const C = CONST.boil;
  const steps = C.steps;
  const dt = hours / steps;
  let W = water;
  let S = alum;
  let I = impurity;
  let Kgood = 0;
  let Kslag = 0;
  let evap = 0;
  for (let i = 0; i < steps; i++) {
    const V = W + S + I;
    // 饱和度只看矾质在「矾质 + 水」里的比例：杂质不占矾质的溶解度
    const sigma = (S / Math.max(S + W, EPS)) / C.cSat;
    evap = C.r0 * heatFactor * (Math.max(0, 1 - sigma) + C.floor);
    W = Math.max(C.dryFloor, W - Math.min(evap * dt, W));
    const V2 = W + S + I;
    const excess = S - C.cSat * V2;
    if (excess > 0) {
      const precip = Math.min(excess, S * C.precipK * heatFactor * dt);
      // 过饱和越深，越多晶体裹着杂质沉到下者（矾滓）
      const wGood = clamp((C.slagSigmaHi - sigma) / (C.slagSigmaHi - C.slagSigmaLo), 0, 1);
      Kgood += precip * wGood;
      Kslag += precip * (1 - wGood);
      S -= precip;
    }
  }
  const V1 = Math.max(W + S + I, EPS);
  return {
    W, S, I, Kgood, Kslag, evap,
    sigma: (S / Math.max(S + W, EPS)) / C.cSat,
    V1,
  };
}

export class FanSim {
  constructor(params = {}) {
    this.p = {
      oreGrade: 67,
      coalRatio: 2.2,
      air: 60,
      burnDays: 10,
      soakTime: 3,
      soakTemp: 20,
      waterRatio: 2.4,
      boilHeat: 65,
      boilHours: 24,
      coolDays: 5,
      fire: 1,
      ...params,
    };
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
  }

  set(key, value) { this.p[key] = value; }

  /** 一次算出全部量；derive() 与 build 共用。 */
  _core() {
    const C = CONST;
    const p = this.p;
    const A = C.A;

    const batch = A.batchOre;                       // 500 斤原石
    const g = clamp((Number(p.oreGrade) || 0) / 100, 0, 1);
    const coalRatio = Math.max(0, Number(p.coalRatio) || 0);
    const air = clamp(Number(p.air) || 0, 0, 100);
    const days = Math.max(0, Number(p.burnDays) || 0);
    const fireOn = p.fire ? 1 : 0;

    /* ---------- 1. 煅烧 ---------- */
    const airSat = air / (air + C.roast.airHalf);
    const fuelTerm = coalRatio / C.roast.coalRef;
    const airTerm = air / C.roast.airRef;
    const choke = clamp(
      (coalRatio - C.roast.chokeStart) / (C.roast.coalMax - C.roast.chokeStart), 0, 1,
    ) * C.roast.chokeDepth;
    const pRaw = fuelTerm * airTerm;
    const pEff = clamp(pRaw * (1 - choke), 0, C.roast.pMax);
    const kilnTemp = C.roast.ambientT + C.roast.tScale * pEff;
    const window = tempWindow(kilnTemp);

    const kRate = C.roast.k0 * Math.exp(
      -C.roast.activation / (C.roast.R * (kilnTemp + 273.15)),
    );
    const roastX = fireOn ? 1 - Math.exp(-kRate * days) : 0;
    const roastYield = roastX * window;

    const lossRate = C.roast.lossBase * (1 + C.roast.lossOver * (1 - window));
    const alumPot = batch * g;                     // 潜在矾质
    const impurity = batch * (1 - g);              // 杂质
    const lossMass = alumPot * lossRate;           // 煅烧失重
    const alumCalc = alumPot * (1 - lossRate) * roastYield;   // 入缸的可溶矾质
    const slagRoast = alumPot * (1 - lossRate) * (1 - roastYield);  // 煅烧矾滓
    const impSol = impurity * C.leach.impSoluble;  // 可溶杂质
    const impInsol = impurity * (1 - C.leach.impSoluble);  // 不溶杂质
    const calcined = alumCalc + impSol;            // 煅石（精粹）

    const coalUsed = coalRatio * batch;
    const coalEff = pRaw > EPS ? clamp(pEff / pRaw, 0, 1) : 0;
    const coalWaste = coalUsed * (1 - coalEff);

    /* ---------- 2. 浸解 ---------- */
    const waterRatio = Math.max(0, Number(p.waterRatio) || 0);
    const waterMass = waterRatio * batch;
    const soakTime = Math.max(0, Number(p.soakTime) || 0);
    const soakTemp = Number(p.soakTemp) || 0;
    const tempFactor = Math.exp(C.leach.tempK * (soakTemp - C.roast.ambientT));
    const leachRate = 1 - Math.exp(-C.leach.k0 * soakTime * tempFactor);
    const leachedAlum = calcined > EPS ? alumCalc * leachRate : 0;
    const leachedImp = calcined > EPS ? impSol * leachRate : 0;
    const vatSludge = Math.max(0, calcined - leachedAlum - leachedImp);

    /* ---------- 3. 煎炼 ---------- */
    const boilHeat = clamp(Number(p.boilHeat) || 0, 0, 100);
    const boilHours = Math.max(0, Number(p.boilHours) || 0);
    const heatFactor = boilHeat / C.boil.heatRef;
    const pan = boilPan({
      water: waterMass,
      alum: leachedAlum,
      impurity: leachedImp,
      hours: boilHours,
      heatFactor,
    });
    const boilRatio = waterMass / Math.max(pan.W, EPS);   // 水的浓缩倍数
    const boilSigma = pan.sigma;

    /* ---------- 4. 结晶 ---------- */
    const coolDays = Math.max(0, Number(p.coolDays) || 0);
    const coolFactor = 1 + C.cryst.coolGain * (1 - Math.exp(-coolDays / C.cryst.coolTau));
    const sigmaEff = boilSigma * coolFactor;
    const rate = crystRate(sigmaEff);
    const vatAlum = pan.S * rate;
    const motherAlum = pan.S - vatAlum;
    const diaofan = vatAlum * C.cryst.floatFrac;
    const gangfan = vatAlum * (1 - C.cryst.floatFrac);
    const occl = clamp(
      C.cryst.occlBase + (C.cryst.occlMax - C.cryst.occlBase)
        * clamp((sigmaEff - 1) / (C.cryst.sigmaMax - 1), 0, 1),
      0, C.cryst.occlMax,
    );
    const trapped = pan.I * occl;
    const motherImp = pan.I - trapped;
    const crystalMass = pan.Kgood + vatAlum;

    let whiteness = 0;
    if (crystalMass > 1e-6) {
      whiteness = 1
        - C.cryst.gradeLoss * (trapped / crystalMass)
        - C.cryst.gradeRaw * (1 - roastX);
      if (boilHeat > C.warn.scorchT) {
        whiteness -= 0.20 * (boilHeat - C.warn.scorchT) / (100 - C.warn.scorchT);
      }
      whiteness = clamp(whiteness, 0, 1);
    }

    /* ---------- 5. 副产物与总账 ---------- */
    const timeAlum = slagRoast * C.red.timeFrac;     // 时矾（半酥杂碎）
    const slagRoastRest = slagRoast - timeAlum;
    const redAlum = timeAlum * (1 + A.redClayPerJin) * C.red.redYield;
    const residue = Math.max(
      0,
      batch - lossMass - crystalMass - trapped - timeAlum - pan.Kslag,
    );
    const alumMass = crystalMass;
    const totalYield = alumMass / batch;

    const cycleDays = days
      + (soakTime * C.shichenToHour) / 24
      + boilHours / 24
      + coolDays;

    /* 蝴蝶矾：火力过猛才溅得出，且须已到火候 */
    const satFactor = clamp((boilSigma - C.warn.butterflySigma) / (1 - C.warn.butterflySigma), 0, 1);
    const butterfly = Math.max(0, boilHeat - C.warn.butterflyT) * C.warn.butterflyK * satFactor;

    return {
      C, p, batch, g,
      kilnTemp, window, roastX, roastYield, kRate,
      lossRate, lossMass, alumPot, impurity, alumCalc, slagRoast, slagRoastRest,
      impSol, impInsol, calcined, coalUsed, coalWaste, coalEff, airSat, choke, pEff,
      waterRatio, waterMass, soakTime, soakTemp, tempFactor, leachRate,
      leachedAlum, leachedImp, vatSludge,
      pan, boilRatio, boilSigma, heatFactor, boilHeat, boilHours,
      coolDays, coolFactor, sigmaEff, rate, vatAlum, motherAlum,
      diaofan, gangfan, occl, trapped, motherImp, crystalMass, whiteness,
      timeAlum, redAlum, residue, alumMass, totalYield, cycleDays, butterfly, satFactor,
      panGood: pan.Kgood, panSlag: pan.Kslag, panWater: pan.W,
      leachShi: waterMass / C.danToJin,
    };
  }

  derive() {
    const x = this._core();
    const { C, p } = x;
    const W = C.warn;

    let status, statusText, statusLevel = 'ok', bottleneck = -1, chainNote;

    if (!p.fire) {
      status = 'idle'; statusLevel = 'idle'; bottleneck = 1;
      statusText = '火已熄：炉子冷了，这一炉的石头还没煅透，什么也泡不出来。';
      chainNote = '瓶颈在<b>煅烧</b>：「然后从底发火，此火度经十日方熄」——火不能早停。';
    } else if (x.g < 0.40) {
      status = 'poor'; statusLevel = 'warn'; bottleneck = 0;
      statusText = `矿石太贫：品位只有 ${(x.g * 100).toFixed(0)}%，一炉烧下来也出不了多少矾。`;
      chainNote = '瓶颈在<b>矿石</b>：铜炭矿石本身的矾质含量决定了一切。';
    } else if (x.kilnTemp < C.roast.tCold) {
      status = 'cold'; statusLevel = 'warn'; bottleneck = 1;
      statusText = `火起不来：炉温只有 ${x.kilnTemp.toFixed(0)} °C，够不到 ${C.roast.tCold} °C 的起火线，石头烧不酥。`;
      chainNote = '瓶颈在<b>煅烧</b>：煤要够、风要通；原文说炉用「自来风，不用鼓韝」，靠的是燃料与风路。';
    } else if (x.window < W.windowLow) {
      status = x.kilnTemp > C.roast.tGoodHi ? 'overburn' : 'underburn';
      statusLevel = 'warn'; bottleneck = 1;
      statusText = x.kilnTemp > C.roast.tGoodHi
        ? `过烧：炉温 ${x.kilnTemp.toFixed(0)} °C 超出 ${C.roast.tGoodHi} °C 的火候窗口，矾质烧结，可用率只剩 ${(x.roastYield * 100).toFixed(0)}%。`
        : `欠烧：炉温 ${x.kilnTemp.toFixed(0)} °C 没进 ${C.roast.tGoodLo}–${C.roast.tGoodHi} °C 的窗口，火候未足。`;
      chainNote = '瓶颈在<b>煅烧</b>：原文说「火候已足，冷定入水」——火候是一条有上下沿的窗口，不是越热越好。';
    } else if (x.roastX < W.roastLow) {
      status = 'underburn'; statusLevel = 'warn'; bottleneck = 1;
      statusText = `没煅透：烧了 ${p.burnDays} 日，充分度只有 ${(x.roastX * 100).toFixed(0)}%，再烧几日才合「火候已足」。`;
      chainNote = '瓶颈在<b>煅烧</b>：「此火度经十日方熄」，天数与炉温一起决定煅透没有。';
    } else if (x.leachRate < W.leachLow) {
      status = 'leach'; statusLevel = 'warn'; bottleneck = 2;
      statusText = `泡不透：浸了 ${p.soakTime} 个时，浸解率只有 ${(x.leachRate * 100).toFixed(0)}%，矾质还留在渣里。`;
      chainNote = '瓶颈在<b>浸解</b>：「取入缸中，浸三个时」——泡得越久溶出越多，但越往后越慢。';
    } else if (x.boilRatio < W.ratioLow) {
      status = 'dilute'; statusLevel = 'warn'; bottleneck = 3;
      statusText = `熬得不够：汤只浓缩了 ${x.boilRatio.toFixed(1)} 倍，离「每水十石，煎至一石」还差得远，结晶自然不出。`;
      chainNote = '瓶颈在<b>煎炼</b>：火候不到、时候不够，浓度上不去，缸里就结不出矾。';
    } else if (x.sigmaEff > W.sigmaHigh) {
      status = 'dense'; statusLevel = 'warn'; bottleneck = 4;
      statusText = `熬过头：有效饱和度 ${x.sigmaEff.toFixed(2)}，晶粒把杂质裹了进去，洁白度只剩 ${(x.whiteness * 100).toFixed(0)}%。`;
      chainNote = '瓶颈在<b>结晶</b>：太稀不出，太浓裹杂——结晶率是一条驼峰曲线，不是一条直线。';
    } else if (x.rate < W.crystLow) {
      status = 'nocryst'; statusLevel = 'warn'; bottleneck = 4;
      statusText = `结不出矾：结晶率只有 ${(x.rate * 100).toFixed(0)}%，汤还太稀或冷却不够。`;
      chainNote = '瓶颈在<b>结晶</b>：要「煎浓之后，入水缸内澄」，汤浓、缸凉，矾才结得出来。';
    } else if (x.whiteness < W.grade) {
      status = 'impure'; statusLevel = 'warn'; bottleneck = 4;
      statusText = `品级不够：洁白度 ${(x.whiteness * 100).toFixed(0)}%，杂质裹进晶里，成不了「洁白异常」的吊矾。`;
      chainNote = '瓶颈在<b>结晶</b>：矿石品位、浓度与火候共同决定矾的白净程度。';
    } else if (x.butterfly > 0.01) {
      status = 'butterfly'; statusLevel = 'warn'; bottleneck = 3;
      statusText = `蝴蝶矾现：火力 ${p.boilHeat}% 太猛，盘里溅出 ${x.butterfly.toFixed(1)} 斤。原文说「俗名蝴蝶矾者，则矾成矣」——这在宋应星笔下是矾已成的喜讯，但火再大就焦糊。`;
      chainNote = '炉火正旺在<b>煎炼</b>：溅溢说明汤已浓到火候，是好事，也是火过头的警报。';
    } else {
      status = 'ok'; statusLevel = 'ok'; bottleneck = -1;
      statusText = `一炉走通：炉温 ${x.kilnTemp.toFixed(0)} °C，煅烧充分度 ${(x.roastX * 100).toFixed(0)}%，水浓缩 ${x.boilRatio.toFixed(1)} 倍，得皂矾 ${x.alumMass.toFixed(0)} 斤（收率 ${(x.totalYield * 100).toFixed(1)}%）。`;
      chainNote = '矿石 → 煅烧 → 浸解 → 煎炼 → 结晶：与石灰窑同法不同果——同样层叠煤饼、同样看火候，后面接的是「入水、煎炼、结晶」而不是直接成灰。';
    }

    return {
      /* READOUTS */
      kilnTemp: x.kilnTemp,
      tempWindow: x.window,
      roastX: x.roastX,
      roastYield: x.roastYield,
      coalUsed: x.coalUsed,
      coalWaste: x.coalWaste,
      coalPerAlum: x.alumMass > EPS ? x.coalUsed / x.alumMass : 0,
      calcinedMass: x.calcined,
      leachRate: x.leachRate,
      leachWater: x.leachShi,
      leachedAlum: x.leachedAlum,
      boilRatio: x.boilRatio,
      boilSigma: x.boilSigma,
      evapRate: x.pan.evap,
      butterfly: x.butterfly,
      crystRate: x.rate,
      diaofan: x.diaofan,
      gangfan: x.gangfan,
      panGood: x.panGood,
      crystalMass: x.crystalMass,
      whiteness: x.whiteness,
      alumMass: x.alumMass,
      totalYield: x.totalYield,
      residue: x.residue,
      redAlum: x.redAlum,
      cycleDays: x.cycleDays,

      /* 状态 */
      status, statusText, statusLevel, bottleneck, chainNote,

      /* 额外量：测试、场景与教学用 */
      coalRatio: x.p.coalRatio,
      oreGrade: x.p.oreGrade,
      kRate: x.kRate,
      lossMass: x.lossMass,
      slagRoast: x.slagRoastRest,
      timeAlum: x.timeAlum,
      waterMass: x.waterMass,
      motherAlum: x.motherAlum,
      motherImp: x.motherImp,
      trapped: x.trapped,
      vatSludge: x.vatSludge,
      sigmaEff: x.sigmaEff,
      coolFactor: x.coolFactor,
     panCrystals: x.pan.Kgood,
      panSlag: x.panSlag,
      panWater: x.panWater,
      panS: x.pan.S,
      vatAlum: x.vatAlum,
      occRate: x.occl,
      satFactor: x.satFactor,
      heatFactor: x.heatFactor,
      yieldRatio: x.alumMass / x.batch,
      vsA: x.alumMass / C.A.alumOut,          // 对照 A 级的「五百斤 → 二百斤」
      boilWaterShi: x.pan.W / C.danToJin,
    };
  }

  /** 推进一帧。本模型是稳态的，step 只推进演示用的时间相位。 */
  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || !(dt > 0)) return;
    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：模型无慢过程，这里只把时间相位走起来。 */
  spinUp(seconds = 60) {
    const ts = this.timeScale;
    this.timeScale = 1;
    const dt = 1 / 120;
    const n = Math.round(seconds / dt);
    for (let i = 0; i < n; i++) this.step(dt);
    this.timeScale = ts;
  }
}
