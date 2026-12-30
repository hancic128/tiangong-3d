/**
 * 器物：桔槔
 * 《天工开物·乃粒第一·水利》
 */
import * as data from './data.js';
import { JiegaoSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'jiegao',
  title: '桔槔',
  chapter: '乃粒第一 · 水利',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景', pos: [10.5, 6.4, 12.5], tgt: [3.3, 1.0, 0.0], clip: false },
    { id: 'lever', label: '杠杆', pos: [4.9, 4.4, 6.4], tgt: [1.3, 2.1, 0.0], clip: false },
    { id: 'stone', label: '配重石', pos: [-3.4, 3.3, 5.2], tgt: [-0.4, 1.6, 0.0], clip: false },
    { id: 'bucket', label: '桶', pos: [5.7, 2.7, 4.4], tgt: [2.8, 0.7, 0.0], clip: false },
    { id: 'well', label: '井', pos: [5.6, 1.9, 4.3], tgt: [2.8, -0.7, 0.0], clip: false },
    { id: 'channel', label: '渠田', pos: [9.0, 3.6, 7.6], tgt: [6.8, 0.3, 0.0], clip: false },
    { id: 'section', label: '剖视', pos: [5.9, 2.9, 7.3], tgt: [2.8, 0.8, 0.0], clip: true },
  ],
  clip: { min: -1.5, max: 1.5, def: 0.02 },
};
