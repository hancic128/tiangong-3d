/** 风车（扬谷）仿真自检：node test/fengche.test.mjs */
import fs from 'node:fs';
import { FengcheSim, terminalVelocity } from '../src/artifacts/fengche/sim.js';
import {
  CONST, META, PASSAGE, PARTS, PARAM_DEFS, READOUTS, CHAIN,
  QUESTIONS, HISTORICAL, SOURCES,
} from '../src/artifacts/fengche/data.js';

let fails = 0;
const ok = (c, l, x = '') => {
  console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`);
  if (!c) fails++;
};
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(4)} vs ${b.toFixed(4)})`);
const TAU = Math.PI * 2;

console.log('\n【1】默认参数');
{
  const s = new FengcheSim();
  const d = s.derive();
  console.log(`    风量 ${d.qAir.toFixed(2)} m³/min | 风速 ${d.vAir.toFixed(2)} m/s | 有效分离率 ${(d.sep * 100).toFixed(1)}%`);
  console.log(`    谷损率 ${(d.loss * 100).toFixed(1)}% | 处理量 ${d.throughput.toFixed(0)} kg/h | 风选上限 ${d.feedCap.toFixed(0)} kg/h`);
  console.log(`    最佳转速 ${d.bestRpm.toFixed(1)} 转/分 | 最佳分离率 ${(d.sepBest * 100).toFixed(1)}% | 摇柄功率 ${d.fanPower.toFixed(1)} W`);
  ok(d.status === 'ok', '默认工况状态正常', d.status);
  ok(d.bottleneck === -1, '默认工况无瓶颈');
  ok(d.statusLevel === 'ok', '默认 statusLevel 为 ok');
  ok(d.rpm === 55, '默认转速 55 转/分');
  ok(d.qAir > 15 && d.qAir < 20, '默认风量合理', d.qAir.toFixed(2));
  ok(d.vAir > 4 && d.vAir < 6, '默认风速在秕/谷终速之间', d.vAir.toFixed(2));
  ok(d.sep > 0.7 && d.sep < 0.85, '默认有效分离率合理', d.sep.toFixed(3));
  ok(d.loss > 0 && d.loss < 0.1, '默认谷损率较低', d.loss.toFixed(3));
  ok(d.throughput > 200 && d.throughput < 240, '默认处理量接近进料', d.throughput.toFixed(0));
  ok(d.feedCap > d.throughput, '默认风选上限高于进料');
  ok(d.fanPower > 0 && d.fanPower < CONST.human.power, '默认摇柄功率在一人持续出力以内', d.fanPower.toFixed(1));
  ok(d.bestRpm > 30 && d.bestRpm < 90, '默认最佳转速落在滑杆范围内', d.bestRpm.toFixed(1));
  ok(d.sepBest >= d.sep, '最佳分离率不低于当前');
  for (const r of READOUTS) {
    ok(r.id in d, `READOUTS 有 ${r.id}`, String(d[r.id]));
  }
  ok(Object.values(d).every((v) => typeof v === 'string' || Number.isFinite(v)), 'derive() 数值无 NaN/Infinity');
}

console.log('\n【2】终速：量纲与单调性');
{
  const p = CONST.particle;
  const vtg = terminalVelocity(p.grain);
  const vtc = terminalVelocity(p.chaff);
  console.log(`    谷粒 v_t = ${vtg.toFixed(3)} m/s | 秕糠 v_t = ${vtc.toFixed(3)} m/s`);
  ok(vtg > vtc, '谷粒终速大于秕糠终速');
  ok(vtg > 6 && vtg < 12, '谷粒终速在合理量级');
  ok(vtc > 1 && vtc < 2.5, '秕糠终速在合理量级');
  const base = p.grain;
  near(terminalVelocity({ ...base, rho: base.rho * 4 }) / vtg, 2, 1e-9, 'v_t ∝ √ρ（密度 ×4 → 终速 ×2）');
  near(terminalVelocity({ ...base, Cd: base.Cd * 4 }) / vtg, 0.5, 1e-9, 'v_t ∝ 1/√C_d（C_d ×4 → 终速 ×1/2）');
  near(terminalVelocity({ ...base, d: base.d * 4 }) / vtg, 2, 1e-9, 'v_t ∝ √d（d ×4 → 终速 ×2）');
  const d = new FengcheSim().derive();
  near(d.vtGrain, vtg, 1e-9, 'derive().vtGrain 与公式一致');
  near(d.vtChaff, vtc, 1e-9, 'derive().vtChaff 与公式一致');
  ok(d.vAir > vtc && d.vAir < vtg, '默认风速夹在秕糠与谷粒终速之间');
}

console.log('\n【3】风量与转速、风门成正比');
{
  const a = new FengcheSim({ rpm: 30 }).derive();
  const b = new FengcheSim({ rpm: 60 }).derive();
  near(b.Q / a.Q, 2, 1e-9, '转速 ×2 → 风量 ×2');
  near(b.qAir / a.qAir, 2, 1e-9, '界面风量读数同样 ×2');
  near(b.vAir / a.vAir, 2, 1e-9, '转速 ×2 → 风速 ×2');

  const c = new FengcheSim({ damper: 100 }).derive();
  const e = new FengcheSim({ damper: 50 }).derive();
  near(c.Q / e.Q, 2, 1e-9, '风门 100% / 50% → 风量 ×2');

  const d = new FengcheSim().derive();
  near(d.Q, CONST.fan.Qmax * (55 / CONST.fan.rpmRef) * 0.7, 1e-12, 'Q = Qmax·rpm/rpmRef·风门');
  near(d.vAir, d.Q / CONST.fan.ductArea, 1e-12, 'v = Q/A');
  near(d.qAir, d.Q * 60, 1e-9, 'm³/min 换算 = Q × 60');
  near(d.qAir / 60, d.Q, 1e-12, '风量读数量纲一致');
}

console.log('\n【4】分离率对风量的非单调（存在最佳点）');
{
  let peak = { sep: -1, rpm: 0 };
  for (let rpm = 0; rpm <= 120; rpm += 0.5) {
    const x = new FengcheSim({ rpm }).derive();
    if (x.sep > peak.sep) peak = { sep: x.sep, rpm };
  }
  console.log(`    独立扫描峰值：rpm ${peak.rpm.toFixed(1)}，sep ${(peak.sep * 100).toFixed(1)}%`);
  ok(peak.rpm > 20 && peak.rpm < 100, '峰值在中间转速，不在两端');
  const low = new FengcheSim({ rpm: 10 }).derive();
  const high = new FengcheSim({ rpm: 110 }).derive();
  ok(low.sep < peak.sep - 0.1, '低转速端有效分离率明显低于峰值', `${(low.sep * 100).toFixed(1)}%`);
  ok(high.sep < peak.sep - 0.1, '高转速端有效分离率明显低于峰值', `${(high.sep * 100).toFixed(1)}%`);
  ok(low.chaffSep < high.chaffSep, '去秕率随风量单调上升', `${(low.chaffSep * 100).toFixed(1)}% → ${(high.chaffSep * 100).toFixed(1)}%`);
  ok(high.loss > 0.1, '高转速端谷损率升高', `${(high.loss * 100).toFixed(1)}%`);
  const def = new FengcheSim().derive();
  near(def.bestRpm, peak.rpm, 2.0, 'derive().bestRpm 与独立扫描一致');
  near(def.sepBest, peak.sep, 0.01, 'derive().sepBest 与独立扫描一致');
  ok(def.sep > def.sepBest * 0.95, '默认工况接近最佳点');
}

console.log('\n【5】进料速度 vs 处理量 / 分离率');
{
  const lo = new FengcheSim({ feed: 100 }).derive();
  const hi = new FengcheSim({ feed: 600 }).derive();
  const maxFeed = new FengcheSim({ feed: 700 }).derive();
  ok(lo.throughput === 100, '低进料时处理量等于进料');
  near(hi.throughput, hi.feedCap, 1e-6, '高进料时处理量被风选上限卡住');
  ok(hi.feedCap < 600, '风选上限低于 600 kg/h');
  ok(hi.sep < lo.sep, '进料太快 → 有效分离率下降', `${(lo.sep * 100).toFixed(1)}% → ${(hi.sep * 100).toFixed(1)}%`);
  ok(hi.status === 'overload', '进料过重触发 overload');
  ok(hi.bottleneck === 3, '进料瓶颈指向链条的「进料」');
  ok(maxFeed.throughput <= maxFeed.feedCap + 1e-6, '处理量不超过风选上限');
  const a = new FengcheSim({ rpm: 60, feed: 220 }).derive();
  const b = new FengcheSim({ rpm: 30, feed: 220 }).derive();
  near(a.feedCap / b.feedCap, 2, 1e-9, '风选上限随风量（转速）线性增长');
}

console.log('\n【6】含秕率（九穰一秕 → 六穰四秕）');
{
  const a = new FengcheSim({ chaffFrac: 10 }).derive();
  const b = new FengcheSim({ chaffFrac: 40 }).derive();
  ok(b.feedCap < a.feedCap, '含秕率升高 → 风选上限下降', `${a.feedCap.toFixed(0)} → ${b.feedCap.toFixed(0)} kg/h`);
  ok(b.throughput < a.throughput, '含秕率升高 → 有效处理量下降');
  ok(b.sep < a.sep, '含秕率升高 → 有效分离率下降', `${(a.sep * 100).toFixed(1)}% → ${(b.sep * 100).toFixed(1)}%`);
  ok(b.status === 'overload', '同样的风与进料遇到四成秕谷时判定为进料过重');
  near(b.feedCap, b.chaffCap / 0.4, 1e-9, 'feedCap = chaffCap / 含秕率');
}

console.log('\n【7】停机 / 关风门 / 空料斗');
{
  const stop = new FengcheSim({ rpm: 0 }).derive();
  ok(stop.qAir === 0 && stop.vAir === 0 && stop.sep === 0 && stop.throughput === 0, '转速 0：风量、分离率、处理量均为 0');
  ok(stop.status === 'stop' && stop.bottleneck === 0, '转速 0：瓶颈在「手摇」');
  ok(stop.statusLevel === 'idle', '停机是 idle 级');

  const gate = new FengcheSim({ blast: 0 }).derive();
  ok(gate.qAir === 0 && gate.vAir === 0 && gate.sep === 0, '关风门：无风、无分离');
  ok(gate.status === 'gate' && gate.bottleneck === 1, '关风门：瓶颈在「风扇」');
  ok(gate.fanPower > 0, '关风门但风扇仍在空转（摇柄功率 > 0）', gate.fanPower.toFixed(2));
  const damper0 = new FengcheSim({ damper: 0 }).derive();
  ok(damper0.status === 'gate', '风门开度 0 等同关风门');

  const nofeed = new FengcheSim({ feed: 0 }).derive();
  ok(nofeed.throughput === 0 && nofeed.sep === 0, '空料斗：处理量与分离率为 0');
  ok(nofeed.status === 'nofeed' && nofeed.bottleneck === 3, '空料斗：瓶颈在「进料」');

  const stopped = new FengcheSim({ rpm: 0, blast: 0 });
  stopped.set('rpm', 55); stopped.set('blast', 1);
  ok(stopped.derive().status === 'ok', '改回参数后状态恢复');
}

console.log('\n【8】风太大：谷损与过载状态');
{
  const over = new FengcheSim({ rpm: 80 }).derive();
  const def = new FengcheSim().derive();
  ok(over.loss > CONST.separation.overLoss, '高转速 → 谷损率超过告警阈值', `${(over.loss * 100).toFixed(1)}%`);
  ok(over.status === 'over', '高转速 → over 状态');
  ok(over.bottleneck === 4, '谷损瓶颈指向「谷粒」');
  ok(over.sep < def.sep, '谷损把有效分离率拉低', `${(def.sep * 100).toFixed(1)}% → ${(over.sep * 100).toFixed(1)}%`);
  ok(over.statusText.includes('吹走'), '状态文案指出谷粒被吹走');
}

console.log('\n【9】恒等式与量纲');
{
  const d = new FengcheSim().derive();
  near(d.sep, d.chaffSep * (1 - d.loss), 1e-12, 'sep = chaffSep·(1−loss)');
  near(d.throughput, Math.min(d.feed, d.feedCap), 1e-9, 'throughput = min(feed, feedCap)');
  near(d.cleanGrain, d.throughput * (1 - d.chaffFrac) * (1 - d.loss), 1e-9, '净得谷 = 处理量·(1−含秕率)·(1−谷损率)');
  near(d.chaffOut, d.throughput * d.chaffFrac * d.chaffSep, 1e-9, '排出秕糠 = 处理量·含秕率·去秕率');
  near(d.fanPower, d.pAir + d.pIdle, 1e-9, '摇柄功率 = 有用风功率 + 空载功率');
  near(d.dp, 0.5 * CONST.rhoAir * d.vAir * d.vAir * CONST.fan.lossCoeff, 1e-9, 'Δp = ½ρv²·lossCoeff');
  ok(d.statusText.length > 0 && d.chainNote.length > 0, 'statusText / chainNote 非空');
  ok(d.bottleneck >= -1 && d.bottleneck < CHAIN.length, 'bottleneck 在传送链下标范围内');
}

console.log('\n【10】动力学接口');
{
  const s = new FengcheSim();
  const target = (s.p.rpm * TAU) / 60;
  s.spinUp(10);
  near(s.omega, target, 1e-3, 'spinUp 后 omega 到达目标转速');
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
  const s0 = new FengcheSim({ rpm: 0 });
  s0.spinUp(5);
  ok(s0.omega < 1e-6, '转速 0 预热后仍停转');
}

console.log('\n【11】数据契约');
{
  ok(META.title === '风车（扬谷）', 'META.title 为「风车（扬谷）」');
  ok(META.chapter === '粹精第四 · 攻稻', 'META.chapter 为「粹精第四 · 攻稻」');
  ok(META.image.src === 'assets/fengche-tiangong.jpg', '使用了指定插图');
  ok(META.image.caption === '《天工开物》风扇车图', '插图 caption 正确');
  ok(META.image.credit.includes('File:Winnowing machine.jpg'), '插图 credit 指向维基共享资源');
  ok(META.image.credit.includes('公有领域'), '插图 credit 标明公有领域');

  ok(PASSAGE.every((p) => p.ev === 'A'), '原文全部为 A 级');
  ok(PASSAGE.every((p) => p.text && p.note), '原文每条都有 note');
  ok(PASSAGE.some((p) => p.text.includes('南方尽用风车扇去')), '收录「南方尽用风车扇去」');
  ok(PASSAGE.some((p) => p.text.includes('扬法')), '收录「扬法」');
  ok(PASSAGE.some((p) => p.text.includes('风扇以去糠秕')), '收录「风扇以去糠秕」');
  ok(PASSAGE.some((p) => p.text.includes('细糠随风扇播扬分去')), '收录「细糠随风扇播扬分去」');

  ok(PARTS.length >= 8, '部件数量足够', String(PARTS.length));
  ok(PARTS.every((p) => p.id && p.name && p.ev && p.basis && p.role && p.tech && p.highlight), '部件字段齐全');
  ok(new Set(PARTS.map((p) => p.id)).size === PARTS.length, '部件 id 不重复');
  ok(PARAM_DEFS.some((p) => p.toggle), '至少有一个 toggle 开关');
  ok(PARAM_DEFS.some((p) => p.id === 'rpm'), '有手摇转速参数');
  ok(PARAM_DEFS.some((p) => p.id === 'damper'), '有风门开度参数');
  ok(PARAM_DEFS.some((p) => p.id === 'feed'), '有进料速度参数');
  ok(READOUTS.length >= 8, '读数数量足够', String(READOUTS.length));
  ok(QUESTIONS.length >= 5, '思考题至少 5 道', String(QUESTIONS.length));
  ok(QUESTIONS.every((q) => q.q && q.a && q.why), '思考题字段齐全');
  ok(HISTORICAL.every((h) => h.ev === 'A' && h.label && h.value), '史料表字段齐全且为 A 级');
  ok(SOURCES.some((s) => s.id === 'tgkw' && s.url.includes('wikisource.org')), '列出维基文库底本');
  ok(SOURCES.some((s) => s.url.includes('commons.wikimedia.org')), '列出维基共享资源图像来源');
  ok(CHAIN.includes('手摇') && CHAIN.includes('风扇') && CHAIN.includes('气流')
    && CHAIN.includes('谷粒') && CHAIN.includes('秕糠'), '传送链包含关键环节');

  const buildSrc = fs.readFileSync(
    new URL('../src/artifacts/fengche/build.js', import.meta.url), 'utf8',
  );
  const hsIds = [...buildSrc.matchAll(/addHotspot\('([^']+)'/g)].map((m) => m[1]);
  ok(hsIds.length === PARTS.length, 'hotspot 数量与 PARTS 一致', `${hsIds.length} vs ${PARTS.length}`);
  for (const p of PARTS) ok(hsIds.includes(p.id), `hotspot 覆盖部件 ${p.id}`);
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
