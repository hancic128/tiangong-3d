/** 石碾仿真自检：node test/shinian.test.mjs */
import { ShinianSim } from '../src/artifacts/shinian/sim.js';
import {
  CONST, READOUTS, PARAM_DEFS, CHAIN, PASSAGE, PARTS, QUESTIONS, META,
  HISTORICAL, SOURCES, HISTORICAL_NOTE, EVIDENCE,
} from '../src/artifacts/shinian/data.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${Number(a).toFixed(4)} vs ${Number(b).toFixed(4)})`);
const TAU = Math.PI * 2;

const base = new ShinianSim();
const d0 = base.derive();

console.log('\n【1】默认参数与全部读数');
{
  console.log(`    转速 ${d0.rpm.toFixed(1)} 转/分 | 得米率 ${(d0.Y * 100).toFixed(1)}% | 碎米率 ${(d0.B * 100).toFixed(1)}% | 日产白米 ${d0.dayRice.toFixed(0)} kg`);
  for (const r of READOUTS) ok(Number.isFinite(d0[r.id]), `读数 ${r.id} 有值`, String(d0[r.id]));
  ok(d0.status === 'ok', '默认工况状态正常', d0.status);
  ok(d0.bottleneck === -1, '默认没有瓶颈节点', String(d0.bottleneck));
  ok(typeof d0.statusText === 'string' && d0.statusText.length > 4, '状态栏有文案');
  ok(typeof d0.chainNote === 'string' && d0.chainNote.length > 4, '传送链有说明');
  ok(d0.statusLevel === 'ok', '状态等级为 ok');
}

console.log('\n【2】运动学：ω → v 的关系');
{
  const p = base.p;
  const omega = (p.rpm * TAU) / 60;
  near(d0.vRoll, omega * (p.Droll / 2), 1e-9, '辊面线速度 v = ω·R_轮');
  near(d0.vSweep, omega * (p.Dpan / 2), 1e-9, '碾程速度 = ω·R_盘');
  near(d0.vOx, omega * p.rArm, 1e-9, '牛步速 = ω·r_臂');
  near(d0.tauOx, p.oxen * p.pull * p.rArm, 1e-9, '牛挽力矩 τ = n·F·r');
  near(d0.powerIn, d0.tauRes * omega, 1e-6, '输入功率 = 阻力矩 × 角速度');
  ok(d0.powerIn <= d0.tauOx * omega + 1e-6, '输入功率不超过牛能给出的功率（τ牛·ω）');
  near(d0.powerGrain + d0.powerLoss, d0.powerIn, 1e-6, '功率分解：有效 + 损耗 = 输入');
  ok(d0.powerGrain > 0 && d0.powerLoss > 0, '有效功率与损耗都为正');
  ok(d0.contactLen > 0 && d0.contactLen < 0.5, '接触弧长在合理范围', d0.contactLen.toFixed(3));
  ok(d0.tContact > 0, '接触停留时间为正', d0.tContact.toFixed(3));
  near(d0.Robit, p.Dpan / 2 - p.Droll / 2, 1e-9, '转轮公转轨道半径 = R盘 − r轮');
  ok(d0.Y <= d0.R + 1e-9, '得米率不超过脱膜完整率');
  ok(d0.dayRice <= d0.dayIn + 1e-9, '日产白米不超过日碾谷量');
  near(d0.dayIn, d0.qIn * p.dayHours, 1e-6, '日碾谷量 = 时产量 × 日作时数');
}

console.log('\n【3】含水率：两侧都变差（「必极燥之谷，稍润则碎断」）');
{
  for (const w of [4, 6, 7]) ok(new ShinianSim({ moisture: w }).derive().status === 'dry', `含水率 ${w}%：判「太干」`);
  for (const w of [14, 16, 20]) ok(new ShinianSim({ moisture: w }).derive().status === 'wet', `含水率 ${w}%：判「稍润」`);

  const dry = new ShinianSim({ moisture: 4 }).derive();
  const wet = new ShinianSim({ moisture: 20 }).derive();
  const best = new ShinianSim({ moisture: 8 }).derive();
  ok(best.Y > dry.Y * 2 && best.Y > wet.Y * 2, '适润时得米率远高于两侧');
  ok(best.dayRice > dry.dayRice * 2 && best.dayRice > wet.dayRice * 2, '适润时日产白米远高于两侧');
  ok(dry.B > best.B * 5, '太干时碎米率飙升（碎，不是黏）', `${(dry.B * 100).toFixed(1)}%`);
  ok(wet.Y < best.Y && wet.dayRice < best.dayRice * 0.5, '稍润时得米率与日产白米大幅下降');
  ok(wet.etaWet < 1 && best.etaWet === 1, '稍润时传递效率下降（打滑/黏盘）',
    `${best.etaWet.toFixed(2)} → ${wet.etaWet.toFixed(2)}`);
  ok(dry.status === 'dry' && dry.bottleneck === 2, '太干瓶颈指向「转轮」');
  ok(wet.status === 'wet' && wet.bottleneck === 1, '稍润瓶颈指向「碾盘」');

  // 含水率的三档
  ok(new ShinianSim({ moisture: 10 }).derive().status === 'ok', '默认 10% 落在适润窗口内');
  const ys = [4, 6, 8, 10, 13, 16, 20].map((w) => new ShinianSim({ moisture: w }).derive().dayRice);
  ok(ys[2] > ys[0] && ys[2] > ys[6], '产量曲线两头低、中间高');
}

console.log('\n【4】转速：有效功率涨、碎米涨、日产白米有驼峰');
{
  const rows = [1, 3, 5, 7, 9, 11, 13, 15, 18, 21, 24].map((rpm) => ({ rpm, ...new ShinianSim({ rpm }).derive() }));
  for (const r of rows) console.log(`    ${String(r.rpm).padStart(2)} 转/分  P有效 ${r.powerGrain.toFixed(0)} W  碎米 ${(r.B * 100).toFixed(1)}%  日产 ${r.dayRice.toFixed(0)} kg`);
  let peak = 0;
  for (let i = 1; i < rows.length; i++) if (rows[i].dayRice > rows[peak].dayRice) peak = i;
  ok(peak > 0 && peak < rows.length - 1, '日产白米最大值在区间内部（驼峰）', `${rows[peak].rpm} 转/分`);
  ok(rows[peak].dayRice > rows[0].dayRice * 3, '低转速时日产明显低');
  ok(rows[rows.length - 1].dayRice < rows[peak].dayRice, '最高转速时日产低于峰值',
    `${rows[peak].dayRice.toFixed(0)} → ${rows[rows.length - 1].dayRice.toFixed(0)}`);
  const pLow = rows[2].powerGrain, pHigh = rows[rows.length - 1].powerGrain;
  ok(pHigh > pLow, '转速越高有效功率越大（功率大不等于产量高）', `${pLow.toFixed(0)} → ${pHigh.toFixed(0)} W`);
  ok(rows[rows.length - 1].B > rows[0].B * 5, '转速越高碎米率越高');
  ok(rows[rows.length - 1].Y < rows[0].Y, '转速越高得米率越低');
}

console.log('\n【5】间隙：脱膜完整率 vs 碎米率的权衡（得米率驼峰）');
{
  const gaps = [1, 1.5, 2, 2.5, 3, 4, 6, 8, 10, 12];
  const ys = gaps.map((g) => new ShinianSim({ gap: g }).derive().Y);
  let pk = 0;
  for (let i = 1; i < ys.length; i++) if (ys[i] > ys[pk]) pk = i;
  ok(pk > 0 && pk < ys.length - 1, '得米率峰值在间隙区间内部', `${gaps[pk]} mm`);
  const tight = new ShinianSim({ gap: 1 }).derive();
  const wide = new ShinianSim({ gap: 12 }).derive();
  ok(tight.B > wide.B * 3, '间隙太紧碎米率飙升', `${(tight.B * 100).toFixed(1)}%`);
  ok(tight.R > wide.R, '间隙紧时脱膜完整率更高', `${(tight.R * 100).toFixed(1)}% vs ${(wide.R * 100).toFixed(1)}%`);
  ok(tight.status === 'tight', '间隙 1 mm 状态判「间隙太紧」');
  ok(wide.Y < ys[pk], '间隙太大得米率下降');
}

console.log('\n【6】谷层厚度：太薄空转、太厚打滑（窗口）');
{
  const loads = [2, 4, 6, 8, 10, 12, 15, 18, 20, 22, 25, 30];
  const dr = loads.map((l) => new ShinianSim({ load: l }).derive());
  let pk = 0;
  for (let i = 1; i < dr.length; i++) if (dr[i].dayRice > dr[pk].dayRice) pk = i;
  ok(pk > 0 && pk < dr.length - 1, '日产白米峰值在谷层厚度区间内部', `${loads[pk]} mm`);
  ok(dr[0].dayRice < dr[pk].dayRice / 4, '太薄时日产大幅下降', dr[0].dayRice.toFixed(0) + ' kg');
  ok(dr[dr.length - 1].dayRice < dr[pk].dayRice, '太厚时日产下降', dr[dr.length - 1].dayRice.toFixed(0) + ' kg');
  ok(dr[0].status === 'thin', '谷层太薄判「thin」');
  ok(dr[dr.length - 1].status === 'thick', '谷层太厚判「thick」');
}

console.log('\n【7】一牛 = 五人（A）与模型的人力当量');
{
  const ox = new ShinianSim({ oxen: 1 }).derive();
  near(ox.oxMen, CONST.ox.menPerOx, 1e-12, '一牛折合人力 = 原文的 5 人（A）');
  near(ox.effMen, ox.powerGrain / CONST.person.power, 1e-9, '有效出力折合人力 = 有效功率 ÷ 75 W');
  ok(ox.effMen < ox.oxMen, '模型算出的有效人力当量小于原文的 5 人',
    `${ox.effMen.toFixed(2)} < ${ox.oxMen}`);
  ok(new ShinianSim({ oxen: 2 }).derive().oxMen === 10, '两头牛折合 10 人');
  ok(new ShinianSim({ oxen: 0 }).derive().status === 'nopower', '没有牛时停摆');
  ok(new ShinianSim({ oxen: 0 }).derive().bottleneck === 0, '没牛时瓶颈指向「牛力」');
  ok(new ShinianSim({ rpm: 0 }).derive().status === 'stop', '转速为 0 时停在「stop」');
}

console.log('\n【8】未砻 vs 已砻：燥干之谷入碾亦省砻也');
{
  const raw = new ShinianSim({ threshed: 0 }).derive();
  const hulled = new ShinianSim({ threshed: 1 }).derive();
  ok(raw.saveHull > 0, '未砻时省砻量 > 0');
  near(hulled.saveHull, 0, 1e-12, '已砻过则没有壳可省（省砻量 = 0）');
  ok(hulled.Y > raw.Y, '已砻过的糙米得米率更高', `${(raw.Y * 100).toFixed(1)}% → ${(hulled.Y * 100).toFixed(1)}%`);
  ok(hulled.dayRice > raw.dayRice, '已砻过时日产白米更高');
  ok(raw.hullIn > 0, '未砻时入碾谷带壳');

  // 「燥干」才省砻：含水率越高，省砻越少
  const drySave = new ShinianSim({ threshed: 0, moisture: 8 }).derive().saveHull;
  const wetSave = new ShinianSim({ threshed: 0, moisture: 16 }).derive().saveHull;
  ok(drySave > wetSave, '谷越干越能省砻', `${drySave.toFixed(1)} → ${wetSave.toFixed(1)} kg/日`);
}

console.log('\n【9】牛数 / 日作时数 / 边界');
{
  // 一头牛在 24 转/分时被功率卡住；两头牛能到，但产量反降
  const one = new ShinianSim({ rpm: 24, oxen: 1 }).derive();
  const two = new ShinianSim({ rpm: 24, oxen: 2 }).derive();
  ok(one.rpm < 24, '一头牛拉不到 24 转/分（被功率上限卡住）', one.rpm.toFixed(1));
  ok(two.rpm > one.rpm, '两头牛能拉到更高转速');
  ok(two.dayRice < one.dayRice, '但日产白米没有翻倍，反而下降',
    `${one.dayRice.toFixed(0)} → ${two.dayRice.toFixed(0)} kg`);

  near(new ShinianSim({ dayHours: 14 }).derive().dayRice,
    2 * new ShinianSim({ dayHours: 7 }).derive().dayRice, 1e-6, '日产白米与日作时数成正比');

  // 参数取 min / max 不得出现 NaN / Infinity
  for (const def of PARAM_DEFS) {
    if (def.toggle) continue;
    for (const v of [def.min, def.max]) {
      const x = new ShinianSim({ [def.id]: v }).derive();
      for (const r of READOUTS) {
        ok(Number.isFinite(x[r.id]), `${def.id}=${v}：${r.id} 有限`, String(x[r.id]));
      }
    }
  }
}

console.log('\n【10】动力学与接口');
{
  const s = new ShinianSim();
  const th0 = s.theta;
  s.step(1 / 60);
  ok(s.time > 0, 'step 推进 time');
  ok(s.theta !== th0, 'step 推进 theta（碾轴在转）');
  ok(s.theta >= 0 && s.theta < TAU, 'theta 归一化到 [0,2π)');
  ok(s.omega > 0, 'omega 跟上实际转速');
  const ts = s.timeScale;
  s.spinUp(5);
  near(s.timeScale, ts, 1e-12, 'spinUp 恢复 timeScale');
  ok(Array.isArray(s.drainImpacts()), 'drainImpacts() 返回数组');
  const before = s.time;
  s.paused = true; s.step(0.1);
  near(s.time, before, 1e-12, 'paused 时 step 不推进');
  s.paused = false; s.timeScale = 2; s.step(0.1);
  near(s.time, before + 0.2, 1e-9, 'timeScale 缩放 dt');
}

console.log('\n【11】数据契约与史料边界');
{
  ok(META.image.src === '', 'META.image.src 为空（不放来源不明的图）');
  ok(/未放原图/.test(META.image.note || ''), 'META.image.note 说明为什么没有原图');
  ok(PASSAGE.length >= 2, '原文按段提供');
  ok(PASSAGE.every((p) => p.note && p.ev), '每条 PASSAGE 都有 note 与 ev');
  ok(PASSAGE.some((p) => p.text.includes('凡碾，砌石为之，承藉、转轮皆用石。')), '原文含核心句');
  ok(PASSAGE.some((p) => p.text.includes('必极燥之谷，稍润则碎断也')), '原文含干湿句');
  ok(PARTS.every((p) => p.id && p.name && p.basis && p.role && p.tech && p.highlight), '部件字段完整');
  ok(PARTS.every((p) => ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), '部件证据等级合法');
  ok(PARTS.length >= 8, '部件至少 8 个', String(PARTS.length));
  ok(QUESTIONS.length >= 8, '思考题至少 8 道', String(QUESTIONS.length));
  ok(QUESTIONS.every((q) => q.q && q.a && q.why), '思考题都有 q / a / why');
  ok(QUESTIONS.every((q) => !/待算|待补|TODO/.test(q.a)), '思考题答案都已填（没有占位符）');
  ok(CHAIN.length === 5, 'CHAIN 有 5 个节点', CHAIN.join('、'));
  ok(PARAM_DEFS.every((p) => p.id in new ShinianSim().p), '每个滑杆都有默认值');
  ok(PARAM_DEFS.some((p) => p.toggle), '至少一个 toggle（已砻过）');
  ok(HISTORICAL.some((h) => /一牛之力/.test(h.value || h.label) && h.ev === 'A'), '史料表保留 A 级原文');
  ok(HISTORICAL.some((h) => h.ev === 'E'), '史料表把复原数字标成 E');
  ok(typeof HISTORICAL_NOTE === 'string' && HISTORICAL_NOTE.length > 20, '有「怎么读这组数」');
  ok(SOURCES.length >= 3, '引用文献至少 3 条', String(SOURCES.length));
  ok(SOURCES.some((s) => (s.url || '').includes('wikisource')), '给出维基文库底本 URL');
  ok(!!EVIDENCE.A && !!EVIDENCE.E, '证据等级字典齐全');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
