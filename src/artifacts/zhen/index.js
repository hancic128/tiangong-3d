/**
 * 器物：针
 * 《天工开物·锤锻第十 · 针》
 */
import * as data from './data.js';
import { ZhenSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'zhen',
  title: '针',
  chapter: '锤锻第十 · 针',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景', pos: [7.6, 3.9, 9.8], tgt: [0.0, 1.0, 0.0], clip: false },
    { id: 'wire', label: '线卷', pos: [-3.6, 2.2, 3.2], tgt: [-4.25, 1.02, 0.0], clip: false },
    { id: 'die', label: '拉丝模', pos: [-4.45, 1.85, 1.75], tgt: [-2.7, 1.13, 0.0], clip: false },
    { id: 'file', label: '锉与磨', pos: [-0.45, 1.85, 2.65], tgt: [-0.65, 1.05, 0.0], clip: false },
    { id: 'punch', label: '穿鼻', pos: [0.95, 1.62, 2.35], tgt: [0.63, 0.98, 0.06], clip: false },
    { id: 'quench', label: '釜与水', pos: [2.45, 1.82, 2.9], tgt: [2.45, 1.02, 0.05], clip: false },
    { id: 'needle', label: '成针', pos: [4.1, 1.6, 2.4], tgt: [3.78, 0.93, 0.0], clip: false },
    { id: 'section', label: '剖视', pos: [-2.7, 1.75, 3.15], tgt: [-2.7, 1.2, 0.0], clip: true },
  ],
  // 沿 z 方向剖切：保留 z ≤ 切面的后半，从 +Z 看进去可看见模片与线的剖面。
  clip: { min: -0.9, max: 0.9, def: 0.0 },
};
