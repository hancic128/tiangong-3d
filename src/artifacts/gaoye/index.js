/**
 * 器物：膏液（榨油）
 * 《天工开物·膏液第十二》
 */
import * as data from './data.js';
import { GaoyeSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'gaoye',
  title: '膏液（榨油）',
  chapter: '膏液第十二',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景', pos: [0.9, 3.6, 8.0],  tgt: [-0.8, 1.05, 0.0], clip: false },
    { id: 'wok',      label: '炒锅', pos: [-1.0, 2.3, 3.5],  tgt: [-3.75, 0.95, -0.2], clip: false },
    { id: 'steam',    label: '甑',   pos: [-0.3, 2.7, 3.0],  tgt: [-2.55, 1.25, -0.3], clip: false },
    { id: 'cake',     label: '包饼', pos: [1.0, 2.0, 3.3],  tgt: [-1.35, 0.95, 0.2], clip: false },
    { id: 'press',    label: '榨床', pos: [1.0, 4.0, 4.0],  tgt: [0.2, 0.95, 0.0], clip: false },
    { id: 'wedge',    label: '楔',   pos: [0.15, 2.8, 2.5], tgt: [0.42, 1.5, 0.0], clip: false },
    { id: 'oil',      label: '油',   pos: [1.35, 1.5, 3.3], tgt: [0.27, 0.55, 0.95], clip: false },
    { id: 'section',  label: '剖视', pos: [0.9, 2.4, 3.4],  tgt: [0.25, 1.0, 0.0], clip: true },
  ],
  clip: { min: -1.8, max: 1.6, def: 0.05 },
};
