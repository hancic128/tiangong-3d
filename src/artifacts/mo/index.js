/**
 * 器物：墨
 * 《天工开物·丹青第十六》
 */
import * as data from './data.js';
import { MoSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'mo',
  title: '墨',
  chapter: '丹青第十六',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景',   pos: [2.2, 5.2, 14.0],  tgt: [0.0, 1.25, 0.0],   clip: false },
    { id: 'smoke',    label: '取烟',   pos: [-3.9, 2.4, 5.0],  tgt: [-6.5, 1.1, 0.0],   clip: false },
    { id: 'glue',     label: '和胶',   pos: [-0.9, 2.2, 4.0],  tgt: [-2.4, 0.9, 0.0],   clip: false },
    { id: 'mortar',   label: '杵捣',   pos: [2.0, 2.0, 3.2],   tgt: [0.6, 0.9, 0.0],    clip: false },
    { id: 'mold',     label: '成型',   pos: [4.1, 2.2, 3.4],   tgt: [3.1, 1.0, 0.0],    clip: false },
    { id: 'rack',     label: '晾干',   pos: [7.7, 2.6, 3.8],   tgt: [6.1, 1.3, -0.05],  clip: false },
    { id: 'section',  label: '剖视',   pos: [1.4, 2.6, 7.2],   tgt: [0.0, 1.05, 0.0],   clip: true  },
  ],
  // 剖切沿 z 方向：从 +z 看进去，切掉前半点，露出烟笼与胶缸内部。
  clip: { min: -1.2, max: 1.2, def: 0.35 },
};
