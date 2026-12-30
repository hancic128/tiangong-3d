/**
 * 器物：池盐
 * 《天工开物·作咸第五》池盐：解池旁耕畦陇、引清水入畦；
 * 春间引水，夏秋之交南风大起，一宵结成颗盐，扫起即成食味。
 */
import * as data from './data.js';
import { ChiyanSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'chiyan',
  title: '池盐',
  chapter: '作咸第五 · 池盐',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景',   pos: [12.4, 9.0, 18.5],  tgt: [0.0, 0.6, -0.8],  clip: false },
    { id: 'lake',     label: '盐湖',   pos: [-10.8, 4.0, 4.8],  tgt: [-5.0, 0.2, -0.8], clip: false },
    { id: 'pond',     label: '畦陇',   pos: [5.8, 3.1, 7.4],    tgt: [3.7, 0.2, -1.4],  clip: false },
    { id: 'crystal',  label: '盐层',   pos: [3.0, 1.8, 3.4],    tgt: [2.45, 0.15, -1.82], clip: false },
    { id: 'rake',     label: '捞盐',   pos: [4.2, 2.4, 7.6],    tgt: [3.45, 0.35, 4.1], clip: false },
    { id: 'salt',     label: '盐堆',   pos: [9.0, 2.8, 6.6],    tgt: [7.55, 0.55, 2.05], clip: false },
    { id: 'section',  label: '剖视',   pos: [5.0, 3.4, 6.8],    tgt: [3.6, 0.25, -1.4], clip: true  },
  ],
  // 沿 z 切：以 z 位置切开畦陇与盐湖，切掉靠近镜头的 +Z 一侧。
  clip: { min: -5.0, max: 3.2, def: 0.7 },
};
