/** 蚕桑（养蚕）仿真自检：node test/cansang.test.mjs */
import { CansangSim, tempFactorAt, diseaseRiskAt, instarAt } from '../src/artifacts/cansang/sim.js';
import {
  CONST, READOUTS, CHAIN, PARAM_DEFS, QUESTIONS, PASSAGE, PARTS,
  HISTORICAL, SOURCES, META,
} from '../src/artifacts/cansang/data.js';
import artifact from '../src/artifacts/cansang/index.js';

let fails = 0;
const ok = (c, l, x = '') => {
  console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`);
  if (!c) fails++;
};
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${Number(a).toFixed(4)} vs ${Number(b).toFixed(4)})`);

console.log('\n【1】默认参数与单位换算');
{
  const s = new CansangSim();
  const d = s.derive();
  console.log(`    ${d.eggs} 卵 | 室温 ${d.temp}℃ + 火 = ${d.effTemp}℃ | 湿度 ${d.humidity}% | 叶 ${d.leaf} kg | 日龄 ${d.ageDays}`);
  console.log(`    ${d.instar} 龄 | 有效日龄 ${d.effAge.toFixed(1)} | 结茧 ${(d.spin * 100).toFixed(0)}% | 产茧 ${d.yieldKg.toFixed(2)} kg | 丝 ${d.silkKg.toFixed(2)} kg`);
  ok(d.eggs === 10000, '默认卵量 10,000 粒');
  ok(d.temp === 22 && d.warm === true, '默认室温 22℃、炭火开');
  near(d.effTemp, 25, 1e-9, '有效温度 = 室温 + 炭火 3℃');
  near(d.moths, 50, 1e-9, '折合蚕蛾 = 卵量 / 200（一蛾二百余粒）');
  near(d.leafNeed, 10000 * CONST.egg.hatch * 0.98 * CONST.leaf.rationG / 1000, 1e-9, '全龄需叶 = 潜在幼虫 × 38 g');
  near(d.survival, d.larvae / d.eggs, 1e-12, '成活率 = 成活蚕 / 卵量');
  near(d.leafPerCocoon, CONST.leaf.rationG / CONST.cocoon.massG, 1e-9, '桑叶/茧 = 38 g ÷ 1.8 g');
  near(d.yieldKg, d.cocoons * CONST.cocoon.massG / 1000, 1e-12, '产茧 = 茧数 × 单茧重');
  near(d.silkKg, d.yieldKg * CONST.cocoon.shellRatio * CONST.cocoon.reelingYield, 1e-12, '缫丝 = 产茧 × 茧层率 × 缫丝率');
  near(d.spin, 0.75, 1e-12, '默认日龄 23 → 结茧进度 75%');
  ok(d.instar === 5, '默认 5 龄');
  ok(d.status === 'ok' && d.statusLevel === 'ok', '默认状态正常');
  ok(d.bottleneck === -1, '默认无瓶颈');
  ok(typeof d.statusText === 'string' && d.statusText.length > 0, '有 statusText');
  ok(typeof d.chainNote === 'string' && d.chainNote.length > 0, '有 chainNote');
  for (const r of READOUTS) {
    ok(Number.isFinite(d[r.id]), `READOUT ${r.id} 有数值`, String(d[r.id]));
  }
  ok(CHAIN.join('→') === '蚕种→桑→龄期→茧→丝', 'CHAIN 五环');
  ok(PARAM_DEFS.every((p) => p.id === 'eggs' || p.id in s.p || p.id in d), '参数 id 都能被 derive 消费');
  ok(PARAM_DEFS.every((p) => s.p[p.id] !== undefined), '仿真默认值与参数表一一对应');
}

console.log('\n【2】温度窗口：太冷生长慢，太热易病');
{
  ok(tempFactorAt(24) === 1 && tempFactorAt(27) === 1, '24–27℃ 温度适合度为 1');
  ok(tempFactorAt(22) < 1, '22℃ 低于窗口，生长变慢');
  ok(tempFactorAt(28) < 1, '28℃ 高于窗口，生长变慢');
  ok(tempFactorAt(18) < tempFactorAt(24), '18℃ 比 24℃ 生长慢');
  ok(tempFactorAt(32) < tempFactorAt(24), '32℃ 比 24℃ 生长慢');

  const at = (o) => new CansangSim(o).derive();
  const cold = at({ temp: 18, warm: 0 });
  const good = at({ temp: 24, warm: 0 });
  const hot = at({ temp: 30, warm: 0 });
  console.log(`    18℃ ${cold.yieldKg.toFixed(2)} kg | 24℃ ${good.yieldKg.toFixed(2)} kg | 30℃ ${hot.yieldKg.toFixed(2)} kg`);
  ok(cold.yieldKg === 0, '18℃ 太冷，结不了茧');
  ok(good.yieldKg > 10, '24℃ 产茧量高');
  ok(hot.yieldKg < good.yieldKg && hot.yieldKg > 0, '30℃ 产茧量下降');
  ok(good.yieldKg > cold.yieldKg && good.yieldKg > hot.yieldKg, '温度—产茧量非单调，24℃ 最高');
  ok(hot.diseaseRisk > good.diseaseRisk, '30℃ 比 24℃ 更容易病');
  ok(cold.status === 'cold' && cold.bottleneck === 2, '偏冷瓶颈指向龄期');
  ok(hot.status === 'hot' && hot.bottleneck === 2, '偏热瓶颈指向龄期');

  const overheat = at({ temp: 28, warm: 1 });
  ok(overheat.effTemp === 31, '28℃ 再开炭火，有效温度 31℃');
  ok(overheat.diseaseRisk > 0.15, '有效 31℃ 病征风险显著上升');
  ok(overheat.status === 'hot', '有效的过高温度判为偏热');
}

console.log('\n【3】桑叶：不足则瘦，过量只浪费');
{
  const at = (leaf) => new CansangSim({ leaf }).derive();
  const zero = at(0), low = at(200), mid = at(360), high = at(600);
  console.log(`    0 kg ${zero.yieldKg.toFixed(2)} | 200 kg ${low.yieldKg.toFixed(2)} | 360 kg ${mid.yieldKg.toFixed(2)} | 600 kg ${high.yieldKg.toFixed(2)}`);
  ok(zero.yieldKg === 0, '无叶不结茧');
  ok(low.yieldKg > 0 && low.yieldKg < mid.yieldKg, '叶不足，产茧下降');
  ok(mid.leafFactor === 1, '360 kg 满足全龄需求');
  ok(high.yieldKg === mid.yieldKg, '600 kg 不再增产');
  ok(high.leafWaste > mid.leafWaste, '600 kg 余叶更多');
  ok(low.leafWaste === 0, '200 kg 没有余叶');
  near(low.leafPerCocoon, CONST.leaf.rationG / (CONST.cocoon.massG * low.leafFactor), 1e-9, '叶不足时桑叶/茧变大');
  ok(low.leafPerCocoon > mid.leafPerCocoon, '叶不足时每 kg 茧耗更多叶');
  ok(low.status === 'leaf' && low.bottleneck === 1, '叶不足瓶颈指向桑');
  ok(high.status === 'waste' && high.bottleneck === 1, '叶过量判定为浪费');
  ok(zero.status === 'noleaf' && zero.bottleneck === 1, '无叶判定');
  const halfLeaf = at(200);
  ok(halfLeaf.leafCoverage < 1, '200 kg 不到全龄需求');
  near(halfLeaf.leafNeed, mid.leafNeed, 1e-9, '需叶量不随供给变化');
}

console.log('\n【4】龄期、老熟与过老');
{
  const at = (ageDays) => new CansangSim({ ageDays }).derive();
  const a10 = at(10), a16 = at(16), a20 = at(20), a22 = at(22), a24 = at(24), a28 = at(28), a30 = at(30);
  ok(instarAt(0) === 1, '0 日 1 龄');
  ok(instarAt(4) === 2, '4 日 2 龄');
  ok(instarAt(8) === 3, '8 日 3 龄');
  ok(instarAt(12) === 4, '12 日 4 龄');
  ok(instarAt(16) === 5, '16 日 5 龄');
  ok(instarAt(40) === 5, '龄期封顶 5');
  ok(a10.instar === 3 && a10.spin === 0, '10 日 3 龄、未结茧');
  ok(a16.instar === 5 && a16.spin === 0, '16 日 5 龄、仍未结茧');
  ok(a20.spin === 0 && a20.status === 'immature', '20 日刚老熟，结茧进度仍为 0');
  near(a22.spin, 0.5, 1e-12, '22 日结茧进度 50%');
  near(a24.spin, 1, 1e-12, '24 日结茧进度 100%');
  ok(a24.yieldKg > a22.yieldKg, '24 日比 22 日产茧多');
  ok(a24.silkKg > a28.silkKg && a28.silkKg > a30.silkKg, '过老后茧壳变薄，缫丝量下降');
  ok(a28.status === 'over' && a28.bottleneck === 3, '28 日判定过老，瓶颈在茧');
  ok(a30.overMature === 1, '30 日过老进度到顶');
  ok(a10.statusLevel === 'idle', '未老熟为 idle 而非故障');
}

console.log('\n【5】湿度、湿叶与病征');
{
  const dry = diseaseRiskAt(25, 65, false, 23);
  const humid = diseaseRiskAt(25, 90, false, 23);
  ok(Math.abs(dry - CONST.disease.base) < 1e-12, '65% 湿度时只有基础病征风险');
  ok(humid > dry, '湿度 90% 病征风险上升');
  ok(diseaseRiskAt(25, 90, true, 10) > diseaseRiskAt(25, 90, true, 23), '大眠前湿叶风险更高');
  ok(Math.abs(diseaseRiskAt(25, 65, true, 23) - diseaseRiskAt(25, 65, false, 23)) < 1e-12, '大眠后湿叶在本模型不增风险');
  ok(Math.abs(diseaseRiskAt(25, 65, true, 10) - (dry + CONST.disease.wetLeafEarly)) < 1e-12, '大眠前湿叶 +12% 风险');
  ok(diseaseRiskAt(32, 65, false, 23) > dry, '高温也增加病征风险');

  const at = (o) => new CansangSim(o).derive();
  const base = at({});
  const wetEarly = at({ ageDays: 10, wetLeaf: 1 });
  const wetLate = at({ ageDays: 23, wetLeaf: 1 });
  const dryEarly = at({ ageDays: 10, wetLeaf: 0 });
  const hum = at({ humidity: 90 });
  ok(wetEarly.diseaseRisk > dryEarly.diseaseRisk, '日龄 10 湿叶比干叶风险高');
  ok(wetEarly.status === 'wet' && wetEarly.bottleneck === 2, '大眠前湿叶判湿叶瓶颈');
  ok(wetLate.status === 'ok', '大眠后湿叶不判故障');
  ok(hum.diseaseRisk > base.diseaseRisk, '高湿病征风险上升');
  ok(hum.survival < base.survival, '高湿成活率下降');
  ok(hum.yieldKg < base.yieldKg, '高湿产茧量下降');
  ok(hum.status === 'humid' && hum.bottleneck === 2, '高湿瓶颈指向龄期');
}

console.log('\n【6】炭火助暖开关');
{
  const on = new CansangSim({ temp: 22, warm: 1 }).derive();
  const off = new CansangSim({ temp: 22, warm: 0 }).derive();
  console.log(`    开：有效 ${on.effTemp}℃，产茧 ${on.yieldKg.toFixed(2)} kg；关：有效 ${off.effTemp}℃，产茧 ${off.yieldKg.toFixed(2)} kg`);
  ok(on.effTemp === 25 && off.effTemp === 22, '炭火把室温 22℃ 抬到 25℃');
  ok(on.yieldKg > off.yieldKg, '开火比关火产茧多');
  ok(off.status === 'cold' && off.bottleneck === 2, '关火后偏冷，瓶颈在龄期');
  const hotRoom = new CansangSim({ temp: 26, warm: 0 }).derive();
  ok(hotRoom.yieldKg === on.yieldKg, '室温本就在窗口内时，关火不降产');
  const openHot = new CansangSim({ temp: 28, warm: 1 }).derive();
  ok(openHot.yieldKg === 0, '室温高时开火反而过温');
}

console.log('\n【7】运动学与状态');
{
  const s = new CansangSim();
  s.step(0.1);
  ok(s.theta > 0, 'step 后 theta 前进');
  ok(s.omega > 0 && s.omega < CONST.motion.omega, 'omega 从 0 起步，向目标靠近');
  near(s.time, 0.1, 1e-9, 'time 按 dt 累计');
  s.spinUp(8);
  near(s.omega, CONST.motion.omega, 1e-9, 'spinUp 后 omega 到目标');
  const before = s.theta;
  s.paused = true;
  s.step(0.5);
  near(s.theta, before, 1e-12, '暂停时不转');
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts 返回空数组');
  const scale = new CansangSim();
  scale.timeScale = 2;
  scale.step(0.5);
  near(scale.time, 1, 1e-9, 'timeScale 缩放步长');
  const bad = new CansangSim({ eggs: 0 }).derive();
  ok(bad.status === 'noegg' && bad.statusLevel === 'idle', '无卵时停在蚕种');
  ok(bad.yieldKg === 0, '无卵无茧');
  for (const d of [new CansangSim().derive(), new CansangSim({ temp: 18, warm: 0 }).derive(), new CansangSim({ ageDays: 10 }).derive()]) {
    ok(['ok', 'warn', 'idle'].includes(d.statusLevel), 'statusLevel 取值合法', d.statusLevel);
    ok(Number.isInteger(d.bottleneck) && d.bottleneck >= -1 && d.bottleneck < CHAIN.length, 'bottleneck 是 CHAIN 下标或 -1');
  }
}

console.log('\n【8】数据与器物契约');
{
  ok(artifact.id === 'cansang', 'id = cansang');
  ok(artifact.title === '蚕桑', 'title = 蚕桑');
  ok(artifact.chapter === '乃服第二 · 蚕种/养蚕', 'chapter 与集成约定一致');
  ok(artifact.Sim === CansangSim, 'index 导出 Sim');
  ok(typeof artifact.build === 'function', 'index 导出 build');
  ok(Array.isArray(artifact.views) && artifact.views.some((v) => v.clip), 'views 含剖视');
  ok(artifact.clip && typeof artifact.clip.min === 'number' && typeof artifact.clip.max === 'number', 'clip 区间存在');
  ok(META.image && META.image.src === '', 'META.image.src 为空');
  ok(META.image.note.includes('暂未取得'), 'META.image.note 说明无图');
  ok(PARAM_DEFS.filter((p) => p.toggle).length >= 1, '至少一个 toggle 参数');
  ok(PARAM_DEFS.some((p) => p.id === 'warm' && p.toggle), '炭火助暖为 toggle');
  ok(PARAM_DEFS.some((p) => p.id === 'wetLeaf' && p.toggle), '湿叶为 toggle');
  ok(PASSAGE.length >= 13, 'PASSAGE 覆盖 13 节', String(PASSAGE.length));
  ok(PASSAGE.every((p) => p.note && ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), '每条 PASSAGE 带 note 与 ev');
  const text = PASSAGE.map((p) => p.text).join('');
  for (const key of [
    '一蛾计生卵二百余粒', '唯嘉、湖两郡', '值寒冷则用炭火于室内助暖',
    '大眠以后，径食湿叶', '喉下两唊通明', '每盆加火半斤',
    '凡茧造三日', '圆正独蚕茧', '低种经浴',
  ]) ok(text.includes(key), `原文含「${key}」`);
  ok(QUESTIONS.length >= 5, '思考题至少 5 道', String(QUESTIONS.length));
  ok(QUESTIONS.every((q) => q.a && q.why), '每题带 a 与 why');
  ok(QUESTIONS.some((q) => q.q.includes('温度') || q.q.includes(' ℃')), '有温度题');
  ok(QUESTIONS.some((q) => q.q.includes('桑叶')), '有桑叶题');
  ok(QUESTIONS.some((q) => q.q.includes('日龄') || q.q.includes('老足')), '有龄期题');
  ok(PARTS.length >= 6, '部件数足够', String(PARTS.length));
  ok(new Set(PARTS.map((p) => p.id)).size === PARTS.length, '部件 id 不重复');
  for (const id of ['seed', 'mulberry', 'worm', 'rack', 'cocoon', 'fire', 'room']) {
    ok(PARTS.some((p) => p.id === id), `部件含 ${id}`);
  }
  ok(HISTORICAL.length >= 10, '史料对照条数足够');
  ok(HISTORICAL.some((h) => h.ev === 'E'), '史料表含 E 级复原行');
  ok(SOURCES.length >= 13, '来源条数覆盖各节', String(SOURCES.length));
  ok(artifact.data.HISTORICAL_NOTE && artifact.data.HISTORICAL_NOTE.length > 0, '有 HISTORICAL_NOTE');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
