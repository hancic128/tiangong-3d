/**
 * 器物：燔石（石灰窑）
 * 《天工开物·燔石第十一》
 */
import * as data from './data.js';
import { FanshiSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'fanshi',
  title: '燔石',
  chapter: '燔石第十一',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景', pos: [2.4, 6.2, 13.6], tgt: [-0.4, 1.2, 0.0], clip: false },
    { id: 'stone',    label: '石料', pos: [-1.4, 2.6, 5.2], tgt: [-2.95, 0.65, 0.85], clip: false },
    { id: 'coal',     label: '煤饼', pos: [-3.0, 2.4, 4.6], tgt: [-4.55, 0.55, -0.95], clip: false },
    { id: 'mine',     label: '煤井', pos: [-4.6, 2.6, 3.4], tgt: [-6.5, 0.8, -1.5], clip: false },
    { id: 'kiln',     label: '窑',   pos: [4.6, 3.4, 5.8], tgt: [1.0, 1.4, 0.0], clip: false },
    { id: 'fire',     label: '火口', pos: [1.4, 1.6, 4.2], tgt: [0.58, 0.6, 1.5], clip: false },
    { id: 'lime',     label: '石灰', pos: [3.2, 2.3, 4.8], tgt: [2.95, 0.6, 1.35], clip: false },
    { id: 'slake',    label: '消化', pos: [4.4, 2.2, 3.4], tgt: [4.25, 0.5, -0.35], clip: false },
    { id: 'section',  label: '剖视', pos: [6.4, 3.0, 3.6], tgt: [1.0, 1.2, 0.0], clip: true },
  ],
  clip: { min: 0.15, max: 2.4, def: 1.0 },
};
