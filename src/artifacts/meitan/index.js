/**
 * 器物：煤炭
 * 《天工开物·燔石第十一 · 煤炭》煤井：井巷开采 → 排水 → 通风 → 提升 → 煤。
 */
import * as data from './data.js';
import { MeitanSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'meitan',
  title: '煤炭',
  chapter: '燔石第十一 · 煤炭',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景', pos: [12.4, 6.2, 16.2], tgt: [0.8, -2.0, -0.6], clip: false },
    { id: 'shaft',   label: '井筒', pos: [6.2, 2.0, 8.2],  tgt: [0.0, -2.6, -0.2], clip: false },
    { id: 'winch',   label: '辘轳', pos: [3.6, 4.2, 4.8],  tgt: [0.0, 2.2, -0.3], clip: false },
    { id: 'vent',    label: '通风', pos: [-7.4, 2.6, 5.4], tgt: [-2.6, 0.8, -0.8], clip: false },
    { id: 'coal',    label: '煤堆', pos: [7.8, 2.4, 5.4],  tgt: [3.2, 0.5, -0.9], clip: false },
    { id: 'bottom',  label: '井底', pos: [5.4, -3.4, 10.2], tgt: [0.0, -6.1, -0.5], clip: true },
    { id: 'section', label: '剖视', pos: [8.2, 1.0, 13.6],  tgt: [0.0, -3.0, -0.4], clip: true },
  ],
  // 沿 z 切：以 z 位置切开土体与井筒，切掉靠近镜头的 +Z 一侧，可见井内全套设施。
  clip: { min: -0.9, max: 0.9, def: 0.0 },
};
