/**
 * 器物：炼铁（生熟炼铁炉）
 * 《天工开物·五金第十四·铁》：
 *   铁矿 + 木炭 → 生铁炉 → 生铁 → 方塘炒铁 → 熟铁
 */
import * as data from './data.js';
import { LiantieSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'liantie',
  title: '炼铁',
  chapter: '五金第十四 · 铁',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景',   pos: [4.8, 6.2, 11.0], tgt: [-1.5, 0.8, 0.0], clip: false },
    { id: 'ore',      label: '矿炭',   pos: [-3.0, 4.6, 6.5],  tgt: [-6.2, 0.4, 0.5], clip: false },
    { id: 'furnace',  label: '生铁炉', pos: [0.6, 3.0, 6.2],  tgt: [-2.5, 1.3, 0.0], clip: false },
    { id: 'tap',      label: '出铁口', pos: [-0.2, 2.0, 4.4], tgt: [-1.2, 0.75, 0.0], clip: false },
    { id: 'puddle',   label: '炒铁炉', pos: [3.4, 2.6, 5.8],  tgt: [0.55, 0.62, 0.0], clip: false },
    { id: 'ingot',    label: '熟铁块', pos: [5.8, 2.5, 5.4],  tgt: [2.75, 0.45, 0.35], clip: false },
    { id: 'section',  label: '剖视',   pos: [1.6, 2.9, 6.4],  tgt: [-0.9, 1.05, 0.0], clip: true  },
  ],
  // 沿 Z 切：保留 z ≤ 切面的后半，从 +Z 看进去可看见炉膛与方塘内部。
  clip: { min: -0.9, max: 0.9, def: 0.15 },
};
