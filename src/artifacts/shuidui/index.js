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
};
