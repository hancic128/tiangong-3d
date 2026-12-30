/** 燔石（石灰窑）仿真自检：node test/fanshi.test.mjs */
import {
  FanshiSim, temperatureWindow, calcExtent, limeSwatch, colorDistance,
} from '../src/artifacts/fanshi/sim.js';
import {
  CONST, READOUTS, CHAIN, PASSAGE, PARTS, PARAM_DEFS, QUESTIONS, META, SOURCES,
} from '../src/artifacts/fanshi/data.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(4)} vs ${b.toFixed(4)})`);
const fracSum = (d) => d.decompRate + d.underRate + d.overLoss;

console.log('\n【1】默认参数与数据契约');
{
  const s = new FanshiSim();
  const d = s.derive();
  console.log(`    窑温 ${d.peakT.toFixed(0)}°C | 窗口 ${d.tempWindow.toFixed(2)} | 完全度 ${(d.kinetic * 100).toFixed(1)}% | 分解率 ${(d.decompRate * 100).toFixed(1)}%`);
  console.log(`    出灰 ${d.limeOut.toFixed(0)} kg | 煤耗 ${d.fuelPerCycle.toFixed(0)} kg | 周期 ${d.cycleHours.toFixed(1)} h | 日出灰 ${d.limePerDay.toFixed(0)} kg`);
  for (const r of READOUTS) ok(Number.isFinite(d[r.id]), `读数 ${r.id} 有有限值`, String(d[r.id]));
  ok(d.status === 'ok', '默认状态正常', d.status);
  ok(d.bottleneck === 1, '默认瓶颈在窑的周转', String(d.bottleneck));
  ok(d.decompRate > 0.9 && d.decompRate < 0.95, '默认可用分解率合理', d.decompRate.toFixed(4));
  ok(d.peakT > 1000 && d.peakT < 1020, '默认煅烧温度落在窗口', d.peakT.toFixed(1));
  ok(d.limeOut > 250 && d.limeOut < 275, '默认出灰量合理', d.limeOut.toFixed(1));
  ok(d.cycleHours > 25 && d.cycleHours < 27, '默认一窑周期合理', d.cycleHours.toFixed(2));
  ok(CHAIN.length === 4 && CHAIN.join('') === '石窑火灰', 'CHAIN 四环：石窑火灰');
  ok(Array.isArray(PARTS) && PARTS.length === 9, 'PARTS 九项');
  ok(PARTS.every((p) => p.id && p.name && p.role && p.basis && p.highlight), 'PARTS 字段齐全');
  ok(PASSAGE.length >= 12 && PASSAGE.every((p) => p.text && p.note && p.ev), 'PASSAGE 均带 note 与 ev');
  ok(PASSAGE.every((p) => ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), 'PASSAGE 证据等级合法');
  ok(PASSAGE.some((p) => /煤炭居十九/.test(p.text)), '原文含石灰「煤炭居十九」');
  ok(PASSAGE.some((p) => /每煤饼一层/.test(p.text)), '原文含石灰「每煤饼一层」');
  ok(PASSAGE.some((p) => /火力到后，烧酥石性/.test(p.text)), '原文含「火力到后，烧酥石性」');
  ok(PASSAGE.some((p) => /急用者以水沃之/.test(p.text)), '原文含「急用者以水沃之」');
  ok(PASSAGE.some((p) => /毒气灼人/.test(p.text)), '原文含煤炭「毒气灼人」');
  ok(PASSAGE.some((p) => /得硫一斤/.test(p.text)), '原文含硫磺「得硫一斤」');
  ok(PASSAGE.some((p) => /上风十余丈外/.test(p.text)), '原文含砒石「上风十余丈外」');
  ok(PASSAGE.some((p) => /原石五百斤，成皂矾二百斤/.test(p.text)), '原文含皂矾收率');
  ok(QUESTIONS.length >= 5 && QUESTIONS.every((q) => q.q && q.a && q.why), '思考题 ≥5 且带 a/why');
  ok(PARAM_DEFS.some((p) => p.id === 'fire' && p.toggle), '有起火/停火 toggle');
  ok(PARAM_DEFS.some((p) => p.id === 'slake' && p.toggle), '有淋水消化 toggle');
  ok(META.image.src === 'assets/fanshi-tiangong.png', 'META.image.src 正确');
  ok(META.image.caption === '《天工开物》燔石·煤图', '插图 caption 正确');
  ok(META.image.credit === '原版木刻插图（公有领域），数字图像来自维基共享资源 File:Tiangong Kaiwu Coal Mining.gif', '插图 credit 与要求一致');
  ok(/煤/.test(META.image.note) && /石灰窑/.test(META.image.note), '读图提示说明煤图与石灰窑的关系');
  ok(SOURCES.length >= 8 && SOURCES.every((s) => s.cite && s.url), 'SOURCES 齐全');
}

console.log('\n【2】温度窗口：过低生烧、过高过火、非单调');
{
  ok(temperatureWindow(800) === 0, '800°C 温度窗口为 0');
  ok(temperatureWindow(1300) === 0, '1300°C 温度窗口为 0');
  near(temperatureWindow(1000), 1, 1e-12, '1000°C 窗口为 1');
  near(temperatureWindow(1050), 1, 1e-12, '1050°C 窗口为 1');
  near(temperatureWindow(1100), 1, 1e-12, '1100°C 窗口为 1');
  ok(temperatureWindow(850) < temperatureWindow(900), '800→1000 上升（850 < 900）');
  ok(temperatureWindow(900) < temperatureWindow(950), '800→1000 上升（900 < 950）');
  ok(temperatureWindow(950) < temperatureWindow(1000), '800→1000 上升（950 < 1000）');
  ok(temperatureWindow(1150) > temperatureWindow(1200), '1100→1300 下降（1150 > 1200）');
  ok(temperatureWindow(1200) > temperatureWindow(1250), '1100→1300 下降（1200 > 1250）');
  ok(temperatureWindow(1250) > temperatureWindow(1300), '1100→1300 下降（1250 > 1300）');

  ok(calcExtent(1000, 0) === 0, '煅烧 0 h 完全度为 0');
  ok(calcExtent(1000, 6) > calcExtent(1000, 1), '时间越长完全度越高');
  ok(calcExtent(1000, 6) < 1 && calcExtent(1000, 6) > 0.9, '1000°C/6h 完全度在 0–1 之间');
  ok(calcExtent(1100, 6) > calcExtent(1000, 6), '同时间下温度越高完全度越高');
  near(calcExtent(1000, 6), 1 - Math.exp(-CONST.calc.k0 *
    Math.exp(-CONST.calc.activation / (CONST.calc.R * 1273.15)) * 6), 1e-12, '完全度符合 Arrhenius 公式');

  let best = { T: 0, eta: 0 };
  for (let T = 900; T <= 1300; T += 5) {
    const eta = temperatureWindow(T) * calcExtent(T, 6);
    if (eta > best.eta) best = { T, eta };
  }
  console.log(`    6 h 扫描峰值 ${best.T}°C / ${(best.eta * 100).toFixed(1)}%`);
  ok(best.T >= 1080 && best.T <= 1130, '可用分解率峰值落在 1100°C 附近', `${best.T}°C`);
  ok(temperatureWindow(900) * calcExtent(900, 6) < best.eta, '900°C 低于峰值（生烧）');
  ok(temperatureWindow(1250) * calcExtent(1250, 6) < best.eta, '1250°C 低于峰值（过火）');
}

console.log('\n【3】燃料 × 风量：两个乘在一起的输入');
{
  const s = new FanshiSim();
  const d = s.derive();
  near(d.airFactor, (s.p.air / 100) / (s.p.air / 100 + CONST.heat.airHalf), 1e-12, '空气因子 = a/(a+0.15)');
  near(d.Tcap, CONST.ambientT + CONST.heat.tScale * (s.p.fuel / 100) * d.airFactor, 1e-9, '窑温 = 20 + 1600·燃料·空气因子');

  const lowAir = new FanshiSim({ air: 30 }).derive();
  const lowFuel = new FanshiSim({ fuel: 30 }).derive();
  console.log(`    风 30%：${lowAir.peakT.toFixed(0)}°C / 分解 ${(lowAir.decompRate * 100).toFixed(1)}% | 煤 30%：${lowFuel.peakT.toFixed(0)}°C / 分解 ${(lowFuel.decompRate * 100).toFixed(1)}%`);
  ok(lowAir.peakT < d.peakT, '风量降低，窑温降低');
  ok(lowFuel.peakT < d.peakT, '燃料降低，窑温降低');
  ok(lowAir.status === 'underfire', '风量不足判为生烧', lowAir.status);
  ok(lowFuel.status === 'underfire', '燃料不足判为生烧', lowFuel.status);

  const noFuel = new FanshiSim({ fuel: 0 }).derive();
  const noAir = new FanshiSim({ air: 0 }).derive();
  ok(noFuel.status === 'stalled', '燃料 0 判为烧不起来', noFuel.status);
  ok(noAir.status === 'stalled', '风量 0 判为烧不起来', noAir.status);
  ok(noFuel.limeOut === 0 && noAir.limeOut === 0, '烧不起来时没有灰');

  const fireOff = new FanshiSim({ fire: 0 }).derive();
  ok(fireOff.status === 'idle' && fireOff.bottleneck === 2, '停火判为 idle，瓶颈在火');
  ok(fireOff.limeOut === 0 && fireOff.batchesPerDay === 0, '停火不出灰，也不计窑次');
  ok(fireOff.combustionOn === false, '停火时 combustionOn 为 false');
}

console.log('\n【4】时间：不是越久越好');
{
  const s1 = new FanshiSim({ soak: 1 }).derive();
  const s6 = new FanshiSim({ soak: 6 }).derive();
  const s12 = new FanshiSim({ soak: 12 }).derive();
  console.log(`    1h: 分解 ${(s1.decompRate * 100).toFixed(1)}% / 日出灰 ${s1.limePerDay.toFixed(0)} kg | 6h: ${(s6.decompRate * 100).toFixed(1)}% / ${s6.limePerDay.toFixed(0)} kg | 12h: ${(s12.decompRate * 100).toFixed(1)}% / ${s12.limePerDay.toFixed(0)} kg`);
  ok(s6.kinetic > s1.kinetic && s12.kinetic > s6.kinetic, '煅烧越久，反应完全度越高');
  ok(s12.limeOut > s6.limeOut && s6.limeOut > s1.limeOut, '煅烧越久，单窑出灰越多');
  ok(s6.cycleHours > s1.cycleHours && s12.cycleHours > s6.cycleHours, '煅烧越久，一窑周期越长');
  ok(s6.fuelPerCycle > s1.fuelPerCycle && s12.fuelPerCycle > s6.fuelPerCycle, '煅烧越久，每窑煤耗越多');
  ok(s12.limePerDay < s6.limePerDay, '煅烧过久，日出灰反而下降');
  ok(s1.status === 'soakshort', '1 h 判为时间不够', s1.status);
  ok(s1.limeOut > 0 && s1.limeOut < s6.limeOut, '1 h 仍有部分出灰');
  near(s6.cycleHours, s6.heatUpH + s6.burnHours + s6.coolH, 1e-9, '一窑周期 = 升温 + 煅烧 + 冷却');
  near(s6.fuelPerCycle, CONST.fuel.kgPerHour * (s6.charge / CONST.fuel.refCharge) *
    (75 / 100) * (s6.heatUpH + s6.burnHours), 1e-9, '每窑煤耗 = 10 kg/h · 燃料 · 装石/500 · (升温+煅烧)');
}

console.log('\n【5】出灰、分解率与单位换算');
{
  const s = new FanshiSim();
  const d = s.derive();
  near(d.limeOut, d.charge * d.decompRate * CONST.lime.stoich, 1e-9, '出灰量 = 装石 × 可用分解率 × 0.56');
  near(d.co2Mass, d.charge * d.kinetic * CONST.lime.co2Stoich, 1e-9, 'CO₂ = 装石 × 反应完全度 × 0.44');
  near(d.underRate + d.decompRate + d.overLoss, 1, 1e-12, '欠火 + 可用 + 过火 = 1');
  near(d.unreactedMass + d.co2Mass + d.limeOut + d.rejectMass, d.charge, 1e-8, '质量守恒：未分解石 + CO₂ + 出灰 + 废灰 = 装石量');

  const lo = new FanshiSim({ fuel: 100, air: 40 }).derive();
  near(fracSum(lo), 1, 1e-12, '过火工况：三种去向之和 = 1');
  near(lo.limeOut + lo.rejectMass, lo.charge * lo.kinetic * CONST.lime.stoich, 1e-8, '可用灰 + 废灰 = 已分解石的 CaO 当量');
  near(lo.overLoss, lo.kinetic * (1 - lo.tempWindow), 1e-9, '过火损失 = X(1−W)');
  ok(lo.overLoss > 0.2, '40% 风量下过火损失明显', (lo.overLoss * 100).toFixed(1));

  const a = new FanshiSim({ charge: 250 }).derive();
  const b = new FanshiSim({ charge: 1000 }).derive();
  near(b.limeOut / a.limeOut, 4, 1e-9, '装石量 ×4 → 出灰量 ×4');
  near(b.fuelPerCycle / a.fuelPerCycle, 4, 1e-9, '装石量 ×4 → 每窑煤耗 ×4');
  near(b.coalPerLime, a.coalPerLime, 1e-12, '装石量不改变单位煤耗（模型设定）');
  near(b.limePerDay / a.limePerDay, 4, 1e-9, '装石量 ×4 → 日出灰 ×4');
}


console.log('\n【6】过火：为什么不能「越热越好」');
{
  const good = new FanshiSim({ fuel: 100, air: 30 }).derive();
  const over = new FanshiSim({ fuel: 100, air: 40 }).derive();
  const dead = new FanshiSim({ fuel: 100, air: 60 }).derive();
  console.log(`    30%: ${good.peakT.toFixed(0)}°C / ${(good.decompRate * 100).toFixed(1)}% | 40%: ${over.peakT.toFixed(0)}°C / ${(over.decompRate * 100).toFixed(1)}% | 60%: ${dead.peakT.toFixed(0)}°C / ${(dead.decompRate * 100).toFixed(1)}%`);
  ok(good.status === 'ok', '风 30% 正常', good.status);
  ok(over.status === 'overfire' && over.bottleneck === 1, '风 40% 判为过火，瓶颈在窑');
  ok(dead.status === 'overfire' && dead.decompRate === 0, '风 60% 到 1300°C，分解率为 0');
  ok(over.decompRate < good.decompRate, '过火使可用分解率下降');
  ok(over.overLoss > 0.2, '过火损失明显', (over.overLoss * 100).toFixed(1));

  const cGood = limeSwatch(good.kinetic, good.tempWindow, good.peakT);
  const cOver = limeSwatch(over.kinetic, over.tempWindow, over.peakT);
  console.log(`    正常灰 (${cGood.r.toFixed(2)},${cGood.g.toFixed(2)},${cGood.b.toFixed(2)}) | 过火灰 (${cOver.r.toFixed(2)},${cOver.g.toFixed(2)},${cOver.b.toFixed(2)})`);
  ok(colorDistance(cGood, cOver) > 0.15, '过火灰与正常灰颜色明显不同', colorDistance(cGood, cOver).toFixed(3));
  ok(cOver.r < cGood.r && cOver.b < cGood.b, '过火灰向褐色偏移（红/蓝分量下降）');
  const cRaw = limeSwatch(0, 0, 800);
  ok(colorDistance(cRaw, cGood) > 0.3, '生石与烧成灰颜色明显不同', colorDistance(cRaw, cGood).toFixed(3));
}

console.log('\n【7】消化放热（可选）');
{
  const dry = new FanshiSim().derive();
  const wet = new FanshiSim({ slake: 1 }).derive();
  ok(dry.slakeRise === 0, '未淋水时消化温升为 0');
  near(wet.slakeRise, CONST.slake.heatKjPerKg / (CONST.slake.cpLime + CONST.slake.cpWater * CONST.slake.waterRatio), 1e-9, '绝热温升 = 1163 / (0.75 + 4.18×2)');
  ok(Math.abs(wet.slakeRise - 127.66) < 0.1, '水/灰 2:1 时绝热温升约 127.7°C', wet.slakeRise.toFixed(2));
  near(wet.slakeFinalT, CONST.slake.startT + wet.slakeRise, 1e-9, '消化后温度 = 起始温度 + 温升');
  ok(wet.slakeHeatTotal > 0, '有水有灰时有放热量');
  ok(dry.limeOut === wet.limeOut, '淋水只改消化读数，不改煅烧出灰量');
}

console.log('\n【8】步进、预热、暂停与相位');
{
  const s = new FanshiSim();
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
  near(s.time, t1 + 2, 1e-12, 'timeScale=2 时步进 2 秒');
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts 返回空数组');

  const n = new FanshiSim();
  n.spinUp(60);
  const nd = n.derive();
  ok(n.time >= 59.9, '预热推进时间', n.time.toFixed(2));
  ok(nd.phaseName === 'soak', '预热 60 秒后落在煅烧段', nd.phaseName);
  ok(Math.abs(nd.kilnTemp - nd.peakT) < 1e-6, '预热后窑温到达峰值', `${nd.kilnTemp.toFixed(1)}°C`);
  ok(n.theta >= 0 && n.theta < Math.PI * 2, 'theta 保持在 [0, 2π)');
  near(nd.visualPeriod, nd.cycleHours / CONST.visual.hoursPerSecond, 1e-9, '演示周期 = 窑时 / (窑时/秒)');

  const m = new FanshiSim();
  m.step(300);
  ok(m.batchCount >= 1, '步进一个演示周期后会跨过一窑', String(m.batchCount));
  ok(m.theta >= 0 && m.theta < Math.PI * 2, '跨窑后 theta 仍在 [0, 2π)');
}

console.log('\n【9】几何与模型常量自洽');
{
  const L = CONST.layout;
  const K = L.kiln;
  ok(CONST.calc.floorT < CONST.calc.optLow && CONST.calc.optLow < CONST.calc.optHigh &&
    CONST.calc.optHigh < CONST.calc.overT, '温度窗口端点有序');
  ok(CONST.heat.airHalf > 0 && CONST.heat.rateBase > 0 && CONST.heat.tScale > 0, '热工常数合理');
  ok(CONST.lime.stoich > 0 && CONST.lime.stoich < 1 && CONST.lime.co2Stoich > 0 && CONST.lime.co2Stoich < 1, '换算系数在 0–1 之间');
  near(CONST.lime.stoich + CONST.lime.co2Stoich, 1, 1e-9, 'CaCO₃→CaO+CO₂ 的计量分数相加为 1');
  ok(CONST.fuel.kgPerHour > 0 && CONST.visual.hoursPerSecond > 0, '燃料与演示常数合理');
  near(L.chimney.topY, K.baseH + K.wallH + K.domeH, 1e-9, '烟囱顶 = 窑底 + 窑壁 + 穹顶');
  ok(L.charge.bottom > K.baseH, '第一层石在窑底之上');
  ok(L.charge.bottom + (L.charge.pairs - 1) * L.charge.pairGap + L.charge.coalOffset < K.baseH + K.wallH,
    '顶层煤饼在窑壁之内');
  ok(L.charge.radius < K.r, '层内摆放半径在窑壁之内');
  ok(Math.abs(K.door.z - (K.z + K.r)) < 0.12, '火口在窑正面');
  ok(Math.abs(K.draw.z - (K.z + K.r)) < 0.12, '出灰口在窑正面');
  ok(L.fire.z > K.draw.z, '火口在出灰口之前（同侧可见）');
  ok(L.lime.x > K.draw.x, '石灰堆在出灰口外侧');
  ok(L.mine.x < L.stone.x, '煤井在石料堆之外（燃料上游）');
  ok(L.vat.x > L.lime.x, '淋水缸在石灰堆外侧');
  ok(L.lime.refKg > 0, '石灰堆有基准质量');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
