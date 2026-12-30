/**
 * 风车（扬谷）仿真
 *
 * 史料只给了比例与工序（见 data.js 的 PASSAGE / HISTORICAL）；下面所有
 * 尺寸、风量、终速、进料与分离率都是 E 级复原，不是《天工开物》的原载数字。
 *
 * 模型：
 *
 *  1. 风扇与风量
 *     Q_air = Qmax · (rpm / rpmRef) · (有效风门开度 / 100)      [m³/s]
 *     v_air = Q_air / A_duct                                   [m/s]
 *     有效风门开度 = 风门开度（%），但「关风门」时强制为 0。
 *     所以 Q_air 与 rpm 成正比，与风门开度成正比；v_air 是同一道风的速度。
 *
 *  2. 谷料与终速
 *     每个等效颗粒的终速
 *       v_t = sqrt(2 m g / (ρ_air C_d A_particle))             [m/s]
 *     其中 m = ρ_particle · π d³ / 6，A_particle = π d² / 4。
 *     谷粒 v_t ≈ 8.3 m/s，秕糠 v_t ≈ 1.6 m/s（E）。
 *
 *  3. 分离：两条互相牵制的曲线
 *     去秕率（原始）:
 *       p_chaff = (v_air / v_t,chaff)^n_c / (1 + (...)^n_c)
 *       s_feed  = 1 / (1 + k_load · L²)        （L = 秕糠流量 / 风可带走的秕糠量）
 *       chaffSep = p_chaff · s_feed
 *     谷损率：
 *       loss = (v_air / v_t,grain)^n_g / (1 + (...)^n_g)
 *     有效分离率：
 *       sep = chaffSep · (1 − loss)
 *     其中 L = (feed · chaffFrac) / (k_cap · Q_air)。
 *     风太小：p_chaff 小、风选上限低，chaffSep 低；
 *     风太大：p_loss 大，loss 高，sep 被 (1 − loss) 压下去；
 *     所以 sep 对风量/转速是非单调的，存在最佳点。
 *
 *  4. 处理量
 *     风可带走的秕糠量 chaffCap = k_cap · Q_air             [kg/h]
 *     按含秕率折算的总进料上限 feedCap = chaffCap / chaffFrac [kg/h]
 *     throughput = min(feed, feedCap)（无风时为 0）            [kg/h]
 *
 *  5. 摇柄功率（只做量级对照，不反过来限制转速）
 *     Δp = ½ ρ_air v_air² · lossCoeff
 *     P_air = Q_air · Δp / η_mech
 *     P_idle = idlePower · (rpm / rpmRef)²
 *     fanPower = P_air + P_idle
 *
 *  6. 与转速无关的「最佳点」
 *     derive() 在当前风门、进料、含秕率下扫描 v_air，给出 bestRpm / sepBest
 *     作为诊断量；它们不进入 READOUTS，留给学案让学生自己逼近。
 */
import { CONST } from './data.js';

const EPS = 1e-9;
const TAU = Math.PI * 2;

/** 等效颗粒在空气中的终速 v_t = sqrt(2 m g / (ρ_air C_d A))。 */
export function terminalVelocity(particle, rhoAir = CONST.rhoAir, g = CONST.g) {
  const d = particle.d;
  const area = (Math.PI * d * d) / 4;
  const mass = (particle.rho * Math.PI * d * d * d) / 6;
  return Math.sqrt((2 * mass * g) / (rhoAir * particle.Cd * area));
}

function hill(r, n) {
  if (r <= 0) return 0;
  const x = Math.pow(r, n);
  return x / (1 + x);
}

export class FengcheSim {
  constructor(params = {}) {
    this.p = {
      rpm: 55, damper: 70, feed: 220, chaffFrac: 10, blast: 1,
      ...params,
    };
    this.theta = 0;
    this.omega = 0;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
  }

  set(key, value) { this.p[key] = value; }

  /** 参数、风量与几何核心量。 */
  _core() {
    const C = CONST, p = this.p;
    const rpm = Math.max(0, Number(p.rpm) || 0);
    const blast = p.blast ? 1 : 0;
    const damper = blast
      ? Math.max(0, Math.min(100, Number(p.damper) || 0))
      : 0;
    const Q = C.fan.Qmax * (rpm / C.fan.rpmRef) * (damper / 100);
    const vAir = Q / C.fan.ductArea;
    const vtGrain = terminalVelocity(C.particle.grain);
    const vtChaff = terminalVelocity(C.particle.chaff);
    const chaffFrac = Math.max(0, Math.min(1, (Number(p.chaffFrac) || 0) / 100));
    const feed = Math.max(0, Number(p.feed) || 0);
    return { C, p, rpm, damper, Q, vAir, vtGrain, vtChaff, chaffFrac, feed };
  }

  /**
   * 给定风量、进料、含秕率时的全部分离量。供 derive() 与 best 扫描共用，
   * 保证「最佳点」用的就是同一组公式。
   */
  _metrics(Q, feed, chaffFrac, vtGrain, vtChaff) {
    const C = CONST;
    const vAir = Q / C.fan.ductArea;
    const chaffFlow = feed * chaffFrac;
    const chaffCap = C.separation.kChaffCap * Q;
    const feedCap = chaffFrac > EPS ? chaffCap / chaffFrac : Infinity;
    const load = chaffCap > EPS
      ? chaffFlow / chaffCap
      : (chaffFlow > EPS ? 99 : 0);

    const sFeed = chaffCap > EPS
      ? 1 / (1 + C.separation.feedLoadK * load * load)
      : (chaffFlow > EPS ? 0 : 1);

    const pChaff = hill(vAir / vtChaff, C.separation.chaffN);
    const pLoss = hill(vAir / vtGrain, C.separation.grainN);

    const chaffSep = (feed > EPS && Q > EPS && chaffFrac > EPS)
      ? pChaff * sFeed
      : 0;
    const loss = pLoss;
    const sep = chaffSep * (1 - loss);

    const throughput = Q > EPS ? Math.min(feed, feedCap) : 0;
    const grainIn = throughput * (1 - chaffFrac);
    const chaffIn = throughput * chaffFrac;
    const cleanGrain = grainIn * (1 - loss);
    const chaffOut = chaffIn * chaffSep;
    const lostGrain = grainIn * loss;
    const dirtyGrain = chaffIn * (1 - chaffSep);
    const outGrain = cleanGrain + dirtyGrain;
    const purity = outGrain > EPS ? cleanGrain / outGrain : 0;

    return {
      Q, vAir, chaffFlow, chaffCap, feedCap, load, sFeed,
      pChaff, pLoss, chaffSep, loss, sep,
      throughput, grainIn, chaffIn, cleanGrain, chaffOut,
      lostGrain, dirtyGrain, purity,
    };
  }

  derive() {
    const c = this._core();
    const { C, p, rpm, damper, Q, vAir, vtGrain, vtChaff, chaffFrac, feed } = c;
    const m = this._metrics(Q, feed, chaffFrac, vtGrain, vtChaff);

    const qAir = Q * 60;                                  // m³/min
    const dp = 0.5 * C.rhoAir * vAir * vAir * C.fan.lossCoeff; // Pa
    const pAir = Q * dp / C.fan.etaMech;                  // W
    const pIdle = rpm > 0
      ? C.fan.idlePower * Math.pow(rpm / C.fan.rpmRef, 2)
      : 0;
    const fanPower = pAir + pIdle;

    // 当前风门 / 进料 / 含秕率下的最佳风速与最佳有效分离率（诊断量）。
    let sepBest = 0, bestRpm = 0;
    if (damper > EPS && feed > EPS && chaffFrac > EPS) {
      const rpmPerV = (C.fan.rpmRef * C.fan.ductArea) / (C.fan.Qmax * (damper / 100));
      for (let v = 0.1; v <= 12.0 + 1e-9; v += 0.1) {
        const mm = this._metrics(v * C.fan.ductArea, feed, chaffFrac, vtGrain, vtChaff);
        if (mm.sep > sepBest) {
          sepBest = mm.sep;
          bestRpm = v * rpmPerV;
        }
      }
    }

    const sep = m.sep;
    const loss = m.loss;
    const chaffSep = m.chaffSep;
    const throughput = m.throughput;
    const cleanGrain = m.cleanGrain;
    const chaffOut = m.chaffOut;
    const load = m.load;
    const feedCap = m.feedCap;
    const lowWind = vAir < C.separation.weakV;
    const weak = sep < C.separation.weakSep;

    let status, statusText, statusLevel = 'ok', bottleneck = -1, chainNote;
    if (rpm <= 1e-6) {
      status = 'stop'; statusLevel = 'idle'; bottleneck = 0;
      statusText = '摇柄停着：风扇不转，没有风。';
      chainNote = '瓶颈在<b>手摇</b>：曲柄停着，风扇不转。';
    } else if (!p.blast || damper <= 1e-6) {
      status = 'gate'; statusLevel = 'idle'; bottleneck = 1;
      statusText = '风门关着：风扇空转，气流为零。';
      chainNote = '瓶颈在<b>风扇</b>：风门关着，风扇空转，气流为零。';
    } else if (feed <= 1e-6) {
      status = 'nofeed'; statusLevel = 'idle'; bottleneck = 3;
      statusText = '料斗空着：没有谷料可扇。';
      chainNote = '瓶颈在<b>进料</b>：料斗里没有谷料。';
    } else if (lowWind && weak) {
      status = 'weak'; statusLevel = 'warn'; bottleneck = 2;
      statusText = `风量偏小：风速 ${vAir.toFixed(1)} m/s，有效分离率 ${(sep * 100).toFixed(0)}%，秕谷分不开。`;
      chainNote = `瓶颈在<b>气流</b>：风速 ${vAir.toFixed(1)} m/s，低于把秕糠稳定吹走所需的量。`;
    } else if (load > C.separation.overload) {
      status = 'overload'; statusLevel = 'warn'; bottleneck = 3;
      statusText = `进料过重：含秕 ${p.chaffFrac}%、进料 ${feed.toFixed(0)} kg/h，风选上限 ${feedCap.toFixed(0)} kg/h。`;
      chainNote = `瓶颈在<b>进料</b>：含秕 ${p.chaffFrac}%、进料 ${feed.toFixed(0)} kg/h，超过当前风量的风选上限 ${feedCap.toFixed(0)} kg/h。`;
    } else if (loss > C.separation.overLoss) {
      status = 'over'; statusLevel = 'warn'; bottleneck = 4;
      statusText = `风量过大：风速 ${vAir.toFixed(1)} m/s，谷损率 ${(loss * 100).toFixed(1)}%，谷粒也被吹走。`;
      chainNote = `瓶颈在<b>谷粒</b>：风速 ${vAir.toFixed(1)} m/s，谷粒也开始被吹走。`;
    } else if (weak) {
      status = 'weak'; statusLevel = 'warn'; bottleneck = 2;
      statusText = `风量偏小：风速 ${vAir.toFixed(1)} m/s，有效分离率 ${(sep * 100).toFixed(0)}%，秕谷分不开。`;
      chainNote = `瓶颈在<b>气流</b>：风速 ${vAir.toFixed(1)} m/s，低于把秕糠稳定吹走所需的量。`;
    } else {
      status = 'ok';
      statusText = `风选正常：风速 ${vAir.toFixed(1)} m/s，有效分离率 ${(sep * 100).toFixed(0)}%，谷损率 ${(loss * 100).toFixed(1)}%。`;
      chainNote = '手摇 → 风扇 → 气流 → 进料：风把轻的秕糠吹远，重的谷粒落近处。';
    }

    return {
      // READOUTS 的全部 id
      rpm, qAir, vAir, sep, chaffSep, loss, throughput, feedCap,
      cleanGrain, chaffOut, fanPower,
      // 诊断量
      Q, feed, chaffFrac, chaffFlow: m.chaffFlow, chaffCap: m.chaffCap,
      grainIn: m.grainIn, chaffIn: m.chaffIn,
      lostGrain: m.lostGrain, dirtyGrain: m.dirtyGrain, purity: m.purity,
      load, sFeed: m.sFeed, pChaff: m.pChaff, pLoss: m.pLoss,
      dp, pAir, pIdle, humanPower: C.human.power,
      vtGrain, vtChaff, sepBest, bestRpm,
      // 外壳契约
      status, statusText, statusLevel, bottleneck, chainNote,
    };
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    const target = (Math.max(0, Number(this.p.rpm) || 0) * TAU) / 60;
    // 手摇风扇的转速用一阶惯性跟随；这只是动画，derive() 仍按参数给稳态。
    const tau = 0.5;
    const k = 1 - Math.exp(-dt / tau);
    this.omega += (target - this.omega) * k;
    if (this.omega < 0) this.omega = 0;
    this.theta += this.omega * dt;
    if (this.theta >= TAU) this.theta %= TAU;
    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：把风扇带到当前转速，页面一打开就在转。 */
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
