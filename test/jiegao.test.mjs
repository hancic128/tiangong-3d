/** 桔槔仿真自检：node test/jiegao.test.mjs */
import { JiegaoSim } from '../src/artifacts/jiegao/sim.js';
import {
  CONST, READOUTS, PARAM_DEFS, CHAIN, PASSAGE, PARTS, QUESTIONS, META, HISTORICAL,
} from '../src/artifacts/jiegao/data.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(4)} vs ${b.toFixed(4)})`);
const TAU = Math.PI * 2;

const G = CONST.g;
const base = new JiegaoSim();
const WEmpty = CONST.bucketMass * G;
const WWater = CONST.rhoWater * base.p.V / 1000 * G;
const WFull = WEmpty + WWater;

console.log('\n【1】默认参数与全部读数');
{
  const s = new JiegaoSim();
  const d = s.derive();
  console.log(`    提水 ${d.qLiftH.toFixed(1)} m³/h | 日灌 ${d.muPerDay.toFixed(2)} 亩 | 频率 ${d.fActual.toFixed(1)}/${d.fMax.toFixed(1)} 次/分`);
  console.log(`    提水用力 ${d.handForceUp.toFixed(0)} N | 放桶用力 ${d.handForceDown.toFixed(0)} N | 每斗人做功 ${d.workPerCycle.toFixed(0)} J`);
  for (const r of READOUTS) {
    ok(Number.isFinite(d[r.id]), `读数 ${r.id} 有值`, String(d[r.id]));
  }
  ok(d.status === 'ok', '默认工况状态正常');
  ok(d.bottleneck === -1, '默认没有瓶颈节点');
  near(d.handForceUp + d.stoneAssist, WFull, 1e-6, '提水用力 + 石替你出力 = 满桶重量');
  near(d.workPerCycle, d.waterWork, 1e-6, '默认配重下每斗人做功 = 提水功（功守恒）');
  near(d.handStroke, s.p.H, 1e-9, '手拉行程 = 桶提升高度');
  near(d.stoneStroke, s.p.H * s.p.Ls / s.p.Lb, 1e-9, '石行程 = 提升高度 × 石臂/提水臂');
  near(d.qLiftH, (s.p.V / 1000) * s.p.f * 60, 1e-6, '日提水量换算：L→m³、次/分→h');
  near(d.muPerDay, d.qLiftH * s.p.workHours / (CONST.muM2 * s.p.depth / 100), 1e-9,
    '日灌田 = 提水量 × 日作时数 ÷ (亩面积 × 水层)');
  ok(d.powerUsed <= s.p.personPower + 1e-9, '实耗功率不超过一人持续功率');
  ok(d.amplitude > 0 && d.amplitude < Math.PI / 2, '横杆摆幅在合理范围', d.amplitude.toFixed(3));
  ok(d.wellX < s.p.Lb && d.wellX > 0, '井位在支点与桶臂端之间', d.wellX.toFixed(2));
}

console.log('\n【2】力矩平衡 F1·L1 + F2·L2 = F3·L3');
{
  const s = new JiegaoSim();
  const d = s.derive();
  near(d.stoneTorque, s.p.mStone * G * s.p.Ls, 1e-9, '石力矩 = m石·g·L石');
  near(d.loadTorque, WFull * s.p.Lb, 1e-9, '满桶力矩 = W满桶·L桶');
  near(d.handForceUp * s.p.Lb + d.stoneTorque, d.loadTorque, 1e-6,
    'F提·L桶 + m石·g·L石 = W满桶·L桶');
  near(d.handForceDown * s.p.Lb + WEmpty * s.p.Lb, d.stoneTorque, 1e-6,
    'F放·L桶 + W空桶·L桶 = m石·g·L石');

  const no = new JiegaoSim({ counterweight: 0 }).derive();
  near(no.stoneTorque, 0, 1e-12, '关掉配重后石力矩为 0');
  near(no.handForceUp * s.p.Lb, no.loadTorque, 1e-6, '无配重时人独自承担满桶力矩');
}

console.log('\n【3】配重开关：石头替人出力');
{
  const on = new JiegaoSim({ counterweight: 1 }).derive();
  const off = new JiegaoSim({ counterweight: 0 }).derive();
  ok(off.handForceUp > on.handForceUp * 2, '无配重时提水用力显著上升',
    `${on.handForceUp.toFixed(0)} → ${off.handForceUp.toFixed(0)} N`);
  near(off.handForceUp, WFull, 1e-6, '无配重时提水用力 = 满桶重量');
  near(off.handForceDown, 0, 1e-9, '无配重时放桶不用向下压（重力自己落桶）');
  ok(off.fMax < on.fMax, '无配重时人力上限频率下降', `${on.fMax.toFixed(2)} → ${off.fMax.toFixed(2)}`);
  ok(off.fActual < on.fActual, '同样的目标频率下，无配重实际提得更少', `${on.fActual.toFixed(2)} → ${off.fActual.toFixed(2)}`);
  ok(off.status === 'nobalance', '状态提示无配重');
  ok(off.bottleneck === 0, '瓶颈指向「石」');
  ok(off.workPerCycle > off.waterWork, '无配重每斗人做功大于纯提水功（多提一次空桶）');
  near(off.workPerCycle - off.waterWork, WEmpty * off.handStroke, 1e-6,
    '多做的功恰好是空桶重量 × 提升高度');
}

console.log('\n【4】省力不省功：配重只改提/放之间的分配');
{
  const defaultD = new JiegaoSim().derive();
  ok(defaultD.handForceUp < WFull, '默认配重下人用力小于满桶重量（省力）');
  // 配重等效力处于 [空桶重, 满桶重] 区间时，提 + 放两行程的人功恒等于提水功。
  for (const m of [14, 20, 30, 40, 47]) {
    const s = new JiegaoSim({ mStone: m });
    const d = s.derive();
    near(d.handForceUp + d.handForceDown, WFull - WEmpty, 1e-6, `m石=${m} kg：两行程用力之和 = 水重`);
    near(d.workPerCycle, d.waterWork, 1e-6, `m石=${m} kg：每斗人做功 = ρgVH`);
  }
  // 配重过轻、过重或没有配重时，人做的功只会更多，不会更少。
  for (const m of [0, 5, 60, 90, 120]) {
    const d = new JiegaoSim({ mStone: m }).derive();
    ok(d.workPerCycle >= d.waterWork - 1e-9, `m石=${m} kg：每斗人做功 ≥ 提水功`,
      `${d.workPerCycle.toFixed(1)} ≥ ${d.waterWork.toFixed(1)}`);
  }
  const heavy = new JiegaoSim({ mStone: 60 }).derive();
  ok(heavy.handForceUp === 0, '石过重时提水不用人向上用力');
  ok(heavy.handForceDown > defaultD.handForceDown, '但放桶要向下拉更多');
  near(heavy.workPerCycle, WFull * heavy.handStroke, 1e-6, '石过重时人做功 = 满桶重量 × 提升高度');
}

console.log('\n【5】力臂比：石臂越长越省力，但放桶越费力');
{
  const a = new JiegaoSim({ Ls: 1.0 });
  const b = new JiegaoSim({ Ls: 1.5 });
  const da = a.derive(), db = b.derive();
  near(db.stoneTorque, da.stoneTorque * 1.5, 1e-6, '石臂 ×1.5 → 石力矩 ×1.5');
  ok(db.handForceUp < da.handForceUp, '石臂加长 → 提水用力下降',
    `${da.handForceUp.toFixed(1)} → ${db.handForceUp.toFixed(1)} N`);
  ok(db.handForceDown > da.handForceDown, '但放桶用力上升',
    `${da.handForceDown.toFixed(1)} → ${db.handForceDown.toFixed(1)} N`);
  near(db.workPerCycle, da.workPerCycle, 1e-6, '同一斗的总人功不变（省力不省功）');
  near(db.handForceUp * b.p.Lb + db.stoneTorque, db.loadTorque, 1e-6, '新力臂仍满足力矩平衡');

  const c = new JiegaoSim({ Lb: 4.0 });
  const dc = c.derive();
  near(dc.loadTorque, da.loadTorque * 4 / 3, 1e-6, '提水臂 ×4/3 → 满桶力矩 ×4/3');
  near(dc.handForceUp * c.p.Lb + dc.stoneTorque, dc.loadTorque, 1e-6, '提水臂加长后仍满足力矩平衡');
}

console.log('\n【6】频率：目标 vs 人力功率上限');
{
  const sLow = new JiegaoSim({ f: 5 });
  const sHigh = new JiegaoSim({ f: 20 });
  const dLow = sLow.derive(), dHigh = sHigh.derive();
  near(dLow.fActual, 5, 1e-9, '目标 5 次/分时实际频率 = 5');
  near(dHigh.fActual, dHigh.fMax, 1e-9, '目标 20 次/分时被压到人力上限');
  ok(dHigh.fActual < 20, '实际频率没有跟着目标涨', dHigh.fActual.toFixed(2));
  ok(dHigh.status === 'limited' && dHigh.bottleneck === 3, '状态提示功率受限，瓶颈在「水」');
  near(dHigh.qLiftH, sHigh.p.personPower / (CONST.rhoWater * G * sHigh.p.H) * 3600, 1e-6,
    '功率受限时 Q = P/(ρgH)');
  near(dHigh.muPerDay, sLow.derive().muPerDay * dHigh.fActual / dLow.fActual, 1e-6,
    '日灌田随实际频率成正比');
}

console.log('\n【7】桶容量、提升高度 → 日灌田');
{
  const baseD = new JiegaoSim().derive();
  const big = new JiegaoSim({ V: 24 }).derive();
  ok(big.fActual < baseD.fActual, '桶容量翻倍 → 实际频率下降',
    `${baseD.fActual.toFixed(2)} → ${big.fActual.toFixed(2)}`);
  ok(big.qLiftH < baseD.qLiftH * 1.2, '桶容量翻倍，提水量不会翻倍',
    `${baseD.qLiftH.toFixed(2)} → ${big.qLiftH.toFixed(2)} m³/h`);
  near(big.powerUsed, 75, 1e-6, '大桶工况用满 75 W 人力上限');
  ok(big.status === 'limited', '大桶工况被判为功率受限');

  const deep = new JiegaoSim({ H: 3.0 }).derive();
  near(deep.waterWork, WWater * 3.0, 1e-6, '提升高度 3 m → 每斗提水功 ×1.5');
  ok(deep.fActual < baseD.fActual, '井加深 → 实际频率下降');
  ok(deep.muPerDay < baseD.muPerDay, '井加深 → 日灌田下降');
  near(deep.waterWork, deep.workPerCycle, 1e-6, '井加深后仍是每斗人做功 = 提水功');
  ok(deep.amplitude > baseD.amplitude, '井加深 → 横杆摆幅加大');
}

console.log('\n【8】田亩覆盖与「灌」瓶颈');
{
  const d = new JiegaoSim({ area: 5 }).derive();
  ok(d.coverage < 1, '待灌田亩超过供水量', (d.coverage * 100).toFixed(0) + '%');
  ok(d.status === 'field' && d.bottleneck === 4, '状态提示「灌」是瓶颈');
  const okD = new JiegaoSim({ area: 1.5 }).derive();
  ok(okD.coverage > 1 && okD.status === 'ok', '田亩缩小后覆盖达标');
  near(1 * CONST.muM2 * 0.05, 33.3335, 0.001, '一亩 5 cm 水层 ≈ 33.3 m³');
  const need = 100 * CONST.muM2 * 0.05; // 百亩日需
  ok(need > 3300 && need < 3400, '百亩 5 cm 水层 ≈ 3333 m³/日');
}

console.log('\n【9】动力学、相位与接口');
{
  const s = new JiegaoSim();
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts() 返回 []');
  const t0 = s.time, th0 = s.theta;
  s.step(1 / 60);
  ok(s.time > t0, 'step 推进 time');
  ok(Math.abs(s.theta - th0) > 0, 'step 推进 theta');
  ok(s.theta >= 0 && s.theta < TAU, 'theta 归一化到 [0,2π)');
  ok(s.omega > 0, 'omega 跟上目标频率');
  const tScale = s.timeScale;
  s.spinUp(5);
  near(s.timeScale, tScale, 1e-12, 'spinUp 恢复 timeScale');
  const d = s.derive();
  ok(Number.isFinite(d.amplitude) && Number.isFinite(d.wellX), '几何量有限');
  near(s.omega, TAU * d.fActual / 60, 0.02, 'spinUp 后 omega ≈ 2πf/60');
  const before = s.time;
  s.paused = true;
  s.step(0.1);
  near(s.time, before, 1e-12, 'paused 时 step 不推进');
  s.paused = false;
  s.timeScale = 2;
  s.step(0.1);
  near(s.time, before + 0.2, 1e-9, 'timeScale 缩放 dt');
}

console.log('\n【10】几何约束：杆长不够时应报警');
{
  const bad = new JiegaoSim({ Lb: 1.5, H: 3.5 });
  const d = bad.derive();
  ok(d.leverValid === false, '行程/2Lb 超过 1 时判定力臂不足');
  ok(d.status === 'lever' && d.bottleneck === 1, '瓶颈指向「杆」');
  const good = new JiegaoSim({ Lb: 2.0, H: 3.5 }).derive();
  ok(good.leverValid === true, '界面允许的最大组合仍然有效');
}

console.log('\n【11】数据契约与史料边界');
{
  ok(META.image.src === '', 'META.image.src 为空（不放版权不明插图）');
  ok(/桔槔/.test(META.image.note) && /未放原图/.test(META.image.note), 'META.image.note 说明无图');
  ok(PASSAGE.length >= 1, '原文按段提供');
  ok(PASSAGE.every((p) => p.note && p.ev), '每条 PASSAGE 都有 note 与 ev');
  ok(PASSAGE.some((p) => p.text.includes('用桔槔、辘轳，功劳又甚细已。')), '原文含桔槔、辘轳原句');
  ok(PARTS.every((p) => p.id && p.name && p.basis && p.role && p.tech && p.highlight), '部件字段完整');
  ok(PARTS.every((p) => ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), '部件证据等级合法');
  ok(QUESTIONS.length >= 5, '思考题至少 5 道');
  ok(QUESTIONS.every((q) => q.q && q.a && q.why), '思考题都有 a 与 why');
  ok(CHAIN.length === 5 && CHAIN.join('') === '石杆桶水灌', 'CHAIN = 石、杆、桶、水、灌');
  ok(PARAM_DEFS.some((p) => p.toggle), '至少一个 toggle 开关');
  ok(PARAM_DEFS.every((p) => p.id in new JiegaoSim().p), '每个滑杆都有默认值');
  ok(HISTORICAL.some((h) => /桔槔/.test(h.label) && h.ev === 'A'), '史料表保留 A 级桔槔原文');
  ok(HISTORICAL.some((h) => h.ev === 'E'), '史料表把复原数字标成 E');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
