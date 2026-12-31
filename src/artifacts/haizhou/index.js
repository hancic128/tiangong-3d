/**
 * 器物：海舟（遮洋浅船）
 * 《天工开物·舟车第九·海舟》，兼及同卷《漕舫》的风篷与梁架对照。
 */
import * as data from './data.js';
import { HaiZhouSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'haizhou',
  title: '海舟',
  chapter: '舟车第九 · 海舟',
  data,
  Sim,
  build,
  views: [
    { id: 'overview',    label: '全景', pos: [30, 16, 33],   tgt: [0, 5.5, 0],  clip: false },
    { id: 'hull',        label: '船体', pos: [13, 4.2, 15],  tgt: [1, 1.6, 1],  clip: false },
    { id: 'hold',        label: '货舱', pos: [11, 5.5, 7],   tgt: [0, 2.0, 0],  clip: false },
    { id: 'sail',        label: '帆桅', pos: [19, 15, 17],  tgt: [0, 10, 1],   clip: false },
    { id: 'rudder',      label: '舵',   pos: [-14, 4.5, 12], tgt: [-9.5, 2.2, 0], clip: false },
    { id: 'section',     label: '剖视', pos: [14, 7.5, 11],  tgt: [0, 2.4, 0],  clip: true  },
  ],
  // 剖切面是世界 X = 0（船体纵中剖面）；相机在 +X，切掉近侧，露出货舱、隔舱与压舱。
  clip: { min: -2.0, max: 2.0, def: 0.0 },
};
