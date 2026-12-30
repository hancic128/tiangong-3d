/**
 * 器物：蚕桑
 * 《天工开物·乃服第二》蚕种 / 蚕浴 / 种忌 / 抱养 / 叶料 / 食忌 / 老足 / 结茧 / 取茧 / 择茧
 */
import * as data from './data.js';
import { CansangSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

const C = data.CONST.scene.camera;

export default {
  id: 'cansang',
  title: '蚕桑',
  chapter: '乃服第二 · 蚕种/养蚕',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景', pos: C.overview.pos, tgt: C.overview.tgt, clip: false },
    { id: 'rack',     label: '蚕架', pos: C.rack.pos,     tgt: C.rack.tgt,     clip: false },
    { id: 'worm',     label: '蚕箔', pos: C.worm.pos,     tgt: C.worm.tgt,     clip: false },
    { id: 'mulberry', label: '桑叶', pos: C.mulberry.pos, tgt: C.mulberry.tgt, clip: false },
    { id: 'seed',     label: '蚕种', pos: C.seed.pos,     tgt: C.seed.tgt,     clip: false },
    { id: 'cocoon',   label: '蚕茧', pos: C.cocoon.pos,   tgt: C.cocoon.tgt,   clip: false },
    { id: 'section',  label: '剖视', pos: C.section.pos,  tgt: C.section.tgt,  clip: true  },
  ],
  clip: { min: -2.3, max: 2.2, def: 0.0 },
};
