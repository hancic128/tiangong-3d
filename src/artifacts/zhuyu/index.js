/**
 * 器物：珠玉
 * 《天工开物·珠玉第十八》（珠、玉、宝）
 */
import * as data from './data.js';
import { ZhuyuSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

const C = data.CONST.scene.camera;

export default {
  id: 'zhuyu',
  title: '珠玉',
  chapter: '珠玉第十八',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景', pos: C.overview.pos, tgt: C.overview.tgt, clip: false },
    { id: 'pond',     label: '珠池', pos: C.pond.pos,     tgt: C.pond.tgt,     clip: false },
    { id: 'shell',    label: '河蚌', pos: C.shell.pos,    tgt: C.shell.tgt,    clip: false },
    { id: 'pearl',    label: '珍珠', pos: C.pearl.pos,    tgt: C.pearl.tgt,    clip: false },
    { id: 'jade',     label: '玉璧', pos: C.jade.pos,     tgt: C.jade.tgt,     clip: false },
    { id: 'test',     label: '鉴别', pos: C.test.pos,     tgt: C.test.tgt,     clip: false },
    { id: 'section',  label: '剖视', pos: C.section.pos,  tgt: C.section.tgt,  clip: true  },
  ],
  clip: { min: -2.8, max: 2.4, def: 0.0 },
};
