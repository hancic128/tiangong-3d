/**
 * 燔石（石灰窑）仿真
 *
 * 主线是《天工开物·燔石第十一》石灰篇的「石 → 窑 → 火 → 灰」：
 *
 *   1. 燃料 × 风量 → 窑温
 *        a = 风量 / (风量 + 0.15)          （0–1，空气半饱和）
 *        p = 燃料 × a
 *        T = 20 + 1600 · p                  （窑温 °C，E）
 *        r = 180 · p                        （升温速率 °C/h，E）
 *
 *   2. 温度窗口 W(T)（E）
 *        800 → 1000 上升，1000–1100 平顶，1100 → 1300 下降，峰值为 1。
 *        低于 800 / 高于 1300 为 0。
 *
 *   3. 反应完全度 X（E）
 *        k(T) = 1.0e7 · exp(−180000 / (R · (T+273.15)))   [1/h]
 *        X = 1 − exp(−k · 煅烧时间)
 *
 *   4. 可用分解率
 *        η = X · W(T)
 *        本模型把「过火造成的烧结/不可用部分」也计入可用分解率，因此
 *        η 对温度是非单调的：低温被 X 和 W 同时压住，高温被 W 压住。
 *        质量账：未分解石 + CO₂ + 可用灰 + 废灰 = 装石量。
 *          未分解石 = 装石 · (1−X)
 *          CO₂      = 装石 · X · 0.44
 *          可用灰   = 装石 · X · W · 0.56
 *          废灰     = 装石 · X · (1−W) · 0.56
 *
 *   5. 出灰与窑次
 *        出灰量 = 装石 × η × 0.56
 *        一窑周期 = 升温 + 煅烧 + 冷却
 *        升温 = (T−20)/r；冷却 = (T−20)/90
 *        每窑煤耗 = 10 kg/h · 燃料 · (装石/500) · (升温 + 煅烧)
 *
 *   6. 消化（可选）
 *        CaO + H2O → Ca(OH)2，放热 1163 kJ/kg CaO（C/E）
 *        水/灰 2:1；绝热温升 = 1163 / (0.75 + 4.18×2) ≈ 127.7°C
 *
 * 以上温度、速率、时间、分解率、煤耗与产能都是 E 级复原；原文的
 * 「煤炭居十九」「每煤饼一层」「火力到后，烧酥石性」「以水沃之」是 A 级。
 */
import { CONST } from './data.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const mix3 = (a, b, t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/**
 * 温度窗口 W(T)：800 → 1000 上升，1000–1100 平顶，1100 → 1300 下降。
 * 800 以下、1300 以上为 0；1000–1100 为 1。
 */
export function temperatureWindow(T) {
  const C = CONST.calc;
  if (!(T > C.floorT) || T >= C.overT) return 0;
  if (T < C.optLow) {
    const t = (T - C.floorT) / (C.optLow - C.floorT);
    return Math.pow(t, 1.5);
  }
  if (T <= C.optHigh) return 1;
  const t = (T - C.optHigh) / (C.overT - C.optHigh);
  return 1 - Math.pow(t, 1.5);
}

/** 给定温度与煅烧时间，反应完全度 X（0–1）。 */
export function calcExtent(T, hours) {
  if (!(T > 0) || !(hours > 0)) return 0;
  const C = CONST.calc;
  const k = C.k0 * Math.exp(-C.activation / (C.R * (T + 273.15)));
  return 1 - Math.exp(-k * hours);
}

/**
 * 石灰颜色（E，定性）：未烧为石灰色，正常烧成为灰白，过火向褐色偏移。
 * kinetic 为反应完全度，tempWindow 为温度窗口，peakT 为煅烧温度。
 */
export function limeSwatch(kinetic, tempWindow, peakT) {
  const C = CONST.calc;
  const RAW = [0.56, 0.57, 0.55];
  const LIME = [0.94, 0.92, 0.86];
  const OVER = [0.45, 0.30, 0.16];
  const k = clamp(Number(kinetic) || 0, 0, 1);
  const w = clamp(Number(tempWindow) || 0, 0, 1);
  let col = mix3(RAW, LIME, k);
  const overLoss = peakT > C.optHigh ? clamp(1 - w, 0, 1) : 0;
  // 颜色是定性示意：过火越重越褐，用 1.6 倍的显示系数让 27% 损失也能看出来。
  const overMix = clamp(overLoss * 2.2, 0, 1);
  col = mix3(col, OVER, overMix);
  return { r: col[0], g: col[1], b: col[2] };
}

/** 两个颜色的 RGB 欧氏距离（0–√3），用于检查颜色是否明显不同。 */
export function colorDistance(a, b) {
  const dr = a.r - b.r, dg = a.g - b.g, db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

export class FanshiSim {
  constructor(params = {}) {
    this.p = {
      charge: 500,
      fuel: 75,
      air: 70,
      soak: 6,
      fire: 1,
      slake: 0,
      ...params,
    };
    this.theta = 0;
    this.omega = 0;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
    this.batchCount = 0;
  }

  set(key, value) { this.p[key] = value; }

  /** 核心计算：不依赖动画相位，供 derive 与 step 共用。 */
  _core() {
    const C = CONST;
    const p = this.p;

    const charge = Math.max(0, Number(p.charge) || 0);
    const fuelFrac = clamp(Number(p.fuel) || 0, 0, 100) / 100;
    const airFrac = clamp(Number(p.air) || 0, 0, 100) / 100;
    const airFactor = airFrac > 0 ? airFrac / (airFrac + C.heat.airHalf) : 0;
    const burnPower = fuelFrac * airFactor;
    const combustionOn = !!p.fire && burnPower > 1e-9;

    const Tcap = C.ambientT + C.heat.tScale * burnPower;
    const peakT = combustionOn ? Tcap : C.ambientT;
    const heatRate = combustionOn ? C.heat.rateBase * burnPower : 0;
    const heatUpH = combustionOn && heatRate > 0
      ? Math.max(0, (peakT - C.ambientT) / heatRate)
      : 0;

    const soakH = combustionOn ? Math.max(0, Number(p.soak) || 0) : 0;
    const coolH = combustionOn && peakT > C.ambientT
      ? (peakT - C.ambientT) / C.cool.rateBase
      : 0;
    const cycleH = combustionOn ? heatUpH + soakH + coolH : 0;
    const batchesPerDay = cycleH > 0 ? 24 / cycleH : 0;
    const visualPeriod = cycleH > 0
      ? cycleH / C.visual.hoursPerSecond
      : 20;

    const kinetic = combustionOn ? calcExtent(peakT, soakH) : 0;
    const tempWindow = combustionOn ? temperatureWindow(peakT) : 0;
    const decompRate = kinetic * tempWindow;

    const highTemp = peakT > C.calc.optHigh;
    const lowTemp = peakT < C.calc.optLow;
    const unreacted = 1 - kinetic;
    const tempLoss = kinetic * (1 - tempWindow);
    const overLoss = highTemp ? tempLoss : 0;
    // 欠火：未反应的 + 低温窗口造成的不可用；高温时只算未反应，窗口损失归过火。
    const underRate = unreacted + (highTemp ? 0 : tempLoss);

    const limeOut = charge * decompRate * C.lime.stoich;
    const co2Mass = charge * kinetic * C.lime.co2Stoich;
    const unreactedMass = charge * unreacted;
    const rejectMass = charge * kinetic * C.lime.stoich * (1 - tempWindow);
    const massSum = unreactedMass + co2Mass + limeOut + rejectMass;

    // 煤耗按装石量线性折算：单位煤耗只由火候与时间决定（E）。
    const fuelPerCycle = combustionOn
      ? C.fuel.kgPerHour * fuelFrac * (charge / C.fuel.refCharge) * (heatUpH + soakH)
      : 0;
    const coalPerLime = limeOut > 1e-9 ? fuelPerCycle / limeOut : 0;
    const limePerDay = limeOut * batchesPerDay;

    const slakeOn = !!p.slake;
    const slakeRiseModel = C.slake.heatKjPerKg /
      (C.slake.cpLime + C.slake.cpWater * C.slake.waterRatio);
    const slakeRise = slakeOn ? slakeRiseModel : 0;
    const slakeFinalT = slakeOn ? C.slake.startT + slakeRiseModel : C.ambientT;
    const slakeHeatTotal = slakeOn ? (C.slake.heatKjPerKg / 1000) * limeOut : 0;

    return {
      C, p, charge, fuelFrac, airFrac, airFactor, burnPower, combustionOn,
      Tcap, peakT, heatRate, heatUpH, soakH, coolH, cycleH, batchesPerDay,
      visualPeriod, kinetic, tempWindow, decompRate, highTemp, lowTemp,
      unreacted, tempLoss, overLoss, underRate,
      limeOut, co2Mass, unreactedMass, rejectMass, massSum,
      fuelPerCycle, coalPerLime, limePerDay,
      slakeOn, slakeRise, slakeRiseModel, slakeFinalT, slakeHeatTotal,
    };
  }

  /** 当前相位的窑温：升温段线性升，煅烧段恒定，冷却段线性降。 */
  _kilnTempAt(c, phase) {
    if (!c.combustionOn || c.cycleH <= 0) return CONST.ambientT;
    const fH = c.heatUpH / c.cycleH;
    const fS = c.soakH / c.cycleH;
    if (phase < fH) {
      return CONST.ambientT + (c.peakT - CONST.ambientT) * (phase / fH);
    }
    if (phase < fH + fS) return c.peakT;
    const fC = 1 - fH - fS;
    if (fC <= 1e-9) return CONST.ambientT;
    const v = (phase - fH - fS) / fC;
    return CONST.ambientT + (c.peakT - CONST.ambientT) * (1 - v);
  }

  derive() {
    const c = this._core();
    const { C, p } = c;
    const phase = ((this.theta % TAU) + TAU) % TAU / TAU;
    const kilnTemp = this._kilnTempAt(c, phase);

    const fH = c.cycleH > 0 ? c.heatUpH / c.cycleH : 1;
    const fS = c.cycleH > 0 ? c.soakH / c.cycleH : 0;
    let phaseName = 'idle';
    if (c.combustionOn) {
      phaseName = phase < fH ? 'heating' : (phase < fH + fS ? 'soak' : 'cooling');
    }

    const highTemp = c.highTemp;
    const lowTemp = c.lowTemp;
    let status = 'ok';
    let statusLevel = 'ok';
    let bottleneck = 1;          // 默认：限产在窑的周转
    let statusText = '';
    let chainNote = '';

    if (!p.fire) {
      status = 'idle';
      statusLevel = 'idle';
      bottleneck = 2;
      statusText = `停火：窑里没有新煤，温度回落到 ${kilnTemp.toFixed(0)}°C，这一窑不出灰。石还在窑里，起火才能烧成。`;
      chainNote = '瓶颈在<b>火</b>：不举火，窑温上不去，链的最后一段接不上。';
    } else if (!c.combustionOn) {
      status = 'stalled';
      statusLevel = 'idle';
      bottleneck = 2;
      statusText = `烧不起来：燃料 ${Math.round(p.fuel)}% × 风量 ${Math.round(p.air)}%，燃烧强度为 0，最高只能到 ${C.ambientT}°C。`;
      chainNote = '瓶颈在<b>火</b>：煤或风缺一项，窑里就没有火。';
    } else if (highTemp && c.tempWindow < C.lime.warnTemp) {
      status = 'overfire';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `过火：煅烧温度 ${c.peakT.toFixed(0)}°C，高于最佳窗口 ${C.calc.optLow}–${C.calc.optHigh}°C（温度窗口系数 ${c.tempWindow.toFixed(2)}）；石灰烧结变硬，可用分解率只有 ${(c.decompRate * 100).toFixed(1)}%，出灰 ${c.limeOut.toFixed(0)} kg，过火损失 ${(c.overLoss * 100).toFixed(1)}%。`;
      chainNote = '瓶颈在<b>窑</b>：温度太高，石灰烧结变硬、活性下降。原文说「火力到后，烧酥石性」——火过了，石性反而不酥。';
    } else if (lowTemp && c.tempWindow < C.lime.warnTemp) {
      status = 'underfire';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `生烧：煅烧温度 ${c.peakT.toFixed(0)}°C，低于最佳窗口 ${C.calc.optLow}–${C.calc.optHigh}°C（温度窗口系数 ${c.tempWindow.toFixed(2)}）；反应完全度 ${(c.kinetic * 100).toFixed(1)}%，可用分解率 ${(c.decompRate * 100).toFixed(1)}%，出灰 ${c.limeOut.toFixed(0)} kg，生烧/欠火 ${(c.underRate * 100).toFixed(1)}%。`;
      chainNote = '瓶颈在<b>窑</b>：温度不够，石性未烧酥。原文说「火力到后，烧酥石性」——火不到，石灰石还是石。';
    } else if (c.kinetic < C.lime.warnTime) {
      status = 'soakshort';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `时间不够：煅烧温度 ${c.peakT.toFixed(0)}°C 已在窗口内，但只煅烧 ${c.soakH.toFixed(1)} h，反应完全度 ${(c.kinetic * 100).toFixed(1)}%，可用分解率 ${(c.decompRate * 100).toFixed(1)}%，出灰 ${c.limeOut.toFixed(0)} kg。`;
      chainNote = '瓶颈在<b>窑</b>：有了温度还要有时间。原文矾石说「火候已足，冷定入水」——「足」既是温度，也是时间。';
    } else {
      status = 'ok';
      statusText = `煅烧正好：煅烧温度 ${c.peakT.toFixed(0)}°C，煅烧 ${c.soakH.toFixed(1)} h，反应完全度 ${(c.kinetic * 100).toFixed(1)}%，可用分解率 ${(c.decompRate * 100).toFixed(1)}%；出灰 ${c.limeOut.toFixed(0)} kg，每窑煤耗 ${c.fuelPerCycle.toFixed(0)} kg，一窑约 ${c.cycleH.toFixed(1)} h，日出灰 ${c.limePerDay.toFixed(0)} kg。`;
      chainNote = `链上四环都通；限产的是<b>窑</b>的周转：一窑约 ${c.cycleH.toFixed(1)} h（升温 ${c.heatUpH.toFixed(1)} + 煅烧 ${c.soakH.toFixed(1)} + 冷却 ${c.coolH.toFixed(1)}），一天约 ${c.batchesPerDay.toFixed(2)} 窑。`;
    }

    return {
      // READOUTS 的全部 id
      kilnTemp,
      peakT: c.peakT,
      burnHours: c.soakH,
      tempWindow: c.tempWindow,
      kinetic: c.kinetic,
      decompRate: c.decompRate,
      underRate: c.underRate,
      overLoss: c.overLoss,
      limeOut: c.limeOut,
      fuelPerCycle: c.fuelPerCycle,
      coalPerLime: c.coalPerLime,
      cycleHours: c.cycleH,
      batchesPerDay: c.batchesPerDay,
      limePerDay: c.limePerDay,
      co2Mass: c.co2Mass,
      slakeRise: c.slakeRise,

      // 诊断量
      status,
      statusText,
      statusLevel,
      bottleneck,
      chainNote,
      phase,
      phaseName,
      combustionOn: c.combustionOn,
      charge: c.charge,
      airFactor: c.airFactor,
      heatPower: c.burnPower,
      Tcap: c.Tcap,
      heatRate: c.heatRate,
      heatUpH: c.heatUpH,
      coolH: c.coolH,
      unreacted: c.unreacted,
      tempLoss: c.tempLoss,
      unreactedMass: c.unreactedMass,
      rejectMass: c.rejectMass,
      massSum: c.massSum,
      slakeOn: c.slakeOn,
      slakeRiseModel: c.slakeRiseModel,
      slakeFinalT: c.slakeFinalT,
      slakeHeatTotal: c.slakeHeatTotal,
      visualPeriod: c.visualPeriod,
      highTemp: c.highTemp,
      lowTemp: c.lowTemp,
      fuelFrac: c.fuelFrac,
      airFrac: c.airFrac,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    const c = this._core();
    this.omega = TAU / c.visualPeriod;
    this.theta += this.omega * dt;
    if (this.theta >= TAU) {
      const n = Math.floor(this.theta / TAU);
      this.batchCount += n;
      this.theta -= n * TAU;
    }
    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：把动画推到首屏可见的煅烧段（默认约 12 窑时，落在煅烧段）。 */
  spinUp(seconds = 60) {
    const ts = this.timeScale;
    const paused = this.paused;
    this.timeScale = 1;
    this.paused = false;
    const dt = 1 / 120;
    const n = Math.round(seconds / dt);
    for (let i = 0; i < n; i++) this.step(dt);
    this.timeScale = ts;
    this.paused = paused;
    if (this.theta >= TAU) this.theta %= TAU;
  }
}
