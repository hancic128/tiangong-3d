/** 筒车仿真自检：node test/tongche.test.mjs */
import { TongcheSim } from '../src/artifacts/tongche/sim.js';
import { CONST } from '../src/artifacts/tongche/data.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(4)} vs ${b.toFixed(4)})`);

console.log('\n【1】默认参数');
{
  const s = new TongcheSim(); const d = s.derive();
  console.log(`    流量 ${(d.Q*1000).toFixed(0)} L/s | 转速 ${d.rpm.toFixed(2)} rpm | 提水 ${d.qLiftH.toFixed(1)} m³/h`);
  console.log(`    每筒 ${(d.fill*100).toFixed(0)}% | 提升 ${d.liftH.toFixed(2)} m | 日灌田 ${d.muPerDay.toFixed(1)} 亩`);
  ok(d.rpm > 1 && d.rpm < 20, '转速合理');
  ok(d.fill > 0.99 && d.fill <= 1.0001, '默认工况每筒装满');
  ok(d.qLiftH > 10 && d.qLiftH < 200, '提水量合理', d.qLiftH.toFixed(1));
  near(d.liftH, CONST.shaftY + s.p.R - CONST.waterSurface, 1e-9, '提升高度 = 轴心 + R − 水面');
  ok(d.status === 'ok', '默认工况状态正常');
}

console.log('\n【2】流量减半 → 提水量约减半');
{
  const a = new TongcheSim({ gate: 60 }); const b = new TongcheSim({ gate: 30 });
  const da = a.derive(), db = b.derive();
  ok(db.qLiftH < da.qLiftH, '提水量下降', `${da.qLiftH.toFixed(1)} → ${db.qLiftH.toFixed(1)}`);
  const ratio = db.qLiftH / da.qLiftH;
  ok(ratio > 0.3 && ratio < 0.6, '下降幅度接近一半', ratio.toFixed(2));
}

console.log('\n【3】轮半径增大 → 提升高度增大，提水量下降');
{
  const a = new TongcheSim({ R: 1.6 }); const b = new TongcheSim({ R: 2.4 });
  const da = a.derive(), db = b.derive();
  ok(db.liftH > da.liftH, '提升高度增大', `${da.liftH.toFixed(2)} → ${db.liftH.toFixed(2)} m`);
  ok(db.qLiftH < da.qLiftH, '同样流量下提水量下降', `${da.qLiftH.toFixed(1)} → ${db.qLiftH.toFixed(1)}`);
}

console.log('\n【4】拴木止轮');
{
  const s = new TongcheSim({ brake: 1 }); const d = s.derive();
  ok(d.rpm === 0 && d.qLiftH === 0, '拴住后不转、不提水');
  ok(d.status === 'brake', '状态为 brake');
}

console.log('\n【5】转太快装不满');
{
  const s = new TongcheSim({ gate: 100, H: 1.2, eta: 0.6, R: 1.3 });
  const d = s.derive();
  console.log(`    高工况: rpm ${d.rpm.toFixed(1)} fill ${(d.fill*100).toFixed(0)}%`);
  ok(d.fill < 1, '高转速下装填比例下降', d.fill.toFixed(3));
}

console.log('\n【6】低流量卡滞');
{
  const s = new TongcheSim({ gate: 3, H: 0.3 });
  const d = s.derive();
  ok(d.status === 'jam' || d.rpm < 0.25, '低流量下判定卡滞/极慢', `status=${d.status} rpm=${d.rpm.toFixed(2)}`);
}

console.log('\n【7】稳态与动力学一致');
{
  const s = new TongcheSim();
  for (let i = 0; i < 60 * 120; i++) s.step(1 / 120);
  const d = s.derive();
  near(s.omega, d.wSteady, 0.05, `动力学 ω ${s.omega.toFixed(3)} ≈ 稳态 ${d.wSteady.toFixed(3)}`);
}

console.log('\n【8】「百亩无忧」换算');
{
  const s = new TongcheSim();
  const need = 100 * CONST.field.muM2 * 0.05 / 86400 * 3600; // m³/h
  console.log(`    百亩/日（5cm）= ${need.toFixed(1)} m³/h，默认 ${s.derive().qLiftH.toFixed(1)} m³/h`);
  ok(need > 100 && need < 200, '百亩换算合理');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
