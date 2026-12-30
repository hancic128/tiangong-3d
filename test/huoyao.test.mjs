/** 火药（《天工开物·佳兵第十五》火药料/硝石/硫黄）仿真自检：node test/huoyao.test.mjs */
import {
  HuoyaoSim, purityAfter, normalizeMix, mixtureMatch, grainFactor, powderIndices,
} from '../src/artifacts/huoyao/sim.js';
import {
  CONST, READOUTS, PARAM_DEFS, PASSAGE, QUESTIONS, CHAIN, META, PARTS,
} from '../src/artifacts/huoyao/data.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(6)} vs ${b.toFixed(6)})`);

console.log('\n【1】默认参数：纯度、威力、燃速、配比');
{
  const s = new HuoyaoSim();
  const d = s.derive();
  console.log(`    纯度 ${d.purity.toFixed(2)}% | 威力 ${d.power.toFixed(2)}% | 燃速 ${d.burnRate.toFixed(2)}% | 爆燃 ${d.blast.toFixed(2)}%`);
  console.log(`    配比 ${d.niterPct.toFixed(1)}:${d.sulfurPct.toFixed(1)}:${d.charcoalPct.toFixed(1)} | 硫占硝硫 ${d.sulfurShare.toFixed(1)}%`);
  ok(READOUTS.every((r) => Number.isFinite(d[r.id])), 'READOUTS 全部有数值');
  near(d.purity, 92.8, 1e-9, '2 遍提纯纯度 = 92.8%');
  near(d.mixMatch, 100, 1e-9, '75:10:15 配比效率 = 100%');
  near(d.power, 100 * d.x * grainFactor(80), 1e-9, '威力 = 100·x·细度因子');
  near(d.x, 0.928, 1e-9, 'x = min(有效硝/75, 硫/10, 炭/15)');
  near(d.effNiter, 69.6, 1e-9, '有效硝 = 75 × 0.928 = 69.6%');
  near(d.burnRate, 81.94, 1e-9, '默认燃速指数 = 81.94%');
  ok(d.status === 'ok' && d.statusLevel === 'ok' && d.bottleneck === -1, '默认工况状态正常');
  ok(d.statusText.length > 10 && d.chainNote.length > 10, '状态与链注非空');
  ok(d.sulfurShare > 10 && d.sulfurShare < 13, '默认硫占硝硫约 11.8%');
}

console.log('\n【2】硝石提纯：溶解—结晶，收益递减');
{
  const expected = [55, 82, 92.8, 97.12, 98.848];
  for (let n = 0; n <= 4; n++) {
    near(purityAfter(n) * 100, expected[n], 1e-9, `P(${n}) = ${expected[n]}%`);
  }
  ok(purityAfter(0) < purityAfter(1), '提纯一遍提高纯度');
  ok(purityAfter(4) > purityAfter(3), '再提纯仍有提高');
  const gains = [];
  for (let n = 1; n <= 4; n++) gains.push(purityAfter(n) - purityAfter(n - 1));
  ok(gains[0] > gains[1] && gains[1] > gains[2] && gains[2] > gains[3], '纯度增量逐遍递减', gains.map((g) => (g * 100).toFixed(2)).join(' > '));
  near(purityAfter(4, false), 0.55, 1e-9, '提纯关闭时强制按土硝 55% 算');
  const p0 = new HuoyaoSim({ refinePasses: 0 }).derive();
  const p4 = new HuoyaoSim({ refinePasses: 4 }).derive();
  ok(p4.power > p0.power, '提纯越充分，威力越高', `${p4.power.toFixed(1)} > ${p0.power.toFixed(1)}`);
  const off = new HuoyaoSim({ refined: 0, refinePasses: 4 }).derive();
  near(off.purity, 55, 1e-9, '关闭提纯开关：纯度回落到 55%');
  ok(off.status === 'impure' && off.bottleneck === 0 && off.statusLevel === 'warn', '未提纯 → 瓶颈在硝');
}

console.log('\n【3】配比窗口：75:10:15 最优，硝多反而下降');
{
  const ideal = powderIndices({ niter: 75, sulfur: 10, charcoal: 15, purity: 1, fineness: 100 });
  near(ideal.power, 100, 1e-9, '理想配比（P=1、细度 100）= 威力 100');
  near(ideal.mixRaw, 1, 1e-9, '理想配比匹配度 = 1');
  const n60 = powderIndices({ niter: 60, sulfur: 10, charcoal: 15, purity: 1, fineness: 100 });
  const n75 = powderIndices({ niter: 75, sulfur: 10, charcoal: 15, purity: 1, fineness: 100 });
  const n90 = powderIndices({ niter: 90, sulfur: 10, charcoal: 15, purity: 1, fineness: 100 });
  const n100 = powderIndices({ niter: 100, sulfur: 10, charcoal: 15, purity: 1, fineness: 100 });
  console.log(`    硝 60/75/90/100 → 配比效率 ${n60.mixRaw.toFixed(1)} / ${n75.mixRaw.toFixed(1)} / ${n90.mixRaw.toFixed(1)} / ${n100.mixRaw.toFixed(1)}`);
  ok(n75.power > n60.power, '硝 75 优于硝 60（不足）');
  ok(n75.power > n90.power, '硝 90 反而低于硝 75（过多）');
  ok(n90.power > n100.power, '硝 100 继续下降');
  ok(n60.mixRaw > 0.9 && n60.mixRaw < 1, '硝 60 配比偏离但没有归零');
  ok(n100.mixRaw === 0.8, '硝 100 的配比效率由炭/硫之比卡在 0.8');
  ok(mixtureMatch(0, 10, 15) === 0 && mixtureMatch(75, 0, 15) === 0 && mixtureMatch(75, 10, 0) === 0, '任一味为 0 则配比匹配度为 0');
}

console.log('\n【4】归一化、三味缺一不可、现代 / 明代比例');
{
  const a = normalizeMix(75, 10, 15);
  const b = normalizeMix(150, 20, 30);
  near(a.niter, 75, 1e-9, '75:10:15 归一化硝 = 75');
  near(b.niter, 75, 1e-9, '150:20:30 归一化硝 = 75');
  near(a.charcoal, b.charcoal, 1e-9, '归一化后炭相同');
  const pa = powderIndices({ niter: 75, sulfur: 10, charcoal: 15, purity: 0.928, fineness: 80 });
  const pb = powderIndices({ niter: 150, sulfur: 20, charcoal: 30, purity: 0.928, fineness: 80 });
  near(pa.power, pb.power, 1e-9, '归一化：威力不变');
  near(pa.burnRate, pb.burnRate, 1e-9, '归一化：燃速不变');

  const mn = new HuoyaoSim({ niter: 0 }).derive();
  const ms = new HuoyaoSim({ sulfur: 0 }).derive();
  const mc = new HuoyaoSim({ charcoal: 0 }).derive();
  ok(mn.status === 'missing-niter' && mn.bottleneck === 0 && mn.power === 0, '缺硝 → 瓶颈 0，威力 0');
  ok(ms.status === 'missing-sulfur' && ms.bottleneck === 1 && ms.power === 0, '缺硫 → 瓶颈 1，威力 0');
  ok(mc.status === 'missing-charcoal' && mc.bottleneck === 2 && mc.power === 0, '缺炭 → 瓶颈 2，威力 0');
  const allZero = new HuoyaoSim({ niter: 0, sulfur: 0, charcoal: 0 }).derive();
  ok(allZero.status === 'missing-niter' && allZero.rawTotal === 0, '全 0 → 从硝开始断链');

  // 原文「硝九硫一」「硝七硫三」：补炭 10 份后，硝:硫 仍为 9:1 / 7:3（E，炭份数是本教具补的）
  const direct = new HuoyaoSim({ niter: 90, sulfur: 10, charcoal: 10 }).derive();
  const burst = new HuoyaoSim({ niter: 70, sulfur: 30, charcoal: 10 }).derive();
  near(direct.sulfurShare, 10, 1e-9, '硝九硫一 → 硫占硝硫 10%');
  near(burst.sulfurShare, 30, 1e-9, '硝七硫三 → 硫占硝硫 30%');
  ok(Math.abs(direct.power - burst.power) < 1e-9, '补炭 10 份时两配方威力相同（都被炭卡住）');
  ok(direct.power < 60, '补炭 10 份的明代比例威力低于默认 89%');
  near(CONST.liangToQian, 10, 1e-9, '1 两 = 10 钱');
  near((1 * CONST.liangToQian) / 1, 10, 1e-9, '黄一两 : 消一钱 = 10:1（助研比例）');
}

console.log('\n【5】细度与受潮：燃速和威力');
{
  const dry = new HuoyaoSim().derive();
  const damp = new HuoyaoSim({ damp: 1 }).derive();
  near(damp.power / dry.power, CONST.moisture.dampPower, 1e-9, '受潮：威力 ×0.65');
  near(damp.burnRate / dry.burnRate, CONST.moisture.dampBurn, 1e-9, '受潮：燃速 ×0.55');
  near(damp.moisture, 5, 1e-9, '受潮含水 5%');
  near(dry.moisture, 0.5, 1e-9, '干燥含水 0.5%');
  ok(damp.status === 'damp' && damp.bottleneck === 4, '受潮 → 瓶颈在力');

  const f0 = new HuoyaoSim({ fineness: 0 }).derive();
  const f50 = new HuoyaoSim({ fineness: 50 }).derive();
  const f100 = new HuoyaoSim({ fineness: 100 }).derive();
  ok(f50.power > f0.power && f100.power > f50.power, '细度提高，威力单调增加');
  ok(f50.burnRate > f0.burnRate && f100.burnRate > f50.burnRate, '细度提高，燃速单调增加');
  near(f100.power, 92.8, 1e-9, '细度 100、2 遍提纯、理想配比：威力 = 纯度 92.8%');
  ok(f0.status === 'coarse' && f0.bottleneck === 4, '过粗 → 瓶颈在力');
  near(grainFactor(0), 0.8, 1e-9, '细度 0 的因子 = 0.8');
  near(grainFactor(100), 1, 1e-9, '细度 100 的因子 = 1');
}

console.log('\n【6】状态、瓶颈与优先级');
{
  const d = new HuoyaoSim().derive();
  ok(d.status === 'ok' && d.bottleneck === -1, '默认 ok');
  const offRatio = new HuoyaoSim({ niter: 90, sulfur: 10, charcoal: 10 }).derive();
  ok(offRatio.status === 'off-ratio' && offRatio.bottleneck === 3, '90:10:10 → 配比偏，瓶颈 3');
  ok(offRatio.mixMatch < 90, '90:10:10 配比效率 < 90%');
  const lowPurityAndRatio = new HuoyaoSim({ refined: 0, niter: 90, sulfur: 10, charcoal: 10 }).derive();
  ok(lowPurityAndRatio.bottleneck === 0, '未提纯优先于配比告警');
  const dampAndRatio = new HuoyaoSim({ damp: 1, niter: 90, sulfur: 10, charcoal: 10 }).derive();
  ok(dampAndRatio.bottleneck === 3, '配比告警优先于受潮');
  ok(d.chainNote.includes('硝 → 硫 → 炭 → 配比 → 力'), '链注包含完整链条');
}

console.log('\n【7】动画状态：step / paused / timeScale / spinUp / drainImpacts');
{
  const s = new HuoyaoSim();
  ok(s.drainImpacts().length === 0, 'drainImpacts() 返回 []');
  const t0 = s.time, th0 = s.theta;
  s.step(0.1);
  ok(s.time > t0 && s.theta > th0, 'step 推进 time 与 theta');
  s.paused = true;
  const t1 = s.time, th1 = s.theta;
  s.step(0.1);
  ok(s.time === t1 && s.theta === th1, 'paused 时不推进');
  s.paused = false;
  s.timeScale = 2;
  const t2 = s.time;
  s.step(0.1);
  near(s.time - t2, 0.2, 1e-9, 'timeScale = 2 时 dt 加倍');
  s.timeScale = 1;
  s.spinUp(10);
  ok(s.time >= 10, 'spinUp 推进时间');
  ok(s.theta > 0 && s.theta < Math.PI * 2, 'spinUp 后 theta 在 [0,2π)');
  ok(s.omega > 0, 'omega 保持正值');
}

console.log('\n【8】缓存与参数变更');
{
  const s = new HuoyaoSim();
  const a = s.derive();
  const b = s.derive();
  ok(a === b, '同参数复用缓存');
  s.set('niter', 60);
  const c = s.derive();
  ok(c !== a && Math.abs(c.power - a.power) > 1, 'set 后重新计算');
  ok(s.theta === 0, 'set 会重置动画相位');
  s.set('niter', 75);
  const e = s.derive();
  near(e.power, a.power, 0.01, '改回参数后结果一致');
  const off = new HuoyaoSim({ refined: 0 });
  near(off.derive().power, 52.8, 1e-9, '未提纯默认：威力 52.8%');
}

console.log('\n【9】数据契约：原文、部件、参数、链条、思考题');
{
  const ids = new Set(PARTS.map((p) => p.id));
  ok(['niter', 'purify', 'sulfur', 'charcoal', 'ratio', 'powder', 'blast'].every((id) => ids.has(id)), 'PARTS 含 7 个部件');
  ok(PARTS.every((p) => p.basis && p.role && p.tech && p.highlight), 'PARTS 字段齐全');
  ok(PARTS.every((p) => ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), 'PARTS 证据等级合法');
  ok(PARAM_DEFS.every((p) => sHasParam(p.id)), 'PARAM_DEFS 的 id 都在 sim.p 里');
  ok(PARAM_DEFS.some((p) => p.toggle && p.id === 'refined'), '有「提纯/未提纯」toggle');
  ok(PARAM_DEFS.some((p) => p.toggle && p.id === 'ignite'), '有「点火」toggle');
  ok(PARAM_DEFS.some((p) => p.id === 'refinePasses'), '有「提纯次数」参数');
  ok(CHAIN.join('') === '硝硫炭配比力', 'CHAIN = 硝→硫→炭→配比→力');
  ok(PASSAGE.length >= 5, '至少 5 段原文');
  ok(PASSAGE.every((p) => p.text && p.note && ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), 'PASSAGE 每条都有 text/note/ev');
  const joined = PASSAGE.map((p) => p.text).join('');
  ok(joined.includes('硝九而硫一') && joined.includes('硝七而硫三'), '原文含两条硝硫比例');
  ok(joined.includes('草木灰为铺'), '原文按维基文库作「草木灰为铺」');
  ok(joined.includes('再入水煎炼') && joined.includes('欲去杂还纯'), '原文含重复提纯');
  ok(joined.includes('入莱菔数枚同煮熟'), '原文含入莱菔同煮');
  ok(joined.includes('研消不以铁碾入石臼'), '原文含研硝禁忌');
  ok(joined.includes('经久潮性复生'), '原文含硝石受潮');
  ok(joined.includes('每黄一两，和消一钱同碾'), '原文含碾硫助研比例');
  ok(QUESTIONS.length >= 5, '至少 5 道思考题');
  ok(QUESTIONS.every((q) => q.q && q.a && q.why), '思考题均有 q/a/why');
  ok(READOUTS.length >= 8, '读数数量合理');
  ok(META.image.src === '' && META.image.note.includes('未放原图'), 'META.image 无图并注明原因');
  ok(META.chapter.includes('佳兵第十五') && META.title === '火药', 'META 标题与章节正确');
}

function sHasParam(id) {
  return Object.prototype.hasOwnProperty.call(new HuoyaoSim().p, id);
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
