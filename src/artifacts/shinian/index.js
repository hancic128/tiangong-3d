/**
 * 器物：石碾
 * 《天工开物·粹精第四·攻稻》
 */
import * as data from './data.js';
import { ShinianSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'shinian',
  title: '石碾',
  chapter: '粹精第四 · 攻稻',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景', pos: [6.2, 4.1, 7.0], tgt: [0.2, 0.8, 0.1], clip: false },
    { id: 'roller', label: '转轮', pos: [2.9, 1.75, 3.3], tgt: [0.55, 0.85, 0.1], clip: false },
    { id: 'pan', label: '碾盘', pos: [3.6, 3.3, 4.4], tgt: [0, 0.9, 0], clip: false },
    { id: 'arm', label: '挽盘与牛', pos: [5.2, 2.7, 4.8], tgt: [1.0, 0.95, 0.1], clip: false },
    { id: 'sieve', label: '筛', pos: [5.4, 2.3, 4.6], tgt: [3.5, 0.6, 1.6], clip: false },
    { id: 'section', label: '剖视', pos: [3.9, 2.2, 4.4], tgt: [0.2, 0.85, 0.1], clip: true },
  ],
  clip: { min: -2.2, max: 2.4, def: 0.02 },
};
