/**
 * 治丝仿真
 *
 * 主线：蚕茧 → 煮茧 → 索绪 → 缫车（合并数根茧丝）→ 丝。
 * 除注明外，所有系数都是本项目复原值（E），来源与证据等级见 data.js。
 *
 *  1. 丝量与粗细
 *       丝粗细（旦）= 投茧数 N × 单丝旦数（3 旦，E）
 *       每茧出丝（g）= 每茧丝长 1200 m × 单丝旦数 / 9000
 *       走丝速度 v = π·D·rpm / 60（D = 0.45 m，E）
 *       理想产率（g/s） = v × (N × 单丝旦数) / 9000
 *
 *  2. 断头率：非单调
 *     令 x = rpm / rpmOpt（rpmOpt = 165 转/分，E）。断头率：
 *       λ_speed = base + slow·max(0, 1−x)² + fast·max(0, x−1)²
 *     慢侧与快侧各有一个二次项，x=1 时最低，两侧都升高（U 形）。
 *     汤温不在窗口、或不用炭火，会把断头率整体放大：
 *       λ = λ_speed × (1 + tempGain·(1−tempFactor)²) × (fire ? fireOn : fireOff)
 *
 *  3. 汤温窗口
 *     88–96 ℃ 为最佳窗口；低于 88 ℃ 线性降到 25%（lowFloor），
 *     高于 96 ℃ 按「过沸」降到 25%（highPenalty=0.75）。两者都是 E 级。
 *     窗口与「锅煎极沸汤」的关系见 data.js 的说明。
 *
 *  4. 有效产出
 *       每次断头要寻绪、重新搭上（E：2 分钟），因此
 *       availability = 1 / (1 + λ·repairMin/60)
 *       efficiency   = tempFactor × availability
 *       silkPerHour  = v × (旦数/9000) × 3600 × efficiency   （g/h）
 *       silkPerDay   = silkPerHour × workHours / liangG      （两/日）
 *       cocoonsPerHour = silkPerHour / perCocoon
 *
 *  5. 运动
 *     θ 驱动 3D 的大关车；ω 以时间常数 spinTau 跟随参数 rpm。
 *     step(dt) 积分 θ、ω；spinUp() 把车带到稳态。
 */
import { CONST } from './data.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/** 汤温适合度，0..1。窗口 [low1, high1] 内为 1。 */
export function tempFactorAt(tempC) {
  const C = CONST.temp;
  const T = Number.isFinite(Number(tempC)) ? Number(tempC) : 92;
  let f = 1;
  if (T < C.low1) f = C.lowFloor + (1 - C.lowFloor) * smoothstep(C.low0, C.low1, T);
  if (T > C.high1) f = 1 - C.highPenalty * smoothstep(C.high1, C.high0, T);
  return clamp(f, 0.05, 1);
}

/** 断头率 λ（次/h）。rpm、tempC、fire 均可直接给。 */
export function breakRateAt(rpm, tempC, fire = true) {
  const B = CONST.breakModel;
  const x = Math.max(0, Number(rpm) || 0) / CONST.reel.rpmOpt;
  const speedPart = B.base
    + B.slow * Math.pow(Math.max(0, 1 - x), 2)
    + B.fast * Math.pow(Math.max(0, x - 1), 2);
  const tf = tempFactorAt(tempC);
  const tempPart = 1 + B.tempGain * Math.pow(1 - tf, 2);
  return speedPart * tempPart * (fire ? B.fireOn : B.fireOff);
}

export class ZhisiSim {
  constructor(params = {}) {
    this.p = {
      cocoons: 20,
      temp: 92,
      rpm: 165,
      fire: 1,
      ...params,
    };
    this.theta = 0;
    this.omega = 0;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
  }

  set(key, value) { this.p[key] = value; }

  /** 参数对应的目标角速度（rad/s）。 */
  _targetOmega() {
    const rpm = Math.max(0, Number(this.p.rpm) || 0);
    return rpm * TAU / 60;
  }

  derive() {
    const p = this.p, C = CONST;
    const N = Math.max(0, Math.round(Number(p.cocoons) || 0));
    const rpm = Math.max(0, Number(p.rpm) || 0);
    const temp = Number.isFinite(Number(p.temp)) ? Number(p.temp) : 92;
    const fire = !!p.fire;

    const tempFactor = tempFactorAt(temp);
    const speed = Math.PI * C.reel.diameterM * rpm / 60;       // m/s
    const denier = N * C.filament.denier;                      // 旦
    const moving = N > 0 && rpm > 0;
    const breakRate = moving ? breakRateAt(rpm, temp, fire) : 0;
    const availability = moving ? 1 / (1 + breakRate * C.reel.repairMin / 60) : 0;
    const efficiency = tempFactor * availability;

    const perCocoon = C.filament.lengthM * C.filament.denier / 9000;  // g
    const silkPerHour = speed * (denier / 9000) * 3600 * efficiency;  // g/h
    const silkPerDay = silkPerHour * C.workHours / C.liangG;          // 两/日
    const cocoonsPerHour = perCocoon > 0 ? silkPerHour / perCocoon : 0;
    const cocoonsPerDay = cocoonsPerHour * C.workHours;

    const optRpm = C.reel.rpmOpt;
    const deviation = Math.abs(rpm - optRpm) / optRpm;

    let status = 'ok';
    let statusLevel = 'ok';
    let bottleneck = -1;
    let statusText = '';
    let chainNote = '';

    if (!moving) {
      status = 'stop';
      statusLevel = 'idle';
      bottleneck = N <= 0 ? 0 : 3;
      statusText = N <= 0
        ? '没有投茧，锅里探不出丝绪，车也无丝可缫。'
        : '缫车不转：丝绪挂在钩上，走丝速度为零。';
      chainNote = N <= 0
        ? '瓶颈在<b>蚕茧</b>：没有原料，后面的煮茧、索绪、缫车都空转。'
        : '瓶颈在<b>缫车</b>：车不转，丝不上。';
    } else if (N < C.warn.minCocoons) {
      status = 'thin';
      statusLevel = 'warn';
      bottleneck = 0;
      statusText = `只投 ${N} 枚茧，合绪太细（${denier.toFixed(0)} 旦）：丝越细，强度越差，越容易断。`;
      chainNote = '瓶颈在<b>蚕茧</b>：原文「丝粗细视投茧多寡」。要够粗、够强，就得多投几枚茧。';
    } else if (tempFactor < C.warn.tempFactor) {
      if (temp > C.temp.high1) {
        status = 'overboil';
        statusLevel = 'warn';
        bottleneck = 1;
        statusText = `汤温 ${temp.toFixed(0)}℃ 偏高：滚沸过久，蛹味重、丝色受损（过沸降质是 E 级教学假设，非宋本原载）。`;
        chainNote = '瓶颈在<b>煮茧</b>：原文只说「锅煎极沸汤」，模型把「过沸」当作损失来源（E）。';
      } else {
        status = 'cool';
        statusLevel = 'warn';
        bottleneck = 2;
        statusText = `汤温 ${temp.toFixed(0)}℃ 偏低：丝胶未软，丝绪难寻。——原文「锅煎极沸汤」，汤不够烫，茧就煮不透。`;
        chainNote = '瓶颈在<b>索绪</b>：汤温不够，丝头抽不出来；把汤烧到 88–96 ℃。';
      }
    } else if (deviation > C.warn.rpmDeviation) {
      const slow = rpm < optRpm;
      status = slow ? 'slow' : 'fast';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = slow
        ? `转速偏慢：走丝 ${speed.toFixed(2)} m/s，茧在汤面停留过久，丝胶回粘，断头率 ${breakRate.toFixed(2)} 次/h。最佳约 ${optRpm} 转/分。`
        : `转速偏快：走丝 ${speed.toFixed(2)} m/s，断头率升到 ${breakRate.toFixed(2)} 次/h。最佳约 ${optRpm} 转/分。`;
      chainNote = '瓶颈在<b>缫车</b>：断头率在约 ' + optRpm + ' 转/分时最低；太慢、太快都会上升。';
    } else if (!fire && breakRate > C.warn.fireBreak) {
      status = 'wet';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `未用炭火：出水不干，丝易粘连，断头率升到 ${breakRate.toFixed(2)} 次/h。原文也说晴光风色时「不用火」。`;
      chainNote = '瓶颈在<b>缫车</b>（干燥环节）：炭火盆就是原文的「出水干」；关掉它，断头率按 E 级模型上升。';
    } else {
      status = 'ok';
      statusLevel = 'ok';
      bottleneck = -1;
      statusText = `运转正常：投茧 ${N} 枚并为一线（${denier.toFixed(0)} 旦），走丝 ${speed.toFixed(2)} m/s，日缫约 ${silkPerDay.toFixed(1)} 两。`;
      chainNote = '蚕茧 → 煮茧（汤温）→ 索绪（提绪）→ 缫车（合并数茧丝）→ 丝。丝粗细视投茧多寡，断头率在约 ' + optRpm + ' 转/分时最低。';
    }

    return {
      rpm, speed, temp, tempFactor, cocoons: N, denier,
      breakRate, efficiency, perCocoon, silkPerHour, silkPerDay,
      cocoonsPerHour, cocoonsPerDay,
      cocoonLength: C.filament.lengthM,
      optRpm,
      fire,
      status, statusText, statusLevel, bottleneck, chainNote,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    const target = this._targetOmega();
    const tau = CONST.reel.spinTau;
    const k = 1 - Math.exp(-dt / tau);
    this.omega += (target - this.omega) * k;
    if (this.omega < 0) this.omega = 0;

    this.theta += this.omega * dt;
    if (this.theta >= TAU) this.theta %= TAU;
    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：把车带到稳态，页面一打开就在转。 */
  spinUp(seconds = 60) {
    const timeScale = this.timeScale;
    const paused = this.paused;
    this.timeScale = 1;
    this.paused = false;
    const dt = 1 / 120;
    const n = Math.max(1, Math.round(seconds / dt));
    for (let i = 0; i < n; i++) this.step(dt);
    this.omega = this._targetOmega();
    this.timeScale = timeScale;
    this.paused = paused;
  }
}
