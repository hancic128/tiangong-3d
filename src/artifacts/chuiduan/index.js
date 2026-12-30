/**
 * 器物：锤锻
 * 《天工开物·锤锻第十》
 */
import * as data from './data.js';
import { ChuiduanSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'chuiduan',
  title: '锤锻',
  chapter: '锤锻第十',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景', pos: [8.0, 4.2, 10.2], tgt: [0.0, 1.0, 0.0], clip: false },
    { id: 'furnace', label: '锻炉', pos: [-0.4, 2.4, 4.4], tgt: [-2.55, 0.95, -0.2], clip: false },
    { id: 'hammer', label: '锤与砧', pos: [3.4, 2.6, 4.4], tgt: [0.75, 1.35, 0.15], clip: false },
    { id: 'quench', label: '水桶', pos: [4.7, 2.3, 4.0], tgt: [2.65, 0.7, 0.62], clip: false },
    { id: 'product', label: '成器', pos: [6.8, 2.3, 4.2], tgt: [4.35, 0.85, -0.15], clip: false },
    { id: 'section', label: '剖视', pos: [1.2, 2.2, 5.2], tgt: [-1.3, 0.9, -0.2], clip: true },
  ],
  // 沿 z 方向剖切：保留 z ≤ 切面的后半，从 +Z 看进去可看见炉膛内壁与火。
  clip: { min: -1.3, max: 0.9, def: -0.02 },
};
