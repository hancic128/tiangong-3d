/**
 * 器物：花机（提花织机）
 * 《天工开物·乃服第二》
 */
import * as data from './data.js';
import { HuajiSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'huaji',
  title: '花机（提花织机）',
  chapter: '乃服第二 · 花机',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景', pos: [5.9, 4.5, 8.6],  tgt: [0, 1.8, 0.0],  clip: false },
    { id: 'book',     label: '花本', pos: [1.9, 3.65, 3.15], tgt: [0, 3.08, -0.2], clip: false },
    { id: 'weave',    label: '织口', pos: [2.6, 2.3, 2.9],  tgt: [0, 1.42, 0.55], clip: false },
    { id: 'cloth',    label: '布面', pos: [1.9, 2.6, 3.5],  tgt: [0, 1.36, 1.25], clip: false },
    { id: 'section',  label: '剖视', pos: [5.1, 3.0, 5.5],  tgt: [0, 1.8, 0.1],  clip: true  },
  ],
  clip: { min: -1.25, max: 1.25, def: 0.05 },
};
