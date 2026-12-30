/** 车仿真自检：node test/che.test.mjs */
import * as THREE from 'three';
import { CheSim } from '../src/artifacts/che/sim.js';
import {
  CONST, READOUTS, CHAIN, PASSAGE, PARTS, PARAM_DEFS, QUESTIONS, META,
  HISTORICAL, SOURCES, HISTORICAL_NOTE,
} from '../src/artifacts/che/data.js';
import che from '../src/artifacts/che/index.js';
import { buildWorld } from '../src/artifacts/che/build.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(6)} vs ${b.toFixed(6)})`);

console.log('\n【1】默认参数与数据契约');
{
  const s = new CheSim();
  const d = s.derive();
  console.log(`    行速 ${d.speed.toFixed(2)} km/h | 牵引力 ${d.traction.toFixed(0)} N | 功率 ${d.power.toFixed(0)} W`);
  console.log(`    滚阻 ${d.rollRes.toFixed(0)} N | 轴阻 ${d.axleRes.toFixed(0)} N | 需畜力 ${d.draftNeeded} | ${d.status}`);
  for (const r of READOUTS) ok(Number.isFinite(d[r.id]), `读数 ${r.id} 有有限值`, String(d[r.id]));
  ok(d.status === 'ok', '默认工况状态正常', d.status);
  ok(d.statusLevel === 'ok', '默认工况 statusLevel=ok');
  ok(d.bottleneck === -1, '默认没有瓶颈');
  ok(typeof d.statusText === 'string' && d.statusText.length > 0, 'statusText 非空');
  ok(typeof d.chainNote === 'string' && d.chainNote.length > 0, 'chainNote 非空');
  ok(CHAIN.length === 5 && CHAIN.join('|') === '轮|轴|载|牛|行', 'CHAIN 五环且顺序正确');
  ok(PARTS.length === 11 && PARTS.every((p) => p.id && p.name && p.role && p.basis && p.tech), 'PARTS 十一项且字段齐全');
  const ids = new Set(PARTS.map((p) => p.id));
  ok(['wheel', 'spoke', 'hub', 'axle', 'box', 'shaft', 'yoke', 'cargo', 'animal', 'road', 'prop'].every((x) => ids.has(x)), 'PARTS 覆盖轮辐毂轴辕载畜路支木');
  ok(PASSAGE.length >= 7, 'PASSAGE ≥7');
  ok(PASSAGE.every((p) => p.text && p.note && p.ev), 'PASSAGE 均带 text/note/ev');
  ok(PASSAGE.every((p) => ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), 'PASSAGE 证据等级合法');
  ok(PASSAGE.filter((p) => p.ev === 'A').length >= 8, '多数原文为 A 级');
  ok(!PASSAGE.some((p) => p.text.includes('凡四轮大车，量可载五千石')), '正文不取「五千石」异文');
  ok(QUESTIONS.length >= 5 && QUESTIONS.every((q) => q.q && q.a && q.why), '思考题 ≥5 且带 a/why');
  ok(PARAM_DEFS.length >= 5 && PARAM_DEFS.some((p) => p.toggle), '参数 ≥5 且至少一个 toggle');
  ok(PARAM_DEFS.filter((p) => p.toggle).length >= 2, '多个 toggle（牲畜 / 轴况 / 套车）');
  ok(META.image.src === '' && META.image.caption === '', 'META.image 无图（src/caption 为空）');
  ok(META.image.note.includes('暂未取得可用的公有领域数字化版本'), 'META.image.note 说明未放原图');
  ok(Array.isArray(HISTORICAL) && HISTORICAL.length >= 8 && HISTORICAL.every((h) => h.ev), '史料表');
  ok(Array.isArray(SOURCES) && SOURCES.length >= 3, '引用文献');
  ok(typeof HISTORICAL_NOTE === 'string' && HISTORICAL_NOTE.includes('辐计三十斤'), 'HISTORICAL_NOTE 记版本问题');
  ok(PASSAGE.some((p) => p.text.includes('辐计三十斤')), '原文引「辐计三十斤」');
  ok(PASSAGE.some((p) => p.text.includes('凡四轮大车，量可载五十石')), '原文引「五十石」');
  ok(HISTORICAL.some((h) => h.value.includes('五十石')), 'HISTORICAL 收「五十石」');

  // 器物入口契约
  ok(che.id === 'che' && che.title === '车' && che.chapter === '舟车第九 · 车', 'index：id / title / chapter');
  ok(Array.isArray(che.views) && che.views.some((v) => v.id === 'overview'), 'views 含 overview');
  ok(che.views.some((v) => v.id === 'section' && v.clip === true), 'views 含 section（clip:true）');
  ok(che.clip && Number.isFinite(che.clip.min) && Number.isFinite(che.clip.max) && Number.isFinite(che.clip.def), 'clip 提供 min/max/def');
  ok(typeof che.build === 'function' && typeof che.Sim === 'function', 'index 提供 build / Sim');
}

console.log('\n【2】单位换算与默认工况公式');
{
  const s = new CheSim();
  const d = s.derive();
  const R = CONST.roll.Rref;
  const mass = CONST.cart.emptyMass + s.p.load * CONST.shiKg;
  const N = mass * CONST.g;
  const crr = CONST.roll.crrRef * (CONST.roll.Rref / R);
  const Froll = crr * N;
  const Faxle = CONST.axle.muGreased * N * (CONST.cart.axleRadius / R);
  const F = Froll + Faxle;
  const v = Math.min(CONST.draft.horse.maxSpeed, CONST.draft.horse.power / F);
  const cg = (CONST.cart.emptyMass * (R + CONST.cart.cartCGAboveAxle) +
    s.p.load * CONST.shiKg * (R + CONST.cart.bedAboveAxle + CONST.cart.loadCGAboveBed)) / mass;
  near(1 * CONST.shiKg, 60, 1e-12, '1 石 = 60 kg');
  near(CONST.original.hubLengthChi, 1.5, 1e-12, '毂长 = 1.5 尺（原文一尺五寸）');
  near(CONST.original.hubLengthChi * CONST.chiM, 0.48, 1e-12, '毂长约 0.48 m（1 尺 = 0.32 m，E）');
  near(d.mass, mass, 1e-9, '总重 = 空车 250 + 载重(石)×60');
  near(d.traction, F, 1e-9, '牵引力 = 滚阻 + 轴阻（平路）');
  near(d.rollRes, Froll, 1e-9, '滚阻 = c_rr·N');
  near(d.axleRes, Faxle, 1e-9, '轴阻 = μ·N·r_axle/R');
  near(d.gradeRes, 0, 1e-12, '平路坡阻 = 0');
  near(d.speed, v * 3.6, 1e-9, '行速 km/h = v × 3.6');
  near(d.power, F * v, 1e-6, '功率 = F·v');
  near(d.powerUse, (F * v) / CONST.draft.horse.power, 1e-12, '功率利用 = P_used / P');
  near(d.rpm, (v / (2 * Math.PI * R)) * 60, 1e-9, '轮转速 = v/(2πR)×60');
  near(d.cg, cg, 1e-9, '重心高 = 加权平均');
  near(d.stability, (CONST.cart.track / 2) / cg, 1e-9, '稳定裕度 = 半轮距 / 重心高');
  near(d.spokes, 30, 1e-12, '轮辐 = 30（C，据奎章阁本）');
  near(d.hubLen, 1.5, 1e-12, '毂长读数 = 1.5 尺（A）');
  near(d.traction, d.rollRes + d.axleRes + d.gradeRes, 1e-9, '稳态牵引力 = 各阻力之和');
}

console.log('\n【3】轮半径 → 牵引力与稳定');
{
  const a = new CheSim({ R: 0.5 }).derive();
  const b = new CheSim({ R: 0.75 }).derive();
  const c = new CheSim({ R: 1.0 }).derive();
  const e = new CheSim({ R: 1.1 }).derive();
  console.log(`    R 0.50→1.10：牵引力 ${a.traction.toFixed(0)}→${e.traction.toFixed(0)} N，行速 ${a.speed.toFixed(1)}→${e.speed.toFixed(1)} km/h，稳定裕度 ${a.stability.toFixed(2)}→${e.stability.toFixed(2)}`);
  ok(a.traction > b.traction && b.traction > c.traction && c.traction > e.traction, '轮越大 → 牵引力单调减小');
  ok(a.rollRes > b.rollRes && b.rollRes > c.rollRes && c.rollRes > e.rollRes, '滚阻随 R 单调减小');
  ok(a.axleRes > b.axleRes && b.axleRes > c.axleRes && c.axleRes > e.axleRes, '轴阻随 R 单调减小');
  near(a.rollRes * 0.5, b.rollRes * 0.75, 1e-9, '平路时 F_roll ∝ 1/R（F_roll·R 恒定）');
  near(a.axleRes * 0.5, b.axleRes * 0.75, 1e-9, '平路时 F_axle ∝ 1/R（F_axle·R 恒定）');
  ok(a.speed <= b.speed && b.speed <= c.speed && c.speed <= e.speed, '轮越大 → 行速不减（受最高行速限制）');
  ok(a.stability > b.stability && b.stability > c.stability && c.stability > e.stability, '轮越大 → 稳定裕度单调减小');
  ok(b.status === 'ok', '默认轮半径状态 ok', b.status);
  ok(c.status === 'tipsy' && c.bottleneck === 0, '1.0 m 轮：重心高，瓶颈指向轮', c.status);
  ok(e.status === 'tipsy' && e.statusLevel === 'warn', '1.1 m 轮：轮大重心高');
  ok(b.stability > CONST.stability.minMargin && e.stability < CONST.stability.minMargin, '稳定裕度跨过下限 0.45');
  near(e.speed, CONST.draft.horse.maxSpeed * 3.6, 1e-9, '1.1 m 轮行速达到骡马最高行速');
}

console.log('\n【4】载重 → 行速（功率一定时）');
{
  const d0 = new CheSim({ load: 0 }).derive();
  const d5 = new CheSim({ load: 5 }).derive();
  const d10 = new CheSim({ load: 10 }).derive();
  const d15 = new CheSim({ load: 15 }).derive();
  const d19 = new CheSim({ load: 19 }).derive();
  const d20 = new CheSim({ load: 20 }).derive();
  const d50 = new CheSim({ load: 50 }).derive();
  console.log(`    0→19 石：行速 ${d0.speed.toFixed(1)}→${d19.speed.toFixed(1)} km/h；20 石：${d20.status}；50 石：需 ${d50.draftNeeded} 头`);
  ok(d0.speed >= d5.speed && d5.speed >= d10.speed && d10.speed > d15.speed && d15.speed > d19.speed, '载重增加 → 行速不增（功率受限后单调下降）');
  ok(d19.traction > d15.traction && d15.traction > d10.traction, '载重增加 → 牵引力上升');
  near(d10.power, CONST.draft.horse.power, 1e-6, '10 石：功率受限，P_used ≈ 700 W');
  near(d15.power, CONST.draft.horse.power, 1e-6, '15 石：功率受限，P_used ≈ 700 W');
  ok(d15.speed < d10.speed, '功率一定时，载重增加 → 行速下降');
  ok(d20.status === 'stall' && d20.statusLevel === 'warn', '20 石：单头骡马拉不动', d20.status);
  ok(d20.bottleneck === 2, '20 石拉不动时瓶颈指向载');
  ok(d20.draftNeeded === 2 && d50.draftNeeded === 3, '20 石需 2 头、50 石需 3 头');
  ok(d50.status === 'stall' && d50.bottleneck === 2, '50 石：拉不动，瓶颈在载');
  ok(d50.traction > d20.traction, '50 石牵引力更大');
  near(d20.mass, CONST.cart.emptyMass + 20 * CONST.shiKg, 1e-9, '20 石总重');
  // 20 石所需牵引力 = 2×800? 不应超过太多；模型给出 ceil。
  const need = Math.ceil(d20.traction / CONST.draft.horse.maxPull);
  near(d20.draftNeeded, need, 1e-12, '需畜力 = ceil(F/F_max)');
}

console.log('\n【5】坡度 → 牵引力与上坡');
{
  const d0 = new CheSim().derive();
  const d3 = new CheSim({ slope: 3 }).derive();
  const d4 = new CheSim({ slope: 4 }).derive();
  console.log(`    3% 坡：牵引力 ${d3.traction.toFixed(0)} N，行速 ${d3.speed.toFixed(1)} km/h，${d3.status}；4%：${d4.traction.toFixed(0)} N，${d4.status}`);
  const W = d0.mass * CONST.g;
  const theta = Math.atan(3 / 100);
  near(d3.gradeRes, W * Math.sin(theta), 1e-9, '坡阻 = W·sinθ');
  near(d3.traction, d3.rollRes + d3.axleRes + d3.gradeRes, 1e-9, '上坡牵引力 = 三阻力之和');
  ok(d3.traction > d0.traction, '上坡 → 牵引力增大');
  ok(d3.speed < d0.speed, '上坡 → 行速下降');
  ok(d3.status === 'uphill' && d3.statusLevel === 'ok', '3% 坡：可上坡', d3.status);
  ok(d4.traction > d3.traction && d4.gradeRes > d3.gradeRes, '4% 坡阻与牵引力更大');
  ok(d4.status === 'stall' && d4.statusLevel === 'warn', '4% 坡：单头骡马已拉不动', d4.status);
  ok(d4.bottleneck === 4, '坡道拉不动时瓶颈指向行');
  ok(d4.draftNeeded === 2, '4% 坡需 2 头');
  ok(d3.stability === d0.stability, '坡度不改变静态稳定裕度（模型简化）');
}

console.log('\n【6】轴摩擦 / 润滑');
{
  const on = new CheSim({ grease: 1 }).derive();
  const off = new CheSim({ grease: 0 }).derive();
  console.log(`    涂膏 ${on.axleRes.toFixed(0)} N（${on.status}）→ 干轴 ${off.axleRes.toFixed(0)} N（${off.status}），行速 ${on.speed.toFixed(1)}→${off.speed.toFixed(1)}`);
  ok(off.axleRes > on.axleRes, '干轴 → 轴阻增大');
  ok(off.traction > on.traction, '干轴 → 牵引力增大');
  ok(off.speed < on.speed, '干轴 → 行速下降');
  ok(off.status === 'dryAxle' && off.statusLevel === 'warn', '干轴触发警告');
  ok(off.bottleneck === 1, '干轴瓶颈指向轴');
  const N = on.mass * CONST.g;
  near(off.axleRes, CONST.axle.muDry * N * (CONST.cart.axleRadius / 0.75), 1e-9, '干轴轴阻公式');
  near(on.axleRes, CONST.axle.muGreased * N * (CONST.cart.axleRadius / 0.75), 1e-9, '涂膏轴阻公式');
}

console.log('\n【7】牛 / 骡马与卸车');
{
  const horse = new CheSim({ animal: 1 }).derive();
  const ox = new CheSim({ animal: 0 }).derive();
  const ox15 = new CheSim({ animal: 0, load: 15 }).derive();
  const oxR05 = new CheSim({ animal: 0, R: 0.5 }).derive();
  const off = new CheSim({ hitch: 0 }).derive();
  console.log(`    骡马 ${horse.speed.toFixed(1)} km/h / ${horse.power.toFixed(0)} W；牛 ${ox.speed.toFixed(1)} km/h / ${ox.power.toFixed(0)} W`);
  ok(horse.animal === '骡马' && ox.animal === '牛', '切换牲畜');
  ok(horse.speed > ox.speed, '默认工况骡马比牛快');
  ok(horse.power > ox.power, '骡马功率大于牛');
  near(horse.traction, ox.traction, 1e-12, '同一辆车，牵引力与牲畜种类无关');
  ok(ox15.status === 'stall' && ox15.bottleneck === 3, '牛拉 15 石：瓶颈指向牛', ox15.status);
  ok(oxR05.status === 'stall' && oxR05.bottleneck === 0, '牛 + 小轮：瓶颈指向轮', oxR05.status);
  ok(off.status === 'unhitched' && off.statusLevel === 'idle', '卸车 → idle');
  ok(off.speed === 0 && off.power === 0 && off.draftNeeded === 0, '卸车 → 无行速、无功率、无需畜力');
  ok(off.bottleneck === 3, '卸车瓶颈指向牛');
  ok(off.traction > 0, '卸车仍显示静态阻力（车还在）');
}

console.log('\n【8】步进、预热与状态位');
{
  const s = new CheSim();
  ok(s.theta === 0 && s.omega === 0 && s.time === 0 && s.distance === 0, '初始 theta/omega/time/distance 为 0');
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts 返回空数组');
  const d0 = s.derive();
  s.step(1 / 60);
  const d1 = s.derive();
  ok(s.v > 0 && s.v < d0.v, '第一步：行速从 0 向稳态上升', s.v.toFixed(4));
  ok(s.theta > 0 && s.distance > 0, 'theta 随轮转推进，里程累积');
  near(s.omega, s.v / s.p.R, 1e-9, 'omega = v / R');
  const v1 = s.v, th1 = s.theta, t1 = s.time, dist1 = s.distance;
  s.paused = true;
  s.step(1);
  ok(s.v === v1 && s.theta === th1 && s.time === t1 && s.distance === dist1, '暂停后不推进');
  s.paused = false;
  s.timeScale = 0;
  s.step(1);
  ok(s.v === v1 && s.theta === th1 && s.time === t1 && s.distance === dist1, 'timeScale = 0 时不推进');
  s.timeScale = 1;
  s.spinUp(60);
  const d = s.derive();
  near(s.v, d.v, 0.01, 'spinUp 后实际行速 ≈ 稳态行速');
  near(s.omega, s.v / s.p.R, 1e-9, '预热后 omega = v/R');
  ok(s.theta >= 0 && s.theta < Math.PI * 2, 'theta 归一化在 [0, 2π)');
  ok(s.time > 60, 'spinUp 推进时间');
  ok(s.distance > 60, 'spinUp 累积里程');
  ok(d1.status === 'ok' && d1.bottleneck === -1, '一步后默认仍正常');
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
  const s = new CheSim();
  const world = buildWorld(scene, s);
  const count = () => {
    let meshes = 0, points = 0;
    world.root.traverse((o) => {
      if (o.isMesh) meshes++;
      if (o.isPoints) points++;
    });
    return { meshes, points };
  };
  const c0 = count();
  console.log(`    mesh ${c0.meshes} | points ${c0.points} | hotspots ${world.hotspots.length}`);
  ok(c0.meshes < 600, '总 mesh 控制在 600 以内', String(c0.meshes));
  ok(world.hotspots.length === PARTS.length, '热点数与 PARTS 数一致');
  ok(world.hotspots.every((h) => PARTS.some((p) => p.id === h.userData.hotspot)), '热点 userData.hotspot 全部对应 PARTS');
  ok(typeof world.update === 'function' && typeof world.setClipping === 'function' && typeof world.onParam === 'function', 'world 提供 update / setClipping / onParam');

  // 参数联动：重建车轮不重复堆叠几何。
  world.update(1 / 60, s.derive());
  s.set('R', 0.95);
  world.onParam('R', 0.95);
  world.update(1 / 60, s.derive());
  const c1 = count();
  ok(c1.meshes === c0.meshes, '改轮半径重建后 mesh 数不变（不重复堆叠）', `${c0.meshes} → ${c1.meshes}`);
  ok(s.derive().status === 'tipsy', '0.95 m 轮：稳定裕度不足', s.derive().status);

  s.set('load', 30);
  world.onParam('load', 30);
  world.update(1 / 60, s.derive());
  s.set('animal', 0);
  world.onParam('animal', 0);
  s.set('hitch', 0);
  world.onParam('hitch', 0);
  s.set('slope', 3);
  world.onParam('slope', 3);
  world.update(1 / 60, s.derive());
  world.setClipping(true, 0);
  world.update(1 / 60, s.derive());
  world.setClipping(false, 0);
  ok(true, 'update / onParam / setClipping 可调用');
  delete globalThis.document;
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
