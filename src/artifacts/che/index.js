/**
 * 器物：车
 * 《天工开物·舟车第九 · 车》。
 */
import * as data from './data.js';
import { CheSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'che',
  title: '车',
  chapter: '舟车第九 · 车',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景', pos: [7.0, 4.2, 9.4], tgt: [1.5, 1.15, 0], clip: false },
    { id: 'wheel',    label: '轮',   pos: [2.6, 1.9, 4.6],  tgt: [0.0, 0.85, 0.55], clip: false },
    { id: 'draft',    label: '辕畜', pos: [6.0, 2.8, 5.4],  tgt: [2.7, 1.15, 0], clip: false },
    { id: 'cargo',    label: '载',   pos: [2.4, 3.4, 3.8],  tgt: [0.0, 1.5, 0], clip: false },
    { id: 'section',  label: '剖视', pos: [3.4, 2.4, 5.2],  tgt: [0.0, 1.1, 0], clip: true  },
  ],
  // 剖切面是世界 Z = 0（车的纵中剖面）；相机在 +Z，切掉近侧，露出轴、毂与箱内货物。
  clip: { min: -0.9, max: 0.9, def: 0.0 },
};
