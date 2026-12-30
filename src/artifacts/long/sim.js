/**
 * 砻（稻谷脱壳）仿真
 *
 * 史料只给了工序位置、木砻 / 土砻的形制、寿命、容量与干湿经验（见 data.js 的
 * PASSAGE 与 HISTORICAL）。以下转速、间隙、脱壳率、碎米率、产量等全部是
 * E 级复原，不是《天工开物》原载数字。
 *
 * 模型：
 *
 *  1. 咬合（齿能不能抓住谷）
 *     齿间间隙 g、谷粒宽度 w。用「咬合度」
 *       c = clamp((w − g) / w, 0, 1)                          [-]
 *     c = 0 表示齿面碰不到谷；c 越大，齿咬得越紧。
 *
 *  2. 脱壳（一次通过两扇齿面）
 *     转速低、齿缝大、谷粒窄、含水高，都更难脱壳。用
 *       drive = (rpm / rpmRef)^rpmExp · (c / cRef) · m_hull
 *       H = 1 − exp(−drive)                                   [-]
 *     H 随转速、咬合度单调上升，但存在明显的饱和。
 *
 *  3. 碎米（压得太紧、转得太快、太干或太潮）
 *       bGap = clamp((c − gapStart) / gapSpan, 0, 1)^gapExp
 *       bRpm = (rpm/rpmBreak)^n / (1 + (rpm/rpmBreak)^n)      （Hill）
 *       bBase = bGap + (1 − bGap)·bRpm
 *       B = clamp((bBase·m_break + extra) · (1 − exp(−rpm/motionRpm)), 0, max)
 *                                                              [-]
 *     木砻：谷越干（越「燥」）越易碎；不很燥的谷不易碎。
 *     土砻：谷稍滋湿就越易碎；同时更怕湿、寿命只有木砻的十分之一。
 *
 *  4. 产量与物料衡算
 *     cap = kWood · rpm · (土砻 ? 2 : 1)                     [kg/h]
 *     throughput = min(feed, cap)                            [kg/h]
 *     谷壳质量分数 huskFrac = 0.20（E）。
 *       brownRice = throughput · H · (1 − huskFrac)
 *       husks     = throughput · H · huskFrac
 *       return    = throughput · (1 − H)     （筛后回砻）
 *     整米率（以进入的谷计） = H · (1 − B)。
 *
 *  5. 日产量与寿命
 *     dayHours = 8（E，教学口径），日砻谷量 = throughput · 8。
 *     砻寿取原文：木砻「二千余石」、土砻「二百石」（A）；
 *     换砻周期 = 砻寿(石) · kgPerShi / 日砻谷量（E，kgPerShi = 60 为教学换算）。
 *
 *  6. 状态
 *     statusLevel 只取 'ok' | 'warn' | 'idle'。
 *     bottleneck 为 CHAIN = ['谷', '砻', '糙米', '米'] 的下标，或 -1。
 */
import { CONST } from './data.js';

const EPS = 1e-9;
const TAU = Math.PI * 2;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Hill 函数 x^n / (1 + x^n)。 */
function hill(x, n) {
  if (!(x > 0)) return 0;
  const y = Math.pow(x, n);
  return y / (1 + y);
}

/** 咬合度 c = clamp((w − g) / w, 0, 1)。w、g 同单位。 */
export function contactFraction(size, gap) {
  if (!(size > EPS)) return 0;
  return clamp((size - gap) / size, 0, 1);
}

/** 给定参数的一次通过脱壳率（E）。 */
export function hullFraction({ rpm, gap, moisture, size }) {
  const C = CONST;
  const rpmV = Math.max(0, Number(rpm) || 0);
  const contact = contactFraction(Number(size) || 0, Math.max(0, Number(gap) || 0));
  const m = Number(moisture) || 0;
  const hullMoist = clamp(
    1 - C.hull.moistK * (m - C.grain.moistureRef),
    C.hull.moistMin,
    C.hull.moistMax,
  );
  const drive = Math.pow(rpmV / C.hull.rpmRef, C.hull.rpmExp)
    * (contact / C.hull.contactRef) * hullMoist;
  return drive > 0 ? 1 - Math.exp(-drive) : 0;
}

/**
 * 给定参数的一次通过碎米率（E）。earthen 为 0 / 1。
 * 木砻：干谷易碎；土砻：湿谷易碎。
 */
export function breakageFraction({ rpm, gap, moisture, size, earthen = 0 }) {
  const C = CONST;
  const rpmV = Math.max(0, Number(rpm) || 0);
  const contact = contactFraction(Number(size) || 0, Math.max(0, Number(gap) || 0));
  const m = Number(moisture) || 0;

  const bGap = Math.pow(
    clamp((contact - C.breakage.gapStart) / C.breakage.gapSpan, 0, 1),
    C.breakage.gapExp,
  );
  const bRpm = hill(rpmV / C.breakage.rpmBreak, C.breakage.rpmExp);
  const bBase = bGap + (1 - bGap) * bRpm;

  let moistFactor;
  let extra;
  if (earthen) {
    moistFactor = clamp(
      C.breakage.earthBase + C.breakage.earthMoistK * (m - C.grain.moistureRef),
      0.5, 1.6,
    );
    extra = C.breakage.earthWetAmp
      * clamp((m - C.breakage.earthWetStart) / C.breakage.earthWetSpan, 0, 1);
  } else {
    moistFactor = clamp(
      1 + C.breakage.woodMoistK * (C.grain.moistureRef - m),
      0.7, 1.4,
    );
    extra = C.breakage.woodDryAmp
      * clamp((C.breakage.woodDryStart - m) / C.breakage.woodDrySpan, 0, 1);
  }

  const motion = 1 - Math.exp(-rpmV / C.breakage.motionRpm);
  return clamp((bBase * moistFactor + extra) * motion, 0, C.breakage.max);
}

export class LongSim {
  constructor(params = {}) {
    this.p = {
      rpm: 60,
      gap: 1.1,
      moisture: 14,
      size: 2.9,
      feed: 120,
      earthen: 0,
      ...params,
    };
    this.theta = 0;        // 上扇转角 rad
    this.omega = 0;        // 上扇角速度 rad/s
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
  }

  set(key, value) { this.p[key] = value; }

  /** 把参数规整到有物理意义的区间，并一次性算出全部量。 */
  _core() {
    const C = CONST;
    const p = this.p;
    const rpm = Math.max(0, Number(p.rpm) || 0);
    const gap = Math.max(0, Number(p.gap) || 0);
    const moisture = clamp(Number(p.moisture) || 0, 0, 60);
    const size = Math.max(0.5, Number(p.size) || 0);
    const feed = Math.max(0, Number(p.feed) || 0);
    const earthen = p.earthen ? 1 : 0;

    const contact = contactFraction(size, gap);
    const hullMoist = clamp(
      1 - C.hull.moistK * (moisture - C.grain.moistureRef),
      C.hull.moistMin,
      C.hull.moistMax,
    );
    const drive = Math.pow(rpm / C.hull.rpmRef, C.hull.rpmExp)
      * (contact / C.hull.contactRef) * hullMoist;
    const hulling = drive > 0 ? 1 - Math.exp(-drive) : 0;

    const bGap = Math.pow(
      clamp((contact - C.breakage.gapStart) / C.breakage.gapSpan, 0, 1),
      C.breakage.gapExp,
    );
    const bRpm = hill(rpm / C.breakage.rpmBreak, C.breakage.rpmExp);
    const bBase = bGap + (1 - bGap) * bRpm;

    let moistFactor;
    let extraBreak;
    if (earthen) {
      moistFactor = clamp(
        C.breakage.earthBase + C.breakage.earthMoistK * (moisture - C.grain.moistureRef),
        0.5, 1.6,
      );
      extraBreak = C.breakage.earthWetAmp
        * clamp((moisture - C.breakage.earthWetStart) / C.breakage.earthWetSpan, 0, 1);
    } else {
      moistFactor = clamp(
        1 + C.breakage.woodMoistK * (C.grain.moistureRef - moisture),
        0.7, 1.4,
      );
      extraBreak = C.breakage.woodDryAmp
        * clamp((C.breakage.woodDryStart - moisture) / C.breakage.woodDrySpan, 0, 1);
    }
    const motion = 1 - Math.exp(-rpm / C.breakage.motionRpm);
    const broken = clamp((bBase * moistFactor + extraBreak) * motion, 0, C.breakage.max);

    const typeCap = earthen ? C.capacity.earthMultiplier : 1;
    const capacity = C.capacity.kWood * rpm * typeCap;
    const throughput = rpm > EPS ? Math.min(feed, capacity) : 0;

    return {
      C, p, rpm, gap, moisture, size, feed, earthen,
      contact, hullMoist, drive, hulling,
      bGap, bRpm, bBase, moistFactor, extraBreak, motion, broken,
      capacity, throughput, typeCap,
    };
  }

  derive() {
    const c = this._core();
    const { C, rpm, gap, moisture, size, feed, earthen, hulling, broken } = c;

    const huskFrac = C.grain.huskFrac;
    const hulledPaddy = c.throughput * hulling;
    const brownRice = hulledPaddy * (1 - huskFrac);
    const husks = hulledPaddy * huskFrac;
    const paddyReturn = c.throughput * (1 - hulling);
    const wholeRice = brownRice * (1 - broken);
    const brokenRice = brownRice * broken;
    const whole = hulling * (1 - broken);
    const returnRate = 1 - hulling;

    const dayPaddy = c.throughput * C.schedule.dayHours;
    const dayRice = brownRice * C.schedule.dayHours;
    const dayHusk = husks * C.schedule.dayHours;

    const lifeShi = earthen ? C.life.earthShi : C.life.woodShi;
    const lifeDays = dayPaddy > EPS
      ? (lifeShi * C.schedule.kgPerShi) / dayPaddy
      : 0;
    const labor = earthen ? C.labor.earth : C.labor.wood;

    let status, statusText, statusLevel = 'ok', bottleneck = -1, chainNote;

    if (rpm <= 1e-6) {
      status = 'stop'; statusLevel = 'idle'; bottleneck = 1;
      statusText = '砻停着：上扇不转，谷只堆在受谷口。';
      chainNote = '瓶颈在<b>砻</b>：上扇停着，谷没有经过齿面。';
    } else if (feed <= 1e-6) {
      status = 'nofeed'; statusLevel = 'idle'; bottleneck = 0;
      statusText = '谷堆见底：没有谷可入砻。';
      chainNote = '瓶颈在<b>谷</b>：没有谷可砻。';
    } else if (earthen && moisture >= C.thresholds.earthWetWarn) {
      status = 'wet'; statusLevel = 'warn'; bottleneck = 1;
      statusText = `土砻返潮：含水率 ${moisture.toFixed(1)}%，谷稍滋湿，竹齿一咬就碎断（碎米率 ${(broken * 100).toFixed(0)}%）。`;
      chainNote = '瓶颈在<b>砻</b>：土砻怕潮，湿谷进来先碎的是米。';
    } else if (hulling < C.thresholds.weakHull) {
      status = 'weak'; statusLevel = 'warn'; bottleneck = 1;
      statusText = `脱不净：脱壳率 ${(hulling * 100).toFixed(0)}%，转速 ${rpm.toFixed(0)} 转/分、齿隙 ${gap.toFixed(2)} mm，齿没把谷壳搓开。`;
      chainNote = '瓶颈在<b>砻</b>：齿缝没把谷壳搓开，筛后还要回砻。';
    } else if (feed > c.capacity + 1e-6) {
      status = 'overload'; statusLevel = 'warn'; bottleneck = 1;
      statusText = `喂得太快：进料 ${feed.toFixed(0)} kg/h，当前转速的砻谷上限只有 ${c.capacity.toFixed(0)} kg/h。`;
      chainNote = '瓶颈在<b>砻</b>：推得慢、喂得快，谷在受谷口堆积。';
    } else if (broken > C.thresholds.overBroken) {
      status = 'broken'; statusLevel = 'warn'; bottleneck = 2;
      statusText = `碎米偏多：碎米率 ${(broken * 100).toFixed(1)}%（齿隙 ${gap.toFixed(2)} mm，转速 ${rpm.toFixed(0)} 转/分）。`;
      chainNote = '瓶颈在<b>糙米</b>：齿压得太紧或转得太快，米粒被挤碎。';
    } else {
      status = 'ok';
      statusText = `砻磨正常：脱壳率 ${(hulling * 100).toFixed(0)}%，碎米率 ${(broken * 100).toFixed(1)}%，日砻谷 ${dayPaddy.toFixed(0)} kg。`;
      chainNote = '谷 → 砻（上下两扇齿面）→ 糙米 → 米：砻只脱壳，去膜还要靠舂或碾。';
    }

    return {
      // READOUTS 的全部 id
      rpm,
      hulling,
      broken,
      whole,
      returnRate,
      throughput: c.throughput,
      capacity: c.capacity,
      dayPaddy,
      dayRice,
      dayHusk,
      lifeShi,
      lifeDays,
      labor,
      // 诊断量
      gap, moisture, size, feed, earthen,
      contact: c.contact,
      hullMoist: c.hullMoist,
      drive: c.drive,
      bGap: c.bGap,
      bRpm: c.bRpm,
      bBase: c.bBase,
      moistFactor: c.moistFactor,
      extraBreak: c.extraBreak,
      motion: c.motion,
      huskFrac,
      hulledPaddy,
      brownRice,
      husks,
      paddyReturn,
      wholeRice,
      brokenRice,
      // 外壳契约
      status, statusText, statusLevel, bottleneck, chainNote,
    };
  }

  /** 推进一个时间步；theta 驱动上扇旋转，derive() 按参数给稳态。 */
  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    const target = (Math.max(0, Number(this.p.rpm) || 0) * TAU) / 60;
    const tau = 0.5;
    const k = 1 - Math.exp(-dt / tau);
    this.omega += (target - this.omega) * k;
    if (this.omega < 1e-9) this.omega = 0;
    this.theta += this.omega * dt;
    if (this.theta >= TAU) this.theta %= TAU;
    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：把上扇带到当前转速，打开页面就在转。 */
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
