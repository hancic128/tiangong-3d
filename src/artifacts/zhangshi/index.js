/**
 * 器物：彰施（染色）
 * 《天工开物·彰施第三》
 */
import * as data from './data.js';
import { ZhangshiSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

const C = data.CONST.scene.camera;

export default {
  id: 'zhangshi',
  title: '彰施（染色）',
  chapter: '彰施第三',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景',   pos: C.overview.pos, tgt: C.overview.tgt, clip: false },
    { id: 'leaf',     label: '蓝草',   pos: C.leaf.pos,     tgt: C.leaf.tgt,     clip: false },
    { id: 'pit',      label: '沤蓝池', pos: C.pit.pos,      tgt: C.pit.tgt,      clip: false },
    { id: 'lime',     label: '石灰',   pos: C.lime.pos,     tgt: C.lime.tgt,     clip: false },
    { id: 'cake',     label: '靛饼',   pos: C.cake.pos,     tgt: C.cake.tgt,     clip: false },
    { id: 'vat',      label: '染缸',   pos: C.vat.pos,      tgt: C.vat.tgt,      clip: false },
    { id: 'rack',     label: '晾晒架', pos: C.rack.pos,     tgt: C.rack.tgt,     clip: false },
    { id: 'section',  label: '剖视',   pos: C.section.pos,  tgt: C.section.tgt,  clip: true  },
  ],
  // 剖切沿 z 方向：切掉 z > 切面的正面，露出染缸内壁与染液。
  clip: { min: -2.4, max: 2.0, def: 0.28 },
};
