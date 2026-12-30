/**
 * 水排仿真
 *
 * 模型（除注明外均为复原值 E 级，数值来源见 data.js 的 CONST 注释）：
 *
 *  1. 水侧
 *     可用功率  P = ρ·g·Q·H·η
 *     射流速度  v = √(2gH)
 *     动量上限  τ_max = ρ·Q·v·R
 *
 *  2. 风箱
 *     每转鼓风  nCams 次（凸轮瓣数）
 *     风量      Q_air = nCams · V_air · η_v · ω / (2π)        [m³/s]
 *     炉膛背压  Δp = p0 + k·Q_air²
 *     鼓风功率  P_blow = Q_air · Δp / η_m
 *     风箱负载  τ_bellows = P_blow / ω = C_v·(p0 + k·(C_v·ω)²) / η_m，
 *               C_v = nCams·V_air·η_v/(2π)
 *
 *     注意：这是「压缩空气」的负载，不是筒车那种「把水提起来」的负载。
 *     即使 ω→0，风箱仍有一个静态起始转矩 τ0 = C_v·p0/η_m；
 *     它决定了水轮能不能把风箱从静止推起来（卡滞门槛）。
 *
 *  3. 转动
 *     J·dω/dt = τ_water − τ_load − τ_fric
 *     τ_water = min(P/ω, τ_max)（ω>0），ω=0 时取 τ_max
 *     τ_load  = 风箱压缩负载（clutch=1）或 0（clutch=0）
 *     τ_fric  = τ_c + c·ω²
 *
 *  4. 稳态
 *     解 τ_water(ω) = τ_load(ω) + τ_fric(ω)，用二分法。
 *     F(ω) = min(P/ω, τ_max) − τ_load(ω) − τ_fric(ω) 单调下降；
 *     F(0+) = τ_max − τ0 − τ_c > 0 才能起动。
 *
 *  5. 炉
 *     炉温与出铁量是风量的定性单调函数（E）：
 *       T = T0 + ΔT · q/(q + q_ref)            （q 单位 m³/min）
 *       iron = max(0, T − T_melt) · k_iron
 */
import { CONST } from './data.js';

const EPS = 1e-4;
const TAU = Math.PI * 2;

export class ShuipaiSim {
  constructor(params = {}) {
    this.p = {
      gate: 60, H: 1.0, eta: 0.35, R: 1.4, nCams: 4, Vair: 90, p0: 1.5,
      sluice: 1, clutch: 1,
      ...params,
    };
    this.theta = 0;
    this.omega = 0;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
  }

  set(key, value) { this.p[key] = value; }

  /** 公共量：流量、水头、几何、风箱系数。 */
  _core() {
    const C = CONST, p = this.p;
    const Q = (p.sluice ? 1 : 0) * (p.gate / 100) * C.Qmax;
    const R = p.R;
    const nCams = Math.max(1, p.nCams | 0);
    const Vair = p.Vair / 1000;                       // L → m³
    const v = Math.sqrt(2 * C.g * p.H);
    const P = C.rhoWater * C.g * Q * p.H * p.eta;     // W
    const tauMax = C.rhoWater * Q * v * R;            // N·m
    const Cv = nCams * Vair * C.bellows.etaV / TAU;   // m³ / rad
    const p0 = p.p0 * 1000;                           // kPa → Pa
    const A = Cv * p0 / C.bellows.etaMech;            // 零速负载转矩 N·m
    const B = Cv * Cv * Cv * C.furnace.k / C.bellows.etaMech;
    return { C, p, Q, R, nCams, Vair, v, P, tauMax, Cv, p0, A, B };
  }

  /** 风箱 + 轴系的阻力转矩。 */
  _loadTorque(w, c) {
    const { C, p, Cv, p0 } = c;
    const bellows = p.clutch
      ? Cv * (p0 + C.furnace.k * (Cv * w) * (Cv * w)) / C.bellows.etaMech
      : 0;
    const fric = C.friction.coulomb + C.friction.viscous * w * w;
    return { bellows, fric, total: bellows + fric };
  }

  /**
   * 稳态转速。返回 { w, regime, powerUsed, load, load0 }。
   * regime: dry | jam | power | torque
   */
  _steady(c) {
    const { C, p, Q, P, tauMax } = c;
    const load0 = this._loadTorque(0, c);
    if (Q <= 1e-9) {
      return { w: 0, regime: 'dry', powerUsed: 0, load: load0, load0 };
    }
    if (tauMax <= load0.total + 1e-9) {
      return { w: 0, regime: 'jam', powerUsed: 0, load: load0, load0 };
    }

    const F = (w) => Math.min(P / Math.max(w, EPS), tauMax) - this._loadTorque(w, c).total;
    let lo = 0, hi = 1;
    while (F(hi) > 0 && hi < 1e6) hi *= 2;
    for (let i = 0; i < 100; i++) {
      const mid = (lo + hi) / 2;
      if (F(mid) > 0) lo = mid; else hi = mid;
    }
    const w = (lo + hi) / 2;
    const tauWater = Math.min(P / Math.max(w, EPS), tauMax);
    const load = this._loadTorque(w, c);
    return {
      w,
      regime: P / Math.max(w, EPS) > tauMax ? 'torque' : 'power',
      powerUsed: tauWater * w,
      load,
      load0,
    };
  }

  derive() {
    const c = this._core();
    const { C, p, Q, R, nCams, P, tauMax, Cv } = c;

    const st = this._steady(c);
    const w = st.w;
    const rpm = (w * 60) / TAU;
    const qAirS = p.clutch ? Cv * w : 0;            // m³/s
    const qAir = qAirS * 60;                        // m³/min（界面读数）
    const blowRate = p.clutch ? nCams * rpm : 0;    // 次/分
    const pBlow = p.clutch && qAirS > 0
      ? qAirS * (c.p0 + C.furnace.k * qAirS * qAirS) / C.bellows.etaMech
      : 0;
    const pFric = C.friction.coulomb * w + C.friction.viscous * w * w * w;
    // 「未用于鼓风」：水功率中没有变成空气压缩功率的部分（摩擦、脱开空转、卡滞都算）。
    const slip = P > 1e-9 ? Math.max(0, Math.min(1, 1 - pBlow / P)) : 0;
    const slipWater = P > 1e-9 ? Math.max(0, Math.min(1, 1 - st.powerUsed / P)) : 0;

    // 炉温 / 出铁：定性、单调的复原函数（E）
    const T = C.furnace.T0 + C.furnace.Tmax * qAir / (qAir + C.furnace.qRef);
    const ironPerDay = Math.max(0, T - C.furnace.Tmelt) * C.furnace.ironGain;
    const manEquiv = pBlow / C.human.power;
    const tauLoad = w > 1e-9
      ? st.load.total
      : (Q > 1e-9 ? st.load0.total : 0);
    const smelt = T >= C.furnace.Tmelt;

    let status, statusText, statusLevel = 'ok', bottleneck = -1, chainNote;
    if (Q <= 1e-9) {
      status = 'dry'; statusLevel = 'idle'; bottleneck = 0;
      statusText = p.sluice
        ? `闸板关着：流量为 0，水轮停，炉口无风。`
        : `落闸断流：流量为 0，水轮停，炉口无风。`;
      chainNote = '瓶颈在<b>溪流</b>：水是唯一的动力源，闸一落，整条链就停了。';
    } else if (!p.clutch) {
      if (w <= 1e-6) {
        status = 'jam'; statusLevel = 'warn'; bottleneck = 2;
        statusText = `推不动：水轮最多给出 ${tauMax.toFixed(0)} N·m，轴系摩擦就要 ${st.load0.total.toFixed(0)} N·m。`;
        chainNote = '瓶颈在<b>凸轮</b>：连空转都被摩擦卡住了。';
      } else {
        status = 'free'; statusLevel = 'idle'; bottleneck = 3;
        statusText = `风箱脱开：水轮空转 ${rpm.toFixed(1)} 转/分，鼓风频率 0，炉口无风。`;
        chainNote = '瓶颈在<b>风箱</b>：风箱被脱开，水轮把功率空耗在轴系摩擦上。';
      }
    } else if (st.regime === 'jam') {
      status = 'jam'; statusLevel = 'warn'; bottleneck = 2;
      statusText = `推不动：水轮最多给出 ${tauMax.toFixed(0)} N·m，而风箱在零速就要 ${st.load0.total.toFixed(0)} N·m。`;
      chainNote = '瓶颈在<b>凸轮/风箱</b>：风箱的起始转矩超过了水轮能给出的最大转矩。';
    } else if (!smelt) {
      status = 'weak'; statusLevel = 'warn'; bottleneck = 4;
      statusText = `风量不足：${qAir.toFixed(2)} m³/min，炉温 ${T.toFixed(0)} °C，还没到炼铁所需的 ${C.furnace.Tmelt} °C。`;
      chainNote = '瓶颈在<b>炉</b>：风量还不够把炉温推过炼铁门槛。';
    } else {
      status = 'ok';
      statusText = `鼓风正常：${blowRate.toFixed(0)} 次/分，风量 ${qAir.toFixed(2)} m³/min，炉温 ${T.toFixed(0)} °C，日出铁约 ${ironPerDay.toFixed(0)} kg。`;
      chainNote = '溪流 → 水轮 → 凸轮 → 风箱 → 炉：每一环都在工作。';
    }

    return {
      // READOUTS 的全部 id
      Q, P, rpm, qAir, blowRate, furnaceT: T, ironPerDay,
      pBlow, manEquiv, tauMax, tauLoad, slip,
      // 附加诊断量
      wSteady: w, pFric, qAirS, regime: st.regime, smelt, slipWater,
      nCams, tauWater: w > 1e-9 ? Math.min(P / w, tauMax) : 0,
      load0: st.load0.total,
      status, statusText, statusLevel, bottleneck, chainNote,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    const c = this._core();
    const steps = Math.max(1, Math.min(12, Math.ceil(dt / 0.004)));
    const h = dt / steps;

    for (let s = 0; s < steps; s++) {
      const Q = c.Q, P = c.P, tauMax = c.tauMax;
      let tauWater = 0;
      if (Q > 1e-9) {
        tauWater = this.omega < 1e-6
          ? tauMax
          : Math.min(P / this.omega, tauMax);
      }
      const load = this._loadTorque(this.omega, c).total;
      const alpha = (tauWater - load) / CONST.wheel.inertia;
      this.omega += alpha * h;
      if (this.omega < 0) this.omega = 0;
      this.theta += this.omega * h;
      if (this.theta > TAU) this.theta %= TAU;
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
    if (this.theta >= TAU) this.theta %= TAU;
  }
}
