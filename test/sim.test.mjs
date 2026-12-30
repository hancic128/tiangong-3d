/**
 * 仿真自检：node test/sim.test.mjs
 * 不依赖浏览器，只验算物理与相位逻辑。
 */
import { WaterPestleSim } from '../src/artifacts/shuidui/sim.js';
import { CONST } from '../src/artifacts/shuidui/data.js';

let fails = 0;
function ok(cond, label, extra = '') {
  if (cond) { console.log(`  ✓ ${label}${extra ? '  ' + extra : ''}`); }
  else { console.log(`  ✗ ${label}  ${extra}`); fails++; }
}
function near(a, b, tol, label) {
  ok(Math.abs(a - b) <= tol, label, `(${a.toFixed(4)} vs ${b.toFixed(4)})`);
}

console.log('\n【1】基本量纲');
{
  const sim = new WaterPestleSim();
  const d = sim.derive();
  const g = CONST.g;
  near(d.hHead, CONST.beam.L_head * CONST.beam.L_tail === 0 ? 0 : 0.619, 0.02, '头端抬升 ≈ 0.619 m');
  near(d.Wlift, sim.p.m * g * d.hHead, 1e-6, '提升功 = m·g·h');
  near(d.fallT, Math.sqrt(2 * d.hHead / g), 1e-6, '自由落体时间 = √(2h/g)');
  near(d.tauPeak, sim.p.m * g * d.ratio * CONST.cam.length, 1e-6, '峰值负载转矩 = F·r_cam');
  near(d.duty, 1.0, 1e-9, 'N=4,K=4 时占空比 = 100%');
}

console.log('\n【2】相位：16 块拨板在圆周上均布 22.5°');
{
  const sim = new WaterPestleSim({ N: 4, K: 4 });
  const groups = sim.camAngles();
  const all = groups.flat().map((a) => (a * 180 / Math.PI) % 360).sort((a, b) => a - b);
  ok(all.length === 16, '共 16 块拨板');
  let minGap = 360;
  for (let i = 0; i < all.length; i++) {
    const gap = (all[(i + 1) % all.length] - all[i] + 360) % 360;
    minGap = Math.min(minGap, gap);
  }
  near(minGap, 22.5, 1e-6, '相邻拨板最小间隔 = 22.5°');
  // 相邻组相差 22.5°
  near(((groups[1][0] - groups[0][0]) * 180 / Math.PI + 360) % 360, 22.5, 1e-6, '第 2 组落后第 1 组 22.5°');
}

console.log('\n【3】舂击频率：稳态值 vs 实测计数');
{
  const sim = new WaterPestleSim({ gate: 62, H: 1.2, eta: 0.40, N: 4, K: 4 });
  // 预热 30 秒（必须同时清空事件队列，否则预热期的撞击会被计入测量窗口）
  for (let i = 0; i < 30 * 120; i++) { sim.step(1 / 120); sim.drainImpacts(); }
  const d = sim.derive();
  const expect = d.fImpact; // Hz
  let count = 0;
  const t0 = sim.time;
  for (let i = 0; i < 60 * 120; i++) {
    sim.step(1 / 120);
    count += sim.drainImpacts().length;
  }
  const measured = count / (sim.time - t0);
  near(measured, expect, expect * 0.08, `实测 ${measured.toFixed(3)} Hz ≈ 理论 ${expect.toFixed(3)} Hz`);
  ok(d.rpm > 1 && d.rpm < 60, '稳态转速在合理区间', `${d.rpm.toFixed(1)} rpm`);
}

console.log('\n【4】功率配平：减少臼数 → 转速上升');
{
  const a = new WaterPestleSim({ N: 4, K: 4 });
  const b = new WaterPestleSim({ N: 2, K: 4 });
  const da = a.derive(), db = b.derive();
  ok(db.wSteady > da.wSteady, 'N=2 转速高于 N=4', `${db.rpm.toFixed(2)} > ${da.rpm.toFixed(2)} rpm`);
  near(da.duty, 1.0, 1e-9, 'N=4,K=4 占空比 100%');
  near(db.duty, 0.5, 1e-9, 'N=2,K=4 占空比 50%');
  // 不变量：每转舂击次数 = 拨板总数；单位时间总舂击数 = nCams·ω/2π
  near(da.fImpact / db.fImpact, (da.nCams * da.wSteady) / (db.nCams * db.wSteady), 1e-6,
    '总舂击率 ∝ 拨板数 × 转速');
}

console.log('\n【5】卡滞：射流动量上限低于峰值负载');
{
  const small = new WaterPestleSim({ gate: 4, H: 0.3, N: 4, K: 4 });
  const ds = small.derive();
  ok(ds.status === 'jam' || ds.wSteady < 0.2, '极小流量下判定为卡滞/极慢', `status=${ds.status}, ω=${ds.wSteady.toFixed(4)}`);
  const big = new WaterPestleSim({ gate: 100, H: 3.0, N: 4, K: 4 });
  ok(big.derive().status === 'ok', '大流量大水头下判定为正常');
}

console.log('\n【6】流量 → 转速 单调性');
{
  let prev = -1, mono = true;
  for (let g = 0; g <= 100; g += 5) {
    const s = new WaterPestleSim({ gate: g, H: 1.2, N: 4, K: 4 });
    const w = s.derive().wSteady;
    if (w < prev - 1e-9) mono = false;
    prev = w;
  }
  ok(mono, '转速随闸板开度单调不减');
}

console.log('\n【7】石杵运动：抬起高度与落体');
{
  const sim = new WaterPestleSim({ gate: 70, H: 1.5 });
  const d = sim.derive();
  for (let i = 0; i < 60 * 120; i++) sim.step(1 / 120);
  let maxH = 0;
  for (let i = 0; i < 20 * 120; i++) {
    sim.step(1 / 120);
    for (const p of sim.pestles) maxH = Math.max(maxH, p.height);
  }
  ok(maxH > 0.05, '石杵确有抬起', `max h = ${maxH.toFixed(3)} m`);
  ok(maxH <= d.hHead + 1e-6, '抬起高度不超过理论值', `${maxH.toFixed(3)} ≤ ${d.hHead.toFixed(3)}`);
  // 每次撞击后高度归零
  const st = sim.pestles.map((p) => p.state);
  ok(st.every((s) => ['idle', 'press', 'fall'].includes(s)), '状态机合法');
}

console.log('\n【8】产量对照');
{
  const sim = new WaterPestleSim();
  const d = sim.derive();
  console.log(`    理论日产 ≈ ${d.kgPerDay.toFixed(0)} kg/日`);
  console.log(`    地方志所记 ≈ 20–40 kg/日`);
  ok(d.kgPerDay > 100, '理论值远高于地方志实绩（差距即教学点）');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
