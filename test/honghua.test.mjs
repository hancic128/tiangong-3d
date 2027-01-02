/** 红花（红花饼）仿真自检：node test/honghua.test.mjs */
import {
  HonghuaSim, pickStateAt, grindFactorAt, releaseAt, washFactors,
  squeezeResidualAt, coverStateAt, dryStateAt,
} from '../src/artifacts/honghua/sim.js';
import {
  CONST, READOUTS, CHAIN, PARAM_DEFS, QUESTIONS, PASSAGE, PARTS, META, HISTORICAL,
} from '../src/artifacts/honghua/data.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(4)} vs ${b.toFixed(4)})`);
const TAU = Math.PI * 2;

const at = (params) => new HonghuaSim(params).derive();

console.log('\n【1】默认参数、读数与状态');
{
  const s = new HonghuaSim();
  const d = s.derive();
  console.log(`    ${s.p.pickHour} 时采 ${d.pickedKg.toFixed(1)} kg | 捣 ${s.p.poundCycles} 遍释色 ${(d.release * 100).toFixed(1)}%`);
  console.log(`    淘 ${s.p.washTimes} 次后残黄 ${(d.yellowLeft * 100).toFixed(2)}% | 绞后残液 ${(d.residualLiquid * 100).toFixed(1)}%`);
  console.log(`    覆 ${s.p.coverHours} h 转化 ${(d.conversion * 100).toFixed(1)}% | 饼色强度 ${(d.cakePotency * 100).toFixed(1)}%`);
  console.log(`    干饼 ${d.cakeKg.toFixed(2)} kg | 染液 ${d.bathConc.toFixed(2)} g/L | 色深 ${(d.colorDepth * 100).toFixed(1)}% | 日染布 ${d.clothPerDay.toFixed(2)} 匹`);
  for (const r of READOUTS) {
    ok(Number.isFinite(d[r.id]), `读数 ${r.id} 有值`, String(d[r.id]));
  }
  ok(d.status === 'ok', '默认工况状态正常', d.status);
  ok(d.statusLevel === 'ok', '默认状态等级为 ok');
  ok(d.bottleneck === -1, '默认没有瓶颈节点');
  ok(typeof d.statusText === 'string' && d.statusText.length > 0, '有 statusText');
  ok(typeof d.chainNote === 'string' && d.chainNote.length > 0, '有 chainNote');
  ok(CHAIN.join('→') === '花→捣→淘→绞→覆→饼→染', 'CHAIN 七环，工序与原文一致');
  ok(CHAIN.length === 7, 'CHAIN 长度 7');
}

console.log('\n【2】质量守恒：干饼 = 色素 + 残黄 + 花渣 + 残水');
{
  const d = at({});
  const sumG = d.pigmentG + d.yellowG + d.waterG + d.solidsG;
  near(sumG, d.cakeKg * 1000, 1e-6, '四份相加 = 干饼质量（g）');
  ok(d.cakeKg <= d.pickedKg, '干饼质量不超过鲜花的投入质量', `${d.cakeKg.toFixed(2)} ≤ ${d.pickedKg.toFixed(2)}`);
  ok(d.pickedKg <= 60 + 1e-9, '采得的花不超过花圃产量');
  ok(d.pigmentG <= d.pickedKg * CONST.harvest.pigmentFrac * 1000 + 1e-6,
    '饼中色素不超过鲜花中的潜在色素', `${d.pigmentG.toFixed(1)} g`);
  // 守恒链：任何一步都不凭空生出色素
  const less = at({ washTimes: 12 });
  ok(less.pigmentG < d.pigmentG, '多淘洗会带走色素', `${d.pigmentG.toFixed(1)} → ${less.pigmentG.toFixed(1)} g`);
  const wet = at({ cakeThick: 24 });
  ok(wet.waterG > d.waterG, '厚饼留着更多水', `${d.waterG.toFixed(1)} → ${wet.waterG.toFixed(1)} g`);
}

console.log('\n【3】采收时辰：清晨窗口内几乎不掉，露干后陡降（非线性）');
{
  const q = (h) => pickStateAt(h).quality;
  console.log(`    3/5/6/7/7.5/8/9 时 → ${(q(3) * 100).toFixed(1)}% / ${(q(5) * 100).toFixed(1)}% / ${(q(6) * 100).toFixed(1)}% / ${(q(7) * 100).toFixed(1)}% / ${(q(7.5) * 100).toFixed(1)}% / ${(q(8) * 100).toFixed(1)}% / ${(q(9) * 100).toFixed(1)}%`);
  ok(q(3) === 1 && q(5) === 1 && q(6) === 1, '清晨窗口（3–6 时）采收质量保持 100%');
  ok(pickStateAt(9).dew === 0, '9 时露水全干');
  ok(pickStateAt(9).open === 0, '9 时花已闭合结实');
  ok(q(8) < 0.5, '8 时采收质量已跌到 50% 以下', `${(q(8) * 100).toFixed(1)}%`);
  ok(q(9) === 0, '9 时一朵也采不到');
  // 陡降：后半段掉得比前半段快
  ok(q(6) - q(7) < q(7) - q(8), '掉幅随时辰变大（加速下跌）',
    `${(q(6) - q(7)).toFixed(3)} < ${(q(7) - q(8)).toFixed(3)}`);
  // 不是直线：中点低于弦
  ok(q(7.5) < (q(6) + q(8)) / 2, '7.5 时低于两端连线 → 非线性',
    `${(q(7.5) * 100).toFixed(1)}% < ${(((q(6) + q(8)) / 2) * 100).toFixed(1)}%`);
  // 采收量随质量缩放
  const late = at({ pickHour: 8 });
  near(late.pickedKg, 60 * q(8), 1e-9, '采得的花量 = 产量 × 采收质量');
  ok(late.status === 'pick' && late.bottleneck === 0, '8 时采收判「采不得」，瓶颈在「花」');
  ok(at({ pickHour: 9 }).pickedKg === 0, '9 时采得 0 kg');
}

console.log('\n【4】捣：破碎度单峰，逐遍增益递减');
{
  ok(grindFactorAt(60) === 1, '破碎度 60% 是单峰顶点');
  ok(grindFactorAt(20) < grindFactorAt(60), '过粗（20%）出不来');
  ok(grindFactorAt(100) < grindFactorAt(60), '过细（100%）也打折');
  const r = [1, 2, 3, 4].map((n) => releaseAt(60, n));
  console.log(`    捣 1/2/3/4 遍 → 释出 ${(r[0] * 100).toFixed(1)}% / ${(r[1] * 100).toFixed(1)}% / ${(r[2] * 100).toFixed(1)}% / ${(r[3] * 100).toFixed(1)}%`);
  ok(r[0] < r[1] && r[1] < r[2] && r[2] < r[3], '遍数越多释出越多');
  const inc = [r[1] - r[0], r[2] - r[1], r[3] - r[2]];
  ok(inc[0] > inc[1] && inc[1] > inc[2], '第二遍的增益远小于第一遍',
    inc.map((x) => (x * 100).toFixed(1)).join(' → '));
  const coarse = at({ grindLevel: 10 });
  ok(coarse.status === 'grind' && coarse.bottleneck === 1, '破碎度过粗判「捣不熟」，瓶颈在「捣」');
}

console.log('\n【5】淘：存在非单调驼峰（次数与强度都有）');
{
  const p = (n) => at({ washTimes: n }).cakePotency;
  const vals = [0, 1, 2, 3, 4, 6, 8, 10, 12].map(p);
  console.log(`    淘 0/1/2/3/4/6/8/12 次 → 饼色强度 ${vals.map((v) => (v * 100).toFixed(1)).join(' / ')}%`);
  const peak = Math.max(...vals);
  const peakIdx = [0, 1, 2, 3, 4, 6, 8, 10, 12][vals.indexOf(peak)];
  ok(peakIdx === 2, '峰值出现在淘洗 2 次（原文「以水淘」＋「又淘」）', `峰值在第 ${peakIdx} 次`);
  ok(p(12) < peak * 0.55, '淘洗 12 次后饼色强度不到峰值的一半',
    `${(p(12) * 100).toFixed(1)}% < ${(peak * 0.55 * 100).toFixed(1)}%`);
  ok(p(4) < p(2) && p(6) < p(2), '过了峰值就开始回落');
  ok(p(0) < p(2), '不淘洗则颜色最差');
  // 强度也应有驼峰
  const w = (x) => at({ washStrength: x }).cakePotency;
  const ws = [0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.5, 2.0].map(w);
  console.log(`    强度 0.2→2.0 → ${ws.map((v) => (v * 100).toFixed(1)).join(' / ')}%`);
  ok(Math.max(...ws) === w(1.0), '最佳淘洗强度为 1.0');
  ok(w(2.0) < w(1.0) && w(0.2) < w(1.0), '过猛与过轻都掉（驼峰）');
  // 去黄与失色方向相反
  const one = at({ washTimes: 1 });
  const two = at({ washTimes: 2 });
  ok(two.yellowLeft < one.yellowLeft, '多淘一次，残黄更少');
  ok(two.pigmentLeft < one.pigmentLeft, '也多淘一次，色素更少');
  ok(one.status === 'yellow' && one.bottleneck === 2, '只淘一次判「黄汁未净」，瓶颈在「淘」');
  ok(at({ washTimes: 12 }).status === 'loss', '淘 12 次判「色已流失」');
  // 原文两淘对应两个数值读数
  near(at({}).washTimes, 2, 0, '默认淘洗次数 = 2（原文两淘）');
}

console.log('\n【6】绞：残液率递减与色素流失递增方向相反');
{
  const res = [1, 5, 15, 30, 60].map((m) => at({ squeezeMin: m }).residualLiquid);
  const loss = [1, 5, 15, 30, 60].map((m) => at({ squeezeMin: m }).squeezeLoss);
  console.log(`    绞 1/5/15/30/60 min → 残液 ${res.map((v) => (v * 100).toFixed(1)).join(' / ')}%`);
  console.log(`                    → 失色 ${loss.map((v) => (v * 100).toFixed(1)).join(' / ')}%`);
  for (let i = 1; i < res.length; i++) {
    ok(res[i] < res[i - 1], `绞压时长增加 → 残液率递减（${[1, 5, 15, 30, 60][i]} min）`);
    ok(loss[i] > loss[i - 1], `绞压时长增加 → 色素流失递增（${[1, 5, 15, 30, 60][i]} min）`);
  }
  near(squeezeResidualAt(15, 1), Math.exp(-15 / CONST.squeeze.tauMin), 1e-12, '残液率 = exp(−有效绞压时间 / τ)');
  near(squeezeResidualAt(30, 1), Math.exp(-30 / CONST.squeeze.tauMin), 1e-12, '有效绞压时间 = 时长 × 力度');
  const harder = at({ squeezeStrength: 2 });
  const softer = at({ squeezeStrength: 0.5 });
  ok(harder.residualLiquid < softer.residualLiquid, '力度越大残液越少');
  ok(harder.squeezeLoss > softer.squeezeLoss, '力度越大色素流失越多');
  ok(at({ squeezeMin: 1 }).status === 'squeeze' && at({ squeezeMin: 1 }).bottleneck === 3,
    '绞不干判「绞不干」，瓶颈在「绞」');
}

console.log('\n【7】覆：时长与温度都是窗口');
{
  const p = (h, T) => at({ coverHours: h, coverTemp: T }).cakePotency;
  const c = (h, T) => coverStateAt(h, T);
  console.log(`    25 ℃ 覆 4/8/12/16/20/24 h → 饼色强度 ${[4, 8, 12, 16, 20, 24].map((h) => (p(h, 25) * 100).toFixed(1)).join(' / ')}%`);
  console.log(`    12 h 覆 5/15/25/35/45 ℃ → 饼色强度 ${[5, 15, 25, 35, 45].map((T) => (p(12, T) * 100).toFixed(1)).join(' / ')}%`);
  ok(p(12, 25) > p(4, 25), '覆不足则不显色');
  ok(p(12, 25) > p(20, 25) && p(12, 25) > p(24, 25), '覆太久则降解');
  ok(p(12, 25) > p(12, 15) && p(12, 25) > p(12, 35), '过冷过热都不行（温度窗口）');
  ok(c(12, 25).conversion > c(4, 25).conversion, '转化率随覆置时长上升');
  ok(c(20, 25).degradation > c(12, 25).degradation, '降解率随覆置时长上升');
  ok(c(12, 35).degradation > c(12, 25).degradation, '温度越高降解越快');
  ok(c(12, 5).conversion < c(12, 25).conversion, '温度过低转化不足');
  ok(at({ coverHours: 2 }).status === 'cover' && at({ coverHours: 2 }).bottleneck === 4,
    '覆不足判「不显色」，瓶颈在「覆」');
  ok(at({ coverHours: 30 }).status === 'degrade' && at({ coverHours: 30 }).bottleneck === 4,
    '覆太久判「色已降解」，瓶颈在「覆」');
  near(at({}).coverHours, 12, 0, '默认覆置 12 h，对应原文「覆一宿」');
}

console.log('\n【8】干：厚饼中心干不透，天数够时可以干透');
{
  const w = (h, days, T) => at({ cakeThick: h, dryDays: days, dryTemp: T }).centerWet;
  console.log(`    阴干 7 天 20 ℃：2/8/16/24/30 mm → 饼心残水 ${[2, 8, 16, 24, 30].map((h) => (w(h, 7, 20) * 100).toFixed(2)).join(' / ')}%`);
  ok(w(8, 7, 20) < w(16, 7, 20), '厚饼的饼心残水高于薄饼');
  ok(w(16, 7, 20) < w(24, 7, 20), '越厚越干不透');
  ok(w(24, 14, 20) < w(24, 7, 20), '天数越多残水越低');
  ok(w(24, 7, 20) > w(24, 7, 30), '温度越高干得越快');
  // 时间常数 ∝ 厚²
  const tau8 = dryStateAt(7, 8, 20).tau;
  const tau16 = dryStateAt(7, 16, 20).tau;
  near(tau16 / tau8, 4, 1e-9, '干燥时间常数与饼厚平方成正比');
  // 天数足够时可以干透
  ok(w(20, 30, 25) < CONST.warn.centerWetMax, '20 mm 饼阴干 30 天可干透',
    `${(w(20, 30, 25) * 100).toFixed(2)}% < ${(CONST.warn.centerWetMax * 100).toFixed(0)}%`);
  ok(w(24, 30, 25) > CONST.warn.centerWetMax, '24 mm 饼 30 天仍判未干',
    `${(w(24, 30, 25) * 100).toFixed(2)}%`);
  const wet = at({ cakeThick: 24 });
  ok(wet.status === 'wet' && wet.bottleneck === 5, '厚饼判「饼心未干」，瓶颈在「饼」');
  ok(dryStateAt(7, 8, 20).surface < dryStateAt(7, 8, 20).center, '表层比中心干得快');
}

console.log('\n【9】染：浸染次数收益递减，媒染有效，鲜红花直染几乎无色');
{
  const u = (n) => at({ dips: n });
  console.log(`    浸 1/2/4/8 次 → 色深 ${[1, 2, 4, 8].map((n) => (u(n).colorDepth * 100).toFixed(1)).join(' / ')}%`);
  console.log(`    逐次增深 ${[1, 2, 4, 8].map((n) => (u(n).marginal * 100).toFixed(2)).join(' / ')} 点`);
  ok(u(1).colorDepth < u(2).colorDepth && u(2).colorDepth < u(4).colorDepth, '浸得越多色越深');
  ok(u(4).marginal > u(8).marginal, '增量递减（收益递减）');
  ok(u(8).marginal < u(1).marginal * 0.01, '第 8 次的增深不到第 1 次的 1%');
  ok(u(12).colorDepth < u(12).fixation, '色深不会超过固色率的上限');
  const noMordant = at({ mordant: 0 });
  ok(noMordant.fixation < at({}).fixation, '不加明矾固色率下降');
  ok(noMordant.colorDepth < at({}).colorDepth, '不加明矾色深下降');
  const fresh = at({ freshFlower: 1 });
  ok(fresh.colorDepth < at({}).colorDepth * 0.05, '鲜红花直染几乎无色',
    `${(fresh.colorDepth * 100).toFixed(2)}% vs ${(at({}).colorDepth * 100).toFixed(1)}%`);
  ok(fresh.status === 'fresh' && fresh.bottleneck === 6, '鲜红花直染判「全无色」，瓶颈在「染」');
  const thin = at({ bathConc: 0.2 });
  ok(thin.status === 'dilute' && thin.bottleneck === 6, '染液太淡判「染液太淡」，瓶颈在「染」');
  ok(at({ dips: 12 }).status === 'vat' && at({ dips: 12 }).bottleneck === 6,
    '浸 12 次判「染缸限产」，瓶颈在「染」');
}

console.log('\n【10】边界工况：参数取 min/max 不出现 NaN 或 Infinity');
{
  const base = new HonghuaSim();
  const ids = PARAM_DEFS.map((p) => p.id);
  let bad = [];
  for (const def of PARAM_DEFS) {
    const ends = def.toggle ? [0, 1] : [def.min, def.max];
    for (const v of ends) {
      const d = new HonghuaSim({ [def.id]: v }).derive();
      for (const r of READOUTS) {
        if (!Number.isFinite(d[r.id])) bad.push(`${def.id}=${v} → ${r.id}=${d[r.id]}`);
      }
      if (!Number.isFinite(d.statusText.length)) bad.push(`${def.id}=${v} → statusText`);
    }
  }
  ok(bad.length === 0, '每个参数取 min/max 时所有读数都有限', bad.slice(0, 4).join(' | '));
  // 全参数同时取 min 与 max
  for (const pick of ['min', 'max']) {
    const params = {};
    for (const p of PARAM_DEFS) params[p.id] = pick === 'min' ? p.min : p.max;
    const d = new HonghuaSim(params).derive();
    let finite = true;
    for (const r of READOUTS) if (!Number.isFinite(d[r.id])) finite = false;
    ok(finite, `全部参数同时取 ${pick} 时读数仍有限`);
  }
  // 极端花量为零
  const none = at({ flowerKg: 0 });
  ok(none.statusLevel === 'idle' && none.bottleneck === 0, '没有花：停在「花」');
  ok(none.colorDepth === 0 && none.cakeKg === 0, '没有花：色深与干饼都为 0');
  void base;
}

console.log('\n【11】数据契约与史料边界');
{
  const defs = new HonghuaSim().p;
  ok(PARAM_DEFS.every((p) => p.id in defs), '每个滑杆都有默认值');
  ok(PARAM_DEFS.every((p) => defs[p.id] === p.def), '参数默认值与 Sim 构造器一致');
  const sliders = PARAM_DEFS.filter((p) => !p.toggle);
  ok(sliders.every((p) => Number.isFinite(p.min) && Number.isFinite(p.max) && p.min < p.max),
    '每个滑杆都有合法区间');
  ok(PARAM_DEFS.every((p) => p.name && p.hint), '每个参数都有名称与提示');
  ok(sliders.every((p) => p.unit), '每个滑杆都有单位');
  ok(PARAM_DEFS.filter((p) => p.toggle).length >= 2, '有明矾与鲜红花直染两个开关');
  ok(PARAM_DEFS.some((p) => p.id === 'mordant' && p.toggle), '有「明矾」开关');
  ok(PARAM_DEFS.some((p) => p.id === 'freshFlower' && p.toggle), '有「鲜红花直染」开关');
  ok(new Set(READOUTS.map((r) => r.id)).size === READOUTS.length, 'READOUTS id 不重复');
  ok(READOUTS.length >= 18, 'READOUTS 数量足够', String(READOUTS.length));
  ok(PASSAGE.length >= 6, 'PASSAGE 条数足够', String(PASSAGE.length));
  ok(PASSAGE.every((p) => p.note && ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), '每条 PASSAGE 带 note 与 ev');
  ok(PASSAGE.every((p) => p.ev === 'A'), '原文各条均标 A 级原载');
  ok(PASSAGE.some((p) => p.text.includes('采花者必侵晨带露摘取')), '原文含「采花者必侵晨带露摘取」');
  ok(PASSAGE.some((p) => p.text.includes('其花即已结闭成实，不可采矣')), '原文含「其花即已结闭成实，不可采矣」');
  ok(PASSAGE.some((p) => p.text.includes('黄汁净尽，而真红乃现也')), '原文含「黄汁净尽，而真红乃现也」');
  ok(PASSAGE.some((p) => p.text.includes('以青蒿覆一宿，捏成薄饼，阴干收贮')), '原文含「以青蒿覆一宿，捏成薄饼，阴干收贮」');
  ok(PASSAGE.some((p) => p.text.includes('不然全无色')), '原文含「不然全无色」');
  ok(PASSAGE.some((p) => p.text.includes('丹青家或收用，染家则糟粕弃也')), '原文含燕脂「紫粉」一句');
  ok(PASSAGE.some((p) => p.text.includes('犹红花之成红也')), '原文含槐花「犹红花之成红也」');
  ok(PARTS.length >= 8, '部件数足够', String(PARTS.length));
  ok(new Set(PARTS.map((p) => p.id)).size === PARTS.length, '部件 id 不重复');
  ok(PARTS.every((p) => p.id && p.name && p.basis && p.role && p.tech && p.highlight), '部件字段完整');
  ok(PARTS.every((p) => ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), '部件证据等级合法');
  ok(PARTS.some((p) => p.id === 'flower') && PARTS.some((p) => p.id === 'vat') && PARTS.some((p) => p.id === 'rack'),
    '有花株、染缸与晾饼架部件');
  ok(QUESTIONS.length >= 8, '思考题至少 8 道', String(QUESTIONS.length));
  ok(QUESTIONS.every((q) => q.q && q.a && q.why), '每题带 q / a / why');
  ok(QUESTIONS.every((q) => !/（占位）/.test(q.a)), '每题答案都已填上具体数字');
  ok(QUESTIONS.some((q) => /侵晨|时辰/.test(q.q)), '有采收时辰题');
  ok(QUESTIONS.some((q) => /驼峰|淘洗/.test(q.q)), '有淘洗驼峰题');
  ok(QUESTIONS.some((q) => /覆盖|一宿|覆/.test(q.q)), '有覆置窗口题');
  ok(HISTORICAL.length >= 12, '史料对照条目足够', String(HISTORICAL.length));
  ok(HISTORICAL.some((h) => h.ev === 'A'), '史料表保留 A 级原文');
  ok(HISTORICAL.some((h) => h.ev === 'E'), '史料表把复原数字标成 E');
  ok(META.image && META.image.src === '', 'META.image.src 为空（不放版权不明插图）');
  ok(/公有领域/.test(META.image.note) && /未放原图/.test(META.image.note), 'META.image.note 说明无图');
  ok(/复原/.test(META.disclaimer) && /今人解释/.test(META.disclaimer), 'disclaimer 分清原文、复原值与现代解释');
  ok(/没有给任何比例与时间长度|没给任何比例/.test(META.disclaimer), 'disclaimer 说明原文未给比例与时长');
  ok(typeof META.title === 'string' && META.title.includes('红花'), 'META 标题正确');
  ok(META.chapter.includes('彰施第三'), 'META 卷次为彰施第三');
}

console.log('\n【12】运动学接口');
{
  const s = new HonghuaSim();
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts 返回空数组');
  s.step(0.1);
  ok(s.time > 0, 'step 推进 time');
  ok(s.theta > 0, 'step 推进 theta');
  ok(s.theta >= 0 && s.theta < TAU, 'theta 归一化到 [0,2π)');
  s.spinUp(5);
  near(s.omega, s._targetOmega(), 1e-9, 'spinUp 后 omega 到目标');
  const before = s.time;
  s.paused = true;
  s.step(0.5);
  near(s.time, before, 1e-12, '暂停时不推进');
  s.paused = false;
  const scale = new HonghuaSim();
  scale.timeScale = 2;
  scale.step(0.5);
  near(scale.time, 1, 1e-12, 'timeScale 缩放步长');
  // 几何与数值自洽：饼厚越大，时间常数越大
  ok(dryStateAt(7, 16, 20).tau > dryStateAt(7, 8, 20).tau, '几何随参数变化');
  ok(washFactors(1, 60).pigment > washFactors(2, 60).pigment, '强度越大留存色素越少');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
