/**
 * 器物：治丝
 * 《天工开物·乃服第二·治丝》
 */
import * as data from './data.js';
import { ZhisiSim as Sim } from './sim.js';
import { buildWorld as build } from './build.js';

const C = data.CONST.scene.camera;

export default {
  id: 'zhisi',
  title: '治丝',
  chapter: '乃服第二 · 治丝',
  data,
  Sim,
  build,
  views: [
    { id: 'overview', label: '全景', pos: C.overview.pos, tgt: C.overview.tgt, clip: false },
    { id: 'pot',      label: '煮茧', pos: C.pot.pos,      tgt: C.pot.tgt,      clip: false },
    { id: 'silk',     label: '索绪', pos: C.silk.pos,     tgt: C.silk.tgt,     clip: false },
    { id: 'reel',     label: '缫车', pos: C.reel.pos,     tgt: C.reel.tgt,     clip: false },
    { id: 'output',   label: '丝卷', pos: C.output.pos,   tgt: C.output.tgt,   clip: false },
    { id: 'section',  label: '剖视', pos: C.section.pos,  tgt: C.section.tgt,  clip: true  },
  ],
  clip: { min: -1.8, max: 2.0, def: 0.0 },
};
