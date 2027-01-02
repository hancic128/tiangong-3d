/**
 * 器物：矾（明矾 / 皂矾）
 * 《天工开物·燔石第十一·礬石》
 */
import * as data from './data.js';
import { FanSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'fan',
  title: '矾',
  chapter: '燔石第十一 · 矾石',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景', pos: [-1.1, 7.4, 11.6], tgt: [-1.3, 0.8, 0.0], clip: false },
    { id: 'kiln', label: '矾石炉', pos: [-4.9, 3.0, 4.6], tgt: [-1.7, 0.95, 0.0], clip: false },
    { id: 'coal', label: '煤与矿', pos: [-8.8, 2.6, 4.4], tgt: [-6.2, 0.45, 0.2], clip: false },
    { id: 'cauldron', label: '釜', pos: [3.3, 2.0, 2.7], tgt: [0.9, 0.6, 0.0], clip: false },
    { id: 'vat', label: '澄缸', pos: [6.1, 2.3, 3.1], tgt: [3.5, 0.6, 0.0], clip: false },
    { id: 'crystal', label: '结晶', pos: [5.3, 1.5, 1.9], tgt: [3.5, 0.5, 0.0], clip: false },
    { id: 'section', label: '剖视', pos: [-0.5, 3.1, 7.6], tgt: [-0.4, 0.85, 0.0], clip: true },
  ],
  clip: { min: -1.6, max: 1.6, def: 0.05 },
};
