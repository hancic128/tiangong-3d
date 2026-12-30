/** 炼铁仿真自检：node test/liantie.test.mjs */
import {
  LiantieSim, airFactorOf, fuelFactorOf, temperatureWindow, smooth,
  carbonAfterStir, brittleOf, burnFractionOf, carbonFactorOf,
} from '../src/artifacts/liantie/sim.js';
import {
  CONST, READOUTS, CHAIN, PARAM_DEFS, QUESTIONS, PASSAGE, PARTS,
  META, SOURCES, HISTORICAL,
} from '../src/artifacts/liantie/data.js';
import artifact from '../src/artifacts/liantie/index.js';

let fails = 0;
const ok = (c, l, x = '') => {
  console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`);
  if (!c) fails++;
};
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(6)} vs ${b.toFixed(6)})`);
const finite = (x) => typeof x === 'number' && Number.isFinite(x);

console.log('\n【1】默认参数、量纲与读数');
{
  const s = new LiantieSim();
  const d = s.derive();
  console.log(`    炉温 ${d.furnaceT.toFixed(0)} °C | 生铁 ${d.pigIron.toFixed(0)} kg | 熟铁 ${d.wroughtIron.toFixed(0)} kg`);
  console.log(`    含碳 ${d.carbon.toFixed(3)}% | 炉渣 ${d.slag.toFixed(0)} kg | 整链收率 ${(d.chainYield * 100).toFixed(1)}%`);
  near(d.airFactor, (0.65 / 0.80) * 1.15, 1e-12, '风量因子 a = air/(air+0.15)×1.15');
  near(d.fuelFactor, 1, 1e-12, '默认矿炭比 1.0 时燃料因子 = 1');
  near(d.furnaceT, 25 + 1350 * d.fuelFactor * d.airFactor, 1e-9, 'T = 25 + 1350·F·a');
  near(d.charcoal, 1200 / 1.0, 1e-9, '木炭 = 装矿 ÷ 矿炭比');
  near(d.pigIron, 1200 * 0.5 * 0.9, 1e-9, '生铁 = 矿×50%×90%');
  near(d.ironYield, 0.9, 1e-12, '出铁率 = 生铁 ÷ 矿中铁');
  near(d.slag, 1200 * 0.5 + 1200 * 0.04, 1e-9, '默认炉渣 = 脉石 600 + 灰分 48');
  near(d.carbon, 4.2 * Math.exp(-0.65 * (0.25 + 0.75 * 0.70) * 8), 1e-12, 'C = 4.2%·exp(−k·t)');
  near(d.wroughtIron, 540 * (1 - 0.042), 1e-9, '熟铁 = 生铁铁质量（默认不过炒、不欠炒）');
  near(d.chainYield, d.wroughtIron / 600, 1e-12, '整链收率 = 熟铁 ÷ 矿中铁');
  near(d.pigPerDay, d.pigIron * 6, 1e-9, '日出生铁 = 每炉生铁 × 6');
  near(d.wroughtPerDay, d.wroughtIron * 6, 1e-9, '日出生熟铁 = 每炉熟铁 × 6');
  ok(d.furnaceT > 1200 && d.furnaceT < 1400, '默认炉温落在 1200–1400 °C 平台');
  ok(d.pigIron > 500 && d.pigIron < 600, '默认每炉生铁在合理区间');
  ok(d.carbon < 0.1, '默认炒后含碳 < 0.1%（熟铁）');
  ok(d.wroughtIron > 500 && d.wroughtIron < 530, '默认每炉熟铁在合理区间');
  ok(d.chainYield > 0.8 && d.chainYield < 0.9, '默认整链收率在 80–90%');
  ok(d.status === 'ok' && d.statusLevel === 'ok' && d.bottleneck === -1, '默认状态 ok，无单一瓶颈');
  for (const r of READOUTS) ok(finite(d[r.id]), `derive 返回 READOUTS.${r.id}`);
  ok(Array.isArray(CHAIN) && CHAIN.length === 5, 'CHAIN 为五环');
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts 返回空数组');
  ok(READOUTS.find((r) => r.id === 'chainYield').scale === 100, '收率读数按百分比换算');
  ok(READOUTS.find((r) => r.id === 'ironYield').scale === 100, '出铁率读数按百分比换算');
}

console.log('\n【2】炉温公式、风量因子与温度窗口');
{
  near(airFactorOf(0), 0, 1e-12, '停风时风量因子 = 0');
  near(airFactorOf(1), 1, 1e-12, '满风时风量因子归一化为 1');
  near(fuelFactorOf(1), 1, 1e-12, '矿炭比 1.0 时燃料因子 = 1');
  near(fuelFactorOf(0.5), 1.2, 1e-12, '矿炭比 0.5 时燃料因子 = 1.2');
  near(fuelFactorOf(2), 0.75, 1e-12, '矿炭比 2.0 时燃料因子 = 0.75');

  const airs = [0, 10, 20, 30, 40, 50, 65, 80, 100].map((air) => new LiantieSim({ air }).derive());
  for (let i = 1; i < airs.length; i++) {
    ok(airs[i].furnaceT >= airs[i - 1].furnaceT, `炉温随风量单调不减 [${i}]`,
      `${airs[i - 1].furnaceT.toFixed(0)} → ${airs[i].furnaceT.toFixed(0)} °C`);
  }
  ok(airs[0].furnaceT === CONST.ambientT, '风量 0 时炉温 = 25 °C');
  ok(airs[2].pigIron === 0 && airs[2].status === 'underfire', '风量 20% 不足，欠火不出铁');
  ok(airs[4].pigIron > 0 && airs[4].status === 'edge', '风量 40% 刚过出铁门槛');
  ok(airs[8].furnaceT > 1300 && airs[8].pigIron === 540, '满风时炉温更高、生铁达上限');

  ok(temperatureWindow(1000) === 0, '温度窗口：1000 °C 为 0');
  ok(temperatureWindow(1050) === 0, '温度窗口：1050 °C 为 0');
  ok(temperatureWindow(1125) > 0 && temperatureWindow(1125) < 1, '温度窗口：1050–1200 上升');
  ok(temperatureWindow(1200) === 1, '温度窗口：1200 °C 到平台');
  ok(temperatureWindow(1300) === 1, '温度窗口：1300 °C 在平台');
  ok(temperatureWindow(1400) === 1, '温度窗口：1400 °C 仍在平台');
  ok(temperatureWindow(1500) > 0.35 && temperatureWindow(1500) < 1, '温度窗口：1400–1600 下降');
  ok(temperatureWindow(1600) === 0.35, '温度窗口：1600 °C 保底 0.35');
  ok(temperatureWindow(1800) === 0.35, '温度窗口：超过 1600 °C 保持保底');
  for (let T = 1051; T <= 1400; T += 5) {
    ok(temperatureWindow(T) >= temperatureWindow(T - 5) - 1e-12, `温度窗口在 1050–1400 非降 [${T}]`);
  }
  for (let T = 1405; T <= 1650; T += 5) {
    ok(temperatureWindow(T) <= temperatureWindow(T - 5) + 1e-12, `温度窗口在 1400–1600 非增 [${T}]`);
  }

  const ratioHigh = new LiantieSim({ ratio: 1.5 }).derive();
  const ratioLow = new LiantieSim({ ratio: 0.6 }).derive();
  ok(ratioHigh.furnaceT < CONST.heat.meltT && ratioHigh.pigIron === 0, '矿炭比 1.5：炉温不到门槛，生铁归零');
  ok(ratioLow.furnaceT > CONST.heat.winOptHighT && ratioLow.tempW < 1, '矿炭比 0.6：炉温越过平台进入过烧');
  ok(ratioHigh.status === 'starved' && ratioHigh.bottleneck === 1, '矿多炭少：瓶颈指向炭');
  ok(ratioLow.status === 'overburn' && ratioLow.bottleneck === 2, '过烧：瓶颈指向炉');
}

console.log('\n【3】矿炭比、出铁率与炉渣');
{
  const ratios = [0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.4, 1.5, 2.0];
  const list = ratios.map((ratio) => ({ ratio, ...new LiantieSim({ ratio }).derive() }));
  const base = list.find((x) => x.ratio === 1);
  for (const x of list) {
    near(x.charcoal, 1200 / x.ratio, 1e-9, `charcoal = ore/ratio [${x.ratio}]`);
    near(x.ironYield, x.pigIron / 600, 1e-12, `出铁率定义 [${x.ratio}]`);
    ok(x.pigIron + x.slag <= 1200 + x.charcoal + 1e-6, `物料不超投入 [${x.ratio}]`);
  }
  const best = list.reduce((m, x) => (x.pigIron > m.pigIron ? x : m), list[0]);
  ok(best.pigIron > 500, '存在可达 500 kg 以上的矿炭比区间', `${best.pigIron.toFixed(0)} kg`);
  ok(best.ratio >= 0.75 && best.ratio <= 1.1, '最佳矿炭比在 0.75–1.1 之间', String(best.ratio));
  ok(list.find((x) => x.ratio === 1.5).pigIron === 0, '矿炭比过大，生铁归零');
  ok(list.find((x) => x.ratio === 0.6).pigIron < base.pigIron, '矿炭比过小，生铁低于最佳值');
  ok(list.find((x) => x.ratio === 0.6).slag > base.slag, '矿炭比过小，炉渣高于最佳值');
  ok(list.find((x) => x.ratio === 1.5).slag > base.slag, '矿炭比过大，炉渣高于最佳值');
  ok(carbonFactorOf(1) === 1, '默认炭量因子 = 1');
  ok(carbonFactorOf(1.2) < 1, '矿炭比 1.2 时炭量因子开始下降');
  ok(carbonFactorOf(1.5) < carbonFactorOf(1.3), '矿炭比越大，炭量因子越低');
  ok(list.find((x) => x.ratio === 1.2).status === 'carbonshort', '矿炭比 1.2：温度够但炭量不足');
  ok(list.find((x) => x.ratio === 1.3).status === 'edge', '矿炭比 1.3：刚过门槛、窗口偏低');
}

console.log('\n【4】炒炼：脱碳、脆性与过炒铁损');
{
  ok(carbonAfterStir(0, 0.7) === CONST.pig.carbonPct, 't=0 时含碳 = 生铁 4.2%');
  const cs = [0, 2, 5, 8, 10, 20, 40].map((t) => carbonAfterStir(t, 0.7));
  for (let i = 1; i < cs.length; i++) {
    ok(cs[i] < cs[i - 1], `含碳随炒炼时间单调下降 [${i}]`, `${cs[i - 1].toFixed(3)} → ${cs[i].toFixed(3)}%`);
  }
  ok(brittleOf(0.05) === 0, '含碳 0.05% 不脆');
  ok(brittleOf(0.3) > 0 && brittleOf(0.3) < 1, '含碳 0.3% 仍有脆性');
  ok(brittleOf(0.6) === 1, '含碳 0.6% 完全脆');
  ok(brittleOf(0.3) < brittleOf(0.5), '含碳越高，脆性越大');

  near(burnFractionOf(0, 0.7), 0, 1e-12, '未炒时无过炒铁损');
  near(burnFractionOf(8, 0.7), 0, 1e-12, '默认 8 min 未进入过炒区');
  ok(burnFractionOf(20, 0.7) > 0, '20 min 开始明显过炒');
  ok(burnFractionOf(40, 0.7) > burnFractionOf(20, 0.7), '过炒铁损随时间继续增大');
  near(burnFractionOf(40, 0.7), 0.4 * smooth(10, 45, 40) * (0.4 + 0.6 * 0.7), 1e-12, '40 min 铁损达到该搅拌下的模型值');

  // 熟铁量对时间非单调：两端低、中间高
  let max = { t: -1, w: -1 };
  for (let t = 0; t <= 40; t += 0.5) {
    const d = new LiantieSim({ cook: t }).derive();
    if (d.wroughtIron > max.w) max = { t, w: d.wroughtIron };
  }
  const c0 = new LiantieSim({ cook: 0 }).derive();
  const c8 = new LiantieSim({ cook: 8 }).derive();
  const c10 = new LiantieSim({ cook: 10 }).derive();
  const c40 = new LiantieSim({ cook: 40 }).derive();
  ok(c0.wroughtIron === 0 && c0.brittle === 1, 't=0：完全脆，熟铁为 0');
  ok(c8.wroughtIron > 500 && c10.wroughtIron > 500, 't=8–10：熟铁接近峰值');
  ok(c40.wroughtIron < c10.wroughtIron, 't=40：过炒后熟铁反而下降');
  ok(max.t >= 7 && max.t <= 11, '熟铁峰值出现在 7–11 min 窗口', `t=${max.t}`);
  ok(c8.wroughtIron > c0.wroughtIron && c8.wroughtIron > c40.wroughtIron, '熟铁量对时间非单调');
  ok(c0.status === 'undercooked' && c0.bottleneck === 4, 't=0：欠炒，瓶颈在熟铁');
  ok(c8.status === 'ok' && c8.bottleneck === -1, 't=8：正常');
  ok(c40.status === 'overcooked' && c40.bottleneck === 4, 't=40：过炒，瓶颈在熟铁');

  const lowStir = new LiantieSim({ stir: 20 }).derive();
  const base = new LiantieSim({ stir: 70 }).derive();
  ok(lowStir.carbon > base.carbon, '搅拌弱，含碳更高');
  ok(lowStir.brittle > base.brittle, '搅拌弱，脆性更高');
  ok(lowStir.wroughtIron < base.wroughtIron, '搅拌弱，熟铁更少');
  ok(lowStir.status === 'undercooked', '搅拌不足使产品欠炒');
  near(lowStir.decarbK, 0.65 * (0.25 + 0.75 * 0.20), 1e-12, '脱碳速率随搅拌强度线性变化');
}

console.log('\n【5】整链收率与状态');
{
  const base = new LiantieSim().derive();
  const cases = [
    new LiantieSim({ ratio: 1.2 }).derive(),
    new LiantieSim({ cook: 5 }).derive(),
    new LiantieSim({ cook: 40 }).derive(),
  ];
  near(base.chainYield, base.ironYield * (1 - 0.042) * (1 - base.brittle) * (1 - base.burnLoss),
    1e-12, '默认：整链收率 = 出铁率 × 铁质量 × 韧性 × (1−铁损)');
  for (const d of cases) {
    near(d.chainYield, d.ironYield * (1 - 0.042) * (1 - d.brittle) * (1 - d.burnLoss),
      1e-12, '整链收率恒等式');
  }
  near(base.wroughtYield, (1 - base.brittle) * (1 - base.burnLoss), 1e-12, '炒炼收率 = 韧性 × (1−铁损)');
  near(base.chainYield, base.ironYield * base.wroughtYield * (1 - 0.042), 1e-12, '整链收率连乘');
  ok(cases[0].chainYield < base.chainYield, '矿炭比 1.2 时整链收率下降');
  ok(cases[1].chainYield < base.chainYield, '欠炒时整链收率下降');
  ok(cases[2].chainYield < base.chainYield, '过炒时整链收率下降');

  const cold = new LiantieSim({ fire: 0 }).derive();
  ok(cold.furnaceT === CONST.ambientT, '停火：炉温回到 25 °C');
  ok(cold.pigIron === 0 && cold.wroughtIron === 0 && cold.chainYield === 0, '停火：生铁/熟铁/收率归零');
  ok(cold.status === 'cold' && cold.statusLevel === 'idle' && cold.bottleneck === 2, '停火状态为 cold / 瓶颈在炉');

  const noAir = new LiantieSim({ blast: 0 }).derive();
  ok(noAir.furnaceT === CONST.ambientT && noAir.pigIron === 0, '停风：炉温与出铁归零');
  ok(noAir.status === 'no-air' && noAir.statusLevel === 'idle' && noAir.bottleneck === 2, '停风状态为 no-air / 瓶颈在炉');

  const noOre = new LiantieSim({ ore: 0 }).derive();
  ok(noOre.pigIron === 0 && noOre.charcoal === 0, '无矿：生铁与炭量归零');
  ok(noOre.status === 'no-ore' && noOre.statusLevel === 'idle' && noOre.bottleneck === 0, '无矿：瓶颈在矿');

  ok(PARAM_DEFS.some((p) => p.toggle), '至少一个 toggle 开关');
  ok(PARAM_DEFS.some((p) => p.toggle && p.id === 'fire'), '有起火/停火开关');
  ok(PARAM_DEFS.some((p) => p.toggle && p.id === 'blast'), '有鼓风/停风开关');
  for (const p of PARAM_DEFS) ok(p.def === new LiantieSim().p[p.id], `默认参数与 PARAM_DEFS 一致：${p.id}`);
}

console.log('\n【6】单位换算与史料接口');
{
  near(CONST.mingJinKg, 0.5968, 1e-12, '1 明斤≈0.5968 kg（C 级约数）');
  near(2000 * CONST.mingJinKg, 1193.6, 1e-9, '原文「二千余斤」≈1193.6 kg');
  ok(Math.abs(1200 - 2000 * CONST.mingJinKg) < 10, '默认装矿 1200 kg 与原文换算值接近');
  ok(CONST.pig.tapsPerDay === 6, '「每旦昼六时」取六次/日');
  ok(Math.abs(new LiantieSim().derive().pigPerDay / 1000 - 3.24) < 1e-9, '日出生铁 = 3.24 t（E 级换算）');

  ok(META.image.src === 'assets/liantie-tiangong.jpg', '插图文件为 assets/liantie-tiangong.jpg');
  ok(META.image.caption === '《天工开物》五金·生熟炼铁炉图', '插图 caption 正确');
  ok(META.image.credit.includes('书格') && META.image.credit.includes('CC BY 4.0'), '插图 credit 含书格与 CC BY 4.0');
  ok(META.image.credit.includes('法国国家图书馆藏涂本'), '插图 credit 注明法国国家图书馆藏涂本');
  ok(PASSAGE.length >= 5, '至少 5 条原文');
  for (const p of PASSAGE) {
    ok(!!p.text && !!p.note, `原文 ${p.id} 有 text 与 note`);
    ok(['A', 'B', 'C', 'D', 'E'].includes(p.ev), `原文 ${p.id} 的证据等级合法`);
  }
  ok(PASSAGE.some((p) => p.text.includes('出炉未炒则生，既炒则熟')), '原文含「出炉未炒则生，既炒则熟」');
  ok(PASSAGE.some((p) => p.text.includes('数人执持柳木棍')), '原文含方塘炒铁');
  ok(PASSAGE.some((p) => p.text.includes('污潮泥')), '原文含污潮泥');
  ok(QUESTIONS.length >= 5, '至少 5 道思考题');
  for (const q of QUESTIONS) {
    ok(!!q.q && !!q.a && !!q.why, `思考题 ${q.id} 有 q/a/why`);
  }
  ok(PARTS.length === 10, 'PARTS 十件，对应场景热点');
  const ids = PARTS.map((p) => p.id);
  ok(new Set(ids).size === ids.length, 'PARTS id 不重复');
  for (const p of PARTS) {
    ok(!!p.name && !!p.group && ['A', 'B', 'C', 'D', 'E'].includes(p.ev), `部件 ${p.id} 字段完整`);
  }
  ok(SOURCES.some((s) => s.url.includes('zh.wikisource.org')), '来源含维基文库');
  ok(HISTORICAL.some((h) => h.value.includes('一炉载土二千余斤')), '史料表含「一炉载土二千余斤」');
  ok(indices(artifact.views.map((v) => v.id), ['overview', 'section']), 'views 含 overview 与 section');
  ok(artifact.views.find((v) => v.id === 'section').clip === true, '剖视视角 clip:true');
  ok(artifact.clip && artifact.clip.min < artifact.clip.def && artifact.clip.def < artifact.clip.max, 'clip 范围包含默认值');
  ok(artifact.id === 'liantie' && artifact.chapter === '五金第十四 · 铁', '器物 id 与 chapter 正确');
}

function indices(a, b) { return b.every((x) => a.includes(x)); }

console.log('\n【7】步进、时间与相位');
{
  const s = new LiantieSim();
  s.step(0.5);
  ok(s.time === 0.5, 'step 推进 time');
  ok(s.theta > 0, '燃烧时 theta 推进');
  ok(s.omega > 0, '燃烧时 omega > 0');
  s.paused = true;
  const t0 = s.time, th0 = s.theta;
  s.step(1);
  ok(s.time === t0 && s.theta === th0, 'paused 时不推进');
  s.paused = false;
  s.timeScale = 2;
  s.step(0.5);
  near(s.time, t0 + 1, 1e-12, 'timeScale 按倍率推进');
  s.timeScale = 1;
  const before = s.derive();
  s.spinUp(60);
  ok(s.time >= 60, 'spinUp 推进时间');
  const after = s.derive();
  ok(after.furnaceT === before.furnaceT && after.wroughtIron === before.wroughtIron, 'spinUp 不改变准稳态读数');

  const cold = new LiantieSim({ fire: 0 });
  cold.step(1);
  ok(cold.omega === 0 && cold.theta === 0, '停火时机构不转');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
