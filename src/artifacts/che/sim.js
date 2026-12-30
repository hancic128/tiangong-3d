/**
 * 车（《天工开物·舟车第九 · 车》）仿真
 *
 * 模型（除原文尺寸外，均为 E 级复原值，常数见 data.js 的 CONST）：
 *
 *  1. 载重与几何
 *     载货质量  mc = 载重(石) × 60          kg
 *     总质量    m  = 空车 250 + mc           kg
 *     重力      W  = m·g                     N
 *     坡度      θ  = atan(坡度% / 100)
 *     法向力    N  = W·cosθ                  N
 *
 *  2. 阻力（牵引力 = 阻力，稳态）
 *     滚阻系数  c_rr = c_rr,ref · (R_ref / R)
 *     滚阻      F_roll  = c_rr·N
 *     轴阻      F_axle  = μ_axle·N·(r_axle / R)
 *     坡阻      F_grade = W·sinθ
 *     总牵引力  F_req   = F_roll + F_axle + F_grade
 *
 *  3. 畜力与行速
 *     畜力有功率 P、最大拉力 F_max、最高行速 v_max
 *     若 F_req > F_max：拉不动，v = 0
 *     否则：v = min(v_max, P / F_req)
 *     稳态功率  P_used = F_req·v
 *
 *     载重 ↑ → F_req ↑ → v ↓（在功率受限区 P_used ≈ P 不变）
 *     轮半径 ↑ → F_roll、F_axle ∝ 1/R ↓ → v ↑；但重心 ↑
 *
 *  4. 重心与稳定
 *     cgY = [m0·(R + 0.30) + mc·(R + 0.40 + 0.28)] / m
 *     稳定裕度 = (轮距 / 2) / cgY
 *
 *  5. 动画状态
 *     v（实际行速 m/s）以一阶惯性趋近稳态；theta/omega 由 v 折算，
 *     theta 驱动 3D 车轮转动。theta/omega 不参与稳态读数。
 *
 *  6. 状态与瓶颈
 *     CHAIN = ['轮', '轴', '载', '牛', '行']
 *     瓶颈按当前工况的阻力占比或因果判断，没有问题时为 -1。
 */
import { CONST } from './data.js';

const EPS = 1e-9;
const TAU = Math.PI * 2;

export class CheSim {
  constructor(params = {}) {
    this.p = {
      load: 10, R: 0.75, slope: 0,
      animal: 1, grease: 1, hitch: 1,
      ...params,
    };
    /** 实际行速 m/s（一阶惯性，向 derive() 的稳态值趋近）。 */
    this.v = 0;
    this.theta = 0;
    this.omega = 0;
    this.distance = 0;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
  }

  set(key, value) { this.p[key] = value; }

  /** 几何、阻力、畜力与全部稳态公共量。 */
  _core() {
    const C = CONST, p = this.p;
    const R = Math.max(0.3, Math.min(3, Number(p.R) || 0.75));
    const loadShi = Math.max(0, Number(p.load) || 0);
    const cargo = loadShi * C.shiKg;
    const empty = C.cart.emptyMass;
    const mass = empty + cargo;
    const W = mass * C.g;

    const slopePct = Math.max(0, Number(p.slope) || 0);
    const slopeRad = Math.atan(slopePct / 100);
    const sinSlope = Math.sin(slopeRad);
    const cosSlope = Math.cos(slopeRad);
    const N = W * cosSlope;

    // 滚阻系数按 1/R 下降；轴阻也按 1/R 换算到轮缘。
    const crr = C.roll.crrRef * (C.roll.Rref / R);
    const F_roll = crr * N;
    const muAxle = p.grease ? C.axle.muGreased : C.axle.muDry;
    const F_axle = muAxle * N * (C.cart.axleRadius / R);
    const F_grade = W * sinSlope;
    const F_req = F_roll + F_axle + F_grade;

    const draft = p.animal ? C.draft.horse : C.draft.ox;
    const hitched = !!p.hitch;
    const P = draft.power;
    const Fmax = draft.maxPull;
    const vmax = draft.maxSpeed;

    let vSteady = 0;
    if (hitched && F_req > EPS && F_req <= Fmax) {
      vSteady = Math.min(vmax, P / F_req);
    }
    const power = F_req * vSteady;
    const rpm = vSteady > 0 ? (vSteady / (TAU * R)) * 60 : 0;

    // 重心：空车重心在轴上方 0.30 m；货物重心在底板上方 0.28 m。
    const cgY = (empty * (R + C.cart.cartCGAboveAxle) +
      cargo * (R + C.cart.bedAboveAxle + C.cart.loadCGAboveBed)) / mass;
    const stability = (C.cart.track / 2) / Math.max(cgY, EPS);

    const draftNeeded = hitched ? Math.ceil(F_req / Fmax) : 0;
    const powerUse = P > 0 ? power / P : 0;
    const tractive = F_req;

    return {
      C, p, R, loadShi, cargo, empty, mass, W, slopePct, slopeRad,
      sinSlope, cosSlope, N, crr, F_roll, F_axle, F_grade, F_req,
      draft, hitched, P, Fmax, vmax, vSteady, power, rpm, powerUse,
      tractive, draftNeeded, cgY, stability,
      axleShare: F_axle / Math.max(F_req, EPS),
      gradeShare: F_grade / Math.max(F_req, EPS),
      rollShare: F_roll / Math.max(F_req, EPS),
    };
  }

  derive() {
    const c = this._core();
    const { C } = c;
    const speed = c.vSteady * 3.6;                 // km/h（READOUT 单位）

    const smallWheel = c.R < 0.65;
    const heavy = c.loadShi >= 20;                 // E 级教学阈值
    const tipsy = c.stability < C.stability.minMargin;
    const dryAxle = !c.p.grease && c.axleShare > 0.15;
    const steep = c.slopePct > 0.01;

    let status, statusText, statusLevel = 'ok', bottleneck = -1, chainNote;

    if (!c.hitched) {
      status = 'unhitched';
      statusLevel = 'idle';
      bottleneck = 3;
      statusText = '卸车：骡马解脱，车辕以短木支住。原文「脱马之时，则以短木从地支撑而住，不然则欹卸也」。';
      chainNote = '瓶颈在<b>牛</b>：没有套车，就没有牵引力；后面的载重、行速都无从谈起。';
    } else if (c.vSteady <= EPS) {
      status = 'stall';
      statusLevel = 'warn';
      if (c.gradeShare > 0.25) {
        bottleneck = 4;
        chainNote = '瓶颈在<b>行</b>：坡道把牵引力抬过了畜力上限。坡阻只由总重与坡度决定。';
      } else if (c.axleShare > 0.2) {
        bottleneck = 1;
        chainNote = '瓶颈在<b>轴</b>：干轴摩擦占了牵引力的很大一部分。涂膏可显著降低轴阻。';
      } else if (smallWheel) {
        bottleneck = 0;
        chainNote = '瓶颈在<b>轮</b>：轮太小，滚阻与轴阻按 1/R 放大。加大轮半径可省力。';
      } else if (heavy) {
        bottleneck = 2;
        chainNote = '瓶颈在<b>载</b>：车货总重把牵引力抬过了畜力上限。减少载重或增加畜力。';
      } else {
        bottleneck = 3;
        chainNote = '瓶颈在<b>牛</b>：牲畜的最大拉力不够。换骡马或增加畜力。';
      }
      statusText = `拉不动：需要牵引力 ${c.F_req.toFixed(0)} N，${c.draft.name}最多 ${c.Fmax.toFixed(0)} N；` +
        `按当前工况约需 ${c.draftNeeded} 头${c.draft.name}。`;
    } else if (tipsy) {
      status = 'tipsy';
      statusLevel = 'warn';
      bottleneck = 0;
      statusText = `轮大重心高：重心 ${c.cgY.toFixed(2)} m，稳定裕度 ${c.stability.toFixed(2)}` +
        `（低于 ${C.stability.minMargin.toFixed(2)}）。省力了，但转弯与侧倾更难。`;
      chainNote = '瓶颈在<b>轮</b>：轮径增大省力，但车厢与重心一起升高。稳定裕度 = 半轮距 / 重心高。';
    } else if (dryAxle) {
      status = 'dryAxle';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `干轴：轴阻 ${c.F_axle.toFixed(0)} N，占牵引力 ${(c.axleShare * 100).toFixed(0)}%；` +
        `行速 ${speed.toFixed(1)} km/h。涂膏可降轴阻。`;
      chainNote = '瓶颈在<b>轴</b>：原文「檀质太久劳则发烧」就是摩擦生热；涂膏把 μ 从 0.15 降到 0.03。';
    } else if (steep) {
      status = 'uphill';
      statusLevel = 'ok';
      statusText = `上坡 ${c.slopePct.toFixed(1)}%：坡阻 ${c.F_grade.toFixed(0)} N，牵引力 ${c.F_req.toFixed(0)} N，` +
        `行速 ${speed.toFixed(1)} km/h。`;
      chainNote = '坡道把一部分牵引力拿去抬升车身；坡度越大，留给滚动的功率越少。';
    } else if (c.vSteady < 0.45) {
      status = 'slow';
      statusLevel = 'warn';
      bottleneck = heavy ? 2 : 3;
      statusText = `走得很慢：行速只有 ${speed.toFixed(1)} km/h。牵引力 ${c.F_req.toFixed(0)} N，` +
        `${c.draft.name}功率 ${c.P.toFixed(0)} W。`;
      chainNote = heavy
        ? '瓶颈在<b>载</b>：载荷越大，F·v 一定时速度越低。'
        : '瓶颈在<b>牛</b>：畜力功率有限，推不出更高速度。';
    } else {
      status = 'ok';
      statusText = `行路正常：载 ${c.loadShi} 石，轮半径 ${c.R.toFixed(2)} m，牵引力 ${c.F_req.toFixed(0)} N，` +
        `行速 ${speed.toFixed(1)} km/h。`;
      chainNote = '轮 → 轴 → 载 → 牛 → 行：牵引力与阻力平衡；畜力功率 P = F·v 决定行速。';
    }

    return {
      // READOUTS 的全部 id
      speed, traction: c.F_req, power: c.power, powerUse: c.powerUse,
      rollRes: c.F_roll, axleRes: c.F_axle, gradeRes: c.F_grade,
      draftNeeded: c.draftNeeded, stability: c.stability, cg: c.cgY,
      rpm: c.rpm, mass: c.mass,
      spokes: C.original.spokeCount, hubLen: C.original.hubLengthChi,
      // 附加诊断量
      R: c.R, loadShi: c.loadShi, cargo: c.cargo, empty: c.empty, W: c.W,
      slopePct: c.slopePct, slopeRad: c.slopeRad, N: c.N, crr: c.crr,
      Fmax: c.Fmax, vmax: c.vmax, v: c.vSteady, animal: c.draft.name,
      hitched: c.hitched, grease: !!c.p.grease, duty: c.powerUse,
      axleShare: c.axleShare, gradeShare: c.gradeShare, rollShare: c.rollShare,
      smallWheel, heavy, tipsy, dryAxle,
      distance: this.distance,
      status, statusText, statusLevel, bottleneck, chainNote,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    const c = this._core();
    const target = c.vSteady;
    // 一阶惯性：打开页面时车不是立刻到稳态，而是平滑加速/减速。
    this.v += (target - this.v) * (1 - Math.exp(-dt / CONST.visual.responseTime));
    this.omega = this.v / Math.max(c.R, 0.3);
    this.theta += this.omega * dt;
    this.distance += this.v * dt;
    if (this.theta > TAU) this.theta %= TAU;
    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：把行速带到稳态，页面一打开就在走。 */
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
