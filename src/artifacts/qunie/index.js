/**
 * 器物：曲糵
 * 《天工开物·曲糵第十七》酒母、神曲、丹曲
 */
import * as data from './data.js';
import { QunieSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'qunie',
  title: '曲糵',
  chapter: '曲糵第十七',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景',   pos: [0.2, 4.8, 11.8],  tgt: [0.1, 1.45, -0.7], clip: false },
    { id: 'steamer',  label: '甑灶',   pos: [-5.4, 2.6, 4.6],  tgt: [-4.2, 1.35, -1.1], clip: false },
    { id: 'mold',     label: '曲模',   pos: [-3.0, 2.4, 4.2],  tgt: [-1.35, 0.95, 0.5], clip: false },
    { id: 'rack',     label: '曲架',   pos: [1.0, 2.5, 4.8],   tgt: [0.55, 1.6, -1.25], clip: false },
    { id: 'tray',     label: '篾盘',   pos: [2.6, 1.8, 3.6],   tgt: [1.75, 0.85, 0.55], clip: false },
    { id: 'wind',     label: '吹变',   pos: [4.7, 2.6, 4.4],   tgt: [3.0, 2.35, -2.0],  clip: false },
    { id: 'finished', label: '成曲',   pos: [5.2, 1.8, 4.0],   tgt: [4.35, 0.65, 0.6],  clip: false },
    { id: 'section',  label: '剖视',   pos: [1.2, 2.8, 7.2],   tgt: [0.4, 1.5, -1.2],   clip: true  },
  ],
  clip: { min: -2.9, max: 2.2, def: 0.55 },
};
