/**
 * 桔槔仿真
 *
 * 模型（除注明 A 的原文文字外，全部为 E 级复原）：
 *
 *  1. 杠杆（准静态，每个行程都按力矩平衡）
 *     满桶重      W_full = (m桶 + ρV)·g
 *     空桶重      W_empty = m桶·g
 *     配重等效力  A = m石·g·L石/L桶          （把石力矩折算到桶端）
 *     提水用力    F_up   = max(0, W_full − A)   （人向上提）
 *     放桶用力    F_down = max(0, A − W_empty)  （人向下压，把石举回去）
 *     代入力矩：  F_up·L桶 + m石·g·L石 = W_full·L桶
 *     放桶力矩：  F_down·L桶 + W_empty·L桶 = m石·g·L石
 *     注意 F_up + F_down ≥ W_full − W_empty = ρV·g，等号成立条件是
 *     W_empty ≤ A ≤ W_full：石头只是把力「提/放」之间搬移，不能减少一斗往返的净功。
 *
 *  2. 一斗往返的功
 *     人做功      W_cycle = (F_up + F_down)·H
 *     提水功      W_water = ρV·g·H
 *     理想配重时 W_cycle = W_water；配重过轻/过重时 W_cycle > W_water，多出来的是人
 *     把石头或无用水反复举高又放下的功（模型中按损耗计）。
 *
 *  3. 频率与功率
 *     人力上限频率  f_max = P_人·60 / W_cycle      （次/分）
 *     实际频率      f = min(目标频率, f_max)
 *     提水量        Q = V·f/60                      （m³/s）
 *     实耗功率      P_used = W_cycle·f/60            （W）
 *
 *  4. 日灌田
 *     μ = Q·日作时数·3600 / (666.67 m² × 水层)
 *     覆盖率 = μ / 待灌田亩
 *
 *  5. 场景几何（build.js 共用）
 *     stroke = H + dip                         桶底从入水到出水位的行程
 *     amp    = asin(stroke / (2·L桶))          横杆摆幅
 *     井位 x = L桶·cos(amp)                    桶在最高/最低时都在井口上方
 *     theta 为提水循环的相位；横杆摆角 = amp·sin(theta)。
 *     桶上行时 theta 在 cos(theta)>0 的半周。
 */
import { CONST } from './data.js';

const TAU = Math.PI * 2;
const EPS = 1e-9;

export class JiegaoSim {
  constructor(params = {}) {
    this.p = {
      counterweight: 1,
      mStone: 30,
      Ls: 1.0,
      Lb: 3.0,
      V: 12,
      H: 2.0,
      f: 18,
      personPower: 75,
      workHours: 10,
      depth: 5,
      area: 3,
      ...params,
    };
    this.theta = 0;       // 提水循环相位 rad，场景用它驱动横杆摆动
    this.omega = 0;       // 循环角频率 rad/s（准静态，不含惯性）
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
  }

  set(key, value) { this.p[key] = value; }

  /** 由提升高度与桶臂长推出摆幅和井位。 */
  _geometry(p) {
    const stroke = p.H + CONST.geom.dip;
    const s = stroke / (2 * Math.max(p.Lb, 1e-6));
    const valid = s < 0.999;
    const amp = valid ? Math.asin(Math.max(0, s)) : Math.PI / 2;
    const wellX = p.Lb * Math.cos(amp);
    return { stroke, amp, valid, wellX };
  }

  /** 全部准静态物理量；derive() 与 step() 共用。 */
  _core() {
    const p = this.p;
    const C = CONST;

    const mWater = C.rhoWater * Math.max(0, p.V) / 1000;
    const WEmpty = C.bucketMass * C.g;
    const WWater = mWater * C.g;
    const WFull = WEmpty + WWater;

    const mStone = p.counterweight ? Math.max(0, p.mStone) : 0;
    const lambda = p.Ls / Math.max(p.Lb, 1e-6);
    const A = mStone * C.g * lambda;                 // 折算到桶端的配重等效力
    const Fup = Math.max(0, WFull - A);
    const Fdown = Math.max(0, A - WEmpty);

    const stoneTorque = mStone * C.g * p.Ls;
    const loadTorque = WFull * p.Lb;
    const assist = Math.min(A, WFull);

    const workPerCycle = (Fup + Fdown) * p.H;
    const waterWork = WWater * p.H;

    const fTarget = Math.max(0, p.f);
    const fMax = workPerCycle > EPS ? (p.personPower * 60) / workPerCycle : 0;
    const fActual = Math.min(fTarget, Math.max(0, fMax));

    const Q = (Math.max(0, p.V) / 1000) * fActual / 60;     // m³/s
    const qLiftH = Q * 3600;
    const powerUsed = workPerCycle * fActual / 60;

    const muPerDay = Q * Math.max(0, p.workHours) * 3600 /
      (C.muM2 * Math.max(0.01, p.depth / 100));
    const coverage = p.area > 0 ? muPerDay / p.area : Infinity;

    const geo = this._geometry(p);

    return {
      p, C, geo,
      mWater, WEmpty, WWater, WFull, mStone, lambda, A,
      Fup, Fdown, stoneTorque, loadTorque, assist,
      workPerCycle, waterWork,
      fTarget, fMax, fActual, Q, qLiftH, powerUsed, muPerDay, coverage,
      handStroke: p.H,
      stoneStroke: p.H * lambda,
      fTargetLimited: fActual < fTarget - 1e-9,
    };
  }

  derive() {
    const x = this._core();
    const { p, C, geo } = x;

    let status, statusText, statusLevel = 'ok', bottleneck = -1, chainNote;

    if (!(p.f > 0) || !(p.H > 0)) {
      status = 'idle'; statusLevel = 'idle'; bottleneck = 2;
      statusText = '停摆：目标提水频率为 0，横杆不动，桶不落井。';
      chainNote = '石 → 杆 → <b>桶</b> → 水 → 灌：没有提水动作，后面的环节都停。';
    } else if (!geo.valid) {
      status = 'lever'; statusLevel = 'warn'; bottleneck = 1;
      statusText = `杆不够长：提升行程 ${geo.stroke.toFixed(2)} m，而 2×提水臂只有 ${(2 * p.Lb).toFixed(2)} m，横杆摆不到。`;
      chainNote = '瓶颈在<b>杆</b>：把提水臂加长，或把提升高度降低。';
    } else if (x.mStone < 0.1) {
      status = 'nobalance'; statusLevel = 'warn'; bottleneck = 0;
      statusText = `无配重：满桶 ${x.WFull.toFixed(0)} N 全靠人提；实际频率 ${x.fActual.toFixed(1)} 次/分。`;
      chainNote = '瓶颈在<b>石</b>：石头在短臂上的力矩能替人出力，还能省掉每斗多提一次空桶的功。';
    } else if (x.A < x.WEmpty - 1e-9) {
      status = 'light'; statusLevel = 'warn'; bottleneck = 0;
      statusText = `石太轻：配重只抵 ${x.A.toFixed(0)} N，连空桶（${x.WEmpty.toFixed(0)} N）都压不住；提满桶仍要 ${x.Fup.toFixed(0)} N。`;
      chainNote = '瓶颈在<b>石</b>：加大石重或加长石臂；石头太轻时，放桶也用不上它。';
    } else if (x.A > x.WFull + 1e-9) {
      status = 'heavy'; statusLevel = 'warn'; bottleneck = 0;
      statusText = `石过重：提水不用力了，但放空桶要往下拉 ${x.Fdown.toFixed(0)} N；每斗人做功反而升到 ${x.workPerCycle.toFixed(0)} J。`;
      chainNote = '瓶颈在<b>石</b>：配重超过满桶重量，人要把石头重新举回去，白做功。';
    } else if (x.fTargetLimited) {
      status = 'limited'; statusLevel = 'warn'; bottleneck = 3;
      statusText = `人力不够：一斗要做 ${x.workPerCycle.toFixed(0)} J 的功，${p.personPower.toFixed(0)} W 最多 ${x.fMax.toFixed(1)} 次/分（目标 ${x.fTarget.toFixed(1)}）。`;
      chainNote = '瓶颈在<b>水</b>：每斗提水功 ρgVH 决定一分钟要做多少功；人力功率决定最多提几斗。';
    } else if (x.coverage < 1 - 1e-9) {
      status = 'field'; statusLevel = 'warn'; bottleneck = 4;
      statusText = `水不够：日作 ${p.workHours} h 只能灌 ${x.muPerDay.toFixed(1)} 亩，待灌 ${p.area} 亩（覆盖 ${(x.coverage * 100).toFixed(0)}%）。`;
      chainNote = '瓶颈在<b>灌</b>：田亩超出供水量；加长日作、换大桶或降低提升高度，都能把缺口补上。';
    } else {
      status = 'ok'; statusLevel = 'ok'; bottleneck = -1;
      statusText = `运转正常：配重替你出力，杠杆平衡；每斗人做功 = 提水功 = ${x.waterWork.toFixed(0)} J。`;
      chainNote = '石 → 杆 → 桶 → 水 → 灌：石头在短臂平衡长臂，人只需在桶端补足差额；提上来的水顺渠入田。';
    }

    return {
      /* READOUTS */
      qLiftH: x.qLiftH,
      muPerDay: x.muPerDay,
      coverage: x.coverage,
      fActual: x.fActual,
      fMax: x.fMax,
      handForceUp: x.Fup,
      handForceDown: x.Fdown,
      stoneAssist: x.assist,
      stoneTorque: x.stoneTorque,
      loadTorque: x.loadTorque,
      handStroke: x.handStroke,
      stoneStroke: x.stoneStroke,
      workPerCycle: x.workPerCycle,
      waterWork: x.waterWork,
      powerUsed: x.powerUsed,

      /* 状态 */
      status, statusText, statusLevel, bottleneck, chainNote,

      /* 额外量：测试、场景与教学用 */
      Q: x.Q,
      fTarget: x.fTarget,
      fTargetLimited: x.fTargetLimited,
      WEmpty: x.WEmpty,
      WWater: x.WWater,
      WFull: x.WFull,
      A: x.A,
      lambda: x.lambda,
      stoneBalance: x.WFull > 0 ? x.A / x.WFull : 0,
      effectiveStone: x.mStone,
      stroke: geo.stroke,
      amplitude: geo.amp,
      wellX: geo.wellX,
      leverValid: geo.valid,
      vsLonggu: x.muPerDay / 5,        // 对照「一人竟日灌田五亩」（A）
    };
  }

  /**
   * 推进一帧。横杆按人控节律准静态往复，omega 只做一阶平滑跟随，
   * 不模拟杆的惯性与冲击；theta 是循环相位。
   */
  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || !(dt > 0)) return;

    const x = this._core();
    const targetOmega = TAU * x.fActual / 60;
    const k = Math.min(1, dt * 6);
    this.omega += (targetOmega - this.omega) * k;

    this.theta += this.omega * dt;
    this.theta %= TAU;
    if (this.theta < 0) this.theta += TAU;

    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：把频率平滑到当前工况，并推进相位。 */
  spinUp(seconds = 60) {
    const ts = this.timeScale;
    this.timeScale = 1;
    const dt = 1 / 120;
    const n = Math.round(seconds / dt);
    for (let i = 0; i < n; i++) this.step(dt);
    this.timeScale = ts;
    this.theta %= TAU;
  }
}
