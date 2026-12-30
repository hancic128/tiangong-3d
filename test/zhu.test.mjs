/** 朱（朱砂）仿真自检：node test/zhu.test.mjs */
import * as THREE from 'three';
import { ZhuSim, stokesVelocity, settlingDiameter } from '../src/artifacts/zhu/sim.js';
import {
  CONST, READOUTS, CHAIN, PASSAGE, PARTS, PARAM_DEFS, QUESTIONS,
  META, HISTORICAL, SOURCES,
} from '../src/artifacts/zhu/data.js';
import zhu from '../src/artifacts/zhu/index.js';
import { buildWorld } from '../src/artifacts/zhu/build.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(6)} vs ${b.toFixed(6)})`);

console.log('\n【1】默认参数与数据契约');
{
  const s = new ZhuSim();
  const d = s.derive();
  console.log(`    中位径 ${d.d50.toFixed(3)} μm | 沉速 ${d.vSettle.toFixed(3)} μm/s | 纯度 ${(d.purity * 100).toFixed(1)}%`);
  console.log(`    日产二朱 ${d.pigmentPerDay.toFixed(2)} kg | 产率 ${(d.yieldPct * 100).toFixed(2)}% | 瓶颈 ${d.bottleneck} (${CHAIN[d.bottleneck]})`);
  for (const r of READOUTS) ok(Number.isFinite(d[r.id]), `读数 ${r.id} 有有限值`, String(d[r.id]));
  ok(d.statusLevel === 'ok', '默认状态 ok', d.statusLevel);
  ok(d.status === 'ok', '默认 status 为 ok');
  ok(d.bottleneck === 3, '默认瓶颈在沉（CHAIN 下标 3）', String(d.bottleneck));
  ok(d.caps.length === 5, '给出五环产能数组');
  ok(d.caps.indexOf(Math.min(...d.caps)) === d.bottleneck, '默认瓶颈 = 五环产能最小者');
  ok(typeof d.statusText === 'string' && d.statusText.length > 0, 'statusText 非空');
  ok(typeof d.chainNote === 'string' && d.chainNote.length > 0, 'chainNote 非空');
  near(d.pigmentPerDay, CONST.wash.nSettleVats * CONST.wash.settleBatchKg * 24 / (d.washCount * d.settleHours), 1e-9, '默认日产二朱 = 澄浸缸周转 2.222 kg/日');
  ok(CHAIN.length === 5 && CHAIN.join('|') === '砂|磨|水飞|沉|朱', 'CHAIN 五环且顺序正确');
  ok(PARTS.length === 10 && PARTS.every((p) => p.id && p.name && p.role && p.tech && p.basis), 'PARTS 十项且字段齐全');
  const ids = new Set(PARTS.map((p) => p.id));
  ok(['ore', 'vein', 'trough', 'roller', 'vat', 'fine', 'settle', 'head', 'pigment', 'silver'].every((id) => ids.has(id)), 'PARTS 覆盖全部热点 id');
  ok(PASSAGE.length >= 5 && PASSAGE.every((p) => p.text && p.note && p.ev), 'PASSAGE 均带 note 与 ev');
  ok(PASSAGE.every((p) => ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), 'PASSAGE 证据等级合法');
  ok(QUESTIONS.length >= 5 && QUESTIONS.every((q) => q.q && q.a && q.why), '思考题 ≥5 且带 a/why');
  ok(PARAM_DEFS.length >= 5 && PARAM_DEFS.some((p) => p.toggle), '参数 ≥5 且至少一个 toggle');
  ok(PARAM_DEFS.some((p) => p.id === 'wet' && p.toggle), '有水飞/干磨 toggle');
  ok(PARAM_DEFS.some((p) => p.id === 'silver' && p.toggle), '有银朱支线 toggle');
  ok(META.image.src === '' && META.image.caption === '', 'META.image 无图');
  ok(META.image.note.includes('本项目暂未取得可用的公有领域数字化版本'), 'META.image.note 说明未取得原图');
  ok(META.image.note.includes('原刊本有朱（朱砂）图'), 'META.image.note 说明原刊本有朱图');
  ok(META.title === '朱（朱砂）', 'META.title 为朱（朱砂）');
  ok(Array.isArray(HISTORICAL) && HISTORICAL.some((h) => /入巨铁碾槽中/.test(h.value)), 'HISTORICAL 收「入巨铁碾槽中」');
  ok(HISTORICAL.some((h) => /过三日夜/.test(h.value)), 'HISTORICAL 收「过三日夜」');
  ok(HISTORICAL.some((h) => /每升水银一斤得朱十四两/.test(h.value)), 'HISTORICAL 收银朱产量');
  ok(Array.isArray(SOURCES) && SOURCES.some((x) => /%E6%9C%B1/.test(x.url || '')), 'SOURCES 指向维基文库《朱》');

  // 原文真实性关键句
  ok(PASSAGE.some((p) => p.text.includes('入巨铁碾槽中，轧碎如微尘')), 'PASSAGE 含「入巨铁碾槽中，轧碎如微尘」');
  ok(PASSAGE.some((p) => p.text.includes('过三日夜')), 'PASSAGE 含「过三日夜」');
  ok(PASSAGE.some((p) => p.text.includes('跌取其上浮者')), 'PASSAGE 含「跌取其上浮者」');
  ok(PASSAGE.some((p) => p.text.includes('每升水银一斤得朱十四两，次朱三两五钱')), 'PASSAGE 含银朱十四两/三两五钱');
  ok(PASSAGE.some((p) => p.text.includes('出数借硫质而生')), 'PASSAGE 含「出数借硫质而生」');
  ok(PASSAGE.some((p) => p.text.includes('文房胶成条块')), 'PASSAGE 含「文房胶成条块」');
  ok(PASSAGE.some((p) => p.note.includes('水飞次数') && p.note.includes('E')), 'PASSAGE 说明水飞次数是 E 级扩展');

  // 器物入口契约
  ok(zhu.id === 'zhu' && zhu.title === '朱（朱砂）' && zhu.chapter === '丹青第十六 · 朱', 'index：id / title / chapter');
  ok(Array.isArray(zhu.views) && zhu.views.some((v) => v.id === 'overview'), 'views 含 overview');
  ok(zhu.views.some((v) => v.id === 'section' && v.clip === true), 'views 含 section（clip:true）');
  ok(zhu.clip && Number.isFinite(zhu.clip.min) && Number.isFinite(zhu.clip.max) && Number.isFinite(zhu.clip.def), 'clip 提供 min/max/def');
  ok(typeof zhu.build === 'function' && typeof zhu.Sim === 'function', 'index 提供 build / Sim');
}

console.log('\n【2】Stokes 沉降与粒径');
{
  const { g, mu, rhoWater, rhoCinnabar } = CONST.stokes;
  const v1 = stokesVelocity(1e-6, rhoCinnabar);
  near(v1, (rhoCinnabar - rhoWater) * g * (1e-6) ** 2 / (18 * mu), 1e-18, 'v(1 μm) = (ρp−ρw)g d²/(18μ)');
  near(stokesVelocity(2e-6, rhoCinnabar) / v1, 4, 1e-9, 'v ∝ d²：直径 2 倍，沉速 4 倍');
  near(settlingDiameter(72, rhoCinnabar) * 1e6, 0.5469098, 1e-5, '72 h 的 Stokes 切割粒径约 0.547 μm');
  near(settlingDiameter(6, rhoCinnabar) * 1e6, 1.8945511, 1e-4, '6 h 的 Stokes 切割粒径约 1.895 μm');
  const dDefault = new ZhuSim().derive();
  near(dDefault.cutD, settlingDiameter(72, rhoCinnabar) * 1e6 * Math.pow(3, -CONST.wash.cutExponent), 1e-9, '第 3 遍切割粒径 = 第 1 遍 × 3^(−0.35)');
  near(dDefault.cutD, 0.3723259, 1e-5, '默认（3 遍、72 h）切割粒径约 0.372 μm');
  near(dDefault.vSettle, stokesVelocity(dDefault.d50 * 1e-6, rhoCinnabar) * 1e6, 1e-9, '读数沉速由中位径按 Stokes 计算');
  ok(dDefault.vSettle > 0 && dDefault.d50 > 0, '默认中位径与沉速为正');
  const d6 = new ZhuSim({ settleHours: 6 }).derive();
  ok(d6.cutD > dDefault.cutD, '澄浸越短，切割粒径越大');
  ok(d6.d50 > dDefault.d50, '澄浸越短，中位径越粗');
  const d120 = new ZhuSim({ settleHours: 120 }).derive();
  ok(d120.cutD < dDefault.cutD && d120.d50 < dDefault.d50, '澄浸越长，切割粒径与中位径越小');
}

console.log('\n【3】水飞次数：细度提升但边际递减');
{
  const rows = [1, 2, 3, 4].map((washCount) => new ZhuSim({ washCount }).derive());
  for (const r of rows) console.log(`    ${r.washCount} 遍：d50 ${r.d50.toFixed(3)} μm | 纯度 ${(r.purity * 100).toFixed(1)}% | 日产 ${r.pigmentPerDay.toFixed(2)} kg`);
  ok(rows[0].d50 > rows[1].d50 && rows[1].d50 > rows[2].d50 && rows[2].d50 > rows[3].d50, '水飞遍数越多，中位径越小');
  const g1 = rows[0].d50 - rows[1].d50;
  const g2 = rows[1].d50 - rows[2].d50;
  const g3 = rows[2].d50 - rows[3].d50;
  ok(g1 > g2 && g2 > g3, '中位径降幅逐遍递减（边际递减）', `${g1.toFixed(4)} > ${g2.toFixed(4)} > ${g3.toFixed(4)}`);
  ok(rows[0].fineness < rows[1].fineness && rows[1].fineness < rows[2].fineness && rows[2].fineness < rows[3].fineness, '细度指数逐遍提高');
  ok(rows[0].purity < rows[1].purity && rows[1].purity < rows[2].purity && rows[2].purity < rows[3].purity, '纯度逐遍提高');
  ok(rows[0].colorScore < rows[1].colorScore && rows[1].colorScore < rows[2].colorScore && rows[2].colorScore < rows[3].colorScore, '朱色评分逐遍提高');
  ok(rows[0].hiding < rows[1].hiding && rows[1].hiding < rows[2].hiding && rows[2].hiding < rows[3].hiding, '遮盖力逐遍提高');
  ok(rows[0].pigmentPerDay > rows[1].pigmentPerDay && rows[1].pigmentPerDay > rows[2].pigmentPerDay && rows[2].pigmentPerDay > rows[3].pigmentPerDay, '日产二朱逐遍下降');
  ok(rows[0].hgSRecovery > rows[1].hgSRecovery && rows[1].hgSRecovery > rows[2].hgSRecovery && rows[2].hgSRecovery > rows[3].hgSRecovery, '朱砂回收率逐遍下降');
  ok(rows[2].bottleneck === 3, '默认 3 遍时瓶颈在沉');
  ok(rows[3].bottleneck === 2, '4 遍时瓶颈转到水飞', String(rows[3].bottleneck));
  ok(rows[3].statusLevel === 'ok', '4 遍仍为 ok（只是产量降低）');
}

console.log('\n【4】水飞 / 干磨对照');
{
  const wet = new ZhuSim({ wet: 1 }).derive();
  const dry = new ZhuSim({ wet: 0 }).derive();
  console.log(`    水飞 d50 ${wet.d50.toFixed(2)} μm 纯度 ${(wet.purity * 100).toFixed(0)}% 日产 ${wet.pigmentPerDay.toFixed(2)} kg`);
  console.log(`    干磨 d50 ${dry.d50.toFixed(2)} μm 纯度 ${(dry.purity * 100).toFixed(0)}% 日产 ${dry.pigmentPerDay.toFixed(2)} kg`);
  ok(wet.d50 < dry.d50, '水飞后中位径更细');
  ok(wet.purity > dry.purity, '水飞后纯度更高');
  ok(wet.colorScore > dry.colorScore && wet.hiding > dry.hiding, '水飞后朱色评分与遮盖力更高');
  ok(dry.purity === new ZhuSim().p.grade / 100, '干磨产品纯度就是原矿品位（35%）');
  ok(dry.pigmentPerDay > wet.pigmentPerDay, '干磨产量高但质量差');
  ok(dry.status === 'dry' && dry.statusLevel === 'warn', '干磨判为 dry / warn');
  ok(dry.bottleneck === 2, '干磨的瓶颈指向水飞（工序缺失）', String(dry.bottleneck));
  near(dry.finePct, 1, 1e-12, '干磨时细料占研磨料 100%');
  near(dry.hgSRecovery, dry.grindRet, 1e-12, '干磨时朱砂回收率 = 研磨保留率');
  ok(dry.waterCap === Infinity, '干磨时水飞产能为 Infinity');
  ok(dry.caps[2] === Infinity && dry.caps[3] === Infinity, '干磨时水飞/沉两环不计产能');
}

console.log('\n【5】原矿品位：纯度与瓶颈');
{
  const low = new ZhuSim({ grade: 3 }).derive();
  const mid = new ZhuSim({ grade: 10 }).derive();
  const high = new ZhuSim({ grade: 50 }).derive();
  console.log(`    3% 纯度 ${(low.purity * 100).toFixed(1)}% | 10% ${(mid.purity * 100).toFixed(1)}% | 50% ${(high.purity * 100).toFixed(1)}%`);
  ok(low.purity < mid.purity && mid.purity < high.purity, '品位越高，细浆纯度越高');
  ok(low.purity < CONST.warn.purityMin, '3% 品位触发纯度报警');
  ok(low.status === 'impure' && low.statusLevel === 'warn', '3% 判为 impure / warn');
  ok(low.bottleneck === 2, '纯度报警时瓶颈指向水飞', String(low.bottleneck));
  ok(mid.status === 'ok', '10% 品位不报警');
  ok(high.bottleneck === 3, '50% 品位仍受澄浸限制', String(high.bottleneck));
  ok(low.pigmentPerDay < high.pigmentPerDay, '品位低时日产更低');
}

console.log('\n【6】研磨遍数：细度、纯度与碾磨产能');
{
  const p4 = new ZhuSim({ grindPasses: 4 }).derive();
  const p8 = new ZhuSim({ grindPasses: 8 }).derive();
  const p20 = new ZhuSim({ grindPasses: 20 }).derive();
  const p30 = new ZhuSim({ grindPasses: 30 }).derive();
  console.log(`    4 遍 d50 ${p4.d50.toFixed(3)} 纯度 ${(p4.purity * 100).toFixed(1)}% 碾磨 ${p4.millCap.toFixed(0)} kg/日`);
  console.log(`    8 遍 d50 ${p8.d50.toFixed(3)} 纯度 ${(p8.purity * 100).toFixed(1)}% 碾磨 ${p8.millCap.toFixed(0)} kg/日`);
  console.log(`    20 遍 d50 ${p20.d50.toFixed(3)} 纯度 ${(p20.purity * 100).toFixed(1)}% 碾磨 ${p20.millCap.toFixed(0)} kg/日`);
  console.log(`    30 遍 d50 ${p30.d50.toFixed(3)} 纯度 ${(p30.purity * 100).toFixed(1)}% 碾磨 ${p30.millCap.toFixed(0)} kg/日`);
  ok(p4.d50 > p8.d50 && p8.d50 > p20.d50 && p20.d50 > p30.d50, '遍数越多，中位径越小');
  ok(p4.millCap > p8.millCap && p8.millCap > p20.millCap && p20.millCap > p30.millCap, '遍数越多，碾磨产能越低');
  near(p8.millCap, (CONST.grind.workHours / (CONST.grind.baseHours + CONST.grind.hoursPerPass * 8)) * CONST.grind.batchKg, 1e-9, '碾磨产能公式');
  ok(p8.purity > p4.purity, '8 遍比 4 遍纯（朱砂先磨细）');
  ok(p8.purity > p20.purity && p20.purity > p30.purity, '磨过头反而混入更细的脉石，纯度回落');
  ok(p4.hgSRecovery < p8.hgSRecovery && p8.hgSRecovery < p20.hgSRecovery, '遍数越多，细料中回收的朱砂比例越高');
  ok(p4.bottleneck === 0, '4 遍时细料不足，瓶颈在砂', String(p4.bottleneck));
  near(p8.millCap, 250, 1e-9, '默认 8 遍的碾磨产能 = 250 kg/日');
  const millCase = new ZhuSim({ feed: 300, grade: 50, grindPasses: 30, washCount: 1, settleHours: 6 }).derive();
  ok(millCase.bottleneck === 1, '高投料/高遍数/短澄浸时，瓶颈转到磨', String(millCase.bottleneck));
  ok(millCase.status === 'ok', '这个组合无质量报警');
}

console.log('\n【7】澄浸时间与质量报警');
{
  const s6 = new ZhuSim({ settleHours: 6 }).derive();
  const s24 = new ZhuSim({ settleHours: 24 }).derive();
  const s72 = new ZhuSim({ settleHours: 72 }).derive();
  const s120 = new ZhuSim({ settleHours: 120 }).derive();
  console.log(`    6 h d50 ${s6.d50.toFixed(2)} μm 纯度 ${(s6.purity * 100).toFixed(1)}% 日产 ${s6.pigmentPerDay.toFixed(2)} kg`);
  console.log(`    72 h d50 ${s72.d50.toFixed(2)} μm 纯度 ${(s72.purity * 100).toFixed(1)}% 日产 ${s72.pigmentPerDay.toFixed(2)} kg`);
  ok(s6.d50 > s24.d50 && s24.d50 > s72.d50 && s72.d50 > s120.d50, '澄浸越久，中位径越小');
  ok(s6.pigmentPerDay > s24.pigmentPerDay && s24.pigmentPerDay > s72.pigmentPerDay && s72.pigmentPerDay > s120.pigmentPerDay, '澄浸越久，日产量越低');
  ok(s6.status === 'coarse' && s6.statusLevel === 'warn', '6 h 判为 coarse / warn');
  ok(s6.bottleneck === 3, '澄浸偏短时瓶颈指向沉', String(s6.bottleneck));
  ok(s72.status === 'ok', '72 h（三日夜）状态正常');
  ok(s120.bottleneck === 0, '澄浸 120 h 时细料成为瓶颈', String(s120.bottleneck));
  near(s6.purity, 0.8882, 1e-3, '6 h 时纯度约 88.8%');
}

console.log('\n【8】产率、质量与银朱支线');
{
  const d = new ZhuSim().derive();
  near(d.purity, d.hgSFine / (d.hgSFine + d.gangueFine), 1e-12, '纯度 = 细浆中 HgS /（HgS + 脉石）');
  near(d.finePct, d.finePerOre / d.grindRet, 1e-12, '细料占研磨料 = 细料产率 / 研磨保留');
  near(d.hgSRecovery, d.grindRet * d.fC, 1e-12, '朱砂回收率 = 研磨保留 × 细浆中 HgS 质量比例');
  near(d.yieldPct, d.pigmentPerDay / d.feed, 1e-12, '二朱产率 = 日产二朱 / 日投矿');
  near(d.oreUsed, d.pigmentPerDay / d.finePerOre, 1e-9, '日处理矿 = 日产二朱 / 细料产率');
  near(d.headRed, d.oreUsed * d.grindRet - d.pigmentPerDay, 1e-9, '头朱沉料 = 处理矿 × 研磨保留 − 二朱');
  ok(d.colorScore > 0 && d.hiding > 0, '朱色评分与遮盖力为正');

  ok(CONST.liangPerJin === 16, '旧制 1 斤 = 16 两');
  near(CONST.silver.firstLiangPerJin + CONST.silver.tailLiangPerJin, 17.5, 1e-12, '14 两 + 3.5 两 = 17.5 两');
  near(CONST.silver.mingJinKg, 0.5968, 1e-12, '1 明斤 ≈ 0.5968 kg（C）');
  const sv = new ZhuSim({ silver: 1, hgFeed: 1 }).derive();
  const off = new ZhuSim({ silver: 0, hgFeed: 1 }).derive();
  near(sv.silverRed, (14 / 16) * CONST.silver.mingJinKg, 1e-12, '银朱：每斤水银得朱 14 两');
  near(sv.silverTail, (3.5 / 16) * CONST.silver.mingJinKg, 1e-12, '银朱：每斤水银得次朱 3.5 两');
  near(sv.sulfurPerDay, 2 * CONST.silver.mingJinKg, 1e-12, '石亭脂：每斤水银配二斤');
  near((sv.silverRed + sv.silverTail) / CONST.silver.mingJinKg, 1.09375, 1e-12, '产物总质量 = 1.09375 × 水银质量');
  ok(sv.silverRed + sv.silverTail > CONST.silver.mingJinKg, '产物质量大于水银质量（出数借硫质而生）');
  ok(sv.silverRed > 0 && sv.sulfurPerDay > 0, '支线打开后有读数');
  ok(off.silverRed === 0 && off.silverTail === 0 && off.sulfurPerDay === 0, '支线关闭时读数为 0');
  ok(sv.bottleneck === 3 && sv.status === 'ok', '银朱支线不改变主线瓶颈与状态');
  near(sv.silverMassRatio, 1.09375, 1e-12, 'silverMassRatio = 17.5 / 16');
}

console.log('\n【9】step / spinUp / 动画状态');
{
  const s = new ZhuSim();
  const th0 = s.theta;
  const t0 = s.time;
  s.step(0.1);
  ok(s.theta > th0 && s.time > t0, 'step 推进 theta 与 time');
  const th1 = s.theta;
  const t1 = s.time;
  s.paused = true;
  s.step(0.1);
  ok(s.theta === th1 && s.time === t1, '暂停时不推进');
  s.paused = false;
  s.timeScale = 0;
  s.step(0.1);
  ok(s.theta === th1 && s.time === t1, 'timeScale = 0 时不推进');
  s.timeScale = 1;
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts 返回 []');
  const s2 = new ZhuSim();
  s2.spinUp(5);
  ok(s2.theta >= 0 && s2.theta < Math.PI * 2, 'spinUp 后 theta 落在 [0, 2π)');
  ok(s2.time > 0, 'spinUp 推进 time');
  ok(typeof s.omega === 'number' && s.omega > 0, 'omega 保持为正');
}

console.log('\n【10】build 契约（mock canvas，不渲染）');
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
  const s = new ZhuSim();
  const world = buildWorld(scene, s);
  let meshes = 0;
  let points = 0;
  world.root.traverse((o) => {
    if (o.isMesh) meshes++;
    if (o.isPoints) points++;
  });
  console.log(`    mesh ${meshes} | points ${points} | hotspots ${world.hotspots.length}`);
  ok(meshes < 600, '总 mesh 控制在 600 以内', String(meshes));
  ok(points >= 3, '粒子系统 ≥3（朱砂尘、悬浮、水滴等）');
  ok(world.hotspots.length === PARTS.length, '热点数与 PARTS 数一致');
  ok(world.hotspots.every((h) => PARTS.some((p) => p.id === h.userData.hotspot)), '热点 userData.hotspot 全部对应 PARTS');
  ok(typeof world.update === 'function' && typeof world.setClipping === 'function' && typeof world.onParam === 'function', 'world 提供 update / setClipping / onParam');
  const d = s.derive();
  world.update(1 / 60, d);
  world.setClipping(true, 0.35);
  world.setClipping(false, 0.35);

  // 水飞/干磨切换
  s.set('wet', 0);
  world.onParam('wet', 0);
  world.update(1 / 60, s.derive());
  ok(world.groups.bigWaterGroup.visible === false, '关掉水飞后水飞缸水层隐藏');
  s.set('wet', 1);
  world.onParam('wet', 1);
  world.update(1 / 60, s.derive());
  ok(world.groups.bigWaterGroup.visible === true, '打开水飞后水飞缸水层显示');

  // 银朱支线切换
  s.set('silver', 1);
  world.onParam('silver', 1);
  world.update(1 / 60, s.derive());
  ok(world.groups.silverFire.visible === true, '打开银朱支线后火与蒸气显示');
  ok(world.particles.vapor.visible === true, '银朱蒸气粒子显示');
  s.set('silver', 0);
  world.onParam('silver', 0);
  world.update(1 / 60, s.derive());
  ok(world.groups.silverFire.visible === false, '关闭银朱支线后火与蒸气隐藏');
  ok(world.particles.vapor.visible === false, '银朱蒸气粒子隐藏');

  ok(world.pigmentPile && world.roller && world.bigStir, '暴露调试对象');
  ok(world.particles && world.particles.dust && world.particles.suspension && world.particles.drops, '暴露粒子对象');
  delete globalThis.document;
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
