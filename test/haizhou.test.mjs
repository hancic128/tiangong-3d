/** 海舟（遮洋浅船）仿真自检：node test/haizhou.test.mjs */
import { HaiZhouSim } from '../src/artifacts/haizhou/sim.js';
import {
  META, EVIDENCE, PASSAGE, PARTS, CONST, PARAM_DEFS, READOUTS, CHAIN,
  QUESTIONS, HISTORICAL, HISTORICAL_NOTE, SOURCES,
} from '../src/artifacts/haizhou/data.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(5)} vs ${b.toFixed(5)})`);

console.log('\n【1】默认参数与数据契约');
{
  const s = new HaiZhouSim();
  const d = s.derive();
  console.log(`    吃水 ${d.draft.toFixed(2)} m | 干舷 ${d.freeboard.toFixed(2)} m | GM ${d.gm.toFixed(2)} m | 排水 ${(d.displacement / 1000).toFixed(1)} t`);
  console.log(`    航速 ${d.speed.toFixed(1)} km/h | 推力 ${(d.thrust / 1000).toFixed(2)} kN | 阻力 ${(d.resistance / 1000).toFixed(2)} kN | 舵力 ${(d.rudderForce / 1000).toFixed(1)} kN`);
  console.log(`    可载上限 ${d.maxLoad.toFixed(0)} 石 | 破舱吃水 ${d.damagedDraft.toFixed(2)} m | 瓶颈 ${d.bottleneck} | ${d.status}`);

  for (const r of READOUTS) {
    ok(Number.isFinite(d[r.id]), `读数 ${r.id} 有有限值`, String(d[r.id]));
  }
  ok(d.status === 'ok', '默认工况状态正常', d.status);
  ok(d.statusLevel === 'ok', '默认工况 statusLevel=ok');
  ok(d.bottleneck === -1, '默认没有瓶颈');
  ok(typeof d.statusText === 'string' && d.statusText.length > 4, '有状态文字');
  ok(typeof d.chainNote === 'string' && d.chainNote.length > 4, '有传送链注解');

  ok(META.title === '海舟' && META.chapter === '舟车第九 · 海舟', 'META 标题/卷次');
  ok(PASSAGE.length >= 5, 'PASSAGE ≥5');
  ok(PASSAGE.every((p) => p.text && p.note && p.ev), 'PASSAGE 均带 text/note/ev');
  ok(PASSAGE.every((p) => ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), 'PASSAGE 证据等级合法');
  ok(PASSAGE.filter((p) => p.ev === 'A').length >= 6, '多数原文为 A 级');
  ok(PARTS.length >= 10, 'PARTS ≥10');
  ok(PARTS.every((p) => p.id && p.name && p.role && p.tech && p.highlight), 'PARTS 字段齐全');
  const ids = new Set(PARTS.map((p) => p.id));
  ok(['hull', 'bulkhead', 'ballast', 'mast', 'sail', 'rudder', 'waistRudder', 'compass', 'cargo', 'monsoon', 'sea']
    .every((x) => ids.has(x)), '关键部件齐全');
  ok(QUESTIONS.length >= 5 && QUESTIONS.every((q) => q.q && q.a && q.why), '思考题 ≥5 且带 a/why');
  ok(PARAM_DEFS.length >= 6 && PARAM_DEFS.some((p) => p.toggle), '参数表与开关');
  ok(CHAIN.length === 5 && CHAIN[0] === '船' && CHAIN[4] === '航', 'CHAIN 五环 船→舱→压→帆→航');
  ok(Array.isArray(HISTORICAL) && HISTORICAL.length >= 8 && HISTORICAL.every((h) => h.ev), '史料表');
  ok(Array.isArray(SOURCES) && SOURCES.length >= 3, '引用文献');
  ok(typeof HISTORICAL_NOTE === 'string' && HISTORICAL_NOTE.length > 40, '历史注');
  ok(EVIDENCE.A && EVIDENCE.E, '证据等级字典齐全');
}

console.log('\n【2】单位换算与原文尺度');
{
  near(1 * CONST.zhangChi * CONST.chiM, 3.2, 1e-12, '1 丈 = 10 尺 = 3.2 m');
  near(1 * CONST.chiM, 0.32, 1e-12, '1 尺 = 0.32 m');
  near(CONST.shiKg, 70, 1e-12, '1 石 = 70 kg');
  // 遮洋浅船 = 漕舫（底长五丈二尺、底阔九尺五寸）+ 海舟（一丈六尺、二尺五寸）
  near(CONST.original.seaLengthChi, CONST.original.caofangLengthChi + CONST.original.seaLengthAddChi, 1e-12,
    '海舟长 = 52 + 16 = 68 尺（两处 A 级原文相加）');
  near(CONST.original.seaBeamChi, CONST.original.caofangBeamChi + CONST.original.seaBeamAddChi, 1e-12,
    '海舟宽 = 9.5 + 2.5 = 12 尺');
  const s = new HaiZhouSim();
  const d = s.derive();
  near(d.L, 6.8 * 10 * 0.32, 1e-12, 'L = 船长(丈) × 10 × 0.32 = 21.76 m');
  near(d.B, 12 * 0.32, 1e-12, 'B = 船宽(尺) × 0.32 = 3.84 m');
  near(d.payload, s.p.load * CONST.shiKg, 1e-9, '载货 kg = 石 × 70');
  near(d.ballast, s.p.ballast * 1000, 1e-9, '压舱 kg = t × 1000');
  near(d.speed, d.v * 3.6, 1e-9, '航速 km/h = m/s × 3.6');
  near(d.liPerDay, d.speed * CONST.route.hoursPerDay * CONST.route.liPerKm, 1e-9,
    '日行里 = 航速(km/h) × 8 h × 2 里/km');
  ok(d.liPerDay > 100 && d.liPerDay < 260, '默认日行约 168 里', d.liPerDay.toFixed(0));
}

console.log('\n【3】阿基米德浮力、吃水与可载上限');
{
  const s = new HaiZhouSim();
  const d = s.derive();
  const L = s.p.L * CONST.zhangChi * CONST.chiM;
  const B = s.p.B * CONST.chiM;
  const light = CONST.rhoWater * L * B * CONST.hull.lightDraft * CONST.hull.block;
  const mass = light + s.p.load * CONST.shiKg + s.p.ballast * 1000;
  near(d.light, light, 1e-9, '空船质量 = ρ水·L·B·T0·Cb');
  near(d.displacement, mass, 1e-9, '排水质量 = 空船 + 载货 + 压舱');
  near(d.draft, mass / (CONST.rhoWater * L * B * CONST.hull.block), 1e-12,
    '吃水 T = 排水质量 / (ρ·L·B·Cb)');
  near(d.freeboard + d.draft, CONST.hull.depth, 1e-12, '干舷 + 吃水 = 型深');
  near(d.displacement, d.draft * CONST.rhoWater * L * B * CONST.hull.block, 1e-6, '浮力 = 排开水的重量');
  const maxMass = CONST.rhoWater * L * B * CONST.hull.maxDraft * CONST.hull.block;
  near(d.maxLoad, (maxMass - light - s.p.ballast * 1000) / CONST.shiKg, 1e-9, '可载上限由吃水极限反算');
  near(d.maxLoad, 966.3, 1.0, '默认可载上限约 966 石');
  near(d.draft, 1.987, 0.01, '默认吃水约 1.99 m');
  near(d.freeboard, 0.813, 0.01, '默认干舷约 0.81 m');
  ok(d.loadRatio === d.draft / CONST.hull.maxDraft, '吃水比 = 吃水 / 吃水极限');
}

console.log('\n【4】载重、压舱的单调性');
{
  const d0 = new HaiZhouSim({ load: 0 }).derive();
  const d7 = new HaiZhouSim({ load: 700 }).derive();
  const d9 = new HaiZhouSim({ load: 900 }).derive();
  const d14 = new HaiZhouSim({ load: 1400 }).derive();
  console.log(`    0 石：${d0.draft.toFixed(2)} m / ${d0.status}；700 石：${d7.draft.toFixed(2)} m；900 石：${d9.draft.toFixed(2)} m / ${d9.status}；1400 石：${d14.draft.toFixed(2)} m / ${d14.status}`);
  ok(d7.draft > d0.draft && d9.draft > d7.draft && d14.draft > d9.draft, '载重 ↑ → 吃水 ↑');
  ok(d7.freeboard < d0.freeboard && d9.freeboard < d7.freeboard, '载重 ↑ → 干舷 ↓');
  near(d7.maxLoad, d0.maxLoad, 1e-9, '可载上限是船体容量，不随当前载重变化');
  ok(new HaiZhouSim({ ballast: 60 }).derive().maxLoad < d7.maxLoad, '压舱 ↑ → 可载上限 ↓（压舱也占排水量）');
  ok(d9.status === 'near' && d9.statusLevel === 'warn', '900 石：吃水逼近极限', d9.status);
  ok(d9.bottleneck === 0, '逼近极限时瓶颈指向「船」');
  ok(d14.status === 'overload' && d14.bottleneck === 0, '1400 石：超载，瓶颈指向「船」');
  ok(d14.draft > CONST.hull.maxDraft, '1400 石吃水超过极限');

  // 压舱：吃水变深、KG 下降、GM 上升
  const b0 = new HaiZhouSim({ ballast: 0 }).derive();
  const b30 = new HaiZhouSim({ ballast: 30 }).derive();
  const b60 = new HaiZhouSim({ ballast: 60 }).derive();
  console.log(`    压舱 0/30/60 t：吃水 ${b0.draft.toFixed(2)}/${b30.draft.toFixed(2)}/${b60.draft.toFixed(2)} m，GM ${b0.gm.toFixed(2)}/${b30.gm.toFixed(2)}/${b60.gm.toFixed(2)} m`);
  ok(b60.draft > b30.draft && b30.draft > b0.draft, '压舱 ↑ → 吃水 ↑');
  ok(b60.gm > b30.gm && b30.gm > b0.gm, '压舱 ↑ → GM ↑（重心被压低）');
  ok(b60.KG < b30.KG && b30.KG < b0.KG, '压舱 ↑ → KG ↓');
  ok(b0.gm < CONST.stability.gmMin, '压舱 0：GM 低于警告线', b0.gm.toFixed(3));
  ok(b0.status === 'unstable' && b0.bottleneck === 2, '压舱 0：状态 unstable，瓶颈指向「压」');
  ok(b60.status === 'overload', '压舱 60：吃水越过极限');
  near(b30.gm, 0.558, 0.02, '默认 GM 约 0.56 m');
}

console.log('\n【5】稳性公式 GM = KB + BM − KG');
{
  const s = new HaiZhouSim();
  const d = s.derive();
  const L = s.p.L * CONST.zhangChi * CONST.chiM;
  const B = s.p.B * CONST.chiM;
  const V = d.displacement / CONST.rhoWater;
  const KB = d.draft / 2;
  const BM = (L * B ** 3 * CONST.hull.waterplaneCoef / 12) / V;
  const KG = (d.light * CONST.stability.kgLight
            + d.cargo * CONST.stability.kgCargo
            + d.ballast * CONST.stability.kgBallast) / d.displacement;
  near(d.KB, KB, 1e-12, 'KB ≈ T/2');
  near(d.BM, BM, 1e-12, 'BM = L·B³·Cwp / (12·V)');
  near(d.KG, KG, 1e-12, 'KG = 质量加权平均重心高');
  near(d.KM, d.KB + d.BM, 1e-12, 'KM = KB + BM');
  near(d.gm, d.KM - d.KG, 1e-12, 'GM = KM − KG');
  ok(d.gm > 0, '默认 GM 为正');
  // 加宽 → BM 增大 → GM 增大
  const wide = new HaiZhouSim({ B: 16 }).derive();
  ok(wide.gm > d.gm, '加宽 → BM 增大 → GM 增大', `${d.gm.toFixed(3)} → ${wide.gm.toFixed(3)}`);
}

console.log('\n【6】隔舱：破一舱与通舱');
{
  const base = new HaiZhouSim().derive();
  const sealed = new HaiZhouSim({ breach: 1, sealed: 1 }).derive();
  const open = new HaiZhouSim({ breach: 1, sealed: 0 }).derive();
  console.log(`    完好：吃水 ${base.draft.toFixed(2)} m，进水 ${(base.flooded / 1000).toFixed(1)} t，${base.status}`);
  console.log(`    破一舱（水密）：吃水 ${sealed.damagedDraft.toFixed(2)} m，干舷 ${sealed.damagedFreeboard.toFixed(2)} m，进水 ${(sealed.flooded / 1000).toFixed(1)} t，${sealed.status}`);
  console.log(`    破一舱（通舱）：吃水 ${open.damagedDraft.toFixed(2)} m，干舷 ${open.damagedFreeboard.toFixed(2)} m，进水 ${(open.flooded / 1000).toFixed(1)} t，${open.status}`);

  ok(Math.abs(sealed.floodedFraction - 1 / 8) < 1e-12, '水密隔舱：破一舱损失 1/8 浮力');
  near(sealed.damagedDraft, base.draft / (1 - 1 / 8), 1e-12, '破舱后吃水 T′ = T / (1 − f)');
  near(sealed.damagedDraft, 2.271, 0.01, '破舱后吃水约 2.27 m');
  near(sealed.damagedFreeboard, 0.529, 0.01, '破舱后干舷约 0.53 m');
  near(sealed.flooded, base.displacement * (1 / 8) / (7 / 8), 1e-6, '进水量 = M·f/(1−f)');
  ok(sealed.flooded > 0 && sealed.flooded < base.displacement, '破一舱进水少于全船重量');
  ok(sealed.status === 'flooded' && sealed.statusLevel === 'warn', '破一舱：状态 flooded');
  ok(sealed.bottleneck === 1, '破一舱：瓶颈指向「舱」');
  ok(sealed.speed > 0, '破一舱仍能走（只是慢一点）');

  ok(open.floodedFraction === 1, '通舱：浮力全失');
  near(open.damagedDraft, CONST.hull.depth, 1e-12, '通舱破舱：吃水到达船深');
  near(open.damagedFreeboard, 0, 1e-12, '通舱破舱：干舷 0');
  ok(open.status === 'sunk', '通舱破舱：状态 sunk', open.status);
  ok(open.speed === 0 && open.thrust === 0 && open.resistance === 0, '船沉：无航速无推力');
  ok(open.bottleneck === 1, '通舱破舱：瓶颈指向「舱」');

  // 未破舱时读数应与正常吃水一致
  near(base.damagedDraft, base.draft, 1e-12, '未破舱：破舱吃水 = 正常吃水');
  near(base.flooded, 0, 1e-12, '未破舱：无进水');
  ok(!base.breached, '未破舱标记正确');
}

console.log('\n【7】帆与风：推力、阻力、功率');
{
  const w8 = new HaiZhouSim({ wind: 8 }).derive();
  const w16 = new HaiZhouSim({ wind: 16 }).derive();
  console.log(`    风 8：航速 ${w8.speed.toFixed(2)} km/h，R ${(w8.resistance / 1000).toFixed(2)} kN，P ${(w8.power / 1000).toFixed(2)} kW`);
  console.log(`    风 16：航速 ${w16.speed.toFixed(2)} km/h，R ${(w16.resistance / 1000).toFixed(2)} kN，P ${(w16.power / 1000).toFixed(2)} kW`);
  ok(w16.speed > w8.speed, '风速 ↑ → 航速 ↑');
  near(w16.speed / w8.speed, 2, 0.02, '本模型中航速与风速近线性（2 倍）');
  near(w16.resistance / w8.resistance, (w16.speed / w8.speed) ** 2, 0.02, '阻力比 = 航速比²');
  near(w16.power / w8.power, (w16.speed / w8.speed) ** 3, 0.03, '功率比 = 航速比³');
  ok(w16.power / w8.power > w16.resistance / w8.resistance, '功率涨得比阻力快');
  near(w8.thrust, w8.resistance, 1e-6, '稳态时帆推力 = 船体阻力');
  near(w8.thrust, 0.5 * CONST.rhoAir * CONST.sail.Ct * 160 * (8 - w8.v) ** 2, 1e-6,
    '帆推力 = ½·ρ空气·Ct·A·(V风 − v)²');
  near(w8.resistance, 0.5 * CONST.rhoWater * w8.Cd * w8.wetted * w8.v ** 2, 1e-6,
    '船体阻力 = ½·ρ水·Cd·S·v²');
  near(w8.speed, 10.49, 0.05, '默认航速约 10.5 km/h');

  // 落帆
  const noSail = new HaiZhouSim({ sail: 0 }).derive();
  ok(noSail.status === 'noSail' && noSail.statusLevel === 'idle', '落帆 → idle');
  ok(noSail.speed === 0 && noSail.thrust === 0 && noSail.rudderForce === 0,
    '落帆 → 航速 0、推力 0、舵力 0');
  ok(noSail.bottleneck === 3, '落帆：瓶颈指向「帆」');
  near(noSail.draft, w8.draft, 1e-12, '落帆不改变浮力/吃水');

  // 无风
  const calm = new HaiZhouSim({ wind: 0 }).derive();
  ok(calm.status === 'calm' && calm.speed === 0, '无风 → 船不走');

  // 帆面积
  const a80 = new HaiZhouSim({ sailArea: 80 }).derive();
  const a280 = new HaiZhouSim({ sailArea: 280 }).derive();
  console.log(`    帆 80 m²：航速 ${a80.speed.toFixed(2)} km/h，推力 ${(a80.thrust / 1000).toFixed(2)} kN；帆 280 m²：航速 ${a280.speed.toFixed(2)} km/h，推力 ${(a280.thrust / 1000).toFixed(2)} kN`);
  ok(a80.speed < w8.speed && a280.speed > w8.speed, '帆面积 ↑ → 航速 ↑');
  ok(a80.thrust < w8.thrust && a280.thrust > w8.thrust, '帆面积 ↑ → 推力 ↑');
  near(a80.speed, 8.31, 0.05, '帆 80 m²：航速约 8.3 km/h');
  near(a80.thrust / 1000, 1.43, 0.02, '帆 80 m²：推力约 1.43 kN');
  ok(a80.speed / w8.speed > 0.5, '帆面积减半，航速只降约两成（阻力也变小）');
}

console.log('\n【8】季风：顺风与逆风');
{
  const fair = new HaiZhouSim({ monsoon: 1 }).derive();
  const head = new HaiZhouSim({ monsoon: 0 }).derive();
  console.log(`    南风（顺）：有效风速 ${fair.windEffective} m/s，航速 ${fair.speed.toFixed(2)} km/h`);
  console.log(`    北风（逆）：有效风速 ${head.windEffective} m/s，航速 ${head.speed.toFixed(2)} km/h`);
  near(fair.windEffective, 8 * CONST.monsoon.fair, 1e-12, '顺风有效风速 = 风速 × 1.0');
  near(head.windEffective, 8 * CONST.monsoon.head, 1e-12, '逆风有效风速 = 风速 × 0.4（抢风折损）');
  ok(head.speed < fair.speed, '逆风 → 航速下降');
  near(head.speed, 4.20, 0.05, '逆风航速约 4.2 km/h');
  ok(head.status === 'against' && head.bottleneck === 4, '逆风：状态 against，瓶颈指向「航」');
  ok(fair.status === 'ok', '顺风：状态正常');
}

console.log('\n【9】舵力：靠船速产生的水流');
{
  const d = new HaiZhouSim().derive();
  near(d.rudderForce, 0.5 * CONST.rhoWater * CONST.rudder.Cl * CONST.rudder.area * d.v ** 2, 1e-6,
    '舵力 = ½·ρ水·Cl·A_r·v²');
  ok(d.rudderForce > 0, '有航速时舵才有力');
  const slow = new HaiZhouSim({ wind: 2 }).derive();
  ok(slow.rudderForce < d.rudderForce, '航速慢 → 舵力小');
  const fast = new HaiZhouSim({ wind: 16 }).derive();
  near(fast.rudderForce / d.rudderForce, (fast.v / d.v) ** 2, 1e-6, '舵力 ∝ v²');
}

console.log('\n【10】船长船宽：遮洋浅船比漕舫大多少');
{
  const sea = new HaiZhouSim().derive();
  const cf = new HaiZhouSim({ L: 5.2, B: 9.5 }).derive();
  console.log(`    海舟 ${sea.L.toFixed(2)}×${sea.B.toFixed(2)} m：上限 ${sea.maxLoad.toFixed(0)} 石，吃水 ${sea.draft.toFixed(2)} m`);
  console.log(`    漕舫 ${cf.L.toFixed(2)}×${cf.B.toFixed(2)} m：上限 ${cf.maxLoad.toFixed(0)} 石，吃水 ${cf.draft.toFixed(2)} m`);
  near(cf.maxLoad, 415.8, 1.5, '漕舫尺度下可载上限约 416 石');
  near(cf.draft, 2.989, 0.01, '漕舫尺度下吃水约 2.99 m（超过船深）');
  ok(cf.status === 'overload', '漕舫尺度装不下同样的货');
  ok(cf.freeboard < 0, '漕舫尺度下干舷为负：舱面没水');
  ok(sea.maxLoad > cf.maxLoad, '海舟可载上限明显大于漕舫');
  near((sea.L * sea.B) / (cf.L * cf.B), (68 * 12) / (52 * 9.5), 1e-9,
    'L×B 面积比 = (68×12)/(52×9.5)');
}

console.log('\n【11】动力学：step / spinUp / 状态位');
{
  const s = new HaiZhouSim();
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
  near(s.omega, s.v / CONST.visual.radius, 1e-9, 'omega = v / 演示半径');
  ok(s.time > 60, 'spinUp 会推进时间');
  s.set('wind', 0);
  ok(s.p.wind === 0, 'set(k,v) 生效');
  s.spinUp(40);
  ok(s.v < 0.01, '改风速后再预热，船速随之改变', s.v.toFixed(4));
}

console.log('\n【12】守恒与量纲');
{
  const s = new HaiZhouSim();
  const d = s.derive();
  // 质量守恒：排水质量 = 空船 + 货 + 压舱
  near(d.displacement, d.light + d.cargo + d.ballast, 1e-9, '质量守恒');
  // 浮力 = 排开水的重量
  near(d.displacement * CONST.g, d.V * CONST.rhoWater * CONST.g, 1e-6, '浮力 = 排开水的重量');
  // 阻力是 N，推力是 N，功率是 W
  near(d.power, d.resistance * d.v, 1e-9, '推进功率 = 阻力 × 航速');
  // 干舷不能超过型深
  ok(d.freeboard <= CONST.hull.depth + 1e-12, '干舷 ≤ 型深');
  // 吃水为正
  ok(d.draft > 0, '吃水为正');
  // 破舱后吃水更深
  const b = new HaiZhouSim({ breach: 1 }).derive();
  ok(b.damagedDraft > b.draft, '破舱后吃水更深');
  ok(b.damagedFreeboard < b.freeboard, '破舱后干舷更小');
  // 隔舱有效：破一舱后进水 < 通舱进水
  const open = new HaiZhouSim({ breach: 1, sealed: 0 }).derive();
  ok(b.flooded < open.flooded, '水密隔舱进水远少于通舱');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
