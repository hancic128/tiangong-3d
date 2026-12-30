/**
 * 造竹纸仿真
 *
 * 这不是一台机器，而是一条「工艺链」。六环：
 *   竹料 → 漂塘 → 煮料 → 抄纸 → 压榨 → 焙干
 *
 * 模型（除注明外均为复原值 E，依据见 data.js 的 CONST 注释）：
 *
 *  1. 漂塘
 *     软化度      S = 1 − exp(−soakDays / 35)
 *
 *  2. 煮料
 *     最佳天数    t_opt = lime ? 8 : 12        （原文：加石灰煮八日八夜；不加则更久）
 *     煮料得率    C = (t/t_opt)^2 · exp(2(1 − t/t_opt))
 *                 → 单峰：t 太短是生料，太长伤纤维；非单调。
 *     成浆率      Y = fiberFraction · S · C    （绝干竹 → 可用干浆的质量收率）
 *
 *  3. 抄纸
 *     每张绝干浆  m_sheet = dips · 14 g
 *     每张克重    G = m_sheet / 0.42 m²
 *     抄纸节拍    t_sheet = 17 + 7·dips  s/张
 *     抄纸产能    N_hand = 10 h / t_sheet
 *
 *  4. 产能链
 *     纸浆可抄    N_pulp = feed · Y · 1000 / m_sheet
 *     焙干时间    t_dry = 0.2 h · (G / 66.7)^0.5
 *     焙干产能    N_dry = 24 · 10 h / t_dry   （fire = 0 时 0）
 *     压榨产能    N_press = 120 张 · 10 h / 0.5 h
 *     日产纸张数  N = min(N_pulp, N_hand, N_dry, N_press)
 *                 → 厚薄（G ↑）与产量（N ↓）是一对硬权衡。
 *
 *  5. 燃料
 *     日耗燃料 F = feed · 0.03 · cookDays + N · 0.05 · (m_sheet/28)
 *                 → 煮得越久、纸越厚，燃料越多。
 *
 *  6. 演示
 *     theta 驱动抄纸帘的升降；每转一圈 = 抄出一张，sheetCount 累加。
 *     演示周期是实际节拍 t_sheet 的压缩（除以 5，夹在 3–10 s），
 *     只为看得清；所有产量读数仍按 t_sheet 的真实值计算。
 */
import { CONST } from './data.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export class ZaozhuSim {
  constructor(params = {}) {
    this.p = {
      soakDays: 100,
      cookDays: 8,
      dips: 2,
      feed: 80,
      lime: 1,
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

    // ---- 漂塘 ----
    const soakDays = Math.max(0, p.soakDays);
    const soak = 1 - Math.exp(-soakDays / C.soakTauDays);

    // ---- 煮料 ----
    const topt = p.lime ? C.cook.optimumLimeDays : C.cook.optimumNoLimeDays;
    const cookDays = Math.max(1e-6, p.cookDays);
    const ratio = cookDays / topt;
    const cook = Math.pow(ratio, C.cook.shape) * Math.exp(C.cook.shape * (1 - ratio));

    // ---- 成浆 ----
    const pulpYield = C.fiberFraction * soak * cook;      // 绝干竹 → 干浆的质量收率
    const dips = Math.max(1, Math.round(p.dips));
    const sheetMassG = dips * C.sheet.massPerDipG;
    const grammage = sheetMassG / C.sheet.area;
    const pulpPerDay = Math.max(0, p.feed) * pulpYield;   // kg 干浆/日

    // ---- 产能 ----
    const pulpSheets = sheetMassG > 0 ? (pulpPerDay * 1000) / sheetMassG : 0;
    const tSheet = C.papermaking.baseSec + dips * C.papermaking.perDipSec;
    const handCap = (C.papermaking.workHours * 3600) / tSheet;
    const tDryH = C.drying.baseHours *
      Math.pow(grammage / C.sheet.refGrammage, C.drying.grammageExponent);
    const dryCap = p.fire
      ? (C.drying.positions * C.papermaking.workHours) / tDryH
      : 0;
    const pressCap = (C.press.batchSheets * C.papermaking.workHours) / C.press.cycleHours;
    const sheetsPerDay = Math.min(pulpSheets, handCap, dryCap, pressCap);

    // ---- 燃料与石灰 ----
    const fuelDryPerSheet = C.fuel.dryKgPerSheet * (sheetMassG / C.sheet.refMassG);
    const fuelPerDay = Math.max(0, p.feed) * C.fuel.cookKgPerKgPerDay * cookDays
      + sheetsPerDay * fuelDryPerSheet;
    const limePerDay = p.lime ? Math.max(0, p.feed) * C.lime.kgPerKgBamboo : 0;

    return {
      C, p, soak, cook, topt, pulpYield, dips,
      sheetMassG, grammage, pulpPerDay,
      pulpSheets, tSheet, handCap, tDryH, dryCap, pressCap, sheetsPerDay,
      fuelPerDay, limePerDay, fuelDryPerSheet,
      visualPeriod: this._visualPeriod(),
    };
  }

  derive() {
    const c = this._core();
    const {
      C, p, soak, cook, topt, pulpYield, sheetMassG,
      grammage, pulpPerDay, pulpSheets, tSheet, handCap,
      tDryH, dryCap, pressCap, sheetsPerDay, fuelPerDay, limePerDay,
    } = c;

    const bambooPer1000 = sheetsPerDay > 0
      ? (Math.max(0, p.feed) * 1000) / sheetsPerDay
      : 0;

    let status = 'ok';
    let statusLevel = 'ok';
    let bottleneck = -1;
    let statusText = '';
    let chainNote = '';

    const underSoak = soak < C.soakWarn;
    const underCook = cook < C.cook.warnYield;

    if (underSoak) {
      status = 'soak';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `泡不透：软化度只有 ${(soak * 100).toFixed(0)}%，竹麻还生，成浆率 ${(pulpYield * 100).toFixed(1)}%，日产只能抄 ${sheetsPerDay.toFixed(0)} 张。`;
      chainNote = '瓶颈在<b>漂塘</b>：浸泡不足，纤维未脱胶，后面的锅、帘、焙都跟着少料。原文要「浸至百日之外」。';
    } else if (underCook) {
      const over = p.cookDays > topt;
      status = over ? 'overcook' : 'undercook';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = over
        ? `煮过头：煮料得率 ${(cook * 100).toFixed(1)}%，纤维被煮伤，竹料耗得更多，日产 ${sheetsPerDay.toFixed(0)} 张。`
        : `煮得不够${p.lime ? '' : '（未加石灰）'}：煮料得率 ${(cook * 100).toFixed(1)}%，纤维里的胶没脱尽，日产 ${sheetsPerDay.toFixed(0)} 张。`;
      chainNote = over
        ? '瓶颈在<b>煮料</b>：不是越久越好。过度蒸煮损伤纤维，成浆率与日产量一起下降。'
        : `瓶颈在<b>煮料</b>：${p.lime ? '火候还差些' : '没加石灰时最佳要 12 天'}，再煮些时日，纤维才散得开。`;
    } else if (!p.fire) {
      status = 'nofire';
      statusLevel = 'idle';
      bottleneck = 5;
      statusText = '停火：焙墙不热，湿纸无法焙干，日产为 0。前面漂塘、煮料、抄纸仍照常进行。';
      chainNote = '瓶颈在<b>焙干</b>：焙火一停，抄出的湿纸只能堆着。链的最后一段断了，产品就出不来。';
    } else {
      const cands = [
        { i: 0, key: 'pulp', cap: pulpSheets, name: '竹料' },
        { i: 3, key: 'hand', cap: handCap, name: '抄纸' },
        { i: 4, key: 'press', cap: pressCap, name: '压榨' },
        { i: 5, key: 'dry', cap: dryCap, name: '焙干' },
      ];
      const lim = cands.reduce((a, b) => (b.cap < a.cap ? b : a));
      bottleneck = lim.i;

      if (lim.key === 'hand') {
        status = 'hand';
        statusText = `抄纸限产：一张约 ${tSheet.toFixed(0)} 秒，一天 ${C.papermaking.workHours} 小时最多 ${handCap.toFixed(0)} 张；纸浆够抄 ${pulpSheets.toFixed(0)} 张，焙墙可焙 ${dryCap.toFixed(0)} 张。`;
        chainNote = '瓶颈在<b>抄纸</b>：帘上功夫决定一天能抄多少张。要增产，先加人手，或少荡几次（但纸会变薄）。';
      } else if (lim.key === 'dry') {
        status = 'dry';
        statusText = `焙墙限产：一次挂 ${C.drying.positions} 张，每张焙 ${tDryH.toFixed(2)} 小时，一天最多 ${dryCap.toFixed(0)} 张。`;
        chainNote = '瓶颈在<b>焙干</b>：纸浆和抄纸都够，焙墙挂不下、焙不干。纸越厚，焙得越慢。';
      } else if (lim.key === 'press') {
        status = 'press';
        statusText = `压榨限产：每批 ${C.press.batchSheets} 张、压 ${C.press.cycleHours} 小时，一天最多 ${pressCap.toFixed(0)} 张。`;
        chainNote = '瓶颈在<b>压榨</b>：纸叠得太满，榨不及，湿纸压不干。';
      } else {
        status = 'pulp';
        statusText = `竹料限产：日投 ${Math.max(0, p.feed).toFixed(0)} kg 竹，成浆率 ${(pulpYield * 100).toFixed(1)}%，只够抄 ${pulpSheets.toFixed(0)} 张；抄纸可抄 ${handCap.toFixed(0)} 张，焙墙可焙 ${dryCap.toFixed(0)} 张。`;
        chainNote = '瓶颈在<b>竹料</b>：不是后面手慢，是前面没料。可以增加日投竹料，或改善漂塘/煮料把成浆率提上去。';
      }
    }

    return {
      // READOUTS 的全部 id
      pulpRate: pulpYield,
      grammage,
      sheetsPerDay,
      bambooPer1000,
      fuelPerDay,
      pulpPerDay,
      bambooPerDay: Math.max(0, p.feed),
      soakSoft: soak,
      cookYield: cook,
      handCap,
      dryCap,
      dryHours: tDryH,
      limePerDay,
      // 诊断量
      status,
      statusText,
      statusLevel,
      bottleneck,
      chainNote,
      pulpMassYield: pulpYield,
      soak,
      cook,
      cookOptimumDays: topt,
      sheetMassG,
      gramsPerDip: C.sheet.massPerDipG,
      pulpSheets,
      handSheets: handCap,
      drySheets: dryCap,
      pressSheets: pressCap,
      pressCap,
      tSheet,
      visualPeriod: c.visualPeriod,
      fuelPerSheet: c.fuelDryPerSheet,
      dips: c.dips,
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
