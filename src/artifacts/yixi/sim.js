/**
 * 饴饧（麦芽糖）仿真
 *
 * 这不是一台机器，而是一条「酶解 + 浓缩」的工艺链。五环：
 *   麦芽 → 米 → 糖化 → 熬 → 饧
 *
 * 模型（除注明外均为本项目复原值 E，依据见 data.js 的 CONST 注释）：
 *
 *  1. 酶量（麦芽）
 *     麦芽比例    r = 麦芽质量 / 糯米质量（%）
 *     酶量因子    a_E = r / (r + 4%)                          → 0 到 1，边际递减
 *                 「加麦芽」关掉时 a_E = 0
 *     → 麦芽不变成糖，它提供淀粉酶；多加有用，但越来越没用。
 *
 *  2. 温度窗口（糖化，非单调）
 *     实温        T_eff = 保温 ? 糖化温度 : 25°C
 *     温度活性    a_T = exp(−((T_eff − 60)/σ)^2)
 *                 σ = 12°C（低侧）/ 8°C（高侧）
 *     → 太低慢、60°C 附近最快、太高失活。
 *
 *  3. 糖化（时间边际递减）
 *     糖化度      X = 1 − e^(−k · a_T · a_E · t)             k = 0.55 h⁻¹
 *     出糖率      Y = X · 0.72 · 1.0556 · 0.92
 *                 （糯米淀粉 72%；淀粉 → 麦芽糖 1.0556；过滤取糖 92%）
 *     → 出糖率 = 糖化度 × 0.699（每 kg 糯米最多约 0.699 kg 糖）。
 *
 *  4. 熬糖（温度窗口）
 *     糖度        Bx = 0.60 + 0.20·(1 − e^(−(T−80)/25))
 *     浓缩合格    K  = clamp((Bx − 0.60)/(0.75 − 0.60), 0, 1)
 *     焦化        burn = clamp((T − 120)/20, 0, 1)^2
 *     熬糖收率    Y_b = K · (1 − burn)
 *     白度        W = max(0.15, 1 − 0.85·clamp((T−105)/30, 0, 1))
 *     → 低火不浓、高火焦化色深；「色以白者为上」是一个温度窗口。
 *
 *  5. 产能链（都折成 kg 米/日）
 *     麦芽环      C_malt = 8 kg ÷ r
 *     米环        C_rice = 日投糯米
 *     糖化环      C_sacch = 60 kg/日
 *     熬糖环      C_boil = 55 kg饴糖/日 ÷ (Y · Y_b)
 *     收贮环      C_finish = 36 kg饴糖/日 ÷ (Y · Y_b)
 *     实际过料    riceUsed = min(五环)
 *     日产饴糖    syrupOut = riceUsed · Y · Y_b
 *     日耗麦芽    maltPerDay = riceUsed · r
 *     → 串联工艺链，产出由最慢的一环决定。
 *
 *  6. 演示
 *     theta 驱动糖化缸里的搅拌桨与拉糖动作；time 驱动蒸汽、糖液滴落。
 *     动画周期只让动作看得清，所有产量读数都按真实公式计算。
 */
import { CONST } from './data.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export class YixiSim {
  constructor(params = {}) {
    this.p = {
      rice: 70,
      maltRatio: 8,
      mashTemp: 60,
      mashHours: 4,
      boilTemp: 112,
      warm: 1,
      malt: 1,
      ...params,
    };
    this.theta = 0;
    this.omega = 0;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
  }

  set(key, value) { this.p[key] = value; }

  /** 演示周期（s）：只影响动画，不影响读数。 */
  _visualPeriod() {
    return CONST.visual.period;
  }

  _core() {
    const C = CONST;
    const p = this.p;

    const rice = Math.max(0, Number(p.rice));
    const maltOn = !!p.malt;
    const warmOn = !!p.warm;
    const maltRatio = clamp(Number(p.maltRatio), 0, 100) / 100;
    const mashTemp = Number(p.mashTemp);
    const mashHours = Math.max(0, Number(p.mashHours));
    const boilTemp = Number(p.boilTemp);

    // ---- 酶量（麦芽） ----
    const enzymeFactor = maltOn && maltRatio > 0
      ? maltRatio / (maltRatio + C.enzyme.km)
      : 0;

    // ---- 糖化温度窗口 ----
    const effTemp = warmOn ? mashTemp : C.mash.ambientC;
    const deltaT = effTemp - C.mash.optC;
    const sigma = deltaT < 0 ? C.mash.sigmaLowC : C.mash.sigmaHighC;
    const mashTempAct = Math.exp(-Math.pow(deltaT / sigma, 2));

    // ---- 糖化时间 ----
    const kEff = C.enzyme.kMax * mashTempAct * enzymeFactor;
    const sacchRate = 1 - Math.exp(-kEff * mashHours);
    const timeFactor = 1 - Math.exp(-C.enzyme.kMax * mashHours);

    // ---- 出糖率（每 kg 糯米可得的糖） ----
    const sugarYield = sacchRate * C.enzyme.starchFrac *
      C.enzyme.maltoseFactor * C.enzyme.extractFrac;

    // ---- 熬糖温度窗口 ----
    const brix = C.boil.brixBase + C.boil.brixAmp *
      (1 - Math.exp(-(boilTemp - C.boil.tRefC) / C.boil.brixTauC));
    const concFrac = clamp(
      (brix - C.boil.brixLow) / (C.boil.brixTarget - C.boil.brixLow),
      0, 1,
    );
    const burn = Math.pow(
      clamp((boilTemp - C.boil.burnStartC) / (C.boil.burnFullC - C.boil.burnStartC), 0, 1),
      2,
    );
    const boilYield = concFrac * (1 - burn);
    const whiteness = Math.max(
      C.boil.colorMin,
      1 - C.boil.colorDrop * clamp(
        (boilTemp - C.boil.colorStartC) / C.boil.colorSpanC, 0, 1,
      ),
    );

    // ---- 产能链：五环都折成 kg 糯米/日 ----
    const syrupPerRice = sugarYield * boilYield;
    const maltCap = maltOn && maltRatio > 0
      ? C.capacity.maltKgPerDay / maltRatio
      : 0;
    const sacchCap = C.capacity.sacchKgRicePerDay;
    const boilCap = syrupPerRice > 1e-9
      ? C.capacity.boilKgSyrupPerDay / syrupPerRice
      : Infinity;
    const finishCap = syrupPerRice > 1e-9
      ? C.capacity.finishKgSyrupPerDay / syrupPerRice
      : Infinity;

    const caps = [maltCap, rice, sacchCap, boilCap, finishCap];
    let limiter = 0;
    for (let i = 1; i < caps.length; i++) if (caps[i] < caps[limiter]) limiter = i;
    const riceUsed = Math.max(0, Math.min(...caps));
    const syrupOut = riceUsed * syrupPerRice;
    const sugarMass = riceUsed * sugarYield;
    const maltPerDay = riceUsed * maltRatio;
    const syrupYield = rice > 0 ? syrupOut / rice : 0;
    const ricePerSyrup = syrupOut > 1e-9 ? rice / syrupOut : 0;

    return {
      C, p, rice, maltOn, warmOn, maltRatio, mashTemp, mashHours, boilTemp,
      enzymeFactor, effTemp, deltaT, sigma, mashTempAct,
      kEff, sacchRate, timeFactor, sugarYield, syrupPerRice,
      brix, concFrac, burn, boilYield, whiteness,
      maltCap, sacchCap, boilCap, finishCap,
      caps, limiter, riceUsed, syrupOut, sugarMass, maltPerDay,
      syrupYield, ricePerSyrup,
      visualPeriod: this._visualPeriod(),
    };
  }

  derive() {
    const c = this._core();
    const { C } = c;

    // 产能瓶颈：五环里最小的一环（都折成 kg 米/日）。
    let bottleneck = c.limiter;
    let status = 'ok';
    let statusLevel = 'ok';
    let statusText = '';
    let chainNote = '';

    const weakMalt = c.maltOn && c.enzymeFactor < C.mash.warnMalt;
    const cold = c.effTemp < C.mash.optC && c.mashTempAct < C.mash.idleActivity;
    const hot = c.effTemp > C.mash.optC && c.mashTempAct < C.mash.idleActivity;
    const lowTemp = c.effTemp < C.mash.lowC ||
      (c.effTemp < C.mash.optC && c.mashTempAct < C.mash.warnActivity);
    const highTemp = c.effTemp > C.mash.highC ||
      (c.effTemp > C.mash.optC && c.mashTempAct < C.mash.warnActivity);
    const shortMash = c.sacchRate < C.mash.warnRate;
    const thinBoil = c.boilYield < C.boil.warnYield && c.boilTemp < C.boil.highWarnC;
    const darkBoil = c.boilTemp >= C.boil.highWarnC ||
      (c.whiteness < C.boil.warnColor && c.burn > 0);

    if (c.rice <= 1e-9) {
      status = 'empty';
      statusLevel = 'idle';
      bottleneck = 1;
      statusText = '没有糯米：甑里无米，糖化缸、滤袋、熬糖锅全部空转。';
      chainNote = '瓶颈在<b>米</b>：原料是链的起点；没有米，麦芽里的酶也没有东西可切。原文：「凡饴饧，稻、麦、黍、粟，皆可为之。」';
    } else if (!c.maltOn) {
      status = 'nomalt';
      statusLevel = 'warn';
      bottleneck = 0;
      statusText = '没加麦芽：没有淀粉酶，米里的淀粉变不成糖；糖化率为 0，出糖率 0，日产饴糖 0。';
      chainNote = '瓶颈在<b>麦芽</b>：麦芽是「活的催化剂」——它本身不变成糖，却决定米能不能变成糖。原文：「浸湿，生芽，暴干。」把「加麦芽」打开再看。';
    } else if (weakMalt) {
      status = 'weakmalt';
      statusLevel = 'warn';
      bottleneck = 0;
      statusText = `麦芽太少：麦芽比例 ${(c.maltRatio * 100).toFixed(1)}%，酶量因子只有 ${(c.enzymeFactor * 100).toFixed(0)}%，糖化率 ${(c.sacchRate * 100).toFixed(1)}%，日产饴糖 ${c.syrupOut.toFixed(1)} kg。`;
      chainNote = '瓶颈在<b>麦芽</b>：酶不够，淀粉切不开。麦芽比例高一些，糖化率会上去，但有边际递减——见「麦芽酶量因子」。';
    } else if (cold) {
      status = 'cold';
      statusLevel = 'idle';
      bottleneck = 2;
      statusText = `酶几乎不动：${c.warmOn ? '' : '没保温，糖化缸敞放在 ' + C.mash.ambientC + '°C；'}实温 ${c.effTemp.toFixed(1)}°C，温度活性只有 ${(c.mashTempAct * 100).toFixed(2)}%，糖化率 ${(c.sacchRate * 100).toFixed(2)}%，几乎不出糖。`;
      chainNote = '瓶颈在<b>糖化</b>：温度离淀粉酶的最适温度太远。原文只写「浸湿、生芽、暴干」，没写保温；保温是现代工艺（C/E）。把「保温」打开，或把温度调到 55–65°C。';
    } else if (hot) {
      status = 'hightemp';
      statusLevel = 'idle';
      bottleneck = 2;
      statusText = `酶已经失活：实温 ${c.effTemp.toFixed(1)}°C，温度活性只剩 ${(c.mashTempAct * 100).toFixed(2)}%，糖化率 ${(c.sacchRate * 100).toFixed(2)}%，几乎不出糖。`;
      chainNote = '瓶颈在<b>糖化</b>：淀粉酶是蛋白质，超过最适温度会变性失活。这不是「越热越快」——原文写「生芽」，生芽出来的酶是活的。把温度降到 55–65°C。';
    } else if (lowTemp) {
      status = 'lowtemp';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `温度偏低：实温 ${c.effTemp.toFixed(1)}°C，温度活性 ${(c.mashTempAct * 100).toFixed(0)}%，糖化率 ${(c.sacchRate * 100).toFixed(1)}%，日产饴糖 ${c.syrupOut.toFixed(1)} kg。`;
      chainNote = '瓶颈在<b>糖化</b>：酶在低温下只是「慢」，不是「死」。把温度往 55–65°C 调，或打开保温。原文没有温度数字；60°C 附近的窗口出自动物/植物淀粉酶的现代研究（C），具体宽度是本教具 E 级复原。';
    } else if (highTemp) {
      status = 'hightemp';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `温度太高：实温 ${c.effTemp.toFixed(1)}°C，温度活性只剩 ${(c.mashTempAct * 100).toFixed(1)}%，糖化率 ${(c.sacchRate * 100).toFixed(1)}%，酶正在失活。`;
      chainNote = '瓶颈在<b>糖化</b>：淀粉酶是蛋白质，超过最适温度会变性失活。这不是「越热越快」——原文写「生芽」，生芽出来的酶是活的。把温度降到 55–65°C。';
    } else if (shortMash) {
      status = 'short';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `糖化时间不够：只保温 ${c.mashHours.toFixed(1)} h，糖化率 ${(c.sacchRate * 100).toFixed(1)}%，出糖率 ${(c.sugarYield * 100).toFixed(1)}%，日产饴糖 ${c.syrupOut.toFixed(1)} kg。`;
      chainNote = '瓶颈在<b>糖化</b>：酶还没来得及把淀粉切完。时间越久越充分，但边际递减，而且缸的周转会慢——不是「越久越好」。';
    } else if (thinBoil) {
      status = 'thinboil';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `熬得不够浓：糖度只有 ${(c.brix * 100).toFixed(1)} °Bx，熬糖收率 ${(c.boilYield * 100).toFixed(0)}%，日产饴糖 ${c.syrupOut.toFixed(1)} kg；饴糖太稀，不成品。`;
      chainNote = '瓶颈在<b>熬</b>：温度太低，水熬不走，糖度上不来。原文「煎炼调化」——煎炼就是把水熬走。把熬糖温度往 112°C 附近调。';
    } else if (darkBoil) {
      status = 'dark';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `火太深：熬糖温度 ${c.boilTemp.toFixed(0)}°C，白度只有 ${(c.whiteness * 100).toFixed(0)}%，焦化损失 ${(c.burn * 100).toFixed(0)}%，熬糖收率 ${(c.boilYield * 100).toFixed(0)}%，日产饴糖 ${c.syrupOut.toFixed(1)} kg。`;
      chainNote = '瓶颈在<b>熬</b>：高温能熬浓，却也把糖烧深——「色以白者为上」，白度是拿火候换的。原文：「色以白者为上。赤色者名曰胶饴。」把温度降到 112–120°C。';
    } else if (c.limiter === 0) {
      status = 'malt';
      bottleneck = 0;
      statusText = `麦芽限产：麦芽日产能 ${C.capacity.maltKgPerDay} kg，按 ${(c.maltRatio * 100).toFixed(1)}% 的比例只能供 ${c.maltCap.toFixed(0)} kg 米；糖化缸可过 ${c.sacchCap} kg，甑里 ${c.rice} kg。日产饴糖 ${c.syrupOut.toFixed(1)} kg。`;
      chainNote = '瓶颈在<b>麦芽</b>：不是米不够，是芽不够。提高麦芽日产能，或降低麦芽比例（但糖化率会降）。原料链上每一环都会变成短板。';
    } else if (c.limiter === 1) {
      status = 'rice';
      bottleneck = 1;
      statusText = `糯米限产：日投 ${c.rice} kg 糯米；糖化缸可过 ${c.sacchCap} kg，熬糖可过 ${Number.isFinite(c.boilCap) ? c.boilCap.toFixed(0) : '—'} kg，收贮可过 ${Number.isFinite(c.finishCap) ? c.finishCap.toFixed(0) : '—'} kg。日产饴糖 ${c.syrupOut.toFixed(1)} kg。`;
      chainNote = '瓶颈在<b>米</b>：不是后面慢，是前面料少。可以增加日投糯米，或提高出糖率/熬糖收率。';
    } else if (c.limiter === 2) {
      status = 'sacch';
      bottleneck = 2;
      statusText = `糖化限产：糖化缸一天只能过 ${c.sacchCap} kg 糯米；麦芽可配 ${Number.isFinite(c.maltCap) ? c.maltCap.toFixed(0) : '—'} kg 米，熬糖可过 ${Number.isFinite(c.boilCap) ? c.boilCap.toFixed(0) : '—'} kg，收贮可过 ${Number.isFinite(c.finishCap) ? c.finishCap.toFixed(0) : '—'} kg。日产饴糖 ${c.syrupOut.toFixed(1)} kg。`;
      chainNote = '瓶颈在<b>糖化</b>：缸的容量与保温时间定住了一天能过多少米。多一口缸、或提高糖化率（温度/麦芽/时间）都能松开这一环。';
    } else if (c.limiter === 3) {
      status = 'boil';
      bottleneck = 3;
      statusText = `熬糖限产：熬糖锅一天只能出 ${C.capacity.boilKgSyrupPerDay} kg 饴糖，折合 ${Number.isFinite(c.boilCap) ? c.boilCap.toFixed(0) : '—'} kg 米；糖化缸可过 ${c.sacchCap} kg，收贮可过 ${Number.isFinite(c.finishCap) ? c.finishCap.toFixed(0) : '—'} kg。日产饴糖 ${c.syrupOut.toFixed(1)} kg。`;
      chainNote = '瓶颈在<b>熬</b>：糖液过滤出来了，锅却熬不及。加锅、扩大火面，或提高熬糖收率。';
    } else {
      status = 'finish';
      bottleneck = 4;
      statusText = `收贮限产：收贮与拉糖一天只能出 ${C.capacity.finishKgSyrupPerDay} kg 饴糖，折合 ${Number.isFinite(c.finishCap) ? c.finishCap.toFixed(0) : '—'} kg 米；糖化缸可过 ${c.sacchCap} kg，熬糖可过 ${Number.isFinite(c.boilCap) ? c.boilCap.toFixed(0) : '—'} kg。日产饴糖 ${c.syrupOut.toFixed(1)} kg。`;
      chainNote = '瓶颈在<b>饧</b>：熬出来的糖要摊晾、收贮、拉糖。前面够了，最后一段跟不上。';
    }

    return {
      // READOUTS 全部 id
      sacchRate: c.sacchRate,
      sugarYield: c.sugarYield,
      sugarMass: c.sugarMass,
      syrupOut: c.syrupOut,
      riceUsed: c.riceUsed,
      maltPerDay: c.maltPerDay,
      mashTempAct: c.mashTempAct,
      effTemp: c.effTemp,
      enzymeFactor: c.enzymeFactor,
      timeFactor: c.timeFactor,
      brix: c.brix,
      boilYield: c.boilYield,
      whiteness: c.whiteness,
      syrupYield: c.syrupYield,
      ricePerSyrup: c.ricePerSyrup,
      maltCap: Number.isFinite(c.maltCap) ? c.maltCap : 0,
      sacchCap: c.sacchCap,
      boilCap: Number.isFinite(c.boilCap) ? c.boilCap : 0,
      finishCap: Number.isFinite(c.finishCap) ? c.finishCap : 0,
      // 诊断量
      status,
      statusText,
      statusLevel,
      bottleneck,
      chainNote,
      limiter: c.limiter,
      rice: c.rice,
      maltRatio: c.maltRatio,
      mashTemp: c.mashTemp,
      mashHours: c.mashHours,
      boilTemp: c.boilTemp,
      warmOn: c.warmOn,
      maltOn: c.maltOn,
      burn: c.burn,
      concFrac: c.concFrac,
      deltaT: c.deltaT,
      kEff: c.kEff,
      syrupPerRice: c.syrupPerRice,
      caps: c.caps,
      visualPeriod: c.visualPeriod,
      i: 0,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    this.omega = TAU / this._visualPeriod();
    this.theta += this.omega * dt;
    if (this.theta >= TAU) this.theta %= TAU;

    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：让搅拌、蒸汽、滴糖进入节奏；不影响读数。 */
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
