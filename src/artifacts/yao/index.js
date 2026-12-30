/**
 * 器物：窑（陶埏）
 * 《天工开物·陶埏第七》
 */
import * as data from './data.js';
import { YaoSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'yao',
  title: '窑（陶埏）',
  chapter: '陶埏第七',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景',   pos: [0.6, 6.2, 13.0],  tgt: [0.2, 1.2, 0.0],  clip: false },
    { id: 'blank',    label: '画坯',   pos: [-2.2, 2.6, 4.2],  tgt: [-2.6, 0.9, 0.35], clip: false },
    { id: 'glaze',    label: '施釉',   pos: [-1.5, 2.1, 4.2],  tgt: [-0.75, 0.7, 1.3], clip: false },
    { id: 'kiln',     label: '窑',     pos: [4.6, 3.2, 5.2],   tgt: [1.2, 1.4, -0.2],  clip: false },
    { id: 'fire',     label: '火膛',   pos: [1.2, 1.7, 4.8],   tgt: [1.2, 0.65, 1.0],  clip: false },
    { id: 'flue',     label: '烟窗',   pos: [3.6, 3.7, 3.6],   tgt: [1.2, 2.3, -0.2],  clip: false },
    { id: 'section',  label: '剖视',   pos: [6.2, 2.8, 3.6],   tgt: [1.0, 1.2, 0.0],   clip: true  },
  ],
  clip: { min: 0.1, max: 2.4, def: 1.05 },
};
