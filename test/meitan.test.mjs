/** 煤炭仿真自检：node test/meitan.test.mjs */
import { MeitanSim } from '../src/artifacts/meitan/sim.js';
import {
  CONST, READOUTS, CHAIN, PASSAGE, PARTS, PARAM_DEFS, QUESTIONS, META, HISTORICAL,
  SOURCES,
} from '../src/artifacts/meitan/data.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(6)} vs ${b.toFixed(6)})`);

const at = (params = {}) => new MeitanSim(params).derive();

console.log('\n【1】默认参数与数据契约');
{
  const s = new MeitanSim();
  const d = s.derive();
  console.log(`    井深 ${d.depth} m | 排水 ${d.drainMax.toFixed(1)} m³/h（余量 ${(d.drainMargin * 100).toFixed(1)}%）| 瓦斯 ${d.ch4.toFixed(2)}%`);
  console.log(`    煤尘 ${d.dust.toFixed(1)} mg/m³ | 提升 ${d.hoistCap.toFixed(1)} t/日 | 日产煤 ${d.output.toFixed(1)} t | 日耗煤 ${d.coalUse.toFixed(0)} kg`);

  for (const r of READOUTS) ok(Number.isFinite(d[r.id]), `读数 ${r.id} 有有限值`, String(d[r.id]));
  ok(d.statusLevel === 'ok', '默认状态正常', d.statusLevel);
  ok(d.status === 'face', '默认状态为采煤面限产', d.status);
  ok(d.bottleneck === 0, '默认瓶颈在井', String(d.bottleneck));
  ok(d.output > 0, '默认有产量', String(d.output));

  ok(CHAIN.length === 4 && CHAIN.join('→') === '井→水→风→煤', 'CHAIN 四环');
  ok(Array.isArray(PARTS) && PARTS.length >= 9, 'PARTS 不少于九项', String(PARTS.length));
  ok(PARTS.every((p) => p.id && p.name && p.role && p.basis && p.tech && p.highlight), 'PARTS 字段齐全');
  ok(new Set(PARTS.map((p) => p.id)).size === PARTS.length, 'PARTS 的 id 不重复');
  ok(PASSAGE.length >= 5 && PASSAGE.every((p) => p.text && p.note && p.ev), 'PASSAGE 均带 note 与 ev');
  ok(PASSAGE.every((p) => p.ev === 'A'), '煤炭原文各句均为 A 级');
  ok(QUESTIONS.length >= 5 && QUESTIONS.every((q) => q.q && q.a && q.why), '思考题 ≥5 且带 a/why');
  ok(PARAM_DEFS.some((p) => p.toggle), '至少一个 toggle 开关');
  ok(PARAM_DEFS.find((p) => p.id === 'vent')?.toggle === true, '通风是 toggle 开关');
  ok(READOUTS.every((r) => /E/.test(r.label)), '读数标签全部标 E');
  ok(META.image.src === '', 'META.image.src 为空（不重复用燔石插图）');
  ok(META.image.note.includes('燔石'), 'META.image.note 说明原图已在燔石篇用过');
  ok(HISTORICAL.every((h) => h.ev === 'A'), '史料表全部 A 级');
  ok(SOURCES.some((s2) => /煤炭/.test(s2.cite)), '引用文献含《燔石第十一·煤炭》');

  // 原文核对（逐字）
  const src = PASSAGE.map((p) => p.text).join('');
  ok(src.includes('凡煤炭，普天皆生，以供锻炼金石之用'), '原文：煤的用途');
  ok(src.includes('煤有三种，有明煤、碎煤、末煤'), '原文：三种煤');
  ok(src.includes('明煤大块如斗许'), '原文：明煤形制');
  ok(src.includes('深至五丈许，方始得煤'), '原文：井深');
  ok(src.includes('初见煤端时，毒气灼人'), '原文：井下毒气');
  ok(src.includes('将巨竹凿去中节，尖锐其末，插入炭中，其毒烟从竹中透上'), '原文：竹管排毒');
  ok(src.includes('其上枝板，以防压崩耳'), '原文：顶板支护');
  ok(src.includes('凡煤炭取空而后，以土填实其井'), '原文：取空回填');
  ok(src.includes('土人名曰铜炭者，取出烧皂矾与硫黄'), '原文：铜炭');
  ok(src.includes('总无灰滓'), '原文：燃烧几无灰滓');
  ok(!/[「」]/.test(src), '原文正文不含现代引号');
}

console.log('\n【2】排水：井越深，能排的水越少');
{
  const d60 = at({ depth: 60 });
  const d90 = at({ depth: 90 });
  const d120 = at({ depth: 120 });
  console.log(`    60 m：${d60.drainMax.toFixed(1)} m³/h（余量 ${(d60.drainMargin * 100).toFixed(1)}%）`);
  console.log(`    90 m：${d90.drainMax.toFixed(1)} m³/h（余量 ${(d90.drainMargin * 100).toFixed(1)}%）`);
  console.log(`    120 m：${d120.drainMax.toFixed(1)} m³/h（余量 ${(d120.drainMargin * 100).toFixed(1)}%）`);
  ok(d60.drainMax > d90.drainMax && d90.drainMax > d120.drainMax, '最大排水量随井深单调下降');
  near(d120.drainMax, d60.drainMax / 2, 1e-9, '井深加倍，最大排水量减半');
  near(d60.drainPower,
    CONST.mine.rhoWater * CONST.mine.g * (d60.inflow / 3600) * 60 / CONST.drain.eta / 1000,
    1e-9, '需用排水机功率 = ρgQD/η');
  near(d60.drainMax,
    CONST.drain.eta * 40 * 1000 / (CONST.mine.rhoWater * CONST.mine.g * 60) * 3600,
    1e-9, 'Q_max = ηP/(ρgD)·3600');
  ok(d60.drainOK && !d90.drainOK && !d120.drainOK, '90 m 起排不掉了');
  ok(d90.output === 0 && d120.output === 0, '排不掉水时停产');
  ok(d90.status === 'flood' && d90.bottleneck === 1, '积水状态：告警且瓶颈在水');
  near(d60.criticalDepth, 80.73, 0.01, '临界井深约 80.7 m');
  ok(d60.criticalDepth > 60 && d60.criticalDepth < 90, '临界井深落在 60–90 m 之间');

  // 加大泵功率可以救回来
  const fix = at({ depth: 120, pump: 70 });
  ok(fix.drainOK && fix.output > 0, '井深 120 m、泵 70 kW 时恢复生产', String(fix.output));
}

console.log('\n【3】通风：瓦斯随风量下降，煤尘随风量上升');
{
  const a60 = at({ air: 60 });
  const a120 = at({ air: 120 });
  const a150 = at({ air: 150 });
  const a300 = at({ air: 300 });
  console.log(`    60 m³/min：瓦斯 ${a60.ch4.toFixed(2)}% 煤尘 ${a60.dust.toFixed(1)}｜150：${a150.ch4.toFixed(2)}% 煤尘 ${a150.dust.toFixed(1)}`);
  ok(a60.ch4 > a120.ch4 && a120.ch4 > a150.ch4 && a150.ch4 > a300.ch4, '瓦斯浓度随风量单调下降');
  ok(a60.dust < a120.dust && a120.dust < a150.dust && a150.dust < a300.dust, '煤尘浓度随风量单调上升');
  near(a150.ch4, 1.2 / 150 * 100, 1e-9, '瓦斯浓度 = 涌出量/风量×100%');
  near(a150.dust, CONST.vent.dustK * 150, 1e-9, '煤尘浓度 = k·V（开采强度为基准时）');
  near(a150.windSpeed, (150 / 60) / CONST.vent.area, 1e-9, '巷道风速 = (V/60)/断面');
  ok(a60.ch4 > CONST.vent.warnCH4, '风量 60 时瓦斯超过撤人线');
  ok(a60.status === 'gasdanger' && a60.bottleneck === 2, '瓦斯超限：告警且瓶颈在风');
  ok(a60.output === 0, '瓦斯超限时停产');
  ok(a120.ch4 <= CONST.vent.safeCH4 + 1e-9, '风量 120 时瓦斯守住安全线');
  near(a120.airMin, 120, 1e-9, '安全线对应的最小风量 = 涌出量/安全浓度');
  ok(a120.airMax > a120.airMin, '默认开采强度下安全风量窗口存在');

  // 开采强度越大，窗口越窄
  const w40 = at({ workers: 40 });
  const w60 = at({ workers: 60 });
  const w80 = at({ workers: 80 });
  ok(w60.airMax < w40.airMax && w80.airMax < w60.airMax, '工人越多，煤尘给出的风量上限越低');
  const over = at({ workers: 80, air: 200 });
  ok(over.dust > CONST.vent.dustLimit, '80 人 + 200 m³/min 时煤尘超限', over.dust.toFixed(1));
  ok(over.status === 'dustover' && over.bottleneck === 2, '煤尘超限：告警且瓶颈在风');
  ok(over.output === 0, '煤尘超限时停产');
}

console.log('\n【4】停风：瓦斯计满，产量归零');
{
  const off = at({ vent: 0 });
  ok(off.status === 'ventoff' && off.statusLevel === 'idle', '停风状态为 idle');
  ok(off.bottleneck === 2, '瓶颈在风');
  ok(off.ch4 === 100, '停风时瓦斯浓度计满', String(off.ch4));
  ok(off.output === 0, '停风时产量为 0');
  ok(off.windSpeed === 0, '停风时风速为 0');
  ok(off.dust === 0, '停风时煤尘不再扬起（数值 0）');
  const on = at({ vent: 1 });
  ok(on.output > 0 && on.ch4 < off.ch4, '开风后恢复生产且瓦斯下降');
}

console.log('\n【5】提升：循环、提水与提升功');
{
  const d60 = at({ depth: 60 });
  const d120 = at({ depth: 120 });
  console.log(`    60 m：循环 ${d60.liftCycle.toFixed(0)} s，每罐水 ${d60.waterPerSkip.toFixed(0)} kg，提升 ${d60.liftPower.toFixed(1)} kW，能力 ${d60.hoistCap.toFixed(1)} t/日`);
  console.log(`    120 m：循环 ${d120.liftCycle.toFixed(0)} s，每罐水 ${d120.waterPerSkip.toFixed(0)} kg，提升 ${d120.liftPower.toFixed(1)} kW，能力 ${d120.hoistCap.toFixed(1)} t/日`);
  near(d60.liftCycle, 2 * 60 / 0.8 + CONST.mine.swapTime, 1e-9, '循环时间 = 2D/v + 换罐时间');
  near(d60.waterPerSkip,
    CONST.mine.rhoWater * (100 / 3600) * d60.liftCycle * CONST.hoist.waterShare, 1e-9,
    '每罐带出水 = ρ·Q·t_cycle·提水占比');
  near(d60.liftPower,
    (CONST.mine.skipVol * CONST.mine.rhoCoal + d60.waterPerSkip + CONST.mine.cageMass)
    * CONST.mine.g * 0.8 / CONST.hoist.eta / 1000, 1e-9, '提升功率 = (提煤+提水+罐重)gv/η');
  near(d60.hoistCap,
    CONST.mine.workHours * 3600 / d60.liftCycle * CONST.mine.skipVol * CONST.mine.rhoCoal / 1000,
    1e-9, '提升能力 = 罐数/日 × 每罐煤');
  ok(d120.liftCycle > d60.liftCycle, '井越深循环越久');
  ok(d120.waterPerSkip > d60.waterPerSkip, '井越深每罐带出的水越多');
  ok(d120.liftPower > d60.liftPower, '井越深提升功率越大');
  ok(d120.hoistCap < d60.hoistCap, '井越深提升能力越小');
  ok(d60.waterPerSkip > CONST.mine.skipVol * CONST.mine.rhoCoal, '提水的重量超过提煤（默认工况）');
  // 提升速度越快，循环越短
  const fast = at({ hoist: 1.6 });
  ok(fast.liftCycle < d60.liftCycle, '提升速度越快循环越短');
  ok(fast.hoistCap > d60.hoistCap, '提升速度越快能力越大');
}

console.log('\n【6】产量、瓶颈与煤耗');
{
  const def = at();
  ok(def.output === Math.min(def.hoistCap, def.faceOutput), '日产煤 = min(采煤面, 提升能力)');
  ok(def.bottleneck === 0 && def.status === 'face', '默认瓶颈在井（采煤面）');
  const w80 = at({ workers: 80 });
  ok(w80.bottleneck === 3 && w80.status === 'hoist', '80 人时瓶颈转到煤（提升）');
  ok(w80.output < w80.faceOutput, '提升能力不足时产量被提升卡住');
  near(w80.output, w80.hoistCap, 1e-9, '提升限产时产量 = 提升能力');

  // 煤耗
  const shallow = at({ depth: 60 });
  const deep = at({ depth: 120, pump: 70 });
  ok(shallow.steamCoal === 0, '井深 60 m 不计蒸汽排水煤耗');
  ok(deep.steamCoal > 800 && deep.steamCoal < 1100, '井深 120 m 蒸汽排水煤耗约 940 kg/日', deep.steamCoal.toFixed(0));
  near(deep.steamCoal,
    (CONST.mine.rhoWater * CONST.mine.g * (100 / 3600) * 120 / CONST.steam.eta)
    * 86400 / (CONST.steam.heatValue * 1e9) * 1000, 1e-6, '蒸汽排水煤耗 = P/η × 24h ÷ 热值');
  ok(deep.coalUse > shallow.coalUse, '深井日耗煤更高');
  ok(deep.coalIntensity > shallow.coalIntensity, '深井吨煤自耗更高');
  near(deep.coalIntensity, deep.coalUse / (deep.output * 1000), 1e-12, '吨煤自耗 = 日耗煤/日产煤');
  near(deep.coalUse, deep.selfUse + deep.steamCoal, 1e-9, '日耗煤 = 自用煤 + 蒸汽排水煤耗');
}

console.log('\n【7】三维几何自洽');
{
  const L = CONST.layout;
  // 方井：衬板外缘与土体孔壁严丝合缝
  near(L.shaft.half + L.shaft.lining, L.void.hx, 1e-12, '井壁衬板外缘 = 土体孔壁半宽');
  near(L.shaft.half + L.shaft.lining, L.void.hz, 1e-12, '井壁衬板外缘 = 土体孔壁半宽（z）');
  ok(L.collar.half > L.void.hx, '井口石圈大于井筒孔洞');
  ok(L.frame.hx >= L.void.hx && L.frame.hz >= L.void.hz, '井架立柱落在井口之外');
  // 视觉井深 = 井深 / 8
  const vd = 60 * CONST.visual.depthScale;
  near(vd, 7.5, 1e-12, '默认井深 60 m → 视觉井深 7.5 m（1:8 压缩）');
  ok(vd < L.earth.depth, '视觉井深小于土体最小厚度');
  // 采煤面、水位、车、翻车都在井底附近
  ok(L.face.h > 0.5 && L.face.h < 2.5, '采煤面高度合理');
  ok(L.waterRise > 0 && L.waterRise < 2, '积水上升上限合理');
  ok(L.cartBottom.z < 0, '井下煤车放在井筒后半边（剖切时可见）');
  ok(L.bamboo.z < 0 && L.duct.z < 0, '竹管与风管放在井筒后半边（剖切时可见）');
  ok(L.pile.z < 0 && L.bellows.z < 0, '地面煤堆与风箱放在剖切面之后');
  // 支护木架层位在井深之内
  ok(L.bench.ratio.every((r) => r > 0 && r < 1), '支护层位在井筒之内');
  // 参数默认值与模型常量自洽
  const def = PARAM_DEFS.find((p) => p.id === 'depth');
  ok(def.def === 60, '井深默认值 60 m');
  ok(CONST.vent.refFace === 20, '煤尘基准日产与默认产量一致');
  const sim0 = new MeitanSim();
  ok(Math.abs(sim0.derive().faceOutput - 20) < 1e-9, '默认日产煤 20 t');
}

console.log('\n【8】步进、预热与暂停');
{
  const s = new MeitanSim();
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

  const n = new MeitanSim();
  n.spinUp(60);
  ok(n.time >= 59.9, '预热推进时间', n.time.toFixed(2));
  ok(n.tripCount >= 1, '预热 60 秒后已走过若干提升循环', String(n.tripCount));
  ok(n.theta >= 0 && n.theta < Math.PI * 2, 'theta 保持在 [0, 2π)');
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts 返回空数组');

  // 演示周期只影响动画
  const deep = new MeitanSim({ depth: 120 }).derive();
  const shallow = new MeitanSim({ depth: 40 }).derive();
  ok(deep.visualPeriod > shallow.visualPeriod, '井越深演示周期越长（只影响动画）');
  ok(Math.abs(deep.output - new MeitanSim({ depth: 120 }).derive().output) < 1e-12, '同一组参数结果稳定');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
