/**
 * 器物：砖瓦（陶埏第七）
 * 《天工开物·陶埏第七》的「瓦」「砖」两篇
 */
import * as data from './data.js';
import { ZhuanwaSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'zhuanwa',
  title: '砖瓦',
  chapter: '陶埏第七',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景',   pos: [5.4, 6.2, 18.0],  tgt: [-1.5, 1.0, 0.0],  clip: false },
    { id: 'mud',      label: '泥',     pos: [-7.3, 2.2, 4.5],  tgt: [-7.2, 0.7, -0.2], clip: false },
    { id: 'mould',    label: '坯',     pos: [-4.9, 2.0, 4.3],  tgt: [-4.9, 0.8, 0.6],  clip: false },
    { id: 'dry',      label: '晾坯',   pos: [-2.4, 2.7, 4.9],  tgt: [-2.4, 1.0, 0.0],  clip: false },
    { id: 'kiln',     label: '窑',     pos: [4.9, 3.2, 5.4],   tgt: [1.2, 1.4, -0.2],  clip: false },
    { id: 'fire',     label: '火膛',   pos: [1.2, 1.7, 4.8],   tgt: [1.2, 0.65, 1.0],  clip: false },
    { id: 'water',    label: '转锈',   pos: [3.6, 3.8, 3.8],   tgt: [1.2, 2.25, -0.2], clip: false },
    { id: 'stack',    label: '出窑',   pos: [6.1, 2.4, 4.8],   tgt: [4.3, 0.8, 0.4],   clip: false },
    { id: 'section',  label: '剖视',   pos: [6.3, 2.8, 3.9],   tgt: [1.0, 1.2, 0.0],   clip: true  },
  ],
  clip: { min: 0.0, max: 2.8, def: 1.15 },
};
