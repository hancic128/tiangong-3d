/**
 * 器物：佳兵（弓弩）
 * 《天工开物·佳兵第十五》：弧矢、弩、干、火药料、火器
 */
import * as data from './data.js';
import { JiabingSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'jiabing',
  title: '佳兵（弓弩）',
  chapter: '佳兵第十五',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景',     pos: [16.0, 8.0, 19.0], tgt: [9.2, 1.5, 0.0],  clip: false },
    { id: 'bow',      label: '弓',       pos: [1.9, 1.6, 2.9],   tgt: [0.0, 1.15, 0.0], clip: false },
    { id: 'arrow',    label: '弹道',     pos: [7.5, 4.2, 9.5],   tgt: [5.0, 2.1, 0.0],  clip: false },
    { id: 'target',   label: '五十步靶', pos: [7.6, 2.6, 5.4],   tgt: [4.8, 1.2, 0.0],  clip: false },
    { id: 'far',      label: '二百步靶', pos: [22.2, 3.2, 6.8],  tgt: [19.2, 1.2, 0.0], clip: false },
    { id: 'powder',   label: '火药',     pos: [-3.8, 1.6, 3.8],  tgt: [-2.4, 0.8, 1.9], clip: false },
    { id: 'shield',   label: '干',       pos: [-2.4, 1.4, -0.2], tgt: [-0.75, 0.45, -1.35], clip: false },
    { id: 'section',  label: '剖视',     pos: [2.0, 1.7, 2.7],   tgt: [0.0, 1.15, 0.0], clip: true  },
  ],
  clip: { min: -1.6, max: 2.4, def: 0.02 },
};
