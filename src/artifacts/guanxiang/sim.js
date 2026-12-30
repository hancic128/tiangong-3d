/**
 * 《观象》缺卷 —— 仿真
 *
 * 这不是宋应星《观象》卷的复原（原卷已删，内容不传）；这是现代天文学的
 * 教学重建（C）加简化模型（E）。
 *
 * 一、岁差
 *   以 J2000 星表坐标为本体，绕北黄极把整片星空旋转
 *     Δθ(year) = 50.29″/年 × (year − 2000)
 *   黄赤交角固定为 ε = 23.4392911°，忽略章动、行星岁差与恒星自行。
 *   等价地，相对 1637 年（《天工开物》初刊）的读数另给：
 *     Δθ₁₆₃₇(year) = 50.29″/年 × (year − 1637)
 *   岁差周期 360×3600/50.29 ≈ 25,772.7 年，常数取 25,772 年。
 *
 * 二、地方恒星时（教学简化）
 *   取春分日，太阳赤经 ≈ 0h，于是
 *     LST ≈ (地方太阳时 − 12) × 15°。
 *   地方时 20 时 → LST 120° = 8h。
 *
 * 三、赤道坐标 → 地平坐标
 *   时角 H = LST − α
 *   sin h = sinφ sinδ + cosφ cosδ cosH
 *   A = atan2(−cosδ sinH, sinδ cosφ − cosδ sinφ cosH)   （从北起算，向东为正）
 *   h < 0 即在地平线下。
 *
 * 四、三维场景坐标
 *   场景 X = 东，Y = 天顶，Z = 南（所以北是 −Z）。
 *   赤道坐标先变成 v = (cosδ cosα, sinδ, −cosδ sinα)，
 *   再乘 equatorialBasis(φ, LST) 的三列，得到场景坐标。
 */
import { CONST, STARS, MANSIONS } from './data.js';

export const DEG = Math.PI / 180;
export const TAU = Math.PI * 2;

const clamp1 = (x) => Math.max(-1, Math.min(1, x));

/* ===================== 岁差 ===================== */

/** J2000 → 指定年份的岁差旋转角（弧度，绕北黄极）。 */
export function precessionAngleRad(year) {
  return (CONST.precession.rateArcsecPerYear * (year - CONST.epoch)) * DEG / 3600;
}

/** 相对 1637 年的岁差角（弧度）。 */
export function precessionSince1637Rad(year) {
  return (CONST.precession.rateArcsecPerYear * (year - CONST.baseYear)) * DEG / 3600;
}

/** 相对 1637 年的岁差角（度），用于界面读数。 */
export function precessionSince1637Deg(year) {
  return precessionSince1637Rad(year) / DEG;
}

/** 岁差周期（年）：由 50.29″/年 反推，约 25,772.7 年。 */
export function precessionPeriodYears() {
  return 360 * 3600 / CONST.precession.rateArcsecPerYear;
}

/* ===================== 坐标换算 ===================== */

/**
 * J2000 赤道坐标 → 黄道坐标（弧度）。
 * x = cosδ cosα, y = cosδ sinα, z = sinδ
 * 绕 x 轴转 +ε：y_ecl = y cosε + z sinε，z_ecl = −y sinε + z cosε。
 */
export function equatorialToEcliptic(raRad, decRad) {
  const eps = CONST.precession.obliquityDeg * DEG;
  const cd = Math.cos(decRad), sd = Math.sin(decRad);
  const x = cd * Math.cos(raRad);
  const y = cd * Math.sin(raRad);
  const z = sd;
  const ye = y * Math.cos(eps) + z * Math.sin(eps);
  const ze = -y * Math.sin(eps) + z * Math.cos(eps);
  return { lon: Math.atan2(ye, x), lat: Math.asin(clamp1(ze)) };
}

/** 黄道坐标 → 赤道坐标（弧度）。 */
export function eclipticToEquatorial(lonRad, latRad) {
  const eps = CONST.precession.obliquityDeg * DEG;
  const cl = Math.cos(latRad), sl = Math.sin(latRad);
  const x = cl * Math.cos(lonRad);
  const ye = cl * Math.sin(lonRad);
  const ze = sl;
  // 逆变换：y = y_ecl cosε − z_ecl sinε，z = y_ecl sinε + z_ecl cosε
  const y = ye * Math.cos(eps) - ze * Math.sin(eps);
  const z = ye * Math.sin(eps) + ze * Math.cos(eps);
  return { ra: Math.atan2(y, x), dec: Math.asin(clamp1(z)) };
}

/**
 * 岁差：保持黄纬不变，把黄经增加 angleRad。
 * 这是绕北黄极的旋转，正是岁差的黄经表述。
 */
export function precessStar(raRad, decRad, angleRad) {
  const { lon, lat } = equatorialToEcliptic(raRad, decRad);
  return eclipticToEquatorial(lon + angleRad, lat);
}

/** 同上，但输入 / 输出用度，年份自动取 J2000 起的旋转角。 */
export function precessStarDeg(raDeg, decDeg, year) {
  const p = precessStar(raDeg * DEG, decDeg * DEG, precessionAngleRad(year));
  return { ra: p.ra / DEG, dec: p.dec / DEG };
}

/** 赤道坐标（度）→ J2000 赤道框架的右手单位向量 v。 */
export function equatorialUnitVector(raRad, decRad) {
  const cd = Math.cos(decRad);
  return [cd * Math.cos(raRad), Math.sin(decRad), -cd * Math.sin(raRad)];
}

/**
 * 春分日的地方恒星时（弧度）。地方时以 0–24 小时计。
 * 地方时 12 时 → LST 0；20 时 → 120°（8h）。
 */
export function localSiderealTimeRad(hour) {
  return (((hour - 12) * 15 * DEG) % TAU + TAU) % TAU;
}

/**
 * 赤道坐标（弧度）→ 地平坐标（弧度）。
 * 方位从北起算向东为正；h<0 为地平线下。
 */
export function altAz(raRad, decRad, latRad, lstRad) {
  const H = lstRad - raRad;
  const sl = Math.sin(latRad), cl = Math.cos(latRad);
  const sd = Math.sin(decRad), cd = Math.cos(decRad);
  const sinAlt = sl * sd + cl * cd * Math.cos(H);
  const alt = Math.asin(clamp1(sinAlt));
  const az = Math.atan2(
    -cd * Math.sin(H),
    sd * cl - cd * sl * Math.cos(H),
  );
  return { alt, az: ((az % TAU) + TAU) % TAU };
}

/**
 * 赤道框架 → 本地场景坐标的三列基（每列是 v 的单位基向量在场景中的像）。
 * 场景：X=东，Y=天顶，Z=南（北 = −Z）。这是一个纯旋转，行列式 +1。
 */
export function equatorialBasis(latRad, lstRad) {
  const s = Math.sin(latRad), c = Math.cos(latRad);
  const sl = Math.sin(lstRad), cl = Math.cos(lstRad);
  return {
    x: [-sl, c * cl, s * cl],
    y: [0, s, -c],
    z: [-cl, -c * sl, -s * sl],
  };
}

/** 地平坐标（弧度）→ 场景单位向量（X=东，Y=天顶，Z=南）。 */
export function horizonUnitVector(altRad, azRad) {
  return [
    Math.cos(altRad) * Math.sin(azRad),
    Math.sin(altRad),
    -Math.cos(altRad) * Math.cos(azRad),
  ];
}

/* ===================== 仿真 ===================== */

export class GuanxiangSim {
  constructor(params = {}) {
    this.p = {
      year: CONST.sky.year.def,
      lat: CONST.sky.lat.def,
      hour: CONST.sky.hour.def,
      names: 0,
      mansions: 1,
      ...params,
    };
    this.theta = precessionAngleRad(this.p.year);
    this.omega = 0;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
    this._cache = { year: null, stars: null };
  }

  set(key, value) { this.p[key] = value; }

  /** 每年只做一次星表岁差；其余坐标按纬度/时刻实时换算。 */
  _precessed(year) {
    if (this._cache.year === year && this._cache.stars) return this._cache.stars;
    const angle = precessionAngleRad(year);
    const stars = STARS.map((s) => {
      const p = precessStar(s.ra * DEG, s.dec * DEG, angle);
      return {
        ...s,
        raOfDate: p.ra,
        decOfDate: p.dec,
      };
    });
    this._cache = { year, stars };
    return stars;
  }

  _targetAltitude(year, latRad, lstRad, precessed = null) {
    const targetId = CONST.sky.targetStar;
    let star = precessed && precessed.find((s) => s.id === targetId);
    if (!star) {
      const raw = STARS.find((s) => s.id === targetId);
      const p = precessStar(raw.ra * DEG, raw.dec * DEG, precessionAngleRad(year));
      star = { raOfDate: p.ra, decOfDate: p.dec };
    }
    return altAz(star.raOfDate, star.decOfDate, latRad, lstRad).alt / DEG;
  }

  derive() {
    const year = Number(this.p.year);
    const latDeg = Number(this.p.lat);
    const hour = Number(this.p.hour);
    const latRad = latDeg * DEG;
    const lstRad = localSiderealTimeRad(hour);
    const lstDeg = lstRad / DEG;
    const precessionDeg = precessionSince1637Deg(year);
    const precessed = this._precessed(year);

    const stars = precessed.map((s) => {
      const aa = altAz(s.raOfDate, s.decOfDate, latRad, lstRad);
      return {
        ...s,
        ra: s.raOfDate / DEG,
        dec: s.decOfDate / DEG,
        alt: aa.alt / DEG,
        az: aa.az / DEG,
        altRad: aa.alt,
        azRad: aa.az,
        visible: aa.alt > 0,
      };
    });

    const byId = new Map(stars.map((s) => [s.id, s]));
    const target = byId.get(CONST.sky.targetStar);
    const polaris = byId.get(CONST.sky.poleStar);
    const targetAlt1637 = this._targetAltitude(CONST.baseYear, latRad, lstRad);
    const targetDelta = target.alt - targetAlt1637;
    const nVisible = stars.reduce((n, s) => n + (s.visible ? 1 : 0), 0);
    const nMansionsVisible = stars.reduce((n, s) => n + (s.visible && s.mansion ? 1 : 0), 0);

    let status, statusText, statusLevel = 'ok', bottleneck = -1, chainNote;
    if (target.alt < 0) {
      status = 'below';
      statusLevel = 'idle';
      bottleneck = 3;
      statusText = `${target.zh}在地平线下（高度 ${target.alt.toFixed(1)}°）：换一个地方时，或把纬度调低/调高，让它升起来。`;
      chainNote = '瓶颈在<b>星官</b>：目标星在地平线下。地平线由纬度和地方恒星时共同决定，换个时刻就能把它转上来。';
    } else if (target.alt < 5) {
      status = 'low';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `${target.zh}贴近地平线（${target.alt.toFixed(1)}°），大气和地形会挡住它。`;
      chainNote = '瓶颈在<b>星官</b>：地平线切得太近，观测条件差。';
    } else if (Math.abs(precessionDeg) > 8) {
      status = 'precession';
      statusLevel = 'warn';
      bottleneck = 4;
      statusText = `岁差已累计 ${precessionDeg.toFixed(1)}°（相对 1637 年）：旧的距星坐标与历法需要重测。${target.zh}高 ${target.alt.toFixed(1)}°。`;
      chainNote = '瓶颈在<b>岁差</b>：每年 50.29″，几百年就积累成几度；坐标和历法必须跟着改。';
    } else {
      status = 'ok';
      statusLevel = 'ok';
      bottleneck = -1;
      statusText = `${target.zh}高 ${target.alt.toFixed(1)}°，方位 ${target.az.toFixed(0)}°；北天极在正北 ${latDeg.toFixed(1)}°。岁差较 1637 年 ${precessionDeg.toFixed(1)}°。`;
      chainNote = '浑仪 → 赤道 → 黄道 → 星官 → 岁差：浑仪给出球框架，赤道、黄道给出基准，二十八宿用距星做刻度，岁差让整套坐标逐年移动。';
    }

    return {
      // READOUTS 的全部 id
      year,
      precession: precessionDeg,
      lst: lstDeg / 15,
      poleAlt: latDeg,
      polarisAlt: polaris.alt,
      polarisOff: 90 - polaris.dec,
      targetAlt: target.alt,
      targetAz: target.az,
      targetDelta,
      visible: nVisible,
      mansions: nMansionsVisible,
      rate: CONST.precession.rateArcsecPerYear,

      // 附加诊断量
      lat: latDeg,
      hour,
      lstDeg,
      precessionRad: precessionAngleRad(year),
      precessionSince1637Rad: precessionSince1637Rad(year),
      obliquityDeg: CONST.precession.obliquityDeg,
      targetId: target.id,
      targetZh: target.zh,
      targetAlt1637,
      polarisVisible: polaris.visible,
      stars,
      // 供 build 直接用的几个参考点
      targetStar: target,
      polarisStar: polaris,
      mansionStars: stars.filter((s) => s.mansion),

      status,
      statusText,
      statusLevel,
      bottleneck,
      chainNote,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;
    this.time += dt;
    // 年份参数由滑块给定；theta 保留为当前岁差角，omega 保留为角速度（静态为 0）。
    this.theta = precessionAngleRad(this.p.year);
    this.omega = 0;
  }

  drainImpacts() { return []; }

  spinUp(seconds = 1) {
    this.time += seconds;
    this.theta = precessionAngleRad(this.p.year);
  }
}

export { STARS, MANSIONS };
