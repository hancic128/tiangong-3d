/**
 * 造皮纸仿真
 *
 * 这不是一台机器，而是一条「工艺链」。五环（CHAIN）：
 *   皮（皮竹料）→ 蒸（漂浸 / 煮糜）→ 浆（打浆）→ 抄（抄纸 / 压榨）→ 纸（焙干）
 *
 * 模型（除注明外均为复原值 E，依据见 data.js 的 CONST 注释）：
 *
 *  1. 原料与纤维
 *     楮皮 / 桑皮纤维长 L_b = 8 mm，嫩竹麻 L_z = 2 mm；
 *     按「楮皮占比」x 加权：L0 = x·L_b + (1−x)·L_z。
 *     原文默认「楮皮六十斤 + 嫩竹麻四十斤」，所以 x = 0.6。
 *
 *  2. 煮糜
 *     完成度 C = 1 − e^(−t/τ)，τ = 1.4 h；关掉「入釜煮糜」时 C = 0.25。
 *     一锅 85 kg，煮 t h，出料周转 1 h；日煮产能 = 85·10/(t+1) kg/日。
 *
 *  3. 打浆窗口
 *     分散度 D = 1 − e^(−B/24)
 *     纤维保留 R = 1 / (1 + (B/60)^4)
 *     打浆因子 η = √(D·R)，再按峰值归一化得「打浆适宜度」。
 *     B 太大，R 下降（过打则短）；B 太小，D 下降（欠打则粗）。
 *     打浆损失 = 1 − 0.14·B/100（fines 流失）。
 *
 *  4. 成浆与出纸
 *     成浆率 Y = (x·0.46 + (1−x)·0.50) · C · 0.94 · (1 − 0.14·B/100)
 *     拉力指数 T = 32 · √(L0·R) · η · √C       （N·m/g）
 *     纸厚 = 每张克重 / 0.65                    （μm）
 *
 *  5. 产能链
 *     每张绝干浆 m = 荡帘次数 · 13 g；克重 G = m / 0.651 m²；
 *     手抄节拍 t_s = 28 + 5·dips 秒；抄纸产能 = 10 h / t_s；
 *     焙干时间 t_d = 0.22 h · (G/60)^0.5；焙干产能 = 18·10 h / t_d；
 *     日产量 = min(皮竹料可抄, 煮糜可抄, 抄纸, 压榨, 焙干)。
 *     → 皮料、煮糜、人手、焙墙五处，谁最小谁就是瓶颈。
 *
 *  6. 对照
 *     同一套设备与参数下，纯竹纸（x=0）的纤维更短、原料更便宜、成浆率略高；
 *     模型同时给出竹纸拉力对照与「竹纸浆可抄」张数，供课堂比较。
 *
 *  7. 演示
 *     theta 驱动抄纸帘的升降；每转一圈 = 抄出一张，sheetCount 累加。
 *     演示周期是实际节拍的压缩（除以 5，夹在 3–10 s），只为看得清；
 *     所有产量读数仍按真实节拍计算。
 */
import { CONST } from './data.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** 打浆三件套：分散度、纤维保留、未归一化的强度因子。 */
function beatParts(B) {
  const b = Math.max(0, B);
  const dispersion = 1 - Math.exp(-b / CONST.beat.dispTau);
  const lenKeep = 1 / (1 + Math.pow(b / CONST.beat.lenScale, CONST.beat.lenPower));
  return { dispersion, lenKeep, factor: Math.sqrt(dispersion * lenKeep) };
}

/** 扫描出的打浆窗口峰值与峰值位置（模块加载时算一次）。 */
const BEAT = (() => {
  let peak = 0;
  let opt = 0;
  for (let b = 0; b <= 100.0001; b += 0.25) {
    const { factor } = beatParts(b);
    if (factor > peak) { peak = factor; opt = b; }
  }
  return { peak, opt };
})();

export class ZaozhipiSim {
  constructor(params = {}) {
    this.p = {
      bastShare: 60,
      feed: 120,
      cookHours: 4,
      beat: 40,
      dips: 3,
      boil: 1,
      fire: 1,
      ...params,
    };
    this.theta = 0;
    this.omega = 0;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
    this.sheetCount = 0;
  }

  set(key, value) { this.p[key] = value; }

  /** 抄纸一张的真实节拍（s）。 */
  _tSheet() {
    const dips = Math.max(1, Math.round(this.p.dips));
    return CONST.papermaking.baseSec + dips * CONST.papermaking.perDipSec;
  }

  /** 3D 演示周期：真实节拍压缩，只影响动画，不影响读数。 */
  _visualPeriod() {
    const C = CONST.papermaking;
    return clamp(this._tSheet() / C.visualDivisor, C.visualMin, C.visualMax);
  }

  _core() {
    const C = CONST;
    const p = this.p;

    /* ---- 原料 ---- */
    const share = clamp((Number(p.bastShare) || 0) / 100, 0, 1);
    const feed = Math.max(0, Number(p.feed) || 0);
    const fiberA = C.fiber.bast;
    const fiberB = C.fiber.bamboo;
    const rawYield = share * fiberA.yield + (1 - share) * fiberB.yield;
    const fiberLengthRaw = share * fiberA.lengthMm + (1 - share) * fiberB.lengthMm;
    const pricePerKg = share * fiberA.price + (1 - share) * fiberB.price;

    /* ---- 煮糜 ---- */
    const cookHours = Math.max(0, Number(p.cookHours) || 0);
    const boil = !!p.boil;
    const fire = !!p.fire;
    const cookFactor = boil
      ? 1 - Math.exp(-cookHours / C.cook.tauH)
      : C.cook.coldFactor;
    const potCap = (C.cook.potBatchKg * C.papermaking.workHours) /
      (cookHours + C.cook.potTurnoverH);
    const processedKg = Math.min(feed, potCap);

    /* ---- 打浆 ---- */
    const B = clamp(Number.isFinite(Number(p.beat)) ? Number(p.beat) : 40, 0, 100);
    const { dispersion, lenKeep, factor: beatFactor } = beatParts(B);
    const beatScore = BEAT.peak > 0 ? beatFactor / BEAT.peak : 0;
    const beatYield = 1 - C.beat.yieldLoss * (B / 100);
    const effectiveFiber = fiberLengthRaw * lenKeep;

    /* ---- 成浆与强度 ---- */
    const processYield = rawYield * cookFactor * C.wash.retention * beatYield;
    const tensileIndex = C.fiber.strengthK * Math.sqrt(effectiveFiber) *
      beatScore * Math.sqrt(cookFactor);

    /* ---- 抄纸 ---- */
    const dips = Math.max(1, Math.round(Number(p.dips) || 1));
    const sheetMassG = dips * C.sheet.massPerDipG;
    const grammage = sheetMassG / C.sheet.area;
    const thickness = grammage / C.sheet.bulkDensity; // μm
    const tSheet = C.papermaking.baseSec + dips * C.papermaking.perDipSec;
    const handCap = (C.papermaking.workHours * 3600) / tSheet;
    const dryH = C.drying.baseHours *
      Math.pow(grammage / C.sheet.refGrammage, C.drying.grammageExponent);
    const dryCap = fire ? (C.drying.positions * C.papermaking.workHours) / dryH : 0;
    const pressCap = (C.press.batchSheets * C.papermaking.workHours) / C.press.cycleHours;

    const pulpPerDay = processedKg * processYield;
    const pulpSheets = sheetMassG > 0 ? (pulpPerDay * 1000) / sheetMassG : 0;

    /* ---- 瓶颈 ---- */
    const upstreamStage = potCap < feed ? 1 : 0; // 0 皮料 / 1 煮糜
    const cands = [
      { i: upstreamStage, key: 'pulp', cap: pulpSheets, name: upstreamStage === 0 ? '皮竹料' : '煮糜' },
      { i: 3, key: 'hand', cap: handCap, name: '抄纸' },
      { i: 3, key: 'press', cap: pressCap, name: '压榨' },
      { i: 4, key: 'dry', cap: dryCap, name: '焙干' },
    ];
    const lim = cands.reduce((a, b) => (b.cap < a.cap ? b : a));
    const sheetsPerDay = Math.max(0, lim.cap);

    /* ---- 出纸率与单耗 ---- */
    const paperPerDay = sheetsPerDay * sheetMassG / 1000; // kg 干纸/日
    const yieldRate = feed > 0 ? paperPerDay / feed : 0;
    const materialPer1000 = sheetsPerDay > 0 ? (feed * 1000) / sheetsPerDay : 0;

    /* ---- 竹纸对照 ---- */
    const bambooRawYield = fiberB.yield;
    const bambooProcessYield = bambooRawYield * cookFactor * C.wash.retention * beatYield;
    const bambooFiberLengthRaw = fiberB.lengthMm;
    const bambooEffectiveFiber = bambooFiberLengthRaw * lenKeep;
    const bambooTensile = C.fiber.strengthK * Math.sqrt(bambooEffectiveFiber) *
      beatScore * Math.sqrt(cookFactor);
    const bambooSheets = sheetMassG > 0
      ? (processedKg * bambooProcessYield * 1000) / sheetMassG
      : 0;
    const costPerKgPaper = processYield > 0 ? pricePerKg / processYield : 0;
    const bambooCostPerKgPaper = bambooProcessYield > 0
      ? fiberB.price / bambooProcessYield
      : 0;
    const costIndex = bambooCostPerKgPaper > 0
      ? (costPerKgPaper / bambooCostPerKgPaper) * 100
      : 0;

    return {
      C, p, share, feed, fiberA, fiberB, rawYield, fiberLengthRaw, pricePerKg,
      cookHours, boil, fire, cookFactor, potCap, processedKg,
      B, dispersion, lenKeep, beatFactor, beatScore, beatYield, effectiveFiber,
      processYield, tensileIndex,
      dips, sheetMassG, grammage, thickness, tSheet, handCap, dryH, dryCap, pressCap,
      pulpPerDay, pulpSheets, upstreamStage, lim, sheetsPerDay,
      paperPerDay, yieldRate, materialPer1000,
      bambooRawYield, bambooProcessYield, bambooFiberLengthRaw, bambooEffectiveFiber,
      bambooTensile, bambooSheets, costPerKgPaper, bambooCostPerKgPaper, costIndex,
      visualPeriod: this._visualPeriod(),
    };
  }

  derive() {
    const c = this._core();
    const {
      C, p, share, feed, fiberA, fiberB, rawYield, fiberLengthRaw, pricePerKg,
      cookHours, boil, fire, cookFactor, potCap, processedKg,
      B, dispersion, lenKeep, beatFactor, beatScore, beatYield, effectiveFiber,
      processYield, tensileIndex,
      dips, sheetMassG, grammage, thickness, tSheet, handCap, dryH, dryCap, pressCap,
      pulpPerDay, pulpSheets, lim, sheetsPerDay,
      paperPerDay, yieldRate, materialPer1000,
      bambooProcessYield, bambooTensile, bambooSheets,
      costPerKgPaper, bambooCostPerKgPaper, costIndex,
    } = c;

    let status = 'ok';
    let statusLevel = 'ok';
    let bottleneck = -1;
    let statusText = '';
    let chainNote = '';

    if (!fire) {
      status = 'nofire';
      statusLevel = 'idle';
      bottleneck = 4;
      statusText = `停火：焙墙不热，湿纸无法焙干，日产为 0。前面蒸煮、打浆、抄纸仍照常进行，成浆率仍为 ${(processYield * 100).toFixed(1)}%。`;
      chainNote = '瓶颈在<b>焙干</b>：焙火一停，抄出的湿纸只能堆着。链的最后一段断了，产品就出不来。';
    } else if (!boil) {
      status = 'boil';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `未煮：冷水浸不下胶质，完成度按 ${(cookFactor * 100).toFixed(0)}% 计，成浆率只有 ${(processYield * 100).toFixed(1)}%，拉力 ${tensileIndex.toFixed(0)} N·m/g。把「入釜煮糜」打开。`;
      chainNote = '瓶颈在<b>煮糜</b>：没有入釜煮糜，石灰与热力没有把胶质脱掉；后面的帘、墙再好也抄不出强纸。';
    } else if (cookFactor < C.cook.warnFactor) {
      status = 'undercook';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `煮得不够：煮糜完成度 ${(cookFactor * 100).toFixed(0)}%，成浆率 ${(processYield * 100).toFixed(1)}%，拉力 ${tensileIndex.toFixed(0)} N·m/g；再煮些时候。`;
      chainNote = '瓶颈在<b>煮糜</b>：时间太短，胶质没有煮脱，纤维还成束；时间再长些，成浆率与拉力才上得来。';
    } else if (beatScore < C.beat.warnScore) {
      const under = B < BEAT.opt;
      status = under ? 'underbeat' : 'overbeat';
      statusLevel = 'warn';
      bottleneck = 2;
      if (under) {
        statusText = `欠打：打浆度只有 ${B.toFixed(0)} °SR，纤维束未散开，适宜度 ${(beatScore * 100).toFixed(0)}%，拉力 ${tensileIndex.toFixed(0)} N·m/g。纸面会粗。`;
        chainNote = '瓶颈在<b>打浆</b>（质量）：欠打，纤维束未分散，纸面粗、拉力低。把打浆度调回窗口中段。';
      } else {
        statusText = `过打：打浆度 ${B.toFixed(0)} °SR，纤维被切短（有效长 ${effectiveFiber.toFixed(1)} mm），适宜度 ${(beatScore * 100).toFixed(0)}%，拉力反降到 ${tensileIndex.toFixed(0)} N·m/g。`;
        chainNote = '瓶颈在<b>打浆</b>（质量）：过打，纤维被切短，纸的拉力反而下降。打浆不是越久越好。';
      }
    } else if (lim.key === 'pulp') {
      bottleneck = lim.i;
      if (lim.i === 0) {
        status = 'fiber';
        statusText = `皮竹料限产：日投 ${feed.toFixed(0)} kg，成浆率 ${(processYield * 100).toFixed(1)}%，纸浆够抄 ${pulpSheets.toFixed(0)} 张；抄纸可抄 ${handCap.toFixed(0)} 张，焙墙可焙 ${dryCap.toFixed(0)} 张。`;
        chainNote = '瓶颈在<b>皮竹料</b>：不是后面手慢，是前面料少。可增加日投料，或提高成浆率（配比、煮糜、打浆、洗涤都会影响它）。';
      } else {
        status = 'cook';
        statusText = `煮糜限产：一锅 ${C.cook.potBatchKg} kg，煮 ${cookHours.toFixed(1)} h，出料周转另算 ${C.cook.potTurnoverH} h，一天 ${C.papermaking.workHours} h 最多煮 ${potCap.toFixed(0)} kg；纸浆够抄 ${pulpSheets.toFixed(0)} 张。`;
        chainNote = '瓶颈在<b>煮糜</b>：煮得越久，一锅周转越慢；原料再多也下不了锅。';
      }
    } else if (lim.key === 'hand') {
      status = 'hand';
      bottleneck = 3;
      statusText = `抄纸限产：一张约 ${tSheet.toFixed(0)} 秒，一天 ${C.papermaking.workHours} h 最多 ${handCap.toFixed(0)} 张；纸浆够抄 ${pulpSheets.toFixed(0)} 张，焙墙可焙 ${dryCap.toFixed(0)} 张。`;
      chainNote = '瓶颈在<b>抄纸</b>：一张纸的秒数决定一天能抄多少张。要增产先加人手，或少荡几次（纸会变薄）。';
    } else if (lim.key === 'press') {
      status = 'press';
      bottleneck = 3;
      statusText = `压榨限产：每批 ${C.press.batchSheets} 张、压 ${C.press.cycleHours} h，一天最多 ${pressCap.toFixed(0)} 张；抄纸可抄 ${handCap.toFixed(0)} 张。`;
      chainNote = '瓶颈在<b>压榨</b>：叠纸太满，榨不及，湿纸压不干。';
    } else {
      status = 'dry';
      bottleneck = 4;
      statusText = `焙墙限产：一次挂 ${C.drying.positions} 张，每张焙 ${dryH.toFixed(2)} h，一天最多 ${dryCap.toFixed(0)} 张；纸浆够抄 ${pulpSheets.toFixed(0)} 张，抄纸可抄 ${handCap.toFixed(0)} 张。`;
      chainNote = '瓶颈在<b>焙干</b>：皮纸大而厚，焙墙挂不下、焙不干；纸越厚，焙得越慢。';
    }

    return {
      // READOUTS 的全部 id
      fiberLength: effectiveFiber,
      tensile: tensileIndex,
      beatScore,
      pulpYield: processYield,
      yieldRate,
      grammage,
      thickness,
      sheetsPerDay,
      materialPer1000,
      costIndex,
      bambooTensile,
      bambooSheets,
      cookCap: potCap,
      handCap,
      dryCap,

      // 诊断量
      status,
      statusText,
      statusLevel,
      bottleneck,
      chainNote,
      share,
      feed,
      rawYield,
      fiberLengthRaw,
      pricePerKg,
      cookHours,
      cookFactor,
      processedKg,
      potCap,
      B,
      dispersion,
      lenKeep,
      beatFactor,
      beatPeak: BEAT.peak,
      beatOpt: BEAT.opt,
      beatYield,
      effectiveFiber,
      processYield,
      tensileIndex,
      dips,
      sheetMassG,
      tSheet,
      dryHours: dryH,
      pressCap,
      pulpPerDay,
      pulpSheets,
      paperPerDay,
      bambooProcessYield,
      bambooFiberLengthRaw: c.bambooFiberLengthRaw,
      bambooEffectiveFiber: c.bambooEffectiveFiber,
      costPerKgPaper,
      bambooCostPerKgPaper,
      visualPeriod: c.visualPeriod,
      i: 0,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    // 抄纸帘的演示周期：只为让升降和纸页生成看得见；产量仍按 tSheet 计算。
    const period = this._visualPeriod();
    this.omega = TAU / period;
    const dTheta = this.omega * dt;
    this.theta += dTheta;

    // 每转一圈 = 抄出一张纸（演示计数，供 build 生成纸页）。
    if (this.theta >= TAU) {
      const n = Math.floor(this.theta / TAU);
      this.sheetCount += n;
      this.theta -= n * TAU;
    }

    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：让动画进入可持续的稳定节奏，也是让首屏有若干张纸可看。 */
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
