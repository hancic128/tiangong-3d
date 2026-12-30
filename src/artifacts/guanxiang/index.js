/**
 * 器物：《观象》缺卷
 * 《天工开物·自序》：「《观象》、《乐律》二卷，其道太精，自揣非吾事，故临梓删去。」
 *
 * 原卷不传。本件以「天球仪 + 恒星岁差 + 地平观测」作现代教学重建，
 * 证据边界见 data.js 的 META / SOURCES。
 */
import * as data from './data.js';
import { GuanxiangSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'guanxiang',
  title: '《观象》缺卷',
  chapter: '序言 · 临梓删去',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景', pos: [10.8, 7.0, 14.2], tgt: [0, 0.4, 0], clip: false },
    { id: 'target',   label: '天狼', pos: [-8.2, 7.0, 15.0],  tgt: [-1.7, 3.0, 3.2], clip: false },
    { id: 'pole',     label: '天极', pos: [0.0, 5.6, -12.0], tgt: [0, 2.5, -4.4], clip: false },
    { id: 'horizon',  label: '地平', pos: [12.2, 3.4, 6.0],  tgt: [0, 0.6, 0], clip: false },
    { id: 'section',  label: '剖视', pos: [9.2, 5.2, 13.2],  tgt: [0, 0.6, 0], clip: true },
  ],
  // 沿 z 剖切：法向 (0,0,−1)，切掉 z > 切面（南侧、靠近镜头的一半），
  // 露出里面的天顶轴、天极轴、赤道/黄道/子午圈的截面。
  clip: { min: -5.5, max: 5.5, def: 0 },
};
