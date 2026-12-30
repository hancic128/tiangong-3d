/** 彰施（染色）仿真自检：node test/zhangshi.test.mjs */
import {
  ZhangshiSim, soakFactorAt, limeFactorAt, affinityAt, uptakeAfter,
  fixationAt, oxidationAt,
} from '../src/artifacts/zhangshi/sim.js';
import {
  CONST, READOUTS, CHAIN, PARAM_DEFS, QUESTIONS, PASSAGE, PARTS, META, HISTORICAL,
} from '../src/artifacts/zhangshi/data.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(4)} vs ${b.toFixed(4)})`);

console.log('\n【1】默认参数、单位换算与读数');
{
  const s = new ZhangshiSim();
  const d = s.derive();
  console.log(`    蓝草 ${s.p.leafKg} kg/日 | 浸 ${s.p.soakDays} 日 | 石灰 ${s.p.limePct}% | 染液 ${d.conc.toFixed(2)} g/L`);
  console.log(`    纯靛 ${d.pureIndigo.toFixed(0)} g/日 | 上染 ${(d.uptake * 100).toFixed(1)}% | 固色 ${(d.fixation * 100).toFixed(0)}% | 色深 ${(d.colorDepth * 100).toFixed(1)}%`);
  console.log(`    日染布 ${d.clothPerDay.toFixed(1)} 匹 | 每匹耗靛 ${d.dyePerCloth.toFixed(1)} g | 可配染液 ${d.bathLiter.toFixed(1)} L`);

  near(soakFactorAt(7), 1, 1e-12, '原文「水浸七日」= 模型最佳点');
  near(limeFactorAt(5), 1, 1e-12, '原文「五升/石」按 1 石 = 100 升换算 = 5%，= 模型最佳点');
  ok(CONST.indigo.soakOptDays === 7 && CONST.indigo.limeOptPct === 5, '7 日与 5% 的默认值来自原载');
  near(d.soak, 1, 1e-12, '默认浸泡发酵度 = 1');
  near(d.limeEffect, 1, 1e-12, '默认石灰沉淀效果 = 1');
  near(d.indigoYield, CONST.indigo.yieldFraction, 1e-12, '默认蓝靛得率 = 0.7%');
  near(d.pasteKg, 100 * 0.007, 1e-12, '日产靛泥 = 蓝草 × 得率');
  near(d.pureIndigo, d.pasteKg * CONST.indigo.purity * 1000, 1e-9, '可用纯靛 = 靛泥 × 25% × 1000');
  near(d.bathLiter, d.pureIndigo / 1.5, 1e-9, '可配染液 = 纯靛 ÷ 目标浓度');
  near(d.conc, 1.5, 1e-12, '默认实配浓度 = 1.5 g/L');
  near(d.k, affinityAt(d.conc, 20, true), 1e-12, '每次亲和 k = affinityAt(浓度, 时间, 媒染)');
  near(d.uptake, uptakeAfter(4, d.k), 1e-12, '上染率 = 1 − (1−k)^4');
  near(d.fixation, 0.92, 1e-12, '默认固色率 = 92%');
  near(d.oxidation, 1, 1e-12, '默认氧化显色 = 100%');
  near(d.colorDepth, d.uptake * d.fixation * d.oxidation, 1e-12, '色深 = 上染 × 固色 × 氧化');
  near(d.marginal, (d.uptake - uptakeAfter(3, d.k)) * d.fixation * d.oxidation, 1e-12, '本次增深 = 第 4 次与第 3 次之差');
  near(d.dyePerCloth, d.uptake * d.fixation * 4 * 8, 1e-12, '每匹耗靛 = 上染 × 固色 × 4 m² × 8 g/m²');
  near(d.clothPerDay, Math.min(d.nDye, d.nVat), 1e-12, '日染布 = min(供靛可染, 染缸可染)');
  ok(d.status === 'ok' && d.statusLevel === 'ok', '默认状态正常');
  ok(d.bottleneck === -1, '默认无瓶颈');
  ok(typeof d.statusText === 'string' && d.statusText.length > 0, '有 statusText');
  ok(typeof d.chainNote === 'string' && d.chainNote.length > 0, '有 chainNote');
  for (const r of READOUTS) {
    ok(Number.isFinite(d[r.id]), `READOUT ${r.id} 有数值`, String(d[r.id]));
  }
  ok(CHAIN.join('→') === '蓝草→制靛→染液→布→色', 'CHAIN 五环');
}

console.log('\n【2】浸染次数：色深递增但边际递减，趋饱和');
{
  const at = (dips) => new ZhangshiSim({ dips }).derive();
  const d1 = at(1), d2 = at(2), d3 = at(3), d4 = at(4), d8 = at(8), d12 = at(12);
  console.log(`    1 次 ${(d1.colorDepth * 100).toFixed(1)}% | 2 次 ${(d2.colorDepth * 100).toFixed(1)}% | 4 次 ${(d4.colorDepth * 100).toFixed(1)}% | 8 次 ${(d8.colorDepth * 100).toFixed(1)}%`);
  console.log(`    逐次增深 ${(d1.marginal * 100).toFixed(1)} → ${(d2.marginal * 100).toFixed(1)} → ${(d3.marginal * 100).toFixed(1)} → ${(d4.marginal * 100).toFixed(1)} 点`);
  ok(d1.colorDepth < d2.colorDepth && d2.colorDepth < d3.colorDepth
    && d3.colorDepth < d4.colorDepth && d4.colorDepth < d8.colorDepth
    && d8.colorDepth < d12.colorDepth, '浸染次数越多，色深越大');
  ok(d1.marginal > d2.marginal && d2.marginal > d3.marginal
    && d3.marginal > d4.marginal && d4.marginal > d8.marginal
    && d8.marginal > d12.marginal, '每次增深越来越小（收益递减）');
  ok(d8.marginal < d1.marginal * 0.05, '第 8 次增深已不到第 1 次的 5%');
  near(d4.marginal, d4.colorDepth - d3.colorDepth, 1e-12, '本次增深 = 相邻两次色深之差');
  ok(d12.colorDepth < d1.fixation * d1.oxidation, '色深趋近固色 × 氧化的上限，而不是无限增长');
  ok(d12.colorDepth > 0.90, '默认 12 次时色深已超过 90%');
  // 近似几何级数：相邻增量之比约等于 1−k
  const d5 = at(5);
  near(d4.marginal / d3.marginal, 1 - d4.k, 1e-9, '增量比 ≈ (1−k)（几何递减）');
  ok(d5.marginal < d4.marginal, '再多一次，增量继续减小');
}

console.log('\n【3】媒染（明矾）开关');
{
  const on = new ZhangshiSim({ mordant: 1 }).derive();
  const off = new ZhangshiSim({ mordant: 0 }).derive();
  console.log(`    固色 ${(on.fixation * 100).toFixed(0)}% → ${(off.fixation * 100).toFixed(0)}%；色深 ${(on.colorDepth * 100).toFixed(1)}% → ${(off.colorDepth * 100).toFixed(1)}%`);
  ok(off.fixation < on.fixation, '不加明矾，固色率下降');
  near(on.fixation, CONST.dye.fixationOn, 1e-12, '加明矾固色率 = fixationOn');
  near(off.fixation, CONST.dye.fixationOff, 1e-12, '不加明矾固色率 = fixationOff');
  near(on.fixation / off.fixation, CONST.dye.fixationOn / CONST.dye.fixationOff, 1e-12, '开关倍率 = fixationOn / fixationOff');
  ok(off.colorDepth < on.colorDepth, '不加明矾，色深下降');
  ok(off.uptake < on.uptake, '不加明矾，单次亲和也略降');
  ok(off.status === 'nomordant' && off.bottleneck === 4, '不加明矾判定瓶颈在「色」');
  ok(off.clothPerDay > on.clothPerDay, '不加明矾固色少，同样靛可染更多匹（但颜色更浅）');
  near(fixationAt(true), on.fixation, 1e-12, 'fixationAt(true)');
  near(fixationAt(false), off.fixation, 1e-12, 'fixationAt(false)');
}

console.log('\n【4】空气氧化开关：靛白 → 靛蓝');
{
  const on = new ZhangshiSim({ air: 1 }).derive();
  const off = new ZhangshiSim({ air: 0 }).derive();
  console.log(`    氧化显色 ${(on.oxidation * 100).toFixed(0)}% → ${(off.oxidation * 100).toFixed(0)}%；色深 ${(on.colorDepth * 100).toFixed(1)}% → ${(off.colorDepth * 100).toFixed(1)}%`);
  near(on.oxidation, 1, 1e-12, '曝露空气 = 100% 显色');
  near(off.oxidation, 0.25, 1e-12, '隔绝空气 = 25% 显色（E 级假设）');
  ok(off.colorDepth < on.colorDepth, '隔绝空气，色深下降');
  near(off.colorDepth / on.colorDepth, 0.25, 1e-12, '只关氧化，色深恰为原来的 1/4');
  near(off.fixation, on.fixation, 1e-12, '氧化开关不改变固色率（固色与显色分开）');
  ok(off.status === 'noair' && off.bottleneck === 4, '隔绝空气判定瓶颈在「色」');
  near(oxidationAt(true), 1, 1e-12, 'oxidationAt(true)');
  near(oxidationAt(false), 0.25, 1e-12, 'oxidationAt(false)');
}

console.log('\n【5】浓度与时间：上染趋饱和');
{
  const atC = (conc) => new ZhangshiSim({ conc }).derive();
  const c05 = atC(0.5), c15 = atC(1.5), c3 = atC(3);
  console.log(`    浓度 0.5/1.5/3.0 → 实配 ${c05.conc.toFixed(2)}/${c15.conc.toFixed(2)}/${c3.conc.toFixed(2)} g/L，色深 ${(c05.colorDepth * 100).toFixed(1)}%/${(c15.colorDepth * 100).toFixed(1)}%/${(c3.colorDepth * 100).toFixed(1)}%`);
  ok(c05.colorDepth < c15.colorDepth && c15.colorDepth < c3.colorDepth, '浓度越高，色深越大');
  ok(c15.colorDepth - c05.colorDepth > c3.colorDepth - c15.colorDepth, '浓度翻倍带来的增量越来越小');
  near(c3.conc, 175 / 80, 1e-9, '浓度 3 g/L 受供靛封顶，只能配到纯靛 ÷ 80 L');
  ok(c3.status === 'short' && c3.bottleneck === 2, '目标过高、靛不够，瓶颈在「染液」');
  ok(c05.status === 'dilute' && c05.bottleneck === 2, '染液太淡判定瓶颈在「染液」');

  const atT = (dipMin) => new ZhangshiSim({ dipMin }).derive();
  const t5 = atT(5), t20 = atT(20), t40 = atT(40);
  console.log(`    时间 5/20/40 分 → 色深 ${(t5.colorDepth * 100).toFixed(1)}%/${(t20.colorDepth * 100).toFixed(1)}%/${(t40.colorDepth * 100).toFixed(1)}%`);
  ok(t5.colorDepth < t20.colorDepth && t20.colorDepth < t40.colorDepth, '浸染越久，色深越大');
  ok(t20.colorDepth - t5.colorDepth > t40.colorDepth - t20.colorDepth, '时间加倍的增量越来越小');
  near(t20.k, affinityAt(1.5, 20, true), 1e-12, 'k = 1.4 · f_C · f_t · 媒染');
  near(t40.k, affinityAt(1.5, 40, true), 1e-12, '40 分的 k 用同一公式');
  ok(t40.status === 'vat' && t40.bottleneck === 3, '单次太久，染缸周转慢，瓶颈在「布」');
}

console.log('\n【6】沤蓝与石灰：单峰，原文的「七日」「五升」是峰顶');
{
  console.log(`    浸 2/3/7/14 天：${(soakFactorAt(2) * 100).toFixed(1)}% / ${(soakFactorAt(3) * 100).toFixed(1)}% / ${(soakFactorAt(7) * 100).toFixed(1)}% / ${(soakFactorAt(14) * 100).toFixed(1)}%`);
  console.log(`    石灰 0/2.5/5/10%：${(limeFactorAt(0) * 100).toFixed(1)}% / ${(limeFactorAt(2.5) * 100).toFixed(1)}% / ${(limeFactorAt(5) * 100).toFixed(1)}% / ${(limeFactorAt(10) * 100).toFixed(1)}%`);
  ok(soakFactorAt(7) > soakFactorAt(3) && soakFactorAt(7) > soakFactorAt(14), '7 天是浸泡的峰顶，过短过长都降');
  ok(limeFactorAt(5) > limeFactorAt(2.5) && limeFactorAt(5) > limeFactorAt(10), '5% 是石灰的峰顶，过少过多都降');
  near(limeFactorAt(0), 0, 1e-12, '不加石灰，沉淀效果为 0');
  const s3 = new ZhangshiSim({ soakDays: 3 }).derive();
  ok(s3.status === 'soak' && s3.bottleneck === 1, '浸 3 天判「沤」瓶颈在制靛');
  ok(s3.pureIndigo < 175, '沤不够，纯靛减少', s3.pureIndigo.toFixed(0));
  const l0 = new ZhangshiSim({ limePct: 0 }).derive();
  ok(l0.statusLevel === 'idle' && l0.bottleneck === 1, '不加石灰，造不出靛（idle，瓶颈制靛）');
  const l10 = new ZhangshiSim({ limePct: 10 }).derive();
  ok(l10.status === 'lime' && l10.bottleneck === 1, '石灰 10% 判过量，瓶颈在制靛');
  const l25 = new ZhangshiSim({ limePct: 2.5 }).derive();
  ok(l25.status === 'ok', '石灰 2.5% 仍能配到目标浓度（默认蓝草够）');
}

console.log('\n【7】原料与产量：蓝草、纯靛、日染布');
{
  const noLeaf = new ZhangshiSim({ leafKg: 0 }).derive();
  ok(noLeaf.statusLevel === 'idle' && noLeaf.bottleneck === 0, '没有蓝草：停在「蓝草」');
  ok(noLeaf.colorDepth === 0 && noLeaf.clothPerDay === 0, '没有蓝草：色深与日染布为 0');

  const low = new ZhangshiSim({ leafKg: 20 }).derive();
  ok(low.status === 'leaf' && low.bottleneck === 0, '蓝草 20 kg/日：蓝草限产');
  ok(low.pureIndigo < 40 && low.clothPerDay < 2, '蓝草少，纯靛与日染布都低', `${low.pureIndigo.toFixed(0)} g, ${low.clothPerDay.toFixed(1)} 匹`);

  const full = new ZhangshiSim({ leafKg: 160 }).derive();
  ok(full.status === 'ok', '蓝草充足时状态正常');
  near(full.conc, 1.5, 1e-12, '浓度目标仍由参数给定，不会超过 1.5');
  near(full.clothPerDay, full.nVat, 1e-12, '蓝草充足时由染缸周转限产');

  const slow = new ZhangshiSim({ dips: 12 }).derive();
  ok(slow.status === 'vat' && slow.bottleneck === 3, '浸 12 次：染缸周转慢，瓶颈在「布」');
  ok(slow.clothPerDay < 3, '浸 12 次时日染布明显下降', slow.clothPerDay.toFixed(1));
  near(slow.nVat, 600 / (12 * 20 + 10), 1e-12, '染缸可染 = 600 / (12×20+10)');
}

console.log('\n【8】运动学：theta / omega / time');
{
  const s = new ZhangshiSim();
  s.step(0.1);
  ok(s.theta > 0, 'step 后 theta 前进');
  ok(s.omega > 0, 'step 后 omega 从 0 起步');
  near(s.time, 0.1, 1e-12, 'time 按 dt 累计');
  s.spinUp(8);
  near(s.omega, s._targetOmega(), 1e-9, 'spinUp 后 omega 到目标');
  const before = s.theta;
  s.paused = true;
  s.step(0.5);
  near(s.theta, before, 1e-12, '暂停时不转');
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts 返回空数组');
  const scale = new ZhangshiSim();
  scale.timeScale = 2;
  scale.step(0.5);
  near(scale.time, 1, 1e-12, 'timeScale 缩放步长');
}

console.log('\n【9】数据契约');
{
  ok(PARAM_DEFS.some((p) => p.toggle), '至少一个 toggle 参数');
  ok(PARAM_DEFS.filter((p) => p.toggle).length >= 2, '有媒染与氧化两个 toggle');
  ok(PARAM_DEFS.some((p) => p.id === 'mordant' && p.toggle), '有「明矾」开关');
  ok(PARAM_DEFS.some((p) => p.id === 'air' && p.toggle), '有「空气氧化」开关');
  ok(PARAM_DEFS.some((p) => p.id === 'dips'), '有「浸染次数」参数');
  const defs = new ZhangshiSim().p;
  ok(PARAM_DEFS.every((p) => defs[p.id] === p.def), '参数默认值与 Sim 构造器一致');
  ok(PASSAGE.length >= 8, 'PASSAGE 条数足够', String(PASSAGE.length));
  ok(PASSAGE.every((p) => p.note && ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), '每条 PASSAGE 带 note 与 ev');
  ok(PASSAGE.every((p) => p.ev === 'A'), '原文各条均标 A 级原载');
  ok(PASSAGE.some((p) => p.text.includes('水浸七日')), '原文含「水浸七日」');
  ok(PASSAGE.some((p) => p.text.includes('每水浆一石下石灰五升')), '原文含「每水浆一石下石灰五升」');
  ok(PASSAGE.some((p) => p.text.includes('浅深分两加减而成')), '原文含「浅深分两加减而成」');
  ok(PASSAGE.some((p) => p.text.includes('入明矾、棓子')), '原文含「入明矾、棓子」');
  ok(PASSAGE.some((p) => p.text.includes('入靛缸浅染')), '原文含「入靛缸浅染」');
  ok(PASSAGE.some((p) => p.text.includes('带露摘红花')), '原文含「带露摘红花」');
  ok(PASSAGE.some((p) => p.text.includes('以青蒿覆一宿')), '原文含「以青蒿覆一宿」');
  ok(PASSAGE.some((p) => p.text.includes('以紫矿染绵者为上')), '原文含「以紫矿染绵者为上」');
  ok(PASSAGE.some((p) => p.text.includes('水煮，一沸')), '原文含「水煮，一沸」');
  ok(QUESTIONS.length >= 5, '思考题至少 5 道', String(QUESTIONS.length));
  ok(QUESTIONS.every((q) => q.a && q.why), '每题带 a 与 why');
  ok(QUESTIONS.some((q) => q.q.includes('浸染次数')), '有浸染次数思考题');
  ok(QUESTIONS.some((q) => q.q.includes('空气氧化') || q.q.includes('氧化')), '有氧化思考题');
  ok(QUESTIONS.some((q) => q.q.includes('明矾')), '有媒染思考题');
  ok(PARTS.length >= 6, '部件数足够', String(PARTS.length));
  ok(new Set(PARTS.map((p) => p.id)).size === PARTS.length, '部件 id 不重复');
  ok(PARTS.some((p) => p.id === 'vat') && PARTS.some((p) => p.id === 'rack'), '有染缸与晾晒架部件');
  ok(HISTORICAL.length >= 10, '史料对照条目足够', String(HISTORICAL.length));
  ok(HISTORICAL.every((h) => h.ev === 'A'), '史料对照均为 A 级');
  ok(META.image && META.image.src === '' && META.image.note.includes('暂未取得可用的公有领域数字化版本'),
    'META.image 按约定无图，并附说明');
  ok(READOUTS.length >= 10 && new Set(READOUTS.map((r) => r.id)).size === READOUTS.length, 'READOUTS 数量与唯一性');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
