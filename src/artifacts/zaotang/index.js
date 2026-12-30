/**
 * 器物：造白糖
 * 《天工开物·甘嗜第六》
 */
import * as data from './data.js';
import { ZaotangSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'zaotang',
  title: '造白糖',
  chapter: '甘嗜第六',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景',   pos: [7.4, 4.1, 10.4],  tgt: [-0.2, 1.0, -0.1],  clip: false },
    { id: 'cane',     label: '蔗田',   pos: [-3.6, 2.5, 5.6],  tgt: [-6.3, 1.2, -0.2],  clip: false },
    { id: 'mill',     label: '糖车',   pos: [-0.9, 2.4, 5.2],  tgt: [-3.2, 0.9, -0.2],  clip: false },
    { id: 'ox',       label: '牛担',   pos: [-0.7, 2.2, 4.8],  tgt: [-2.5, 0.9, -0.2],  clip: false },
    { id: 'boil',     label: '熬糖',   pos: [2.1, 2.5, 4.9],   tgt: [0.0, 0.9, 0.0],    clip: false },
    { id: 'vat',      label: '瓦溜',   pos: [4.9, 2.7, 5.0],   tgt: [2.9, 1.1, 0.0],    clip: false },
    { id: 'sugar',    label: '糖霜',   pos: [6.7, 2.2, 4.4],   tgt: [4.6, 0.4, -0.2],   clip: false },
    { id: 'section',  label: '剖视',   pos: [2.6, 3.2, 7.4],   tgt: [1.2, 1.0, 0.0],    clip: true  },
  ],
  clip: { min: -2.8, max: 2.0, def: 0.0 },
};
