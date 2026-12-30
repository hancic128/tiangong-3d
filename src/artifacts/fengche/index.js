/**
 * 器物：风车（扬谷 / 风扇车）
 * 《天工开物·粹精第四·攻稻》
 */
import * as data from './data.js';
import { FengcheSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'fengche',
  title: '风车（扬谷）',
  chapter: '粹精第四 · 攻稻',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景',      pos: [3.2, 1.9, 4.0], tgt: [0.14, 1.00, 0.15], clip: false },
    { id: 'fan',      label: '风扇',      pos: [2.95, 1.75, 0.55], tgt: [-0.05, 1.25, -0.45], clip: false },
    { id: 'gate',     label: '风门',      pos: [2.0, 1.35, 3.3], tgt: [0.00, 1.15, -0.05], clip: false },
    { id: 'hopper',   label: '料斗',      pos: [2.15, 3.0, 2.5], tgt: [0.00, 1.90, 0.20], clip: false },
    { id: 'wind',     label: '风与谷流',  pos: [2.8, 1.55, 2.9], tgt: [0.00, 0.85, 0.45], clip: false },
    { id: 'outlet',   label: '出谷/出糠', pos: [2.45, 1.15, 3.1], tgt: [0.00, 0.40, 0.55], clip: false },
    { id: 'section',  label: '剖视',      pos: [3.2, 1.6, 0.9], tgt: [0.00, 1.15, -0.10], clip: true },
  ],
  clip: { min: -0.7, max: 0.7, def: 0.16 },
};
