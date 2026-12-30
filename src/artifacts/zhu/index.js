/**
 * 器物：朱（朱砂）
 * 《天工开物·丹青第十六·朱》
 */
import * as data from './data.js';
import { ZhuSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'zhu',
  title: '朱（朱砂）',
  chapter: '丹青第十六 · 朱',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景',   pos: [2.2, 6.2, 14.6],  tgt: [0.0, 1.1, -0.2],  clip: false },
    { id: 'ore',      label: '矿脉',   pos: [-5.0, 3.2, 5.8],  tgt: [-6.2, 1.2, -1.0], clip: false },
    { id: 'grind',    label: '碾槽',   pos: [-2.1, 2.5, 4.9],  tgt: [-3.55, 0.8, 0.0], clip: false },
    { id: 'vat',      label: '水飞',   pos: [-0.7, 2.7, 5.3],  tgt: [-0.25, 0.9, 0.15], clip: false },
    { id: 'settle',   label: '澄浸',   pos: [1.9, 2.4, 4.8],   tgt: [1.55, 0.8, 0.15], clip: false },
    { id: 'pigment',  label: '成朱',   pos: [4.0, 2.6, 4.8],   tgt: [3.35, 0.8, 0.15], clip: false },
    { id: 'silver',   label: '银朱',   pos: [5.7, 2.5, 4.4],   tgt: [5.35, 0.8, -1.35], clip: false },
    { id: 'section',  label: '剖视',   pos: [0.8, 2.4, 6.8],   tgt: [0.0, 0.9, 0.1],   clip: true  },
  ],
  // 沿 z 切：从 +z 看进去，切掉前半，露出水飞缸与澄浸缸的内部。
  clip: { min: -1.3, max: 1.3, def: 0.35 },
};
