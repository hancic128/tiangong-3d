/** 《乐律》缺卷自检：node test/yuelv.test.mjs */
import {
  EVIDENCE, META, PASSAGE, PARTS, CONST, PARAM_DEFS, READOUTS, CHAIN, QUESTIONS,
  HISTORICAL, SOURCES, HISTORICAL_NOTE,
  LU_NAMES, LU_IDS, GENERATION_ORDER, GENERATION_PITCH_INDICES, GEN_STEP_BY_PITCH,
  F0_DEFAULT, LEN0_DEFAULT, CUN_CM, PURE_FIFTH_CENTS, COMMA_CENTS,
  computeLus, scaleForGong,
} from '../src/artifacts/yuelv/data.js';
import { YuelvSim } from '../src/artifacts/yuelv/sim.js';
import artifact from '../src/artifacts/yuelv/index.js';

let fails = 0;
const ok = (c, l, x = '') => {
  console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`);
  if (!c) fails++;
};
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${Number(a).toFixed(6)} vs ${Number(b).toFixed(6)})`);
const TAU = Math.PI * 2;

console.log('\n【0】器物契约与数据');
{
  ok(artifact.id === 'yuelv', 'id = yuelv');
  ok(artifact.title === '《乐律》缺卷', '标题 = 《乐律》缺卷');
  ok(artifact.chapter === '序言 · 临梓删去', '卷次 = 序言 · 临梓删去');
  ok(artifact.data && artifact.data.META && artifact.data.META.title === artifact.title, 'data 命名空间可用');
  ok(artifact.views.some((v) => v.id === 'overview'), '有 overview 视角');
  ok(artifact.views.some((v) => v.id === 'section' && v.clip === true), '有 section 剖视（clip:true）');
  ok(artifact.clip && [artifact.clip.min, artifact.clip.max, artifact.clip.def].every(Number.isFinite), 'clip 范围完整');
  ok(artifact.clip.min < artifact.clip.def && artifact.clip.def < artifact.clip.max, 'clip.def 在范围内');
  ok(META.title === '《乐律》缺卷' && META.chapter === '序言 · 临梓删去', 'META 标题/卷次');
  ok(META.image.src === '' && META.image.caption === '', '插图 src/caption 为空（无图）');
  ok(
    META.image.note === '《乐律》是宋应星「临梓删去」的二卷之一，原刊本无图。本页以十二律管与律学示意复原。',
    '插图说明用指定原文',
  );
  ok(PARTS.length >= 14, '部件数 >= 14', String(PARTS.length));
  ok(READOUTS.length >= 8, '读数数 >= 8', String(READOUTS.length));
  ok(QUESTIONS.length >= 5 && QUESTIONS.every((q) => q.a && q.why), '至少 5 道思考题，且都有 a/why', String(QUESTIONS.length));
  ok(PARAM_DEFS.some((p) => p.id === 'lu') && PARAM_DEFS.some((p) => p.id === 'f0') && PARAM_DEFS.some((p) => p.id === 'len0'), '选中律/基准音/基准长参数');
  ok(PARAM_DEFS.some((p) => p.id === 'sound' && p.toggle) && PARAM_DEFS.some((p) => p.id === 'cents' && p.toggle), '发声/音分开关');
  ok(Array.isArray(CHAIN) && CHAIN.length === 5, 'CHAIN 五环');
  ok(EVIDENCE.A && EVIDENCE.C && EVIDENCE.E, '证据等级字典可用');
  ok(SOURCES.some((s) => s.id === 'tgkw-xu' && s.url.includes('wikisource')), '维基文库自序来源');
  ok(SOURCES.some((s) => s.id === 'shiji-lvshu') && SOURCES.some((s) => s.id === 'mengxi'), '引用文献含史记/梦溪');
  ok(HISTORICAL.some((h) => h.ev === 'A') && HISTORICAL.some((h) => h.ev === 'C') && HISTORICAL.some((h) => h.ev === 'E'), '史料对照含 A/C/E');
  ok(HISTORICAL_NOTE.includes('23.460'), '史料说明含五度圈差 23.460');
}

console.log('\n【1】十二律名与生成次序');
{
  const expectedOrder = ['黄钟', '林钟', '太簇', '南吕', '姑洗', '应钟', '蕤宾', '大吕', '夷则', '夹钟', '无射', '仲吕'];
  ok(JSON.stringify(GENERATION_ORDER) === JSON.stringify(expectedOrder), '隔八相生次序正确');
  ok(
    JSON.stringify(LU_NAMES) === JSON.stringify(['黄钟', '大吕', '太簇', '夹钟', '姑洗', '仲吕', '蕤宾', '林钟', '夷则', '南吕', '无射', '应钟']),
    '音高序十二律名正确',
  );
  ok(new Set(LU_NAMES).size === 12 && new Set(LU_IDS).size === 12, '十二律名与 id 不重复');
  ok(
    GENERATION_PITCH_INDICES.length === 12 && GEN_STEP_BY_PITCH[7] === 1 && GEN_STEP_BY_PITCH[5] === 11,
    '生成步映射（林钟第 2 步、仲吕第 12 步）',
  );

  const lus = computeLus(9);
  const byName = Object.fromEntries(lus.map((l) => [l.name, l]));
  const expectLen = {
    黄钟: 9,
    林钟: 6,
    太簇: 8,
    南吕: 16 / 3,
    姑洗: 64 / 9,
    应钟: 128 / 27,
    蕤宾: 512 / 81,
    大吕: 2048 / 243,
    夷则: 4096 / 729,
    夹钟: 16384 / 2187,
    无射: 32768 / 6561,
    仲吕: 131072 / 19683,
  };
  let allLen = true;
  for (const [name, len] of Object.entries(expectLen)) {
    if (Math.abs(byName[name].len - len) > 1e-9) {
      allLen = false;
      console.log('    长度不符', name, byName[name].len, len);
    }
  }
  ok(allLen, '十二律管长与三分损益精算一致');

  const ops = {
    黄钟: '基准', 林钟: '损一', 太簇: '益一', 南吕: '损一', 姑洗: '益一', 应钟: '损一',
    蕤宾: '益一', 大吕: '益一', 夷则: '损一', 夹钟: '益一', 无射: '损一', 仲吕: '益一',
  };
  ok(GENERATION_ORDER.every((n) => byName[n].genOp === ops[n]), '损一/益一操作序列（含蕤宾→大吕上生例外）');
  ok(byName['大吕'].sourceName === '蕤宾' && byName['大吕'].genOp === '益一', '蕤宾生大吕是上生');
  ok(byName['林钟'].sourceName === '黄钟' && byName['林钟'].genOp === '损一', '黄钟三分损一生林钟');
  ok(byName['太簇'].sourceName === '林钟' && byName['太簇'].genOp === '益一', '林钟三分益一生太簇');
}

console.log('\n【2】律管长 → 频率 → 音高');
{
  const lus = computeLus(9);
  const byName = Object.fromEntries(lus.map((l) => [l.name, l]));
  let product = true;
  for (const l of lus) {
    if (Math.abs(l.len * l.ratio - 9) > 1e-9) product = false;
  }
  ok(product, '管长 × 频率比 = 黄钟管长（反比关系）');
  near(byName['林钟'].ratio, 3 / 2, 1e-9, '林钟频率比 = 3/2');
  near(byName['太簇'].ratio, 9 / 8, 1e-9, '太簇频率比 = 9/8');
  near(byName['南吕'].ratio, 27 / 16, 1e-9, '南吕频率比 = 27/16');
  near(byName['姑洗'].ratio, 81 / 64, 1e-9, '姑洗频率比 = 81/64');
  near(byName['应钟'].ratio, 243 / 128, 1e-9, '应钟频率比 = 243/128');
  near(byName['蕤宾'].ratio, 729 / 512, 1e-9, '蕤宾频率比 = 729/512');
  near(byName['大吕'].ratio, 2187 / 2048, 1e-9, '大吕频率比 = 2187/2048');
  near(byName['夷则'].ratio, 6561 / 4096, 1e-9, '夷则频率比 = 6561/4096');
  near(byName['夹钟'].ratio, 19683 / 16384, 1e-9, '夹钟频率比 = 19683/16384');
  near(byName['无射'].ratio, 59049 / 32768, 1e-9, '无射频率比 = 59049/32768');
  near(byName['仲吕'].ratio, 177147 / 131072, 1e-9, '仲吕频率比 = 177147/131072');

  const s = new YuelvSim();
  const d = s.derive();
  near(d.freq, F0_DEFAULT, 1e-9, '默认选中黄钟 = 黄钟频率');
  s.set('lu', 7);
  const d7 = s.derive();
  near(d7.freq, F0_DEFAULT * 1.5, 1e-9, '林钟频率 = 1.5 × 黄钟');
  near(d7.tetFreq, F0_DEFAULT * Math.pow(2, 7 / 12), 1e-9, '林钟十二平均律参照');
  ok(d7.freq > d7.tetFreq, '三分损益林钟比平均律高');
  near(d7.cents, 1200 * Math.log2(1.5 / Math.pow(2, 7 / 12)), 1e-9, '林钟音分偏差公式');
}

console.log('\n【3】十二平均律音分偏差与五度圈');
{
  near(PURE_FIFTH_CENTS, 701.9550008653874, 1e-9, '纯五度 701.955 音分');
  near(COMMA_CENTS, 23.460010384649014, 1e-9, '五度圈差 23.460 音分');

  const lus = computeLus(9);
  const byName = Object.fromEntries(lus.map((l) => [l.name, l]));
  const expectedCents = {
    黄钟: 0, 林钟: 1.955, 太簇: 3.910, 南吕: 5.865, 姑洗: 7.820, 应钟: 9.775,
    蕤宾: 11.730, 大吕: 13.685, 夷则: 15.640, 夹钟: 17.595, 无射: 19.550, 仲吕: 21.505,
  };
  let centsOk = true;
  for (const [name, c] of Object.entries(expectedCents)) {
    if (Math.abs(byName[name].cents - c) > 0.002) {
      centsOk = false;
      console.log('    音分不符', name, byName[name].cents, c);
    }
  }
  ok(centsOk, '十二律音分偏差（相对 12-TET）');

  const genCents = GENERATION_ORDER.map((n) => byName[n].cents);
  let stepOk = true;
  for (let i = 1; i < genCents.length; i++) {
    if (Math.abs((genCents[i] - genCents[i - 1]) - (PURE_FIFTH_CENTS - 700)) > 1e-6) stepOk = false;
  }
  ok(stepOk, '生成次序上每步偏差累加 1.955 音分');

  const s = new YuelvSim({ lu: 5 });
  const d = s.derive();
  near(d.gongFifth, 678.4949904807378, 1e-6, '仲吕宫 宫→徵 = 678.495 音分（狼五度）');
  near(d.closureLen, 8.878863316906296, 1e-6, '仲吕再损一八度折算 = 8.879 寸');
  near(d.closureCents, COMMA_CENTS, 1e-6, '仲吕再损一比黄钟高 23.46 音分');
  ok(d.wolf === true, '仲吕宫标记为狼五度');
  ok(d.statusLevel === 'warn' && d.bottleneck === 2, '仲吕宫状态 warn / 瓶颈在十二律');
  ok(d.statusText.includes('不能还宫') && d.statusText.includes('23.46'), '状态说明不能还宫');

  const d0 = new YuelvSim().derive();
  near(d0.gongFifth, PURE_FIFTH_CENTS, 1e-9, '黄钟宫 宫→徵 = 纯五度');
  ok(d0.wolf === false && d0.statusLevel === 'ok' && d0.bottleneck === -1, '黄钟宫状态正常');
}

console.log('\n【4】旋宫与五声音阶');
{
  const lus = computeLus(9);
  ok(scaleForGong(0, lus).map((s) => s.name).join(',') === '黄钟,太簇,姑洗,林钟,南吕', '黄钟宫五声');
  ok(scaleForGong(1, lus).map((s) => s.name).join(',') === '大吕,夹钟,仲吕,夷则,无射', '大吕宫五声');
  ok(scaleForGong(5, lus).map((s) => s.name).join(',') === '仲吕,林钟,南吕,黄钟,太簇', '仲吕宫五声');
  near(scaleForGong(0, lus)[3].intervalCents, PURE_FIFTH_CENTS, 1e-9, '黄钟宫 宫→徵 纯五度');
  near(scaleForGong(1, lus)[3].intervalCents, PURE_FIFTH_CENTS, 1e-9, '大吕宫 宫→徵 纯五度');
  near(scaleForGong(5, lus)[3].intervalCents, 678.4949904807378, 1e-6, '仲吕宫 宫→徵 狼五度');
  const pureCount = Array.from({ length: 12 }, (_, k) => scaleForGong(k, lus)[3].intervalCents)
    .filter((c) => Math.abs(c - PURE_FIFTH_CENTS) < 1e-6).length;
  ok(pureCount === 11, '11 个宫的宫→徵为纯五度，仲吕独为狼五度', String(pureCount));
  const d = new YuelvSim({ lu: 5 }).derive();
  ok(d.scale[0].name === '仲吕' && d.scale[3].name === '黄钟', '选中仲吕时五声映射正确');
}

console.log('\n【5】单位换算与基准缩放');
{
  const d0 = new YuelvSim().derive();
  near(d0.len, 9, 1e-12, '黄钟 9 律寸');
  near(d0.lenCm, 30, 1e-9, '9 律寸 = 30 cm（今市寸折算）');
  const d7 = new YuelvSim({ lu: 7 }).derive();
  near(d7.len, 6, 1e-12, '林钟 6 律寸');
  near(d7.lenCm, 20, 1e-9, '林钟 6 律寸 = 20 cm');

  const a = new YuelvSim();
  const b = new YuelvSim({ f0: 440 });
  const da = a.derive();
  const db = b.derive();
  near(db.freq / da.freq, 440 / F0_DEFAULT, 1e-12, '改 f0 频率整体缩放');
  near(db.cents, da.cents, 1e-12, '改 f0 音分偏差不变');
  near(db.ratio, da.ratio, 1e-12, '改 f0 频率比不变');

  const c = new YuelvSim({ len0: 12 });
  const dc = c.derive();
  near(dc.len, 12, 1e-12, '改 len0 黄钟 12 寸');
  near(dc.len / da.len, 12 / 9, 1e-12, '改 len0 律管长按比例缩放');
  near(dc.freq, da.freq, 1e-12, '改 len0 本模型频率不变');
  near(dc.cents, da.cents, 1e-12, '改 len0 音分偏差不变');
  near(dc.ratio, da.ratio, 1e-12, '改 len0 频率比不变');
  const c7 = new YuelvSim({ len0: 12, lu: 7 }).derive();
  near(c7.len, 8, 1e-12, 'len0=12 时林钟 8 寸');
  near(c7.lenCm, 8 * CUN_CM, 1e-9, 'len0=12 时林钟 cm');
}

console.log('\n【6】自动轮播、暂停与时间');
{
  const s = new YuelvSim();
  s.set('auto', 1);
  s.step(2.4);
  ok(s.p.lu === 0, '不到 2.5 秒不换律');
  s.step(0.2);
  ok(s.p.lu === 7, '第一次轮播到林钟（生成次序第 2 步）', String(s.p.lu));
  s.step(2.5);
  ok(s.p.lu === 2, '第二次轮播到太簇', String(s.p.lu));

  const w = new YuelvSim({ lu: 5 });
  w.set('auto', 1);
  w.step(2.6);
  ok(w.p.lu === 0, '仲吕（第 12 步）轮播回黄钟');
  ok(Math.abs(w.theta) < TAU, 'theta 归一化在 [0, 2π)');

  const p = new YuelvSim();
  const t0 = p.time;
  const th0 = p.theta;
  p.paused = true;
  p.step(1);
  ok(p.time === t0 && p.theta === th0, '暂停时不推进时间与相位');
  const dp = p.derive();
  ok(dp.statusLevel === 'idle' && dp.status === 'paused' && dp.statusText.startsWith('已暂停'), '暂停状态为 idle/paused');
  p.paused = false;
  p.step(1);
  ok(p.time > t0 && p.theta !== th0, '恢复后继续推进');

  const q = new YuelvSim();
  q.timeScale = 2;
  q.step(1);
  near(q.time, 2, 1e-9, 'timeScale 作用于时间');
  ok(q.omega > 0 && Number.isFinite(q.omega), 'omega 为正且有限');
  ok(Array.isArray(q.drainImpacts()) && q.drainImpacts().length === 0, 'drainImpacts 返回 []');
  const before = q.time;
  q.spinUp(1);
  ok(q.time > before, 'spinUp 推进时间');

  const cl = new YuelvSim();
  cl.set('lu', 99);
  ok(cl.p.lu === 11, 'lu 上限夹到 11');
  cl.set('lu', -5);
  ok(cl.p.lu === 0, 'lu 下限夹到 0');

  const d = new YuelvSim().derive();
  let finite = true;
  for (const r of READOUTS) if (!Number.isFinite(d[r.id])) finite = false;
  ok(finite, 'READOUTS 全部为有限数');
  ok(d.statusText && d.chainNote && ['ok', 'warn', 'idle'].includes(d.statusLevel), '状态字段完整');
  ok(Number.isInteger(d.bottleneck) && d.bottleneck >= -1 && d.bottleneck < CHAIN.length, 'bottleneck 为 -1 或 CHAIN 下标');
}

console.log('\n【7】原文、史料与部件');
{
  const p1 = PASSAGE.find((p) => p.id === 'p1');
  ok(p1 && p1.ev === 'A', '自序段为 A 级');
  ok(p1.text.includes('其道太精，自揣非吾事，故临梓删去'), '自序删卷句原文');
  ok(p1.text.includes('《观象》、《乐律》二卷'), '自序含二卷名');
  ok(PASSAGE.some((p) => p.sec.includes('史记·律书')), '引《史记·律书》');
  ok(PASSAGE.some((p) => p.sec.includes('梦溪笔谈')), '引《梦溪笔谈》');
  ok(PASSAGE.every((p) => p.ev === 'A'), 'PASSAGE 均为 A 级');
  const qs = QUESTIONS.map((q) => q.q + q.a).join('');
  ok(qs.includes('仲吕') && qs.includes('还宫'), '思考题覆盖仲吕/还宫');
  ok(qs.includes('为宫') && qs.includes('旋宫'), '思考题覆盖旋宫');
  ok(HISTORICAL.some((h) => h.source.includes('天工开物') && h.value.includes('临梓删去')), '史料表含自序删卷');
  ok(HISTORICAL.some((h) => h.source.includes('史记·律书')), '史料表含《史记·律书》');

  const ids = PARTS.map((p) => p.id);
  ok(LU_IDS.every((id) => ids.includes(id)), '十二律部件 id 齐全');
  ok(['sanjin', 'lvguan', 'shengbo'].every((id) => ids.includes(id)), '三个总说部件 id 齐全');
  ok(PARTS[0].id === 'huangzhong', '首个部件为黄钟（初始部件卡）');
  ok(PARTS.find((p) => p.id === 'zhonglv').highlight.includes('不能还宫'), '仲吕部件卡点出不能还宫');
  ok(PARTS.find((p) => p.id === 'sanjin').tech.includes('23.46'), '隔八相生部件卡含五度圈差');
}

console.log('\n【8】参数默认值与仿真一致');
{
  const s = new YuelvSim();
  let all = true;
  for (const def of PARAM_DEFS) {
    if (def.def == null) continue;
    if (s.p[def.id] !== def.def) {
      all = false;
      console.log('    默认值不一致', def.id, s.p[def.id], def.def);
    }
  }
  ok(all, '仿真默认值 = PARAM_DEFS.def');
  ok(CONST.f0 === F0_DEFAULT && CONST.len0 === LEN0_DEFAULT, 'CONST 与默认基准一致');
  ok(Math.abs(CONST.cunCm - CUN_CM) < 1e-12, 'CONST.cunCm 一致');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
