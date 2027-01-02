/**
 * 器物：铜
 * 《天工开物·五金第十四 · 铜》
 */
import * as data from './data.js';
import { TongSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'tong',
  title: '铜',
  chapter: '五金第十四 · 铜',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景', pos: [-2.2, 8.6, 16.2], tgt: [-1.6, 1.0, 0.4], clip: false },
    { id: 'mine', label: '矿脉', pos: [-8.6, 3.4, 4.2], tgt: [-11.0, 1.2, -0.3], clip: false },
    { id: 'ore', label: '矿石', pos: [-6.6, 2.2, 3.2], tgt: [-8.1, 0.6, 0.6], clip: false },
    { id: 'wash', label: '淘洗', pos: [-4.2, 2.5, 3.4], tgt: [-5.0, 0.4, 0.0], clip: false },
    { id: 'furnace', label: '煎炼炉', pos: [-0.2, 3.2, 4.6], tgt: [-2.0, 1.0, 0.0], clip: false },
    { id: 'twohole', label: '高低二孔', pos: [0.6, 2.4, 2.6], tgt: [-1.2, 1.0, 0.1], clip: false },
    { id: 'crucible', label: '泥瓦罐', pos: [4.6, 2.3, 3.4], tgt: [3.55, 0.6, 0.0], clip: false },
    { id: 'ingot', label: '成品锭', pos: [7.4, 2.1, 3.0], tgt: [5.9, 0.6, 0.0], clip: false },
    { id: 'section', label: '剖视', pos: [-0.4, 2.6, 5.4], tgt: [-2.0, 1.0, 0.0], clip: true },
  ],
  clip: { min: -1.6, max: 1.6, def: 0.12 },
};
