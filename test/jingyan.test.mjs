/** 井盐仿真自检：node test/jingyan.test.mjs */
import { JingyanSim } from '../src/artifacts/jingyan/sim.js';
import {
  CONST, READOUTS, CHAIN, PASSAGE, PARTS, PARAM_DEFS, QUESTIONS, META, HISTORICAL,
} from '../src/artifacts/jingyan/data.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(6)} vs ${b.toFixed(6)})`);

const at = (params = {}) => new JingyanSim(params).derive();
const depthAt = (days) => at({ days }).depth;

console.log('\n【1】默认参数与数据契约');
{
  const s = new JingyanSim();
  const d = s.derive();
  console.log(`    井深 ${d.depth.toFixed(1)} m | 日汲卤 ${d.brinePerDay.toFixed(0)} L | 提卤 ${d.liftPower.toFixed(1)} W`);
  console.log(`    每锅盐 ${d.perPotSalt.toFixed(1)} kg | 日盐 ${d.saltPerDay.toFixed(1)} kg | 柴 ${d.fuelPerDay.toFixed(0)} kg | 单位耗柴 ${d.fuelPerSalt.toFixed(2)}`);
  for (const r of READOUTS) ok(Number.isFinite(d[r.id]), `读数 ${r.id} 有有限值`, String(d[r.id]));
  ok(d.depth > 80 && d.depth < 90, '默认井深合理', d.depth.toFixed(2));
  ok(d.statusLevel === 'ok', '默认状态正常', d.statusLevel);
  ok(d.bottleneck === 2, '默认瓶颈在灶', String(d.bottleneck));
  ok(d.status === 'stove', '默认状态为灶限产', d.status);
  ok(CHAIN.length === 4 && CHAIN.join('→') === '井→卤水→灶→盐', 'CHAIN 四环');
  ok(Array.isArray(PARTS) && PARTS.length === 9, 'PARTS 九项');
  ok(PARTS.every((p) => p.id && p.name && p.role), 'PARTS 字段齐全');
  ok(PASSAGE.length >= 6 && PASSAGE.every((p) => p.text && p.note && p.ev), 'PASSAGE 均带 note 与 ev');
  ok(PASSAGE.every((p) => p.ev === 'A'), '井盐原文各句均为 A 级');
  ok(QUESTIONS.length >= 5 && QUESTIONS.every((q) => q.q && q.a && q.why), '思考题 ≥5 且带 a/why');
  ok(PARAM_DEFS.some((p) => p.toggle), '至少一个 toggle 开关');
  ok(PARAM_DEFS.find((p) => p.id === 'fire')?.toggle === true, '灶火是 toggle 开关');
  ok(READOUTS.every((r) => /E/.test(r.label)), '读数标签全部标 E');
  ok(META.image.src === 'assets/jingyan-tiangong.jpg', 'META.image.src 正确');
  ok(META.image.caption === '《天工开物》井盐汲卤图', '插图 caption 正确');
  ok(META.image.credit === '原版木刻插图（公有领域），数字图像来自维基共享资源 File:Буріння у Китаї.jpg',
    '插图 credit 与要求一致');
  ok(HISTORICAL.every((h) => h.ev === 'A'), '史料表全部 A 级');

  const src = PASSAGE.map((p) => p.text).join('');
  ok(src.includes('深必十丈以外乃得卤性'), '原文：得卤门槛');
  ok(src.includes('其器冶铁锥，如碓嘴形'), '原文：铁锥');
  ok(src.includes('其喉下安消息，吸水入筒'), '原文：竹筒的消息');
  ok(src.includes('制盘驾牛，牛拽盘转，辘轳绞緪，汲水而上'), '原文：牛拉盘与辘轳');
  ok(src.includes('入于釜中煎炼（只用中釜，不用牢盆）'), '原文：中釜煎炼');
  ok(src.includes('以口紧对釜脐'), '原文：西川火井');
}

console.log('\n【2】顿钻：井越深越难，进尺递减');
{
  const d20 = at({ days: 20 });
  const d30 = at({ days: 30 });
  const d60 = at({ days: 60 });
  const d120 = at({ days: 120 });
  const d180 = at({ days: 180 });
  const d240 = at({ days: 240 });
  console.log(`    20 天 ${d20.depth.toFixed(1)} m（${d20.status}）| 60 天 ${d60.depth.toFixed(1)} m | 180 天 ${d180.depth.toFixed(1)} m | 240 天 ${d240.depth.toFixed(1)} m`);
  ok(d20.depth < CONST.drill.minDepth, '20 天未到十丈门槛', d20.depth.toFixed(2));
  ok(d20.statusLevel === 'warn' && d20.bottleneck === 0 && d20.saltPerDay === 0,
    '未得卤性：告警、瓶颈在井、无盐');
  ok(d30.depth > CONST.drill.minDepth, '30 天已过十丈门槛', d30.depth.toFixed(2));
  ok(d60.depth < d120.depth && d120.depth < d180.depth && d180.depth < d240.depth,
    '井深随天数单调增加');

  const inc = (a, b) => depthAt(b) - depthAt(a);
  ok(inc(20, 40) > inc(40, 60) && inc(40, 60) > inc(60, 80),
    '等长工期增量递减（20→40 > 40→60 > 60→80）');
  ok(d120.depth - d60.depth > d180.depth - d120.depth && d180.depth - d120.depth > d240.depth - d180.depth,
    '越深，同样 60 天得到的深度越少');
  ok(d180.advanceNow < d60.advanceNow && d180.advanceNow > 0, '当前日进尺随深度下降');

  near(d180.depth,
    CONST.drill.depthTau * Math.log1p(CONST.drill.v0 * 180 / CONST.drill.depthTau),
    1e-9, '井深 = τ·ln(1 + v0·days/τ)');
  near(d180.advanceNow,
    CONST.drill.v0 * Math.exp(-d180.depth / CONST.drill.depthTau),
    1e-12, 'v(D) = v0·e^(−D/τ)');
  near(d180.depth, 85.5728, 0.01, '默认井深约 85.6 m');
}

console.log('\n【3】汲卤：井越深，提卤功率越大');
{
  const p60 = at({ days: 60 });
  const p120 = at({ days: 120 });
  const p180 = at({ days: 180 });
  console.log(`    60 天 ${p60.liftPower.toFixed(2)} W | 120 天 ${p120.liftPower.toFixed(2)} W | 180 天 ${p180.liftPower.toFixed(2)} W`);
  ok(p60.liftPower < p120.liftPower && p120.liftPower < p180.liftPower,
    '同样次数下，井越深提卤功率越大');
  near(p60.brinePerDay, p180.brinePerDay, 1e-9, '井深不改变日汲卤量（次数相同）');
  near(p180.liftPower,
    p180.rho * CONST.brine.g * (p180.brinePerDay / 1000 / (CONST.brine.workHours * 3600)) * p180.depth,
    1e-9, 'P = ρgQH');
  near(p180.liftPower / p60.liftPower, p180.depth / p60.depth, 1e-9,
    '功率之比 = 井深之比（Q、ρ 不变）');
  near(p180.Q, p180.brinePerDay / 1000 / (CONST.brine.workHours * 3600), 1e-15,
    'Q = 日卤量 / 工时');
  near(p180.tubeWorkJ, p180.rho * CONST.brine.g * (CONST.brine.bucketL / 1000) * p180.depth,
    1e-6, '每筒提卤功 = ρgVH');
  ok(p180.liftPowerInput > p180.liftPower, '需输入功率 = 水力功率 / η');
}

console.log('\n【4】浓度：每锅出盐与单位盐耗柴');
{
  const lo = at({ salinity: 8 });
  const mid = at({ salinity: 18 });
  const hi = at({ salinity: 30 });
  console.log(`    8%：每锅 ${lo.perPotSalt.toFixed(1)} kg / 耗柴 ${lo.fuelPerSalt.toFixed(2)} kg/kg`);
  console.log(`    18%：每锅 ${mid.perPotSalt.toFixed(1)} kg / 耗柴 ${mid.fuelPerSalt.toFixed(2)} kg/kg`);
  console.log(`    30%：每锅 ${hi.perPotSalt.toFixed(1)} kg / 耗柴 ${hi.fuelPerSalt.toFixed(2)} kg/kg`);
  ok(lo.perPotSalt < mid.perPotSalt && mid.perPotSalt < hi.perPotSalt, '浓度越高，每锅出盐越多');
  ok(lo.saltPerDay < mid.saltPerDay && mid.saltPerDay < hi.saltPerDay, '浓度越高，日盐量越大');
  ok(lo.fuelPerSalt > mid.fuelPerSalt && mid.fuelPerSalt > hi.fuelPerSalt,
    '浓度越低，单位盐耗柴越高');
  near(lo.fuelPerDay, mid.fuelPerDay, 1e-9, '同样日煮卤量下，日耗柴不变');
  near(hi.fuelPerDay, mid.fuelPerDay, 1e-9, '日耗柴只随煮卤量变化');
  ok(lo.rho < mid.rho && mid.rho < hi.rho, '卤水密度随含盐量上升');
  near(mid.perPotSalt,
    (CONST.stove.potL * CONST.stove.fill / 1000) * mid.rho * mid.salinity * mid.recovery,
    1e-9, '每锅出盐 = 每锅卤量 × 密度 × 盐分数 × 成盐率');
  near(mid.fuelPerSalt, mid.fuelPerDay / mid.saltPerDay, 1e-9,
    '单位盐耗柴 = 日耗柴 / 日盐量');
}

console.log('\n【5】火候：欠火与过火都出不了好盐（非单调）');
{
  const h20 = at({ heat: 20 });
  const h60 = at({ heat: 60 });
  const h100 = at({ heat: 100 });
  console.log(`    20%：成盐率 ${(h20.recovery * 100).toFixed(0)}% / ${h20.saltPerDay.toFixed(1)} kg`);
  console.log(`    60%：成盐率 ${(h60.recovery * 100).toFixed(0)}% / ${h60.saltPerDay.toFixed(1)} kg`);
  console.log(`    100%：成盐率 ${(h100.recovery * 100).toFixed(0)}% / ${h100.saltPerDay.toFixed(1)} kg`);
  ok(h60.recovery > h20.recovery && h60.recovery > h100.recovery, '最佳火候的成盐率高于两端');
  ok(h60.saltPerDay > h20.saltPerDay && h60.saltPerDay > h100.saltPerDay, '最佳火候的日盐量高于两端');
  ok(h20.status === 'underheat' && h20.statusLevel === 'warn', '低火候判欠火');
  ok(h100.status === 'overheat' && h100.statusLevel === 'warn', '高火候判过火');
  near(h60.recovery, 1, 1e-12, '默认火候（60）成盐率为 1');
  near(h20.recovery, 1 - CONST.stove.underLoss * (1 - 20 / CONST.stove.heatOptimum) ** 2,
    1e-12, '欠火：1 − underLoss·(1−r)²');
  near(h100.recovery, 1 - CONST.stove.overLoss * (100 / CONST.stove.heatOptimum - 1) ** 2,
    1e-12, '过火：1 − overLoss·(r−1)²');

  let best = { heat: 0, salt: -1 };
  for (let heat = 20; heat <= 100; heat++) {
    const d = at({ heat });
    if (d.saltPerDay > best.salt) best = { heat, salt: d.saltPerDay };
  }
  ok(best.heat === 60, '整数扫描峰值落在 60', String(best.heat));

  let rising = true, falling = true, prev = at({ heat: 20 }).saltPerDay;
  for (let heat = 21; heat <= 60; heat++) {
    const cur = at({ heat }).saltPerDay;
    if (cur <= prev) rising = false;
    prev = cur;
  }
  prev = at({ heat: 60 }).saltPerDay;
  for (let heat = 61; heat <= 100; heat++) {
    const cur = at({ heat }).saltPerDay;
    if (cur >= prev) falling = false;
    prev = cur;
  }
  ok(rising && falling, '日盐量先升后降，单峰');
  ok(h20.fuelPerDay === h60.fuelPerDay && h60.fuelPerDay === h100.fuelPerDay,
    '同样煮卤量，日耗柴不随火候变化（成盐率才是窗口）');
  ok(h20.fuelPerSalt > h60.fuelPerSalt && h100.fuelPerSalt > h60.fuelPerSalt,
    '欠火与过火的单位盐耗柴都升高');
}

console.log('\n【6】停火与瓶颈：链的最后一段');
{
  const off = at({ fire: 0 });
  ok(off.saltPerDay === 0, '停火后日盐量为 0');
  ok(off.boiledPerDay === 0 && off.batches === 0, '停火后不煮卤、不煮锅');
  ok(off.fuelPerDay === 0, '停火后不耗柴');
  ok(off.brinePerDay > 0, '停火后井与辘轳仍在提卤');
  ok(off.perPotSalt > 0, '“每锅出盐”仍是卤水/火候的属性');
  ok(off.status === 'nofire' && off.statusLevel === 'idle', '停火状态为 idle');
  ok(off.bottleneck === 2, '瓶颈在灶');

  const low = at({ trips: 8 });
  const def = at({ trips: 20 });
  const high = at({ trips: 80 });
  console.log(`    8 筒/日：${low.brinePerDay.toFixed(0)} L → ${low.saltPerDay.toFixed(1)} kg（瓶颈 ${low.bottleneck}）`);
  console.log(`    20 筒/日：${def.brinePerDay.toFixed(0)} L → ${def.saltPerDay.toFixed(1)} kg（瓶颈 ${def.bottleneck}）`);
  console.log(`    80 筒/日：${high.brinePerDay.toFixed(0)} L → ${high.saltPerDay.toFixed(1)} kg（瓶颈 ${high.bottleneck}）`);
  ok(low.bottleneck === 1 && low.status === 'lift', '少次数时瓶颈在卤水');
  ok(high.bottleneck === 2 && high.status === 'stove', '多次数时瓶颈在灶');
  ok(low.saltPerDay < def.saltPerDay, '汲卤不足时日盐量下降');
  near(high.saltPerDay, def.saltPerDay, 1e-9, '超过灶能力后，多加次数不再增加日盐量');
  near(def.stoveCap, Math.floor(CONST.stove.workHours / CONST.stove.batchHours) *
    CONST.stove.potL * CONST.stove.fill, 1e-9, '灶日煮卤能力 = 锅数 × 每锅卤量');
  near(def.boiledPerDay, def.stoveCap, 1e-9, '默认由灶限产');
  near(low.boiledPerDay, low.brinePerDay, 1e-9, '次数少时由卤水限产');
}

console.log('\n【7】单位换算、守恒与几何自洽');
{
  const d = at();
  near(d.brinePerDay, CONST.brine.bucketL * d.trips, 1e-9, '日汲卤 = 每筒容积 × 次数');
  near(CONST.brine.bucketL,
    Math.PI * CONST.tube.radius ** 2 * CONST.tube.len * 1000,
    1e-9, '每筒容积与三维竹筒同源：πr²L');
  near(d.fuelPerDay, d.boiledPerDay * CONST.stove.fuelKgPerL, 1e-9,
    '日耗柴 = 日煮卤 × 每 L 耗柴');
  near(d.saltPerDay,
    (d.boiledPerDay / 1000) * d.rho * d.salinity * d.recovery,
    1e-12, '日盐量 = 日煮卤体积 × 密度 × 盐分数 × 成盐率');
  near(d.fuelPerSalt, d.fuelPerDay / d.saltPerDay, 1e-9, '单位盐耗柴 = 日耗柴 / 日盐量');
  near(d.perPotSalt,
    (CONST.stove.potL * CONST.stove.fill / 1000) * d.rho * d.salinity * d.recovery,
    1e-9, '每锅出盐 = 每锅卤量 × 密度 × 盐分数 × 成盐率');
  ok(d.brinePerDay > d.boiledPerDay, '默认提上来的卤水多于灶能煮的');
  near(d.stoveCap, 204, 1e-9, '默认灶日煮卤 204 L');

  // 三维几何：引卤槽起点在最高倾倒位置的筒口正下方 0.16 m
  const C = CONST;
  const mouthX = C.layout.well.x + (C.tube.len / 2) * Math.sin(C.layout.lift.pourTilt);
  const mouthY = C.layout.lift.yHigh + (C.tube.len / 2) * Math.cos(C.layout.lift.pourTilt);
  near(C.layout.trough.from[0], mouthX, 1e-9, '引卤槽起点 x = 倾倒时筒口 x');
  near(C.layout.trough.from[2], C.layout.well.z, 1e-9, '引卤槽起点与井同 z');
  near(C.layout.trough.from[1], mouthY - 0.16, 1e-9, '引卤槽起点在筒口下方 0.16 m');
  ok(C.layout.lift.yHigh + C.tube.len / 2 < C.layout.well.derrickH,
    '竹筒最高时仍在井架顶以下');
  near(C.stove.potL * C.stove.fill, 68, 1e-9, '默认每锅装卤 68 L');
  ok(C.stove.heatOptimum === PARAM_DEFS.find((p) => p.id === 'heat').def,
    '火候默认值 = 模型最佳火候');
  ok(C.layout.salt.refKg > 0 && C.layout.tank.r > 0, '盐堆/卤水缸尺寸自洽');
}

console.log('\n【8】步进、预热与暂停');
{
  const s = new JingyanSim();
  const t0 = s.time;
  s.step(1);
  ok(s.time > t0, 'step 推进 time');
  ok(s.theta > 0 && s.omega > 0, 'step 推进 theta/omega', `θ=${s.theta.toFixed(2)} ω=${s.omega.toFixed(3)}`);
  near(s.time, 1, 1e-12, 'timeScale=1 时步进 1 秒');
  const th1 = s.theta;
  s.paused = true;
  s.step(2);
  near(s.theta, th1, 1e-12, '暂停后 theta 不动');
  s.paused = false;
  s.timeScale = 2;
  const t1 = s.time;
  s.step(1);
  near(s.time - t1, 2, 1e-12, 'timeScale=2 时步进 2 秒');
  s.timeScale = 1;

  const n = new JingyanSim();
  n.spinUp(60);
  ok(n.time >= 59.9, '预热推进时间', n.time.toFixed(2));
  ok(n.liftCount >= 5, '预热 60 秒后已提出多筒', String(n.liftCount));
  ok(n.theta >= 0 && n.theta < Math.PI * 2, 'theta 保持在 [0, 2π)');
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts 返回空数组');

  const q = new JingyanSim({ trips: 80 });
  ok(q.derive().visualPeriod < new JingyanSim({ trips: 2 }).derive().visualPeriod,
    '汲卤次数多，演示周期更短（只影响动画）');
  near(new JingyanSim().derive().visualPeriod,
    Math.min(CONST.visual.max, Math.max(CONST.visual.min,
      (CONST.brine.workHours * 3600 / 20) / CONST.visual.divisor)),
    1e-12, '演示周期 = 实际每筒秒数 / divisor（夹在上下限）');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
