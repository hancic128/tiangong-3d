/**
 * 器物：《乐律》缺卷
 * 《天工开物·自序》：「《观象》、《乐律》二卷，其道太精，自揣非吾事，故临梓删去。」
 *
 * 原刊本没有《乐律》卷，也没有《乐律》图。本件以《史记·律书》《梦溪笔谈》
 * 的三分损益、十二律与隔八相生为据，做十二律管、音分偏差、旋宫与声波示意。
 */
import * as data from './data.js';
import { YuelvSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'yuelv',
  title: '《乐律》缺卷',
  chapter: '序言 · 临梓删去',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景', pos: [0, 5.4, 9.8], tgt: [0, 1.15, 0], clip: false },
    { id: 'detail', label: '特写', pos: [3.0, 2.5, 5.6], tgt: [0.0, 1.55, 1.4], clip: false },
    { id: 'wave', label: '声波', pos: [0.0, 2.0, 4.6], tgt: [0.0, 1.55, 0.0], clip: false },
    { id: 'section', label: '剖视（截管）', pos: [0.0, 4.6, 6.6], tgt: [0.0, 0.95, 0.0], clip: true },
  ],
  // 沿高度方向截管：保留平台以上 y < yPos 的部分，切掉管顶。
  clip: { min: 0.25, max: 2.4, def: 1.45 },
};
