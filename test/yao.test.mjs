/** 窑（陶埏）仿真自检：node test/yao.test.mjs */
import {
  YaoSim, temperatureFactor, glazeSwatch, colorDistance,
} from '../src/artifacts/yao/sim.js';
import {
  CONST, READOUTS, CHAIN, PASSAGE, PARTS, PARAM_DEFS, QUESTIONS, META, SOURCES,
} from '../src/artifacts/yao/data.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(4)} vs ${b.toFixed(4)})`);
const sum = (c) => c.r + c.g + c.b;

console.log('\n【1】默认参数与数据契约');
{
  const s = new YaoSim();
  const d = s.derive();
  console.log(`    最高 ${d.peakT.toFixed(0)}°C | 升温 ${d.heatRate.toFixed(0)}°C/h | 周期 ${d.cycleHours.toFixed(1)}h | 成品率 ${(d.yieldRate * 100).toFixed(1)}%`);
  console.log(`    日出窑 ${d.piecesPerDay.toFixed(0)} 件 | 月出窑 ${d.piecesPerMonth.toFixed(0)} 件 | 每窑柴 ${d.fuelPerCycle.toFixed(0)} kg | 瓶颈 ${d.bottleneck}`);
  for (const r of READOUTS) ok(Number.isFinite(d[r.id]), `读数 ${r.id} 有有限值`, String(d[r.id]));
  ok(d.status === 'ok', '默认状态正常', d.status);
  ok(d.bottleneck === 2, '默认瓶颈在窑（周转）', String(d.bottleneck));
  ok(d.yieldRate > 0.85 && d.yieldRate < 0.95, '默认成品率合理', d.yieldRate.toFixed(4));
  ok(d.piecesPerDay > 100 && d.piecesPerDay < 130, '默认日产量合理', d.piecesPerDay.toFixed(1));
  ok(CHAIN.length === 5 && CHAIN.join('') === '土坯窑火瓷', 'CHAIN 五环：土坯窑火瓷');
  ok(Array.isArray(PARTS) && PARTS.length === 8, 'PARTS 八项');
  ok(PARTS.every((p) => p.id && p.name && p.role && p.basis && p.highlight), 'PARTS 字段齐全');
  ok(PASSAGE.length >= 8 && PASSAGE.every((p) => p.text && p.note && p.ev), 'PASSAGE 均带 note 与 ev');
  ok(PASSAGE.every((p) => ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), 'PASSAGE 证据等级合法');
  ok(PASSAGE.some((p) => /火候少一两/.test(p.text)), '原文含砖「火候少一两」');
  ok(PASSAGE.some((p) => /火以十二时辰为足/.test(p.text)), '原文含白瓷「火以十二时辰为足」');
  ok(PASSAGE.some((p) => /鹿、象/.test(p.text)), '原文含窑变「鹿、象」传闻');
  ok(QUESTIONS.length >= 5 && QUESTIONS.every((q) => q.q && q.a && q.why), '思考题 ≥5 且带 a/why');
  ok(PARAM_DEFS.some((p) => p.toggle), '至少一个 toggle 开关');
  ok(PARAM_DEFS.some((p) => p.id === 'atmosphere' && p.toggle), '有气氛 toggle');
  ok(PARAM_DEFS.find((p) => p.id === 'targetT').def === CONST.target.defaultT, '默认目标温度与 CONST 一致');
  ok(META.image.src === 'assets/yao-tiangong.jpg', 'META.image.src 正确');
  ok(META.image.caption === '《天工开物》陶埏·画坯图', '插图 caption 正确');
  ok(/书格 shuge\.org/.test(META.image.credit) && /CC BY 4\.0/.test(META.image.credit), '插图 credit 合规');
  ok(/画坯/.test(META.image.note) && /窑/.test(META.image.note), '读图提示说明画坯与窑的关系');
  ok(SOURCES.length >= 6 && SOURCES.every((s) => s.cite && s.url), 'SOURCES 齐全');
}

console.log('\n【2】温度窗口：过低不生，过高过火，非单调');
{
  ok(temperatureFactor(800) === 0, '800°C 以下温度窗口为 0');
  ok(temperatureFactor(1480) === 0, '1480°C 以上温度窗口为 0');
  near(temperatureFactor(1280), 1, 1e-12, '最佳窗口 1280°C 为 1');
  ok(temperatureFactor(1100) < temperatureFactor(1280), '1100°C 窗口低于 1280°C');
  ok(temperatureFactor(1400) < temperatureFactor(1280), '1400°C 窗口低于 1280°C');

  const low = new YaoSim({ targetT: 1100, fuel: 100, air: 100 });
  const mid = new YaoSim({ targetT: 1280, fuel: 100, air: 100 });
  const high = new YaoSim({ targetT: 1400, fuel: 100, air: 100 });
  const dl = low.derive(), dm = mid.derive(), dh = high.derive();
  console.log(`    1100°C ${(dl.yieldRate * 100).toFixed(1)}% | 1280°C ${(dm.yieldRate * 100).toFixed(1)}% | 1400°C ${(dh.yieldRate * 100).toFixed(1)}%`);
  ok(dm.yieldRate > dl.yieldRate, '中间温度成品率高于 1100°C');
  ok(dm.yieldRate > dh.yieldRate, '中间温度成品率高于 1400°C');
  ok(dl.status === 'underfire', '1100°C 判为生烧', dl.status);
  ok(dh.status === 'overfire', '1400°C 判为过火', dh.status);
  ok(dl.bottleneck === 3 && dh.bottleneck === 3, '生烧/过火瓶颈在火');

  let best = { T: 0, y: 0 };
  for (let T = 1000; T <= 1450; T += 5) {
    const y = new YaoSim({ targetT: T, fuel: 100, air: 100 }).derive().yieldRate;
    if (y > best.y) best = { T, y };
  }
  console.log(`    数值扫描峰值 ${best.T}°C / ${(best.y * 100).toFixed(1)}%`);
  ok(Math.abs(best.T - 1280) <= 5, '数值扫描峰值落在 1280°C 附近', `${best.T}°C`);
}

console.log('\n【3】气氛 → 釉色映射与窑变');
{
  const red = glazeSwatch(1280, true);
  const ox = glazeSwatch(1280, false);
  console.log(`    还原 (${red.r.toFixed(2)}, ${red.g.toFixed(2)}, ${red.b.toFixed(2)}) | 氧化 (${ox.r.toFixed(2)}, ${ox.g.toFixed(2)}, ${ox.b.toFixed(2)})`);
  ok(red.g > red.r && red.g > red.b, '还原焰釉色偏青绿');
  ok(ox.r > ox.g && ox.g > ox.b, '氧化焰釉色偏米白/暖');
  const shift = colorDistance(red, ox);
  ok(shift > 0.4, '两种气氛的釉色色差明显', shift.toFixed(3));
  ok(sum(glazeSwatch(1450, true)) < sum(glazeSwatch(1280, true)), '过火后釉色变暗（还原）');
  ok(sum(glazeSwatch(1450, false)) < sum(glazeSwatch(1280, false)), '过火后釉色变暗（氧化）');
  ok(colorDistance(glazeSwatch(400, true), glazeSwatch(400, false)) < 1e-9, '400°C 时尚未熔釉，两气氛同色');

  const a = new YaoSim({ atmosphere: 1 }).derive();
  const b = new YaoSim({ atmosphere: 0 }).derive();
  ok(a.glazeShift > 0.4 && b.glazeShift > 0.4, '局部釉色色差读数 > 0.4', a.glazeShift.toFixed(3));
  ok(a.atmoLabel === '还原焰' && b.atmoLabel === '氧化焰', '气氛标签正确');
  ok(a.peakGlazeColor.g > a.peakGlazeColor.r && b.peakGlazeColor.r > b.peakGlazeColor.b, '两气氛发色方向正确');
  const s = new YaoSim();
  s.set('atmosphere', 0);
  ok(s.derive().atmoLabel === '氧化焰', 'set 气氛后切换为氧化焰');
}

console.log('\n【4】一窑周期、产量、燃料与单位换算');
{
  const s = new YaoSim();
  const d = s.derive();
  near(d.batchesPerDay, 24 / d.cycleHours, 1e-12, '日烧窑数 = 24 / 一窑周期');
  near(d.piecesPerDay, d.chargePerCycle * d.yieldRate * d.batchesPerDay, 1e-9, '日出窑 = 装器 × 成品率 × 日烧窑数');
  near(d.piecesPerMonth, d.piecesPerDay * 30, 1e-9, '月出窑 = 日出窑 × 30');
  near(d.heatUpH, (d.peakT - CONST.ambientT) / d.heatRate, 1e-9, '升温时间 = 温升 / 升温速率');
  near(d.cycleHours, d.heatUpH + d.soakHours + d.coolH, 1e-9, '一窑周期 = 升温 + 保温 + 冷却');
  near(d.fuelPerCycle, CONST.fuel.kgPerHour * (s.p.fuel / 100) * (d.heatUpH + d.soakHours), 1e-9, '每窑燃料 = 每小时耗柴 × 燃料 × 烧火时间');
  near(d.fuelPerDay, d.fuelPerCycle * d.batchesPerDay, 1e-9, '日耗燃料 = 每窑燃料 × 日烧窑数');
  near(d.visualPeriod, d.cycleHours / CONST.visual.hoursPerSecond, 1e-9, '演示周期 = 窑时 / (窑时/秒)');
  near(d.crackLoss, 1 - d.crackFactor, 1e-12, '急火损失 = 1 − 急火系数');
  ok(CONST.shichenHours === 2 && CONST.shichenHours * 12 === 24, '一时辰 = 2 h，十二时辰 = 24 h');
  console.log(`    12 时辰 = ${CONST.shichenHours * 12} h；默认一窑 ${d.cycleHours.toFixed(1)} h`);

  const s3 = new YaoSim({ soak: 3 }).derive();
  const s8 = new YaoSim({ soak: 8 }).derive();
  ok(s8.cycleHours > s3.cycleHours, '保温越久，一窑周期越长');
  ok(s8.batchesPerDay < s3.batchesPerDay, '保温越久，日烧窑数越少');
  ok(s8.fuelPerCycle > s3.fuelPerCycle, '保温越久，每窑耗柴越多');
  ok(s8.yieldRate > s3.yieldRate, '保温越久，成品率继续上升（饱和前）');
  ok(s8.piecesPerDay < s3.piecesPerDay, '保温过久，日产量反而下降（周期拖长）');
}

console.log('\n【5】器壁厚度：装得少、冷得慢、急火易裂');
{
  const d8 = new YaoSim({ thick: 8 }).derive();
  const d20 = new YaoSim({ thick: 20 }).derive();
  ok(d20.chargePerCycle < d8.chargePerCycle, '厚器每窑装得更少', `${d20.chargePerCycle} < ${d8.chargePerCycle}`);
  ok(d20.cycleHours > d8.cycleHours, '厚器一窑周期更长', `${d20.cycleHours.toFixed(1)} > ${d8.cycleHours.toFixed(1)}`);
  ok(d20.crackFactor === 1, '厚器用默认慢火不裂');
  near(d20.safeRate, CONST.heat.safeRateBase * CONST.heat.safeThickRef / 20, 1e-9, '安全升温速率 = 500 × (8/厚度)');

  const fast = new YaoSim({ thick: 20, fuel: 100, air: 100 }).derive();
  console.log(`    厚 20 mm + 满火：升温 ${fast.heatRate.toFixed(0)}°C/h > 安全 ${fast.safeRate.toFixed(0)}°C/h，急火系数 ${(fast.crackFactor * 100).toFixed(0)}%`);
  ok(fast.crackFactor < 1, '厚器 + 急火，急火系数下降');
  ok(fast.status === 'crack' && fast.bottleneck === 1, '急火瓶颈落在坯', `${fast.status}/${fast.bottleneck}`);
  ok(fast.yieldRate < d20.yieldRate, '急火使成品率下降');
}

console.log('\n【6】燃料与风量：两个乘在一起的输入');
{
  const d0 = new YaoSim({ fuel: 0 }).derive();
  ok(d0.status === 'stalled', '燃料 0 判为烧不起来', d0.status);
  ok(d0.yieldRate === 0 && d0.piecesPerDay === 0, '燃料 0 不出成品');
  const dNoAir = new YaoSim({ air: 0 }).derive();
  ok(dNoAir.status === 'stalled', '风量 0 判为烧不起来', dNoAir.status);
  const lowAir = new YaoSim({ air: 20 }).derive();
  const hiAir = new YaoSim({ air: 70 }).derive();
  console.log(`    风 20%：Tcap ${lowAir.Tcap.toFixed(0)}°C / 速率 ${lowAir.heatRate.toFixed(0)} / 成品率 ${(lowAir.yieldRate * 100).toFixed(1)}%`);
  ok(lowAir.Tcap < hiAir.Tcap, '风量小，最高可达温度低');
  ok(lowAir.heatRate < hiAir.heatRate, '风量小，升温速率低');
  ok(lowAir.yieldRate < hiAir.yieldRate, '风量小，成品率低');
  ok(lowAir.status === 'lowfire' && lowAir.bottleneck === 3, '风量不足判为火候不够');
  const reach = new YaoSim({ targetT: 1400 }).derive();
  ok(reach.status === 'lowfire', '默认燃料/风量烧不到 1400°C，先判火候不够', reach.status);
}

console.log('\n【7】步进、预热、暂停与相位');
{
  const s = new YaoSim();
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

  const n = new YaoSim();
  n.spinUp(60);
  const nd = n.derive();
  ok(n.time >= 59.9, '预热推进时间', n.time.toFixed(2));
  ok(nd.phaseName === 'soak', '预热 60 秒后落在保温段', nd.phaseName);
  ok(Math.abs(nd.kilnTemp - nd.peakT) < 1e-6, '预热后窑温到达峰值', `${nd.kilnTemp.toFixed(1)}°C`);
  ok(n.theta >= 0 && n.theta < Math.PI * 2, 'theta 保持在 [0, 2π)');

  const m = new YaoSim();
  m.step(200);
  ok(m.batchCount >= 1, '步进一个演示周期后会跨过一窑', String(m.batchCount));
  ok(m.theta >= 0 && m.theta < Math.PI * 2, '跨窑后 theta 仍在 [0, 2π)');
}

console.log('\n【8】几何与模型常量自洽');
{
  const L = CONST.layout;
  const K = L.kiln;
  ok(L.shelves.every((s) => s.r < K.r), '每层架盘都在窑壁内');
  ok(L.shelves.every((s) => s.y < K.wallH + K.domeH), '每层架盘都在窑顶之下');
  ok(L.wares.every((w) => Math.hypot(w.x - K.x, w.z - K.z) < K.r), '每件坯都在窑内');
  ok(L.flue.y > K.wallH + K.domeH, '烟囱在窑顶之上');
  ok(L.wheel.headY < 1, '陶车高度合理');
  ok(CONST.target.floorT < CONST.target.optT && CONST.target.optT < CONST.target.overT, '温度窗口端点有序');
  near(CONST.kiln.capacity * Math.pow(CONST.kiln.refThick / 8, CONST.kiln.chargeExponent), CONST.kiln.capacity, 1e-9, '8 mm 基准装器数 = 容量');
  ok(CONST.fuel.kgPerHour > 0 && CONST.visual.hoursPerSecond > 0, '燃料与演示常数合理');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
