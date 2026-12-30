/** 造白糖仿真自检：node test/zaotang.test.mjs */
import { ZaotangSim } from '../src/artifacts/zaotang/sim.js';
import {
  CONST, READOUTS, CHAIN, PASSAGE, PARTS, PARAM_DEFS, QUESTIONS, META,
  HISTORICAL, SOURCES, HISTORICAL_NOTE,
} from '../src/artifacts/zaotang/data.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(4)} vs ${b.toFixed(4)})`);

const extAt = (n) => new ZaotangSim({ passes: n }).derive().juiceRate;
const boilAt = (fire) => new ZaotangSim({ fire }).derive().boilYield;

console.log('\n【1】默认参数与数据契约');
{
  const s = new ZaotangSim();
  const d = s.derive();
  console.log(`    出汁率 ${(d.juiceRate * 100).toFixed(1)}% | 糖汁 ${d.juicePerDay.toFixed(1)} kg/日 | 白糖 ${d.whiteSugar.toFixed(1)} kg/日`);
  console.log(`    熬后 ${(d.brix * 100).toFixed(1)} °Bx | 收率 ${(d.boilYield * 100).toFixed(0)}% | 结晶 ${(d.crystalRate * 100).toFixed(0)}% | 脱色 ${(d.decolorRate * 100).toFixed(0)}%`);
  console.log(`    瓶颈 ${d.bottleneck} | ${d.statusLevel} | ${d.statusText}`);
  for (const r of READOUTS) ok(Number.isFinite(d[r.id]), `读数 ${r.id} 有有限值`, String(d[r.id]));
  ok(d.juiceRate > 0.49 && d.juiceRate < 0.50, '默认出汁率约 49.4%', d.juiceRate.toFixed(4));
  ok(d.whiteSugar > 23 && d.whiteSugar < 24, '默认日产白糖约 23.5 kg', d.whiteSugar.toFixed(2));
  ok(d.sugarYield > 0.047 && d.sugarYield < 0.0471, '默认白糖得率约 4.7%', d.sugarYield.toFixed(5));
  near(d.pressCap, CONST.press.baseCanePerDay / s.p.passes, 1e-9, '榨蔗产能 = 900 / 压榨次数');
  ok(d.statusLevel === 'ok', '默认状态正常', d.statusLevel);
  ok(d.bottleneck === 1, '默认瓶颈在榨汁', String(d.bottleneck));
  ok(d.statusText.includes('榨汁限产'), '默认状态文案指向榨汁');

  ok(CHAIN.length === 5, 'CHAIN 五环', String(CHAIN.length));
  ok(JSON.stringify(CHAIN) === JSON.stringify(['甘蔗', '榨汁', '熬糖', '瓦溜', '糖霜']), 'CHAIN 与任务约定一致');
  ok(PARTS.length === 10, 'PARTS 十项', String(PARTS.length));
  ok(PARTS.every((p) => p.id && p.name && p.role && p.basis && p.tech && p.highlight), 'PARTS 字段齐全');
  ok(PARTS.every((p) => ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), 'PARTS 证据等级合法');
  ok(PASSAGE.length >= 9 && PASSAGE.every((p) => p.text && p.note && p.ev), 'PASSAGE 均带 note 与 ev');
  ok(PASSAGE.every((p) => ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), 'PASSAGE 证据等级合法');
  for (const name of ['蔗种', '蔗品', '造糖', '造白糖', '造兽糖', '蜂蜜', '饴饧']) {
    ok(PASSAGE.some((p) => p.sec.includes(name)), `PASSAGE 覆盖「${name}」`);
  }
  ok(QUESTIONS.length >= 5 && QUESTIONS.every((q) => q.q && q.a && q.why), '思考题 ≥5 且带 a/why');
  ok(PARAM_DEFS.some((p) => p.toggle), '至少一个 toggle 开关');
  ok(PARAM_DEFS.find((p) => p.id === 'clay')?.toggle === true, '黄泥水是 toggle');
  ok(META.title === '造白糖' && META.chapter === '甘嗜第六', '标题与篇名正确');
  ok(META.image.src === 'assets/tang-tiangong.png', 'META.image.src 正确');
  ok(META.image.caption === '《天工开物》甘嗜·澄结糖霜瓦器图', '插图 caption 正确');
  ok(META.image.credit === '原版木刻插图（公有领域）；数字图像来自识典古籍所载 CADAL02095376 明刊本扫描', '插图 credit 按要求署名');
  ok(SOURCES.some((s) => s.url && s.url.includes('zh.wikisource.org')), '有维基文库来源');
  ok(SOURCES.some((s) => s.cite.includes('识典古籍')), '有识典古籍来源');
  ok(HISTORICAL.length >= 10 && HISTORICAL.every((h) => h.ev === 'A'), '史料表均 A 级');
  ok(/E 级/.test(HISTORICAL_NOTE), '史料说明区分 A/E');
}

console.log('\n【2】榨汁：出汁率递增，糖车日处理量递减');
{
  const e1 = extAt(1), e2 = extAt(2), e3 = extAt(3);
  console.log(`    η(1)=${(e1 * 100).toFixed(1)}% η(2)=${(e2 * 100).toFixed(1)}% η(3)=${(e3 * 100).toFixed(1)}%`);
  ok(e1 < e2 && e2 < e3, '压榨次数越多，出汁率越高');
  near(e1, CONST.juice.maxFrac * (1 - Math.pow(1 - CONST.juice.extractPerPass, 1)), 1e-12, 'η(1) 公式');
  near(e2, CONST.juice.maxFrac * (1 - Math.pow(1 - CONST.juice.extractPerPass, 2)), 1e-12, 'η(2) 公式');
  near(e3, CONST.juice.maxFrac * (1 - Math.pow(1 - CONST.juice.extractPerPass, 3)), 1e-12, 'η(3) 公式');

  const a = new ZaotangSim({ passes: 1 }), b = new ZaotangSim({ passes: 2 }), c = new ZaotangSim({ passes: 3 });
  const da = a.derive(), db = b.derive(), dc = c.derive();
  ok(da.pressCap > db.pressCap && db.pressCap > dc.pressCap, '压榨次数越多，糖车日处理甘蔗越少');
  near(da.pressCap, 900, 1e-9, '1 次压榨产能 900 kg/日');
  near(dc.pressCap, 300, 1e-9, '3 次压榨产能 300 kg/日');
  near(db.juicePerDay, Math.min(500, 450) * extAt(2), 1e-9, '日榨汁 = min(甘蔗量, 产能) × 出汁率');
  ok(db.juicePerDay > da.juicePerDay && db.juicePerDay > dc.juicePerDay, '默认甘蔗量下，2 次压榨日榨汁最多',
    `${da.juicePerDay.toFixed(1)} / ${db.juicePerDay.toFixed(1)} / ${dc.juicePerDay.toFixed(1)}`);
  ok(da.bottleneck === 0, '1 次压榨时瓶颈回到甘蔗', String(da.bottleneck));
  ok(dc.bottleneck === 1, '3 次压榨时瓶颈在糖车', String(dc.bottleneck));
}

console.log('\n【3】火候窗口：熬糖收率非单调');
{
  const y30 = boilAt(30), y50 = boilAt(50), y70 = boilAt(70), y90 = boilAt(90), y100 = boilAt(100);
  console.log(`    30% ${(y30 * 100).toFixed(1)}% | 50% ${(y50 * 100).toFixed(1)}% | 70% ${(y70 * 100).toFixed(1)}% | 90% ${(y90 * 100).toFixed(1)}% | 100% ${(y100 * 100).toFixed(1)}%`);
  ok(y70 > y50 && y50 > y30, '窗口内高于欠火端');
  ok(y70 > y90 && y90 > y100, '窗口内高于过火端');
  near(y70, 1, 1e-12, '默认 70% 正在峰值平台');
  near(y100, 0, 1e-12, '100% 过火，收率归零');

  const s70 = new ZaotangSim({ fire: 70 });
  const d = s70.derive();
  const F = 0.70;
  const brix = CONST.boil.brix0 +
    (CONST.boil.brixMax - CONST.boil.brix0) * (1 - Math.exp(-F / CONST.boil.brixTau));
  near(d.brix, brix, 1e-12, '熬后浓度公式');
  near(d.brix * 100, 74.23, 0.02, '默认熬后浓度约 74.2 °Bx');
  near(d.crystalFrac, 1, 1e-12, '默认已在充分结晶区');
  near(d.burn, 0, 1e-12, '默认尚未焦化');

  let best = { f: 0, y: 0 };
  for (let f = 30; f <= 100; f += 0.25) {
    const y = boilAt(f);
    if (y > best.y) best = { f, y };
  }
  ok(best.f >= 67 && best.f <= 80, '数值扫描峰值落在 70% 附近', `${best.f}%`);
  ok(new ZaotangSim({ fire: 50 }).derive().status === 'underfire', '50% 判欠火');
  ok(new ZaotangSim({ fire: 90 }).derive().status === 'overfire', '90% 判过火');
  ok(new ZaotangSim({ fire: 70 }).derive().statusLevel === 'ok', '70% 状态正常');
}

console.log('\n【4】黄泥水开关：不加只能得黄糖');
{
  const no = new ZaotangSim({ clay: 0 }).derive();
  const zeroAmt = new ZaotangSim({ clay: 1, clayAmt: 0 }).derive();
  const mid = new ZaotangSim({ clay: 1, clayAmt: 60 }).derive();
  const high = new ZaotangSim({ clay: 1, clayAmt: 100 }).derive();
  console.log(`    无黄泥水: 结晶糖 ${no.crystalSugar.toFixed(1)} / 白糖 ${no.whiteSugar.toFixed(1)} / 黄糖 ${no.brownSugar.toFixed(1)}`);
  console.log(`    60%: 脱色 ${(mid.decolorRate * 100).toFixed(1)}% / 白糖 ${mid.whiteSugar.toFixed(1)} | 100%: 脱色 ${(high.decolorRate * 100).toFixed(1)}% / 白糖 ${high.whiteSugar.toFixed(1)}`);
  near(no.decolorRate, 0, 1e-12, '无黄泥水脱色率 0');
  near(no.whiteSugar, 0, 1e-12, '无黄泥水白糖 0');
  ok(no.crystalSugar > 30, '无黄泥水仍有结晶糖', no.crystalSugar.toFixed(2));
  near(no.brownSugar, no.crystalSugar, 1e-12, '无黄泥水时结晶糖全为黄糖');
  ok(no.statusLevel === 'warn' && no.bottleneck === 4, '无黄泥水告警并指向糖霜', `${no.statusLevel}/${no.bottleneck}`);
  ok(no.statusText.includes('黄糖'), '无黄泥水状态文案说明只出黄糖');
  near(zeroAmt.whiteSugar, 0, 1e-12, '黄泥水量为 0 等同于不加');
  ok(mid.whiteSugar > 0 && mid.whiteSugar < mid.crystalSugar, '加黄泥水后白糖为正且小于结晶糖');
  ok(high.decolorRate > mid.decolorRate, '黄泥水量越多脱色越充分');
  near(mid.whiteSugar, mid.crystalSugar * mid.whiteFrac, 1e-12, '白糖 = 结晶糖 × 脱色率');
  ok(mid.bottleneck === 1 && mid.statusLevel === 'ok', '加黄泥水后默认状态恢复');
  ok(new ZaotangSim({ clay: 1, clayAmt: 5 }).derive().status === 'weakclay', '黄泥水太少判 weakclay');
}

console.log('\n【5】瓦溜滴漏：时间越长，一批越多、日批数越少');
{
  const a = new ZaotangSim({ dripHours: 6 }).derive();
  const b = new ZaotangSim({ dripHours: 18 }).derive();
  const c = new ZaotangSim({ dripHours: 30 }).derive();
  console.log(`    6h  ${(a.crystalRate * 100).toFixed(0)}% / ${a.batches.toFixed(2)} 批 / ${a.dripCap.toFixed(0)} kg汁 / 白糖 ${a.whiteSugar.toFixed(1)}`);
  console.log(`    18h ${(b.crystalRate * 100).toFixed(0)}% / ${b.batches.toFixed(2)} 批 / ${b.dripCap.toFixed(0)} kg汁 / 白糖 ${b.whiteSugar.toFixed(1)}`);
  console.log(`    30h ${(c.crystalRate * 100).toFixed(0)}% / ${c.batches.toFixed(2)} 批 / ${c.dripCap.toFixed(0)} kg汁 / 白糖 ${c.whiteSugar.toFixed(1)}`);
  near(a.crystalRate, 1 - Math.exp(-6 / CONST.drip.tauHours), 1e-12, '6h 结晶率公式');
  near(b.crystalRate, 1 - Math.exp(-18 / CONST.drip.tauHours), 1e-12, '18h 结晶率公式');
  near(c.crystalRate, 1 - Math.exp(-30 / CONST.drip.tauHours), 1e-12, '30h 结晶率公式');
  ok(a.crystalRate < b.crystalRate && b.crystalRate < c.crystalRate, '滴得越久，一批结晶率越高');
  near(a.batches, 24 / (6 + CONST.drip.handlingHours), 1e-12, '6h 日批数公式');
  near(b.batches, 24 / (18 + CONST.drip.handlingHours), 1e-12, '18h 日批数公式');
  near(c.batches, 24 / (30 + CONST.drip.handlingHours), 1e-12, '30h 日批数公式');
  ok(a.dripCap > b.dripCap && b.dripCap > c.dripCap, '滴得越久，瓦溜日产能越低');
  ok(b.whiteSugar > a.whiteSugar && b.whiteSugar > c.whiteSugar, '18h 的日产白糖高于 6h 与 30h');
  ok(a.bottleneck === 3, '6h 判结晶不足，瓶颈在瓦溜', String(a.bottleneck));
  ok(c.bottleneck === 3, '30h 瓦溜产能不足，瓶颈在瓦溜', String(c.bottleneck));
}

console.log('\n【6】整链瓶颈：四环取最小');
{
  const cases = [
    { p: {}, expect: 1, key: '默认' },
    { p: { cane: 400 }, expect: 0, key: '甘蔗 400' },
    { p: { cane: 800, passes: 1, dripHours: 12 }, expect: 2, key: '甘蔗 800/1次/12h' },
    { p: { dripHours: 30 }, expect: 3, key: '滴漏 30h' },
  ];
  for (const cs of cases) {
    const d = new ZaotangSim(cs.p).derive();
    console.log(`    ${cs.key}: 瓶颈 ${d.bottleneck} (${d.status}) | 糖汁 ${d.juicePerDay.toFixed(1)} | 白糖 ${d.whiteSugar.toFixed(1)}`);
    ok(d.bottleneck === cs.expect, `${cs.key} 瓶颈 = ${cs.expect}`, String(d.bottleneck));
  }
  const zero = new ZaotangSim({ cane: 0 }).derive();
  ok(zero.bottleneck === 0 && zero.statusLevel === 'idle' && zero.whiteSugar === 0, '没有甘蔗时链停住');
  const noClay = new ZaotangSim({ clay: 0 }).derive();
  ok(noClay.bottleneck === 4, '无黄泥水时指向糖霜', String(noClay.bottleneck));
}

console.log('\n【7】质量守恒与单位换算');
{
  const s = new ZaotangSim();
  const d = s.derive();
  const ext = d.juiceRate;
  const processed = Math.min(s.p.cane, d.pressCap);
  near(d.juicePerDay, processed * ext, 1e-9, '日榨汁 = 实际处理甘蔗 × 出汁率');
  near(d.sugarIn, d.dripFeed * CONST.juice.sugarFrac, 1e-12, '糖汁含糖 = 入溜汁 × 16%');
  near(d.crystalSugar, d.sugarIn * d.boilYield * d.crystalRate, 1e-12, '结晶糖 = 含糖 × 熬糖收率 × 结晶率');
  near(d.whiteSugar, d.crystalSugar * d.decolorRate, 1e-12, '白糖 = 结晶糖 × 脱色率');
  near(d.brownSugar, d.crystalSugar - d.whiteSugar, 1e-12, '黄糖 = 结晶糖 − 白糖');
  near(d.sugarYield, d.whiteSugar / s.p.cane, 1e-12, '白糖得率 = 白糖 / 甘蔗');
  near(d.canePerSugar, s.p.cane / d.whiteSugar, 1e-9, '甘蔗单耗 = 甘蔗 / 白糖');
  near(d.dripCap, CONST.drip.batchJuiceKg * d.batches, 1e-9, '瓦溜产能 = 每批 × 日批数');
  near(d.limePerDay, d.boilFeed * CONST.lime.kgPerKgJuice, 1e-12, '石灰用量 = 入锅汁 × 石灰/汁');
  near(d.limePerDay, 0.7417, 0.0002, '默认日耗石灰约 0.74 kg');
  near(CONST.lime.kgPerKgJuice, (0.5 / 100) * 0.70 / 1.05, 1e-15, '1石=100升、5合=0.5升的石灰折算');
  near(CONST.lime.kgPerKgJuice * 1000, 3.3333, 0.0002, '每 1000 kg 蔗汁约 3.3 kg 石灰');
  ok(CONST.lime.shiL === 100 && CONST.lime.heL === 0.5, '1石=100升、5合=0.5升');
  ok(d.sugarIn > d.whiteSugar, '糖汁含糖应大于最终白糖');
  ok(d.crystalSugar >= d.whiteSugar, '结晶糖应不少于白糖');
  ok(READOUTS.find((r) => r.id === 'brix').scale === 100, 'brix 读数按 100 倍显示');
  ok(READOUTS.find((r) => r.id === 'juiceRate').scale === 100, '出汁率读数按 100 倍显示');
}

console.log('\n【8】步进、预热与暂停');
{
  const s = new ZaotangSim();
  const t0 = s.time;
  s.step(1);
  ok(s.time > t0, 'step 推进 time');
  ok(s.theta > 0 && s.omega > 0, 'step 推进 theta/omega', `θ=${s.theta.toFixed(2)} ω=${s.omega.toFixed(2)}`);
  near(s.time, 1, 1e-12, 'timeScale=1 时步进 1 秒');
  const th1 = s.theta;
  s.paused = true;
  s.step(2);
  near(s.theta, th1, 1e-12, '暂停后 theta 不动');
  s.paused = false;
  s.timeScale = 2;
  const t1 = s.time;
  s.step(1);
  near(s.time, t1 + 2, 1e-12, 'timeScale=2 时 1 秒走 2 秒');
  const n = new ZaotangSim();
  n.spinUp(60);
  ok(n.time >= 59.9, '预热推进时间', n.time.toFixed(2));
  ok(n.theta >= 0 && n.theta < Math.PI * 2, 'theta 保持在 [0, 2π)');
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts 返回空数组');
}

console.log('\n【9】几何与模型常量自洽');
{
  const m = CONST.layout.mill;
  const dr = CONST.layout.drip;
  ok(m.topY > m.bottomY, '上板高于下板');
  ok(m.longTopY > m.gearY && m.gearY > m.topY, '齿轮在顶板之上、长轴之下');
  ok(m.beamY > m.topY && m.beamY < m.longTopY, '犁担在顶板与长轴顶之间');
  ok(m.beamLen > m.oxRadius, '犁担比牛道半径长');
  ok(m.boardWid > 2 * m.rollerDZ + 2 * m.longR, '两辊能装进上板宽度');
  ok(dr.vatR > dr.coneRTop, '瓦溜上口小于大缸口');
  ok(dr.coneRTop > dr.coneRBot, '瓦溜上宽下尖');
  ok(dr.coneBaseY > dr.vatH, '瓦溜坐在缸口之上');
  ok(dr.frameY > dr.vatH && dr.frameY < dr.coneBaseY, '木架在缸口与瓦溜底之间');
  ok(dr.coneBaseY + dr.coneH > dr.coneBaseY, '瓦溜高度为正');
  ok(dr.sugarPile.x !== dr.brownPile.x || dr.sugarPile.z !== dr.brownPile.z, '白糖堆与黄糖堆位置分开');
  ok(CONST.layout.field.stalks > 0 && CONST.layout.field.w > 0, '蔗田有蔗');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
