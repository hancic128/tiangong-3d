/**
 * 舟车（漕舫）仿真
 *
 * 模型（除原文尺寸外，均为 E 级复原值，常数见 data.js 的 CONST）：
 *
 *  1. 几何与浮力（阿基米德）
 *     L = 船长(丈) × 10 × 0.32        m
 *     B = 船宽(尺) × 0.32             m
 *     空船质量 M0 = ρ水 · L · B · T0 · Cb
 *     载货质量 Mc = 载重(石) × 70     kg
 *     排水体积 V = (M0 + Mc) / ρ水
 *     吃水     T = V / (L · B · Cb)
 *     干舷     F = D − T
 *     可载上限 = (ρ水·L·B·Tmax·Cb − M0) / 70   （石）
 *     吃水超过 Tmax（= D − 最小干舷）即「超载」；超过 D 则舱面没水。
 *
 *  2. 阻力（简化，仅二次项）
 *     湿面积 S = L·(B + 2T)·Cw
 *     Cd = Cd0·(1 + formK·B/L)
 *     阻力 R = 0.5·ρ水·Cd·S·v²
 *     推进功率 P = R·v ∝ v³
 *
 *  3. 帆推力与稳态航速
 *     帆推力 T_sail = 0.5·ρ空气·Ct·A·(V风 − v)²
 *     稳态：T_sail = R
 *       令 a = 0.5·ρa·Ct·A，b = 0.5·ρw·Cd·S
 *       v = V风 · √a / (√a + √b)          （0 ≤ v ≤ V风）
 *     航速随风速近线性；功率随 v³ 增长。
 *
 *  4. 动画状态
 *     v（实际航速 m/s）以一阶惯性趋近稳态；theta/omega 由 v 折算，
 *     用于驱动 3D 中的橹。theta/omega 不参与稳态读数。
 *
 *  5. 状态与瓶颈
 *     CHAIN = ['帆/桨', '船体', '吃水', '载重']
 *     帆/桨 → 船体 → 吃水 → 载重：动力输入、阻力、浮力余量、装载。
 */
import { CONST } from './data.js';

const EPS = 1e-9;
const TAU = Math.PI * 2;

export class ZhoucheSim {
  constructor(params = {}) {
    this.p = {
      load: 500, L: 5.2, B: 9.5, wind: 6, sailArea: 80, sail: 1,
      ...params,
    };
    /** 实际航速 m/s（一阶惯性，向 derive() 的稳态值趋近）。 */
    this.v = 0;
    this.theta = 0;
    this.omega = 0;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
  }

  set(key, value) { this.p[key] = value; }

  /** 几何、浮力、阻力与帆的全部公共量。 */
  _core() {
    const C = CONST, p = this.p;
    const L = Math.max(0.5, p.L * C.zhangChi * C.chiM);
    const B = Math.max(0.2, p.B * C.chiM);
    const T0 = C.hull.lightDraft;
    const Cb = C.hull.block;
    const rhoW = C.rhoWater;

    const light = rhoW * L * B * T0 * Cb;                 // 空船质量 kg
    const cargo = Math.max(0, p.load) * C.shiKg;          // 载货质量 kg
    const mass = light + cargo;                            // 排水质量 kg
    const draft = mass / (rhoW * L * B * Cb);              // 吃水 m
    const freeboard = C.hull.depth - draft;                // 干舷 m
    const maxMass = rhoW * L * B * C.hull.maxDraft * Cb;   // 吃水极限对应的排水质量
    const maxLoad = Math.max(0, (maxMass - light) / C.shiKg); // 可载上限（石）
    const submerged = draft > C.hull.depth;

    const wetted = L * (B + 2 * draft) * C.hull.wettedCoef;
    const Cd = C.drag.Cd0 * (1 + C.drag.formK * (B / L));
    const b = 0.5 * rhoW * Cd * wetted;

    const sailOn = !!p.sail;
    const wind = Math.max(0, p.wind);
    const sailArea = Math.max(0, p.sailArea);
    const a = sailOn ? 0.5 * C.rhoAir * C.sail.Ct * sailArea : 0;

    // 稳态航速：a(Vw-v)^2 = b v^2。无帆/无风/船已没顶则不动。
    let vSteady = 0;
    if (sailOn && wind > 0 && a > EPS && b > EPS && !submerged) {
      vSteady = wind * Math.sqrt(a) / (Math.sqrt(a) + Math.sqrt(b));
    }

    // 平衡推力 = 阻力；船没顶时不计有效推力。
    const resistance = b * vSteady * vSteady;
    const thrust = submerged ? 0 : (sailOn ? a * Math.pow(Math.max(0, wind - vSteady), 2) : 0);
    const power = resistance * vSteady;                    // W
    const ratio = L / B;
    const windPower = 0.5 * C.rhoAir * sailArea * wind * wind * wind; // 风的来流功率 W

    return {
      C, p, L, B, light, cargo, mass, draft, freeboard, maxMass, maxLoad,
      submerged, wetted, Cd, a, b, sailOn, wind, sailArea, vSteady,
      resistance, thrust, power, ratio, windPower,
      loadRatio: draft / C.hull.maxDraft,
    };
  }

  derive() {
    const c = this._core();
    const { C } = c;
    const v = c.vSteady;
    const speed = v * 3.6;                                  // km/h（ READOUT 单位）
    const liPerDay = speed * C.route.hoursPerDay * C.route.liPerKm;

    const heavy = c.draft > C.hull.maxDraft;
    const nearly = !heavy && c.draft > C.hull.maxDraft * 0.92;
    const wide = c.ratio < 1 / 0.28;                        // B/L > 0.28，宽而短的船
    const windOn = c.wind > 0.05;

    let status, statusText, statusLevel = 'ok', bottleneck = -1, chainNote;

    if (!c.sailOn || !windOn) {
      status = c.sailOn ? 'calm' : 'noSail';
      statusLevel = 'idle';
      bottleneck = 0;
      statusText = !c.sailOn
        ? '落帆：帆推力为 0，船停在江心。原文「顺风则绝顶张篷」——不张篷，风帆不推船。'
        : '风息：没有风，帆推力为 0，船不走。';
      chainNote = '瓶颈在<b>帆/桨</b>：没有风帆推力，后面的船体、吃水都无从谈起。';
    } else if (heavy) {
      status = 'overload';
      statusLevel = 'warn';
      bottleneck = 3;
      const sink = c.submerged ? `舱面已没水（船深 ${C.hull.depth.toFixed(2)} m）。` : '';
      statusText = `超载：吃水 ${c.draft.toFixed(2)} m，超过吃水极限 ${C.hull.maxDraft.toFixed(2)} m；` +
        `按当前船长船宽，最多约 ${c.maxLoad.toFixed(0)} 石。${sink}`;
      chainNote = '瓶颈在<b>载重</b>：船体装不下这么多，吃水越过了安全线。';
    } else if (nearly) {
      status = 'near';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `吃水逼近极限：${c.draft.toFixed(2)} m / ${C.hull.maxDraft.toFixed(2)} m` +
        `（${(c.loadRatio * 100).toFixed(0)}%），干舷只剩 ${c.freeboard.toFixed(2)} m。`;
      chainNote = '瓶颈在<b>吃水</b>：再加载，船就超载。';
    } else if (wide) {
      status = 'wide';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `船体偏宽：长宽比只有 ${c.ratio.toFixed(2)}，湿面积与型阻大，航速只有 ${speed.toFixed(1)} km/h。`;
      chainNote = '瓶颈在<b>船体</b>：宽而短的身子，阻力大。';
    } else if (speed < 1.0) {
      status = 'weak';
      statusLevel = 'warn';
      bottleneck = 0;
      statusText = `风弱帆软：航速只有 ${speed.toFixed(1)} km/h（${v.toFixed(2)} m/s）。`;
      chainNote = '瓶颈在<b>帆/桨</b>：风小、帆小，推不动这条船。';
    } else {
      status = 'ok';
      statusText = `航行正常：吃水 ${c.draft.toFixed(2)} m，干舷 ${c.freeboard.toFixed(2)} m，` +
        `航速 ${speed.toFixed(1)} km/h，推进功率 ${(c.power / 1000).toFixed(2)} kW。`;
      chainNote = '帆/桨 → 船体 → 吃水 → 载重：推力与阻力平衡，吃水还在安全范围内。';
    }

    return {
      // READOUTS 的全部 id
      draft: c.draft, freeboard: c.freeboard, displacement: c.mass, payload: c.cargo,
      loadRatio: c.loadRatio, maxLoad: c.maxLoad, speed, resistance: c.resistance,
      power: c.power, thrust: c.thrust, wetted: c.wetted, ratio: c.ratio, liPerDay,
      // 附加诊断量
      L: c.L, B: c.B, v, vSteady: c.vSteady, light: c.light, cargo: c.cargo,
      maxMass: c.maxMass, submerged: c.submerged, Cd: c.Cd, windPower: c.windPower,
      a: c.a, b: c.b,
      status, statusText, statusLevel, bottleneck, chainNote,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    const c = this._core();
    const target = c.vSteady;
    // 一阶惯性：打开页面时船不是立刻到稳态，而是平滑加速/减速。
    this.v += (target - this.v) * (1 - Math.exp(-dt / CONST.visual.responseTime));
    this.omega = this.v / CONST.visual.oarRadius;
    this.theta += this.omega * dt;
    if (this.theta > TAU) this.theta %= TAU;
    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：把船速带到稳态，页面一打开就在航行。 */
  spinUp(seconds = 60) {
    const ts = this.timeScale;
    this.timeScale = 1;
    const dt = 1 / 120;
    const n = Math.round(seconds / dt);
    for (let i = 0; i < n; i++) this.step(dt);
    this.timeScale = ts;
    if (this.theta > TAU) this.theta %= TAU;
  }
}
