/**
 * 花机（提花织机）仿真
 *
 * 核心模型（除注明外均为复原值 E，参数来源见 data.js 的 CONST 注释）：
 *
 *  1. 花本 = 一个 rows × cols 的 0/1 矩阵
 *       行 r = 第 r 梭（纬）
 *       列 c = 第 c 根经线
 *       1 = 这一梭把这根经线提起
 *     织造时，每完成一梭，行号就向下一行走；走到 rows 再回到 0。
 *     所以「行数」是程序长度（循环周期），「列数」是经线数。
 *
 *  2. 梭口、投梭与打纬
 *     原来是一个离散事件过程。本仿真把它写成「连续时间 + 离散投梭」：
 *       每投一梭，读花本一行，提起对应经线，梭子穿过，打纬，布面前进一格。
 *     动画相位 pickPhase ∈ [0,1)，由投梭间隔驱动；build 用它来移动梭子与筘。
 *
 *  3. 三个速度上限（串联，取最小值）
 *       踏板/主轴   rpm           转/分（1 转 = 1 梭）
 *       投梭上限    60 / (筘幅/梭速 + 接梭时间)
 *       提综上限    60 / (提综固定时间 + 每次提经附加时间 × 平均每行提经数)
 *     实际投梭 = min(rpm, 投梭上限, 提综上限)。
 *     谁最小，bottleneck 就指向 CHAIN 里的哪一环。
 *
 *  4. 产量
 *       日产量（寸/日）= 实际投梭 × 60 × 日作时数 ÷ 每寸打纬数
 *       织速（cm/h）  = 实际投梭 × 60 ÷ 每寸打纬数 × 3.2 cm/寸
 *       图案循环长（cm）= 花本行数 ÷ 每寸打纬数 × 3.2
 *
 *  5. 单梭模式
 *     把 single 从 0 切到 1 时，只执行一次「投一梭」；保持 1 不再自动投。
 *     切回 0 恢复连织。这样学生可以一行一行对照「花本第 n 行」与「布面」。
 *
 *  注意：真实提花机还有梭口清晰度、经线张力/断头、花本换本、提花人配合等
 *  因素。本模型只保留「程序 → 提综 → 布面」的主链，其他为教学简化（E）。
 */
import { CONST, makeBook, BOOKS } from './data.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export class HuajiSim {
  constructor(params = {}) {
    this.p = {
      book: 1,
      rows: 16,
      warpDensity: 12,
      weftDensity: 120,
      rpm: 40,
      shuttle: 1.0,
      single: 0,
      ...params,
    };

    // 契约要求的运动/时间状态
    this.theta = 0;
    this.omega = 0;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;

    // 花机自己的离散状态
    this.woven = 0;          // 已完成的投梭数（布面行数）
    this.pickAccum = 0;      // 连续模式下尚未完成的那一梭（0..1）
    this._singleLatch = false;
    this.book = null;

    this._rebuildBook();
  }

  set(key, value) {
    const prevSingle = !!this.p.single;
    this.p[key] = value;

    if (key === 'book' || key === 'rows' || key === 'warpDensity') {
      this._rebuildBook();
    }

    // 单梭：关掉时复位锁存；从关到开时也复位，保证下一次 step 投一梭。
    if (key === 'single') {
      if (!value || !prevSingle) this._singleLatch = false;
    }
  }

  _config() {
    const p = this.p;
    const bookId = clamp(Math.round(Number(p.book) || 1), 1, BOOKS.length);
    // UI 的范围是 4–32；这里放宽到 1，便于测试与外部调用，但不允许 0。
    const rows = clamp(Math.round(Number(p.rows) || 1), 1, 256);
    const warpDensity = Math.max(0.01, Number(p.warpDensity) || CONST.loom.warpDensityDef);
    const cols = clamp(Math.round(CONST.loom.widthCun * warpDensity), 1, 512);
    return { bookId, rows, cols };
  }

  _rebuildBook() {
    const { bookId, rows, cols } = this._config();
    this.book = makeBook(bookId, rows, cols);
    this.patternRows = this.book.rows;
    this.warpCount = this.book.cols;
  }

  /** 当前「要织的那一行」：0 基行号、行 bits、提经根数。 */
  _rowInfo() {
    const book = this.book;
    const rowIndex = ((this.woven % book.rows) + book.rows) % book.rows;
    return {
      book,
      rowIndex,
      rowBits: book.data[rowIndex],
      liftCount: book.rowSums[rowIndex],
    };
  }

  /**
   * 三个速度上限。rpm 与投梭、提综串联，实际投梭取最小。
   * 返回 capacity（梭/分）与造成限制的环节。
   */
  _rates() {
    const p = this.p, C = CONST;
    const rpm = Math.max(0, Number(p.rpm) || 0);
    const shuttleSpeed = Math.max(0.01, Number(p.shuttle) || C.shuttle.speedDef);
    const shuttleLimit = 60 / (C.shuttle.widthM / shuttleSpeed + C.shuttle.handleTime);

    const book = this.book;
    const avgLift = book.rows > 0 ? book.totalOnes / book.rows : 0;
    const harnessLimit = 60 / (C.harness.handleTime + C.harness.perLift * avgLift);

    const capacity = Math.min(rpm, shuttleLimit, harnessLimit);

    let bottleneck = -1;
    if (rpm > 0) {
      if (shuttleLimit < harnessLimit - 1e-9) {
        if (shuttleLimit < rpm - 1e-9) bottleneck = 3;   // 梭
      } else if (harnessLimit < rpm - 1e-9) {
        bottleneck = 1;                                  // 综
      }
    }

    return { rpm, shuttleSpeed, shuttleLimit, harnessLimit, capacity, avgLift, bottleneck };
  }

  derive() {
    const C = CONST, p = this.p;
    const { book, rowIndex, rowBits, liftCount } = this._rowInfo();
    const rates = this._rates();

    const weftDensity = Math.max(1, Number(p.weftDensity) || C.loom.weftDensityDef);
    const warpDensity = Math.max(0.01, Number(p.warpDensity) || C.loom.warpDensityDef);
    const single = !!p.single;

    const rows = book.rows;
    const cols = book.cols;
    const rowNow = rowIndex + 1;
    const pickRate = single ? 0 : rates.capacity;        // 实际连续产量（单梭模式下为 0）

    const cycleCm = rows / weftDensity * C.cunCm;
    const cunPerDay = pickRate * 60 * C.day.workHours / weftDensity;
    const cmPerHour = pickRate * 60 / weftDensity * C.cunCm;

    let status, statusText, statusLevel = 'ok', bottleneck = -1, chainNote;

    if (single) {
      status = 'single';
      statusLevel = 'idle';
      bottleneck = -1;
      statusText = `单梭：每切一次投一梭，花本第 ${rowNow} / ${rows} 行已就位。切回「连织」继续自动投梭。`;
      chainNote = '花本 → 综 → 经线 → 梭 → 布面：单梭模式便于一行一行核对程序与布面。';
    } else if (rates.rpm <= 1e-9) {
      status = 'stop';
      statusLevel = 'idle';
      bottleneck = -1;
      statusText = `转速为 0：踏板停，梭不动；花本停在第 ${rowNow} / ${rows} 行。`;
      chainNote = '主轴不转，链上每一环都停着。提高「踏板 / 主轴转速」或切到单梭，就可以继续。';
    } else if (rates.bottleneck === 3) {
      status = 'shuttle';
      statusLevel = 'warn';
      bottleneck = 3;
      statusText = `投梭跟不上：投梭上限 ${rates.shuttleLimit.toFixed(1)} 梭/分，低于踏板 ${rates.rpm.toFixed(0)} 转/分。`;
      chainNote = '瓶颈在<b>梭</b>：花本、综、经线都已就位，梭子却来不及穿过筘幅。提高投梭速度，或减小筘幅。';
    } else if (rates.bottleneck === 1) {
      status = 'harness';
      statusLevel = 'warn';
      bottleneck = 1;
      statusText = `提综跟不上：这本花本平均每行提 ${rates.avgLift.toFixed(1)} 根经，提综上限 ${rates.harnessLimit.toFixed(1)} 梭/分，低于踏板 ${rates.rpm.toFixed(0)} 转/分。`;
      chainNote = '瓶颈在<b>综</b>：这一本花本平均每行要提的经线太多，提花人（或提综机构）跟不上踏板。换一本平均提经更少的花本，或降低转速。';
    } else {
      status = 'ok';
      statusText = `织造正常：花本第 ${rowNow} / ${rows} 行，提经 ${liftCount} 根，实际投梭 ${rates.capacity.toFixed(1)} 梭/分。`;
      chainNote = '花本 → 综 → 经线 → 梭 → 布面：一行一行，把程序织成布。';
    }

    return {
      // READOUTS 的全部 id
      rpm: rates.rpm,
      pickRate,
      rowNow,
      patternRows: rows,
      liftCount,
      warpCount: cols,
      weftDensity,
      cycleCm,
      cunPerDay,
      cmPerHour,
      shuttleLimit: rates.shuttleLimit,
      harnessLimit: rates.harnessLimit,

      // 供 build 更新花本 / 布面 / 综的当前状态
      rowIndex,
      rowBits,
      rowsWoven: this.woven,
      pickPhase: single ? 0 : this.pickAccum,
      bookId: book.bookId,
      bookName: book.name,
      bookDesc: book.desc,

      // 附加诊断量（供思考题与测试）
      capacity: rates.capacity,
      avgLiftCount: rates.avgLift,
      liftFrac: liftCount / cols,
      warpDensity,
      widthCun: C.loom.widthCun,
      widthCm: C.loom.widthCm,
      picksPerCun: weftDensity,
      weftPerCm: weftDensity / C.cunCm,
      cyclePicks: rows,
      pickInterval: rates.capacity > 0 ? 60 / rates.capacity : Infinity,
      theta: this.theta,
      omega: single ? 0 : this.omega,
      time: this.time,

      status,
      statusText,
      statusLevel,
      bottleneck,
      chainNote,
    };
  }

  /** 直接完成一次投梭（测试或「单梭」用）。 */
  pickOnce() {
    this.woven += 1;
    this.theta = (this.theta + TAU) % TAU;
    return this.woven;
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    if (this.paused || dt <= 0) return;

    // —— 单梭：切到 1 的那一次只投一梭 ——
    if (this.p.single) {
      if (!this._singleLatch) {
        this._singleLatch = true;
        this.woven += 1;
        this.theta = (this.theta + TAU) % TAU;
      }
      this.pickAccum = 0;
      this.omega = 0;
      this.time += dt;
      return;
    }
    this._singleLatch = false;

    const rates = this._rates();
    const f = rates.capacity;                 // 梭/分

    if (!(f > 1e-9)) {
      this.omega = 0;
      this.pickAccum = 0;
      this.time += dt;
      return;
    }

    // 主轴角速度（rad/s）；theta 只用于外观，与投梭数同相位即可。
    this.omega = (f / 60) * TAU;
    this.pickAccum += (f / 60) * dt;

    let n = Math.floor(this.pickAccum + 1e-9);
    if (n > 0) {
      // 大 dt 时限制一次推进，避免极端卡死；正常帧率不会触发。
      n = Math.min(n, 4096);
      this.pickAccum -= n;
      if (this.pickAccum < 0) this.pickAccum = 0;
      this.woven += n;
    }

    this.theta = (this.theta + (f / 60) * dt * TAU) % TAU;
    this.time += dt;
  }

  drainImpacts() { return []; }

  /** 预热：页面一打开，布面已经有若干行花纹。 */
  spinUp(seconds = 60) {
    const ts = this.timeScale;
    this.timeScale = 1;
    const dt = 1 / 120;
    const n = Math.round(seconds / dt);
    for (let i = 0; i < n; i++) this.step(dt);
    this.timeScale = ts;
    this.theta = ((this.theta % TAU) + TAU) % TAU;
  }
}
