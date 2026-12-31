/**
 * 铸钱仿真
 *
 * 《天工开物·冶铸第八·钱》把铸钱拆成：铜铅配料 → 母钱 → 空匡翻砂 →
 * 熔罐洪炉 → 逐一倾入 → 冷定开匡得钱树 → 摘断 → 先锉边沿、后锉平面 → 钱。
 *
 * 宋应星给的是**可操作的相对量与经验**（铜六七铅三四、母钱百文、
 * 一罐十斤、土七炭三、只合十余匡、倭铅见烈火耗四分之一、每火十耗其一、
 * 高钱铜九铅一掷地作金声），没有给温度、合金熔点、型砂含水与透气、
 * 浇注速度、钱重、每日熔次、成品率与日产量。本模型把前者写成公式，
 * 把后者标成 E 级复原：
 *
 *   1. 合金（Cu–Pb 二元，E；原文是「红铜 + 倭铅」，不是《铸钟》的铜锡）
 *      T_m = 1083 − 600·f_Pb                     （熔点，C/E）
 *      HB  = 50 − 45·f_Pb                        （铅越多越软，C/E）
 *      ring = 1 − 0.9·smooth(0.15, 0.50, f_Pb)   （掷地声，E）
 *      合金合格 = 铅太少「铜硬难铸」× 铅太多「钱软声木」两端扣分（E）
 *
 *   2. 熔炉
 *      空气因子 a = [风量/(风量 + 0.12)] × 1.12    （满风归一为 1）
 *      燃烧强度 p = 木炭 × a
 *      炉温 T = 20 + 1500·p                        （E）
 *      熔透门槛 T_need = T_m + 100°C               （E）
 *      过火：1100 → 1450°C 之间 smooth 过渡，铅最多损 25%、铜最多损 10%
 *             （方向与上限出 A 级原文，映射为 E）
 *
 *   3. 型砂（土 + 炭末）
 *      含水率 m：干端 dry = smooth(0.5, 2.5, m)
 *                 湿端 wet = 1 − 0.9·smooth(4, 8, m)
 *      透气   v：vent = smooth(20, 60, v) × [1 − 0.85·smooth(70, 100, v)]
 *      砂型合格率 = dry × wet × vent              （E）
 *
 *   4. 批量（三个 A 级数字互相约束）
 *      每型实排 = min(每型钱数, 母钱 100 文)
 *      每型用铜 = 实排钱数 × 钱坯 4.0 g × (1 + 空梗 35%)
 *      可浇型数 = min(每炉型数, floor(可用铜液 / 每型用铜))
 *
 *   5. 浇铸
 *      t_fill = 总铜液 kg / (1.0 kg/s × 浇速%)
 *      t_flow = 3 s + 0.04·过热度
 *      t_fill/t_flow 过大 → 冷隔；浇速过大 → 卷气
 *
 *   6. 锉工
 *      毛刺去除 = smooth(0, 2, 遍数)；每遍损耗 0.06 g/枚
 *      成钱重 = 4.0 g − 0.06·遍数；重量合格 = smooth(3.4, 3.7, 成钱重)
 *
 *   7. 成品率与日产量
 *      Y = 熔透 × 砂型 × 浇铸 × 合金 × 锉工
 *      日产钱 = 可浇型数 × 每型实排 × 每日 6 熔次 × Y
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

/** 铜铅合金熔点 °C：线性近似（C/E）。原文给的是「铜六七、铅三四」与「铜九铅一」。 */
export function meltingPoint(pbFrac) {
  return CONST.alloy.meltCu - CONST.alloy.meltSlope * clamp(pbFrac, 0, 1);
}

/** 布氏硬度指标 HB：铅比越高越软（C/E）。 */
export function hardnessHB(pbFrac) {
  return CONST.alloy.hardBase - CONST.alloy.hardPerPb * clamp(pbFrac, 0, 1);
}

/**
 * 掷地声评分 0–1：铅 15% 起明显声木，50% 落到下限 0.10。
 * 「高钱铜九铅一」（铅 10%）是本模型的满分点（A 级原文对应）。
 */
export function ringScore(pbFrac) {
  return 1 - 0.9 * smooth(CONST.alloy.soundStart, CONST.alloy.soundEnd, pbFrac);
}

/** 型砂：干 × 湿 × 透气（E）。现代型砂 2–4% 含水是 C 级常识。 */
export function sandQuality(moistPct, ventPct) {
  const dry = smooth(CONST.sand.dryStart, CONST.sand.dryEnd, moistPct);
  const wet = 1 - CONST.sand.steamMax *
    smooth(CONST.sand.wetStart, CONST.sand.wetEnd, moistPct);
  const v = clamp(ventPct, 0, 100);
  const vent = smooth(CONST.sand.ventLowStart, CONST.sand.ventLowEnd, v) *
    (1 - CONST.sand.ventHighLoss *
      smooth(CONST.sand.ventHighStart, CONST.sand.ventHighEnd, v));
  return {
    dry, wet, vent,
    factor: dry * wet * vent,
    poreLoss: 1 - wet,
  };
}

/** 浇铸：冷隔（浇太慢）与卷气（浇太急）（E）。 */
export function pourQuality(fillTime, flowTime, pourFrac) {
  const ratio = Number.isFinite(fillTime) ? fillTime / flowTime : 99;
  const coldLap = CONST.pour.coldMax * smooth(
    CONST.pour.coldStart, CONST.pour.coldStart + CONST.pour.coldSpan, ratio,
  );
  const turbLoss = CONST.pour.turbMax *
    smooth(CONST.pour.turbStart, 1, clamp(pourFrac, 0, 1));
  return { ratio, coldLap, turbLoss, factor: (1 - coldLap) * (1 - turbLoss) };
}

/** 锉工：毛刺去除 × 重量合格（E）。 */
export function fileQuality(passes) {
  const burr = smooth(0, CONST.coin.burrEnd, passes);
  const loss = CONST.coin.fileLossPerPassG * passes;
  const weight = CONST.coin.blankG - loss;
  const weightFactor = smooth(
    CONST.coin.weightStartG, CONST.coin.weightEndG, weight,
  );
  return { burr, loss, weight, weightFactor, factor: burr * weightFactor };
}

/** 一罐铜铅的净重（kg）：原文「一罐约载铜、铅十斤」（A），换算为 C。 */
export function crucibleKg() {
  return CONST.pour.crucibleJin * CONST.units.jinKg;
}

export class ZhuQianSim {
  constructor(params = {}) {
    this.p = {
      pb: 30,        // 铅比 %（原文：铜六七、铅三四；高钱铜九铅一）
      fire: 1,       // 起火 / 停火
      fuel: 80,      // 木炭 %
      air: 70,       // 风量 %
      moist: 3.5,    // 型砂含水率 %
      vent: 65,      // 砂型透气 %
      pour: 80,      // 浇注速度 %
      coins: 100,    // 每型钱数（文）
      molds: 10,     // 每炉型数（型）
      file: 2,       // 锉边遍数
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

    /* ---------- 合金（Cu–Pb，E） ---------- */
    const pbFrac = clamp(Number(p.pb) || 0, 0, 100) / 100;
    const meltPoint = meltingPoint(pbFrac);
    const meltNeedT = meltPoint + C.heat.superheat;

    /* ---------- 熔炉：木炭 × 风量 ---------- */
    const airFrac = clamp(Number(p.air) || 0, 0, 100) / 100;
    const fuelFrac = clamp(Number(p.fuel) || 0, 0, 100) / 100;
    const airFactor = airFrac > 1e-9
      ? (airFrac / (airFrac + C.heat.airHalf)) * (1 + C.heat.airHalf)
      : 0;
    const heatPower = fuelFrac * airFactor;
    const combustionOn = !!p.fire && heatPower > 1e-6;
    const furnaceT = combustionOn ? C.ambientT + C.heat.tScale * heatPower : C.ambientT;
    const melted = combustionOn && furnaceT >= meltNeedT;
    const superheat = furnaceT - meltPoint;

    /* ---------- 过火烧损：铅（倭铅）先走 ---------- */
    const overFrac = combustionOn
      ? smooth(C.heat.lossStartT, C.heat.lossFullT, furnaceT)
      : 0;
    const burnPb = combustionOn ? C.heat.burnPbMax * overFrac : 0;
    const burnCu = combustionOn ? C.heat.burnCuMax * overFrac : 0;
    const remaining = (1 - pbFrac) * (1 - burnCu) + pbFrac * (1 - burnPb);
    const metalLoss = combustionOn ? Math.max(0, 1 - remaining) : 0;
    const pbActual = remaining > 1e-12
      ? (pbFrac * (1 - burnPb)) / remaining
      : 0;
    const hardness = hardnessHB(pbActual);
    const ring = ringScore(pbActual);
    const lowFactor = C.alloy.lowPbFloor +
      (1 - C.alloy.lowPbFloor) *
      smooth(C.alloy.lowPbStart, C.alloy.lowPbEnd, pbActual);
    const highFactor = 1 - C.alloy.highPbLoss *
      smooth(C.alloy.highPbStart, C.alloy.highPbEnd, pbActual);
    const alloyFactor = lowFactor * highFactor;

    /* ---------- 型砂：含水与透气 ---------- */
    const moisture = clamp(Number(p.moist) || 0, 0, 20);
    const ventPct = clamp(Number(p.vent) || 0, 0, 100);
    const sand = sandQuality(moisture, ventPct);
    const sandFactor = sand.factor;

    /* ---------- 批量：母钱 / 铜液 / 砂箱三者互相约束 ---------- */
    const coinsReq = clamp(Math.round(Number(p.coins) || 0), 0, 999);
    const coinsPerMold = Math.min(coinsReq, C.coin.motherCoins);
    const motherLimited = coinsReq > C.coin.motherCoins;
    const blankKg = C.coin.blankG / 1000;
    const metalPerMoldKg = coinsPerMold * blankKg * (1 + C.pour.gatingFrac);
    const potKg = crucibleKg();
    const usableKg = potKg * remaining;
    const moldsPossible = metalPerMoldKg > 1e-9
      ? Math.floor(usableKg / metalPerMoldKg + 1e-9)
      : 0;
    const moldsReq = clamp(Math.round(Number(p.molds) || 0), 0, 999);
    const moldsFilled = Math.max(0, Math.min(moldsReq, moldsPossible));
    const metalShort = moldsReq > moldsPossible;
    const totalMetalKg = moldsFilled * metalPerMoldKg;

    /* ---------- 浇铸：冷隔与卷气 ---------- */
    const pourFrac = clamp(Number(p.pour) || 0, 0, 100) / 100;
    const fillTime = pourFrac > 1e-9
      ? totalMetalKg / (C.pour.capacityKgS * pourFrac)
      : Infinity;
    const flowTime = C.pour.flowBase +
      C.pour.flowPerSuperheat * Math.max(0, superheat);
    const pour = pourQuality(fillTime, flowTime, pourFrac);
    const pourFactor = pour.factor;
    const pourTime = Number.isFinite(fillTime) ? fillTime : 0;

    /* ---------- 锉工 ---------- */
    const filePasses = clamp(Math.round(Number(p.file) || 0), 0, C.coin.filePassMax);
    const file = fileQuality(filePasses);
    const fileFactor = file.factor;

    /* ---------- 成品率与日产量 ---------- */
    const meltedFactor = melted ? 1 : 0;
    const yieldRate = meltedFactor * sandFactor * pourFactor *
      alloyFactor * fileFactor;
    const heatsPerDay = C.coin.heatsPerDay;
    const coinDay = moldsFilled * coinsPerMold * heatsPerDay * yieldRate;
    const coinDayKg = coinDay * file.weight / 1000;
    const metalPerDay = heatsPerDay * potKg;

    /* ---------- 演示相位 ---------- */
    const heatShare = C.visual.heatShare;
    const pourShare = C.visual.pourShare;
    const coolShare = C.visual.coolShare;
    const fileShare = C.visual.fileShare;
    const collectShare = C.visual.collectShare;

    return {
      C, p,
      pbFrac, meltPoint, meltNeedT,
      airFrac, fuelFrac, airFactor, heatPower, combustionOn,
      furnaceT, melted, superheat,
      overFrac, burnPb, burnCu, remaining, metalLoss, pbActual,
      hardness, ring, lowFactor, highFactor, alloyFactor,
      moisture, ventPct, dry: sand.dry, wet: sand.wet, vent: sand.vent,
      sandFactor, poreLoss: sand.poreLoss,
      coinsReq, coinsPerMold, motherLimited,
      metalPerMoldKg, potKg, usableKg, moldsPossible, moldsReq,
      moldsFilled, metalShort, totalMetalKg,
      pourFrac, fillTime, flowTime, fillRatio: pour.ratio,
      coldLap: pour.coldLap, turbLoss: pour.turbLoss,
      pourFactor, pourTime,
      filePasses, burr: file.burr, fileLoss: file.loss,
      coinWeight: file.weight, weightFactor: file.weightFactor, fileFactor,
      meltedFactor, yieldRate,
      heatsPerDay, coinDay, coinDayKg, metalPerDay,
      heatShare, pourShare, coolShare, fileShare, collectShare,
    };
  }

  derive() {
    const c = this._core();
    const phase = ((this.theta % TAU) + TAU) % TAU / TAU;

    /* 相位：熔炼 → 浇注 → 冷却 → 锉边 → 收钱 */
    let phaseName = 'idle';
    if (c.combustionOn) {
      const a = c.heatShare;
      const b = a + c.pourShare;
      const d = b + c.coolShare;
      const e = d + c.fileShare;
      if (phase < a) phaseName = 'heat';
      else if (phase < b) phaseName = 'pour';
      else if (phase < d) phaseName = 'cool';
      else if (phase < e) phaseName = 'file';
      else phaseName = 'collect';
    }

    const tf = (x, d = 0) => Number(x).toFixed(d);
    let status = 'ok';
    let statusLevel = 'ok';
    let bottleneck = -1;
    let statusText = '';
    let chainNote = '';

    if (!this.p.fire) {
      status = 'idle';
      statusLevel = 'idle';
      bottleneck = 2;
      statusText = `停火：炉里没有新炭，炉温回落到 ${tf(c.furnaceT)}°C；铜铅不熔，后面的浇注与锉边都无从谈起。`;
      chainNote = '瓶颈在<b>铸</b>：原文说「洪炉扇合」；把「起火」打开，热才进得了铜液。';
    } else if (!c.combustionOn) {
      status = 'stalled';
      statusLevel = 'idle';
      bottleneck = 2;
      statusText = `烧不起来：木炭 ${tf(this.p.fuel)}% × 风量 ${tf(this.p.air)}%，燃烧强度为 0，炉温只有 ${tf(CONST.ambientT)}°C。`;
      chainNote = '瓶颈在<b>铸</b>：燃料与风缺一不可。';
    } else if (!c.melted) {
      status = 'underfire';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `欠火：炉温 ${tf(c.furnaceT)}°C，低于 ${tf(c.pbFrac * 100)}% 铅青铜所需的 ${tf(c.meltNeedT)}°C（熔点 ${tf(c.meltPoint)}°C + 过热度 ${CONST.heat.superheat}°C）。铜没化开，浇不了。`;
      chainNote = '瓶颈在<b>铸</b>：加炭、加风，或把铅比调高以降低熔点。原文「铜先入化，然后投铅」——火候不到，铅也投不进去。';
    } else if (c.overFrac > CONST.heat.warnOverFrac) {
      status = 'overfire';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `过火：炉温 ${tf(c.furnaceT)}°C，越过 ${CONST.heat.lossStartT}°C 的氧化门槛；金属烧损 ${tf(c.metalLoss * 100, 1)}%，实际铅比由 ${tf(c.pbFrac * 100, 1)}% 降到 ${tf(c.pbActual * 100, 1)}%，成品率 ${tf(c.yieldRate * 100, 1)}%。`;
      chainNote = '瓶颈在<b>铸</b>：原文「倭铅每见烈火，必耗四分之一」「每火十耗其一」——火里有损耗，先走的是铅。';
    } else if (c.motherLimited) {
      status = 'mother';
      statusLevel = 'warn';
      bottleneck = 0;
      statusText = `母钱不够：想每型排 ${tf(c.coinsReq)} 文，母钱只有 ${CONST.coin.motherCoins} 文（原文「以母钱百文」），实际每型只能排 ${tf(c.coinsPerMold)} 文。`;
      chainNote = '瓶颈在<b>母</b>：母钱百文是硬上限。原文「以母钱百文（用锡雕成），或字或背布置其上」——母钱是砂型阳模，不是模具耗材。';
    } else if (c.metalShort) {
      status = 'shortmetal';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `铜液不够：一罐约 ${tf(c.potKg, 3)} kg（原文「一罐约载铜、铅十斤」），扣掉烧损只剩 ${tf(c.usableKg, 3)} kg，每型要 ${tf(c.metalPerMoldKg, 3)} kg，只够浇 ${tf(c.moldsPossible)} 型；想浇 ${tf(c.moldsReq)} 型，剩下 ${tf(c.moldsReq - c.moldsPossible)} 型是空的。`;
      chainNote = '瓶颈在<b>铸</b>：母钱定每型钱数，铜液定每炉型数，砂箱定批量——原文「只合十余匡」正是被一罐十斤卡住的。';
    } else if (c.sandFactor < CONST.quality.warnSand) {
      statusLevel = 'warn';
      bottleneck = 1;
      if (c.dry < c.wet && c.dry < c.vent) {
        status = 'sanddry';
        statusText = `型砂太干：含水率 ${tf(c.moisture, 1)}%，印不出钱腔，砂型合格率 ${tf(c.sandFactor * 100, 1)}%，成品率 ${tf(c.yieldRate * 100, 1)}%。`;
      } else if (c.wet < c.vent) {
        status = 'sandwet';
        statusText = `型砂太湿：含水率 ${tf(c.moisture, 1)}%，铜液入型后水汽化，气孔损失 ${tf(c.poreLoss * 100, 1)}%，砂型合格率 ${tf(c.sandFactor * 100, 1)}%，成品率 ${tf(c.yieldRate * 100, 1)}%。`;
      } else {
        status = c.ventPct < CONST.sand.ventLowEnd ? 'ventlow' : 'venthigh';
        const why = c.ventPct < CONST.sand.ventLowEnd
          ? '气体排不出去，钱上起气孔'
          : '型砂太松，钱腔边缘与文字容易塌';
        statusText = `透气不当：透气 ${tf(c.ventPct)}%，${why}；砂型合格率 ${tf(c.sandFactor * 100, 1)}%，成品率 ${tf(c.yieldRate * 100, 1)}%。`;
      }
      chainNote = '瓶颈在<b>砂</b>：原文「土、炭末筛令极细，填实匡中」——土与炭末要筛细、要填实，还要干湿得当、透气合宜。';
    } else if (c.pourFactor < CONST.quality.warnPour) {
      const cold = c.coldLap >= c.turbLoss;
      status = cold ? 'coldlap' : 'turbulent';
      statusLevel = 'warn';
      bottleneck = 2;
      if (cold) {
        statusText = `浇得太慢：充型要 ${tf(c.fillTime, 1)} s，铜液 ${tf(c.flowTime, 1)} s 就开始凝固；冷隔损失约 ${tf(c.coldLap * 100, 0)}%，成品率 ${tf(c.yieldRate * 100, 1)}%。`;
        chainNote = '瓶颈在<b>铸</b>：原文「逐一倾入孔中」看似只是动作，其实规定了下界——慢到先入的铜液在型里冻住，后入的不粘。';
      } else {
        statusText = `浇得太急：充型只有 ${tf(c.fillTime, 1)} s，铜液卷气、冲蚀砂型；卷气损失约 ${tf(c.turbLoss * 100, 0)}%，成品率 ${tf(c.yieldRate * 100, 1)}%。`;
        chainNote = '瓶颈在<b>铸</b>：快也有代价。原文要「洪炉提出熔罐，一人以别钳扶抬罐底相助」，倾得快慢有讲究。';
      }
    } else if (c.alloyFactor < CONST.quality.warnAlloy || c.ring < CONST.quality.warnSound) {
      const wooden = c.ring < CONST.quality.warnSound;
      status = wooden ? 'wood' : 'offalloy';
      statusLevel = 'warn';
      bottleneck = 0;
      if (wooden) {
        statusText = `钱软声木：实际铅比 ${tf(c.pbActual * 100, 1)}%，掷地声只有 ${tf(c.ring * 100, 0)} 分（原文说这类钱「声如木石」），合金合格系数 ${tf(c.alloyFactor * 100, 0)}%。`;
      } else {
        statusText = `钱质不合：实际铅比 ${tf(c.pbActual * 100, 1)}%，掷地声 ${tf(c.ring * 100, 0)} 分，硬度 ${tf(c.hardness, 0)} HB，合金合格系数 ${tf(c.alloyFactor * 100, 0)}%。`;
      }
      chainNote = '瓶颈在<b>母</b>：原文「凡钱高低，以铅多寡分」「若高钱铜九铅一，则掷地作金声矣」——铅少了钱硬难铸，铅多了钱软声木。';
    } else if (c.fileFactor < CONST.quality.warnFile) {
      status = c.burr < c.weightFactor ? 'burr' : 'light';
      statusLevel = 'warn';
      bottleneck = 3;
      if (c.burr < c.weightFactor) {
        statusText = `毛刺没去：锉 ${tf(c.filePasses)} 遍只够刮掉毛刺（原文「先锉边沿」），成钱重 ${tf(c.coinWeight, 2)} g，锉工合格率 ${tf(c.fileFactor * 100, 0)}%，日产 ${tf(c.coinDay, 0)} 文。`;
      } else {
        statusText = `锉得太轻：锉 ${tf(c.filePasses)} 遍，每枚损 ${tf(c.fileLoss, 2)} g，成钱只剩 ${tf(c.coinWeight, 2)} g，重量合格系数 ${tf(c.weightFactor * 100, 0)}%，日产 ${tf(c.coinDay, 0)} 文。`;
      }
      chainNote = '瓶颈在<b>锉</b>：原文「先锉边沿，以竹木条直贯数百文受锉；后锉平面，则逐一为之」——锉少了留毛刺，锉多了钱就轻。';
    } else {
      status = 'ok';
      statusLevel = 'ok';
      bottleneck = -1;
      statusText = `火候正好、砂干、浇得稳、钱质合规、锉得合宜：炉温 ${tf(c.furnaceT)}°C（熔点 ${tf(c.meltPoint)}°C），铅比 ${tf(c.pbActual * 100, 1)}%，掷地声 ${tf(c.ring * 100, 0)} 分，砂型合格率 ${tf(c.sandFactor * 100, 1)}%，浇注 ${tf(c.fillTime, 1)} s，成钱重 ${tf(c.coinWeight, 2)} g，日产 ${tf(c.coinDay, 0)} 文。`;
      chainNote = `五环全通：母钱百文 → 型砂含水 ${tf(c.moisture, 1)}%、透气 ${tf(c.ventPct)}% → 炉温 ${tf(c.furnaceT)}°C 浇 ${tf(c.moldsFilled)} 型 → 锉 ${tf(c.filePasses)} 遍 → 每日 ${tf(c.coinDay, 0)} 文。没有单一瓶颈（−1）。`;
    }

    return {
      /* ---------- READOUTS 的全部 id ---------- */
      furnaceT: c.furnaceT,
      meltPoint: c.meltPoint,
      pbActual: c.pbActual,
      hardness: c.hardness,
      ring: c.ring,
      metalLoss: c.metalLoss,
      sandFactor: c.sandFactor,
      poreLoss: c.poreLoss,
      pourTime: c.pourTime,
      pourFactor: c.pourFactor,
      moldsFilled: c.moldsFilled,
      coinsPerMold: c.coinsPerMold,
      yieldRate: c.yieldRate,
      fileLoss: c.fileLoss,
      coinWeight: c.coinWeight,
      coinDay: c.coinDay,
      coinDayKg: c.coinDayKg,
      metalPerDay: c.metalPerDay,

      /* ---------- 诊断量 ---------- */
      status,
      statusText,
      statusLevel,
      bottleneck,
      chainNote,

      phase,
      phaseName,
      meltNeedT: c.meltNeedT,
      superheat: c.superheat,
      overFrac: c.overFrac,
      burnPb: c.burnPb,
      burnCu: c.burnCu,
      pbFrac: c.pbFrac,
      alloyFactor: c.alloyFactor,
      lowFactor: c.lowFactor,
      highFactor: c.highFactor,
      dry: c.dry,
      wet: c.wet,
      vent: c.vent,
      moisture: c.moisture,
      ventPct: c.ventPct,
      coinsReq: c.coinsReq,
      motherLimited: c.motherLimited,
      metalPerMoldKg: c.metalPerMoldKg,
      potKg: c.potKg,
      usableKg: c.usableKg,
      moldsPossible: c.moldsPossible,
      moldsReq: c.moldsReq,
      metalShort: c.metalShort,
      totalMetalKg: c.totalMetalKg,
      pourFrac: c.pourFrac,
      fillTime: c.fillTime,
      flowTime: c.flowTime,
      fillRatio: c.fillRatio,
      coldLap: c.coldLap,
      turbLoss: c.turbLoss,
      filePasses: c.filePasses,
      burr: c.burr,
      weightFactor: c.weightFactor,
      fileFactor: c.fileFactor,
      heatsPerDay: c.heatsPerDay,
      meltedFactor: c.meltedFactor,
      combustionOn: c.combustionOn,
      melted: c.melted,
      airFactor: c.airFactor,
      heatPower: c.heatPower,
      heatShare: c.heatShare,
      pourShare: c.pourShare,
      coolShare: c.coolShare,
      fileShare: c.fileShare,
      collectShare: c.collectShare,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    const c = this._core();
    this.omega = c.combustionOn ? TAU / CONST.visual.period : 0;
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
   * 预热：把演示推进到浇注段中段，页面一打开就能看到铜液入型。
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
      if (c.melted) {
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
