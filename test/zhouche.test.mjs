/** 舟车（漕舫）仿真自检：node test/zhouche.test.mjs */
import { ZhoucheSim } from '../src/artifacts/zhouche/sim.js';
import {
  CONST, READOUTS, CHAIN, PASSAGE, PARTS, PARAM_DEFS, QUESTIONS, META,
  HISTORICAL, SOURCES,
} from '../src/artifacts/zhouche/data.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(5)} vs ${b.toFixed(5)})`);

console.log('\n【1】默认参数与数据契约');
{
  const s = new ZhoucheSim();
  const d = s.derive();
  console.log(`    吃水 ${d.draft.toFixed(2)} m | 干舷 ${d.freeboard.toFixed(2)} m | 排水 ${(d.displacement / 1000).toFixed(1)} t`);
  console.log(`    航速 ${d.speed.toFixed(1)} km/h | 阻力 ${d.resistance.toFixed(0)} N | 功率 ${(d.power / 1000).toFixed(2)} kW`);
  console.log(`    可载上限 ${d.maxLoad.toFixed(0)} 石 | 瓶颈 ${d.bottleneck} | ${d.status}`);
  for (const r of READOUTS) ok(Number.isFinite(d[r.id]), `读数 ${r.id} 有有限值`, String(d[r.id]));
  ok(d.status === 'ok', '默认工况状态正常', d.status);
  ok(d.statusLevel === 'ok', '默认工况 statusLevel=ok');
  ok(d.bottleneck === -1, '默认没有瓶颈');
  ok(CHAIN.length === 4 && CHAIN[0] === '帆/桨' && CHAIN[3] === '载重', 'CHAIN 四环');
  ok(Array.isArray(PARTS) && PARTS.length === 12, 'PARTS 十二项');
  ok(PARTS.every((p) => p.id && p.name && p.role), 'PARTS 字段齐全');
  const ids = new Set(PARTS.map((p) => p.id));
  ok(['hull', 'mast', 'sail', 'rudder', 'anchor', 'cargo', 'bulkhead'].every((x) => ids.has(x)), '关键部件齐全');
  ok(PASSAGE.length >= 5, 'PASSAGE ≥5');
  ok(PASSAGE.every((p) => p.text && p.note && p.ev), 'PASSAGE 均带 text/note/ev');
  ok(PASSAGE.every((p) => ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), 'PASSAGE 证据等级合法');
  ok(PASSAGE.filter((p) => p.ev === 'A').length >= 8, '多数原文为 A 级');
  ok(QUESTIONS.length >= 5 && QUESTIONS.every((q) => q.q && q.a && q.why), '思考题 ≥5 且带 a/why');
  ok(PARAM_DEFS.some((p) => p.toggle), '至少一个 toggle 开关');
  ok(META.image.src === 'assets/zhouche-tiangong.jpg', 'META.image.src 正确');
  ok(META.image.caption === '《天工开物》漕舫图', '插图 caption 正确');
  ok(/File:Tiangong Kaiwu Ship\.jpg/.test(META.image.credit), '插图 credit 标明来源');
  ok(Array.isArray(HISTORICAL) && HISTORICAL.length >= 8 && HISTORICAL.every((h) => h.ev), '史料表');
  ok(Array.isArray(SOURCES) && SOURCES.length >= 3, '引用文献');
}

console.log('\n【2】阿基米德浮力与吃水换算');
{
  const s = new ZhoucheSim();
  const d = s.derive();
  const L = s.p.L * CONST.zhangChi * CONST.chiM;
  const B = s.p.B * CONST.chiM;
  const light = CONST.rhoWater * L * B * CONST.hull.lightDraft * CONST.hull.block;
  const cargo = s.p.load * CONST.shiKg;
  const expectedDraft = (light + cargo) / (CONST.rhoWater * L * B * CONST.hull.block);
  const expectedMaxLoad = (CONST.rhoWater * L * B * CONST.hull.maxDraft * CONST.hull.block - light) / CONST.shiKg;
  near(d.L, L, 1e-12, 'L = 船长(丈) × 10 × 0.32');
  near(d.B, B, 1e-12, 'B = 船宽(尺) × 0.32');
  near(d.displacement, light + cargo, 1e-9, '排水质量 = 空船 + 载货');
  near(d.draft, expectedDraft, 1e-12, '吃水 = 排水质量 / (ρ·L·B·Cb)');
  near(d.freeboard + d.draft, CONST.hull.depth, 1e-12, '干舷 + 吃水 = 型深');
  near(d.maxLoad, expectedMaxLoad, 1e-9, '可载上限由吃水极限反算');
  near(d.displacement, d.draft * CONST.rhoWater * L * B * CONST.hull.block, 1e-6, '浮力 = 排开水的重量');
  ok(d.maxLoad > 700 && d.maxLoad < 760, '默认船体可载上限约 737 石', d.maxLoad.toFixed(1));
  near(d.draft / CONST.hull.maxDraft, d.loadRatio, 1e-12, '吃水/极限 = draft / maxDraft');
}

console.log('\n【3】载重 ↑ → 吃水 ↑，超载判定');
{
  const d500 = new ZhoucheSim({ load: 500 }).derive();
  const d700 = new ZhoucheSim({ load: 700 }).derive();
  const d800 = new ZhoucheSim({ load: 800 }).derive();
  const d2000 = new ZhoucheSim({ load: 2000 }).derive();
  console.log(`    500 石：${d500.draft.toFixed(2)} m / ${d500.speed.toFixed(1)} km/h / ${d500.status}`);
  console.log(`    700 石：${d700.draft.toFixed(2)} m / ${d700.speed.toFixed(1)} km/h / ${d700.status}`);
  console.log(`    800 石：${d800.draft.toFixed(2)} m / ${d800.status} / 上限 ${d800.maxLoad.toFixed(0)} 石`);
  ok(d700.draft > d500.draft, '载重增加 → 吃水增加');
  ok(d700.freeboard < d500.freeboard, '载重增加 → 干舷减小');
  ok(d700.speed < d500.speed, '载重增加 → 航速下降（湿面积变大）');
  ok(d700.status === 'near', '700 石：吃水逼近极限', d700.status);
  ok(d800.status === 'overload', '800 石：超载', d800.status);
  ok(d800.statusLevel === 'warn' && d800.bottleneck === 3, '超载时瓶颈指向载重');
  ok(d800.draft > CONST.hull.maxDraft, '800 石吃水超过极限');
  ok(d2000.status === 'overload' && d2000.draft > CONST.hull.depth, '2000 石吃水超过船深');
  ok(d2000.speed === 0 && d2000.thrust === 0, '船体没顶后模型不再给有效航速');
  ok(d2000.maxLoad < 2000, '原文标称 2000 石超出本模型船体的可载上限');
}

console.log('\n【4】阻力 ∝ v²，推进功率 ∝ v³');
{
  const v4 = new ZhoucheSim({ wind: 4 }).derive();
  const v8 = new ZhoucheSim({ wind: 8 }).derive();
  const v10 = new ZhoucheSim({ wind: 10 }).derive();
  console.log(`    风 4：${v4.v.toFixed(2)} m/s，R ${v4.resistance.toFixed(0)} N，P ${(v4.power / 1000).toFixed(2)} kW`);
  console.log(`    风 8：${v8.v.toFixed(2)} m/s，R ${v8.resistance.toFixed(0)} N，P ${(v8.power / 1000).toFixed(2)} kW`);
  console.log(`    风 10：${v10.v.toFixed(2)} m/s，R ${v10.resistance.toFixed(0)} N，P ${(v10.power / 1000).toFixed(2)} kW`);
  ok(v8.v > v4.v && v10.v > v8.v, '风速增加 → 航速增加');
  const rv = v10.resistance / v4.resistance;
  const vv = v10.v / v4.v;
  const pv = v10.power / v4.power;
  near(rv, vv * vv, 1e-9, '阻力比 = 航速比的平方');
  near(pv, vv * vv * vv, 1e-9, '功率比 = 航速比的立方');
  ok(pv > vv * vv, '功率增长比阻力更快', `${pv.toFixed(2)} > ${(vv * vv).toFixed(2)}`);
  near(v10.thrust, v10.resistance, 1e-6, '稳态时帆推力 = 船体阻力');
  near(v8.speed, v8.v * 3.6, 1e-9, '航速 km/h = m/s × 3.6');
}

console.log('\n【5】船长/船宽：船做大不是白得的');
{
  const d0 = new ZhoucheSim().derive();
  const dB12 = new ZhoucheSim({ B: 12 }).derive();
  const dB7 = new ZhoucheSim({ B: 7 }).derive();
  const dL72 = new ZhoucheSim({ L: 7.2 }).derive();
  console.log(`    宽 12 尺：上限 ${dB12.maxLoad.toFixed(0)} 石，吃水 ${dB12.draft.toFixed(2)}，航速 ${dB12.speed.toFixed(1)}`);
  console.log(`    宽  7 尺：上限 ${dB7.maxLoad.toFixed(0)} 石，吃水 ${dB7.draft.toFixed(2)}，航速 ${dB7.speed.toFixed(1)}`);
  console.log(`    长 7.2 丈：吃水 ${dL72.draft.toFixed(2)}，航速 ${dL72.speed.toFixed(1)}`);
  ok(dB12.maxLoad > d0.maxLoad, '加宽 → 可载上限增大');
  ok(dB12.draft < d0.draft, '加宽 → 吃水变浅');
  ok(dB12.speed < d0.speed, '加宽 → 湿面积与型阻增大，航速下降');
  ok(dB7.maxLoad < d0.maxLoad, '缩窄 → 可载上限下降');
  ok(dB7.draft > d0.draft, '缩窄 → 吃水变深');
  ok(dB7.speed > d0.speed, '缩窄 → 航速略增（但吃水代价）');
  ok(dB7.status === 'near', '缩窄后默认 500 石逼近吃水极限', dB7.status);
  ok(dL72.draft < d0.draft, '加长 → 吃水变浅');
  ok(dL72.speed < d0.speed, '加长 → 湿面积增大，航速下降');
  ok(dL72.ratio > d0.ratio, '加长 → 长宽比增大');
  near(dL72.ratio, (7.2 * 10 * CONST.chiM) / (9.5 * CONST.chiM), 1e-12, '长宽比 = (L 尺) / (B 尺)');
}

console.log('\n【6】帆、风速与落帆');
{
  const d6 = new ZhoucheSim({ wind: 6 }).derive();
  const d10 = new ZhoucheSim({ wind: 10 }).derive();
  const off = new ZhoucheSim({ sail: 0 }).derive();
  const calm = new ZhoucheSim({ wind: 0 }).derive();
  const half = new ZhoucheSim({ sailArea: 40 }).derive();
  console.log(`    风 6→10：航速 ${d6.speed.toFixed(1)} → ${d10.speed.toFixed(1)}；功率 ${(d6.power / 1000).toFixed(2)} → ${(d10.power / 1000).toFixed(2)} kW`);
  console.log(`    落帆：${off.status} / 风息：${calm.status} / 帆 40 m²：${half.speed.toFixed(1)} km/h`);
  ok(d10.power / d6.power > d10.speed / d6.speed, '风速增大，功率涨幅大于航速');
  ok(off.status === 'noSail' && off.statusLevel === 'idle', '落帆 → idle');
  ok(off.speed === 0 && off.thrust === 0, '落帆 → 无航速、无推力');
  ok(off.bottleneck === 0, '落帆瓶颈在帆/桨');
  ok(calm.status === 'calm' && calm.speed === 0, '无风 → 船不走');
  ok(half.speed < d6.speed, '帆面积减小 → 航速下降');
  ok(half.thrust < d6.thrust, '帆面积减小 → 推力下降');
  near(off.draft, d6.draft, 1e-12, '落帆不改变浮力/吃水');
}

console.log('\n【7】单位换算与日行');
{
  const s = new ZhoucheSim();
  const d = s.derive();
  near(1 * CONST.zhangChi * CONST.chiM, 3.2, 1e-12, '1 丈 = 10 尺 = 3.2 m');
  near(d.payload, s.p.load * CONST.shiKg, 1e-9, '载货 kg = 石 × 70');
  near(d.liPerDay, d.speed * CONST.route.hoursPerDay * CONST.route.liPerKm, 1e-9, '日行里 = 航速(km/h) × 8 h × 2 里/km');
  const other = new ZhoucheSim({ load: 0, wind: 8 }).derive();
  ok(other.liPerDay > d.liPerDay, '空载且风大时日行更远', `${other.liPerDay.toFixed(0)} 里`);
  near(other.displacement, other.draft * CONST.rhoWater * other.L * other.B * CONST.hull.block, 1e-6, '空船同样满足阿基米德');
}

console.log('\n【8】动力学：step / spinUp / 状态位');
{
  const s = new ZhoucheSim();
  ok(s.theta === 0 && s.omega === 0 && s.time === 0, '初始 theta/omega/time 为 0');
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts 返回空数组');
  s.step(1 / 60);
  ok(s.v > 0 && s.v < s.derive().v, '第一步：船速从 0 向稳态上升', s.v.toFixed(3));
  s.paused = true;
  const v0 = s.v, t0 = s.time, th0 = s.theta;
  s.step(1);
  ok(s.v === v0 && s.time === t0 && s.theta === th0, '暂停后不推进');
  s.paused = false;
  s.spinUp(60);
  const d = s.derive();
  near(s.v, d.v, 0.01, 'spinUp 后实际航速 ≈ 稳态航速');
  ok(s.theta >= 0 && s.theta < Math.PI * 2, 'theta 归一化在 [0, 2π)');
  near(s.omega, s.v / CONST.visual.oarRadius, 1e-9, 'omega = v / 演示半径');
  ok(s.time > 60, 'spinUp 会推进时间');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
