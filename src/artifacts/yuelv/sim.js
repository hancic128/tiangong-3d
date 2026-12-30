/**
 * 《乐律》缺卷 仿真
 *
 * 律学部分（A 文献 / C 现代律学；形制与视觉为 E 复原）：
 *
 *  1. 三分损益
 *     从黄钟 len0（律寸）出发，按隔八相生的次序生律：
 *       三分损一（下生）：管长 ×2/3，频率 ×3/2
 *       三分益一（上生）：管长 ×4/3，频率 ×3/4
 *     哪一步用损/益，按《梦溪笔谈·乐律一》的阴阳规则：
 *       自子至巳（音高序号 0..5）为阳 → 下生；
 *       自午至亥（音高序号 6..11）为阴 → 上生。
 *     所以操作并非机械地交替：蕤宾（午）生大吕仍是上生。
 *     生成次序：黄钟→林钟→太簇→南吕→姑洗→应钟→蕤宾→大吕→
 *               夷则→夹钟→无射→仲吕。
 *     管长在此过程中始终落在八度内（min 4.741 寸，max 9 寸），无需再归一。
 *
 *  2. 频率与十二平均律
 *     ratio = len0 / len（同属一个八度内，黄钟=1）
 *     freq = f0 * ratio                         （f0 是黄钟的现代基准，可调）
 *     tetFreq = f0 * 2^(pitchIndex/12)          （第 k 个半音的 12-TET 参照）
 *     cents = 1200 * log2(ratio / 2^(pitchIndex/12))
 *     纯五度 = 1200 * log2(3/2) = 701.955 音分
 *     五度圈差 = 1200 * log2((3/2)^12 / 2^7) = 23.460 音分
 *     仲吕再损一：len = 仲吕 × 2/3，按八度折算；比黄钟高 23.46 音分。
 *
 *  3. 旋宫（五声）
 *     以选中律为宫，五声在音高序号上偏移 0,2,4,7,9。
 *     宫→徵：前 11 个宫 = 701.955 音分（纯五度）；宫=仲吕 = 678.495（狼五度）。
 *
 *  4. 声波可视化
 *     theta / omega 是慢放的视觉相位 / 角频率，不是声学频率：
 *       omega = 2π * visualHz * ratio
 *       k = 2π * waveBaseCycles * ratio / waveLen（build 里用 derive().waveK）
 *     相位速度 omega/k = 常数：同一声速下，频率越高波长越短、波越密。
 *
 *  5. 自动轮播
 *     按生成次序每 autoDwell 秒换一律（实时，不随 timeScale 缩放）。
 */
import {
  CONST, computeLus, scaleForGong, GENERATION_PITCH_INDICES, GEN_STEP_BY_PITCH,
} from './data.js';

const TAU = Math.PI * 2;

const clampLu = (v) => Math.max(0, Math.min(11, Math.round(Number(v) || 0)));

export class YuelvSim {
  constructor(params = {}) {
    this.p = {
      f0: CONST.f0,
      len0: CONST.len0,
      lu: 0,
      auto: 0,
      sound: 0,
      scale: 1,
      cents: 1,
      ...params,
    };
    this.p.lu = clampLu(this.p.lu);
    this.theta = 0;
    this.omega = 0;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
    this._autoT = 0;
    this._autoGen = GEN_STEP_BY_PITCH[this.p.lu];
    this._refreshOmega();
  }

  _refreshOmega() {
    const lus = computeLus(this.p.len0);
    const lu = clampLu(this.p.lu);
    this.omega = TAU * CONST.visualHz * lus[lu].ratio;
  }

  set(key, value) {
    if (key === 'lu') {
      this.p.lu = clampLu(value);
      this._autoGen = GEN_STEP_BY_PITCH[this.p.lu];
      this._autoT = 0;
      this._refreshOmega();
      return;
    }
    if (key === 'auto') {
      this.p.auto = value ? 1 : 0;
      if (this.p.auto) {
        this._autoGen = GEN_STEP_BY_PITCH[clampLu(this.p.lu)];
        this._autoT = 0;
      }
      return;
    }
    if (key === 'f0' || key === 'len0') {
      const v = Number(value);
      this.p[key] = Number.isFinite(v) ? v : this.p[key];
      if (key === 'len0') this._refreshOmega();
      return;
    }
    this.p[key] = value;
  }

  /**
   * 返回 READOUTS 的全部 id + 状态/链条 + 供 build 使用的数组。
   */
  derive() {
    const lus = computeLus(this.p.len0);
    const luIndex = clampLu(this.p.lu);
    const sel = lus[luIndex];
    const scale = scaleForGong(luIndex, lus);
    const gongFifth = scale[3].intervalCents;
    const fifth = CONST.pureFifthCents;
    const comma = CONST.commaCents;

    // 仲吕再损一：落在黄钟的八度内，但差一个五度圈差。
    const zhonglv = lus[5];
    let closureLen = zhonglv.len * (2 / 3);
    if (closureLen < this.p.len0 / 2) closureLen *= 2;
    const closureCents = 1200 * Math.log2(this.p.len0 / closureLen);

    const wolf = Math.abs(gongFifth - fifth) > 1;
    const freq = this.p.f0 * sel.ratio;
    const tetFreq = this.p.f0 * Math.pow(2, sel.pitchIndex / 12);
    const lenCm = sel.len * CONST.cunCm;
    const waveK = TAU * CONST.layout.waveBaseCycles * sel.ratio / CONST.layout.waveLen;
    const omega = TAU * CONST.visualHz * sel.ratio;

    const mapping = `宫${scale[0].name}、商${scale[1].name}、角${scale[2].name}、徵${scale[3].name}、羽${scale[4].name}`;
    const sign = (v) => (v >= 0 ? '+' : '') + v.toFixed(2);

    let status, statusText, statusLevel = 'ok', bottleneck = -1, chainNote;
    if (wolf) {
      status = 'wolf';
      statusLevel = 'warn';
      bottleneck = 2; // 链上的「十二律」：五度圈在这里合不上
      statusText = `仲吕为宫：宫→徵 ${gongFifth.toFixed(2)} 音分，比纯五度少 ${(fifth - gongFifth).toFixed(2)} 音分；仲吕再损一得 ${closureLen.toFixed(3)} 寸，比黄钟高 ${comma.toFixed(2)} 音分——不能还宫。`;
      chainNote = `五声：${mapping}。十二平均律把五度压成 700 音分，所以能闭合；三分损益保留 ${fifth.toFixed(2)} 音分，十二步就差出 ${comma.toFixed(2)} 音分。`;
    } else {
      status = 'ok';
      statusText = `${sel.name}（第 ${sel.genStep} 步，${sel.genOp}）：律管 ${sel.len.toFixed(3)} 寸 · ${freq.toFixed(2)} Hz · 相对平均律 ${sign(sel.cents)} 音分。`;
      chainNote = `以${sel.name}为宫：${mapping}。`;
    }
    if (this.paused) {
      status = 'paused';
      statusLevel = 'idle';
      statusText = `已暂停 · ${statusText}`;
    }

    return {
      // READOUTS 全部 id
      freq,
      cents: sel.cents,
      len: sel.len,
      lenCm,
      ratio: sel.ratio,
      tetFreq,
      gen: sel.genStep,
      fifth,
      gongFifth,
      comma,
      // 状态与链条
      status,
      statusText,
      statusLevel,
      bottleneck,
      chainNote,
      // 诊断 / 供 build 使用
      luIndex,
      sel,
      lus,
      scale,
      wolf,
      closureLen,
      closureCents,
      waveK,
      waveCycles: CONST.layout.waveBaseCycles * sel.ratio,
      omega,
    };
  }

  step(dtRaw) {
    if (this.paused || dtRaw <= 0) return;
    const dt = dtRaw * this.timeScale;
    if (dt <= 0) return;

    this._refreshOmega();

    // 自动轮播按实时走；暂停时上面已返回。
    if (this.p.auto) {
      this._autoT += dtRaw;
      let changed = false;
      while (this._autoT >= CONST.autoDwell) {
        this._autoT -= CONST.autoDwell;
        this._autoGen = (this._autoGen + 1) % 12;
        this.p.lu = GENERATION_PITCH_INDICES[this._autoGen];
        changed = true;
      }
      if (changed) this._refreshOmega();
    }

    this.theta = (this.theta + this.omega * dt) % TAU;
    this.time += dt;
  }

  drainImpacts() { return []; }

  /**
   * 预热：本件没有机械惯性；按 seconds 推进慢放相位和时间，
   * 但不触发自动轮播（避免打开页面就跳律）。
   */
  spinUp(seconds = 2) {
    const ts = this.timeScale;
    const auto = this.p.auto;
    this.timeScale = 1;
    this.p.auto = 0;
    const dt = 1 / 120;
    const n = Math.max(0, Math.round(Math.min(seconds, 120) / dt));
    for (let i = 0; i < n; i++) this.step(dt);
    this.p.auto = auto;
    this.timeScale = ts;
    this.theta %= TAU;
  }
}
