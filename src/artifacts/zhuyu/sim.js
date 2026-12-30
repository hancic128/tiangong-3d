/**
 * 珠玉仿真
 *
 * 主线（本教具的两个操作模块）：
 *   蚌 → 珠层 → 珠（珍珠） ，   玉 → 辨（铁刀 + 水盆）
 *
 * 除注明外，本文件的系数都是本项目复原值（E），现代材料常数标 C，
 * 证据等级与原文依据见 data.js。
 *
 * 一、珍珠：年数 → 珠径 / 珠层 / 光泽 / 风险
 *
 *   珠径      d(t) = d_max·(1 − e^(−t/τ_d))            （E，d_max=12 mm，τ_d=2.5 年）
 *   珠层      h(t) = h_max·(1 − e^(−t/τ_h))            （E，h_max=1.10 mm，τ_h=2.4 年）
 *   光泽指数  L(t) = 100·[L0 + (1−L0)·(h/h_max)^p]     （E，L0=0.22，p=0.65）
 *
 *   光泽用的是「珠层越厚 → 参与干涉的层数越多 → 反光越足」的定性关系，
 *   指数函数让它在靠近上限时饱和。3D 里的虹彩由 MeshPhysicalMaterial 的
 *   iridescence（thin-film 近似）表现，薄膜厚度范围取自下面的干涉主色。
 *
 *   干涉主色：把珠层近似成一叠等间距薄片，片间距 d_s(t) 从 300 nm 增到 430 nm（E）：
 *       2·n·d_s = m·λ ，取 m = 2，n = 1.53（C）
 *   于是 λ(t) 从约 525 nm 移到约 650 nm（绿 → 红）。
 *   这是一条定性教学模型，不是对真实珍珠光谱的计算。
 *
 *   风险      R(t) = R_max·(1 − e^(−(t/τ_R)^p))        （E，R_max=0.30，τ_R=6 年，p=2）
 *   成活率    S(t) = 1 − R(t)
 *   年数越长珠越大、越亮，但风险也越高：收益递减与风险上升同时发生。
 *
 * 二、玉：硬度与密度
 *
 *   铁刀硬度  H_刀 = 5.5（C）；真玉（透闪石）H = 6.2、ρ = 2.95（C）；
 *   仿玉玻璃 H = 5.3、ρ = 2.50（C）。
 *   刀痕深度  s = max(0, H_刀 − H_样) × 3 μm/度     （E）
 *   同体积掂重 m = ρ × 10 cm³                       （E：10 cm³ 教学体积）
 *
 *   C 级数据与 E 级模型必须与 A 级原文分开；data.js 的部件卡与学案都反复标了。
 *
 * 三、运动
 *   θ 驱动展示台（让珠的虹彩随视角变化）；ω 以 τ_ω 跟随一个慢速目标。
 *   step(dt)、spinUp(seconds)、drainImpacts() 保持外壳要求的接口。
 */
import { CONST } from './data.js';

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
/** 展示台目标角速度（rad/s，E：只影响演示，不影响任何读数）。 */
const OMEGA_TARGET = 0.35;
/** 展示台角速度的一阶时间常数（s，E）。 */
const SPIN_TAU = 0.8;

const P = CONST.pearl;
const J = CONST.jade;

function yearsOf(raw) {
  return clamp(Number.isFinite(Number(raw)) ? Number(raw) : 0, 0, P.yearsMax);
}

/** 珠径（mm，E）。 */
export function diameterMmAt(years) {
  const y = yearsOf(years);
  return P.diameterMaxMm * (1 - Math.exp(-y / P.diameterTauYears));
}

/** 珠层厚度（mm，E）。 */
export function nacreMmAt(years) {
  const y = yearsOf(years);
  return P.nacreMaxMm * (1 - Math.exp(-y / P.nacreTauYears));
}

/** 示意片间距（nm，E）。 */
export function spacingNmAt(years) {
  const y = yearsOf(years);
  return P.spacingMinNm
    + (P.spacingMaxNm - P.spacingMinNm) * (1 - Math.exp(-y / P.spacingTauYears));
}

/** 干涉主色（nm；2n·d = m·λ，m 取 2；C/E）。 */
export function interferenceHueNmAt(years) {
  const spacing = spacingNmAt(years);
  return (2 * P.nacreIndex * spacing) / P.interferenceOrder;
}

/** 珠层厚度 → 光泽指数（0–100，E）。 */
export function lusterIndexFromNacre(nacreMm) {
  const frac = clamp(Number(nacreMm) / P.nacreMaxMm, 0, 1);
  return 100 * (P.lusterFloor + (1 - P.lusterFloor) * Math.pow(frac, P.lusterExponent));
}

/** 养殖风险（0–1，E）。 */
export function riskAt(years) {
  const y = yearsOf(years);
  return P.riskMax * (1 - Math.exp(-Math.pow(y / P.riskTauYears, P.riskPower)));
}

/** 样本硬度（莫氏，C）。 */
export function jadeHardness(genuine) {
  return genuine ? J.trueHardness : J.fakeHardness;
}

/** 样本密度（g/cm³，C）。 */
export function jadeDensity(genuine) {
  return genuine ? J.trueDensity : J.fakeDensity;
}

/** 刀痕深度（μm，E）：max(0, 刀硬度 − 样硬度) × 标度。 */
export function knifeScratchUm(genuine) {
  return Math.max(0, J.knifeHardness - jadeHardness(genuine)) * J.scratchScaleUm;
}

/** 玉面光泽指数（0–100，E）：由抛光面的粗糙度示意换算。 */
export function jadeGlossIndex(genuine) {
  const rough = genuine ? J.trueRoughness : J.fakeRoughness;
  return 100 * clamp(1 - rough, 0, 1);
}

/** 干涉波长 → 色相角（0–360，degree；只用于 3D 着色）。 */
export function wavelengthToHueDeg(nm) {
  const l = clamp(Number(nm) || 0, 380, 750);
  if (l < 440) return ((l - 380) / 60) * 60 + 300;      // 紫 → 蓝
  if (l < 490) return ((l - 440) / 50) * 60 + 180;      // 蓝 → 青
  if (l < 510) return ((l - 490) / 20) * 30 + 150;      // 青 → 绿
  if (l < 580) return ((l - 510) / 70) * 30 + 120;      // 绿 → 黄
  if (l < 645) return ((l - 580) / 65) * 60 + 30;       // 黄 → 橙 → 红
  return ((l - 645) / 105) * 30;                        // 红
}

export class ZhuyuSim {
  constructor(params = {}) {
    this.p = {
      years: 4,
      genuine: 1,
      ...params,
    };
    this.theta = 0;
    this.omega = 0;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
  }

  set(key, value) { this.p[key] = value; }

  _targetOmega() { return OMEGA_TARGET; }

  derive() {
    const p = this.p;
    const years = yearsOf(p.years);
    const genuine = !!p.genuine;

    const diameter = diameterMmAt(years);
    const nacre = nacreMmAt(years);
    const luster = lusterIndexFromNacre(nacre);
    const spacing = spacingNmAt(years);
    const hue = interferenceHueNmAt(years);
    const risk = riskAt(years);
    const survival = 1 - risk;

    const hardness = jadeHardness(genuine);
    const density = jadeDensity(genuine);
    const heft = density * J.sampleVolumeCm3;
    const scratch = knifeScratchUm(genuine);
    const jadeGloss = jadeGlossIndex(genuine);

    const young = years > 0 && years < P.youngYears;
    const risky = risk > P.riskWarn;
    const hasPearl = years > 0;

    let status = 'ok';
    let statusLevel = 'ok';
    let bottleneck = -1;
    let statusText = '';
    let chainNote = '';

    const pearlText = `珠龄 ${years.toFixed(0)} 年：珠径 ${diameter.toFixed(1)} mm、珠层 ${nacre.toFixed(2)} mm、光泽指数 ${luster.toFixed(0)}、风险 ${(risk * 100).toFixed(0)}%。`;

    if (!hasPearl) {
      status = 'empty';
      statusLevel = 'idle';
      bottleneck = 0;
      statusText = '没有蚌育珠：请把育珠年数调回 1 年以上，蚌才会开始一层层包出珠层。';
      chainNote = '瓶颈在<b>蚌</b>：没有蚌，后面就没有珠层、珠，也谈不上玉与辨。';
    } else if (!genuine) {
      status = 'fake';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `${pearlText} 但样品是<b>仿玉</b>：铁刀（莫氏 ${J.knifeHardness.toFixed(1)}）留下 ${scratch.toFixed(2)} μm 划痕，密度 ${density.toFixed(2)} g/cm³。`;
      chainNote = `瓶颈在<b>玉</b>：刀能划动，说明样品硬度 ${hardness.toFixed(1)} 低于铁刀；同体积也偏轻（${heft.toFixed(1)} g）。看链上的<b>辨</b>，别只看颜色。`;
    } else if (young) {
      status = 'young';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `${pearlText} 珠龄不足 ${P.youngYears} 年：珠层还薄，光泽未足，离原文说的「经年最久，乃为至宝」还早。`;
      chainNote = '瓶颈在<b>珠层</b>：年数太短，珠层薄，光泽和珠径都上不来；原文说「经年最久」。';
    } else if (risky) {
      status = 'risky';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `${pearlText} 珠已大而亮，但风险已超过 ${(P.riskWarn * 100).toFixed(0)}%：养得越久，越要看住蚌的成活。`;
      chainNote = '瓶颈在<b>珠</b>：珠径与光泽接近上限，继续拖年数的边际收益变小，风险却继续上升。';
    } else {
      status = 'ok';
      statusLevel = 'ok';
      bottleneck = -1;
      statusText = `${pearlText} 真玉（莫氏 ${hardness.toFixed(1)}）铁刀无痕；10 cm³ 重 ${heft.toFixed(1)} g，密度 ${density.toFixed(2)} g/cm³。`;
      chainNote = '蚌 → 珠层 → 珠 → 玉 → 辨：年数把珠层做厚，铁刀与水盆把玉辨清；本工况没有卡点。';
    }

    return {
      years, diameter, nacre, luster, hue, risk, survival,
      hardness, density, heft, scratch, jadeGloss,
      spacingNm: spacing,
      luster01: luster / 100,
      hueDeg: wavelengthToHueDeg(hue),
      genuine,
      status, statusText, statusLevel, bottleneck, chainNote,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    const target = this._targetOmega();
    const k = 1 - Math.exp(-dt / SPIN_TAU);
    this.omega += (target - this.omega) * k;
    if (this.omega < 0) this.omega = 0;

    this.theta += this.omega * dt;
    if (this.theta >= TAU) this.theta %= TAU;
    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：把展示台带到稳态（演示用，不改变任何读数）。 */
  spinUp(seconds = 60) {
    const timeScale = this.timeScale;
    const paused = this.paused;
    this.timeScale = 1;
    this.paused = false;
    const dt = 1 / 120;
    const n = Math.max(1, Math.round(seconds / dt));
    for (let i = 0; i < n; i++) this.step(dt);
    this.omega = this._targetOmega();
    this.timeScale = timeScale;
    this.paused = paused;
  }
}
