/**
 * 膏液（榨油）仿真与数据契约自检：node test/gaoye.test.mjs
 *
 * 重点断言：楔子力学（角—力—行程—功）、蒸炒温度窗口、压力—出油边际递减、
 * 得油斤两的换算、复榨/包饼等待、以及数据层对外壳的契约。
 */
import { GaoyeSim } from '../src/artifacts/gaoye/sim.js';
import art from '../src/artifacts/gaoye/index.js';
import {
  CONST, EVIDENCE, META, PASSAGE, PARTS, PARAM_DEFS, READOUTS,
  CHAIN, QUESTIONS, HISTORICAL,
} from '../src/artifacts/gaoye/data.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(5)} vs ${b.toFixed(5)})`);

const MA = (deg) => 1 / (2 * Math.tan((deg * Math.PI) / 360));

console.log('\n【0】数据契约');
{
  ok(art.id === 'gaoye', 'id = gaoye');
  ok(art.title === '膏液（榨油）', '标题');
  ok(art.chapter === '膏液第十二', '篇名');
  ok(art.Sim === GaoyeSim, 'Sim 指向 GaoyeSim');
  ok(typeof art.build === 'function', 'build 是函数');
  ok(art.views.some((v) => v.id === 'overview' && v.clip === false), 'views 含 overview');
  ok(art.views.some((v) => v.clip === true), 'views 含剖视（clip:true）');
  ok(art.clip && art.clip.min < art.clip.max && art.clip.def >= art.clip.min && art.clip.def <= art.clip.max, 'clip 范围合理');
  ok(Array.isArray(art.views) && art.views.length >= 5, '视角数量 ≥ 5', String(art.views.length));
  ok(META.image && META.image.src === '' && META.image.caption === ''
    && META.image.note.includes('暂未取得可用的公有领域数字化版本'), '插图：无图，附说明');
  ok(Array.isArray(PASSAGE) && PASSAGE.length >= 5, 'PASSAGE ≥ 5', String(PASSAGE.length));
  ok(PASSAGE.every((s) => s.id && s.sec && s.text && s.note && s.ev in EVIDENCE), 'PASSAGE 每条有 note 与证据等级');
  ok(PASSAGE.some((s) => s.text.includes('文火慢炒')), '原文含「文火慢炒」');
  ok(PASSAGE.some((s) => s.text.includes('蒸气腾足')), '原文含「蒸气腾足」');
  ok(PASSAGE.some((s) => s.text.includes('初次得油二分')), '原文含「初次得油二分」');
  ok(PASSAGE.some((s) => s.text.includes('桕皮油为上')), '原文含「桕皮油为上」');
  ok(PASSAGE.some((s) => s.text.includes('下沿凿一小孔')), '原文含「下沿凿一小孔」');
  ok(PARTS.length === 10 && new Set(PARTS.map((p) => p.id)).size === 10, 'PARTS 10 件且 id 唯一');
  ok(PARTS.every((p) => p.name && p.alias && p.group && p.ev in EVIDENCE && p.basis && p.role && p.tech && p.highlight), 'PARTS 字段齐全');
  ok(['seed', 'wok', 'steamer', 'cake', 'press', 'ram', 'wedge', 'maul', 'oil', 'cakePile'].every((id) => PARTS.some((p) => p.id === id)), 'PARTS 覆盖工艺链部件');
  ok(Array.isArray(QUESTIONS) && QUESTIONS.length >= 5, 'QUESTIONS ≥ 5', String(QUESTIONS.length));
  ok(QUESTIONS.every((q) => q.q && q.a && q.why), '思考题带 a、why');
  ok(PARAM_DEFS.some((d) => d.toggle === true), '至少一个 toggle:true 开关');
  ok(Array.isArray(HISTORICAL) && HISTORICAL.length >= 5 && HISTORICAL.every((h) => h.ev in EVIDENCE), 'HISTORICAL 带证据等级');
  ok(CHAIN.length === 5 && CHAIN[0] === '油料' && CHAIN[4] === '油', 'CHAIN 五环');
  ok(new Set(READOUTS.map((r) => r.id)).size === READOUTS.length, 'READOUTS id 唯一');

  const defaults = new GaoyeSim();
  ok(PARAM_DEFS.every((d) => d.id in defaults.p), 'PARAM_DEFS 都在 sim.p 里');
  ok(PARAM_DEFS.every((d) => defaults.p[d.id] === d.def), 'sim 默认值与 PARAM_DEFS.def 一致');
}

console.log('\n【1】默认参数');
{
  const s = new GaoyeSim();
  const d = s.derive();
  console.log(`    每石 ${d.oilPerShi.toFixed(2)} 斤 | 出油率 ${(d.oilYield * 100).toFixed(2)}% | 压强 ${d.pressure.toFixed(2)} MPa`);
  console.log(`    楔 MA=${d.mechAdvantage.toFixed(2)} | 需撞力 ${d.driveForce.toFixed(1)} kN | 楔程 ${d.wedgeTravel.toFixed(3)} m | 功 ${d.work.toFixed(1)} kJ`);
  ok(d.status === 'ok' && d.statusLevel === 'ok', '默认状态正常');
  ok(d.bottleneck === -1, '默认无瓶颈');
  ok(d.oilPerShi > 29.5 && d.oilPerShi < 31, '默认每石得油约 30 斤', d.oilPerShi.toFixed(2));
  ok(d.pressure > 1.3 && d.pressure < 1.5, '默认压强约 1.4 MPa', d.pressure.toFixed(2));
  ok(d.mechAdvantage > 2.7 && d.mechAdvantage < 3, '默认楔机械效益约 2.8', d.mechAdvantage.toFixed(2));
  ok(d.blows === 4, '默认 4 锤', String(d.blows));
  ok(d.statusText.length > 0 && d.chainNote.length > 0, '状态与链说明非空');
  ok(typeof d.statusLevel === 'string' && ['ok', 'warn', 'idle'].includes(d.statusLevel), 'statusLevel 合法');
  ok(d.bottleneck >= -1 && d.bottleneck < CHAIN.length, 'bottleneck 合法');
  for (const r of READOUTS) {
    ok(Number.isFinite(d[r.id]), `读数 ${r.label}（${r.id}）有值`, String(d[r.id]));
  }
}

console.log('\n【2】楔子：角—力—行程—功');
{
  const a20 = new GaoyeSim({ wedgeAngle: 20 }).derive();
  const a10 = new GaoyeSim({ wedgeAngle: 10 }).derive();
  const a8 = new GaoyeSim({ wedgeAngle: 8 }).derive();
  near(a20.mechAdvantage, MA(20), 1e-9, '20° MA 公式');
  near(a10.mechAdvantage, MA(10), 1e-9, '10° MA 公式');
  near(a8.mechAdvantage, MA(8), 1e-9, '8° MA 公式');

  ok(a10.mechAdvantage > a20.mechAdvantage, '楔角小 → 机械效益大');
  ok(a10.driveForce < a20.driveForce, '楔角小 → 需撞力小', `${a20.driveForce.toFixed(2)} → ${a10.driveForce.toFixed(2)} kN`);
  ok(a10.wedgeTravel > a20.wedgeTravel, '楔角小 → 楔程长', `${a20.wedgeTravel.toFixed(3)} → ${a10.wedgeTravel.toFixed(3)} m`);
  near(a10.pressure, a20.pressure, 1e-9, '压缩率相同 → 压强相同');
  near(a10.work, a20.work, 1e-6, '楔角改变，压榨功不变');
  near(a10.driveForce * a10.wedgeTravel, a10.work, 1e-6, 'F撞·s = 压榨功（10°）');
  near(a20.driveForce * a20.wedgeTravel, a20.work, 1e-6, 'F撞·s = 压榨功（20°）');
  near(a8.driveForce * a8.wedgeTravel, a8.work, 1e-6, 'F撞·s = 压榨功（8°）');
  near(a20.driveForce, a20.pressForce / a20.mechAdvantage, 1e-6, 'F撞 = F榨 / MA');
  ok(a10.blows > a20.blows, '楔角小 → 锤击数多', `${a20.blows} → ${a10.blows}`);
  near(a10.blows, Math.ceil(a10.wedgeTravel / 0.06 - 1e-9), 0, '锤击数 = ceil(楔程/单锤楔程)');
  ok(a10.driveForce > 0 && a20.driveForce > 0, '需撞力为正');
}

console.log('\n【3】蒸炒温度窗口');
{
  const fT = (T) => new GaoyeSim({ temp: T }).derive().thermal;
  near(fT(95), 1, 1e-12, '95°C 为得率峰值');
  ok(fT(60) < fT(80) && fT(80) < fT(95), '低温侧单调上升');
  ok(fT(95) > fT(110) && fT(110) > fT(130) && fT(130) > fT(140), '高温侧单调下降');
  ok(fT(60) < 0.5 && fT(130) < 0.4, '两端明显低于峰值');
  const c60 = new GaoyeSim({ temp: 60 }).derive();
  const c130 = new GaoyeSim({ temp: 130 }).derive();
  ok(c60.status === 'cold' && c60.statusLevel === 'warn' && c60.bottleneck === 1, '60°C → cold，瓶颈在蒸炒');
  ok(c130.status === 'scorch' && c130.statusLevel === 'warn' && c130.bottleneck === 1, '130°C → scorch，瓶颈在蒸炒');
  ok(new GaoyeSim({ temp: 80 }).derive().status === 'ok', '80°C 在窗口内');
  ok(new GaoyeSim({ temp: 110 }).derive().status === 'ok', '110°C 在窗口内');
  ok(c60.oilPerShi < new GaoyeSim({ temp: 95 }).derive().oilPerShi, '低温得油少');
  ok(c130.oilPerShi < new GaoyeSim({ temp: 95 }).derive().oilPerShi, '过火得油少');
}

console.log('\n【4】压力—出油：边际递减');
{
  const cs = [8, 16, 24, 32];
  const ds = cs.map((compress) => new GaoyeSim({ compress }).derive());
  const oils = ds.map((d) => d.oilPerShi);
  const incs = oils.slice(1).map((v, i) => v - oils[i]);
  console.log(`    压缩率 ${cs.join('/')}% → 每石 ${oils.map((v) => v.toFixed(1)).join(' / ')} 斤`);
  console.log(`    相邻增量 ${incs.map((v) => v.toFixed(2)).join(' / ')} 斤`);
  ok(oils.every((v, i) => i === 0 || v > oils[i - 1]), '压力/压缩越高，得油越多');
  ok(incs.every((v, i) => i === 0 || v < incs[i - 1]), '增量递减（凹函数）');
  for (const d of ds) {
    near(d.oilPerShi, CONST.yield.maxJinPerShi * (1 - Math.exp(-d.pressure / CONST.press.pHalf)), 1e-9, 'f_p = 1 − exp(−p/p½)');
    near(d.pressure, CONST.press.pPerCompress * d.compression, 1e-9, 'p = K·c');
  }
  const low = new GaoyeSim({ compress: 8 }).derive();
  ok(low.status === 'lowPressure' && low.bottleneck === 3, '8% 压缩 → 压力不足，瓶颈在楔榨');
  ok(ds[0].marginal > ds[3].marginal, '边际出油随压力下降');
  near(ds[2].pressForce, ds[2].pressure * CONST.press.area * 1000, 1e-6, '榨面总力 = p·A');
}

console.log('\n【5】复榨：初榨 2/3');
{
  const on = new GaoyeSim({ repress: 1 }).derive();
  const off = new GaoyeSim({ repress: 0 }).derive();
  near(off.oilPerShi / on.oilPerShi, 2 / 3, 1e-9, '不复榨 = 复榨 × 2/3');
  ok(off.oilPerShi < on.oilPerShi, '不复榨得油少', `${off.oilPerShi.toFixed(2)} < ${on.oilPerShi.toFixed(2)} 斤/石`);
  ok(on.status === 'ok', '复榨开启时状态正常');
  ok(off.chainNote.includes('枯饼未复榨'), '不复榨时链说明提示枯饼');
}

console.log('\n【6】包饼等待');
{
  const d0 = new GaoyeSim({ wrapWait: 0 }).derive();
  const d90 = new GaoyeSim({ wrapWait: 90 }).derive();
  const d60 = new GaoyeSim({ wrapWait: 60 }).derive();
  near(d0.wrapKeep, 1, 1e-12, '等待 0 s → 保持 100%');
  near(d90.wrapKeep, 1 - 0.25 * (1 - Math.exp(-1)), 1e-9, '90 s 保持率');
  ok(d0.oilPerShi > d90.oilPerShi, '等待越久，得油越少', `${d0.oilPerShi.toFixed(2)} → ${d90.oilPerShi.toFixed(2)} 斤/石`);
  ok(d60.status === 'ok', '60 s 尚未触发提示（阈值为 > 60 s）');
  ok(d90.status === 'wrap' && d90.statusLevel === 'warn' && d90.bottleneck === 2, '90 s → 包饼瓶颈');
  ok(d90.chainNote.includes('疾裹'), '包饼链说明引原文「疾裹」');
}

console.log('\n【7】斤两与单位换算');
{
  const s = new GaoyeSim({ seed: 2 });
  const d = s.derive();
  const massPerShi = d.oilPerShi * CONST.jinKg;
  near(massPerShi, 30.2147 * CONST.jinKg, 0.01, '1 石油的 kg 数 = 斤数 × 0.5968');
  near(d.oilMass, massPerShi * 2, 1e-9, '2 石得油 = 每石 kg × 2');
  near(d.oilYield, d.oilMass / (2 * CONST.shiKg), 1e-12, '出油率 = 油 kg / 料 kg');
  near(d.seedPerOil, 2 * CONST.shiKg / d.oilMass, 1e-12, '单位油耗料 = 料 kg / 油 kg');
  near((CONST.yield.standardJinPerShi * CONST.jinKg) / CONST.shiKg, 0.2984, 1e-4, '原文 30 斤/石 ≈ 29.84%');
  near((CONST.yield.maxJinPerShi * CONST.jinKg) / CONST.shiKg, 0.397867, 1e-6, '原文 40 斤/石 ≈ 39.79%');
  ok(CONST.jinKg > 0.59 && CONST.jinKg < 0.6, '1 斤≈0.5968 kg');
  ok(CONST.shiKg === 60, '1 石菜籽≈60 kg（E）');
  ok(d.oilMass > 35 && d.oilMass < 37, '2 石约 36 kg 油', d.oilMass.toFixed(2));
}

console.log('\n【8】松楔（卸压）');
{
  const s = new GaoyeSim({ release: 1 });
  const d = s.derive();
  ok(d.oilPerShi === 0 && d.oilMass === 0, '松楔后不得油');
  ok(d.pressure === 0 && d.pressForce === 0, '松楔后压力为零');
  ok(d.driveForce === 0 && d.wedgeTravel === 0 && d.blows === 0 && d.work === 0, '松楔后撞力/楔程/锤数/功归零');
  ok(d.mechAdvantage > 0, '机械效益仍显示（楔角属性）');
  ok(d.status === 'release' && d.statusLevel === 'idle' && d.bottleneck === 3, 'release / idle / 楔榨');
}

console.log('\n【9】动力学与公共接口');
{
  const s = new GaoyeSim();
  ok(s.drainImpacts().length === 0, 'drainImpacts() 返回 []');
  ok(typeof s.step === 'function' && typeof s.spinUp === 'function' && typeof s.set === 'function', '接口齐全');
  ok('theta' in s && 'omega' in s && 'time' in s && 'timeScale' in s && 'paused' in s, 'theta/omega/time/timeScale/paused 存在');

  const t0 = s.time;
  s.timeScale = 2;
  s.step(0.1);
  near(s.time - t0, 0.2, 1e-9, 'timeScale 放大时间步');
  s.paused = true;
  const t1 = s.time;
  s.step(0.5);
  near(s.time, t1, 1e-12, '暂停后时间不走');
  s.paused = false;
  s.timeScale = 1;

  s.spinUp(3);
  ok(s.omega > 1, '预热后撞木在摆动', s.omega.toFixed(2));
  ok(s.theta >= 0 && s.theta < Math.PI * 2, 'theta 在 [0, 2π)');
  ok(s.time > 3, '预热推进时间');

  const r = new GaoyeSim({ release: 1 });
  r.spinUp(5);
  near(r.omega, 0, 1e-3, '松楔时撞木会停下');
}

console.log('\n【10】读数全量性与状态文案');
{
  const cases = [
    new GaoyeSim().derive(),
    new GaoyeSim({ temp: 60 }).derive(),
    new GaoyeSim({ temp: 130 }).derive(),
    new GaoyeSim({ compress: 8 }).derive(),
    new GaoyeSim({ wrapWait: 90 }).derive(),
    new GaoyeSim({ release: 1 }).derive(),
    new GaoyeSim({ repress: 0 }).derive(),
    new GaoyeSim({ compress: 30, wedgeAngle: 8 }).derive(),
  ];
  ok(cases.every((d) => READOUTS.every((r) => Number.isFinite(d[r.id]))), '所有工况下 READOUTS 都有有限值');
  ok(cases.every((d) => typeof d.statusText === 'string' && d.statusText.length > 0), '所有工况都有状态文案');
  ok(cases.every((d) => ['ok', 'warn', 'idle'].includes(d.statusLevel)), '所有工况 statusLevel 合法');
  ok(cases.every((d) => d.bottleneck === -1 || (d.bottleneck >= 0 && d.bottleneck < CHAIN.length)), '所有工况 bottleneck 合法');
  ok(cases.every((d) => typeof d.chainNote === 'string' && d.chainNote.length > 0), '所有工况 chainNote 非空');
  const limit = new GaoyeSim({ compress: 30, wedgeAngle: 8 }).derive();
  ok(limit.status === 'wedgeLimit', '8°/30% 触发楔程上限提示', limit.status);
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
