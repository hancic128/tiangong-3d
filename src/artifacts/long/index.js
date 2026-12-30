/**
 * 器物：砻（稻谷脱壳）
 * 《天工开物·粹精第四·攻稻》
 */
import * as data from './data.js';
import { LongSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'long',
  title: '砻（脱壳）',
  chapter: '粹精第四 · 攻稻',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景',   pos: [3.20, 2.30, 3.90], tgt: [0.00, 0.82, 0.05], clip: false },
    { id: 'hopper',   label: '受谷口', pos: [1.75, 2.45, 2.55], tgt: [0.00, 1.02, 0.02], clip: false },
    { id: 'teeth',    label: '齿与间隙', pos: [1.80, 1.32, 2.20], tgt: [0.00, 0.74, 0.00], clip: false },
    { id: 'output',   label: '出米出壳', pos: [2.30, 1.35, 2.95], tgt: [0.20, 0.58, 0.28], clip: false },
    { id: 'sieve',    label: '筛',     pos: [2.85, 1.45, 2.95], tgt: [1.30, 0.36, 0.75], clip: false },
    { id: 'section',  label: '剖视',   pos: [0.05, 1.35, 3.15], tgt: [0.00, 0.80, 0.00], clip: true },
  ],
  clip: { min: -0.95, max: 0.95, def: 0.0 },
};
