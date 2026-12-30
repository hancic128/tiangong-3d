/**
 * 器物：筒车
 * 《天工开物·乃粒第一·水利》
 */
import * as data from './data.js';
import { TongcheSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'tongche',
  title: '筒车',
  chapter: '乃粒第一 · 水利',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景', pos: [7.5, 3.4, 8.2],  tgt: [1.8, 1.4, -0.6],  clip: false },
    { id: 'wheel',    label: '水轮', pos: [2.6, 1.7, 3.4],  tgt: [0.0, 1.55, 0.0],  clip: false },
    { id: 'tube',     label: '筒',   pos: [2.3, 3.5, 3.1],  tgt: [0.0, 2.55, 0.0],  clip: false },
    { id: 'trough',   label: '笕',   pos: [4.6, 4.0, 4.6],  tgt: [1.7, 2.85, 0.0],  clip: false },
    { id: 'section',  label: '剖视', pos: [3.0, 1.8, 5.8],  tgt: [1.4, 1.2, -1.0],  clip: true  },
  ],
  clip: { min: -3.4, max: 1.6, def: 0.02 },
};
