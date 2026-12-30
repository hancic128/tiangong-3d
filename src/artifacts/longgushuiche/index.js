/**
 * 器物：龙骨水车（翻车）
 * 《天工开物·乃粒第一·水利》
 */
import * as data from './data.js';
import { LonggushuicheSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'longgushuiche',
  title: '龙骨水车',
  chapter: '乃粒第一 · 水利',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景',   pos: [7.0, 7.3, 7.4],  tgt: [0.35, 0.25, 0.0], clip: false },
    { id: 'trough',   label: '车槽',   pos: [4.4, 5.4, 7.4],  tgt: [0.0, 0.3, 0.0],   clip: false },
    { id: 'drive',    label: '动力端', pos: [8.8, 4.6, 7.2],  tgt: [3.8, 1.2, 0.2],   clip: false },
    { id: 'pond',     label: '池水',   pos: [-6.0, 3.0, 6.2], tgt: [-1.8, 0.2, 0.0],  clip: false },
    { id: 'section',  label: '剖视',   pos: [2.2, 2.4, 6.2],  tgt: [0.2, 0.5, 0.0],   clip: true  },
  ],
  clip: { min: -1.8, max: 2.2, def: 0.03 },
};
