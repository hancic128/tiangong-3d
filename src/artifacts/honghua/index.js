/**
 * 器物：红花（红花饼）
 * 《天工开物·彰施第三》—— 与《彰施》靛蓝教具同卷姊妹篇
 */
import * as data from './data.js';
import { HonghuaSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

const C = data.CONST.scene.camera;

export default {
  id: 'honghua',
  title: '红花',
  chapter: '彰施第三 · 红花',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景',   pos: C.overview.pos, tgt: C.overview.tgt, clip: false },
    { id: 'field',    label: '花圃',   pos: C.field.pos,    tgt: C.field.tgt,    clip: false },
    { id: 'mortar',   label: '捣臼',   pos: C.mortar.pos,   tgt: C.mortar.tgt,   clip: false },
    { id: 'basin',    label: '淘盆',   pos: C.basin.pos,    tgt: C.basin.tgt,    clip: false },
    { id: 'press',    label: '绞袋',   pos: C.press.pos,    tgt: C.press.tgt,    clip: false },
    { id: 'cover',    label: '青蒿覆', pos: C.cover.pos,    tgt: C.cover.tgt,    clip: false },
    { id: 'rack',     label: '晾饼架', pos: C.rack.pos,     tgt: C.rack.tgt,     clip: false },
    { id: 'vat',      label: '染缸',   pos: C.vat.pos,      tgt: C.vat.tgt,      clip: false },
    { id: 'section',  label: '剖视',   pos: C.section.pos,  tgt: C.section.tgt,  clip: true  },
  ],
  // 剖切沿 z 方向：切掉 z > 切面的正面，露出染缸内壁与染液。
  clip: { min: -2.0, max: 2.4, def: 0.12 },
};
