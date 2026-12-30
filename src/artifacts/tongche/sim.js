/**
 * 筒车仿真
 *
 * 模型（除注明外均为复原值 E 级）：
 *
 *  1. 水侧
 *     可用功率  P = ρ·g·Q·H·η
 *     射流速度  v = √(2gH)
 *     动量上限  τ_max = ρ·Q·v·R
 *
 *  2. 筒的装填与提水
 *     浸深      immersion = 水面 − (轴心 − R)
 *     浸水角    dipArc = 2·asin(immersion / R)        （单位：rad）
 *     装填比例  fill = min(1, (dipArc / ω) / fillTime)  ← 转得越快，装不满
 *     每转提水  L_rev = N·V·fill
 *     提水量    Q_lift = N·V·fill·ω/(2π)               （m³/s）
 *     提升高度  H_lift = (轴心 + R) − 水面              （m）
 *     提水功率  P_lift = ρ·g·Q_lift·H_lift
 *
 *  3. 转动
 *     J·dω/dt = τ_water − τ_load − τ_fric
 *     τ_water = min(P/max(ω,ε), τ_max)
 *     τ_load  = P_lift/max(ω,ε)（fill=1 时为常数 → 存在起动门槛）
 *     τ_fric  = τ_c + k·ω²
 *
 *  4. 稳态：由 P = P_lift(ω) + τ_c·ω + k·ω³ 求 ω（二分法）
 */
import { CONST } from './data.js';

const EPS = 1e-4;

export class TongcheSim {
  constructor(params = {}) {
    this.p = {
      gate: 60, H: 0.6, eta: 0.35, R: 1.6, N: 24, V: 8, depth: 5, brake: 0,
      ...params,
    };
    this.theta = 0;
    this.omega = 0;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
  }

  set(key, value) { this.p[key] = value; }

  /** 公共量：流量、水头、几何。 */
  _core() {
    const C = CONST, p = this.p;
    const Q = (p.gate / 100) * C.Qmax;
    const R = p.R, N = p.N | 0, V = p.V / 1000;      // L → m³
    const v = Math.sqrt(2 * C.g * p.H);
    const P = C.rhoWater * C.g * Q * p.H * p.eta;
    const tauMax = C.rhoWater * Q * v * R;
    const immersion = Math.max(0, C.waterSurface - (C.shaftY - R));
    const liftH = (C.shaftY + R) - C.waterSurface;
    const dipArc = 2 * Math.asin(Math.min(1, immersion / R));
    return { C, p, Q, R, N, V, v, P, tauMax, immersion, liftH, dipArc };
  }

  _fill(w, c) {
    if (c.immersion <= 1e-6) return 0;
    const dipTime = c.dipArc / Math.max(w, EPS);
    return Math.min(1, dipTime / c.C.tube.fillTime);
  }

  _qLift(w, c) {
    return c.N * c.V * this._fill(w, c) * w / (2 * Math.PI);
  }

  _pLift(w, c) {
    return c.C.rhoWater * c.C.g * this._qLift(w, c) * c.liftH;
  }

  _pFric(w, c) {
    return c.C.friction.coulomb * w + c.C.friction.viscous * Math.pow(w, 3);
  }

  derive() {
    const c = this._core();
    const { C, p, Q, R, N, V, P, tauMax, liftH } = c;

    // 稳态转速
    let wSteady = 0;
    if (!p.brake && Q > 1e-6) {
      const f = (w) => P - this._pLift(w, c) - this._pFric(w, c);
      if (f(EPS) > 0) {
        let lo = EPS, hi = 200;
        for (let i = 0; i < 90; i++) {
          const mid = (lo + hi) / 2;
          if (f(mid) > 0) lo = mid; else hi = mid;
        }
        wSteady = (lo + hi) / 2;
      }
    }

    const fill = wSteady > 0 ? this._fill(wSteady, c) : 0;
    const qLift = wSteady > 0 ? this._qLift(wSteady, c) : 0;
    const qLiftH = qLift * 3600;
    const pLift = wSteady > 0 ? this._pLift(wSteady, c) : 0;
    const rpm = (wSteady * 60) / (2 * Math.PI);
    const litersPerRev = N * p.V * fill;
    const muPerDay = qLift * 86400 / (C.field.muM2 * (p.depth / 100));
    const vsHuman = muPerDay / 5;            // 「一人竟日之力，灌田五亩」
    const slip = P > 0 ? Math.max(0, (P - pLift) / P) : 0;

    // 起动门槛：把满轮的筒全部抬起所需的平均转矩
    const tauLoadConst = C.rhoWater * C.g * N * V * liftH / (2 * Math.PI);
    const stalled = tauMax < tauLoadConst + C.friction.coulomb;

    let status, statusText, statusLevel = 'ok', bottleneck = -1, chainNote;
    if (Q <= 1e-6) {
      status = 'dry'; statusLevel = 'idle'; bottleneck = 0;
      statusText = '天泽不降，则人力挽水以济。此时无水，轮不转。';
      chainNote = '水是唯一的动力源：堰陂一断，整条链就停了。';
    } else if (p.brake) {
      status = 'brake'; statusLevel = 'idle'; bottleneck = 2;
      statusText = '拴木碍止，使轮不转动。——原文：「不用水时，拴木碍止，使轮不转动。」';
      chainNote = '拴木把轮子锁住：这是这台「昼夜不息」的机器唯一的停机装置。';
    } else if (stalled) {
      status = 'jam'; statusLevel = 'warn'; bottleneck = 2;
      statusText = `推不动：射流最多给出 ${tauMax.toFixed(0)} N·m，而抬起满轮竹筒需要约 ${(tauLoadConst + C.friction.coulomb).toFixed(0)} N·m。`;
      chainNote = '瓶颈在<b>水轮</b>：水给的转矩不够抬动整轮的水。加大水头或减小轮径。';
    } else if (wSteady < 0.12) {
      status = 'creep'; statusLevel = 'warn'; bottleneck = 2;
      statusText = `转得太慢：只有 ${rpm.toFixed(2)} 转/分。水勉强够用，提水量很低。`;
      chainNote = '瓶颈在<b>水轮</b>：水只够让它慢慢转。';
    } else if (fill < 0.98) {
      status = 'spill'; statusLevel = 'warn'; bottleneck = 3;
      statusText = `转速偏快：每筒只装得下 ${(fill * 100).toFixed(0)}%，水在筒里还没满就转上去了。`;
      chainNote = '瓶颈在<b>筒</b>：装填需要时间，转太快反而装不满。';
    } else {
      status = 'ok';
      statusText = `运转正常：每筒装满，昼夜不息。`;
      chainNote = '水的能量 → 堰陂束流 → 水轮 → 竹筒提水 → 笕送到田里。';
    }

    return {
      Q, P, rpm, qLift, qLiftH, fill, liftH, pLift,
      litersPerRev, muPerDay, vsHuman, tauMax, slip, wSteady,
      immersion: c.immersion, i: 0,
      status, statusText, statusLevel, bottleneck, chainNote,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    const c = this._core();
    const { C, Q, P, tauMax } = c;
    const steps = Math.max(1, Math.min(8, Math.ceil(dt / 0.004)));
    const h = dt / steps;

    for (let s = 0; s < steps; s++) {
      if (this.p.brake || Q <= 1e-6) {
        this.omega = Math.max(0, this.omega - 40 * h);
      } else {
        const fill = this._fill(this.omega, c);
        const qLift = c.N * c.V * fill * this.omega / (2 * Math.PI);
        const pLift = C.rhoWater * C.g * qLift * c.liftH;
        const tauLoad = pLift / Math.max(this.omega, EPS);
        const tauWater = Math.min(P / Math.max(this.omega, EPS), tauMax);
        const tauFric = C.friction.coulomb + C.friction.viscous * this.omega * this.omega;
        const alpha = (tauWater - tauLoad - tauFric) / C.wheel.inertia;
        this.omega += alpha * h;
        if (this.omega < 0) this.omega = 0;
      }
      this.theta += this.omega * h;
      if (this.theta > Math.PI * 2) this.theta -= Math.PI * 2;
    }

    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：把轮子带到稳态，页面一打开就在转。 */
  spinUp(seconds = 60) {
    const ts = this.timeScale;
    this.timeScale = 1;
    const dt = 1 / 120;
    const n = Math.round(seconds / dt);
    for (let i = 0; i < n; i++) this.step(dt);
    this.timeScale = ts;
    if (this.theta >= Math.PI * 2) this.theta %= Math.PI * 2;
  }
}
