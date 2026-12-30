/** 砻（稻谷脱壳）仿真自检：node test/long.test.mjs */
import fs from 'node:fs';
import {
  LongSim, hullFraction, breakageFraction, contactFraction,
} from '../src/artifacts/long/sim.js';
import {
  CONST, META, PASSAGE, PARTS, PARAM_DEFS, READOUTS, CHAIN,
  QUESTIONS, HISTORICAL, SOURCES,
} from '../src/artifacts/long/data.js';
import ART from '../src/artifacts/long/index.js';

let fails = 0;
const ok = (c, l, x = '') => {
  console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`);
  if (!c) fails++;
};
const near = (a, b, tol, l) => ok(
  Math.abs(a - b) <= tol, l, `(${a.toFixed(6)} vs ${b.toFixed(6)})`,
);
const TAU = Math.PI * 2;

console.log('\n【1】默认参数与读数');
{
  const s = new LongSim();
  const d = s.derive();
  console.log(`    脱壳率 ${(d.hulling * 100).toFixed(1)}% | 碎米率 ${(d.broken * 100).toFixed(2)}% | 整米率 ${(d.whole * 100).toFixed(1)}%`);
  console.log(`    砻谷量 ${d.throughput.toFixed(0)} kg/h | 上限 ${d.capacity.toFixed(0)} kg/h | 日砻谷 ${d.dayPaddy.toFixed(0)} kg/日`);
  console.log(`    砻寿 ${d.lifeShi} 石 | 换砻周期 ${d.lifeDays.toFixed(0)} 日 | 人力指数 ${d.labor.toFixed(2)}`);
  ok(d.status === 'ok', '默认工况状态正常', d.status);
  ok(d.statusLevel === 'ok', '默认 statusLevel = ok');
  ok(d.bottleneck === -1, '默认无瓶颈');
  ok(d.rpm === 60, '默认转速 60 转/分');
  ok(d.gap === 1.1 && d.moisture === 14 && d.size === 2.9, '默认齿隙 / 含水率 / 谷宽');
  ok(d.hulling > 0.85 && d.hulling < 0.95, '默认脱壳率在合理量级', d.hulling.toFixed(3));
  ok(d.broken > 0.02 && d.broken < 0.08, '默认碎米率较低', d.broken.toFixed(3));
  ok(d.whole > 0.80 && d.whole < 0.90, '默认整米率合理', d.whole.toFixed(3));
  ok(d.throughput === 120, '默认有效砻谷量 = 喂谷量 120 kg/h');
  near(d.capacity, 144, 1e-9, '默认木砻上限 = 2.4×60 = 144 kg/h');
  near(d.dayPaddy, 960, 1e-9, '默认日砻谷量 = 120×8 = 960 kg/日');
  ok(d.dayRice > 600 && d.dayRice < 750, '默认日得糙米合理', d.dayRice.toFixed(0));
  ok(d.dayHusk > 150 && d.dayHusk < 200, '默认日排谷壳合理', d.dayHusk.toFixed(0));
  ok(d.lifeShi === 2000, '默认木砻寿命取原文 2000 石');
  near(d.lifeDays, 125, 1e-9, '换砻周期 = 2000×60/960 = 125 日');
  ok(d.labor === 1, '默认木砻人力指数 1');
  for (const r of READOUTS) {
    ok(r.id in d, `READOUTS 有 ${r.id}`, String(d[r.id]));
  }
  ok(Object.values(d).every((v) => typeof v === 'string' || Number.isFinite(v)), 'derive() 数值无 NaN / Infinity');
  ok(d.statusText.length > 0 && d.chainNote.length > 0, 'statusText / chainNote 非空');
  ok(d.bottleneck >= -1 && d.bottleneck < CHAIN.length, 'bottleneck 在 CHAIN 下标范围');
  ok(['ok', 'warn', 'idle'].includes(d.statusLevel), 'statusLevel 为允许值');
}

console.log('\n【2】公式、量纲与物料衡算');
{
  const s = new LongSim();
  const d = s.derive();
  const C = CONST;
  near(contactFraction(2.9, 1.1), (2.9 - 1.1) / 2.9, 1e-12, '咬合度 c = (w−g)/w');
  near(contactFraction(1.1, 2.9), 0, 1e-12, '间隙大于谷宽时咬合度为 0');
  near(hullFraction({ rpm: 60, gap: 1.1, moisture: 14, size: 2.9 }), d.hulling, 1e-12, 'hullFraction 与 derive 一致');
  near(breakageFraction({ rpm: 60, gap: 1.1, moisture: 14, size: 2.9, earthen: 0 }), d.broken, 1e-12, 'breakageFraction 与 derive 一致');
  near(d.whole, d.hulling * (1 - d.broken), 1e-12, '整米率 = 脱壳率·(1−碎米率)');
  near(d.brownRice + d.husks + d.paddyReturn, d.throughput, 1e-9, '物料衡算：糙米 + 谷壳 + 回砻 = 砻谷量');
  near(d.brownRice, d.throughput * d.hulling * (1 - C.grain.huskFrac), 1e-9, '糙米 = 砻谷量·脱壳率·(1−谷壳率)');
  near(d.husks, d.throughput * d.hulling * C.grain.huskFrac, 1e-9, '谷壳 = 砻谷量·脱壳率·谷壳率');
  near(d.paddyReturn, d.throughput * (1 - d.hulling), 1e-9, '回砻谷 = 砻谷量·(1−脱壳率)');
  near(d.returnRate, 1 - d.hulling, 1e-12, '回砻率 = 1 − 脱壳率');
  near(d.dayPaddy, d.throughput * C.schedule.dayHours, 1e-9, '日砻谷量 = 小时砻谷量 × 日工作时数');
  near(d.dayRice, d.brownRice * C.schedule.dayHours, 1e-9, '日得糙米 = 小时糙米 × 日工作时数');
  near(d.dayHusk, d.husks * C.schedule.dayHours, 1e-9, '日排谷壳 = 小时谷壳 × 日工作时数');
  near(d.lifeDays * d.dayPaddy, d.lifeShi * C.schedule.kgPerShi, 1e-6, '换砻周期 × 日砻谷量 = 砻寿(石)·kgPerShi');
  near(d.capacity, C.capacity.kWood * d.rpm, 1e-12, '木砻上限 = kWood × rpm');
  near(d.throughput, Math.min(d.feed, d.capacity), 1e-12, '有效砻谷量 = min(喂谷量, 上限)');
  ok(d.drive > 0 && d.motion > 0 && d.hullMoist > 0, '诊断量 drive / motion / hullMoist 有效');
  ok(d.bGap >= 0 && d.bGap <= 1 && d.bRpm >= 0 && d.bRpm <= 1, '碎米分量在 [0,1]');
}

console.log('\n【3】转速：太快碎米、太慢脱不净（非单调）');
{
  const lo = new LongSim({ rpm: 20 }).derive();
  const mid = new LongSim({ rpm: 60 }).derive();
  const hi = new LongSim({ rpm: 100 }).derive();
  console.log(`    20 转/分：脱壳 ${(lo.hulling * 100).toFixed(1)}%，碎米 ${(lo.broken * 100).toFixed(1)}%`);
  console.log(`    60 转/分：脱壳 ${(mid.hulling * 100).toFixed(1)}%，碎米 ${(mid.broken * 100).toFixed(1)}%`);
  console.log(`    100 转/分：脱壳 ${(hi.hulling * 100).toFixed(1)}%，碎米 ${(hi.broken * 100).toFixed(1)}%`);
  ok(lo.hulling < mid.hulling && mid.hulling < hi.hulling, '脱壳率随转速单调上升');
  ok(hi.broken > mid.broken && mid.broken > lo.broken, '碎米率随转速上升');
  ok(lo.status === 'weak', '20 转/分：脱不净（weak）', lo.status);
  ok(hi.status === 'broken', '100 转/分：碎米多（broken）', hi.status);
  ok(hi.bottleneck === 2, '100 转/分瓶颈指向「糙米」（下标 2）');
  ok(lo.bottleneck === 1, '20 转/分瓶颈指向「砻」（下标 1）');

  let peak = { whole: -1, rpm: 0 };
  for (let rpm = 0; rpm <= 100; rpm += 0.5) {
    const x = new LongSim({ rpm }).derive();
    if (x.whole > peak.whole) peak = { whole: x.whole, rpm };
  }
  console.log(`    独立扫描：整米率峰值 ${(peak.whole * 100).toFixed(1)}% @ ${peak.rpm.toFixed(1)} 转/分`);
  ok(peak.rpm > 30 && peak.rpm < 90, '整米率峰值在中间转速');
  ok(lo.whole < peak.whole - 0.2, '低速端距峰值足够远');
  ok(hi.whole < peak.whole - 0.2, '高速端距峰值足够远');
  ok(mid.whole >= peak.whole * 0.99, '默认 60 转/分已接近最优', mid.whole.toFixed(4));

  const zero = new LongSim({ rpm: 0 }).derive();
  ok(zero.hulling === 0 && zero.broken === 0 && zero.whole === 0, '停转时脱壳、碎米、整米均为 0');
  ok(zero.status === 'stop' && zero.statusLevel === 'idle', '停转状态为 stop / idle');
  ok(zero.returnRate === 1, '停转时回砻率 100%');
}

console.log('\n【4】齿隙：太小压碎、太大碰不到（非单调）');
{
  const tight = new LongSim({ gap: 0.5 }).derive();
  const mid = new LongSim({ gap: 1.1 }).derive();
  const wide = new LongSim({ gap: 2.4 }).derive();
  console.log(`    0.5 mm：脱壳 ${(tight.hulling * 100).toFixed(1)}%，碎米 ${(tight.broken * 100).toFixed(1)}%`);
  console.log(`    1.1 mm：脱壳 ${(mid.hulling * 100).toFixed(1)}%，碎米 ${(mid.broken * 100).toFixed(1)}%`);
  console.log(`    2.4 mm：脱壳 ${(wide.hulling * 100).toFixed(1)}%，碎米 ${(wide.broken * 100).toFixed(1)}%`);
  ok(tight.hulling > mid.hulling && mid.hulling > wide.hulling, '脱壳率随间隙增大而下降');
  ok(tight.broken > mid.broken, '间隙过小 → 碎米率显著上升');
  ok(tight.status === 'broken', '0.5 mm：碎米多（broken）', tight.status);
  ok(wide.status === 'weak', '2.4 mm：脱不净（weak）', wide.status);
  ok(tight.bGap > 0.5, '齿隙过小时 bGap 占主导');

  let peak = { whole: -1, gap: 0 };
  for (let gap = 0.2; gap <= 2.8 + 1e-9; gap += 0.01) {
    const x = new LongSim({ gap }).derive();
    if (x.whole > peak.whole) peak = { whole: x.whole, gap };
  }
  console.log(`    独立扫描：整米率峰值 ${(peak.whole * 100).toFixed(1)}% @ ${peak.gap.toFixed(2)} mm`);
  ok(peak.gap > 0.7 && peak.gap < 1.6, '整米率峰值在中间间隙');
  const edgeLo = new LongSim({ gap: 0.2 }).derive();
  const edgeHi = new LongSim({ gap: 2.8 }).derive();
  ok(edgeLo.whole < peak.whole - 0.3, '间隙最小端整米率低');
  ok(edgeHi.whole < peak.whole - 0.3, '间隙最大端整米率低');
  ok(mid.whole >= peak.whole * 0.99, '默认 1.1 mm 已接近最优', mid.whole.toFixed(4));
}

console.log('\n【5】含水率与谷粒大小');
{
  const dry = new LongSim({ moisture: 9 }).derive();
  const wet = new LongSim({ moisture: 20 }).derive();
  const dryEarth = new LongSim({ moisture: 9, earthen: 1 }).derive();
  const wetEarth = new LongSim({ moisture: 20, earthen: 1 }).derive();
  const def = new LongSim().derive();
  console.log(`    木砻 9%：碎米 ${(dry.broken * 100).toFixed(1)}% | 20%：碎米 ${(wet.broken * 100).toFixed(1)}%`);
  console.log(`    土砻 9%：碎米 ${(dryEarth.broken * 100).toFixed(1)}% | 20%：碎米 ${(wetEarth.broken * 100).toFixed(1)}%`);
  ok(dry.broken > def.broken, '木砻：谷太干（9%）碎米率上升');
  ok(dryEarth.broken < def.broken, '土砻：干谷（9%）碎米率反而较低');
  ok(wetEarth.broken > wet.broken, '土砻：湿谷（20%）碎米率高于木砻');
  ok(wetEarth.broken > 0.25, '土砻 20%：碎米率显著升高', wetEarth.broken.toFixed(3));
  ok(wetEarth.status === 'wet', '土砻 20%：返潮告警（wet）', wetEarth.status);
  ok(wetEarth.bottleneck === 1, '土砻返潮瓶颈指向「砻」');
  ok(dry.hulling > def.hulling, '谷较干时脱壳率略高');
  ok(wet.hulling < def.hulling, '谷较湿时脱壳率略低');

  const small = new LongSim({ size: 2.2 }).derive();
  const big = new LongSim({ size: 3.4 }).derive();
  console.log(`    谷宽 2.2 → 3.4 mm：脱壳 ${(small.hulling * 100).toFixed(1)}% → ${(big.hulling * 100).toFixed(1)}%`);
  ok(big.hulling > def.hulling && def.hulling > small.hulling, '谷粒越宽越容易被齿咬住');
  ok(contactFraction(3.4, 1.1) > contactFraction(2.2, 1.1), '谷宽越大，咬合度越大');
}

console.log('\n【6】木砻 / 土砻开关：容量、寿命、用工与怕湿');
{
  const wood = new LongSim().derive();
  const earth = new LongSim({ earthen: 1 }).derive();
  const wood250 = new LongSim({ feed: 250 }).derive();
  const earth250 = new LongSim({ feed: 250, earthen: 1 }).derive();
  console.log(`    砻谷上限 ${wood.capacity} → ${earth.capacity} kg/h；砻寿 ${wood.lifeShi} → ${earth.lifeShi} 石`);
  console.log(`    换砻周期 ${wood.lifeDays.toFixed(1)} → ${earth.lifeDays.toFixed(1)} 日；人力指数 ${wood.labor} → ${earth.labor}`);
  near(earth.capacity, wood.capacity * CONST.capacity.earthMultiplier, 1e-9, '土砻容量 = 木砻 × 2');
  ok(earth.lifeShi === 200, '土砻寿命取原文 200 石');
  ok(earth.lifeDays < wood.lifeDays, '土砻换砻周期更短');
  ok(earth.labor < wood.labor, '土砻人力指数更低');
  ok(wood250.throughput === wood.capacity, '喂谷 250：木砻被上限卡住');
  ok(wood250.status === 'overload', '喂谷 250、木砻：喂得太快（overload）');
  ok(earth250.throughput === 250, '喂谷 250：土砻能接住全部');
  ok(earth250.status === 'ok', '喂谷 250、土砻：状态正常');
  ok(earth250.throughput > wood250.throughput, '大喂谷量下土砻显出容量优势');

  const wetWood = new LongSim({ moisture: 20 }).derive();
  const wetEarth = new LongSim({ moisture: 20, earthen: 1 }).derive();
  ok(wetEarth.broken > wetWood.broken * 3, '湿谷时土砻的碎米远多于木砻');
  ok(new LongSim({ earthen: 1 }).derive().broken < new LongSim().derive().broken, '默认含水率（14%）下土砻略少碎米');
}

console.log('\n【7】喂谷量、停机、空料斗与状态');
{
  const feed0 = new LongSim({ feed: 0 }).derive();
  ok(feed0.throughput === 0 && feed0.dayPaddy === 0 && feed0.dayRice === 0, '喂谷 0：产量为 0');
  ok(feed0.status === 'nofeed' && feed0.bottleneck === 0, '喂谷 0：瓶颈在「谷」');
  ok(feed0.hulling > 0, '喂谷 0 时脱壳率仍按机械参数显示');
  const stop = new LongSim({ rpm: 0 }).derive();
  ok(stop.throughput === 0 && stop.dayPaddy === 0, '转速 0：产量为 0');
  ok(stop.status === 'stop' && stop.bottleneck === 1, '转速 0：瓶颈在「砻」');
  const slow = new LongSim({ rpm: 30 }).derive();
  ok(slow.status === 'weak', '30 转/分（默认喂谷）：脱不净', slow.status);
  const overfeed = new LongSim({ rpm: 60, feed: 300 }).derive();
  ok(overfeed.status === 'overload' && overfeed.bottleneck === 1, '60 转/分、300 kg/h：喂得太快');
  ok(overfeed.throughput === overfeed.capacity, '超喂时有效砻谷量 = 上限');
  for (const p of [{}, { rpm: 0 }, { feed: 0 }, { earthen: 1, moisture: 20 }, { gap: 0.5 }, { gap: 2.8 }]) {
    const d = new LongSim(p).derive();
    ok(['ok', 'warn', 'idle'].includes(d.statusLevel), `statusLevel 合法 ${JSON.stringify(p)}`, d.statusLevel);
    ok(Number.isFinite(d.dayPaddy) && Number.isFinite(d.lifeDays), `产量/寿命有限 ${JSON.stringify(p)}`);
  }
}

console.log('\n【8】动力学接口');
{
  const s = new LongSim();
  const target = (s.p.rpm * TAU) / 60;
  s.spinUp(10);
  near(s.omega, target, 1e-3, 'spinUp 后 omega 达到目标转速');
  ok(s.theta > 0, 'theta 在转');
  ok(s.time > 0, 'time 在走');
  const t0 = s.time;
  s.paused = true;
  s.step(1 / 60);
  ok(s.time === t0, 'paused 时时间不推进');
  s.paused = false;
  s.step(1 / 60);
  ok(s.time > t0, '恢复后时间推进');
  const imp = s.drainImpacts();
  ok(Array.isArray(imp) && imp.length === 0, 'drainImpacts() 返回空数组');
  s.set('rpm', 80);
  ok(s.derive().rpm === 80, 'set() 能改参数');
  const s0 = new LongSim({ rpm: 0 });
  s0.spinUp(5);
  ok(s0.omega < 1e-6, '转速 0 预热后仍停转');
}

console.log('\n【9】数据契约');
{
  ok(META.title === '砻（脱壳）', 'META.title 为「砻（脱壳）」');
  ok(META.chapter === '粹精第四 · 攻稻', 'META.chapter 为「粹精第四 · 攻稻」');
  ok(META.image.src === 'assets/long-tiangong.jpg', '使用指定插图');
  ok(META.image.caption === '《天工开物》粹精·攻稻图', '插图 caption 正确');
  ok(META.image.credit === '原版木刻插图，数字化自书格 shuge.org（法国国家图书馆藏涂本），CC BY 4.0',
    '插图 credit 按要求署名');
  ok(META.image.credit.includes('CC BY 4.0') && !/AI|生成/.test(META.image.credit), '插图 credit 未标 AI 生成');

  ok(PASSAGE.length >= 5, '原文条目足够', String(PASSAGE.length));
  ok(PASSAGE.every((p) => p.ev === 'A'), '原文全部为 A 级');
  ok(PASSAGE.every((p) => p.text && p.note && p.sec), '原文每条都有 sec / text / note');
  ok(PASSAGE.some((p) => p.text.includes('凡稻去壳用砻，去膜用舂、用碾')), '收录「去壳用砻，去膜用舂、用碾」');
  ok(PASSAGE.some((p) => p.text.includes('两扇皆凿纵斜齿')), '收录木砻「两扇皆凿纵斜齿」');
  ok(PASSAGE.some((p) => p.text.includes('下合植笋穿贯上合')), '收录「下合植笋穿贯上合」');
  ok(PASSAGE.some((p) => p.text.includes('攻米二千余石')), '收录木砻「攻米二千余石」');
  ok(PASSAGE.some((p) => p.text.includes('其量倍于木砻')), '收录土砻「其量倍于木砻」');
  ok(PASSAGE.some((p) => p.text.includes('谷稍滋湿者，入其中即碎断')), '收录土砻怕湿');
  ok(PASSAGE.some((p) => p.text.includes('重复入砻')), '收录「谷未剖破者……重复入砻」');

  ok(PARTS.length >= 8, '部件数量足够', String(PARTS.length));
  ok(PARTS.every((p) => p.id && p.name && p.alias && p.group && p.ev
    && p.basis && p.role && p.tech && p.highlight), '部件字段齐全');
  ok(new Set(PARTS.map((p) => p.id)).size === PARTS.length, '部件 id 不重复');
  const params = Object.fromEntries(PARAM_DEFS.map((p) => [p.id, p]));
  for (const id of ['rpm', 'gap', 'moisture', 'size', 'feed']) {
    ok(!!params[id], `有参数 ${id}`);
  }
  ok(PARAM_DEFS.some((p) => p.toggle), '至少有一个 toggle 开关');
  ok(params.earthen && params.earthen.toggle === true, '「木砻 / 土砻」是 toggle');
  ok(params.earthen.onLabel === '土砻' && params.earthen.offLabel === '木砻', 'toggle 标签正确');
  ok(READOUTS.length >= 8, '读数数量足够', String(READOUTS.length));
  ok(READOUTS.every((r) => /（[AE]）$/.test(r.label)), '读数标签标明 A 或 E');
  ok(QUESTIONS.length >= 5, '思考题至少 5 道', String(QUESTIONS.length));
  ok(QUESTIONS.every((q) => q.q && q.a && q.why), '思考题字段齐全');
  ok(HISTORICAL.length >= 8, '史料条目足够', String(HISTORICAL.length));
  ok(HISTORICAL.every((h) => h.ev === 'A' && h.label && h.value && h.source), '史料表为 A 级且字段齐全');
  ok(SOURCES.some((s) => s.url.includes('wikisource.org')), '列出维基文库底本');
  ok(SOURCES.some((s) => s.url.includes('shuge.org')), '列出自格图像来源');
  ok(CHAIN.includes('谷') && CHAIN.includes('砻') && CHAIN.includes('糙米') && CHAIN.includes('米'),
    '传送链包含谷 → 砻 → 糙米 → 米');

  ok(ART.id === 'long' && ART.title === '砻（脱壳）' && ART.chapter === '粹精第四 · 攻稻', 'index 的 id / title / chapter 正确');
  ok(Array.isArray(ART.views) && ART.views.some((v) => v.clip === true), 'views 含剖视');
  ok(ART.clip && Number.isFinite(ART.clip.min) && Number.isFinite(ART.clip.max) && Number.isFinite(ART.clip.def),
    'clip 提供 min / max / def');
  ok(typeof ART.Sim === 'function' && typeof ART.build === 'function', 'index 导出 Sim 与 build');

  const buildSrc = fs.readFileSync(
    new URL('../src/artifacts/long/build.js', import.meta.url), 'utf8',
  );
  const hsIds = [...buildSrc.matchAll(/addHotspot\('([^']+)'/g)].map((m) => m[1]);
  ok(hsIds.length === PARTS.length, 'hotspot 数量与 PARTS 一致', `${hsIds.length} vs ${PARTS.length}`);
  for (const p of PARTS) ok(hsIds.includes(p.id), `hotspot 覆盖部件 ${p.id}`);
  ok(buildSrc.includes('setClipping') && buildSrc.includes('onParam'), 'build 提供 setClipping / onParam');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
