/** 治丝仿真自检：node test/zhisi.test.mjs */
import { ZhisiSim, tempFactorAt, breakRateAt } from '../src/artifacts/zhisi/sim.js';
import {
  CONST, READOUTS, CHAIN, PARAM_DEFS, QUESTIONS, PASSAGE, PARTS,
} from '../src/artifacts/zhisi/data.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(4)} vs ${b.toFixed(4)})`);

console.log('\n【1】默认参数与单位换算');
{
  const s = new ZhisiSim();
  const d = s.derive();
  console.log(`    转速 ${d.rpm} rpm | 走丝 ${d.speed.toFixed(2)} m/s | 投茧 ${d.cocoons} 枚 | ${d.denier} 旦`);
  console.log(`    断头 ${d.breakRate.toFixed(2)} 次/h | 日缫 ${d.silkPerDay.toFixed(1)} 两 | 每茧 ${d.perCocoon.toFixed(2)} g`);
  ok(d.rpm === 165, '默认转速 165 转/分');
  near(d.speed, Math.PI * CONST.reel.diameterM * 165 / 60, 1e-9, '走丝速度 = π·D·rpm/60');
  near(d.denier, 20 * CONST.filament.denier, 1e-9, '丝粗细 = 投茧数 × 单丝旦数');
  near(d.perCocoon, CONST.filament.lengthM * CONST.filament.denier / 9000, 1e-9, '每茧出丝 = 丝长 × 旦数 / 9000');
  near(d.tempFactor, 1, 1e-9, '默认汤温在最佳窗口');
  ok(d.breakRate > 0 && d.breakRate < 1, '默认断头率合理', d.breakRate.toFixed(3));
  ok(d.silkPerDay > 28 && d.silkPerDay < 32, '默认日缫丝接近「一人可取三十两」', d.silkPerDay.toFixed(2));
  ok(d.efficiency > 0.9 && d.efficiency <= 1, '默认有效产出接近 100%');
  ok(d.status === 'ok' && d.statusLevel === 'ok', '默认状态正常');
  ok(d.bottleneck === -1, '默认无瓶颈');
  ok(typeof d.statusText === 'string' && d.statusText.length > 0, '有 statusText');
  ok(typeof d.chainNote === 'string' && d.chainNote.length > 0, '有 chainNote');
  for (const r of READOUTS) {
    ok(Number.isFinite(d[r.id]), `READOUT ${r.id} 有数值`, String(d[r.id]));
  }
  near(d.silkPerDay, d.silkPerHour * CONST.workHours / CONST.liangG, 1e-9, '日缫丝 = 产率 × 时长 / 每两克数');
  near(30 * CONST.liangG, 1119, 0.5, '单位换算：30 两 ≈ 1119 g（1 两 = 37.3 g）');
  ok(CHAIN.join('→') === '蚕茧→煮茧→索绪→缫车→丝', 'CHAIN 五环');
}

console.log('\n【2】转速—断头率：非单调，最佳在 165 转/分');
{
  const at = (rpm) => new ZhisiSim({ rpm }).derive();
  const lo = at(85), mid = at(165), hi = at(250), veryHi = at(260);
  ok(mid.breakRate < lo.breakRate, '比最佳慢，断头率上升', `${mid.breakRate.toFixed(2)} < ${lo.breakRate.toFixed(2)}`);
  ok(mid.breakRate < hi.breakRate, '比最佳快，断头率上升', `${mid.breakRate.toFixed(2)} < ${hi.breakRate.toFixed(2)}`);
  ok(hi.breakRate < veryHi.breakRate, '更快则断头率继续上升');
  ok(mid.breakRate === Math.min(mid.breakRate, lo.breakRate, hi.breakRate, veryHi.breakRate), '最佳点断头率最低');
  near(mid.optRpm, 165, 1e-9, '最佳转速读数');
}

console.log('\n【3】汤温窗口：92 ℃ 最好，过冷过热都掉产');
{
  const at = (temp) => new ZhisiSim({ temp }).derive();
  const cold = at(60), good = at(92), hot = at(100);
  console.log(`    60℃ ${cold.silkPerDay.toFixed(1)} 两 | 92℃ ${good.silkPerDay.toFixed(1)} 两 | 100℃ ${hot.silkPerDay.toFixed(1)} 两`);
  ok(tempFactorAt(92) === 1, '92 ℃ 汤温适合度 = 1');
  ok(tempFactorAt(88) === 1 && tempFactorAt(96) === 1, '88–96 ℃ 是平台窗口');
  ok(tempFactorAt(60) < tempFactorAt(92), '低温适合度下降');
  ok(tempFactorAt(100) < tempFactorAt(92), '高温适合度下降');
  ok(good.silkPerDay > cold.silkPerDay, '汤温太低，日缫丝下降');
  ok(good.silkPerDay > hot.silkPerDay, '汤温过高，日缫丝下降');
  ok(cold.status === 'cool' && cold.bottleneck === 2, '低温瓶颈指向索绪');
  ok(hot.status === 'overboil' && hot.bottleneck === 1, '高温瓶颈指向煮茧');
}

console.log('\n【4】投茧数 → 粗细与产量成比例');
{
  const a = new ZhisiSim({ cocoons: 10 }).derive();
  const b = new ZhisiSim({ cocoons: 20 }).derive();
  near(a.denier * 2, b.denier, 1e-9, '投茧数减半，旦数减半');
  near(a.silkPerHour * 2, b.silkPerHour, 1e-9, '其他条件相同时，产率与投茧数成正比');
  near(a.perCocoon, b.perCocoon, 1e-9, '每茧出丝不随投茧数变化');
  near(a.cocoonsPerHour * 2, b.cocoonsPerHour, 1e-9, '耗茧也与投茧数成比例');
  const thin = new ZhisiSim({ cocoons: 6 }).derive();
  ok(thin.status === 'thin' && thin.bottleneck === 0, '投茧过少判定丝太细');
}

console.log('\n【5】炭火（出水干）开关');
{
  const on = new ZhisiSim({ fire: 1 }).derive();
  const off = new ZhisiSim({ fire: 0 }).derive();
  ok(off.breakRate > on.breakRate, '不用火，断头率升高', `${on.breakRate.toFixed(2)} → ${off.breakRate.toFixed(2)}`);
  ok(off.silkPerDay < on.silkPerDay, '不用火，日缫丝下降');
  ok(off.status === 'wet' && off.bottleneck === 3, '不用火判定出水不干');
  near(breakRateAt(165, 92, 0) / breakRateAt(165, 92, 1), CONST.breakModel.fireOff / CONST.breakModel.fireOn, 1e-9, '开关倍率 = fireOff / fireOn');
}

console.log('\n【6】过慢 / 过快 / 停车');
{
  const slow = new ZhisiSim({ rpm: 60 }).derive();
  const fast = new ZhisiSim({ rpm: 260 }).derive();
  ok(slow.status === 'slow' && slow.bottleneck === 3, '过慢判定瓶颈在缫车');
  ok(fast.status === 'fast' && fast.bottleneck === 3, '过快判定瓶颈在缫车');
  const stop = new ZhisiSim({ rpm: 0 }).derive();
  ok(stop.statusLevel === 'idle' && stop.silkPerHour === 0, '停车时停产');
  ok(stop.bottleneck === 3, '停车瓶颈在缫车');
  const noCocoon = new ZhisiSim({ cocoons: 0 }).derive();
  ok(noCocoon.statusLevel === 'idle' && noCocoon.bottleneck === 0, '无茧时停在蚕茧');
}

console.log('\n【7】运动学：theta / omega / time');
{
  const s = new ZhisiSim({ rpm: 60 });
  s.step(0.1);
  ok(s.theta > 0, 'step 后 theta 前进');
  ok(s.omega > 0 && s.omega < 60 * Math.PI * 2 / 60, 'omega 从 0 起步，向目标靠近');
  near(s.time, 0.1, 1e-9, 'time 按 dt 累计');
  s.spinUp(8);
  near(s.omega, 60 * Math.PI * 2 / 60, 0.01, 'spinUp 后 omega 到目标');
  const before = s.theta;
  s.paused = true;
  s.step(0.5);
  near(s.theta, before, 1e-12, '暂停时不转');
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts 返回空数组');
  const scale = new ZhisiSim({ rpm: 60 });
  scale.timeScale = 2;
  scale.step(0.5);
  near(scale.time, 1, 1e-9, 'timeScale 缩放步长');
}

console.log('\n【8】数据契约');
{
  ok(PARAM_DEFS.some((p) => p.toggle), '至少一个 toggle 参数');
  ok(PASSAGE.length >= 6, 'PASSAGE 条数足够', String(PASSAGE.length));
  ok(PASSAGE.every((p) => p.note && ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), '每条 PASSAGE 带 note 与 ev');
  ok(PASSAGE.some((p) => p.text.includes('锅煎极沸汤')), '原文含「锅煎极沸汤」');
  ok(PASSAGE.some((p) => p.text.includes('一起投茧二十牧')), '原文含「一起投茧二十牧」');
  ok(PASSAGE.some((p) => p.text.includes('一人可取三十两')), '原文含「一人可取三十两」');
  ok(QUESTIONS.length >= 5, '思考题至少 5 道', String(QUESTIONS.length));
  ok(QUESTIONS.every((q) => q.a && q.why), '每题带 a 与 why');
  ok(PARTS.length >= 6, '部件数足够', String(PARTS.length));
  ok(new Set(PARTS.map((p) => p.id)).size === PARTS.length, '部件 id 不重复');
  ok(QUESTIONS.some((q) => q.q.includes('断头')), '有断头率思考题');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
