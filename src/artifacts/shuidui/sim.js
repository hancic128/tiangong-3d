/**
 * 水碓仿真引擎
 *
 * 模型（全部为复原值 E 级，除注明外）：
 *
 *  1. 水侧
 *     可用功率  P = ρ·g·Q·H·η
 *     射流速度  v = √(2gH)
 *     动量流率给出的最大转矩  τ_max = ρ·Q·v·R   （射流推力臂为轮半径）
 *     水轮转矩  τ_water = min( P/max(ω, ε),  τ_max )
 *                —— 低速时受动量上限约束，高速时受功率上限约束。
 *
 *  2. 负载侧（拨板作凸轮）
 *     拨板把碓杆尾端压下 s，杠杆比 L头/L尾，头端抬起 h = s·(L头/L尾)
 *     抬起一杵所需功   W = m·g·h
 *     单块拨板所需切向力 F = m·g·(L头/L尾)，作用在半径 r_cam 上
 *     峰值负载转矩     τ_peak = F·r_cam
 *     每转舂击次数     n_cams = N·K
 *     平均负载转矩     τ_avg = n_cams·W/(2π)
 *     占空比           duty = n_cams·θ_engage / 360°
 *
 *  3. 运动
 *     J·dω/dt = τ_water − τ_load(t) − τ_fric(ω)
 *     拨板接合窗口内，尾端位移按角度线性推进；脱离后石杵自由落体。
 *
 *  4. 稳态转速：由 J·dω/dt = 0 求解，含库仑 + 粘性摩擦。
 */

import { CONST } from './data.js';

const DEG = Math.PI / 180;

export class WaterPestleSim {
  constructor(params = {}) {
    this.p = {
      gate: 62, H: 1.2, eta: 0.40, N: 4, K: 4, s: 0.225, m: 45, yield: 300,
      ...params,
    };

    this.theta = 0;        // 碓轴转角 rad
    this.omega = 0;        // 角速度 rad/s
    this.time = 0;
    this.paused = false;
    this.timeScale = 1;

    this.Q = 0;            // 流量 m³/s
    this.impactEvents = []; // 本帧产生的撞击事件
    this.stallTime = 0;
    this.stalled = false;

    this.pestles = [];
    this.rebuild();
  }

  /** 碓数或拨板数变化时重建。 */
  rebuild() {
    const N = this.p.N | 0;
    const K = this.p.K | 0;
    this.pestles = [];
    for (let j = 0; j < N; j++) {
      this.pestles.push({
        group: j,
        state: 'idle',   // idle | press | fall
        height: 0,       // 石杵底部离臼面的高度 m
        pressT: 0,
        fallT: 0,
        fallStart: 0,
        wasPressing: false,
        impacts: 0,
      });
    }
  }

  set(key, value) {
    this.p[key] = value;
    if (key === 'N' || key === 'K') this.rebuild();
  }

  get engageRad() { return CONST.cam.engageDeg * DEG; }
  get staggerRad() { return (360 / (this.p.N * this.p.K)) * DEG; }

  /** 拨板几何：每块拨板在轴上的固定角位置（rad）。 */
  camAngles() {
    const out = [];
    const K = this.p.K | 0;
    const stagger = this.staggerRad;
    const within = (2 * Math.PI) / K;
    for (let j = 0; j < this.p.N; j++) {
      const group = [];
      for (let k = 0; k < K; k++) group.push(j * stagger + k * within);
      out.push(group);
    }
    return out;
  }

  /** 由闸板开度得到流量（线性简化，已在界面标注）。 */
  computeQ() {
    const Qmax = 0.40; // m³/s，满闸
    this.Q = (this.p.gate / 100) * Qmax;
    return this.Q;
  }

  /** 全部派生量。 */
  derive() {
    const C = CONST;
    const p = this.p;
    const Q = this.computeQ();
    const rho = C.rhoWater, g = C.g;

    const vJet = Math.sqrt(2 * g * p.H);
    const P = rho * g * Q * p.H * p.eta;
    const tauMax = rho * Q * vJet * C.wheel.R;

    const ratio = C.beam.L_head / C.beam.L_tail;
    const betaMax = Math.asin(Math.min(0.999, p.s / C.beam.L_tail));
    const hHead = C.beam.L_head * Math.sin(betaMax);   // 头端抬升 m
    const Wlift = p.m * g * hHead;                      // 抬起一杵的功 J
    const force = p.m * g * ratio;                      // 拨板需施加的力 N
    const tauPeak = force * C.cam.length;               // 峰值负载转矩 N·m
    const nCams = p.N * p.K;
    const tauAvg = (nCams * Wlift) / (2 * Math.PI);
    const duty = Math.min(1, (nCams * C.cam.engageDeg) / 360);

    // 稳态转速：J·dω/dt = 0
    // τ_water = min(P/max(ω,ε), τ_max)，稳态时若在功率区间则 P = τ_avg·ω + τ_f·ω
    // 这里用数值求解 f(ω) = τ_water(ω) − τ_avg − τ_c − τ_v·ω
    const eps = 0.05;
    const tauFric = (w) => C.friction.coulomb + C.friction.viscous * w;
    const tauWater = (w) => Math.min(P / Math.max(w, eps), tauMax);
    const f = (w) => tauWater(w) - tauAvg - tauFric(w);
    let wSteady = 0;
    if (f(eps) > 0) {
      let lo = eps, hi = 200;
      for (let i = 0; i < 80; i++) {
        const mid = (lo + hi) / 2;
        if (f(mid) > 0) lo = mid; else hi = mid;
      }
      wSteady = (lo + hi) / 2;
    }

    // 冲击频率：每转舂击 nCams 次
    const fImpact = (nCams * wSteady) / (2 * Math.PI); // Hz
    const kgPerHour = fImpact * (p.yield / 1000) * 3600;
    const kgPerDay = kgPerHour * 24;

    // 自由落体时间
    const fallT = Math.sqrt((2 * hHead) / g);

    // 状态判定
    let status = 'ok';
    if (Q <= 1e-4) status = 'dry';
    else if (tauMax < tauPeak) status = 'jam';
    else if (wSteady < 0.35) status = 'creep';

    const fpm = fImpact * 60;
    const vsHuman = fpm / 20;   // 人力舂米约 1 杵/3 秒 = 20 次/分

    let statusText, statusLevel = 'ok', bottleneck = -1, chainNote;
    if (status === 'dry') {
      statusText = '闸门关闭：无水，水轮停转。';
      statusLevel = 'idle'; bottleneck = 1;
      chainNote = '水是唯一的动力源。闸门一关，整条链就断了。';
    } else if (status === 'jam') {
      statusText = `推不动：射流最多给出 ${tauMax.toFixed(0)} N·m，而拨板压杵需要 ${tauPeak.toFixed(0)} N·m。` +
        '宋应星的办法是「值流水少而地窄者，或两三臼」——减少臼数。';
      statusLevel = 'warn'; bottleneck = 5;
      chainNote = '瓶颈在<b>拨板压杵</b>这一环：不是水不够多，而是一次要抬起的重量太大。';
    } else if (status === 'creep') {
      statusText = `吃力：射流只勉强够用，转速 ${((wSteady / (2 * Math.PI)) * 60).toFixed(2)} 转/分。减小碓数或加大水头可解。`;
      statusLevel = 'warn'; bottleneck = 4;
      chainNote = '瓶颈在<b>碓轴</b>：水给的转矩只够慢慢转。';
    } else {
      statusText = `运转正常。负载占空比 ${(duty * 100).toFixed(0)}%，每转舂击 ${nCams} 次。`;
      chainNote = '水的能量 → 轮的转动 → 拨板的凸轮 → 杠杆 → 石杵的重量 → 谷壳的破裂。';
    }

    return {
      Q, vJet, P, tauMax, tauPeak, tauAvg, duty, nCams, ratio,
      hHead, Wlift, force, wSteady, fImpact, fpm, kgPerHour, kgPerDay, fallT,
      betaMax, status, statusText, statusLevel, bottleneck, chainNote, vsHuman,
      rpm: (wSteady / (2 * Math.PI)) * 60,
    };
  }

  /** 推进一个时间步。 */
  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    const C = CONST;
    const d = this.derive();
    const g = C.g;
    const eps = 0.05;

    // 子步积分，保证高速时也稳定
    const steps = Math.max(1, Math.min(8, Math.ceil(dt / 0.004)));
    const h = dt / steps;

    for (let s = 0; s < steps; s++) {
      const tauWater = Math.min(d.P / Math.max(this.omega, eps), d.tauMax);
      const tauFric = C.friction.coulomb + C.friction.viscous * this.omega;

      // 找出当前正在接合的拨板（按组）
      const groups = this.camAngles();
      let engagedCount = 0;
      const perPestle = [];

      for (let j = 0; j < this.pestles.length; j++) {
        let bestE = Infinity;
        let pressing = false;
        for (const a of groups[j]) {
          // 拨板尖端角位置：(a + θ) mod 2π；尖端在正下方时为 π
          let e = (this.theta + a - Math.PI) % (2 * Math.PI);
          if (e < 0) e += 2 * Math.PI;
          if (e < this.engageRad) {
            pressing = true;
            if (e < bestE) bestE = e;
          }
        }
        perPestle.push({ pressing, progress: pressing ? bestE / this.engageRad : 0 });
        if (pressing) engagedCount++;
      }

      const tauLoad = engagedCount * d.tauPeak;

      // 转动方程
      const alpha = (tauWater - tauLoad - tauFric) / C.wheel.inertia;
      this.omega += alpha * h;
      if (this.omega < 0) this.omega = 0;   // 射流不会把轮子倒转
      this.theta += this.omega * h;
      if (this.theta > Math.PI * 2) this.theta -= Math.PI * 2;

      // 各副碓的运动
      for (let j = 0; j < this.pestles.length; j++) {
        const ps = this.pestles[j];
        const { pressing, progress } = perPestle[j];

        if (pressing) {
          if (ps.state === 'fall') {
            // 上一杵尚未落定就被下一块拨板抓住 → 强制着地
            ps.impacts++;
            this.impactEvents.push({ pestle: j, energy: d.Wlift });
          }
          ps.state = 'press';
          ps.pressT = progress;
          const tailDrop = this.p.s * progress;
          ps.height = tailDrop * d.ratio;
          ps.wasPressing = true;
        } else {
          if (ps.wasPressing) {
            // 拨板脱离 → 石杵脱手，自由落下
            ps.state = 'fall';
            ps.fallT = 0;
            ps.fallStart = ps.height;
            ps.wasPressing = false;
          }
          if (ps.state === 'fall') {
            ps.fallT += h;
            ps.height = Math.max(0, ps.fallStart - 0.5 * g * ps.fallT * ps.fallT);
            if (ps.height <= 0) {
              ps.state = 'idle';
              ps.height = 0;
              ps.impacts++;
              this.impactEvents.push({ pestle: j, energy: d.Wlift });
            }
          } else {
            ps.height = 0;
          }
        }
      }
    }

    this.time += dt;

    // 卡滞判定
    if (this.omega < 0.06 && d.status !== 'dry') this.stallTime += dt;
    else this.stallTime = 0;
    this.stalled = this.stallTime > 0.8;
  }

  /** 取出并清空本帧的撞击事件。 */
  drainImpacts() {
    const e = this.impactEvents;
    this.impactEvents = [];
    return e;
  }

  /**
   * 预热：把水轮加速到稳态，使页面一打开机器就已经在转，
   * 而不是从静止慢慢起动。教学时不必等。
   */
  spinUp(seconds = 60) {
    const ts = this.timeScale;
    this.timeScale = 1;
    const dt = 1 / 120;
    const n = Math.round(seconds / dt);
    for (let i = 0; i < n; i++) {
      this.step(dt);
      this.drainImpacts();
    }
    this.timeScale = ts;
  }
}
