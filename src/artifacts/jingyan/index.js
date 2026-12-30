/**
 * 器物：井盐
 * 《天工开物·作咸第五》井盐：铁锥顿凿、竹筒汲卤、牛拉盘、中釜煎盐。
 */
import * as data from './data.js';
import { JingyanSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'jingyan',
  title: '井盐',
  chapter: '作咸第五',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景',   pos: [1.5, 5.2, 13.5],  tgt: [0.3, 1.8, 0.0],   clip: false },
    { id: 'well',     label: '井架',   pos: [-6.4, 4.2, 4.2],  tgt: [-3.6, 2.5, -0.2], clip: false },
    { id: 'lift',     label: '汲卤',   pos: [1.2, 2.6, 5.4],   tgt: [-1.1, 1.2, 0.9],  clip: false },
    { id: 'stove',    label: '盐灶',   pos: [4.0, 2.4, 3.8],   tgt: [2.0, 1.0, -0.55], clip: false },
    { id: 'salt',     label: '盐堆',   pos: [6.0, 2.0, 4.2],   tgt: [4.2, 0.6, 0.3],   clip: false },
    { id: 'section',  label: '剖视',   pos: [2.6, 2.7, 7.0],   tgt: [1.0, 1.2, -0.5],  clip: true  },
  ],
  // 沿 z 切：以 z 位置切开卤水缸与盐灶，切掉靠近镜头的 +Z 一侧。
  clip: { min: -1.6, max: 1.2, def: -0.55 },
};
