/**
 * 器物：造皮纸
 * 《天工开物·杀青第十三 · 造皮纸》
 */
import * as data from './data.js';
import { ZaozhipiSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'zaozhipi',
  title: '造皮纸',
  chapter: '杀青第十三 · 造皮纸',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景',   pos: [2.2, 6.2, 15.0],  tgt: [-0.8, 1.5, -0.3],  clip: false },
    { id: 'fiber',    label: '皮竹料', pos: [-4.9, 3.0, 6.4],  tgt: [-6.5, 0.9, 0.15],  clip: false },
    { id: 'cook',     label: '蒸煮',   pos: [-2.7, 2.5, 5.0],  tgt: [-3.95, 1.15, 0.15], clip: false },
    { id: 'wash',     label: '沤洗',   pos: [-0.8, 2.4, 5.4],  tgt: [-2.15, 0.7, 0.18], clip: false },
    { id: 'beat',     label: '打浆',   pos: [0.6, 2.4, 4.7],   tgt: [-0.65, 0.8, 0.95], clip: false },
    { id: 'screen',   label: '抄纸',   pos: [2.0, 2.8, 5.7],   tgt: [1.15, 1.0, 0.28],  clip: false },
    { id: 'press',    label: '压榨',   pos: [4.2, 2.5, 5.2],   tgt: [3.2, 1.1, 0.28],   clip: false },
    { id: 'wall',     label: '焙墙',   pos: [5.4, 3.4, 6.2],   tgt: [4.2, 2.1, -1.75],  clip: false },
    { id: 'section',  label: '剖视',   pos: [1.4, 3.6, 9.8],   tgt: [0.0, 1.3, -0.2],   clip: true  },
  ],
  clip: { min: -3.2, max: 2.2, def: 0.45 },
};
