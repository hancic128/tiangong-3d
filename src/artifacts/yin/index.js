/**
 * 器物：银（灰吹法 / 分金炉）
 * 《天工开物·五金第十四·银》：
 *   礁砂 + 栗木炭 → 土墩炉 → 银隐铅中的团 → 分金炉（虾蟆炉）灰吹 → 生银
 */
import * as data from './data.js';
import { YinSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'yin',
  title: '银',
  chapter: '五金第十四 · 银',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景',   pos: [3.6, 8.8, 18.4], tgt: [-0.9, 0.9, 0.3], clip: false },
    { id: 'ore',      label: '礁砂',   pos: [-5.9, 2.6, 5.0],  tgt: [-7.3, 0.5, 0.30], clip: false },
    { id: 'shaft',    label: '矿井',   pos: [-3.9, 2.9, 3.8],  tgt: [-5.35, 0.8, -0.35], clip: false },
    { id: 'furnace',  label: '土墩炉', pos: [-1.4, 2.8, 5.2],  tgt: [-3.2, 0.90, 0.0], clip: false },
    { id: 'cupel',    label: '分金炉', pos: [3.5, 2.2, 5.0],   tgt: [1.55, 0.60, 0.05], clip: false },
    { id: 'silver',   label: '成银',   pos: [6.3, 2.4, 4.8],   tgt: [5.2, 0.7, 0.2], clip: false },
    { id: 'section',  label: '剖视',   pos: [0.6, 2.8, 7.4],   tgt: [-0.5, 0.90, 0.0], clip: true },
  ],
  // 沿 Z 切：保留 z ≤ 切面的后半，从 +Z 看进去可看见土墩炉膛与分金炉内的坩。
  clip: { min: -0.9, max: 0.9, def: 0.15 },
};
