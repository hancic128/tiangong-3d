/**
 * 海舟（遮洋浅船）仿真
 *
 * 模型（除原文尺度外，均为 E 级复原值，常数见 data.js 的 CONST）：
 *
 *  1. 单位与船体尺度（原文 A，米制换算 E）
 *     L = 船长(丈) × 10 尺 × 0.32 m      B = 船宽(尺) × 0.32 m
 *     遮洋浅船：漕舫底长五丈二尺 + 一丈六尺 = 六丈八尺
 *               漕舫底阔九尺五寸 + 二尺五寸 = 一丈二尺
 *
 *  2. 浮力与吃水（阿基米德）
 *     空船质量 M0 = ρ水 · L · B · T0 · Cb
 *     载货质量 Mc = 载重(石) × 70 kg      压舱质量 Mb = 压舱(t) × 1000 kg
 *     排水质量 M  = M0 + Mc + Mb
 *     吃水   T = M / (ρ水 · L · B · Cb)
 *     干舷   F = D − T
 *     可载上限 = (ρ水·L·B·Tmax·Cb − M0 − Mb) / 70   （石）
 *
 *  3. 稳性（稳性高度 GM）
 *     KG = (M0·KG空 + Mc·KG货 + Mb·KG压) / M     （质量加权平均）
 *     KB ≈ T/2          BM = I/V = L·B³·Cwp / (12·V)
 *     GM = KB + BM − KG = KM − KG
 *     GM < 0.30 m 判为「稳性不足」。压舱低（KG=0.30 m）故能压低重心。
 *
 *  4. 破舱（丢浮力法，C 级结构 + E 级参数）
 *     f = 破一舱且水密隔舱 → 1/8；破一舱且通舱 → 1；未破 → 0
 *     有效浮力只剩 (1 − f)，故  T' = T / (1 − f)
 *     进水量 = M · f / (1 − f)（f=1 即全船灌满至舱面，船沉）
 *
 *  5. 阻力与帆推力
 *     湿面积 S = L·(B + 2T)·Cw            （破舱后按破舱吃水算）
 *     Cd = Cd0·(1 + formK·B/L)
 *     阻力 R = 0.5·ρ水·Cd·S·v²
 *     帆推力 T_sail = 0.5·ρ空气·Ct·A·(V风,eff − v)²
 *     稳态：T_sail = R  ⇒  v = V风,eff·√a /(√a + √b)
 *       a = 0.5·ρ空气·Ct·A        b = 0.5·ρ水·Cd·S
 *
 *  6. 季风（顺风 / 逆风，C 级概括）
 *     北行航路（江南 → 天津）：南风顺风 ×1.0；北风逆风 ×0.4（抢风折损，E）
 *
 *  7. 舵力
 *     F_r = 0.5·ρ水·Cl·A_r·v²   —— 舵靠船速产生的水流工作，船停则舵不灵
 *
 *  8. 动画状态
 *     v（实际航速 m/s）以一阶惯性趋近稳态；theta/omega 由 v 折算，
 *     用来驱动 3D 中的舵摆动。theta/omega 不参与稳态读数。
 */
import { CONST } from './data.js';

const EPS = 1e-9;
const TAU = Math.PI * 2;

export class HaiZhouSim {
  constructor(params = {}) {
    this.p = {
      load: 700,          // 载重（石）
      ballast: 30,        // 压舱（t）
      wind: 8,            // 风速（m/s）
      sailArea: 160,      // 帆面积（m²）
      L: 6.8,             // 船长（丈）
      B: 12,              // 船宽（尺）
      sail: 1,            // 升帆 / 落帆
      monsoon: 1,         // 南风（顺） / 北风（逆）
      sealed: 1,          // 水密隔舱 / 通舱
      breach: 0,          // 破一舱 / 完好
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

  /** 几何、浮力、稳性、阻力与帆的全部公共量。 */
  _core() {
    const C = CONST, p = this.p;
    const L = Math.max(0.5, p.L * C.zhangChi * C.chiM);
    const B = Math.max(0.2, p.B * C.chiM);
    const D = C.hull.depth;
    const Cb = C.hull.block;
    const rhoW = C.rhoWater;

    /* ---------- 质量与浮力 ---------- */
    const light = rhoW * L * B * C.hull.lightDraft * Cb;   // 空船质量 kg
    const cargo = Math.max(0, p.load) * C.shiKg;           // 载货质量 kg
    const ballast = Math.max(0, p.ballast) * 1000;         // 压舱质量 kg
    const mass = light + cargo + ballast;                  // 排水质量 kg

    const draft = mass / (rhoW * L * B * Cb);              // 吃水 m
    const freeboard = D - draft;                           // 干舷 m
    const maxMass = rhoW * L * B * C.hull.maxDraft * Cb;   // 吃水极限对应的排水质量
    const maxLoad = Math.max(0, (maxMass - light - ballast) / C.shiKg); // 可载上限（石）
    const loadRatio = draft / C.hull.maxDraft;

    /* ---------- 稳性：KG / KB / BM / GM ---------- */
    const KG = (light * C.stability.kgLight
              + cargo * C.stability.kgCargo
              + ballast * C.stability.kgBallast) / mass;
    const V = mass / rhoW;                                 // 排水体积 m³
    const KB = draft / 2;
    const BM = (L * Math.pow(B, 3) * C.hull.waterplaneCoef / 12) / V;
    const KM = KB + BM;
    const gm = KM - KG;

    /* ---------- 破舱（丢浮力法） ---------- */
    const nComp = C.compartments.count;
    const breached = !!p.breach;
    const sealed = !!p.sealed;
    const f = breached ? (sealed ? 1 / nComp : 1) : 0;

    let damagedDraft, flooded, sunk = false;
    if (f <= 0) {
      damagedDraft = draft;
      flooded = 0;
    } else if (f >= 1 || draft / (1 - f) >= D) {
      // 通舱（f=1）或破舱后吃水直接漫过舱面：全船失去浮力
      sunk = true;
      damagedDraft = D;
      flooded = rhoW * L * B * Cb * D;   // 灌满至舱面
    } else {
      damagedDraft = draft / (1 - f);
      flooded = mass * f / (1 - f);
    }
    const damagedFreeboard = D - damagedDraft;
    const effDraft = breached ? damagedDraft : draft;     // 3D 里船实际浮到的吃水

    /* ---------- 阻力 ---------- */
    const wetted = L * (B + 2 * effDraft) * C.hull.wettedCoef;
    const Cd = C.drag.Cd0 * (1 + C.drag.formK * (B / L));
    const b = 0.5 * rhoW * Cd * wetted;

    /* ---------- 帆与风 ---------- */
    const sailOn = !!p.sail;
    const wind = Math.max(0, p.wind);
    const monsoonFactor = p.monsoon ? C.monsoon.fair : C.monsoon.head;
    const windEffective = wind * monsoonFactor;
    const sailArea = Math.max(0, p.sailArea);
    const a = sailOn ? 0.5 * C.rhoAir * C.sail.Ct * sailArea : 0;

    // 稳态航速：a(Vw−v)² = b v²
    let vSteady = 0;
    if (sailOn && windEffective > 0 && a > EPS && b > EPS && !sunk) {
      vSteady = windEffective * Math.sqrt(a) / (Math.sqrt(a) + Math.sqrt(b));
    }

    const resistance = b * vSteady * vSteady;                       // N
    const thrust = sunk ? 0
      : (sailOn ? a * Math.pow(Math.max(0, windEffective - vSteady), 2) : 0); // N
    const power = resistance * vSteady;                             // W
    const rudderForce = 0.5 * rhoW * C.rudder.Cl * C.rudder.area * vSteady * vSteady; // N
    const speed = vSteady * 3.6;                                    // km/h
    const liPerDay = speed * C.route.hoursPerDay * C.route.liPerKm; // 里/日

    return {
      C, p, L, B, D, Cb, rhoW,
      light, cargo, ballast, mass, V,
      draft, freeboard, maxMass, maxLoad, loadRatio,
      KG, KB, BM, KM, gm,
      breached, sealed, f, damagedDraft, damagedFreeboard, flooded, sunk, effDraft,
      wetted, Cd, b,
      sailOn, wind, windEffective, monsoonFactor, sailArea, a,
      vSteady, resistance, thrust, power, rudderForce, speed, liPerDay,
      ratio: L / B,
    };
  }

  derive() {
    const c = this._core();
    const { C } = c;

    const heavy = c.draft > C.hull.maxDraft;
    const nearly = !heavy && c.loadRatio > 0.93;
    const unstable = c.gm < C.stability.gmMin;
    const windOn = c.wind > 0.05;
    const headWind = !c.p.monsoon;

    let status, statusText, statusLevel = 'ok', bottleneck = -1, chainNote;

    if (c.sunk) {
      status = 'sunk';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `全船进水：通舱一破，海水灌遍全船，吃水到达船深 ${c.D.toFixed(2)} m，干舷 0，航速 0——船沉了。`;
      chainNote = '瓶颈在<b>舱</b>：没有隔舱，一处破口就足以让整条船失去浮力。';
    } else if (c.breached) {
      status = 'flooded';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `破一舱：海水只进这一格，有效浮力只剩 ${((1 - c.f) * 100).toFixed(0)}%；` +
        `吃水升到 ${c.damagedDraft.toFixed(2)} m，干舷 ${c.damagedFreeboard.toFixed(2)} m，` +
        `进水量 ${(c.flooded / 1000).toFixed(1)} t，船还浮着。`;
      chainNote = '瓶颈在<b>舱</b>：水密隔舱把进水限制在一格里——这就是它的用处。';
    } else if (heavy) {
      status = 'overload';
      statusLevel = 'warn';
      bottleneck = 0;
      statusText = `超载：吃水 ${c.draft.toFixed(2)} m，超过吃水极限 ${C.hull.maxDraft.toFixed(2)} m；` +
        `按当前船长船宽，最多约 ${c.maxLoad.toFixed(0)} 石。`;
      chainNote = '瓶颈在<b>船</b>：船体装不下这么多，吃水越过了安全线。';
    } else if (nearly) {
      status = 'near';
      statusLevel = 'warn';
      bottleneck = 0;
      statusText = `吃水逼近极限：${c.draft.toFixed(2)} m / ${C.hull.maxDraft.toFixed(2)} m` +
        `（${(c.loadRatio * 100).toFixed(0)}%），干舷只剩 ${c.freeboard.toFixed(2)} m。`;
      chainNote = '瓶颈在<b>船</b>：再加载，船就超载。';
    } else if (unstable) {
      status = 'unstable';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `稳性不足：GM 只有 ${c.gm.toFixed(2)} m，低于 ${C.stability.gmMin.toFixed(2)} m 警告线；` +
        `重心 KG ${c.KG.toFixed(2)} m 太高，横风里容易横倾。`;
      chainNote = '瓶颈在<b>压</b>：压舱太少，重心压不下来；用舱底的石头换回安全。';
    } else if (!c.sailOn) {
      status = 'noSail';
      statusLevel = 'idle';
      bottleneck = 3;
      statusText = '落帆：帆推力为 0，船停在海面。原文「顺风则绝顶张篷」——不张篷，风帆不推船。';
      chainNote = '瓶颈在<b>帆</b>：没有帆推力，后面的吃水、航速都无从谈起。';
    } else if (!windOn) {
      status = 'calm';
      statusLevel = 'idle';
      bottleneck = 3;
      statusText = '风息：没有风，帆推力为 0，船不走。';
      chainNote = '瓶颈在<b>帆</b>：风是海船唯一的动力来源。';
    } else if (c.speed < 3.0) {
      status = 'weak';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `风弱帆软：有效风速 ${c.windEffective.toFixed(1)} m/s，航速只有 ${c.speed.toFixed(1)} km/h` +
        `（${c.vSteady.toFixed(2)} m/s）。`;
      chainNote = '瓶颈在<b>帆</b>：风小、帆小，推不动这条 ${c.L.toFixed(1)} m 的船。';
    } else if (headWind && c.speed < 6.0) {
      status = 'against';
      statusLevel = 'warn';
      bottleneck = 4;
      statusText = `逆风：${C.monsoon.headName}是逆风，有效风速折到 ${c.windEffective.toFixed(1)} m/s，` +
        `航速 ${c.speed.toFixed(1)} km/h——同样的帆同样的风，方向不对就慢得多。`;
      chainNote = '瓶颈在<b>航</b>：季风决定一条海路什么时候能走。原文只记针路，没写「季风」二字。';
    } else {
      status = 'ok';
      statusText = `航行正常：吃水 ${c.draft.toFixed(2)} m，干舷 ${c.freeboard.toFixed(2)} m，` +
        `GM ${c.gm.toFixed(2)} m，航速 ${c.speed.toFixed(1)} km/h（有效风速 ${c.windEffective.toFixed(1)} m/s）。`;
      chainNote = '船 → 舱 → 压 → 帆 → 航：浮力有富余、隔舱完整、压舱压得住、帆吃得住风，这条船走得了。';
    }

    return {
      /* ---------- READOUTS 的全部 id ---------- */
      draft: c.draft,
      freeboard: c.freeboard,
      displacement: c.mass,
      payload: c.cargo,
      ballast: c.ballast,
      gm: c.gm,
      maxLoad: c.maxLoad,
      speed: c.speed,
      windEffective: c.windEffective,
      thrust: c.thrust,
      resistance: c.resistance,
      rudderForce: c.rudderForce,
      damagedDraft: c.damagedDraft,
      damagedFreeboard: c.damagedFreeboard,
      flooded: c.flooded,
      liPerDay: c.liPerDay,

      /* ---------- 附加诊断量 ---------- */
      status, statusText, statusLevel, bottleneck, chainNote,
      L: c.L, B: c.B, D: c.D, ratio: c.ratio,
      v: c.vSteady, vSteady: c.vSteady,
      light: c.light, cargo: c.cargo, mass: c.mass, V: c.V,
      KG: c.KG, KB: c.KB, BM: c.BM, KM: c.KM,
      loadRatio: c.loadRatio, maxDraft: C.hull.maxDraft, maxMass: c.maxMass,
      wetted: c.wetted, Cd: c.Cd, a: c.a, b: c.b,
      power: c.power, wind: c.wind, monsoonFactor: c.monsoonFactor,
      breached: c.breached, sunk: c.sunk, floodedFraction: c.f,
      effDraft: c.effDraft, submerged: c.draft > c.D,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    const c = this._core();
    // 一阶惯性：打开页面时船不是立刻到稳态，而是平滑加速/减速。
    this.v += (c.vSteady - this.v) * (1 - Math.exp(-dt / CONST.visual.responseTime));
    this.omega = this.v / CONST.visual.radius;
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
