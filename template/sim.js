/**
 * 【器物模板】仿真类。
 *
 * 界面外壳需要的最小接口（目前是水碓的形状，第二件做完会再收敛）：
 *
 *   构造          new MySim()            —— 初始化默认参数
 *   参数          .p                     —— 参数字典，键与 PARAM_DEFS.id 对应
 *                 .set(key, value)       —— 修改参数（涉及几何变化的自行 rebuild）
 *   时间          .time .timeScale .paused .theta
 *   步进          .step(dt)              —— 推进一帧
 *   派生          .derive()              —— 返回读数对象，至少含：
 *                   Q, P, rpm, fImpact, Wlift, hHead, tauMax, tauPeak,
 *                   duty, fallT, nCams, ratio, kgPerDay, status
 *   事件          .drainImpacts()        —— 取出并清空本帧撞击事件（可返回 []）
 *   运动件        .pestles[]             —— { height, state, ... }，供 build 摆位
 *   预热          .spinUp(seconds)       —— 可选
 */
import { CONST } from './data.js';

export class MySim {
  constructor() {
    this.p = { /* 默认参数 */ };
    this.theta = 0;
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
    this.pestles = [];
  }

  set(key, value) { this.p[key] = value; }

  derive() {
    return { /* 读数 */ };
  }

  step(dt) {
    // 这里的物理必须能自证：写清用了什么公式、为什么是这个量级。
    // 用 test/<id>.test.mjs 做量纲与单调性断言。
    this.time += dt * this.timeScale;
  }

  drainImpacts() { return []; }
}
