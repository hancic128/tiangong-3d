/**
 * 器物：水排
 * 《天工开物·五金第十四·铁》所记炼铁炉的鼓风装置；
 * 水排本体文献见《后汉书·杜诗传》《三国志·韩暨传》与王祯《农书》。
 */
import * as data from './data.js';
import { ShuipaiSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'shuipai',
  title: '水排',
  chapter: '五金第十四 · 铁',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景',   pos: [6.4, 3.4, 6.0],  tgt: [1.0, 1.15, -0.9],  clip: false },
    { id: 'wheel',    label: '水轮',   pos: [2.8, 2.1, 3.4],  tgt: [0.0, 1.5, 0.0],   clip: false },
    { id: 'cam',      label: '凸轮',   pos: [3.3, 2.5, 2.0],  tgt: [1.75, 1.45, -0.5], clip: false },
    { id: 'furnace',  label: '炼铁炉', pos: [4.3, 2.1, 0.7],  tgt: [1.75, 1.0, -2.1],  clip: false },
    { id: 'section',  label: '剖视',   pos: [4.8, 2.35, 0.1], tgt: [1.65, 1.15, -1.35], clip: true  },
  ],
  // 剖切沿 x 方向：用 x 位置切开岸上的风箱与炉，水轮留在完整一侧。
  clip: { min: 0.9, max: 2.5, def: 1.75 },
};
