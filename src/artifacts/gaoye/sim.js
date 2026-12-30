/**
 * 膏液（榨油）仿真
 *
 * 工艺链：油料 → 蒸炒 → 包饼 → 楔榨 → 油。
 * 除注明外，下列力学/热学量都是复原值（E）；原文只给「每石得油若干斤」
 * 「初次二分、二次一分」「文火慢炒」「蒸气腾足」「疾裹疾箍」等工序与实绩。
 *
 *  1. 楔子（双面楔，楔角 θ 为全角）
 *       半角 φ = θ/2
 *       机械效益 MA = 1 / (2 tan φ)
 *       榨面总力 F  = F撞 · MA
 *       压缩量 δ    = H_pack · c             （c = 压缩率）
 *       楔程 s      = δ · MA
 *       压榨功 W    = F撞 · s = F · δ = p·A·δ  ← 与楔角无关：力×行程守恒
 *
 *  2. 压力—出油（边际递减）
 *       压强 p      = K · c                  （K = 6.4 MPa，E）
 *       f_pressure  = 1 − exp(−p / p½)       （p½ = 1.0 MPa，E）
 *       每石得油    = 40 斤/石 × f_pressure × f_thermal × f_wrap × f_repress
 *       40 斤/石取原文「芸苔子……榨法精到者，仍得四十斤」（A）。
 *
 *  3. 蒸炒温度窗口（非单调，E）
 *       f_thermal = exp[−((T − 95)/σ)²]，T<95 时 σ=35，T>95 时 σ=30
 *       温度低：油黏、出油慢；温度高：焦糊，「减丧油质」。
 *
 *  4. 包饼等待（E）
 *       f_wrap = 1 − 0.25 · (1 − exp(−t/90 s))
 *       「出甑之时，包裹怠缓，则水火郁蒸之气游走，为此损油。」
 *
 *  5. 复榨（比例 A，拆分 E）
 *       f_repress = 1（复榨）或 2/3（只算初榨）
 *       原文「初次得油二分，二次得油一分」→ 初榨:二次 = 2:1。
 *
 * theta/omega 是撞木的摆动相位与角速度，仅作 3D 动画；derive() 是
 * 给定参数下的稳态读数，瞬时响应用的是参数当前值。
 */
import { CONST } from './data.js';

const TAU = Math.PI * 2;
const EPS = 1e-9;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export class GaoyeSim {
  constructor(params = {}) {
    this.p = {
      seed: 1,
      temp: 95,
      wedgeAngle: 20,
      compress: 22,
      blow: 60,
      wrapWait: 0,
      release: 0,
      repress: 1,
      ...params,
    };
    this.theta = 0;
    this.omega = 0;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
  }

  set(key, value) { this.p[key] = value; }

  /** 半楔角（rad）。滑块给的是全角。 */
  _phi() {
    return (clamp(Number(this.p.wedgeAngle) || 0, 1, 89) * Math.PI) / 360;
  }

  _ma() {
    return 1 / (2 * Math.tan(this._phi()));
  }

  /** 蒸炒得率因子：95°C 为 1，两侧下降。 */
  _thermal(T) {
    const t = Number(T);
    const opt = CONST.thermal.optC;
    const sigma = t < opt ? CONST.thermal.sigmaLow : CONST.thermal.sigmaHigh;
    const x = (t - opt) / sigma;
    return Math.exp(-x * x);
  }

  /** 包饼保持率：等待越久越低。 */
  _wrap(t) {
    const seconds = Math.max(0, Number(t) || 0);
    return 1 - CONST.wrap.maxLoss * (1 - Math.exp(-seconds / CONST.wrap.tauS));
  }

  _targetOmega() {
    return this.p.release ? 0 : TAU / CONST.mallet.periodS;
  }

  _raw() {
    const C = CONST;
    const Pr = C.press;
    const p = this.p;
    const c = clamp(Number(p.compress) / 100 || 0, 0, 1);
    const released = !!p.release;
    const seed = Math.max(0, Number(p.seed) || 0);
    const phi = this._phi();
    const ma = 1 / (2 * Math.tan(phi));

    // 压强 / 压力（松楔卸压后归零）
    const pTarget = Pr.pPerCompress * c;              // MPa
    const pressure = released ? 0 : pTarget;
    const pressForce = pressure * Pr.area * 1e6;      // N
    const driveForce = pressForce / ma;               // N
    const delta = released ? 0 : Pr.packH * c;        // m（松楔后楔子退出，行程归零）
    const wedgeTravel = released ? 0 : delta * ma;    // m
    const blowM = Math.max(0, (Number(p.blow) || 0) / 1000);
    const blows = blowM > 0 && wedgeTravel > 0 ? Math.ceil(wedgeTravel / blowM - EPS) : 0;
    const workJ = pressure * Pr.area * delta * 1e6;

    // 得油因子
    const fPressure = released ? 0 : 1 - Math.exp(-pressure / Pr.pHalf);
    const fThermal = this._thermal(p.temp);
    const fWrap = this._wrap(p.wrapWait);
    const fRepressNorm = p.repress ? 1 : 2 / 3;

    const oilPerShi = C.yield.maxJinPerShi * fPressure * fThermal * fWrap * fRepressNorm;
    const oilMass = oilPerShi * C.jinKg * seed;
    const seedKg = seed * C.shiKg;
    const oilYield = seedKg > 0 ? oilMass / seedKg : 0;
    const seedPerOil = oilMass > 0 ? seedKg / oilMass : 0;

    // 边际出油：d(每石得油)/d(压强)，单位 斤/(石·MPa)
    const marginal = released
      ? 0
      : C.yield.maxJinPerShi * fThermal * fWrap * fRepressNorm
        * Math.exp(-pressure / Pr.pHalf) / Pr.pHalf;

    return {
      // 读数（单位直接对应 READOUTS）
      oilPerShi,
      oilYield,
      oilMass,
      seedPerOil,
      thermal: fThermal,
      wrapKeep: fWrap,
      pressure,
      pressForce: pressForce / 1000,
      mechAdvantage: ma,
      driveForce: driveForce / 1000,
      wedgeTravel,
      blows,
      work: workJ / 1000,
      marginal,

      // 供测试 / build 使用的中间量
      fPressure,
      fThermal,
      fWrap,
      fRepress: fRepressNorm,
      compression: c,
      seedKg,
      delta,
      released,
      oilTargetPerShi: pTarget,
    };
  }

  derive() {
    const r = this._raw();
    const p = this.p;
    const T = Number(p.temp);
    const win = CONST.thermal;
    const released = r.released;

    let status = 'ok';
    let statusText = '';
    let statusLevel = 'ok';
    let bottleneck = -1;
    let chainNote = '';

    if (released) {
      status = 'release';
      statusLevel = 'idle';
      bottleneck = 3;
      statusText = '松楔卸压：榨面压力归零，油流停止。';
      chainNote = '瓶颈在<b>楔榨</b>：楔子退出，榨板松开——原文只讲「加楔」，松楔是本教具为演示压力归零而加的复原操作（E）。';
    } else if (T < win.windowMin || T > win.windowMax) {
      const cold = T < win.windowMin;
      status = cold ? 'cold' : 'scorch';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = cold
        ? `蒸炒不足：${T.toFixed(0)}°C，油料发黏，出油慢且少。`
        : `蒸炒过火：${T.toFixed(0)}°C，油料焦糊，「减丧油质」。`;
      chainNote = cold
        ? '瓶颈在<b>蒸炒</b>：温度低于窗口，出油慢；原文以「蒸气腾足」为度。'
        : '瓶颈在<b>蒸炒</b>：温度高于窗口，原文说「火候交伤，减丧油质」。';
    } else if (Number(p.wrapWait) > CONST.wrap.warnS) {
      status = 'wrap';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `包饼拖延：出甑后等了 ${Number(p.wrapWait).toFixed(0)} s，热气带着油走了一部分。`;
      chainNote = '瓶颈在<b>包饼</b>：原文「出甑之时，包裹怠缓……为此损油」「能者疾倾、疾裹而疾箍之」。';
    } else if (r.pressure < 0.75) {
      status = 'lowPressure';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `压力不足：榨面只有 ${r.pressure.toFixed(2)} MPa，饼里的油还没压出来。`;
      chainNote = '瓶颈在<b>楔榨</b>：加大压缩率，或换更小的楔角（会更费行程）。';
    } else if (r.wedgeTravel > 0.95 * CONST.press.wedgeLength) {
      status = 'wedgeLimit';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `楔程太长：需 ${r.wedgeTravel.toFixed(2)} m，楔长只有 ${CONST.press.wedgeLength.toFixed(2)} m，快打到底了。`;
      chainNote = '瓶颈在<b>楔榨</b>：小楔角省力但费行程；楔长、木材强度与操作空间都会限制它。';
    } else {
      status = 'ok';
      statusLevel = 'ok';
      bottleneck = -1;
      statusText = `出油正常：每石约 ${r.oilPerShi.toFixed(1)} 斤${p.repress ? '' : '（未复榨）'}。`;
      chainNote = `油料 → 蒸炒 → 包饼 → 楔榨 → 油：${r.driveForce.toFixed(0)} kN 撞力经楔子放大到 ${r.pressForce.toFixed(0)} kN 榨面力（×${r.mechAdvantage.toFixed(1)}），压出 ${r.oilPerShi.toFixed(1)} 斤/石。`;
      if (!p.repress) {
        chainNote += ' 枯饼未复榨——原文说麻、菜、莱菔诸饼「再蒸、再裹而再榨之」，还留着一份油。';
      }
    }

    return {
      ...r,
      status,
      statusText,
      statusLevel,
      bottleneck,
      chainNote,
      // 方便测试与场景判定的补充
      isPressed: !released && r.compression > 0,
      temp: T,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || !(dt > 0)) return;
    const target = this._targetOmega();
    const steps = Math.max(1, Math.min(8, Math.ceil(dt / 0.008)));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      // 撞木的角速度追随目标；松楔时慢慢停下。
      const k = 1 - Math.exp(-h / 0.25);
      this.omega += (target - this.omega) * k;
      this.theta += this.omega * h;
      if (this.theta > TAU) this.theta %= TAU;
      if (this.theta < 0) this.theta += TAU;
    }
    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：让撞木进入摆动，页面一打开就有动作。 */
  spinUp(seconds = 60) {
    const ts = this.timeScale;
    this.timeScale = 1;
    const dt = 1 / 60;
    const n = Math.max(0, Math.round(seconds / dt));
    for (let i = 0; i < n; i++) this.step(dt);
    this.timeScale = ts;
    if (this.theta >= TAU) this.theta %= TAU;
  }
}
