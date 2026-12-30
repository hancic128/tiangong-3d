/**
 * 造白糖仿真
 *
 * 这不是一台机器，而是一条「工艺链」。五环：
 *   甘蔗 → 榨汁 → 熬糖 → 瓦溜 → 糖霜
 *
 * 模型（除注明外均为复原值 E，依据见 data.js 的 CONST 注释）：
 *
 *  1. 榨汁（糖车）
 *     出汁率      η = 0.62 · (1 − 0.45^n)                 n = 压榨次数 1–3
 *     糖车产能    C_press = 900 / n                       kg 甘蔗/日
 *     日榨汁      J = min(甘蔗量, C_press) · η
 *                 → 多轧一遍出汁更多，但一天轧得更少；日榨汁不是单调的。
 *
 *  2. 熬糖（三锅）
 *     火候        F = 火候% / 100                         0–1
 *     熬后浓度    Bx = 0.16 + 0.62 · (1 − e^(−F/0.25))    质量分数
 *     结晶比例    K  = clamp((Bx − 0.56) / (0.74 − 0.56), 0, 1)
 *     焦化        burn = clamp((F − 0.78) / 0.22, 0, 1)^2
 *     熬糖收率    Y_boil = K · (1 − burn)
 *                 → 欠火 Bx 不够，过火 burn 上升；对 F 非单调。
 *
 *  3. 瓦溜（滴漏）
 *     结晶率      f = 1 − e^(−t/8)                        t = 滴漏小时
 *     每批处理    B = 240 kg 蔗汁当量
 *     周期        t + 6 h（含装卸、结定）
 *     日产能      C_drip = B · 24 / (t + 6)               kg 蔗汁/日
 *     日批数      24 / (t + 6)
 *                 → 滴得越久，一批结晶越足；但一天换不了几批。
 *
 *  4. 整链
 *     糖汁进入瓦溜  J_w = min(J, 260, C_drip)
 *     糖汁含糖      S_in = J_w · 0.16
 *     结晶糖        S_cry = S_in · Y_boil · f
 *     脱色率        d = 加黄泥水 ? 0.95·(1 − e^(−2.5·w)) : 0   w = 黄泥水量 0–1
 *     白糖          S_white = S_cry · d
 *     黄糖          S_brown = S_cry − S_white
 *                 → 白糖 = 糖汁含糖 × 熬糖收率 × 瓦溜结晶率 × 脱色率。
 *
 *  5. 石灰
 *     原文「每汁一石，下石灰五合」：1石=100升，5合=0.5升；
 *     按石灰堆密度 0.7 kg/L、蔗汁密度 1.05 kg/L 折算，约 3.3 kg/1000 kg 汁（E）。
 *
 *  6. 演示
 *     theta 驱动糖车长轴、牛担与牛绕圈；omega 只为看得清；所有产量读数仍按
 *     真实公式计算。演示周期随压榨次数略变，不参与读数。
 */
import { CONST } from './data.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export class ZaotangSim {
  constructor(params = {}) {
    this.p = {
      cane: 500,
      passes: 2,
      fire: 70,
      dripHours: 18,
      clay: 1,
      clayAmt: 60,
      ...params,
    };
    this.theta = 0;
    this.omega = 0;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
  }

  set(key, value) { this.p[key] = value; }

  /** 演示周期（s）：只影响动画，不影响产量。 */
  _visualPeriod() {
    const passes = clamp(Math.round(this.p.passes), 1, 3);
    return 8 + 2 * passes;
  }

  _core() {
    const C = CONST;
    const p = this.p;
    const passes = clamp(Math.round(p.passes), 1, 3);
    const cane = Math.max(0, p.cane);

    // ---- 榨汁 ----
    const ext = C.juice.maxFrac * (1 - Math.pow(1 - C.juice.extractPerPass, passes));
    const pressCapCane = C.press.baseCanePerDay / passes;
    const pressCapJuice = pressCapCane * ext;
    const supplyJuice = cane * ext;
    const juiceMade = Math.min(supplyJuice, pressCapJuice);
    const caneProcessed = juiceMade / Math.max(ext, 1e-12);

    // ---- 熬糖 ----
    const fireFrac = clamp(p.fire, 0, 100) / 100;
    const brix = C.boil.brix0
      + (C.boil.brixMax - C.boil.brix0) * (1 - Math.exp(-fireFrac / C.boil.brixTau));
    const crystalFrac = clamp(
      (brix - C.boil.crystalBrixMin) / (C.boil.crystalBrixMax - C.boil.crystalBrixMin),
      0, 1,
    );
    const burn = Math.pow(
      clamp((fireFrac - C.boil.burnStart) / (1 - C.boil.burnStart), 0, 1), 2,
    );
    const boilYield = crystalFrac * (1 - burn);
    const boilCap = C.boil.capJuicePerDay;
    const boilFeed = Math.min(juiceMade, boilCap);

    // ---- 瓦溜 ----
    const dripHours = Math.max(0.1, p.dripHours);
    const batches = 24 / (dripHours + C.drip.handlingHours);
    const dripCap = C.drip.batchJuiceKg * batches;
    const dripFeed = Math.min(boilFeed, dripCap);
    const dripFrac = 1 - Math.exp(-dripHours / C.drip.tauHours);

    // ---- 黄泥水与成品 ----
    const clayOn = !!p.clay && p.clayAmt > 0;
    const clayAmt = clamp(p.clayAmt, 0, 100) / 100;
    const whiteFrac = clayOn
      ? C.clay.decolorMax * (1 - Math.exp(-C.clay.decolorK * clayAmt))
      : 0;
    const sugarIn = dripFeed * C.juice.sugarFrac;
    const crystalSugar = sugarIn * boilYield * dripFrac;
    const whiteSugar = crystalSugar * whiteFrac;
    const brownSugar = crystalSugar - whiteSugar;
    const sugarYield = cane > 0 ? whiteSugar / cane : 0;
    const canePerSugar = whiteSugar > 0 ? cane / whiteSugar : 0;
    const limePerDay = boilFeed * C.lime.kgPerKgJuice;

    return {
      C, p, passes, cane, ext, pressCapCane, pressCapJuice, supplyJuice,
      juiceMade, caneProcessed,
      fireFrac, brix, crystalFrac, burn, boilYield, boilCap, boilFeed,
      dripHours, batches, dripCap, dripFeed, dripFrac,
      clayOn, clayAmt, whiteFrac, sugarIn, crystalSugar, whiteSugar,
      brownSugar, sugarYield, canePerSugar, limePerDay,
      visualPeriod: this._visualPeriod(),
    };
  }

  derive() {
    const c = this._core();
    const { C, p } = c;

    // 四个容量（除糖霜成品外）都折成“kg 蔗汁/日”，便于比较瓶颈。
    const candidates = [
      { i: 0, key: 'cane', name: '甘蔗', cap: c.supplyJuice },
      { i: 1, key: 'press', name: '榨汁', cap: c.pressCapJuice },
      { i: 2, key: 'boil', name: '熬糖', cap: c.boilCap },
      { i: 3, key: 'drip', name: '瓦溜', cap: c.dripCap },
    ];
    let lim = candidates[0];
    for (const x of candidates) if (x.cap < lim.cap) lim = x;
    const capacityBottleneck = lim.i;

    let status = lim.key;
    let statusLevel = 'ok';
    let bottleneck = capacityBottleneck;
    let statusText = '';
    let chainNote = '';

    const badFire = c.boilYield < C.boil.warnYield;
    const underFire = badFire && c.fireFrac < C.boil.fireOptimum;
    const overFire = badFire && c.fireFrac > C.boil.fireOptimum;
    const noClay = !c.clayOn;
    const weakClay = c.clayOn && c.whiteFrac < C.clay.warnDecolor;
    const shortDrip = c.dripFrac < C.drip.warnFrac;

    if (c.cane <= 1e-9) {
      status = 'empty';
      statusLevel = 'idle';
      bottleneck = 0;
      statusText = '没有甘蔗：整条链停住。';
      chainNote = '瓶颈在<b>甘蔗</b>：原料是这条链的起点，没有蔗就没有汁。';
    } else if (underFire) {
      status = 'underfire';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `欠火：糖汁只熬到 ${(c.brix * 100).toFixed(1)} °Bx，熬糖收率 ${(c.boilYield * 100).toFixed(1)}%；糖还没熬透，日得白糖 ${c.whiteSugar.toFixed(1)} kg。`;
      chainNote = '瓶颈在<b>熬糖</b>：火候不够，糖汁太稀，结晶比例低。把火候往 70% 附近调。原文：「若火力少束薪，其糖即成顽糖。」';
    } else if (overFire) {
      status = 'overfire';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `过火：焦化损失约 ${(c.burn * 100).toFixed(0)}%，熬糖收率只有 ${(c.boilYield * 100).toFixed(1)}%；日得白糖 ${c.whiteSugar.toFixed(1)} kg。`;
      chainNote = '瓶颈在<b>熬糖</b>：火候过高，糖被烧焦，收率反降。原文：「看水花为火色」——火候要停在窗口里，不是越大越好。';
    } else if (noClay) {
      status = 'nocl';
      statusLevel = 'warn';
      bottleneck = 4;
      statusText = `没加黄泥水：瓦溜里只出黄糖约 ${c.brownSugar.toFixed(1)} kg，白糖为 0${c.crystalSugar > 1e-9 ? `（结晶糖仍有 ${c.crystalSugar.toFixed(1)} kg）` : ''}。`;
      chainNote = '瓶颈在<b>糖霜</b>：没有黄泥水，色素不带走，溜内只能得黄糖/红糖。把「黄泥水」打开再看。';
    } else if (weakClay) {
      status = 'weakclay';
      statusLevel = 'warn';
      bottleneck = 4;
      statusText = `黄泥水太少：脱色率只有 ${(c.whiteFrac * 100).toFixed(0)}%，日得白糖 ${c.whiteSugar.toFixed(1)} kg。`;
      chainNote = '瓶颈在<b>糖霜</b>：黄泥水量不足，脱色不充分，白霜和下层黄褐拉不开差距。';
    } else if (shortDrip) {
      status = 'shortdrip';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `滴漏太短：只结晶 ${(c.dripFrac * 100).toFixed(0)}%，日得白糖 ${c.whiteSugar.toFixed(1)} kg；瓦溜一天可换 ${c.batches.toFixed(2)} 批，但黑沙还没结定。`;
      chainNote = '瓶颈在<b>瓦溜</b>：滴漏时间不够，结晶率低。原文：「待黑沙结定，然后去孔中塞草。」';
    } else if (lim.key === 'cane') {
      status = 'cane';
      statusLevel = 'ok';
      statusText = `甘蔗限产：日供 ${c.cane.toFixed(0)} kg 甘蔗，出汁 ${c.juiceMade.toFixed(1)} kg；糖车可处理 ${c.pressCapCane.toFixed(0)} kg，三锅可煮 ${c.boilCap.toFixed(0)} kg，瓦溜可滴 ${c.dripCap.toFixed(0)} kg。日得白糖 ${c.whiteSugar.toFixed(1)} kg。`;
      chainNote = '瓶颈在<b>甘蔗</b>：不是糖车慢，是前面没料。可以增加日供甘蔗。';
    } else if (lim.key === 'press') {
      status = 'press';
      statusLevel = 'ok';
      statusText = `榨汁限产：${c.passes} 次压榨的糖车一天只处理 ${c.pressCapCane.toFixed(0)} kg 甘蔗，出汁 ${c.juiceMade.toFixed(1)} kg；三锅可煮 ${c.boilCap.toFixed(0)} kg，瓦溜可滴 ${c.dripCap.toFixed(0)} kg。日得白糖 ${c.whiteSugar.toFixed(1)} kg。`;
      chainNote = '瓶颈在<b>榨汁</b>：压榨次数越多出汁率越高，但糖车一天处理甘蔗越少。要增产，先看是加牛力/糖车，还是减少压榨次数。';
    } else if (lim.key === 'boil') {
      status = 'boil';
      statusLevel = 'ok';
      statusText = `熬糖限产：三锅一天只能煮 ${c.boilCap.toFixed(0)} kg 汁；糖车可出 ${c.juiceMade.toFixed(1)} kg，瓦溜可滴 ${c.dripCap.toFixed(0)} kg。日得白糖 ${c.whiteSugar.toFixed(1)} kg。`;
      chainNote = '瓶颈在<b>熬糖</b>：三锅一天煮不了更多汁。要增产，加锅、并锅，或改善火候。';
    } else {
      status = 'drip';
      statusLevel = 'ok';
      statusText = `瓦溜限产：滴漏 ${c.dripHours.toFixed(0)} h + 处理 ${C.drip.handlingHours} h，一天 ${c.batches.toFixed(2)} 批，每批 ${C.drip.batchJuiceKg} kg 汁，共 ${c.dripCap.toFixed(0)} kg；三锅可煮 ${c.boilCap.toFixed(0)} kg。日得白糖 ${c.whiteSugar.toFixed(1)} kg。`;
      chainNote = '瓶颈在<b>瓦溜</b>：滴漏时间越长，一批结晶越足，但一天换不了几批。要增产，增加瓦溜数量或找更短的滴漏时间。';
    }

    return {
      // READOUTS 全部 id
      juiceRate: c.ext,
      juicePerDay: c.juiceMade,
      sugarIn: c.sugarIn,
      brix: c.brix,
      boilYield: c.boilYield,
      crystalRate: c.dripFrac,
      decolorRate: c.whiteFrac,
      crystalSugar: c.crystalSugar,
      whiteSugar: c.whiteSugar,
      sugarYield: c.sugarYield,
      canePerSugar: c.canePerSugar,
      pressCap: c.pressCapCane,
      boilCap: c.boilCap,
      dripCap: c.dripCap,
      limePerDay: c.limePerDay,
      // 诊断量
      brownSugar: c.brownSugar,
      caneProcessed: c.caneProcessed,
      ext: c.ext,
      pressCapCane: c.pressCapCane,
      pressCapJuice: c.pressCapJuice,
      boilFeed: c.boilFeed,
      dripFeed: c.dripFeed,
      batches: c.batches,
      brixFrac: c.brix,
      crystalFrac: c.crystalFrac,
      burn: c.burn,
      whiteFrac: c.whiteFrac,
      limeRatio: C.lime.kgPerKgJuice,
      capacityBottleneck,
      visualPeriod: c.visualPeriod,
      passes: c.passes,
      status,
      statusText,
      statusLevel,
      bottleneck,
      chainNote,
      i: 0,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    const period = this._visualPeriod();
    this.omega = TAU / period;
    this.theta += this.omega * dt;
    if (this.theta >= TAU) this.theta %= TAU;
    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：让牛和糖车先转起来，首屏就有动作。 */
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
