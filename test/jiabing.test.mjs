/** 佳兵（弓弩）仿真自检：node test/jiabing.test.mjs */
import { JiabingSim } from '../src/artifacts/jiabing/sim.js';
import { CONST, READOUTS, PARAM_DEFS, PARTS } from '../src/artifacts/jiabing/data.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(4)} vs ${b.toFixed(4)})`);

console.log('\n【1】默认参数：蓄能、初速、射程、读数齐全');
{
  const s = new JiabingSim();
  const d = s.derive();
  const m = s.p.arrowMass / 1000;
  console.log(`    蓄能 ${d.E.toFixed(0)} J | 初速 ${d.v0.toFixed(1)} m/s | 射程 ${d.range.toFixed(0)} m（${d.rangeSteps.toFixed(0)} 步）`);
  console.log(`    最优仰角 ${d.angleBest}° | 最优箭重 ${d.massBest} g | 飞行 ${d.flightTime.toFixed(1)} s`);
  ok(READOUTS.every((r) => Number.isFinite(d[r.id])), 'READOUTS 全部有数值');
  near(d.E, 0.5 * d.drawForce * d.drawM, 1e-9, 'E = ½·F弦·x = ½kx²');
  near(d.v0, Math.sqrt((2 * CONST.bow.eff * d.E) / (m + CONST.bow.limbMass)), 1e-9, 'v₀ = √(2ηE/(m+m_b))');
  near(d.rangeSteps, d.range / CONST.stepM, 1e-9, '步数 = 射程 / 1.6');
  ok(d.E > 150 && d.E < 220, '默认蓄能合理', d.E.toFixed(1));
  ok(d.v0 > 50 && d.v0 < 80, '默认初速合理', d.v0.toFixed(1));
  ok(d.range > 300 && d.range < 360, '默认射程在 300–360 m', d.range.toFixed(1));
  ok(d.rangeSteps > 200, '默认已越过二百步靶', d.rangeSteps.toFixed(1));
  ok(d.angleBest >= 40 && d.angleBest <= 45, '有阻力时最优仰角略小于 45°', `${d.angleBest}°`);
  ok(d.massBest >= 15 && d.massBest <= 30, '默认最优箭重合理', `${d.massBest} g`);
  ok(d.pierceRange === d.range || d.pierceRange <= d.range, '穿甲射程不超过总射程');
  ok(d.status === 'ok' && d.statusLevel === 'ok' && d.bottleneck === -1, '默认工况状态正常');
  ok(d.statusText.length > 10 && d.chainNote.length > 10, '状态与链注非空');
}

console.log('\n【2】拉距减半 → 蓄能 1/4、初速 1/2（½kx²）');
{
  const a = new JiabingSim({ drawPct: 100 }).derive();
  const b = new JiabingSim({ drawPct: 50 }).derive();
  near(b.E / a.E, 0.25, 1e-9, 'E(½x)/E(x) = 1/4');
  near(b.v0 / a.v0, 0.5, 1e-9, 'v₀(½x)/v₀(x) = 1/2');
  ok(b.status === 'weak' && b.bottleneck === 1, '半拉时瓶颈在拉距');
  ok(a.holdForce > b.holdForce, '拉距减小，弦力也减小');
}

console.log('\n【3】弩：switch、蓄能、待发手力、穿甲');
{
  const bow = new JiabingSim().derive();
  const cw = new JiabingSim({ crossbow: 1 }).derive();
  const m = (new JiabingSim({ crossbow: 1 }).p.arrowMass / 1000) * CONST.crossbow.boltMassScale;
  near(cw.v0, Math.sqrt((2 * CONST.crossbow.eff * cw.E) / (m + CONST.crossbow.limbMass)), 1e-9, '弩的 v₀ 公式');
  ok(cw.holdForce === 0, '弩机待发手力 = 0');
  ok(bow.holdForce > 600, '弓满拉时手力约 700 N', bow.holdForce.toFixed(1));
  ok(cw.E > bow.E, '弩蓄能大于弓', `${cw.E.toFixed(1)} vs ${bow.E.toFixed(1)}`);
  ok(cw.v0 < bow.v0, '弩初速低于弓（模型）', `${cw.v0.toFixed(1)} vs ${bow.v0.toFixed(1)}`);
  ok(cw.range < bow.range, '弩总射程短于弓', `${cw.range.toFixed(1)} vs ${bow.range.toFixed(1)}`);
  ok(cw.momentum > bow.momentum, '弩箭动量大（入物之深）');
  ok(cw.pierceRange < cw.range, '弩的穿甲射程短于总射程');
  ok(cw.pierceSteps > 40 && cw.pierceSteps < 60, '弩的穿甲射程接近 50 步', cw.pierceSteps.toFixed(1));
  ok(cw.status === 'ok' && cw.bottleneck === -1, '默认弩工况正常');
  ok(cw.statusText.includes('穿甲'), '弩的状态文字包含穿甲射程');
}

console.log('\n【4】射程 vs 仰角：无阻力 45° 最远；有阻力最优略小');
{
  const s30 = new JiabingSim({ drag: 0, angle: 30 }).derive();
  const s45 = new JiabingSim({ drag: 0, angle: 45 }).derive();
  const s60 = new JiabingSim({ drag: 0, angle: 60 }).derive();
  ok(s45.range > s30.range && s45.range > s60.range, '无阻力时 45° 最远', `${s45.range.toFixed(0)} > ${s30.range.toFixed(0)}, ${s60.range.toFixed(0)}`);
  near(s45.angleBest, 45, 1e-9, '无阻力时最优仰角读数 = 45°');
  const d = new JiabingSim().derive();
  const best = new JiabingSim({ angle: d.angleBest }).derive();
  ok(d.angleBest < 45 && d.angleBest > 40, '有阻力时最优角在 40–45° 之间');
  ok(s45.range / best.range > 0.98, '45° 与最优射程相差不到 2%');
  ok(d.rangeVac > d.range, '无阻力射程大于有阻力射程', `${d.rangeVac.toFixed(0)} > ${d.range.toFixed(0)}`);
}

console.log('\n【5】射程 vs 箭重：过轻/过重都不优（有阻力）');
{
  const r10 = new JiabingSim({ arrowMass: 10 }).derive();
  const r20 = new JiabingSim({ arrowMass: 20 }).derive();
  const r30 = new JiabingSim({ arrowMass: 30 }).derive();
  const r120 = new JiabingSim({ arrowMass: 120 }).derive();
  console.log(`    10g ${r10.range.toFixed(0)} m | 20g ${r20.range.toFixed(0)} m | 30g ${r30.range.toFixed(0)} m | 120g ${r120.range.toFixed(0)} m`);
  ok(r20.range > r10.range, '过轻（10 g）射程小于最优');
  ok(r20.range > r120.range, '过重（120 g）射程小于最优');
  ok(r10.range < r30.range, '10 g 比 30 g 近');
  ok(r30.massBest >= 15 && r30.massBest <= 30, '默认箭重附近存在最优', `${r30.massBest} g`);
  ok(r10.status === 'light' && r10.bottleneck === 2, '过轻 → 瓶颈在箭');
  ok(r120.status === 'heavy' && r120.bottleneck === 2, '过重 → 瓶颈在箭');
  const v10 = new JiabingSim({ drag: 0, arrowMass: 10 }).derive();
  const v120 = new JiabingSim({ drag: 0, arrowMass: 120 }).derive();
  ok(v10.range > v120.range, '无阻力时越轻越远（无驼峰）');
  ok(v10.massBest === CONST.arrow.massMinG, '无阻力时最优箭重落在下限 10 g');
}

console.log('\n【6】单位换算：120 斤、2 尺 1 寸、50/200 步');
{
  const s = new JiabingSim();
  const d = s.derive();
  near(120 * CONST.jinKg * CONST.g, 702.55, 0.2, '120 斤 ≈ 702.6 N');
  near(CONST.arrow.length, 0.672, 1e-9, '箭长 = 2 尺 1 寸 = 0.672 m');
  near(CONST.targets.fifty, 80, 1e-9, '50 步 ≈ 80 m');
  near(CONST.targets.twoHundred, 320, 1e-9, '200 步 ≈ 320 m');
  near(d.drawForce, 120 * CONST.jinKg * CONST.g, 1e-6, '默认弦力 = 120 斤·g');
  const e160 = new JiabingSim({ drawWeight: 160 }).derive();
  near(e160.E / d.E, 160 / 120, 1e-9, 'E ∝ 满拉之力（固定拉距）');
  ok(e160.range > d.range, '弓力加大，射程增加（但非线性）');
  ok((e160.range - d.range) / d.range < (160 - 120) / 120, '射程增幅小于弓力增幅（阻力）');
}

console.log('\n【7】火药支线：配比、威力与爆击性');
{
  const def = new JiabingSim().derive();
  console.log(`    默认 70:15:15 → 威力 ${def.powderPower.toFixed(0)}，爆击性 ${def.powderBurst.toFixed(0)}`);
  ok(def.powderPower > 70 && def.powderPower <= 100, '默认威力指数合理');
  const ideal = new JiabingSim({ niter: 75, sulfur: 10, charcoal: 15 }).derive();
  near(ideal.powderPower, 100, 1e-9, '75:10:15（现代黑火药）威力 = 100');
  const direct = new JiabingSim({ niter: 90, sulfur: 10, charcoal: 15 }).derive();
  const burst = new JiabingSim({ niter: 70, sulfur: 30, charcoal: 15 }).derive();
  ok(burst.powderBurst > direct.powderBurst, '爆击配方爆击性更高', `${burst.powderBurst.toFixed(0)} > ${direct.powderBurst.toFixed(0)}`);
  ok(direct.powderPower > burst.powderPower, '直击配方威力更高', `${direct.powderPower.toFixed(0)} > ${burst.powderPower.toFixed(0)}`);
  const a = new JiabingSim({ niter: 70, sulfur: 15, charcoal: 15 }).derive();
  const b = new JiabingSim({ niter: 140, sulfur: 30, charcoal: 30 }).derive();
  near(b.powderPower, a.powderPower, 1e-6, '配比归一化：威力不变');
  near(b.powderBurst, a.powderBurst, 1e-6, '配比归一化：爆击性不变');
  const zero = new JiabingSim({ niter: 0, sulfur: 0, charcoal: 0 }).derive();
  ok(zero.powderPower === 0 && zero.powderBurst === 0, '全为 0 时威力/爆击性为 0');
}

console.log('\n【8】状态与瓶颈');
{
  const d = new JiabingSim().derive();
  ok(d.status === 'ok' && d.bottleneck === -1, '默认 ok');
  const weak = new JiabingSim({ drawPct: 50 }).derive();
  ok(weak.status === 'weak' && weak.bottleneck === 1 && weak.statusLevel === 'warn', '拉距不足 → 瓶颈 1');
  const light = new JiabingSim({ arrowMass: 10 }).derive();
  ok(light.status === 'light' && light.bottleneck === 2, '箭过轻 → 瓶颈 2');
  const heavy = new JiabingSim({ arrowMass: 120 }).derive();
  ok(heavy.status === 'heavy' && heavy.bottleneck === 2, '箭过重 → 瓶颈 2');
  const ang = new JiabingSim({ angle: 5 }).derive();
  ok(ang.status === 'angle' && ang.bottleneck === 3, '仰角过低 → 瓶颈 3');
  const both = new JiabingSim({ drawPct: 50, arrowMass: 120 }).derive();
  ok(both.bottleneck === 1, '拉距不足优先于箭重告警');
  ok(weak.chainNote.includes('拉距'), '瓶颈链注指向拉距');
  const idle = new JiabingSim({ drawPct: 0 }).derive();
  ok(idle.status === 'idle' && idle.E === 0 && idle.range === 0, '拉距 0 → 蓄能/射程为 0');
}

console.log('\n【9】动画状态：step / paused / timeScale / spinUp / drainImpacts');
{
  const s = new JiabingSim();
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
}

console.log('\n【10】缓存与参数变更');
{
  const s = new JiabingSim();
  const a = s.derive();
  s.set('drawPct', 50);
  const b = s.derive();
  ok(Math.abs(b.E - a.E) > 1, 'set 后 derive 重新计算');
  s.set('drawPct', 100);
  const c = s.derive();
  near(c.E, a.E, 0.01, '改回参数后结果一致');
  s.set('angle', 30);
  ok(s.theta === 0, 'set 会重置动画相位');
}

console.log('\n【11】数据契约：部件、参数、链条');
{
  const ids = new Set(PARTS.map((p) => p.id));
  ok(['bow', 'string', 'arrow', 'trigger', 'target', 'powder', 'shield'].every((id) => ids.has(id)), 'PARTS 含 7 个部件');
  ok(PARAM_DEFS.some((p) => p.toggle && p.id === 'crossbow'), '有弓/弩 toggle');
  ok(PARAM_DEFS.some((p) => p.toggle && p.id === 'drag'), '有空气阻力 toggle');
  ok(PARTS.every((p) => p.basis && p.role && p.tech && p.highlight), 'PARTS 字段齐全');
  ok(PARTS.every((p) => ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), 'PARTS 证据等级合法');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
