/**
 * 石碾（脱膜）仿真
 *
 * 史料只给了形制、动力、人力换算与干湿要求四件事（见 data.js 的 PASSAGE / HISTORICAL）。
 * 以下碾盘与转轮尺寸、转速、含水率阈值、力矩与摩擦系数、单位脱膜功、产量换算
 * 全部是 E 级复原，不是《天工开物》原载数字。
 *
 * 模型：
 *
 *  1. 几何（全部 E）
 *     承藉碾盘内径 D_pan → R_pan = D_pan/2
 *     转轮直径 D_roll → r_roll = D_roll/2
 *     转轮中心的公转轨道半径  R_轨道 = R_pan − r_roll
 *     每转碾过的行程            s_rev = π·D_pan
 *     辊面离盘底的间隙          g（谷层填在缝里）
 *     接触带半宽                a = sqrt(2·r_roll·g)      （辊压在谷层上的压痕半宽）
 *     接触弧长                  L_c = 2a
 *     辊面线速度                v = ω·r_roll              ← 原文旁的力学提示
 *     碾程速度                  v_sweep = ω·R_pan
 *     接触停留时间              t_c = L_c / v              （谷在辊下待多久）
 *
 *  2. 力矩平衡（牛拉不动就得慢下来）
 *     牛给的力矩      τ_牛 = n·F·r
 *     机器的阻力矩    τ_阻(ω) = τ_grain + τ_0 + b·ω + c·ω²
 *       τ_grain 谷层剪切力矩（随谷层厚度、压力、含水率、是否已砻变）
 *       τ_0 静摩擦与轴承；b·ω 黏滞；c·ω² 空气与冲击
 *     稳态：τ_阻(ω_实) ≤ τ_牛，且 τ_牛 ≤ n·F_max·r 的可行解给出上限 ω_力；
 *     另按牛的持续功率上限 n·P_牛 求上限 ω_功。
 *     实际转速        ω = min(ω_需求, ω_力, ω_功)
 *
 *  3. 功率分解（本件最要紧的一条非单调结论）
 *     牛输入功率      P_入 = τ_阻(ω)·ω
 *     机器损耗功率    P_损 = τ_0·ω + b·ω² + c·ω³
 *     有效碾磨功率    P_谷 = P_入 − P_损 = τ_grain·ω
 *     转速再往上，损耗按 ω²、ω³ 涨得比 P_入 快：过了拐点，多出来的功率被摩擦吃掉。
 *     加上「谷在辊下待的时间变短、脱膜来不及，碎米率却随辊面速度上升」，
 *     日产白米关于转速是一条驼峰曲线：牛拉得快 ≠ 碾得多。
 *
 *  4. 干湿窗口（本件最核心的一条）
 *     dryness  = clamp((8 − w)/4, 0, 1)      太干：谷太脆，一碾就碎成粉
 *     wetness  = clamp((w − 13)/5, 0, 1)     稍润：谷软，黏盘、堵塞、辊面打滑
 *     「必极燥之谷，稍润则碎断也」说的正是稍润这一侧；太干这一侧是今人补的（C）。
 *
 *  5. 脱膜与破碎
 *     脱膜完整率 R = Rmax·f_停留·f_间隙·f_干湿·f_砻
 *     碎米率     B = B0 + B_速 + B_隙 + B_干 + B_润
 *     得米率     Y = [1 − 壳份额·(1 − k_砻)]·R·(1 − B)
 *     其中 k_砻 是「谷够干，碾里顺手把壳磨掉」的比例——「燥干之谷入碾亦省砻也」。
 *
 *  6. 产量
 *     单位脱膜功 e = e0 / (η_载荷·η_湿度)     （太薄空转 / 太厚打滑 → e 升高）
 *     碾谷量 Q = P_谷·η_湿度 / e              [kg/s]
 *     日碾谷量 = Q·3600·日作时数
 *     日产白米 = Q·Y·3600·日作时数
 *     日排糠   = (Q − Q·Y)·3600·日作时数
 *     省砻量   = Q·壳份额·k_砻·3600·日作时数
 *
 *  7. 状态
 *     statusLevel 只取 'ok' | 'warn' | 'idle'；
 *     bottleneck 为 CHAIN = ['牛力','碾盘','转轮','谷','米'] 的下标，或 -1。
 */
import { CONST } from './data.js';

const EPS = 1e-9;
const TAU = Math.PI * 2;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export class ShinianSim {
  constructor(params = {}) {
    this.p = {
      rpm: 9,
      oxen: 1,
      pull: 250,
      rArm: 1.8,
      Dpan: 2.4,
      Droll: 0.9,
      wRoll: 0.32,
      gap: 3,
      load: 12,
      moisture: 10,
      threshed: 0,
      dayHours: 10,
      ...params,
    };
    this.theta = 0;      // 碾轴转角 rad（牛、挽盘、转轮都跟着它）
    this.omega = 0;      // 碾轴角速度 rad/s
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
  }

  set(key, value) { this.p[key] = value; }

  /**
   * 求 (D0 + b·ω + c·ω²)·ω = target 的正根（单调增，二分即可）。
   * target 为牛（或牛群）能持续给出的机械功率上限。
   */
  _rootAbsorbed(target, D0) {
    const M = CONST.mill;
    const f = (w) => (D0 + M.viscB * w + M.aeroC * w * w) * w - target;
    let lo = 0;
    let hi = 24;
    if (f(hi) < 0) return hi;
    for (let i = 0; i < 70; i++) {
      const mid = (lo + hi) / 2;
      if (f(mid) < 0) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  /** 全部物理量；derive() 与 step() 共用。 */
  _core() {
    const C = CONST;
    const M = C.mill;
    const p = this.p;

    const rpmDemand = Math.max(0, Number(p.rpm) || 0);
    const oxen = Math.max(0, Math.floor(Number(p.oxen) || 0));
    const pull = Math.max(0, Number(p.pull) || 0);
    const rArm = Math.max(0.2, Number(p.rArm) || 0);
    const Dpan = Math.max(0.6, Number(p.Dpan) || 0);
    const Droll = Math.max(0.2, Number(p.Droll) || 0);
    const wRoll = Math.max(0.05, Number(p.wRoll) || 0);
    const gapMm = Math.max(0.1, Number(p.gap) || 0);
    const loadMm = Math.max(0.1, Number(p.load) || 0);
    const moisture = Math.max(0, Number(p.moisture) || 0);
    const threshed = p.threshed ? 1 : 0;
    const dayH = Math.max(0, Number(p.dayHours) || 0);

    /* ---------- 几何（E） ---------- */
    const Rpan = Dpan / 2;
    const rRoll = Droll / 2;
    const Robit = Math.max(0.05, Rpan - rRoll);
    const sRev = Math.PI * Dpan;                  // 每转碾过的行程
    const gapM = gapMm / 1000;
    const loadM = loadMm / 1000;
    const aContact = Math.sqrt(2 * rRoll * gapM); // 辊压在谷层上的接触半宽
    const Lc = 2 * aContact;                      // 接触弧长

    /* ---------- 干湿（E） ---------- */
    const dryness = clamp((C.moist.dryStart - moisture) / C.moist.drySpan, 0, 1);
    const wetness = clamp((moisture - C.moist.wetStart) / C.moist.wetSpan, 0, 1);
    const kHull = clamp((C.moist.hullOk - moisture) / C.moist.hullSpan, 0, 1) * (1 - dryness);

    /* ---------- 载荷窗口：太薄空转、太厚打滑（E） ---------- */
    const xLoad = loadMm / M.loadOpt;
    const etaLoad = xLoad * Math.exp(1 - xLoad);          // 峰值 1 @ loadOpt
    const etaWet = 1 - C.moist.wetSlip * wetness;          // 稍润 → 黏滞打滑
    const eta = clamp(etaLoad * etaWet, 0.05, 1);

    /* ---------- 压力因子与谷层剪切力矩（E） ---------- */
    const press = M.gapRef / gapMm;
    const tauGrain = M.shearRef
      * Math.pow(loadMm / M.loadRef, 0.5)
      * Math.pow(press, M.gapExpR)
      * (1 + C.moist.wetTauK * wetness)
      * (threshed ? 1 : M.hullTauK);

    /* ---------- 力矩平衡（E） ---------- */
    const tauOx = oxen * pull * rArm;
    const D0 = M.tau0 + tauGrain;
    // ω_力：τ_阻(ω) = τ_牛 的正根，即 A ω² + b ω + (D0 − τ_牛) = 0
    const disc = M.viscB * M.viscB - 4 * M.aeroC * (D0 - tauOx);
    const omegaForce = disc > 0 ? (-M.viscB + Math.sqrt(disc)) / (2 * M.aeroC) : 0;
    // ω_功：机器吃掉的功率不得超过牛群能持续给出的功率
    const powerCap = oxen * C.ox.powerMax;
    const omegaPower = powerCap > 0 ? this._rootAbsorbed(powerCap, D0) : 0;
    const omegaCap = Math.max(0, Math.min(omegaForce, omegaPower));
    const omega = Math.min((rpmDemand * TAU) / 60, omegaCap);

    /* ---------- 速度与几何量 ---------- */
    const vRoll = omega * rRoll;                 // 辊面线速度
    const vSweep = omega * Rpan;                 // 碾程速度
    const vOx = omega * rArm;                    // 牛步速
    const tContact = Lc / Math.max(vRoll, 1e-3); // 接触停留时间

    /* ---------- 功率分解 ---------- */
    const tauRes = D0 + M.viscB * omega + M.aeroC * omega * omega;
    const powerIn = tauRes * omega;
    const powerLoss = M.tau0 * omega + M.viscB * omega * omega + M.aeroC * omega * omega * omega;
    const powerGrain = Math.max(0, powerIn - powerLoss);
    const forceActual = oxen > 0 ? tauRes / (oxen * rArm) : 0;

    /* ---------- 脱膜完整率与碎米率 ---------- */
    const fSpeed = 1 - Math.exp(-tContact / M.dwellRef);
    const fGap = clamp(Math.pow(press, M.gapExpR), 0.55, 1.55);
    const fMoist = clamp(1 - C.moist.dryR * dryness - C.moist.wetR * wetness, 0.2, 1);
    const fHull = threshed ? 1 : (M.hullRFloor + (1 - M.hullRFloor) * kHull);
    const REff = clamp(M.Rmax * fSpeed * fGap * fMoist * fHull, 0, 1);

    const bSpeed = M.speedExpB * Math.max(0, Math.pow(vRoll / M.vRollRef, 2) - 1);
    const bGap = M.gapExpB * Math.max(0, press - 1);
    const bDry = C.moist.dryB * dryness;
    const bWet = C.moist.wetB * wetness;
    const B = clamp(M.Bbase + bSpeed + bGap + bDry + bWet, 0, M.Bmax);

    /* ---------- 物料与产量 ---------- */
    const hullIn = threshed ? 0 : C.grain.hullFrac;
    const Y = clamp((1 - hullIn * (1 - kHull)) * REff * (1 - B), 0, 1);
    const specificWork = M.specificWork / eta;       // 载荷/湿度不佳 → 单位脱膜功升高
    const qIn = (powerGrain / specificWork) * etaWet; // kg/s 进碾谷
    const qRice = qIn * Y;
    const qBran = Math.max(0, qIn - qRice);

    const dayIn = qIn * 3600 * dayH;
    const dayRice = qRice * 3600 * dayH;
    const dayBran = qBran * 3600 * dayH;
    const saveHull = qIn * hullIn * kHull * 3600 * dayH;
    const dayHuskBroken = qIn * hullIn * kHull * 3600 * dayH; // 被碾顺手磨掉的壳（= 省下的砻工）

    const rpmActual = (omega * 60) / TAU;
    const effMen = powerGrain / C.person.power;

    return {
      C, M, p,
      rpmDemand, oxen, pull, rArm, Dpan, Droll, wRoll, gapMm, loadMm,
      moisture, threshed, dayH,
      Rpan, rRoll, Robit, sRev, gapM, loadM, aContact, Lc,
      dryness, wetness, kHull, etaLoad, etaWet, eta, press,
      tauGrain, tauOx, tauRes, D0, omegaForce, omegaPower, omegaCap, omega,
      vRoll, vSweep, vOx, tContact,
      powerIn, powerLoss, powerGrain, forceActual,
      fSpeed, fGap, fMoist, fHull, REff,
      bSpeed, bGap, bDry, bWet, B,
      hullIn, Y, specificWork, qIn, qRice, qBran,
      dayIn, dayRice, dayBran, saveHull, dayHuskBroken,
      rpmActual, effMen,
    };
  }

  derive() {
    const x = this._core();
    const { C, M, p } = x;

    let status, statusText, statusLevel = 'ok', bottleneck = -1, chainNote;

    const dryBand = x.dryness > 0;
    const wetBand = x.wetness > 0;

    if (x.oxen <= 0) {
      status = 'nopower'; statusLevel = 'idle'; bottleneck = 0;
      statusText = '没有牛：碾盘无人带动，转轮停着。';
      chainNote = '瓶颈在<b>牛力</b>：原文「牛犊马驹惟人所使」，动力得从牛身上来。';
    } else if (x.rpmDemand <= EPS) {
      status = 'stop'; statusLevel = 'idle'; bottleneck = 0;
      statusText = '牛没走：挽盘不转，谷铺在盘里不动。';
      chainNote = '瓶颈在<b>牛力</b>：牛停下来，碾就停下来。';
    } else if (x.omega <= EPS) {
      status = 'weakpower'; statusLevel = 'warn'; bottleneck = 0;
      statusText = `牛拉不动：挽力矩 ${x.tauOx.toFixed(0)} N·m 小于碾盘起步所需的 ${(x.M.tau0 + x.tauGrain).toFixed(0)} N·m。`;
      chainNote = '瓶颈在<b>牛力</b>：加挽力、加牛，或减小谷层厚度与间隙。';
    } else if (wetBand) {
      status = 'wet'; statusLevel = 'warn'; bottleneck = 1;
      statusText = `稍润：含水率 ${x.moisture.toFixed(1)}%，谷发软，黏在盘上堵住，转轮打滑`
        + `（有效功率 ${x.powerGrain.toFixed(0)} W）；正是原文说的「稍润则碎断也」。`;
      chainNote = '瓶颈在<b>碾盘</b>：原文「必极燥之谷」——谷一返潮，盘面就黏住了。';
    } else if (dryBand) {
      status = 'dry'; statusLevel = 'warn'; bottleneck = 2;
      statusText = `太干：含水率 ${x.moisture.toFixed(1)}%，谷太脆，一碾就碎成粉（碎米率 ${(x.B * 100).toFixed(1)}%），糠里混米。`;
      chainNote = '瓶颈在<b>转轮</b>：谷太干时辊子不是在脱膜，是在把米粒压碎。';
    } else if (x.gapMm <= 2.2) {
      status = 'tight'; statusLevel = 'warn'; bottleneck = 2;
      statusText = `间隙太紧：${x.gapMm.toFixed(1)} mm，压力过大，碎米率 ${(x.B * 100).toFixed(1)}%，米被压碎。`;
      chainNote = '瓶颈在<b>转轮</b>：间隙一小，压力全压在米上。';
    } else if (x.loadMm < 8) {
      status = 'thin'; statusLevel = 'warn'; bottleneck = 2;
      statusText = `谷层太薄（${x.loadMm.toFixed(0)} mm）：辊子只在石头上空转，碾谷量掉到 ${x.qIn.toFixed(1)} kg/h。`;
      chainNote = '瓶颈在<b>转轮</b>：盘里谷太少，辊子没有料可磨。';
    } else if (x.loadMm > 20) {
      status = 'thick'; statusLevel = 'warn'; bottleneck = 2;
      statusText = `谷层太厚（${x.loadMm.toFixed(0)} mm）：辊子骑在谷堆上打滑，碾谷量只有 ${x.qIn.toFixed(1)} kg/h。`;
      chainNote = '瓶颈在<b>转轮</b>：谷铺得太厚，辊子吃不住，压不下去也传不动力。';
    } else if (x.powerIn > x.oxen * C.ox.powerMax + 1e-6) {
      status = 'overload'; statusLevel = 'warn'; bottleneck = 0;
      statusText = `牛拉不动这个转速：需要 ${x.powerIn.toFixed(0)} W，超过牛群能持续给出的 ${(x.oxen * C.ox.powerMax).toFixed(0)} W。`;
      chainNote = '瓶颈在<b>牛力</b>：速度不是越快越好，牛的力气有上限。';
    } else if (x.B > 0.12) {
      status = 'broken'; statusLevel = 'warn'; bottleneck = 2;
      statusText = `碎米偏多：碎米率 ${(x.B * 100).toFixed(1)}%（转速 ${x.rpmActual.toFixed(1)} 转/分、间隙 ${x.gapMm.toFixed(1)} mm）。`;
      chainNote = '瓶颈在<b>转轮</b>：辊面速度过高或间隙过紧，米粒被撞碎、压碎。';
    } else if (x.Y < 0.62) {
      status = 'poor'; statusLevel = 'warn'; bottleneck = 4;
      statusText = `得米率偏低：${(x.Y * 100).toFixed(1)}%（脱膜 ${(x.REff * 100).toFixed(1)}%、碎米 ${(x.B * 100).toFixed(1)}%），糠里混了不少米。`;
      chainNote = '瓶颈在<b>米</b>：脱膜不干净或碎米太多，下游的风车与筛都救不回来。';
    } else {
      status = 'ok';
      statusText = `碾得正常：转速 ${x.rpmActual.toFixed(1)} 转/分，辊面线速度 ${x.vRoll.toFixed(2)} m/s，`
        + `脱膜 ${(x.REff * 100).toFixed(1)}%、碎米 ${(x.B * 100).toFixed(1)}%，日产白米 ${x.dayRice.toFixed(0)} kg。`;
      chainNote = '牛力 → 碾盘 → 转轮 → 谷 → 米：牛绕轴走圈，转轮在盘上滚，谷脱膜成米；'
        + '米的糠还要经风车与筛。';
    }

    return {
      /* ---- READOUTS ---- */
      rpm: x.rpmActual,
      vOx: x.vOx,
      vRoll: x.vRoll,
      vSweep: x.vSweep,
      contactLen: x.Lc,
      tauOx: x.tauOx,
      tauRes: x.tauRes,
      powerIn: x.powerIn,
      powerLoss: x.powerLoss,
      powerGrain: x.powerGrain,
      effMen: x.effMen,
      oxMen: C.ox.menPerOx * x.oxen,
      qIn: x.qIn * 3600,
      dayIn: x.dayIn,
      R: x.REff,
      B: x.B,
      Y: x.Y,
      dayRice: x.dayRice,
      dayBran: x.dayBran,
      saveHull: x.saveHull,

      /* ---- 状态 ---- */
      status, statusText, statusLevel, bottleneck, chainNote,

      /* ---- 诊断量：给测试、场景与教学用 ---- */
      omega: x.omega,
      omegaCap: x.omegaCap,
      omegaForce: x.omegaForce,
      omegaPower: x.omegaPower,
      rpmDemand: x.rpmDemand,
      tauGrain: x.tauGrain,
      forceActual: x.forceActual,
      Rpan: x.Rpan,
      rRoll: x.rRoll,
      Robit: x.Robit,
      sRev: x.sRev,
      aContact: x.aContact,
      tContact: x.tContact,
      dryness: x.dryness,
      wetness: x.wetness,
      kHull: x.kHull,
      eta: x.eta,
      etaLoad: x.etaLoad,
      etaWet: x.etaWet,
      press: x.press,
      fSpeed: x.fSpeed,
      fGap: x.fGap,
      fMoist: x.fMoist,
      fHull: x.fHull,
      bSpeed: x.bSpeed,
      bGap: x.bGap,
      bDry: x.bDry,
      bWet: x.bWet,
      specificWork: x.specificWork,
      hullIn: x.hullIn,
      moisture: x.moisture,
      gapMm: x.gapMm,
      loadMm: x.loadMm,
      threshed: x.threshed,
      oxen: x.oxen,
      dayHours: x.dayH,
      dayHuskBroken: x.dayHuskBroken,
      powerCap: x.oxen * C.ox.powerMax,
    };
  }

  /** 推进一帧：碾轴按实际转速转，牛、挽盘、转轮都跟着转。 */
  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || !(dt > 0)) return;

    const x = this._core();
    const target = x.omega;
    const tau = 0.6;
    const k = 1 - Math.exp(-dt / tau);
    this.omega += (target - this.omega) * k;
    if (this.omega < 1e-9) this.omega = 0;
    this.theta += this.omega * dt;
    if (this.theta >= TAU) this.theta %= TAU;
    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：把碾轴带到当前转速，页面一打开牛就在走圈。 */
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
