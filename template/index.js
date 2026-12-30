/**
 * 【器物模板】把本目录复制为 src/artifacts/<你的 id>/，
 * 然后在 src/artifacts/index.js 里 import 并登记。
 *
 * 契约（当前版本）：
 *   default export = {
 *     id, title, chapter,
 *     data:   { META, EVIDENCE, PASSAGE, PARTS, CONST, PARAM_DEFS, QUESTIONS, HISTORICAL, SOURCES },
 *     Sim:    仿真类（见 sim.js 顶部注释）
 *     build:  (scene, sim) => world（见 build.js 顶部注释）
 *   }
 */
import * as data from './data.js';
import { MySim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

export default {
  id: 'your-artifact-id',
  title: '器物名',
  chapter: '第几卷 · 篇名',
  data,
  Sim,
  build,
};
