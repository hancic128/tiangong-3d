/**
 * 龙骨水车（翻车）仿真
 *
 * 模型（除注明外均为 E 级复原值）：
 *
 *  1. 链式提水
 *     过水断面  A = 槽宽 · 板高
 *     链速      v = ω · R_sprocket
 *     充水系数  fill(v) = 1 / (1 + (v / v_slip)^4)      ← 太快水跟不上
 *     提水量    Q_lift = A · v · fill                   ← 本教具的核心公式
 *
 *  2. 功率与平衡
 *     提水功率      P_lift = ρ g Q_lift H
 *     槽内搅水损失  P_loss = k · v³
 *     所需输入功率  P_need(v) = P_lift(v) / η + P_loss(v)
 *     输入功率      P_in = (牛力 ? 2 : 人数) × 一人出力
 *     稳态：解 P_need(v) = P_in，取功率受限链速 v_avail
 *     实际链速 v = min(v_avail, 目标链速 vCmd)
 *
 *  3. 动力学（E）
 *     把链轮 + 链条的转动惯量集中成 J，用转矩平衡：
 *       τ_load  = R · (ρgA·fill·H/η + k v²)
 *       τ_drive = min(P_in·R / max(v, v_stall),  τ_load + G·(vCmd − v))
 *       J·dω/dt = τ_drive − τ_load
 *     稳态与第 2 节一致；spinUp 用来把页面带到稳态。
 *
 *  4. 田亩换算
 *     日灌田 = Q_lift × 日作时数 × 3600 / (666.67 m² × 水层)
 */
import { CONST } from './data.js';

const TAU = Math.PI * 2;

export class LonggushuicheSim {
  constructor(params = {}) {
    this.p = {
      H: 1.0,
      vCmd: 2.5,
      eta: 0.5,
      depth: 5,
      workHours: 10,
      personPower: 90,
      nPeople: 1,
      ox: 0,
      ...params,
    };
    this.theta = 0;
    this.omega = 0;
    this.time = 0;
    this.chainTravel = 0;
    this.timeScale = 1;
    this.paused = false;
  }

  set(key, value) { this.p[key] = value; }

  _area() {
    return CONST.trough.width * CONST.trough.boardHeight;
  }

  /** 充水系数：链速越快，水越跟不上；v=0 时为 1。 */
  _fill(v) {
    const r = Math.abs(v) / CONST.fill.vSlip;
    return 1 / (1 + Math.pow(r, CONST.fill.exponent));
  }

  /** 动力端可用输入功率（牛力 = 2 × 一人出力；牛力打开时忽略人数）。 */
  _power() {
    const p = this.p;
    const one = Math.max(0, Number(p.personPower) || 0);
    return (p.ox ? CONST.oxFactor : Math.max(1, p.nPeople | 0)) * one;
  }

  /** 提水功率 P_lift = ρgA·v·fill·H。 */
  _pLiftAt(v, H = this.p.H) {
    const A = this._area();
    return CONST.rhoWater * CONST.g * A * v * this._fill(v) * H;
  }

  /** 所需输入功率 P_need = ρgA·v·fill·H/η + k·v³。 */
  _pNeedAt(v, H = this.p.H, eta = this.p.eta) {
    return this._pLiftAt(v, H) / Math.max(eta, 1e-6) + CONST.loss.k * Math.pow(v, 3);
  }

  /** 解 P_need(v) = P，返回功率受限链速 v_avail（m/s）。 */
  _solveV(P, H = this.p.H, eta = this.p.eta) {
    if (!(P > 0)) return 0;
    let lo = 0;
    let hi = 12;                     // 12 m/s 远超本机合理范围
    if (this._pNeedAt(hi, H, eta) < P) return hi;
    for (let i = 0; i < 90; i++) {
      const mid = (lo + hi) / 2;
      if (this._pNeedAt(mid, H, eta) < P) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  _muPerDayFromQ(Q) {
    const p = this.p;
    return Q * p.workHours * 3600 /
      (CONST.muM2 * Math.max(0.01, p.depth / 100));
  }

  /** 当前 H / η / 日作时数下，「一人」标准出力的参考日灌田（用于「较一人之力」）。 */
  _referenceMu() {
    const v = this._solveV(CONST.humanPower, this.p.H, this.p.eta);
    const Q = this._area() * v * this._fill(v);
    return this._muPerDayFromQ(Q);
  }

  derive() {
    const p = this.p;
    const C = CONST;
    const A = this._area();
    const P = this._power();
    const vAvail = this._solveV(P, p.H, p.eta);
    const v = Math.min(vAvail, Math.max(0, p.vCmd));
    const fill = this._fill(v);
    const Q = A * v * fill;
    const pLift = this._pLiftAt(v, p.H);
    const pReq = this._pNeedAt(v, p.H, p.eta);
    const pLoss = Math.max(0, pReq - pLift / Math.max(p.eta, 1e-6));
    const rpm = (v / C.trough.sprocketR) * 60 / TAU;
    const muPerDay = this._muPerDayFromQ(Q);
    const muRef = this._referenceMu();
    const vsHuman = muRef > 1e-9 ? muPerDay / muRef : 0;
    const slip = pReq > 1e-9 ? pLoss / pReq : 0;
    const powerLimited = vAvail < Math.max(0, p.vCmd) - 1e-9;
    const driver = p.ox
      ? `牛力`
      : (Math.max(1, p.nPeople | 0) === 1 ? '一人' : `${Math.max(1, p.nPeople | 0)} 人`);

    let status, statusText, statusLevel = 'ok', bottleneck = -1, chainNote;

    if (v <= 1e-5) {
      status = 'idle'; statusLevel = 'idle'; bottleneck = 0;
      statusText = '链板不动：没有可用的动力，池水提不上来。';
      chainNote = '动力 → <b>龙骨板</b> → 车槽 → 田亩：动力一断，链就停。';
    } else if (fill < 0.95) {
      status = 'slip'; statusLevel = 'warn'; bottleneck = 1;
      statusText = `链速 ${v.toFixed(2)} m/s 太快：水来不及被龙骨板推着走，充水系数只有 ${(fill * 100).toFixed(0)}%，多出的力气在槽里搅水。`;
      chainNote = '瓶颈在<b>龙骨板</b>：链速越高，板推着的水越少；<b>充水系数</b>下降，提水量不再随功率上涨，甚至会回落。';
    } else if (powerLimited) {
      status = 'limited'; statusLevel = 'ok'; bottleneck = 1;
      statusText = `功率平衡：${driver}的 ${P.toFixed(0)} W 只能把链子带到 ${v.toFixed(2)} m/s（目标 ${Number(p.vCmd).toFixed(2)} m/s 踏不动）。`;
      chainNote = '瓶颈在<b>龙骨板</b>：提升高度 H 决定每立方米水要做的功；功率一定时 Q ≈ ηP/(ρgH)。加人、换牛或降低扬程，才能多提水。';
    } else {
      status = 'ok'; statusLevel = 'ok'; bottleneck = -1;
      statusText = `按目标链速 ${v.toFixed(2)} m/s 运行；动力 ${P.toFixed(0)} W，尚有 ${Math.max(0, P - pReq).toFixed(0)} W 余量。`;
      chainNote = '池水 → <b>龙骨板</b> → 车槽 → 田亩：链板把水一板一板刮上斜坡，水到槽口即入田。';
    }

    return {
      /* 提水 */
      Q, qLiftH: Q * 3600, fill,
      /* 运动 / 几何 */
      vChain: v, vLimit: vAvail,
      rpm, omega: v / C.trough.sprocketR,
      H: p.H, A,
      /* 功率 */
      P, pLift, pReq, pLoss, slip,
      /* 田亩 */
      muPerDay, vsHuman, muRef,
      /* 状态 */
      status, statusText, statusLevel, bottleneck, chainNote,
      powerLimited,
      /* 便于场景与测试 */
      driverPower: P,
      spill: v > C.fill.vSlip,
    };
  }

  /** 推进一帧：用链轮 + 链条的等效转动惯量做转矩平衡。 */
  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || !(dt > 0)) return;

    const C = CONST;
    const R = C.trough.sprocketR;
    const A = this._area();
    const P = this._power();
    const H = this.p.H;
    const eta = Math.max(this.p.eta, 1e-6);
    const vCmd = Math.max(0, this.p.vCmd);
    const steps = Math.max(1, Math.min(12, Math.ceil(dt / 0.004)));
    const h = dt / steps;

    for (let s = 0; s < steps; s++) {
      const v = this.omega * R;
      const fill = this._fill(v);

      // τ_load = R·(ρgA·fill·H/η + k v²)
      const loadT = R * (C.rhoWater * C.g * A * fill * H / eta + C.loss.k * v * v);

      // 踏板/牛盘希望维持 vCmd；用比例调节力矩，再做功率封顶
      const wantT = loadT + C.chain.governor * (vCmd - v);
      const capT = P * R / Math.max(v, C.chain.stallSpeed);
      const driveT = Math.max(0, Math.min(capT, wantT));

      const alpha = (driveT - loadT) / C.chain.inertia;
      this.omega = Math.max(0, this.omega + alpha * h);

      const vNext = this.omega * R;
      this.theta += this.omega * h;
      if (this.theta >= TAU) this.theta %= TAU;
      if (this.theta < 0) this.theta = 0;
      this.chainTravel += vNext * h;
    }

    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：把链条带到稳态，页面一打开就在转。 */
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
