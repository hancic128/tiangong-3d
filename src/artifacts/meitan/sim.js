/**
 * 煤炭仿真
 *
 * 主线是《天工开物·燔石第十一·煤炭》的煤井工艺链：
 *
 *   井（井巷开采） → 水（排水） → 风（通风） → 煤（提升与产出）
 *
 * 模型（除注明外均为复原值 E，依据见 data.js 的 CONST 注释）：
 *
 *  1. 排水（水）
 *     Q_in  = 涌水量（m³/h）
 *     P_hyd = ρ·g·Q_in·D                          水力功率（W）
 *     Q_max = η·P_pump /(ρ·g·D) · 3600            排水机在井深 D 处的最大排水量（m³/h）
 *     → 同一台机器，井越深，能排的水越少。
 *     Q_max < Q_in → 井底积水、停产。
 *     临界井深 D* = η·P_pump/(ρ·g·Q_in)。
 *
 *  2. 通风（风）
 *     V      = 风量（m³/min），停风时 V = 0
 *     c_ch4  = 瓦斯涌出量 / V · 100 %            浓度上限 100 %
 *     v      = (V/60) / 巷道断面                 巷道风速（m/s）
 *     c_dust = k·V·(采煤面日产 / 基准日产)        煤尘浓度（mg/m³）
 *     → 风太小瓦斯超标；风太大扬尘；存在安全窗口
 *        [ V_min = 涌出量/(安全线), V_max = 粉尘限值/(k·开采强度) ]。
 *
 *  3. 提升（煤）
 *     t_cycle = 2D/v_hoist + 换罐时间
 *     每罐煤 = 罐容 × 散煤容重
 *     每罐水 = ρ·Q_in·t_cycle·提水占比          井底涌出的水也要提上来
 *     P_lift  = (提煤 + 提水 + 罐重)·g·v_hoist / η
 *     提升能力 = 罐数/日 × 每罐煤
 *
 *  4. 产量与煤耗
 *     日产煤 = min(采煤面日产, 提升能力)，遇积水 / 瓦斯超限 / 煤尘超限则停产
 *     日耗煤 = 井下自用煤（人数、井深）
 *             + 井深超出水车翻车能力时的蒸汽排水煤耗
 *               （P_hyd/蒸汽效率 × 24 h ÷ 煤发热值）
 *
 *  5. 3D 演示
 *     theta 驱动绞车转筒、罐的升降与绳长；演示周期是实际提升循环
 *     （2D/v + 换罐）压缩后的结果，只影响动画；所有读数仍按实际值计算。
 */
import { CONST } from './data.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export class MeitanSim {
  constructor(params = {}) {
    this.p = {
      depth: 60,
      inflow: 100,
      pump: 40,
      air: 150,
      gas: 1.2,
      hoist: 0.8,
      workers: 40,
      vent: 1,
      ...params,
    };
    this.theta = 0;
    this.omega = 0;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
    this.tripCount = 0;
  }

  set(key, value) { this.p[key] = value; }

  /** 3D 演示周期：真实提升循环压缩，只影响动画，不影响读数。 */
  _visualPeriod(cycle) {
    const V = CONST.visual;
    return clamp(cycle / V.cycleDivisor, V.cycleMin, V.cycleMax);
  }

  /** 核心计算：不依赖动画相位，供 derive 与 step 共用。 */
  _core() {
    const C = CONST;
    const p = this.p;

    /* ---------- 井：开采 ---------- */
    const depth = Math.max(0, Number(p.depth) || 0);
    const workers = Math.max(0, Number(p.workers) || 0);
    const faceOutput = workers * C.mine.perWorker;          // t/日
    const totalWorkers = Math.round(workers) + C.mine.fixedWorkers;

    /* ---------- 水：排水 ---------- */
    const inflow = Math.max(0, Number(p.inflow) || 0);      // m³/h
    const Q = inflow / 3600;                                 // m³/s
    const drainPower = C.mine.rhoWater * C.mine.g * Q * depth;   // 水力功率 W
    const pumpKW = Math.max(0, Number(p.pump) || 0);
    const drainMax = (C.drain.eta * pumpKW * 1000)
      / (C.mine.rhoWater * C.mine.g * Math.max(depth, 1e-6)) * 3600;  // m³/h
    const drainOK = drainMax >= inflow - 1e-9;
    // 余量：排水能力比需要的多出（或缺少）百分之几
    const drainMargin = inflow > 0
      ? (drainMax - inflow) / inflow
      : (drainMax > 0 ? 1 : 0);
    const criticalDepth = Q > 0
      ? (C.drain.eta * pumpKW * 1000) / (C.mine.rhoWater * C.mine.g * Q)
      : Infinity;

    /* ---------- 风：通风 ---------- */
    const ventOn = !!Number(p.vent);
    const air = Math.max(0, Number(p.air) || 0);             // m³/min
    const gas = Math.max(0, Number(p.gas) || 0);             // m³/min
    const V = ventOn ? air : 0;
    const ch4 = V > 0 ? Math.min(100, (gas / V) * 100) : 100; // %
    const windSpeed = (V / 60) / C.vent.area;                // m/s
    const dustScale = faceOutput / C.vent.refFace;
    const dust = C.vent.dustK * V * dustScale;               // mg/m³
    const airMin = gas > 0 ? gas / (C.vent.safeCH4 / 100) : 0;
    const airMax = dustScale > 0
      ? C.vent.dustLimit / (C.vent.dustK * dustScale)
      : Infinity;

    /* ---------- 煤：提升与产出 ---------- */
    const hoistSpeed = Math.max(0.05, Number(p.hoist) || 0); // m/s
    const cycle = depth > 0
      ? (2 * depth) / hoistSpeed + C.mine.swapTime
      : C.mine.swapTime;
    const skipsPerDay = C.mine.workHours * 3600 / cycle;
    const coalPerSkip = C.mine.skipVol * C.mine.rhoCoal;      // kg
    const waterPerCycle = Q * cycle * C.hoist.waterShare;     // m³
    const waterPerSkip = C.mine.rhoWater * waterPerCycle;     // kg
    const mTotal = coalPerSkip + waterPerSkip + C.mine.cageMass;
    const liftPower = (mTotal * C.mine.g * hoistSpeed) / C.hoist.eta; // W
    const hoistCap = (skipsPerDay * coalPerSkip) / 1000;      // t/日

    const ventSafe = ventOn && ch4 <= C.vent.warnCH4 && dust <= C.vent.dustLimit;
    const running = ventSafe && drainOK;
    const output = running ? Math.min(hoistCap, faceOutput) : 0;

    /* ---------- 煤耗 ---------- */
    const selfUse = totalWorkers * C.mine.selfUsePerWorker
      + depth * C.mine.selfUsePerMeter;
    const needSteam = depth > C.steam.maxDepth;
    // 蒸汽排水煤耗（kg/日）：水力功率 → 蒸汽机输入 → 一日能量 → 煤
    const steamCoal = needSteam
      ? ((drainPower / C.steam.eta) * 86400 / (C.steam.heatValue * 1e9)) * 1000
      : 0;
    const coalUse = selfUse + steamCoal;
    const coalIntensity = output > 0 ? coalUse / (output * 1000) : 0;

    return {
      C, p,
      depth, workers, faceOutput, totalWorkers,
      inflow, Q, drainPower, drainMax, drainOK, drainMargin, criticalDepth,
      ventOn, air, gas, V, ch4, windSpeed, dust, dustScale, airMin, airMax,
      hoistSpeed, cycle, skipsPerDay, coalPerSkip, waterPerCycle, waterPerSkip,
      mTotal, liftPower, hoistCap,
      ventSafe, running, output,
      selfUse, needSteam, steamCoal, coalUse, coalIntensity,
      visualPeriod: this._visualPeriod(cycle),
    };
  }

  derive() {
    const c = this._core();
    const {
      C, p,
      depth, workers, faceOutput, totalWorkers,
      inflow, drainPower, drainMax, drainOK, drainMargin, criticalDepth,
      ventOn, air, gas, ch4, windSpeed, dust, airMin, airMax,
      cycle, coalPerSkip, waterPerSkip, liftPower, hoistCap,
      ventSafe, running, output,
      selfUse, needSteam, steamCoal, coalUse, coalIntensity,
    } = c;

    let status = 'ok';
    let statusLevel = 'ok';
    let bottleneck = 0;
    let statusText = '';
    let chainNote = '';

    if (!ventOn) {
      status = 'ventoff';
      statusLevel = 'idle';
      bottleneck = 2;
      statusText = `停风：没有新鲜风流进来，瓦斯无处稀释，井下浓度计满（${ch4.toFixed(0)}%），巷道风速 0 m/s，煤尘也不再扬起——但日产煤为 0。原文「初见煤端时，毒气灼人」，古人只有一根去节的巨竹管排毒。`;
      chainNote = '瓶颈在<b>风</b>：风一停，瓦斯积在井下，链的最后一环直接出不来。';
    } else if (ch4 > C.vent.warnCH4) {
      status = 'gasdanger';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `瓦斯超限：井下瓦斯浓度 ${ch4.toFixed(2)}%，超过警戒线 ${C.vent.warnCH4}%（E）。必须停止作业、撤人，并加大风量或改用瓦斯抽放；日产煤 0。`;
      chainNote = `瓶颈在<b>风</b>：瓦斯涌出 ${gas.toFixed(1)} m³/min，风量只有 ${air.toFixed(0)} m³/min，稀释不过来。要压到 ${C.vent.safeCH4}% 以下，风量至少得 ${airMin.toFixed(0)} m³/min。`;
    } else if (ch4 > C.vent.safeCH4) {
      status = 'gaswarn';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `瓦斯警戒：井下瓦斯浓度 ${ch4.toFixed(2)}%，高于安全线 ${C.vent.safeCH4}%（E）但未到撤人线 ${C.vent.warnCH4}%。要停止进尺、加密监测；日产煤 ${output.toFixed(1)} t。`;
      chainNote = `瓶颈在<b>风</b>：风量再降到 ${airMin.toFixed(0)} m³/min 以下，瓦斯就会越线。`;
    } else if (dust > C.vent.dustLimit) {
      status = 'dustover';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `煤尘超限：巷道煤尘浓度 ${dust.toFixed(1)} mg/m³，超过限值 ${C.vent.dustLimit} mg/m³（E）。风太大，把采下来的煤粉重新扬了起来——要洒水除尘、减小开采面或降低风速；日产煤 0。`;
      chainNote = `瓶颈在<b>风</b>：采煤面日产 ${faceOutput.toFixed(1)} t 时，风量上限只有 ${airMax.toFixed(0)} m³/min；而瓦斯要求至少 ${airMin.toFixed(0)} m³/min。`;
    } else if (!drainOK) {
      status = 'flood';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `井底积水：涌水 ${inflow.toFixed(0)} m³/h，而 ${p.pump} kW 的排水机在 ${depth.toFixed(0)} m 深处最多只能排 ${drainMax.toFixed(1)} m³/h（需用排水机功率 ${(drainPower / C.drain.eta / 1000).toFixed(1)} kW）。排不掉的水淹了工作面，日产煤 0。`;
      chainNote = `瓶颈在<b>水</b>：同一台泵，井越深能排的水越少。当前的临界井深是 ${criticalDepth.toFixed(1)} m，井再深就得换更大的机器。`;
    } else if (hoistCap < faceOutput - 1e-9) {
      status = 'hoist';
      statusLevel = 'ok';
      bottleneck = 3;
      statusText = `提升限产：采煤面日产 ${faceOutput.toFixed(1)} t，绞车一天最多提 ${hoistCap.toFixed(1)} t；日产煤 ${output.toFixed(1)} t。每趟 ${cycle.toFixed(0)} s，罐里提煤 ${coalPerSkip.toFixed(0)} kg、提水 ${waterPerSkip.toFixed(0)} kg。`;
      chainNote = '瓶颈在<b>煤</b>：挖得出，提不上来。加人没用，要么加提升罐、要么加快提升速度。';
    } else {
      status = 'face';
      statusLevel = 'ok';
      bottleneck = 0;
      statusText = `采煤面限产：${workers.toFixed(0)} 名采煤工日产 ${faceOutput.toFixed(1)} t，提升能力 ${hoistCap.toFixed(1)} t 有余；日产煤 ${output.toFixed(1)} t。井深 ${depth.toFixed(0)} m，涌水 ${inflow.toFixed(0)} m³/h（排水余量 ${(drainMargin * 100).toFixed(1)}%），瓦斯 ${ch4.toFixed(2)}%，煤尘 ${dust.toFixed(1)} mg/m³。`;
      chainNote = `瓶颈在<b>井</b>：井里还有人、有煤、有风、有水，只是人不够多。井下的固定工（排水、提升、通风等）另有 ${C.mine.fixedWorkers} 人。`;
    }

    return {
      // READOUTS 的全部 id
      depth,
      drainMax,
      drainMargin,
      drainPower: drainPower / C.drain.eta / 1000,   // 排水机需要输入的功率 kW
      airflow: ventOn ? air : 0,
      windSpeed,
      ch4,
      dust,
      liftCycle: cycle,
      liftPower: liftPower / 1000,
      hoistCap,
      output,
      coalUse,
      coalIntensity,
      waterPerSkip,

      // 诊断量
      status,
      statusText,
      statusLevel,
      bottleneck,
      chainNote,
      faceOutput,
      workers,
      totalWorkers,
      inflow,
      drainOK,
      drainMarginPct: drainMargin * 100,
      criticalDepth,
      ventOn,
      air,
      gas,
      V: c.V,
      airMin,
      airMax,
      windSafe: ch4 <= C.vent.safeCH4,
      dustSafe: dust <= C.vent.dustLimit,
      ventSafe,
      running,
      coalPerSkip,
      skipsPerDay: c.skipsPerDay,
      hoistSpeed: c.hoistSpeed,
      selfUse,
      needSteam,
      steamCoal,
      visualPeriod: c.visualPeriod,
      tripCount: this.tripCount,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    // 一趟提升一个演示周期；周期随井深与提升速度变化，但产量仍按实际值计算。
    const c = this._core();
    this.omega = TAU / c.visualPeriod;
    this.theta += this.omega * dt;

    if (this.theta >= TAU) {
      const n = Math.floor(this.theta / TAU);
      this.tripCount += n;
      this.theta -= n * TAU;
    }

    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：让首屏的绞车与罐已经处在工作节奏中。 */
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
