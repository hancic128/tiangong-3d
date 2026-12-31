/**
 * 器物：铸钱
 * 《天工开物·冶铸第八·钱》
 *   铜铅配料 → 母钱百文 → 空匡翻砂 → 熔罐洪炉 → 逐一倾入 → 冷定开匡
 *   → 摘断 → 先锉边沿、后锉平面 → 钱
 */
import * as data from './data.js';
import { ZhuQianSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'zhuqian',
  title: '铸钱',
  chapter: '冶铸第八 · 钱',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景', pos: [2.2, 6.6, 17.0],  tgt: [-1.0, 0.85, 0.0],  clip: false },
    { id: 'alloy',   label: '铜铅', pos: [-6.1, 1.55, 3.4], tgt: [-7.5, 0.35, 0.35], clip: false },
    { id: 'mother',  label: '母钱', pos: [-4.9, 1.75, 3.0], tgt: [-6.3, 0.80, 0.15], clip: false },
    { id: 'sand',    label: '翻砂', pos: [-2.9, 1.85, 3.3], tgt: [-4.3, 0.35, 0.0],  clip: false },
    { id: 'furnace', label: '熔炉', pos: [-0.3, 2.05, 3.9], tgt: [-2.35, 0.95, -0.25], clip: false },
    { id: 'pour',    label: '浇铸', pos: [1.7, 2.05, 3.4],  tgt: [-0.55, 0.75, 0.0], clip: false },
    { id: 'cool',    label: '钱树', pos: [3.3, 1.85, 3.2],  tgt: [1.5, 0.75, 0.0],   clip: false },
    { id: 'file',    label: '锉边', pos: [5.2, 1.85, 3.0],  tgt: [3.55, 0.95, 0.0],  clip: false },
    { id: 'coin',    label: '成钱', pos: [7.1, 1.60, 2.9],  tgt: [5.75, 0.45, 0.0],  clip: false },
    { id: 'section', label: '剖视', pos: [1.2, 2.85, 7.6],  tgt: [0.1, 0.80, -0.05], clip: true },
  ],
  // 沿 z 方向剖切：保留 z ≤ 切面的后半，从 +Z 看进去可同时看见炉膛、坩埚、砂型与钱树。
  clip: { min: -1.2, max: 1.2, def: 0.08 },
};
