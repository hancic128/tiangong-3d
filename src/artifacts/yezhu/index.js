/**
 * 器物：冶铸（铸钟）
 * 《天工开物·冶铸第八》
 */
import * as data from './data.js';
import { YezhuSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'yezhu',
  title: '冶铸',
  chapter: '冶铸第八',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景',   pos: [6.6, 4.0, 9.2],  tgt: [0.2, 0.9, -0.1],   clip: false },
    { id: 'alloy',    label: '铜锡',   pos: [-2.9, 1.9, 4.2], tgt: [-5.0, 0.55, 0.4],  clip: false },
    { id: 'furnace',  label: '熔炉',   pos: [-0.1, 2.5, 4.8], tgt: [-2.55, 0.9, -0.35], clip: false },
    { id: 'mold',     label: '泥范',   pos: [2.6, 2.6, 4.7],  tgt: [0.42, 0.85, -0.3],  clip: false },
    { id: 'bell',     label: '成钟',   pos: [5.8, 2.4, 4.6],  tgt: [3.3, 1.05, 0.15],  clip: false },
    { id: 'section',  label: '剖视',   pos: [2.4, 2.3, 6.2],  tgt: [0.4, 0.85, -0.3],  clip: true  },
  ],
  // 沿 z 方向剖切：保留 z ≤ 切面的后半，从 +Z 看进去可同时看见炉膛、范腔与钟体。
  clip: { min: -1.2, max: 1.0, def: -0.1 },
};
