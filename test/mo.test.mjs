/** 墨仿真自检：node test/mo.test.mjs */
import * as THREE from 'three';
import { MoSim } from '../src/artifacts/mo/sim.js';
import {
  CONST, READOUTS, CHAIN, PASSAGE, PARTS, PARAM_DEFS, QUESTIONS,
  META, HISTORICAL, SOURCES,
} from '../src/artifacts/mo/data.js';
import mo from '../src/artifacts/mo/index.js';
import { buildWorld } from '../src/artifacts/mo/build.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(6)} vs ${b.toFixed(6)})`);

console.log('\n【1】默认参数与数据契约');
{
  const s = new MoSim();
  const d = s.derive();
  console.log(`    收烟率 ${(d.sootYield * 100).toFixed(2)}% | 烟炱 ${d.sootPerDay.toFixed(2)} kg/日 | 胶比 ${d.glueRatio}%`);
  console.log(`    细腻度 ${(d.fineness * 100).toFixed(1)}% | 均匀度 ${(d.uniformity * 100).toFixed(1)}% | 墨质 ${d.inkQuality.toFixed(1)}`);
  console.log(`    成品率 ${(d.greenYield * 100).toFixed(1)}% | 日产 ${d.cakesPerDay.toFixed(0)} 锭 | 瓶颈 ${d.bottleneck} (${d.limitKey})`);
  for (const r of READOUTS) ok(Number.isFinite(d[r.id]), `读数 ${r.id} 有有限值`, String(d[r.id]));
  ok(d.statusLevel === 'ok', '默认状态 ok', d.statusLevel);
  ok(d.bottleneck === 4, '默认瓶颈在晾（CHAIN 下标 4）', String(d.bottleneck));
  ok(d.status === 'ok', '默认 status 为 ok');
  ok(typeof d.statusText === 'string' && d.statusText.length > 0, 'statusText 非空');
  ok(typeof d.chainNote === 'string' && d.chainNote.length > 0, 'chainNote 非空');
  ok(CHAIN.length === 5 && CHAIN.join('|') === '松烟|胶|杵|墨|晾', 'CHAIN 五环且顺序正确');
  ok(PARTS.length === 9 && PARTS.every((p) => p.id && p.name && p.role && p.tech), 'PARTS 九项且字段齐全');
  const ids = new Set(PARTS.map((p) => p.id));
  ok(['fire', 'smokehouse', 'soot', 'glue', 'mortar', 'pestle', 'mold', 'rack', 'cake'].every((id) => ids.has(id)), 'PARTS 覆盖全部热点 id');
  ok(PASSAGE.length >= 7 && PASSAGE.every((p) => p.text && p.note && p.ev), 'PASSAGE 均带 note 与 ev');
  ok(PASSAGE.every((p) => ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), 'PASSAGE 证据等级合法');
  ok(QUESTIONS.length >= 5 && QUESTIONS.every((q) => q.q && q.a && q.why), '思考题 ≥5 且带 a/why');
  ok(PARAM_DEFS.length >= 5 && PARAM_DEFS.some((p) => p.toggle), '参数 ≥5 且至少一个 toggle');
  ok(PARAM_DEFS.filter((p) => p.toggle).length >= 2, '两个 toggle：取烟 / 水浸');
  ok(META.image.src === 'assets/mo-tiangong.jpg', 'META.image.src 正确');
  ok(META.image.caption === '《天工开物》丹青·墨图', '插图 caption 正确');
  ok(/File:Inkmaking - Tiangong Kaiwu\.jpg/.test(META.image.credit), '插图 credit 标明维基共享资源文件名');
  ok(Array.isArray(HISTORICAL) && HISTORICAL.some((h) => /以捶敲多寡分脆坚/.test(h.value)), 'HISTORICAL 收「以捶敲多寡分脆坚」');
  ok(HISTORICAL.some((h) => /入水久浸/.test(h.value)), 'HISTORICAL 收「入水久浸」');
  ok(Array.isArray(SOURCES) && SOURCES.some((x) => /%E5%A2%A8/.test(x.url || '')), 'SOURCES 指向维基文库《墨》');

  // 器物入口契约
  ok(mo.id === 'mo' && mo.title === '墨' && mo.chapter === '丹青第十六', 'index：id / title / chapter');
  ok(Array.isArray(mo.views) && mo.views.some((v) => v.id === 'overview'), 'views 含 overview');
  ok(mo.views.some((v) => v.id === 'section' && v.clip === true), 'views 含 section（clip:true）');
  ok(mo.clip && Number.isFinite(mo.clip.min) && Number.isFinite(mo.clip.max) && Number.isFinite(mo.clip.def), 'clip 提供 min/max/def');
  ok(typeof mo.build === 'function' && typeof mo.Sim === 'function', 'index 提供 build / Sim');
}

console.log('\n【2】取烟：松烟 / 油烟、火候、水浸');
{
  const pine = new MoSim({ source: 1 }).derive();
  const oil = new MoSim({ source: 0 }).derive();
  console.log(`    松烟 ${(pine.sootYield * 100).toFixed(2)}% / ${pine.sootPerDay.toFixed(2)} kg | 油烟 ${(oil.sootYield * 100).toFixed(2)}% / ${oil.sootPerDay.toFixed(2)} kg`);
  ok(oil.sootYield > pine.sootYield, '油烟收烟率高于松烟');
  ok(oil.sootPerDay > pine.sootPerDay, '同样投料油烟收得多');
  ok(oil.sootFineness > pine.sootFineness, '油烟烟细度更高');
  ok(oil.inkQuality > pine.inkQuality, '油烟墨质评分更高', `${pine.inkQuality.toFixed(1)} → ${oil.inkQuality.toFixed(1)}`);

  const washOn = new MoSim({ wash: 1 }).derive();
  const washOff = new MoSim({ wash: 0 }).derive();
  console.log(`    水浸开 ${(washOn.sootYield * 100).toFixed(2)}% / 细度 ${washOn.sootFineness.toFixed(3)} | 水浸关 ${(washOff.sootYield * 100).toFixed(2)}% / 细度 ${washOff.sootFineness.toFixed(3)}`);
  ok(washOn.sootYield < washOff.sootYield, '水浸提高细度但损失收率');
  ok(washOn.sootFineness > washOff.sootFineness, '水浸提高烟细度');

  const h40 = new MoSim({ heat: 40 }).derive();
  const h100 = new MoSim({ heat: 100 }).derive();
  console.log(`    火候 40 ${(h40.sootYield * 100).toFixed(2)}% / 细度 ${h40.sootFineness.toFixed(3)} | 火候 100 ${(h100.sootYield * 100).toFixed(2)}% / 细度 ${h100.sootFineness.toFixed(3)}`);
  ok(h100.sootYield > h40.sootYield, '火候越高收烟越多');
  ok(h100.sootFineness < h40.sootFineness, '火候越高烟越粗');
  ok(h40.inkQuality > h100.inkQuality, '火候过高，墨质评分下降');
}

console.log('\n【3】和胶：胶比例窗口（非单调）');
{
  const d4 = new MoSim({ glue: 4 }).derive();
  const d18 = new MoSim({ glue: 18 }).derive();
  const d36 = new MoSim({ glue: 36 }).derive();
  console.log(`    胶 4%  黏合 ${(d4.bind * 100).toFixed(0)}% 脆 ${(d4.brittle * 100).toFixed(0)}% 质 ${d4.inkQuality.toFixed(1)}`);
  console.log(`    胶 18% 黏合 ${(d18.bind * 100).toFixed(0)}% 脆 ${(d18.brittle * 100).toFixed(0)}% 质 ${d18.inkQuality.toFixed(1)}`);
  console.log(`    胶 36% 黏合 ${(d36.bind * 100).toFixed(0)}% 脆 ${(d36.brittle * 100).toFixed(0)}% 滞 ${(d36.overGlue * 100).toFixed(0)}% 质 ${d36.inkQuality.toFixed(1)}`);
  ok(d18.inkQuality > d4.inkQuality, '18% 的墨质高于 4%');
  ok(d18.inkQuality > d36.inkQuality, '18% 的墨质高于 36%');
  ok(d4.brittle > d18.brittle, '胶少则脆（脆裂风险高）');
  ok(d36.overGlue > 0.9, '胶多则滞（overGlue 到顶）');
  ok(d4.bind < d18.bind && d18.bind < d36.bind, '黏合度随胶比单调上升');
  ok(d4.hardness < d18.hardness && d18.hardness < d36.hardness, '硬度随胶比单调上升');
  near(d18.hardness, 0.30 + 0.70 * d18.bind, 1e-12, '硬度 = 0.30 + 0.70·bind');
  near(d18.bind, 1 - Math.exp(-18 / CONST.glue.bindTau), 1e-9, 'bind = 1 − e^(−g/7)');
  near(d36.overGlue, 1, 1e-9, 'overGlue 在 g=36 封顶为 1');
  // 扫描：峰值在 18% 附近
  let best = { g: 0, q: 0 };
  for (let g = 4; g <= 40; g += 1) {
    const q = new MoSim({ glue: g }).derive().inkQuality;
    if (q > best.q) best = { g, q };
  }
  ok(Math.abs(best.g - 18) <= 2, '数值扫描墨质峰值落在 18% 附近', `${best.g}%`);
}

console.log('\n【4】杵捣：边际递减与产能');
{
  const d0 = new MoSim({ pounds: 0 }).derive();
  const d200 = new MoSim({ pounds: 200 }).derive();
  const d3000 = new MoSim({ pounds: 3000 }).derive();
  const d12000 = new MoSim({ pounds: 12000 }).derive();
  console.log(`    0 杵   细 ${(d0.fineness * 100).toFixed(0)}% | 产能 ${d0.poundCap.toFixed(2)}`);
  console.log(`    200 杵 细 ${(d200.fineness * 100).toFixed(0)}% 匀 ${(d200.uniformity * 100).toFixed(0)}% | 产能 ${d200.poundCap.toFixed(2)}`);
  console.log(`    3000 杵 细 ${(d3000.fineness * 100).toFixed(0)}% 匀 ${(d3000.uniformity * 100).toFixed(0)}% | 产能 ${d3000.poundCap.toFixed(2)}`);
  console.log(`    12000 杵 细 ${(d12000.fineness * 100).toFixed(0)}% 匀 ${(d12000.uniformity * 100).toFixed(0)}% | 产能 ${d12000.poundCap.toFixed(2)}`);
  ok(d200.fineness < d3000.fineness && d3000.fineness < d12000.fineness, '杵数越多，细度越高');
  ok(d200.uniformity < d3000.uniformity && d3000.uniformity < d12000.uniformity, '杵数越多，均匀度越高');
  const gain1 = d3000.fineness - d200.fineness;
  const gain2 = d12000.fineness - d3000.fineness;
  ok(gain1 > gain2, '细度边际递减（前段增益大于后段）', `${gain1.toFixed(3)} > ${gain2.toFixed(3)}`);
  ok(d200.poundCap > d3000.poundCap && d3000.poundCap > d12000.poundCap, '杵数越多，日产能越低');
  near(d3000.poundCap, (CONST.pound.workHours / (CONST.pound.baseHours + CONST.pound.hoursPerPound * 3000)) * CONST.pound.batchKg, 1e-9, '杵捣产能 = 工时/每臼耗时 × 0.6 kg');
  ok(d200.status === 'coarse', '200 杵判为杵捣不足', d200.status);
  ok(d3000.status === 'ok', '3000 杵状态正常', d3000.status);
  ok(d12000.bottleneck === 2, '12000 杵时瓶颈转到杵', String(d12000.bottleneck));
}

console.log('\n【5】晾干：成品率与晾架周转的权衡');
{
  const d3 = new MoSim({ dryDays: 3 }).derive();
  const d7 = new MoSim({ dryDays: 7 }).derive();
  const d10 = new MoSim({ dryDays: 10 }).derive();
  console.log(`    3 天 成品率 ${(d3.greenYield * 100).toFixed(0)}% | 晾架 ${d3.dryCapCakes.toFixed(0)} 锭/日名义 | 日产 ${d3.cakesPerDay.toFixed(0)}`);
  console.log(`    7 天 成品率 ${(d7.greenYield * 100).toFixed(0)}% | 晾架 ${d7.dryCapCakes.toFixed(0)} 锭/日名义 | 日产 ${d7.cakesPerDay.toFixed(0)}`);
  console.log(`    10 天 成品率 ${(d10.greenYield * 100).toFixed(0)}% | 晾架 ${d10.dryCapCakes.toFixed(0)} 锭/日名义 | 日产 ${d10.cakesPerDay.toFixed(0)}`);
  ok(d3.greenYield < d7.greenYield && d7.greenYield < d10.greenYield, '晾得越久成品率越高');
  ok(d3.dryCapCakes > d7.dryCapCakes && d7.dryCapCakes > d10.dryCapCakes, '晾得越久晾架周转越低');
  near(d10.greenYield, 1 - Math.exp(-10 / CONST.dry.tauDays), 1e-9, '成品率 = 1 − e^(−d/2.5)');
  near(d10.dryCapCakes, CONST.dry.slots / 10, 1e-9, '晾架名义周转 = 1800 / d');
  ok(d3.cakesPerDay < d10.cakesPerDay, '晒得太短成品率掉得更多，日产反而更低');
  ok(d7.cakesPerDay > d10.cakesPerDay, '7 天时晾架与成品率的折中高于 10 天', `${d7.cakesPerDay.toFixed(0)} > ${d10.cakesPerDay.toFixed(0)}`);
  ok(d7.status === 'ok' && d10.status === 'ok', '7 天与 10 天都未报警');
  const d3w = new MoSim({ dryDays: 3 }).derive();
  ok(d3w.status === 'underdry' && d3w.statusLevel === 'warn', '3 天判为未干易裂', d3w.status);
}

console.log('\n【6】整链：日产 = min(各环) × 成品率；瓶颈可切换');
{
  const s = new MoSim();
  const d = s.derive();
  const inkRaw = d.sootPerDay * (1 + d.glueRatio / 100);
  const inkPerDay = Math.min(
    inkRaw, d.mixCap, d.poundCap, d.moldCap, d.dryCapKg,
  ) * d.greenYield;
  near(d.inkPerDay, inkPerDay, 1e-9, '日成墨 = min(烟炱可制墨, 和胶, 杵捣, 成型, 晾干) × 成品率');
  near(d.cakesPerDay, d.inkPerDay * 1000 / CONST.mold.cakeMassG, 1e-9, '日产墨锭 = 日成墨 / 15 g');
  near(d.dryCap, d.dryCapCakes * d.greenYield, 1e-9, '晾架产出 = 名义周转 × 成品率');

  // 只加投料不改变瓶颈
  const feed400 = new MoSim({ feed: 400 }).derive();
  ok(feed400.cakesPerDay === d.cakesPerDay || Math.abs(feed400.cakesPerDay - d.cakesPerDay) < 1e-9, '只加日投燃料，日产不变（仍卡在晾）');
  ok(feed400.bottleneck === 4, '只加投料，瓶颈仍在晾', String(feed400.bottleneck));

  // 缩短晾期、加料 -> 成型
  const mold = new MoSim({ feed: 200, dryDays: 5 }).derive();
  console.log(`    feed 200 / 晾 5 天：日产 ${mold.cakesPerDay.toFixed(0)}，瓶颈 ${mold.limitKey}`);
  ok(mold.bottleneck === 3, '缩短晾期并加料后，瓶颈转到成型（CHAIN 下标 3）', String(mold.bottleneck));

  // 高胶比 -> 和胶产能下降（同时胶多报警）
  const sticky = new MoSim({ glue: 36, dryDays: 5 }).derive();
  console.log(`    胶 36% / 晾 5 天：和胶产能 ${sticky.mixCap.toFixed(2)} kg，limit=${sticky.limitKey}`);
  ok(sticky.limitKey === 'mix', '胶多则滞，和胶成为限产环节（干料流）', sticky.limitKey);
  ok(sticky.status === 'sticky' && sticky.statusLevel === 'warn', '胶 36% 判为胶多则滞');

  // 停火
  const idle = new MoSim({ feed: 0 }).derive();
  ok(idle.status === 'idle' && idle.statusLevel === 'idle', '日投燃料 0 判为 idle');
  ok(idle.cakesPerDay === 0 && idle.inkPerDay === 0, '停火后不产墨');
  ok(idle.bottleneck === 0, '停火时瓶颈指向松烟', String(idle.bottleneck));
}

console.log('\n【7】单位换算与原文数字');
{
  ok(CONST.liangPerJin === 16, '旧制 1 斤 = 16 两');
  ok(CONST.soot.oilYield >= 1 / CONST.liangPerJin, '「每油一斤，得上烟一两馀」→ 收率 ≥ 1/16', CONST.soot.oilYield.toFixed(4));
  ok(CONST.soot.oilYield >= 0.06 && CONST.soot.oilYield < 0.08, '油收率取 6–8% 的复原值（E）');
  // 每斤油「一两馀」的现代质量换算：1 斤 = 500 g，1 两 = 31.25 g（旧制 16 两）
  const oneLiang = 500 / CONST.liangPerJin;
  ok(oneLiang === 31.25, '旧制 1 两 = 31.25 g');
  near(oneLiang / 500, 0.0625, 1e-12, '一两 / 一斤 = 6.25%');
}

console.log('\n【8】step / spinUp / 动画状态');
{
  const s = new MoSim();
  const th0 = s.theta, t0 = s.time;
  s.step(0.1);
  ok(s.theta > th0 && s.time > t0, 'step 推进 theta 与 time');
  const th1 = s.theta, t1 = s.time;
  s.paused = true;
  s.step(0.1);
  ok(s.theta === th1 && s.time === t1, '暂停时不推进');
  s.paused = false;
  s.timeScale = 0;
  s.step(0.1);
  ok(s.theta === th1 && s.time === t1, 'timeScale = 0 时不推进');
  s.timeScale = 1;
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts 返回 []');
  const s2 = new MoSim();
  s2.spinUp(5);
  ok(s2.theta >= 0 && s2.theta < Math.PI * 2, 'spinUp 后 theta 落在 [0, 2π)');
  ok(s2.time > 0, 'spinUp 推进 time');
}

console.log('\n【9】build 契约（mock canvas，不渲染）');
{
  const ctx = new Proxy({}, {
    get(_t, prop) {
      if (prop === 'createRadialGradient' || prop === 'createLinearGradient') {
        return () => ({ addColorStop() {} });
      }
      return () => {};
    },
    set() { return true; },
  });
  globalThis.document = {
    createElement(tag) {
      if (tag === 'canvas') return { width: 0, height: 0, getContext() { return ctx; } };
      return {};
    },
  };
  const scene = new THREE.Scene();
  const s = new MoSim();
  const world = buildWorld(scene, s);
  let meshes = 0;
  let points = 0;
  world.root.traverse((o) => {
    if (o.isMesh) meshes++;
    if (o.isPoints) points++;
  });
  console.log(`    mesh ${meshes} | points ${points} | hotspots ${world.hotspots.length}`);
  ok(meshes < 600, '总 mesh 控制在 600 以内', String(meshes));
  ok(points >= 3, '三套粒子（烟、墨尘、水滴）');
  ok(world.hotspots.length === PARTS.length, '热点数与 PARTS 数一致');
  ok(world.hotspots.every((h) => PARTS.some((p) => p.id === h.userData.hotspot)), '热点 userData.hotspot 全部对应 PARTS');
  ok(typeof world.update === 'function' && typeof world.setClipping === 'function' && typeof world.onParam === 'function', 'world 提供 update / setClipping / onParam');
  const d = s.derive();
  world.update(1 / 60, d);
  world.onParam('source', 0);
  world.update(1 / 60, d);
  world.onParam('source', 1);
  world.setClipping(true, 0.35);
  world.setClipping(false, 0.35);
  ok(true, 'update / onParam / setClipping 可调用');
  delete globalThis.document;
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
