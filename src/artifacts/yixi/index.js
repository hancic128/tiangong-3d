/**
 * 器物：饴饧（麦芽糖）
 * 《天工开物·甘嗜第六》饴饧
 */
import * as data from './data.js';
import { YixiSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'yixi',
  title: '饴饧（麦芽糖）',
  chapter: '甘嗜第六 · 饴饧',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景',   pos: [8.6, 4.8, 13.4], tgt: [-0.1, 1.25, -0.2], clip: false },
    { id: 'malt',     label: '麦芽',   pos: [-6.7, 2.3, 4.9],  tgt: [-5.45, 0.75, 0.05], clip: false },
    { id: 'steamer',  label: '甑',     pos: [-4.0, 2.5, 4.8],  tgt: [-3.25, 1.15, -0.35], clip: false },
    { id: 'vat',      label: '糖化',   pos: [-1.4, 2.5, 4.9],  tgt: [-1.25, 1.0, 0.0],  clip: false },
    { id: 'filter',   label: '过滤',   pos: [1.3, 2.5, 4.8],   tgt: [0.95, 1.0, 0.0],   clip: false },
    { id: 'pot',      label: '熬糖',   pos: [3.1, 2.5, 4.9],   tgt: [2.95, 1.0, 0.0],   clip: false },
    { id: 'syrup',    label: '拉糖',   pos: [5.4, 2.2, 4.7],   tgt: [5.15, 0.95, -0.1], clip: false },
    { id: 'section',  label: '剖视',   pos: [2.2, 3.1, 7.4],   tgt: [0.4, 1.15, 0.0],   clip: true  },
  ],
  clip: { min: -2.7, max: 2.1, def: 0.0 },
};
