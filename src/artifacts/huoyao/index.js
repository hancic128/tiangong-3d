/**
 * 器物：火药（《天工开物·佳兵第十五》火药料/硝石/硫黄）
 */
import * as data from './data.js';
import { HuoyaoSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'huoyao',
  title: '火药',
  chapter: '佳兵第十五 · 火药料',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景',     pos: [-0.2, 10.0, 22.0], tgt: [-0.3, 1.1, 0.0], clip: false },
    { id: 'niter',    label: '硝石',     pos: [-3.6, 2.2, 5.6], tgt: [-6.2, 0.55, 2.6], clip: false },
    { id: 'purify',   label: '提纯',     pos: [-1.6, 2.4, 4.6], tgt: [-3.7, 0.95, 0.0], clip: false },
    { id: 'sulfur',   label: '硫黄',     pos: [0.9, 2.0, 5.4],  tgt: [-0.8, 0.50, 2.8],  clip: false },
    { id: 'charcoal', label: '木炭',     pos: [0.9, 2.0, -5.4], tgt: [-0.8, 0.50, -2.6], clip: false },
    { id: 'ratio',    label: '配比',     pos: [2.8, 2.8, 5.0],  tgt: [2.0, 0.85, 0.2],  clip: false },
    { id: 'powder',   label: '火药',     pos: [5.3, 2.4, 4.8],  tgt: [4.6, 0.70, 0.0],  clip: false },
    { id: 'blast',    label: '燃爆',     pos: [8.4, 3.0, 5.4],  tgt: [6.8, 0.80, 0.0],  clip: false },
    { id: 'section',  label: '剖视',     pos: [-1.6, 2.2, 4.4], tgt: [-3.7, 1.15, 0.0], clip: true  },
  ],
  clip: { min: -2.8, max: 2.8, def: 0.0 },
};
