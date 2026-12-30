/**
 * 佳兵（弓弩）仿真
 *
 * 主线：弹性蓄能 → 抛体。
 *
 *  1. 弓 / 弩的几何与蓄能
 *     xFull  = 满拉行程（弓 0.53 m / 弩 0.45 m，E）
 *     Ffull  = 满拉弦力 = 满拉之力(斤) · 斤取 kg · g · (弩的蹶张倍数)
 *     k      = Ffull / xFull
 *     x      = xFull · 拉距%
 *     E      = ½ k x²          （线性弹簧近似，E）
 *
 *  2. 弓效与初速
 *     m      = 箭重 · (弩为弩箭，乘 boltMassScale)
 *     m_b    = 弓臂/弩臂等效质量（E）
 *     E_eff  = η · E · m/(m + m_b)
 *     v_0    = √(2 E_eff / m)  （与 √(2ηE/(m+m_b)) 等价）
 *
 *  3. 抛体（空气阻力为二次阻力，可选）
 *     无阻力：解析解  x = v_x t, y = h_0 + v_y t − ½ g t²
 *     有阻力：dv/dt = −g·ŷ − (β/m)·|v|·v，β = ½ρ C_d A
 *     命中/射程：y = 0 时的 x；飞行时间为落地时刻 t。
 *     穿甲有效射程：速度首次降到 pierceV 以下的 x（A 原文「五十步而止」的读法，E）。
 *     45° 附近最远；有阻力时最优角略小。射程随箭重出现驼峰（只有有阻力时）。
 *
 *  4. 弩 vs 弓
 *     弩：短拉距、满拉力 × forceScale（蹶张）、重弩箭、弩臂等效质量大；
 *     弩机把弦扣住，待发手力 = 0；弓的待发手力 = 当前弦力。
 *
 *  5. 火药支线（纯定性，C/E）
 *     三种比例归一化成 n/s/c；威力指数 = 离现代黑火药 75:10:15 的接近程度；
 *     爆击性 = 硫在「硝+硫」中的占比（对应原文「硝七而硫三」）。
 *
 *  6. 动画
 *     theta 以周期 CONST.anim.period 循环；build.js 用 theta 驱动弓臂、弦与箭。
 *     derive() 只返回静态量（与 theta 无关），所以读数稳定。
 */
import { CONST } from './data.js';

const TAU = Math.PI * 2;
const EPS = 1e-9;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const RAD = Math.PI / 180;

export class JiabingSim {
  constructor(params = {}) {
    this.p = {
      drawPct: 100,
      drawWeight: 120,
      arrowMass: 30,
      angle: 45,
      crossbow: 0,
      drag: 1,
      niter: 70,
      sulfur: 15,
      charcoal: 15,
      ...params,
    };
    this.theta = 0;
    this.omega = TAU / CONST.anim.period;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
    this._cacheKey = null;
    this._cache = null;
  }

  set(key, value) {
    this.p[key] = value;
    this._cacheKey = null;
    this._cache = null;
    this.theta = 0;
  }

  /** 当前模式（弓/弩）的几何、蓄能与初速。 */
  _mode() {
    const p = this.p;
    const C = CONST;
    const crossbow = !!p.crossbow;
    const spec = crossbow ? C.crossbow : C.bow;
    const forceScale = crossbow ? spec.forceScale : 1;

    const drawWeight = Math.max(0, Number(p.drawWeight) || 0);
    const Ffull = drawWeight * C.jinKg * C.g * forceScale;
    const xFull = spec.drawFull;
    const drawPct = clamp(Number(p.drawPct) || 0, 0, 100);
    const drawM = xFull * (drawPct / 100);
    const k = Ffull / xFull;
    const drawForce = k * drawM;
    const E = 0.5 * k * drawM * drawM;

    const arrowMassG = Math.max(1, Number(p.arrowMass) || 1);
    const m = (arrowMassG / 1000) * (crossbow ? C.crossbow.boltMassScale : 1);
    const mb = spec.limbMass;
    const eff = spec.eff;
    const Eeff = eff * E * (m / (m + mb));
    const v0 = Math.sqrt((2 * Eeff) / m);
    const momentum = m * v0;
    const holdForce = crossbow ? 0 : drawForce;

    const angleDeg = clamp(Number(p.angle) || 0, 0, 90);
    const dragOn = !!p.drag;
    const air = C.arrow.drag;
    const beta = dragOn ? 0.5 * air.rho * air.Cd * air.area : 0;

    return {
      C, p, crossbow, spec, Ffull, xFull, drawPct, drawM, k, drawForce, E,
      arrowMassG, m, mb, eff, Eeff, v0, momentum, holdForce, angleDeg, dragOn, beta,
    };
  }

  _v0(c, massKg) {
    const Eeff = c.eff * c.E * (massKg / (massKg + c.mb));
    return Math.sqrt((2 * Eeff) / massKg);
  }

  /**
   * 单次抛体：给定仰角与质量，返回射程/飞行时间/穿甲射程；wantSamples 时带弹道点。
   * 无阻力用解析解，有阻力用半隐式 Euler（dt=0.004 s）并插值落地。
   */
  _projectile(c, angleDeg, massKg, wantSamples) {
    const C = c.C;
    const g = C.g;
    const h0 = C.arrow.launchH;
    const pierceV = C.arrow.pierceV;
    const v0 = this._v0(c, massKg);
    const th = angleDeg * RAD;
    const vx0 = v0 * Math.cos(th);
    const vy0 = v0 * Math.sin(th);

    // 无阻力：解析解
    if (c.beta <= 0) {
      const tLand = (vy0 + Math.sqrt(vy0 * vy0 + 2 * g * h0)) / g;
      const range = vx0 * tLand;
      const peak = vy0 > 0 ? h0 + (vy0 * vy0) / (2 * g) : h0;

      let pierceRange = range;
      if (v0 < pierceV) {
        pierceRange = 0;
      } else if (Math.abs(vx0) < pierceV) {
        const tCross = (vy0 - Math.sqrt(pierceV * pierceV - vx0 * vx0)) / g;
        if (tCross > 0 && tCross < tLand) pierceRange = vx0 * tCross;
      }

      let samples = null;
      if (wantSamples) {
        const N = 160;
        samples = [];
        for (let i = 0; i <= N; i++) {
          const t = (i / N) * tLand;
          const vy = vy0 - g * t;
          samples.push({
            t,
            x: vx0 * t,
            y: h0 + vy0 * t - 0.5 * g * t * t,
            vx: vx0,
            vy,
          });
        }
      }
      return { range, flightTime: tLand, peak, pierceRange, samples, v0, vx0, vy0 };
    }

    // 有阻力：半隐式 Euler
    const dt = 0.004;
    const kd = c.beta / massKg;
    let x = 0, y = h0, vx = vx0, vy = vy0, t = 0;
    let peak = h0;
    let firstPierce = v0 < pierceV ? 0 : null;
    let prevSp = v0;
    let prevX = 0;
    let range = 0, flightTime = 0;
    let landed = false;

    let samples = null;
    let nextSampleT = 0.02;
    if (wantSamples) samples = [{ t: 0, x: 0, y: h0, vx, vy }];

    let guard = 0;
    while (!landed && guard < 20000) {
      guard++;
      const sp = Math.hypot(vx, vy);

      // 记录「速度首次降到穿甲阈值以下」的位置
      if (firstPierce === null && sp < pierceV) {
        if (prevSp >= pierceV && prevSp > sp) {
          const f = (prevSp - pierceV) / (prevSp - sp);
          firstPierce = prevX + f * (x - prevX);
        } else {
          firstPierce = x;
        }
      }

      const px = x, py = y, pt = t;
      const ax = -kd * sp * vx;
      const ay = -g - kd * sp * vy;

      prevSp = sp;
      prevX = px;

      vx += ax * dt;
      vy += ay * dt;
      x += vx * dt;
      y += vy * dt;
      t += dt;

      if (y > peak) peak = y;
      if (wantSamples && t >= nextSampleT && y >= 0) {
        samples.push({ t, x, y, vx, vy });
        nextSampleT += 0.02;
      }

      if (y < 0) {
        const f = py / (py - y);
        const landT = pt + f * dt;
        const landX = px + f * (x - px);
        range = landX;
        flightTime = landT;
        if (wantSamples) samples.push({ t: landT, x: landX, y: 0, vx, vy });
        landed = true;
        break;
      }
    }

    if (!landed) {
      // 极端参数（v0 很高等）兜底：取当前点
      range = x;
      flightTime = t;
    }
    const pierceRange = firstPierce === null ? range : Math.min(range, Math.max(0, firstPierce));

    return { range, flightTime, peak, pierceRange, samples, v0, vx0, vy0 };
  }

  derive() {
    const p = this.p;
    const key = [
      p.drawPct, p.drawWeight, p.arrowMass, p.angle, p.crossbow, p.drag,
      p.niter, p.sulfur, p.charcoal,
    ].join('|');
    if (this._cacheKey === key && this._cache) return this._cache;

    const c = this._mode();
    const current = this._projectile(c, c.angleDeg, c.m, true);
    const vac = c.dragOn
      ? this._projectile({ ...c, beta: 0 }, c.angleDeg, c.m, true)
      : null;
    const rangeVac = vac ? vac.range : current.range;

    // 最优仰角：粗扫 25°–65°，0.5° 一格；无阻力时 45° 是解析最优。
    let angleBest = 45;
    if (c.dragOn) {
      let bestR = -1, bestA = 45;
      for (let a = 25; a <= 65 + 1e-9; a += 0.5) {
        const r = this._projectile(c, a, c.m, false).range;
        if (r > bestR) { bestR = r; bestA = a; }
      }
      angleBest = bestA;
    }

    // 最优箭重：扫描滑杆范围，步长 5 g；无阻力时下限 10 g 最远。
    let massBest = CONST.arrow.massMinG;
    if (c.dragOn) {
      let bestR = -1, bestM = CONST.arrow.massMinG;
      for (let mg = CONST.arrow.massMinG; mg <= CONST.arrow.massMaxG + 1e-9; mg += 5) {
        const m = (mg / 1000) * (c.crossbow ? CONST.crossbow.boltMassScale : 1);
        const r = this._projectile(c, c.angleDeg, m, false).range;
        if (r > bestR) { bestR = r; bestM = mg; }
      }
      massBest = bestM;
    }

    // 火药支线：归一化 + 两个定性指标
    const n = Math.max(0, Number(p.niter) || 0);
    const s = Math.max(0, Number(p.sulfur) || 0);
    const ch = Math.max(0, Number(p.charcoal) || 0);
    const tot = n + s + ch;
    let pn = 0, ps = 0, pc = 0, power = 0, burst = 0;
    if (tot > 0) {
      pn = (n / tot) * 100;
      ps = (s / tot) * 100;
      pc = (ch / tot) * 100;
      const I = CONST.powder.ideal;
      const d = Math.abs(pn - I.niter) / I.niter
        + Math.abs(ps - I.sulfur) / I.sulfur
        + Math.abs(pc - I.charcoal) / I.charcoal;
      power = 100 * clamp(1 - d / 3, 0, 1);
      const ns = pn + ps;
      burst = ns > 0 ? (100 * ps) / ns : 0;
    }

    const rangeSteps = current.range / CONST.stepM;
    const pierceSteps = current.pierceRange / CONST.stepM;

    const massG = c.arrowMassG;
    const tooLight = c.dragOn && massG < massBest * 0.7;
    const tooHeavy = c.dragOn && massG > massBest * 2.5;
    const badAngle = c.angleDeg < 15 || c.angleDeg > 80;
    const lowDraw = c.E <= 1e-9 || c.drawPct < 55;
    const short = current.range < CONST.targets.fifty;

    let status = 'ok', statusLevel = 'ok', bottleneck = -1;
    let statusText = '', chainNote = '';

    const powderLine = tot > 0
      ? ` 火药支线：硝 ${pn.toFixed(0)}% · 硫 ${ps.toFixed(0)}% · 炭 ${pc.toFixed(0)}%，威力指数 ${power.toFixed(0)}，爆击性 ${burst.toFixed(0)}。`
      : ' 火药支线：三种原料均为 0。';

    if (c.E <= 1e-9 || c.drawPct < 1) {
      status = 'idle'; statusLevel = 'idle'; bottleneck = 1;
      statusText = '弓弦未拉：蓄能 0 J，箭射不出去。先把「拉距」拉起来。';
      chainNote = '瓶颈在<b>拉距</b>：E = ½kx²，x = 0 时蓄能为 0。';
    } else if (lowDraw) {
      status = 'weak'; statusLevel = 'warn'; bottleneck = 1;
      statusText = `拉距只有 ${c.drawPct.toFixed(0)}%：蓄能 ${c.E.toFixed(0)} J，初速 ${c.v0.toFixed(1)} m/s，射程 ${current.range.toFixed(0)} m（约 ${rangeSteps.toFixed(0)} 步）。`;
      chainNote = '瓶颈在<b>拉距</b>：E = ½kx²，拉距不足，蓄能就不足；先把弓拉满。';
    } else if (badAngle) {
      status = 'angle'; statusLevel = 'warn'; bottleneck = 3;
      statusText = `仰角 ${c.angleDeg.toFixed(0)}° 偏离最优（约 ${angleBest.toFixed(1)}°）：射程 ${current.range.toFixed(0)} m。`;
      chainNote = '瓶颈在<b>射</b>：仰角不是越高越好，也不是越低越好；无阻力时 45°，有阻力时略低。';
    } else if (tooLight) {
      status = 'light'; statusLevel = 'warn'; bottleneck = 2;
      statusText = `箭太轻（${massG.toFixed(0)} g）：初速 ${c.v0.toFixed(1)} m/s，但空气阻力按 1/m 放大，射程只有 ${current.range.toFixed(0)} m。最优约 ${massBest.toFixed(0)} g。`;
      chainNote = '瓶颈在<b>箭</b>：太轻的箭出速高，却被空气迅速拖住；阻力模型让射程出现最优。';
    } else if (tooHeavy) {
      status = 'heavy'; statusLevel = 'warn'; bottleneck = 2;
      statusText = `箭太重（${massG.toFixed(0)} g）：初速只有 ${c.v0.toFixed(1)} m/s，射程 ${current.range.toFixed(0)} m。最优约 ${massBest.toFixed(0)} g。`;
      chainNote = '瓶颈在<b>箭</b>：箭越重，弓给的初速越低；过重就飞不远。';
    } else if (short) {
      status = 'short'; statusLevel = 'warn'; bottleneck = 4;
      statusText = `射程 ${current.range.toFixed(0)} m（约 ${rangeSteps.toFixed(0)} 步），够不到五十步靶（${CONST.targets.fifty.toFixed(0)} m）。`;
      chainNote = '瓶颈在<b>靶</b>：箭在到达五十步靶之前就落地了；回到拉距、箭重、仰角去查。';
    } else {
      status = 'ok'; statusLevel = 'ok'; bottleneck = -1;
      if (c.crossbow) {
        statusText = `弩机已张：蓄能 ${c.E.toFixed(0)} J，初速 ${c.v0.toFixed(1)} m/s，总射程 ${current.range.toFixed(0)} m（约 ${rangeSteps.toFixed(0)} 步），穿甲有效射程约 ${current.pierceRange.toFixed(0)} m（约 ${pierceSteps.toFixed(0)} 步）。待发手力 0 N。`;
      } else {
        statusText = `弓：蓄能 ${c.E.toFixed(0)} J，初速 ${c.v0.toFixed(1)} m/s，射程 ${current.range.toFixed(0)} m（约 ${rangeSteps.toFixed(0)} 步）；最优仰角约 ${angleBest.toFixed(1)}°，最优箭重约 ${massBest.toFixed(0)} g。`;
      }
      chainNote = `${c.crossbow ? '弩' : '弓'} → 拉距 → 箭 → 射 → 靶：蓄能 ${c.E.toFixed(0)} J，其中 ${c.Eeff.toFixed(0)} J 变成箭的动能；`
        + (c.crossbow ? '弩机扣弦，待发手力为 0 N；' : `弓要一直用 ${c.drawForce.toFixed(0)} N 拉住；`)
        + `射程 ${current.range.toFixed(0)} m。`;
      if (c.crossbow) chainNote += '弩箭按重箭（×2）计；把箭重滑到最优可换射程，但动量与穿甲段会变。';
      chainNote += c.dragOn
        ? `虚线为无阻力时的 ${rangeVac.toFixed(0)} m，阻力把它减到 ${current.range.toFixed(0)} m。`
        : '当前忽略空气阻力：越轻的箭射得越远；勾选空气阻力后才出现最优箭重。';
      chainNote += powderLine;
    }

    const result = {
      // READOUTS 的全部 id
      E: c.E,
      v0: c.v0,
      range: current.range,
      rangeSteps,
      angleBest,
      massBest,
      pierceRange: current.pierceRange,
      flightTime: current.flightTime,
      drawM: c.drawM,
      drawForce: c.drawForce,
      holdForce: c.holdForce,
      momentum: c.momentum,
      powderPower: power,
      powderBurst: burst,

      // 附加诊断量
      Eeff: c.Eeff,
      effPct: c.E > 0 ? (c.Eeff / c.E) * 100 : 0,
      peak: current.peak,
      rangeVac,
      pierceSteps,
      targetFiftyM: CONST.targets.fifty,
      targetTwoHundredM: CONST.targets.twoHundred,
      drawPct: c.drawPct,
      angle: c.angleDeg,
      arrowMassG: c.arrowMassG,
      crossbow: c.crossbow,
      dragOn: c.dragOn,
      mode: c.crossbow ? 'crossbow' : 'bow',
      powder: { niter: pn, sulfur: ps, charcoal: pc, total: tot },
      traj: current.samples,
      trajVac: vac ? vac.samples : null,

      status,
      statusText,
      statusLevel,
      bottleneck,
      chainNote,
    };

    this._cacheKey = key;
    this._cache = result;
    return result;
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;
    this.time += dt;
    this.theta += this.omega * dt;
    if (this.theta >= TAU) this.theta %= TAU;
  }

  drainImpacts() { return []; }

  /** 预热：这里没有稳态，直接把页面停在「刚放弦」的瞬间。 */
  spinUp(seconds = 60) {
    const ts = this.timeScale;
    this.timeScale = 1;
    const dt = 1 / 120;
    const n = Math.round(seconds / dt);
    for (let i = 0; i < n; i++) this.step(dt);
    this.timeScale = ts;
    this.omega = TAU / CONST.anim.period;
    this.theta = TAU * (CONST.anim.holdEnd + 0.002);
  }
}
