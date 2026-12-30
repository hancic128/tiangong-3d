/** 水排仿真自检：node test/shuipai.test.mjs */
import { ShuipaiSim } from '../src/artifacts/shuipai/sim.js';
import { CONST, READOUTS, CHAIN } from '../src/artifacts/shuipai/data.js';

let fails = 0;
const ok = (c, l, x = '') => {
  console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`);
  if (!c) fails++;
};
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(6)} vs ${b.toFixed(6)})`);

console.log('\n【1】默认参数与量纲');
{
  const s = new ShuipaiSim();
  const d = s.derive();
  console.log(`    流量 ${(d.Q * 1000).toFixed(0)} L/s | 转速 ${d.rpm.toFixed(2)} rpm | 风量 ${d.qAir.toFixed(2)} m³/min`);
  console.log(`    炉温 ${d.furnaceT.toFixed(0)} °C | 日出铁 ${d.ironPerDay.toFixed(0)} kg | 折合人力 ${d.manEquiv.toFixed(1)} 人`);
  near(d.Q, CONST.Qmax * s.p.gate / 100, 1e-12, 'Q = 开度 × Qmax');
  near(d.P, CONST.rhoWater * CONST.g * d.Q * s.p.H * s.p.eta, 1e-9, 'P = ρgQHη');
  near(d.tauMax, CONST.rhoWater * d.Q * Math.sqrt(2 * CONST.g * s.p.H) * s.p.R, 1e-9, 'τmax = ρQvR');
  ok(d.rpm > 2 && d.rpm < 20, '默认转速合理');
  ok(d.qAir > 1.5 && d.qAir < 4, '默认风量合理');
  ok(d.furnaceT >= CONST.furnace.Tmelt, '默认炉温越过炼铁门槛');
  ok(d.ironPerDay > 0, '默认有出铁');
  ok(d.status === 'ok' && d.statusLevel === 'ok' && d.bottleneck === -1, '默认状态正常');
  ok(d.manEquiv > 2 && d.manEquiv < 8, '默认折合人力在合理区间');
}

console.log('\n【2】风量、鼓风频率与公式');
{
  const s = new ShuipaiSim();
  const d = s.derive();
  near(d.qAir, d.nCams * (s.p.Vair / 1000) * CONST.bellows.etaV * d.wSteady / (2 * Math.PI) * 60,
    1e-9, 'Qair = nCams·Vair·ηv·ω/2π');
  near(d.blowRate, d.nCams * d.rpm, 1e-9, '鼓风频率 = 凸轮数 × 转速');
  near(d.tauLoad, d.tauWater, 1e-6, '稳态负载转矩 = 水轮可用转矩');
  near(d.pBlow + d.pFric, d.P * (1 - d.slipWater), 1e-6, '功率平衡：鼓风 + 摩擦 = 已用水功率');
  near(d.slip, 1 - d.pBlow / d.P, 1e-9, '未用于鼓风比例 = 1 − 鼓风功率/水功率');
  for (const r of READOUTS) {
    ok(Number.isFinite(d[r.id]), `derive 返回 READOUTS.${r.id}`);
  }
  ok(Array.isArray(CHAIN) && CHAIN.length === 5, 'CHAIN 为五环');
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts 返回空数组');
}

console.log('\n【3】流量单调性：闸板越大 → 转速/风量/炉温越高');
{
  const list = [30, 60, 100].map((gate) => new ShuipaiSim({ gate }).derive());
  for (let i = 1; i < list.length; i++) {
    ok(list[i].Q > list[i - 1].Q, `Q 随闸板增大 [${i}]`, `${(list[i - 1].Q * 1000).toFixed(0)} → ${(list[i].Q * 1000).toFixed(0)} L/s`);
    ok(list[i].rpm > list[i - 1].rpm, `转速随闸板增大 [${i}]`, `${list[i - 1].rpm.toFixed(2)} → ${list[i].rpm.toFixed(2)}`);
    ok(list[i].qAir > list[i - 1].qAir, `风量随闸板增大 [${i}]`, `${list[i - 1].qAir.toFixed(2)} → ${list[i].qAir.toFixed(2)}`);
    ok(list[i].furnaceT > list[i - 1].furnaceT, `炉温随闸板增大 [${i}]`);
    ok(list[i].ironPerDay > list[i - 1].ironPerDay, `出铁随闸板增大 [${i}]`);
  }
}

console.log('\n【4】风箱容积与凸轮数');
{
  const vs = [30, 60, 90, 120, 130].map((Vair) => new ShuipaiSim({ Vair }).derive());
  for (let i = 1; i < vs.length; i++) {
    ok(vs[i].qAir > vs[i - 1].qAir, `风量随风箱容积增大 [${i}]`, `${vs[i - 1].qAir.toFixed(2)} → ${vs[i].qAir.toFixed(2)}`);
    ok(vs[i].rpm < vs[i - 1].rpm, `转速随风箱容积增大而下降 [${i}]`, `${vs[i - 1].rpm.toFixed(2)} → ${vs[i].rpm.toFixed(2)}`);
  }
  const ns = [2, 4, 6].map((nCams) => new ShuipaiSim({ nCams }).derive());
  for (let i = 1; i < ns.length; i++) {
    ok(ns[i].qAir > ns[i - 1].qAir, `风量随凸轮数增大 [${i}]`, `${ns[i - 1].qAir.toFixed(2)} → ${ns[i].qAir.toFixed(2)}`);
    ok(ns[i].blowRate > ns[i - 1].blowRate, `鼓风频率随凸轮数增大 [${i}]`, `${ns[i - 1].blowRate.toFixed(1)} → ${ns[i].blowRate.toFixed(1)}`);
    ok(ns[i].rpm < ns[i - 1].rpm, `转速随凸轮负载增大而下降 [${i}]`);
  }
}

console.log('\n【5】水闸、风箱离合、卡滞、炉温不足');
{
  const base = new ShuipaiSim().derive();

  const clutch = new ShuipaiSim({ clutch: 0 }).derive();
  ok(clutch.rpm > base.rpm, '脱开风箱后水轮转得更快', `${base.rpm.toFixed(2)} → ${clutch.rpm.toFixed(2)}`);
  ok(clutch.qAir === 0 && clutch.blowRate === 0 && clutch.pBlow === 0, '脱开后无风');
  ok(clutch.status === 'free' && clutch.statusLevel === 'idle' && clutch.bottleneck === 3, '脱开状态为 free / 瓶颈在风箱');
  ok(clutch.slip === 1, '脱开时水功率全部未用于鼓风');
  near(clutch.furnaceT, CONST.furnace.T0, 1e-9, '脱开后炉温回到基准');

  const sluice = new ShuipaiSim({ sluice: 0 }).derive();
  ok(sluice.Q === 0 && sluice.rpm === 0 && sluice.qAir === 0, '落闸后流量/转速/风量全为 0');
  ok(sluice.status === 'dry' && sluice.statusLevel === 'idle' && sluice.bottleneck === 0, '落闸状态为 dry / 瓶颈在溪流');

  const gate0 = new ShuipaiSim({ gate: 0 }).derive();
  ok(gate0.status === 'dry', '闸板关到 0 也是 dry');

  const jam = new ShuipaiSim({ gate: 15 }).derive();
  ok(jam.status === 'jam' && jam.statusLevel === 'warn' && jam.bottleneck === 2, '低流量卡滞在凸轮/风箱');
  ok(jam.rpm === 0 && jam.qAir === 0 && jam.pBlow === 0, '卡滞时没有风');
  ok(jam.slip === 1, '卡滞时水功率全部未用于鼓风');

  const weak = new ShuipaiSim({ gate: 25 }).derive();
  ok(weak.status === 'weak' && weak.statusLevel === 'warn' && weak.bottleneck === 4, '风量不足时瓶颈在炉');
  ok(weak.rpm > 0 && weak.qAir > 0, '风量不足时仍在转');
  ok(weak.furnaceT < CONST.furnace.Tmelt && weak.ironPerDay === 0, '炉温未过门槛则不出铁');

  const rJam = new ShuipaiSim({ gate: 20, R: 1.2 }).derive();
  const rRun = new ShuipaiSim({ gate: 20, R: 1.8 }).derive();
  ok(rJam.status === 'jam', '低流量下小轮转矩不够，卡滞');
  ok(rRun.rpm > 0, '同一流量下大轮转矩上限更高，能转', `${rRun.rpm.toFixed(2)} rpm`);
}

console.log('\n【6】稳态与动力学一致');
{
  const s = new ShuipaiSim();
  const d0 = s.derive();
  s.spinUp(60);
  near(s.omega, d0.wSteady, 0.02, `默认 ω ${s.omega.toFixed(4)} ≈ 稳态 ${d0.wSteady.toFixed(4)}`);
  ok(s.time > 59 && s.theta >= 0, 'spinUp 推进时间与角度');

  const free = new ShuipaiSim({ clutch: 0 });
  free.spinUp(60);
  near(free.omega, free.derive().wSteady, 0.02, '脱开时动力学与稳态一致');

  const jam = new ShuipaiSim({ gate: 15 });
  jam.spinUp(60);
  ok(jam.omega === 0, '卡滞时始终转不起来');

  const weak = new ShuipaiSim({ gate: 25 });
  weak.spinUp(60);
  near(weak.omega, weak.derive().wSteady, 0.02, '风量不足的工况也收敛到稳态');
}

console.log('\n【7】炉温与出铁是风量的单调函数');
{
  const cases = [0, 25, 30, 60, 100].map((gate) => new ShuipaiSim({ gate }).derive());
  for (let i = 1; i < cases.length; i++) {
    ok(cases[i].furnaceT >= cases[i - 1].furnaceT, `炉温随风量单调不减 [${i}]`);
    ok(cases[i].ironPerDay >= cases[i - 1].ironPerDay, `出铁随风量单调不减 [${i}]`);
  }
  ok(cases[0].ironPerDay === 0 && cases[1].ironPerDay === 0, '无风/风量不足时不出铁');
  ok(cases[2].ironPerDay > 0, '越过门槛后有出铁');
  near(cases[0].furnaceT, CONST.furnace.T0, 1e-9, '无风时炉温 = T0（复原基准）');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
