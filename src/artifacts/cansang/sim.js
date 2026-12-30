/**
 * 蚕桑（养蚕）仿真
 *
 * 主线：蚕种 → 桑 → 龄期 → 茧 → 丝。
 * 原文给的是「法」，本模型给的是可测的 E 级近似；两者在 data.js 中分开标注。
 *
 *  1. 温度窗口（非单调）
 *     有效温度 T_eff = 室温 + (炭火 ? 3 ℃ : 0)
 *     生长适合度 f_T：
 *       16→24 ℃ 从 0.15 平滑升到 1；24–27 ℃ 为 1；
 *       27→34 ℃ 从 1 平滑降到 0.70。
 *     有效日龄 = 日龄 × f_T。太冷，长得慢；太热，生长略慢而病征上升。
 *
 *  2. 病征与成活
 *     病征风险 = 0.02
 *              + 0.35 · smoothstep(65, 95, 湿度)
 *              + 0.30 · smoothstep(27, 34, 有效温度)
 *              + (大眠前用湿叶 ? 0.12 : 0)
 *     成活率 = 卵 × 孵化率 0.92 × (1 − 病征风险) × 桑叶存活因子。
 *     原文《病症》讲「湿热积压，防忌在人」；上述数字均为 E。
 *
 *  3. 桑叶：全龄总量与转化
 *     全龄需叶 = 潜在幼虫数 × 38 g（E）
 *     桑叶满足度 = 供应 / 需叶（封顶 1）；余叶 = 超过需叶的部分
 *     存活幼虫 = 潜在幼虫 × (0.2 + 0.8 × 满足度)
 *     单茧重 = 1.8 g × 满足度（不足则瘦）
 *     桑叶/茧（kg/kg）= 38 g / (1.8 g × 满足度)
 *     → 桑叶不足时，茧小、蚕少；桑叶过量只增加余叶，不增加产茧。
 *
 *  4. 龄期、结茧与老熟
 *     有效日龄 4 / 8 / 12 / 16 天依次过一至四龄；
 *     20 天开始老熟，20–24 天结茧进度从 0 升到 1；
 *     24 天以后老熟过头，茧壳变薄（缫丝率下降）。
 *     原文《老足》：「嫩一分则丝少，过老一分，又吐去丝，茧壳必薄。」
 *
 *  5. 产茧与缫丝
 *     茧数 = 存活幼虫 × 结茧进度
 *     产茧 kg = 茧数 × 单茧重 / 1000
 *     生丝 kg = 产茧 kg × 茧层率 0.22 × 缫丝率 0.80 × 过老修正
 *     以上单茧重、茧层率、缫丝率均为 E 级，非宋本原载。
 *
 *  6. 运动
 *     theta / omega / time / timeScale / paused 供 3D 动画使用；
 *     本件没有机械轮系，theta 只驱动演示用的轻微摆动与蚕体扭动。
 */
import { CONST } from './data.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

const num = (x, fallback) => (Number.isFinite(Number(x)) ? Number(x) : fallback);

/** 温度—生长适合度，0..1。24–27 ℃ 内为 1。 */
export function tempFactorAt(tempC) {
  const C = CONST.temp;
  const T = num(tempC, 25);
  let f = 1;
  if (T < C.low1) f = C.lowFloor + (1 - C.lowFloor) * smoothstep(C.low0, C.low1, T);
  if (T > C.high1) f = 1 - (1 - C.highFloor) * smoothstep(C.high1, C.high0, T);
  return clamp(f, 0.05, 1);
}

/** 病征风险，0..1。湿叶只在「大眠前」增加风险。 */
export function diseaseRiskAt(tempC, humidityPct, wetLeaf = false, ageDays = 23) {
  const C = CONST;
  const T = num(tempC, 25);
  const H = clamp(num(humidityPct, 65), 0, 100);
  const age = Math.max(0, num(ageDays, 23));
  let r = C.disease.base;
  r += C.humidity.diseaseGain * smoothstep(C.humidity.high0, C.humidity.high1, H);
  r += C.temp.diseaseGain * smoothstep(C.temp.diseaseOver, C.temp.high0, T);
  if (wetLeaf && age < C.disease.bigSleepDay) r += C.disease.wetLeafEarly;
  return clamp(r, 0, C.disease.max);
}

/** 有效日龄对应的龄期（1–5）。 */
export function instarAt(effAgeDays) {
  const e = Math.max(0, num(effAgeDays, 0));
  let instar = 1;
  for (const d of CONST.growth.stageDays) {
    if (e >= d) instar += 1;
  }
  return Math.min(5, instar);
}

export class CansangSim {
  constructor(params = {}) {
    this.p = {
      eggs: 10000,
      temp: 22,
      humidity: 65,
      leaf: 360,
      ageDays: 23,
      warm: 1,
      wetLeaf: 0,
      ...params,
    };
    this.theta = 0;
    this.omega = 0;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
  }

  set(key, value) { this.p[key] = value; }

  _effectiveTemp() {
    const t = num(this.p.temp, 22);
    return t + (this.p.warm ? CONST.temp.warmGain : 0);
  }

  _targetOmega() { return CONST.motion.omega; }

  derive() {
    const p = this.p, C = CONST;

    const eggs = Math.max(0, Math.floor(num(p.eggs, 0)));
    const temp = num(p.temp, 22);
    const humidity = clamp(num(p.humidity, 65), 0, 100);
    const leaf = Math.max(0, num(p.leaf, 0));
    const ageDays = Math.max(0, num(p.ageDays, 0));
    const warm = !!p.warm;
    const wetLeaf = !!p.wetLeaf;

    /* ---- 温度、病征、孵化 ---- */
    const effTemp = temp + (warm ? C.temp.warmGain : 0);
    const tempFactor = tempFactorAt(effTemp);
    const diseaseRisk = diseaseRiskAt(effTemp, humidity, wetLeaf, ageDays);
    const potentialLarvae = eggs * C.egg.hatch * (1 - diseaseRisk);

    /* ---- 桑叶 ---- */
    const leafNeed = potentialLarvae * C.leaf.rationG / 1000;
    const leafCoverage = leafNeed > 0 ? leaf / leafNeed : (leaf > 0 ? 1 : 0);
    const leafFactor = clamp(leafCoverage, 0, 1);
    const leafWaste = Math.max(0, leaf - leafNeed);
    const leafPerCocoon = leafFactor > 0
      ? (C.leaf.rationG / 1000) / ((C.cocoon.massG / 1000) * leafFactor)
      : 0;

    /* ---- 龄期、结茧、过老 ---- */
    const effAge = ageDays * tempFactor;
    const instar = instarAt(effAge);
    const spin = clamp((effAge - C.growth.matureDay) / C.growth.spinDays, 0, 1);
    const overMature = clamp((effAge - C.growth.fullCycleDay) / C.growth.overDays, 0, 1);
    const shellFactor = 1 - C.cocoon.overShellLoss * overMature;

    /* ---- 成活、结茧、产茧与丝 ---- */
    const larvae = potentialLarvae * (C.leaf.starvationFloor + (1 - C.leaf.starvationFloor) * leafFactor);
    const survival = eggs > 0 ? larvae / eggs : 0;
    const cocoonCount = larvae * spin;
    const cocoonMassG = C.cocoon.massG * leafFactor;
    const yieldKg = cocoonCount * cocoonMassG / 1000;
    const cocoonRate = eggs > 0 ? cocoonCount / eggs : 0;
    const silkKg = yieldKg * C.cocoon.shellRatio * shellFactor * C.cocoon.reelingYield;
    const moths = eggs / C.egg.perMoth;

    /* ---- 状态与瓶颈 ---- */
    let status = 'ok';
    let statusLevel = 'ok';
    let bottleneck = -1;
    let statusText = '';
    let chainNote = '';

    if (eggs <= 0) {
      status = 'noegg';
      statusLevel = 'idle';
      bottleneck = 0;
      statusText = '没有蚕卵：蚕房里空空如也。原文的「蚕种」是一切的起点。';
      chainNote = '瓶颈在<b>蚕种</b>：没有卵，就无所谓桑、龄期、茧、丝。';
    } else if (leaf <= 0) {
      status = 'noleaf';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = '没有桑叶：蚕只能空口，结不成茧。';
      chainNote = '瓶颈在<b>桑</b>：蚕吃叶，叶是整条链的物质入口。';
    } else if (tempFactor < C.warn.tempFactor) {
      const cold = effTemp < C.temp.low1;
      status = cold ? 'cold' : 'hot';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = cold
        ? `蚕房有效温度 ${effTemp.toFixed(1)}℃ 偏冷：有效日龄只有 ${effAge.toFixed(1)} 天（${instar} 龄），还不到老熟（20 天）。原文：「值寒冷则用炭火于室内助暖」。`
        : `蚕房有效温度 ${effTemp.toFixed(1)}℃ 偏热：温度适合度 ${(tempFactor * 100).toFixed(0)}%，有效日龄 ${effAge.toFixed(1)} 天；病征风险 ${(diseaseRisk * 100).toFixed(0)}%。原文：「湿热积压，防忌在人」；太热易病。`;
      chainNote = cold
        ? '瓶颈在<b>龄期</b>：太冷长得慢。试试打开炭火，或把室温调到 24–27 ℃。'
        : '瓶颈在<b>龄期</b>：太热既减慢发育又增加病征。炭火助暖过头也会把有效温度推出窗口。';
    } else if (wetLeaf && ageDays < C.disease.bigSleepDay) {
      status = 'wet';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `大眠前（日龄 ${ageDays.toFixed(1)}）用了湿叶：病征风险 ${(diseaseRisk * 100).toFixed(0)}%，成活率 ${(survival * 100).toFixed(0)}%。原文：未大眠时雨天摘叶要「待风吹干」；「雾天湿叶甚坏蚕」。`;
      chainNote = '瓶颈在<b>龄期</b>：大眠前湿叶添病。大眠以后原文允许径食湿叶，本模型只在「大眠前」加风险。';
    } else if (humidity > C.warn.humidity || diseaseRisk > C.warn.diseaseRisk) {
      status = 'humid';
      statusLevel = 'warn';
      bottleneck = 2;
      statusText = `湿度 ${humidity.toFixed(0)}% 偏高：病征风险 ${(diseaseRisk * 100).toFixed(0)}%，成活率 ${(survival * 100).toFixed(0)}%。原文：「湿热积压，防忌在人。」`;
      chainNote = '瓶颈在<b>龄期</b>：湿热积压，蚕易病。原文把「防忌在人」写在天气之后——人能通风、能拣去病蚕。';
    } else if (leafFactor < C.warn.leafFactor) {
      status = 'leaf';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `桑叶不足：全龄需叶 ${leafNeed.toFixed(1)} kg，只有 ${leaf.toFixed(0)} kg（满足 ${(leafCoverage * 100).toFixed(0)}%）。蚕会饿瘦，成活蚕 ${larvae.toFixed(0)} 头，结茧率与茧重一起下降。`;
      chainNote = '瓶颈在<b>桑</b>：叶不够，蚕先挨饿，再结薄茧。原文《叶料》连柘叶都想到了，正是为了「济桑叶之穷」。';
    } else if (leafNeed > 0 && leafWaste / leafNeed > C.warn.leafWaste) {
      status = 'waste';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `桑叶过量：全龄需叶 ${leafNeed.toFixed(1)} kg，给了 ${leaf.toFixed(0)} kg，余 ${leafWaste.toFixed(1)} kg。多出的叶不增产，只会烂在箔上。`;
      chainNote = '瓶颈在<b>桑</b>：桑叶不是越多越好。原文说「摘叶用瓮坛盛，不欲风吹枯悴」——叶要保鲜，不是堆着。';
    } else if (overMature > C.warn.overMature) {
      status = 'over';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `日龄太足：有效日龄 ${effAge.toFixed(1)} 天，已超过结茧窗口。原文：「过老一分，又吐去丝，茧壳必薄」；模型中茧壳率降到 ${(shellFactor * 100).toFixed(0)}%。`;
      chainNote = '瓶颈在<b>茧</b>：过了老熟窗口，茧壳变薄，丝量下降。原文《老足》只争时刻。';
    } else if (spin <= 0) {
      status = 'immature';
      statusLevel = 'idle';
      bottleneck = 2;
      statusText = `未老熟：有效日龄 ${effAge.toFixed(1)} 天（${instar} 龄，结茧进度 ${(spin * 100).toFixed(0)}%）。原文《老足》：「喉下两唊通明」；嫩一分则丝少。`;
      chainNote = '瓶颈在<b>龄期</b>：还没到老熟，继续吃叶。原文说老足只争时刻，早捉则丝少。';
    } else {
      status = 'ok';
      statusLevel = 'ok';
      bottleneck = -1;
      statusText = `蚕房有效温度 ${effTemp.toFixed(1)}℃（室温 ${temp.toFixed(1)}℃${warm ? ' + 炭火 ' + C.temp.warmGain + '℃' : '，未生火'}）；${instar} 龄，结茧进度 ${(spin * 100).toFixed(0)}%，成活率 ${(survival * 100).toFixed(0)}%。预计产茧 ${yieldKg.toFixed(1)} kg，缫丝 ${silkKg.toFixed(1)} kg。`;
      chainNote = '五环都通：蚕种 → 桑 → 龄期 → 茧 → 丝。温度在窗口内，桑叶够吃，龄期已到老熟；多出的叶不会增产。';
    }

    return {
      eggs, temp, humidity, leaf, ageDays, warm, wetLeaf,
      effTemp, tempFactor, diseaseRisk, survival,
      effAge, instar, spin, overMature,
      leafCoverage, leafNeed, leafWaste, leafFactor, leafPerCocoon,
      larvae, cocoons: cocoonCount, cocoonRate, yieldKg, silkKg, moths,
      status, statusText, statusLevel, bottleneck, chainNote,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    const target = this._targetOmega();
    const tau = CONST.motion.spinTau;
    const k = 1 - Math.exp(-dt / tau);
    this.omega += (target - this.omega) * k;
    if (this.omega < 0) this.omega = 0;

    this.theta += this.omega * dt;
    if (this.theta >= TAU) this.theta %= TAU;
    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：让演示用的角速度先到位。 */
  spinUp(seconds = 30) {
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
