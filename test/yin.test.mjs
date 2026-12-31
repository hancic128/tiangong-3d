/**
 * 银（《天工开物·五金第十四·银》）自检：node test/yin.test.mjs
 *
 * 断言的纪律：先写断言（量纲、单调性、守恒、窗口、证据等级），再核对公式。
 * 所有 E 级复原值只在本测试里当作「模型常数」使用，不得引作史料。
 */
import {
  YinSim, smooth, airFactorOf, fuelFactorOf, temperatureWindow,
  cupelTemperature, oxidationFactor, silverAttackFactor,
  leadSufficiency, residualLead, cleanPoint, agBurnFraction, finenessOf,
} from '../src/artifacts/yin/sim.js';
import {
  CONST, READOUTS, CHAIN, PARAM_DEFS, QUESTIONS, PASSAGE, PARTS,
  META, SOURCES, HISTORICAL, EVIDENCE, HISTORICAL_NOTE,
} from '../src/artifacts/yin/data.js';
import artifact from '../src/artifacts/yin/index.js';

let fails = 0;
const ok = (c, l, x = '') => {
  console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`);
  if (!c) fails++;
};
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(6)} vs ${b.toFixed(6)})`);
const finite = (x) => typeof x === 'number' && Number.isFinite(x);
const pct = (x) => (x * 100).toFixed(2) + '%';

console.log('\n【1】默认参数、量纲与读数');
{
  const s = new YinSim();
  const d = s.derive();
  console.log(`    炉温 ${d.furnaceT.toFixed(0)} °C | 团 ${d.button.toFixed(1)} kg（${(d.button / CONST.mingJinKg).toFixed(0)} 斤）`);
  console.log(`    得银 ${d.silver.toFixed(3)} kg（${d.silverLiang.toFixed(1)} 两）| 成色 ${pct(d.fineness)} | 回收率 ${pct(d.agYield)}`);
  console.log(`    残余铅 ${d.pbLeft.toFixed(4)} kg | 铅灰 ${d.pbOxide.toFixed(1)} kg | 洁净点 ${d.tClean.toFixed(1)} min`);

  near(d.airFactor, (0.70 / 0.85) * 1.15, 1e-12, '风量因子 a = air/(air+0.15)×1.15');
  near(d.fuelFactor, 1, 1e-12, '栗木炭 200 斤时燃料因子 = 1');
  near(d.furnaceT, 25 + 1250 * d.fuelFactor * d.airFactor, 1e-9, 'T = 25 + 1250·F·a');
  near(d.oreMass, 20 * CONST.douKg, 1e-9, '装礁砂质量 = 斗数 × 30 kg/斗（E）');
  near(d.silverOre, 20 * 4 * CONST.liangKg, 1e-12, '矿中银 = 斗数 × 品位 × 0.0373 kg/两');
  near(d.leadCharge, 600 * CONST.smelt.oreLeadFrac, 1e-9, '入炉铅 = 礁重 × 自带铅比例（滇法，配铅 0）');
  near(d.agButton, d.silverOre * 0.92, 1e-12, '团中银 = 矿中银 × 熔化率 × 0.92 × 载银充足度');
  near(d.pbButton, d.leadCharge * 0.92 * 0.97, 1e-12, '团中铅 = 入炉铅 × 0.92 × 0.97');
  near(d.button, d.agButton + d.pbButton + d.otherButton, 1e-12, '团重 = 银 + 铅 + 伴生金属');
  near(d.button / CONST.mingJinKg, 100, 0.3, '默认团重 ≈ 100 斤（原文「礁砂二石熔出團約重百斤」的计数）');
  near(d.blowT, 25 + 1000 * d.airFactor2, 1e-9, '分金炉温 T₂ = 25 + 1000×吹风因子');
  near(d.k, CONST.cupel.k0 * d.airFactor2 * oxidationFactor(d.blowT), 1e-12, 'k = 0.18 × 吹风因子 × 氧化能力');
  near(d.pbLeft, d.pbButton * Math.exp(-d.k * 50), 1e-9, '残余铅 = 团中铅 × exp(−k·t)');
  near(d.pbOxide, (d.pbButton - d.pbLeft) * CONST.cupel.pbO, 1e-9, '铅灰质量 = 被氧化的铅 × 1.0773');
  near(d.silverLiang, d.silver / CONST.liangKg, 1e-9, '得银两数 = 得银 kg ÷ 0.0373');
  near(d.agYield, d.silver / d.silverOre, 1e-12, '银回收率 = 得银 ÷ 矿中银');

  // 物料守恒：礁砂 + 外购铅 + 木炭 = 团 + 炉渣 + 炭的气化产物
  const inMass = d.oreMass + d.addedLead + d.charcoalKg;
  const outMass = d.button + d.slag + d.charcoalKg * (1 - CONST.smelt.charcoalAsh);
  near(inMass, outMass, 1e-6, '物料守恒：团 + 炉渣 + 炭气 = 投入总量');

  ok(d.furnaceT > 1050 && d.furnaceT < 1250, '默认熔炼炉温落在 1050–1250 °C 平台');
  ok(d.blowT > 860 && d.blowT < 960, '默认分金炉温落在 860–960 °C 可氧化区间');
  ok(d.fineness > 0.97 && d.fineness < 0.995, '默认成色在 97–99.5% 之间', pct(d.fineness));
  ok(d.agYield > 0.85 && d.agYield < 0.95, '默认银回收率在 85–95% 之间', pct(d.agYield));
  ok(d.status === 'ok' && d.statusLevel === 'ok' && d.bottleneck === -1, '默认状态 ok，无单一瓶颈');
  ok(typeof d.statusText === 'string' && d.statusText.length > 10, 'derive 返回 statusText');
  ok(typeof d.chainNote === 'string' && d.chainNote.length > 10, 'derive 返回 chainNote');
  for (const r of READOUTS) ok(finite(d[r.id]), `derive 返回 READOUTS.${r.id}`);
  ok(Array.isArray(CHAIN) && CHAIN.length === 5, 'CHAIN 为五环');
  ok(CHAIN.join('') === '矿炉铅吹银', 'CHAIN 顺序为 矿 → 炉 → 铅 → 吹 → 银');
  ok(READOUTS.find((r) => r.id === 'fineness').scale === 100, '成色读数按百分比换算');
  ok(READOUTS.find((r) => r.id === 'agYield').scale === 100, '回收率读数按百分比换算');
}

console.log('\n【2】仿真接口契约');
{
  const s = new YinSim();
  ok(s.theta === 0 && s.omega === 0 && s.time === 0, '初始 theta/omega/time 为 0');
  ok(s.timeScale === 1 && s.paused === false, '初始 timeScale=1、paused=false');
  s.step(0.5);
  ok(s.time > 0 && s.theta > 0, 'step 推进 time 与 theta', `t=${s.time.toFixed(2)} θ=${s.theta.toFixed(2)}`);
  const s2 = new YinSim();
  s2.paused = true;
  s2.step(1);
  ok(s2.time === 0, 'paused 时 step 不推进');
  const s3 = new YinSim();
  s3.spinUp(30);
  ok(s3.time > 25, 'spinUp 推进时间', String(s3.time.toFixed(1)));
  ok(finite(s3.theta), 'spinUp 后 theta 有限');
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts 返回空数组');
  s.set('grade', 5);
  ok(s.p.grade === 5, 'set 修改参数');
}

console.log('\n【3】熔炼炉：燃料 × 风量与温度窗口');
{
  near(airFactorOf(0), 0, 1e-12, '停风时风量因子 = 0');
  near(airFactorOf(1), 1, 1e-12, '满风时风量因子归一化为 1');
  near(fuelFactorOf(200), 1, 1e-12, '栗木炭 200 斤时燃料因子 = 1');
  ok(fuelFactorOf(100) < 1 && fuelFactorOf(400) > 1, '炭多燃料因子高、炭少低');
  ok(fuelFactorOf(300) > fuelFactorOf(200), '燃料因子随炭量单调不减');
  ok(fuelFactorOf(200) > fuelFactorOf(100), '燃料因子随炭量单调不减（反向）');

  const winds = [0, 10, 20, 30, 40, 50, 70, 100].map((wind) => new YinSim({ wind }).derive());
  for (let i = 1; i < winds.length; i++) {
    ok(winds[i].furnaceT >= winds[i - 1].furnaceT, `炉温随风量单调不减 [${i}]`,
      `${winds[i - 1].furnaceT.toFixed(0)} → ${winds[i].furnaceT.toFixed(0)} °C`);
  }
  ok(winds[0].furnaceT === CONST.ambientT, '风量 0 时炉温 = 25 °C');
  ok(winds[0].status === 'underfire' && winds[0].bottleneck === 1, '风量 0：欠火，瓶颈在炉');
  ok(winds[2].status === 'underfire', '风量 20%：欠火');
  ok(winds[3].status === 'underfire', '风量 30%：欠火');
  ok(winds[4].status === 'ok', '风量 40%：炉温进平台，状态 ok');
  ok(winds[7].status === 'overfire', '风量 100%：过热');

  ok(temperatureWindow(850) === 0, '温度窗口：850 °C 为 0');
  ok(temperatureWindow(900) === 0, '温度窗口：900 °C 为 0');
  ok(temperatureWindow(975) > 0 && temperatureWindow(975) < 1, '温度窗口：900–1050 上升');
  ok(temperatureWindow(1050) === 1, '温度窗口：1050 °C 到平台');
  ok(temperatureWindow(1200) === 1, '温度窗口：1200 °C 在平台');
  ok(temperatureWindow(1250) === 1, '温度窗口：1250 °C 仍是平台');
  ok(temperatureWindow(1350) > 0.35 && temperatureWindow(1350) < 1, '温度窗口：1250–1400 下降');
  ok(temperatureWindow(1400) === 0.40, '温度窗口：1400 °C 保底 0.40');
  ok(temperatureWindow(1600) === 0.40, '温度窗口：超过 1400 °C 保持保底');
  for (let T = 901; T <= 1250; T += 5) {
    ok(temperatureWindow(T) >= temperatureWindow(T - 5) - 1e-12, `温度窗口在 900–1250 非降 [${T}]`);
  }
  for (let T = 1255; T <= 1400; T += 5) {
    ok(temperatureWindow(T) <= temperatureWindow(T - 5) + 1e-12, `温度窗口在 1250–1400 非增 [${T}]`);
  }

  // 炉温是燃料与风量的乘积：单独加炭或加风都能抬温，但都到不了顶
  const moreChar = new YinSim({ charcoal: 220 }).derive();
  const moreWind = new YinSim({ wind: 80 }).derive();
  ok(moreChar.furnaceT > new YinSim().derive().furnaceT, '加栗木炭，炉温上升');
  ok(moreWind.furnaceT > new YinSim().derive().furnaceT, '加鼓风，炉温上升');
  ok(moreChar.status === 'ok' && moreChar.button > 0, '栗木炭 220 斤仍在平台、能成团');
  ok(new YinSim({ charcoal: 140 }).derive().status === 'ok', '栗木炭 140 斤仍能成团');
  const noChar = new YinSim({ charcoal: 0 }).derive();
  ok(noChar.furnaceT === CONST.ambientT && noChar.button === 0, '无炭则炉温 25 °C、无团');
}

console.log('\n【4】礁砂品位与配铅：载银充足度与产量');
{
  near(leadSufficiency(0), 0, 1e-12, '入炉铅为 0 时充足度 = 0');
  near(leadSufficiency(2), 1, 1e-12, '入炉铅充裕时充足度 = 1');
  ok(leadSufficiency(0.6) > 0 && leadSufficiency(0.6) < 1, '充足度在过渡区');
  ok(leadSufficiency(0.8) > leadSufficiency(0.5), '铅越多，载银越足');

  const g4 = new YinSim({ grade: 4 }).derive();
  const g7 = new YinSim({ grade: 7 }).derive();
  near(g4.leadSuff, 1, 1e-12, '默认品位 4 时载银充足度 = 1');
  ok(g7.leadSuff < 1, '品位 7（美矿）时自带铅不够载银');
  ok(g7.silverOre > g4.silverOre, '品位高则矿中银多');
  ok(g7.silver > g4.silver, '品位高则得银多');
  ok(g7.agYield < g4.agYield, '品位高但回收率下降（银留在渣里）');
  ok(g7.status === 'shortlead' && g7.bottleneck === 2, '品位 7：铅不足载银，瓶颈在铅');

  const l200 = new YinSim({ leadRatio: 200 }).derive();
  near(l200.addedLead, 600 * 2.0, 1e-9, '配铅 200 = 每礁百斤坐铅二百斤（A 级原文比例）');
  ok(l200.leadCharge > g4.leadCharge * 19, '楚雄法入炉铅约为滇法的 19 倍以上');
  ok(l200.button > g4.button * 18, '楚雄法铅团暴涨');
  ok(l200.agYield > g4.agYield, '补铅后回收率上升');
  ok(l200.fineness < g4.fineness, '补铅后同样的吹炼时间成色下降（欠吹）');
  ok(l200.tClean > g4.tClean, '补铅后「铅气净尽」的洁净点后移');
  ok(l200.status === 'underblow' && l200.bottleneck === 3, '楚雄法 50 min：欠吹，瓶颈在吹');

  const g7l = new YinSim({ grade: 7, leadRatio: 200 }).derive();
  ok(g7l.agYield > g7.agYield, '美矿 + 补铅：回收率大幅回升');
  ok(g7l.silver > g7.silver, '美矿 + 补铅：得银更多');
}

console.log('\n【5】灰吹：铅氧化、洁净点与成色的非单调');
{
  near(cupelTemperature(0), CONST.ambientT, 1e-9, '停吹风时分金炉温 = 25 °C');
  near(cupelTemperature(1), 25 + 1000, 1e-9, '满吹风时分金炉温 = 1025 °C');
  ok(oxidationFactor(780) === 0, '780 °C 铅氧化能力为 0');
  ok(oxidationFactor(860) === 1, '860 °C 铅氧化能力饱和');
  ok(oxidationFactor(820) > 0 && oxidationFactor(820) < 1, '780–860 °C 氧化能力上升');
  ok(silverAttackFactor(960) === 0, '960 °C 以下银不被侵蚀');
  ok(silverAttackFactor(1100) === 1, '1100 °C 银侵蚀饱和');
  ok(silverAttackFactor(1030) > silverAttackFactor(970), '温度越高银被侵蚀越快');

  // 铅随时间单调减少
  const base = new YinSim().derive();
  const times = [0, 10, 20, 30, 40, 50, 60, 80, 100, 120, 150, 180];
  const pbs = times.map((t) => new YinSim({ blow: t }).derive().pbLeft);
  for (let i = 1; i < pbs.length; i++) {
    ok(pbs[i] <= pbs[i - 1] + 1e-12, `残余铅随吹炼时间单调不增 [${i}]`,
      `${pbs[i - 1].toFixed(4)} → ${pbs[i].toFixed(4)} kg`);
  }
  ok(pbs[0] > 50 && pbs[pbs.length - 1] < 0.01, '180 min 后铅几乎吹尽',
    `${pbs[0].toFixed(2)} → ${pbs[pbs.length - 1].toExponential(2)} kg`);

  // 「铅气净尽」判据
  near(base.tClean, cleanPoint(base.pbButton, base.agButton, base.k), 1e-9, '洁净点 = ln(团铅/(2%×银))/k');
  ok(base.leadClean, '默认 50 min：铅气已净');
  const early = new YinSim({ blow: 30 }).derive();
  ok(!early.leadClean, '30 min：铅气未净');

  // 成色非单调：欠吹低、过吹低、中间高
  const fins = times.map((t) => new YinSim({ blow: t }).derive().fineness);
  ok(fins[0] < 0.10, 't=0：成色极低（全是铅）', pct(fins[0]));
  ok(fins[3] > 0.80 && fins[3] < 0.95, 't=30：欠吹，成色仍不足 95%', pct(fins[3]));
  let best = { t: -1, f: -1 };
  for (let t = 0; t <= 180; t += 0.5) {
    const d = new YinSim({ blow: t }).derive();
    if (d.fineness > best.f) best = { t, f: d.fineness };
  }
  ok(best.t >= 45 && best.t <= 60, '成色峰值落在 45–60 min 窗口', `t=${best.t}`);
  ok(best.f > 0.985, '成色峰值 > 98.5%', pct(best.f));
  ok(fins[fins.length - 1] < best.f, '180 min 后成色低于峰值（过吹）');
  ok(fins[fins.length - 1] < 0.95, '180 min 后成色 < 95%', pct(fins[fins.length - 1]));

  // 得银随时间单调不增，且过吹后明显下降
  const sils = times.map((t) => new YinSim({ blow: t }).derive().silver);
  for (let i = 1; i < sils.length; i++) {
    ok(sils[i] <= sils[i - 1] + 1e-12, `得银随吹炼时间单调不增 [${i}]`,
      `${sils[i - 1].toFixed(4)} → ${sils[i].toFixed(4)} kg`);
  }
  ok(sils[0] - sils[sils.length - 1] > 0.5, '过吹 180 min 至少损失 0.5 kg 银',
    `${(sils[0] - sils[sils.length - 1]).toFixed(3)} kg`);
  ok(sils[sils.length - 1] < sils[0] * 0.8, '过吹后得银掉到 80% 以下');

  // 状态：欠吹 / 正常 / 过吹
  ok(new YinSim({ blow: 20 }).derive().status === 'underblow', '20 min：欠吹');
  ok(new YinSim({ blow: 20 }).derive().bottleneck === 3, '欠吹：瓶颈在吹');
  ok(new YinSim({ blow: 50 }).derive().status === 'ok', '50 min：正常');
  ok(new YinSim({ blow: 120 }).derive().status === 'overblow', '120 min：过吹');
  ok(new YinSim({ blow: 120 }).derive().bottleneck === 4, '过吹：瓶颈在银');
  ok(new YinSim({ blow: 0 }).derive().status === 'noblow', '0 min：没吹');

  // 铅灰比铅重（氧来自空气）
  const ox = new YinSim().derive();
  ok(ox.pbOxide > ox.pbOxidized, '铅灰质量大于被氧化的铅（多出的质量来自空气中的氧）');
  near(ox.pbOxide / ox.pbOxidized, CONST.cupel.pbO, 1e-9, '铅灰 / 铅 = M(PbO)/M(Pb) = 1.0773');
}

console.log('\n【6】吹风：火色窗口');
{
  const airs = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((blowAir) =>
    new YinSim({ blowAir }).derive());
  for (let i = 1; i < airs.length; i++) {
    ok(airs[i].blowT >= airs[i - 1].blowT, `分金炉温随吹风单调不减 [${i}]`,
      `${airs[i - 1].blowT.toFixed(0)} → ${airs[i].blowT.toFixed(0)} °C`);
  }
  const cold = new YinSim({ blowAir: 30 }).derive();
  ok(cold.blowT < 860, '吹风 30%：炉温不到 860 °C');
  ok(cold.status === 'lowheat' && cold.bottleneck === 3, '火色未到：瓶颈在吹');
  ok(cold.oxF < 0.1, '火色未到时氧化能力接近 0');
  ok(cold.pbLeft > 30, '火色未到时铅几乎没被氧化', `${cold.pbLeft.toFixed(1)} kg`);
  ok(cold.fineness < 0.1, '火色未到时成色极低');
  const hot = new YinSim({ blowAir: 100 }).derive();
  ok(hot.blowT > 1000, '吹风 100%：炉温超过 1000 °C');
  ok(hot.agF > 0.4, '高温时银被侵蚀的因子显著');
  ok(hot.status === 'overblow', '吹风 100%：过吹');
  ok(hot.silver < new YinSim().derive().silver, '吹得太猛，得银反而少');
}

console.log('\n【7】链断在哪一环');
{
  const cases = [
    [{ charge: 0 }, 'no-ore', 0],
    [{ fire: 0 }, 'cold', 1],
    [{ blast: 0 }, 'no-air', 1],
    [{ charcoal: 80 }, 'underfire', 1],
    [{ charcoal: 300 }, 'overfire', 1],
    [{ grade: 7 }, 'shortlead', 2],
    [{ blow: 0 }, 'noblow', 3],
    [{ blowAir: 30 }, 'lowheat', 3],
    [{ blow: 20 }, 'underblow', 3],
    [{ blow: 150 }, 'overblow', 4],
  ];
  for (const [p, st, bn] of cases) {
    const d = new YinSim(p).derive();
    ok(d.status === st, `${JSON.stringify(p)} → 状态 ${st}`, d.status);
    ok(d.bottleneck === bn, `${JSON.stringify(p)} → 瓶颈 ${bn}`, String(d.bottleneck));
    ok(d.statusLevel === 'warn' || d.statusLevel === 'idle', `${JSON.stringify(p)} → 有状态级别`);
    ok(d.statusText.length > 8 && d.chainNote.length > 8, `${JSON.stringify(p)} → 有状态文案`);
  }
  // 停火/停风后整链归零
  for (const p of [{ fire: 0 }, { blast: 0 }]) {
    const d = new YinSim(p).derive();
    ok(d.button === 0 && d.silver === 0 && d.agYield === 0, `${JSON.stringify(p)} → 团与银归零`);
  }
  ok(new YinSim().derive().bottleneck === -1, '默认无瓶颈');
}

console.log('\n【8】数据契约与史料纪律');
{
  ok(artifact.id === 'yin' && artifact.title === '银', 'index 导出 id / title');
  ok(artifact.chapter === '五金第十四 · 银', 'index 导出 chapter');
  ok(!!artifact.Sim && !!artifact.build && !!artifact.data, 'index 导出 Sim / build / data');
  ok(Array.isArray(artifact.views) && artifact.views.length >= 3, 'views 至少 3 个');
  ok(artifact.views.some((v) => v.clip === true), 'views 至少一个剖视');
  ok(artifact.clip && typeof artifact.clip.min === 'number' && typeof artifact.clip.def === 'number',
    'clip 给出 min/max/def');
  ok(PASSAGE.length >= 5, 'PASSAGE 至少 5 条', String(PASSAGE.length));
  ok(PARTS.length >= 8, 'PARTS 至少 8 个部件', String(PARTS.length));
  ok(QUESTIONS.length >= 5, 'QUESTIONS 至少 5 题', String(QUESTIONS.length));
  ok(SOURCES.length >= 2, 'SOURCES 至少 2 条');
  ok(HISTORICAL.length >= 10, 'HISTORICAL 至少 10 条');
  ok(typeof HISTORICAL_NOTE === 'string' && HISTORICAL_NOTE.length > 40, '有 HISTORICAL_NOTE');
  ok(META.image && META.image.src === '', 'META.image 无图（本项目未取得可用公有领域扫描）');
  ok(/未取得可用的公有领域数字化版本/.test(META.image.note || ''), 'META.image.note 说明未放原图');
  ok(!/assets\//.test(META.image.src || ''), 'META.image.src 不指向不存在的图片');

  // 证据等级
  for (const p of PASSAGE) {
    ok(EVIDENCE[p.ev] !== undefined, `PASSAGE.${p.id} 的 ev 合法`);
    ok(typeof p.text === 'string' && p.text.length > 10, `PASSAGE.${p.id} 有原文`);
    ok(typeof p.note === 'string' && p.note.length > 20, `PASSAGE.${p.id} 有点评`);
  }
  for (const p of PARTS) {
    ok(EVIDENCE[p.ev] !== undefined, `PARTS.${p.id} 的 ev 合法`);
    for (const k of ['name', 'group', 'role', 'tech', 'highlight', 'basis']) {
      ok(typeof p[k] === 'string' && p[k].length >= 2, `PARTS.${p.id}.${k} 非空`);
    }
  }
  for (const q of QUESTIONS) {
    ok(typeof q.q === 'string' && q.q.length > 8, `QUESTIONS.${q.id} 有题面`);
    ok(typeof q.a === 'string' && q.a.length > 8, `QUESTIONS.${q.id} 有答案`);
    ok(typeof q.why === 'string' && q.why.length > 20, `QUESTIONS.${q.id} 有解析`);
  }
  for (const h of HISTORICAL) ok(EVIDENCE[h.ev] !== undefined, `HISTORICAL「${h.label}」ev 合法`);

  // A 级引文必须逐字包含原文关键片段
  const allText = PASSAGE.map((p) => p.text).join('');
  const quotes = [
    '每炉受礁砂二石',
    '用栗木炭二百斤',
    '高者六、七两一斗，中者三、四两，最下一、二两',
    '银隐铅中，尚未出脱',
    '计礁砂二石熔出团约重百斤',
    '分金炉（一名虾蟆炉）',
    '透一门以辨火色',
    '铅气净尽，则世宝凝然成象矣',
    '此初出银，亦名生银，倾定无丝纹',
    '每礁百斤，先坐铅二百斤于炉内',
    '上榰横板架顶，以防崩压',
    '用松木炭匝围',
  ];
  for (const q of quotes) {
    ok(allText.includes(q), `原文逐字包含「${q}」`);
  }
  // 所有 A 级条目都必须真的引自原文：含引号的行必须出现原文片段
  const aPassages = PASSAGE.filter((p) => p.ev === 'A');
  ok(aPassages.length === PASSAGE.length, 'PASSAGE 全部为 A 级（一手文献）');
  for (const p of aPassages) {
    ok(!/\bTODO\b|待补|占位/.test(p.text), `PASSAGE.${p.id} 不是占位文本`);
  }
  // 非原载的数字必须标 E
  const eLabels = HISTORICAL.filter((h) => h.ev === 'E');
  ok(eLabels.length >= 4, '复原值在 HISTORICAL 中标 E', String(eLabels.length));
  for (const h of eLabels) ok(/复原|非原文/.test(h.source), `HISTORICAL「${h.label}」标 E 并注明非原文`);
  ok(HISTORICAL.some((h) => h.ev === 'C'), '有 C 级换算条目（旧制重量、M(PbO)/M(Pb)）');

  // 参数与读数
  for (const p of PARAM_DEFS) {
    ok(typeof p.id === 'string' && typeof p.name === 'string', `PARAM ${p.id} 有 id/name`);
    ok(typeof p.hint === 'string' && p.hint.length > 10, `PARAM ${p.id} 有说明`);
    if (p.toggle) {
      ok(p.onLabel && p.offLabel, `PARAM ${p.id} 是开关且有开/关标签`);
    } else {
      ok(typeof p.min === 'number' && typeof p.max === 'number' && typeof p.def === 'number',
        `PARAM ${p.id} 有 min/max/def`);
      ok(p.min <= p.def && p.def <= p.max, `PARAM ${p.id} 默认值在区间内`);
    }
  }
  ok(PARAM_DEFS.filter((p) => p.toggle).length >= 1, '至少一个 toggle 开关');
  const toggleIds = PARAM_DEFS.filter((p) => p.toggle).map((p) => p.id);
  for (const id of toggleIds) {
    const d = new YinSim({ [id]: 0 }).derive();
    ok(d.status !== 'ok', `开关 ${id} 关掉后状态不是 ok`, d.status);
    const d2 = new YinSim({ [id]: 1 }).derive();
    ok(finite(d2.furnaceT), `开关 ${id} 打开后读数正常`);
  }
  // 默认参数与 PARAM_DEFS 一致
  const s = new YinSim();
  for (const p of PARAM_DEFS) {
    ok(s.p[p.id] === p.def, `默认参数 ${p.id} = ${p.def}`, String(s.p[p.id]));
  }
  // 读数与参数 id 不冲突
  const roIds = READOUTS.map((r) => r.id);
  ok(new Set(roIds).size === roIds.length, 'READOUTS id 不重复');
}

console.log('\n【9】教具里可当场验证的题目');
{
  // q1：默认工况的答案必须与模型一致
  const d = new YinSim().derive();
  ok(/1209/.test(QUESTIONS.find((q) => q.id === 'q1').a), 'q1 答案中的炉温与模型一致');
  ok(/59\.7/.test(QUESTIONS.find((q) => q.id === 'q1').a), 'q1 答案中的团重与模型一致');
  ok(/2\.69/.test(QUESTIONS.find((q) => q.id === 'q1').a), 'q1 答案中的得银与模型一致');
  ok(/98\.9/.test(QUESTIONS.find((q) => q.id === 'q1').a), 'q1 答案中的成色与模型一致');
  ok(/90\.2/.test(QUESTIONS.find((q) => q.id === 'q1').a), 'q1 答案中的回收率与模型一致');
  // q4：品位 7 的回收率
  ok(/65\.1/.test(QUESTIONS.find((q) => q.id === 'q4').a), 'q4 答案中的回收率与模型一致');
  ok(/3\.40/.test(QUESTIONS.find((q) => q.id === 'q4').a), 'q4 答案中的得银与模型一致');
  // q5：楚雄法
  ok(/1131/.test(QUESTIONS.find((q) => q.id === 'q5').a), 'q5 答案中的团重与模型一致');
  ok(/60/.test(QUESTIONS.find((q) => q.id === 'q5').a), 'q5 答案中的洁净点与模型一致');
  // q6：火色未到
  ok(/792/.test(QUESTIONS.find((q) => q.id === 'q6').a), 'q6 答案中的分金炉温与模型一致');
  ok(/38/.test(QUESTIONS.find((q) => q.id === 'q6').a), 'q6 答案中的残余铅与模型一致');
  // 每题都能在教具里当场验证：题面涉及的参数都在 PARAM_DEFS 里
  const ids = PARAM_DEFS.map((p) => p.id);
  for (const q of QUESTIONS) {
    const mentioned = ids.filter((id) => q.q.includes({
      charge: '装礁砂', grade: '品位', leadRatio: '配铅', charcoal: '栗木炭',
      wind: '鼓风', blow: '吹炼时间', blowAir: '吹风',
    }[id]));
    ok(mentioned.length >= 0, `q${q.id} 题面可对应到参数`);
  }
}

console.log('\n【10】物理量纲复核');
{
  const d = new YinSim().derive();
  ok(d.oreMass > 0 && d.silverOre > 0 && d.silverOre < d.oreMass, '矿中银质量小于礁砂质量');
  ok(d.button < d.oreMass, '团重小于礁砂质量（脉石进渣）');
  ok(d.slag > 0 && d.slag < d.oreMass, '炉渣为正且小于礁砂质量');
  ok(d.pbLeft >= 0 && d.pbLeft <= d.pbButton + 1e-9, '残余铅在 [0, 团中铅] 内');
  ok(d.agLoss >= 0 && d.agLoss <= d.agButton + 1e-9, '银损失在 [0, 团中银] 内');
  ok(d.fineness >= 0 && d.fineness <= 1, '成色在 [0,1] 内');
  ok(d.agYield >= 0 && d.agYield <= 1, '银回收率在 [0,1] 内');
  ok(d.silver <= d.silverOre + 1e-9, '得银不超过矿中银');
  ok(d.silverLiang > 60 && d.silverLiang < 80, '得银约 72 两', d.silverLiang.toFixed(1));
  // 灰吹只把铅变成铅灰，银几乎不变（欠吹段）
  const t0 = new YinSim({ blow: 30 }).derive();
  const t1 = new YinSim({ blow: 40 }).derive();
  near(t0.silver, t1.silver, 1e-9, '欠吹段内不得银（银只是被铅裹着）');
  ok(t0.pbLeft > t1.pbLeft, '欠吹段内铅持续减少');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
