/**
 * 器物：舟车（漕舫）
 * 《天工开物·舟车第九·漕舫》，兼及《舟》《海舟》。
 */
import * as data from './data.js';
import { ZhoucheSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'zhouche',
  title: '舟车',
  chapter: '舟车第九',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景', pos: [19, 13, 22],   tgt: [0, 5.5, 0], clip: false },
    { id: 'hull',     label: '船体', pos: [10, 4.6, 10],  tgt: [0, 1.3, 0], clip: false },
    { id: 'sail',     label: '帆桅', pos: [12, 14, 15],   tgt: [0, 8, 0],   clip: false },
    { id: 'section',  label: '剖视', pos: [10, 6, 10],    tgt: [0, 2.4, 0], clip: true  },
  ],
  // 剖切面是世界 X = 0（船体纵中剖面）；相机在 +X，切掉近侧，露出货舱与隔舱。
  clip: { min: -3.2, max: 3.2, def: 0.0 },
};
