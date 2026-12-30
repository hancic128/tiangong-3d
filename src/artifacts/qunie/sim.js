/**
 * 曲糵仿真
 *
 * 这不是一台机器，而是一条「制曲」工艺链。五环：
 *   麦米 → 踏曲 → 发酵（上架） → 凉风（吹变） → 酒曲（成曲）
 *
 * 模型（除注明外均为本项目复原值 E，依据见 data.js 的 CONST 注释）：
 *
 *  1. 温度窗口（非单调）
 *     实温      T_eff = T + (吹变 ? 0 : 4)      ← 闷曲时曲房升温
 *     温度活性  a_T = exp(−((T_eff − 30)/σ)^2)   σ = 8（低温侧）/ 7（高温侧）
 *     烧曲伤害  b_T = clamp((T_eff − 40)/(47 − 40), 0, 1)
 *     热品质    q_T = a_T · (1 − 0.9·b_T)
 *     → 温度太低，a_T→0（不发）；太高，b_T→1（烧曲）；中间有一个峰。
 *
 *  2. 时间窗口（非单调）
 *     最佳天数  t_opt = 加曲种 ? 7 : 9          （丹曲「七日之中」；无曲种则更慢）
 *     时间因子  a_t = (t/t_opt)^2 · e^{2(1 − t/t_opt)}
 *     → 太短曲未熟，太长老化；糖化力与出曲率都随它先升后降。
 *
 *  3. 通风与曲种
 *     通风品质  q_w = 吹变 ? 1 : 0.62
 *     曲种效力  q_s = 加曲种 ? 1 : 0.80
 *     品质      Q   = clamp(q_T · a_t · q_w · q_s, 0, 1)
 *     出曲率    Y   = 0.75 · Q                 （绝干曲料 → 成曲的质量收率）
 *     糖化力    S   = 1100 · Q  U/g
 *
 *  4. 产能链
 *     曲房产能  C_room = 560 kg / t
 *     凉风产能  C_wind = 吹变 ? 140 : 52 kg/日
 *     日用曲料  G = min(投料, 踏曲, 曲房, 凉风, 收贮)
 *     日产成曲  N = G · Y
 *     → 「日产 = min(各环产能) × 出曲率」，瓶颈环由 min 决定。
 *
 *  5. 演示
 *     theta 驱动翻曲耙在篾盘里来回翻拌；time 驱动蒸汽、气流与曲尘。
 *     所有产量、品质读数都按真实参数计算，动画只做节奏示意。
 */
import { CONST } from './data.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export class QunieSim {
  constructor(params = {}) {
    this.p = {
      temp: 30,
      days: 7,
      feed: 90,
      wind: 1,
      seed: 1,
      ...params,
    };
    this.theta = 0;
    this.omega = 0;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
  }

  set(key, value) { this.p[key] = value; }

  /** 翻曲演示周期（s）。只为让翻拌看得清，不影响读数。 */
  _visualPeriod() {
    return CONST.visual.period;
  }

  _core() {
    const C = CONST;
    const p = this.p;

    const temp = Number(p.temp);
    const days = Math.max(1e-6, Number(p.days));
    const feed = Math.max(0, Number(p.feed));
    const windOn = !!p.wind;
    const seedOn = !!p.seed;

    // ---- 温度窗口 ----
    const effTemp = temp + (windOn ? 0 : C.temp.stuffyRiseC);
    const deltaT = effTemp - C.temp.optC;
    const sigma = deltaT < 0 ? C.temp.sigmaLowC : C.temp.sigmaHighC;
    const tempActivity = Math.exp(-Math.pow(deltaT / sigma, 2));
    const burn = clamp(
      (effTemp - C.temp.burnC) / (C.temp.burnFullC - C.temp.burnC),
      0, 1,
    );
    const thermal = tempActivity * (1 - C.temp.burnLoss * burn);

    // ---- 时间窗口 ----
    const tOpt = seedOn ? C.time.optSeedDays : C.time.optNoSeedDays;
    const ratio = days / tOpt;
    const timeFactor = Math.pow(ratio, C.time.shape) *
      Math.exp(C.time.shape * (1 - ratio));

    // ---- 通风 / 曲种 ----
    const windQuality = windOn ? 1 : C.wind.offQuality;
    const seedQuality = seedOn ? 1 : C.seed.offQuality;

    // ---- 品质 / 出曲率 / 糖化力 ----
    const quality = clamp(thermal * timeFactor * windQuality * seedQuality, 0, 1);
    const yieldRate = C.yieldMax * quality;
    const saccharification = C.sacchMax * quality;

    // ---- 产能链 ----
    const turnCap = C.capacity.turnKgPerDay;
    const roomCap = C.capacity.roomBatchKg / days;
    const windCap = windOn ? C.capacity.windOnKgPerDay : C.capacity.windOffKgPerDay;
    const finishCap = C.capacity.finishKgPerDay;

    const caps = [feed, turnCap, roomCap, windCap, finishCap];
    let limiter = 0;
    for (let i = 1; i < caps.length; i++) if (caps[i] < caps[limiter]) limiter = i;
    const gross = caps[limiter];

    const outputPerDay = gross * yieldRate;
    const batchKg = gross * days;
    const rawPerKg = outputPerDay > 0 ? gross / outputPerDay : 0;
    const blocksPerDay = outputPerDay / C.qu.blockMassKg;

    return {
      C, p, temp, days, feed, windOn, seedOn,
      effTemp, deltaT, tempActivity, burn, thermal,
      tOpt, ratio, timeFactor,
      windQuality, seedQuality,
      quality, yieldRate, saccharification,
      caps, limiter, gross,
      turnCap, roomCap, windCap, finishCap,
      outputPerDay, batchKg, rawPerKg, blocksPerDay,
    };
  }

  derive() {
    const c = this._core();
    const {
      C, p, temp, days, feed, windOn, seedOn,
      effTemp, tempActivity, burn, thermal,
      tOpt, ratio, timeFactor,
      windQuality, seedQuality, quality, yieldRate, saccharification,
      limiter, gross, outputPerDay, batchKg, rawPerKg, blocksPerDay,
      roomCap, windCap,
    } = c;

    const limNames = ['麦米', '踏曲', '发酵', '凉风', '酒曲'];
    const weak = C.qualityWeakBelow;

    let status = 'ok';
    let statusLevel = 'ok';
    let bottleneck = limiter;
    let statusText = '';
    let chainNote = '';

    const burnHit = effTemp >= C.temp.burnC || burn > 0;
    const hotHit = !burnHit && effTemp >= C.temp.burnC - C.temp.hotMarginC;
    const coldHit = effTemp < C.temp.lowC ||
      tempActivity < C.temp.coldActivity;

    if (feed <= 1e-6) {
      status = 'empty';
      statusLevel = 'idle';
      bottleneck = 0;
      statusText = '无料：日投曲料为 0。没有麦米，后面的踏曲、上架、凉风都无从谈起。';
      chainNote = '瓶颈在<b>麦米</b>：先把曲料投进去。';
    } else if (burnHit) {
      status = 'burn';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `烧曲：曲房实温 ${effTemp.toFixed(1)}°C（设定 ${temp.toFixed(0)}°C${windOn ? '' : '，闷曲又升了 ' + C.temp.stuffyRiseC + '°C'}），` +
        `温度活性只剩 ${(tempActivity * 100).toFixed(1)}%，热品质 ${(thermal * 100).toFixed(0)}%。` +
        `菌被热死，出曲率掉到 ${(yieldRate * 100).toFixed(1)}%。`;
      chainNote = '瓶颈在<b>发酵</b>：超过烧曲温度，微生物被杀死。降温、通风、摊薄，是唯一办法。原文：「登架乘风……后此风力为政，水火无功。」';
    } else if (hotHit) {
      status = 'hot';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `逼近烧曲：曲房实温 ${effTemp.toFixed(1)}°C，温度活性 ${(tempActivity * 100).toFixed(0)}%。` +
        '再升几度，就要变成烧曲；把温度拉回 25–35°C。';
      chainNote = '瓶颈在<b>发酵</b>：温度偏高，曲质已经在往下走。注意「凉风」不是装饰，它能把曲房温度压下去。';
    } else if (coldHit) {
      status = 'cold';
      statusLevel = tempActivity < C.temp.idleActivity ? 'idle' : 'warn';
      bottleneck = 2;
      statusText = `不发：曲房实温 ${effTemp.toFixed(1)}°C，温度活性只有 ${(tempActivity * 100).toFixed(1)}%，` +
        '霉菌几乎不活动，曲料发不起来。把温度升到约 25–35°C。';
      chainNote = '瓶颈在<b>发酵</b>：温度太低，微生物不活跃（「不发」）。温度窗口不是越冷越好——但也不能高到「烧曲」。';
    } else if (ratio > C.time.oldRatio) {
      status = 'old';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `过老：上架 ${days.toFixed(1)} 天，超过最佳（约 ${tOpt} 天）太多；时间窗口 ${(timeFactor * 100).toFixed(0)}%，` +
        `曲房周转也慢，出曲率 ${(yieldRate * 100).toFixed(1)}%。`;
      chainNote = '瓶颈在<b>发酵</b>：不是越久越好。曲长老化、糖化力下落，曲房产能也被周期拖低。';
    } else if (timeFactor < C.time.youngBelow) {
      status = 'young';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `曲未熟：上架 ${days.toFixed(1)} 天，最佳约 ${tOpt} 天，时间窗口只有 ${(timeFactor * 100).toFixed(0)}%；` +
        '菌丝还没长成（原文「生黄未足」），糖化力和出曲率都低。';
      chainNote = '瓶颈在<b>发酵</b>：时间不够，曲还嫩。原文：「生黄未足，视候不勤……动辄败人石米。」';
    } else if (!windOn) {
      status = 'stuffy';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `闷曲：风帘关，曲房实温 ${effTemp.toFixed(1)}°C（比设定高 ${C.temp.stuffyRiseC}°C），湿气散不出去；` +
        `通风品质 ${(windQuality * 100).toFixed(0)}%，品质 ${(quality * 100).toFixed(0)}%，凉风产能降到 ${windCap.toFixed(0)} kg/日。`;
      chainNote = '瓶颈在<b>凉风</b>：把风关掉，热与湿都留在屋里，长杂菌、发酸。原文：「登架乘风。后此风力为政，水火无功。」';
    } else if (quality < weak) {
      status = 'weak';
      statusLevel = 'warn';
      bottleneck = 2;
      const factors = [
        { name: '温度', v: tempActivity },
        { name: '时间', v: timeFactor },
        { name: '通风', v: windQuality },
        { name: '曲种', v: seedQuality },
      ];
      const worst = factors.reduce((a, b) => (b.v < a.v ? b : a));
      statusText = `曲质偏弱：品质 ${(quality * 100).toFixed(0)}%（温度活性 ${(tempActivity * 100).toFixed(0)}%，` +
        `时间窗口 ${(timeFactor * 100).toFixed(0)}%，通风 ${(windQuality * 100).toFixed(0)}%，曲种 ${(seedQuality * 100).toFixed(0)}%）；` +
        `最短的一块是${worst.name}。`;
      chainNote = `瓶颈在<b>发酵</b>：${worst.name === '曲种' ? '没加老曲，接种慢——原文说「必用已成麹、酒糟为媒合」。' : worst.name === '时间' ? `上架天数不在 ${tOpt} 天附近。` : worst.name === '温度' ? '温度不在 25–35°C 的最佳带里。' : '通风还要再开。'}`;
    } else {
      const lim = limiter;
      bottleneck = lim;
      if (lim === 0) {
        status = 'feed';
        statusText = `原料限产：日投曲料 ${feed.toFixed(0)} kg，实投 ${gross.toFixed(0)} kg；` +
          `曲房产能 ${roomCap.toFixed(0)} kg/日，踏曲 ${c.turnCap.toFixed(0)} kg/日，凉风 ${windCap.toFixed(0)} kg/日。` +
          `成曲 ${outputPerDay.toFixed(1)} kg/日，出曲率 ${(yieldRate * 100).toFixed(1)}%。`;
        chainNote = '瓶颈在<b>麦米</b>：不是后面手慢，是前面没料。加投料，或把周期/风量调顺。';
      } else if (lim === 1) {
        status = 'turn';
        statusText = `踏曲限产：一天踏曲 ${c.turnCap.toFixed(0)} kg 是短板；曲房、凉风、收贮都还有余量。` +
          `成曲 ${outputPerDay.toFixed(1)} kg/日，出曲率 ${(yieldRate * 100).toFixed(1)}%。`;
        chainNote = '瓶颈在<b>踏曲</b>：曲料压成饼、打成块，是力气活。加人或延长踏曲工时。';
      } else if (lim === 2) {
        status = 'room';
        statusText = `发酵限产：曲房一次容 ${C.capacity.roomBatchKg} kg、${days.toFixed(1)} 天一转，摊到每天 ${roomCap.toFixed(1)} kg；` +
          `日投 ${feed.toFixed(0)} kg，成曲 ${outputPerDay.toFixed(1)} kg/日，出曲率 ${(yieldRate * 100).toFixed(1)}%。`;
        chainNote = '瓶颈在<b>发酵</b>：曲房的大小与周期定住了每天能过多少料。缩短周期能提高周转，但太短曲会嫩（见时间窗口）。';
      } else if (lim === 3) {
        status = 'wind';
        statusText = `凉风限产：吹变产能 ${windCap.toFixed(0)} kg/日 是短板；曲房 ${roomCap.toFixed(1)} kg/日、收贮 ${c.finishCap.toFixed(0)} kg/日。` +
          `成曲 ${outputPerDay.toFixed(1)} kg/日。`;
        chainNote = '瓶颈在<b>凉风</b>：曲盘架得不够、风不够。吹变不只是品质，也决定一天能晾多少。';
      } else {
        status = 'finish';
        statusText = `收贮限产：晾收与堆存能力 ${c.finishCap.toFixed(0)} kg/日 是短板；` +
          `曲房 ${roomCap.toFixed(1)} kg/日，凉风 ${windCap.toFixed(0)} kg/日。成曲 ${outputPerDay.toFixed(1)} kg/日。`;
        chainNote = '瓶颈在<b>酒曲</b>：成曲要晒、要收、要堆。前面都够了，收贮跟不上。';
      }
    }

    return {
      // READOUTS 的全部 id
      quality,
      yieldRate,
      outputPerDay,
      saccharification,
      effTemp,
      tempActivity,
      timeWindow: timeFactor,
      windQuality,
      seedQuality,
      feedUsed: gross,
      rawPerKg,
      blocksPerDay,
      roomCap,
      windCap,
      batchKg,
      // 诊断量
      status,
      statusText,
      statusLevel,
      bottleneck,
      chainNote,
      limiter,
      limName: limNames[limiter],
      temp,
      days,
      feed,
      windOn,
      seedOn,
      tOpt,
      ratio,
      timeFactor,
      burn,
      thermal,
      turnCap: c.turnCap,
      finishCap: c.finishCap,
      gross,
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

  /** 预热：让蒸汽/气流/翻曲耙进入稳定节奏，不影响读数。 */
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
