/**
 * 器物：水碓
 * 《天工开物·粹精第四·攻稻》
 *
 * 契约（新增器物须实现同样的导出）见 template/README.md
 */
import * as data from './data.js';
import { WaterPestleSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'shuidui',
  title: '水碓',
  chapter: '粹精第四 · 攻稻',
  data,
  Sim,
  build,
  // 相机视角预设（外壳据此生成按钮）
  views: [
    { id: 'overview', label: '全景',   pos: [7.2, 3.05, 7.6],   tgt: [2.0, 1.30, -0.85], clip: false },
    { id: 'wheel',    label: '水轮',   pos: [2.7, 1.85, 3.2],   tgt: [0.05, 1.40, 0.0],   clip: false },
    { id: 'cam',      label: '拨板',   pos: [3.25, 2.15, 1.75], tgt: [2.0, 1.30, 0.0],    clip: false },
    { id: 'pestle',   label: '碓与臼', pos: [6.5, 1.55, -1.75], tgt: [2.1, 0.80, -2.95],  clip: false },
    { id: 'section',  label: '剖视',   pos: [3.3, 1.75, 5.4],   tgt: [1.85, 1.05, -1.3],  clip: true  },
  ],
  // 剖切滑块范围（z 方向）
  clip: { min: -2.6, max: 0.9, def: 0.02 },
};
