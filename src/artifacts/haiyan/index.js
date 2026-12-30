/**
 * 器物：海盐
 * 《天工开物·作咸第五》海水盐：布灰种盐、淋卤、日晒/煎盐、结晶、收盐。
 */
import * as data from './data.js';
import { HaiyanSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'haiyan',
  title: '海盐',
  chapter: '作咸第五 · 海水盐',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景',   pos: [10.2, 7.5, 15.8],  tgt: [-0.2, 0.6, -0.7], clip: false },
    { id: 'sea',      label: '海水',   pos: [-4.8, 3.8, 10.2],  tgt: [-8.4, 0.2, 0.2],  clip: false },
    { id: 'ash',      label: '布灰',   pos: [-2.6, 2.8, 6.4],   tgt: [-5.1, 0.4, 0.1],  clip: false },
    { id: 'leach',    label: '淋卤',   pos: [0.4, 2.5, 6.0],    tgt: [-2.6, 0.7, 0.45], clip: false },
    { id: 'pan',      label: '晒盐',   pos: [-0.8, 5.0, 8.6],   tgt: [2.9, 0.25, -1.8],  clip: false },
    { id: 'stove',    label: '煎盐',   pos: [5.6, 3.2, 5.8],    tgt: [3.5, 1.15, 1.1],  clip: false },
    { id: 'salt',     label: '盐堆',   pos: [8.9, 2.7, 5.5],    tgt: [6.1, 0.6, 1.3],   clip: false },
    { id: 'section',  label: '剖视',   pos: [5.4, 3.3, 7.4],    tgt: [3.0, 1.1, 0.6],   clip: true  },
  ],
  // 沿 z 切：以 z 位置切开牢盆、盐灶与晒池，切掉靠近镜头的 +Z 一侧。
  clip: { min: -3.6, max: 2.2, def: 0.95 },
};
