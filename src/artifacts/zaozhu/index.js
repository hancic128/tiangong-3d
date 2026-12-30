/**
 * 器物：造竹纸
 * 《天工开物·杀青第十三》
 */
import * as data from './data.js';
import { ZaozhuSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'zaozhu',
  title: '造竹纸',
  chapter: '杀青第十三',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景',   pos: [1.4, 5.6, 13.2],  tgt: [0.2, 1.5, -0.2],  clip: false },
    { id: 'pond',     label: '漂塘',   pos: [-1.6, 2.8, 4.8],  tgt: [-3.4, 0.7, 0.15], clip: false },
    { id: 'vat',      label: '煮楻',   pos: [-1.9, 2.8, 4.4],  tgt: [-0.55, 1.1, 0.15], clip: false },
    { id: 'screen',   label: '抄纸',   pos: [2.4, 2.5, 4.1],   tgt: [2.9, 1.0, 0.42],  clip: false },
    { id: 'press',    label: '压榨',   pos: [3.2, 2.3, 4.2],   tgt: [4.25, 1.0, 0.42], clip: false },
    { id: 'wall',     label: '焙墙',   pos: [3.6, 2.6, 6.4],   tgt: [4.5, 1.8, -1.7],  clip: false },
    { id: 'section',  label: '剖视',   pos: [1.2, 3.2, 7.6],   tgt: [0.0, 1.2, 0.0],   clip: true  },
  ],
  clip: { min: -2.6, max: 2.2, def: 0.45 },
};
