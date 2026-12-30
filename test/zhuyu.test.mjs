/** 珠玉（《天工开物·珠玉第十八》）仿真与数据自检：node test/zhuyu.test.mjs */
import artifact from '../src/artifacts/zhuyu/index.js';
import {
  ZhuyuSim, diameterMmAt, nacreMmAt, spacingNmAt, interferenceHueNmAt,
  lusterIndexFromNacre, riskAt, jadeHardness, jadeDensity, knifeScratchUm,
  jadeGlossIndex, wavelengthToHueDeg,
} from '../src/artifacts/zhuyu/sim.js';
import {
  CONST, META, PASSAGE, PARTS, PARAM_DEFS, READOUTS, CHAIN, QUESTIONS,
  HISTORICAL, SOURCES, HISTORICAL_NOTE,
} from '../src/artifacts/zhuyu/data.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(6)} vs ${b.toFixed(6)})`);

console.log('\n【1】数据契约与外壳接口');
{
  const d = new ZhuyuSim().derive();
  const missing = READOUTS.map((r) => r.id).filter((id) => typeof d[id] !== 'number' || !Number.isFinite(d[id]));
  ok(missing.length === 0, 'derive() 覆盖 READOUTS 全部 id', missing.join(',') || `${READOUTS.length}/${READOUTS.length}`);
  ok(typeof d.statusText === 'string' && d.statusText.length > 0, '有 statusText');
  ok(['ok', 'warn', 'idle'].includes(d.statusLevel), 'statusLevel ∈ {ok,warn,idle}', d.statusLevel);
  ok(Number.isInteger(d.bottleneck) && d.bottleneck >= -1 && d.bottleneck < CHAIN.length,
    'bottleneck 是 CHAIN 下标或 -1', String(d.bottleneck));
  ok(typeof d.chainNote === 'string' && d.chainNote.length > 0, '有 chainNote');
  ok(JSON.stringify(CHAIN) === JSON.stringify(['蚌', '珠层', '珠', '玉', '辨']), 'CHAIN = 蚌→珠层→珠→玉→辨');
  ok(d.status === 'ok' && d.bottleneck === -1, '默认工况正常');
  ok(PARAM_DEFS.length >= 2 && PARAM_DEFS.some((p) => p.toggle), '至少一个 toggle 开关');
  ok(PARAM_DEFS.some((p) => p.id === 'genuine' && p.toggle), '有「真玉 / 仿玉」开关');
  ok(PARAM_DEFS.some((p) => p.id === 'years'), '有「育珠年数」参数');
  ok(artifact.id === 'zhuyu' && artifact.title === '珠玉' && artifact.chapter === '珠玉第十八', 'index 契约 id/title/chapter');
  ok(typeof artifact.Sim === 'function' && typeof artifact.build === 'function', 'index 暴露 Sim 与 build');
  ok(Array.isArray(artifact.views) && artifact.views.length >= 4, '至少 4 个视角预设');
  ok(artifact.views.some((v) => v.id === 'overview'), '有 overview 视角');
  ok(artifact.views.some((v) => v.id === 'section' && v.clip === true), '有 section 剖视（clip:true）');
  ok(artifact.clip && artifact.clip.min < artifact.clip.max, '有 clip 范围');
  ok(Array.isArray(artifact.data?.READOUTS), 'index 的 data 带 READOUTS');
}

console.log('\n【2】史料、插图与部件');
{
  ok(META.image.src === '' && META.image.caption === '', 'META.image 无图（src/caption 为空）');
  ok(/暂未取得可用的公有领域数字化版本/.test(META.image.note), '无图说明写明暂未取得公有领域数字化版本');
  ok(!/AI|生成/.test(META.image.note), '未用 AI 生成文物图');
  ok(PASSAGE.length >= 10, 'PASSAGE 条数足够', String(PASSAGE.length));
  ok(PASSAGE.every((p) => p.text && p.note && ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), '每条 PASSAGE 带原文、note 与 ev');
  ok(PASSAGE.some((p) => p.text.includes('凡珍珠必产蚌腹')), '原文含「凡珍珠必产蚌腹」');
  ok(PASSAGE.some((p) => p.text.includes('采取太频，则其生不继')), '原文含「采取太频，则其生不继」');
  ok(PASSAGE.some((p) => p.text.includes('凡玉，唯白与绿两色')), '原文含「凡玉，唯白与绿两色」');
  ok(PASSAGE.some((p) => p.text.includes('冶铁为圆盘，以盆水盛沙')), '原文含「冶铁为圆盘，以盆水盛沙」');
  ok(PASSAGE.some((p) => p.text.includes('凡宝石皆出井中')), '原文含「凡宝石皆出井中」');
  ok(QUESTIONS.length >= 5 && QUESTIONS.every((q) => q.q && q.a && q.why), '思考题 ≥ 5，且带 a/why');
  ok(QUESTIONS.some((q) => q.q.includes('铁刀') && q.q.includes('玉')), '有铁刀与玉的鉴别题');
  ok(PARTS.length >= 6 && PARTS.every((p) => p.id && p.name && p.ev), 'PARTS 结构完整');
  const hotspotIds = ['mussel', 'pond', 'nacre', 'pearl', 'jade', 'knife', 'basin', 'gem'];
  ok(hotspotIds.every((id) => PARTS.some((p) => p.id === id)), 'PARTS 覆盖 3D 热点 id');
  ok(PARTS.every((p) => hotspotIds.includes(p.id)), '3D 热点都有对应部件卡');
  ok(HISTORICAL.length >= 8 && HISTORICAL.every((h) => h.ev && h.source), 'HISTORICAL 条目有来源/等级');
  ok(SOURCES.length >= 4 && SOURCES.every((x) => x.cite), 'SOURCES 条目完整');
  ok(typeof HISTORICAL_NOTE === 'string' && HISTORICAL_NOTE.includes('E'), 'HISTORICAL_NOTE 说明 E 级复原');
}

console.log('\n【3】育珠年数：珠径、珠层、光泽、风险');
{
  const s = new ZhuyuSim({ years: 4 });
  const d = s.derive();
  near(d.diameter, diameterMmAt(4), 1e-12, '珠径 = 模型函数');
  near(d.nacre, nacreMmAt(4), 1e-12, '珠层 = 模型函数');
  near(d.diameter, CONST.pearl.diameterMaxMm * (1 - Math.exp(-4 / CONST.pearl.diameterTauYears)), 1e-12,
    '珠径 = d_max·(1−e^(−t/τ_d))');
  near(d.nacre, CONST.pearl.nacreMaxMm * (1 - Math.exp(-4 / CONST.pearl.nacreTauYears)), 1e-12,
    '珠层 = h_max·(1−e^(−t/τ_h))');
  near(d.luster, lusterIndexFromNacre(d.nacre), 1e-12, '光泽 = f(珠层)');
  near(d.risk, riskAt(4), 1e-12, '风险 = 模型函数');
  near(d.survival, 1 - d.risk, 1e-12, '成活率 = 1 − 风险');

  const at = (y) => new ZhuyuSim({ years: y }).derive();
  const y1 = at(1), y4 = at(4), y8 = at(8);
  console.log(`    1年 ${y1.diameter.toFixed(2)} mm / ${y1.luster.toFixed(0)} | 4年 ${y4.diameter.toFixed(2)} mm / ${y4.luster.toFixed(0)} | 8年 ${y8.diameter.toFixed(2)} mm / ${y8.luster.toFixed(0)}`);
  ok(y8.diameter > y4.diameter && y4.diameter > y1.diameter, '年数增加，珠径增大');
  ok(y8.nacre > y4.nacre && y4.nacre > y1.nacre, '年数增加，珠层增厚');
  ok(y8.luster > y4.luster && y4.luster > y1.luster, '年数增加，光泽增强');
  ok(y8.risk > y4.risk && y4.risk > y1.risk, '年数增加，风险上升');
  ok((at(5).diameter - y4.diameter) < (at(2).diameter - y1.diameter), '珠径增量递减（收益递减）');
  ok((at(8).luster - at(5).luster) < (at(2).luster - y1.luster), '光泽增量也递减');
  ok(y1.status === 'young' && y1.bottleneck === 1, '1 年判珠层过薄，瓶颈在珠层');
  ok(y8.status === 'risky' && y8.bottleneck === 2, '8 年风险过高，瓶颈在珠');
  ok(y8.risk <= CONST.pearl.riskMax + 1e-12, '风险不超过上限');
  ok(lusterIndexFromNacre(0) === 100 * CONST.pearl.lusterFloor, '珠层为 0 时取底光泽');
  near(lusterIndexFromNacre(CONST.pearl.nacreMaxMm), 100, 1e-9, '珠层到上限时光泽 = 100');
}

console.log('\n【4】珠层—光泽—薄膜干涉');
{
  const d = new ZhuyuSim({ years: 4 }).derive();
  const P = CONST.pearl;
  near(d.spacingNm, spacingNmAt(4), 1e-12, '片间距 = 模型函数');
  near(d.hue, interferenceHueNmAt(4), 1e-12, '干涉主色 = 模型函数');
  near(d.hue, 2 * P.nacreIndex * d.spacingNm / P.interferenceOrder, 1e-9,
    '2n·d = m·λ（m=2）');
  near(2 * P.nacreIndex * d.spacingNm / d.hue, P.interferenceOrder, 1e-9, '反解干涉级次 = 2');
  const y1 = new ZhuyuSim({ years: 1 }).derive();
  const y8 = new ZhuyuSim({ years: 8 }).derive();
  ok(y8.hue > y1.hue, '年数增加，干涉主色红移（nm 增大）', `${y1.hue.toFixed(0)} → ${y8.hue.toFixed(0)}`);
  ok(y1.hue >= 380 && y8.hue <= 750, '干涉主色落在可见光范围');
  ok(wavelengthToHueDeg(y1.hue) >= 0 && wavelengthToHueDeg(y1.hue) < 360, '波长→色相角在 0–360');
  ok(wavelengthToHueDeg(650) < wavelengthToHueDeg(520), '长波向红端（色相角更小）');
}

console.log('\n【5】玉：莫氏硬度、刀痕与仿玉');
{
  const T = new ZhuyuSim({ genuine: 1 }).derive();
  const F = new ZhuyuSim({ genuine: 0 }).derive();
  near(T.hardness, CONST.jade.trueHardness, 1e-12, '真玉硬度 = 6.2');
  near(F.hardness, CONST.jade.fakeHardness, 1e-12, '仿玉硬度 = 5.3');
  near(T.scratch, 0, 1e-12, '真玉：铁刀（5.5）划不动，刀痕 0');
  near(F.scratch, (CONST.jade.knifeHardness - CONST.jade.fakeHardness) * CONST.jade.scratchScaleUm, 1e-9,
    '仿玉刀痕 = (刀硬度 − 样硬度) × 标度');
  ok(F.scratch > 0, '仿玉留痕', F.scratch.toFixed(2));
  ok(jadeHardness(true) > CONST.jade.knifeHardness, '真玉比铁刀硬');
  ok(jadeHardness(false) < CONST.jade.knifeHardness, '仿玉比铁刀软');
  ok(CONST.jade.quartzHardness > CONST.jade.knifeHardness, '石英（石）也划不动刀——硬度不能单独证明真玉');
  near(jadeGlossIndex(true), 100 * (1 - CONST.jade.trueRoughness), 1e-9, '真玉光泽指数 = 1 − 粗糙度');
  ok(F.jadeGloss > T.jadeGloss, '仿玻璃比真玉更“亮”');
  ok(F.status === 'fake' && F.statusLevel === 'warn' && F.bottleneck === 3, '仿玉状态：warn，瓶颈在玉');
  ok(T.status === 'ok' && T.bottleneck === -1, '真玉 + 4 年状态正常');
}

console.log('\n【6】密度、浮沉与掂重');
{
  const T = new ZhuyuSim({ genuine: 1 }).derive();
  const F = new ZhuyuSim({ genuine: 0 }).derive();
  near(T.density, CONST.jade.trueDensity, 1e-12, '真玉密度 = 2.95 g/cm³');
  near(F.density, CONST.jade.fakeDensity, 1e-12, '仿玉密度 = 2.50 g/cm³');
  near(T.heft, CONST.jade.trueDensity * CONST.jade.sampleVolumeCm3, 1e-12, '掂重 = 密度 × 10 cm³');
  near(T.heft, 29.5, 1e-9, '10 cm³ 真玉 = 29.5 g');
  near(F.heft, 25.0, 1e-9, '10 cm³ 仿玉 = 25.0 g');
  ok(T.density > 1 && F.density > 1, '真玉、仿玉都比水重（都会沉）');
  ok(CONST.jade.quartzDensity > CONST.jade.fakeDensity && CONST.jade.quartzDensity < CONST.jade.trueDensity,
    '石英岩密度介于仿玉与真玉之间');
  near(CONST.jade.sampleVolumeCm3 * 1000, 10000, 1e-9, '单位换算：10 cm³ = 10000 mm³');
  near((CONST.jade.sampleVolumeCm3 / 1000) * 1000, 10, 1e-12, '单位换算：10 mL = 10 cm³');
}

console.log('\n【7】运动、暂停与接口');
{
  const s = new ZhuyuSim();
  s.step(0.1);
  ok(s.theta > 0, 'step 后 theta 前进');
  ok(s.omega > 0 && s.omega < s._targetOmega(), 'omega 从 0 起步，向目标靠近');
  near(s.time, 0.1, 1e-9, 'time 按 dt 累计');
  s.spinUp(8);
  near(s.omega, s._targetOmega(), 0.01, 'spinUp 后 omega 到目标');
  const before = s.theta;
  s.paused = true;
  s.step(0.5);
  near(s.theta, before, 1e-12, '暂停时不转');
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts 返回空数组');
  const scale = new ZhuyuSim();
  scale.timeScale = 2;
  scale.step(0.5);
  near(scale.time, 1, 1e-9, 'timeScale 缩放步长');
  const zero = new ZhuyuSim({ years: 0 }).derive();
  ok(zero.statusLevel === 'idle' && zero.bottleneck === 0, '0 年：idle，瓶颈在蚌');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
