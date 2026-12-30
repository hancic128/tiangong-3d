/** 龙骨水车仿真自检：node test/longgushuiche.test.mjs */
import fs from 'node:fs';
import { LonggushuicheSim } from '../src/artifacts/longgushuiche/sim.js';
import {
  CONST, META, PASSAGE, PARTS, PARAM_DEFS, READOUTS, CHAIN, QUESTIONS,
} from '../src/artifacts/longgushuiche/data.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(5)} vs ${b.toFixed(5)})`);
const TAU = Math.PI * 2;

console.log('\n【1】数据契约');
{
  const s = new LonggushuicheSim();
  const d = s.derive();
  const missing = READOUTS.map((r) => r.id).filter((id) => typeof d[id] !== 'number' || !Number.isFinite(d[id]));
  ok(missing.length === 0, 'derive() 覆盖 READOUTS 全部 id', missing.join(',') || '13/13');
  ok(typeof d.statusText === 'string' && d.statusText.length > 0, '有 statusText');
  ok(['ok', 'warn', 'idle'].includes(d.statusLevel), 'statusLevel ∈ {ok,warn,idle}', d.statusLevel);
  ok(Number.isInteger(d.bottleneck) && d.bottleneck >= -1 && d.bottleneck < CHAIN.length,
    'bottleneck 是 CHAIN 下标或 -1', String(d.bottleneck));
  ok(typeof d.chainNote === 'string' && d.chainNote.length > 0, '有 chainNote');
  ok(Array.isArray(CHAIN) && CHAIN.every((x) => typeof x === 'string'), 'CHAIN 是字符串数组');
  ok(PARAM_DEFS.some((p) => p.toggle), '至少一个 toggle 开关（牛力）');
  ok(PARTS.length >= 6 && PARTS.every((p) => p.id && p.name && p.ev), 'PARTS 结构完整');
  ok(QUESTIONS.length >= 5 && QUESTIONS.every((q) => q.q && q.a && q.why), '思考题 ≥ 5，且都有 a/why');
  ok(PASSAGE.length >= 2 && PASSAGE.every((p) => p.text && p.note && p.ev), 'PASSAGE 都有 note 与 ev');
  ok(META.image.src === 'assets/longgushuiche-tiangong.png', '使用指定文物图');
  ok(/书格/.test(META.image.credit) && /CC BY 4\.0/.test(META.image.credit), '插图署名含书格与 CC BY 4.0');
  ok(fs.existsSync(new URL('../assets/longgushuiche-tiangong.png', import.meta.url)), '插图文件存在');
}

console.log('\n【2】核心公式 Q = A·v·fill');
{
  for (const opts of [{}, { H: 1.5 }, { ox: 1 }, { nPeople: 5 }, { personPower: 35 }, { eta: 0.7 }]) {
    const s = new LonggushuicheSim(opts);
    const d = s.derive();
    near(d.Q, d.A * d.vChain * d.fill, 1e-14, `Q=A·v·fill ${JSON.stringify(opts)}`);
  }
  const s = new LonggushuicheSim();
  const d = s.derive();
  near(d.A, CONST.trough.width * CONST.trough.boardHeight, 1e-14, 'A = 槽宽 × 板高');
  near(d.qLiftH, d.Q * 3600, 1e-12, 'm³/h = m³/s × 3600');
}

console.log('\n【3】功率平衡：P_need = ρgQH/η + k·v³');
{
  const s = new LonggushuicheSim();
  const d = s.derive();
  const lift = CONST.rhoWater * CONST.g * d.Q * d.H;
  near(d.pLift, lift, 1e-9, 'P_lift = ρgQH');
  const expected = lift / s.p.eta + CONST.loss.k * Math.pow(d.vChain, 3);
  near(d.pReq, expected, 1e-6, 'P_need = P_lift/η + k v³');
  near(d.pReq, d.P, 0.01, '默认功率受限：所需功率 ≈ 人力 90 W');
  near(d.P, CONST.humanPower, 1e-12, '一人默认 90 W');
  ok(d.powerLimited, '默认由功率平衡决定链速');
  ok(d.vChain <= d.vLimit + 1e-12, '实际链速不超过功率极限');
}

console.log('\n【4】牛力 = 2 × 人力（原文「牛则倍之」）');
{
  const human = new LonggushuicheSim();
  const ox = new LonggushuicheSim({ ox: 1 });
  const a = human.derive(), b = ox.derive();
  near(b.P, 2 * a.P, 1e-12, '牛力输入功率 = 2 × 人力');
  const ratio = b.muPerDay / a.muPerDay;
  ok(ratio > 1.8 && ratio < 2.05, '日灌田约 2 倍（含少量打滑损失）', ratio.toFixed(3));
  near(b.vsHuman, ratio, 1e-9, '「较一人之力」与日灌田比一致');
  ok(b.vChain > a.vChain && b.Q > a.Q, '牛力链速与提水量都更高');
}

console.log('\n【5】提升高度 ↑ → 同功率提水 ↓');
{
  const ds = [1.0, 1.25, 1.5].map((H) => new LonggushuicheSim({ H }).derive());
  ok(ds.every((d, i) => i === 0 || d.Q < ds[i - 1].Q), 'Q 随 H 单调下降',
    ds.map((d) => (d.Q * 1000).toFixed(2)).join(' → ') + ' L/s');
  ok(ds.every((d, i) => i === 0 || d.vChain < ds[i - 1].vChain), '链速随 H 下降');
  const r = ds[0].Q / ds[2].Q;
  ok(r > 1.3 && r < 1.7, '1.0 → 1.5 m 时 Q 约为原来的 2/3', r.toFixed(3));
  const muR = ds[0].muPerDay / ds[2].muPerDay;
  ok(muR > 1.3 && muR < 1.7, '日灌田同样约降到 2/3', muR.toFixed(3));
}

console.log('\n【6】亩换算：5 cm × 666.7 m²');
{
  const s = new LonggushuicheSim();
  const d = s.derive();
  const oneMu = CONST.muM2 * CONST.muDepthM;
  near(oneMu, 33.3335, 1e-3, '一亩 × 5 cm ≈ 33.3 m³');
  const dailyVol = d.Q * 3600 * s.p.workHours;
  near(d.muPerDay, dailyVol / (CONST.muM2 * (s.p.depth / 100)), 1e-9, '日灌田 = 日提水量 ÷ 亩需水');
  ok(d.muPerDay > 4.5 && d.muPerDay < 5.5, '默认一人约 5 亩/日（原文「灌田五亩」）', d.muPerDay.toFixed(2));
  const five = d.muPerDay * oneMu;
  ok(five > 150 && five < 180, '五亩约 166.7 m³/日', five.toFixed(1));
  // workHours 与 depth 的标度
  const w2 = new LonggushuicheSim({ workHours: 20 }).derive();
  near(w2.muPerDay, 2 * d.muPerDay, 1e-9, '日灌田 ∝ 日作时数');
  const d2 = new LonggushuicheSim({ depth: 10 }).derive();
  near(d2.muPerDay, d.muPerDay / 2, 1e-9, '日灌田 ∝ 1/水层');
}

console.log('\n【7】小水车：一人出力降到 35 W → 约 2 亩');
{
  const small = new LonggushuicheSim({ personPower: 35 });
  const d = small.derive();
  ok(d.muPerDay > 1.7 && d.muPerDay < 2.2, '对应「竟日之功可灌二亩」', d.muPerDay.toFixed(2));
  near(d.P, 35, 1e-12, '输入功率 35 W');
}

console.log('\n【8】目标链速只是上限，实际受功率限制');
{
  const slow = new LonggushuicheSim({ vCmd: 0.1 }).derive();
  near(slow.vChain, 0.1, 1e-9, '目标 0.1 m/s：实际就是 0.1');
  ok(slow.pReq < slow.P - 1, '此时功率有余量');
  ok(slow.status === 'ok' && slow.bottleneck === -1, '有余量时状态 ok，无瓶颈');
  near(slow.fill, 1, 1e-3, '低速充水系数 ≈ 1');
  const fast = new LonggushuicheSim({ vCmd: 2.5 }).derive();
  ok(fast.vChain < 0.2, '目标 2.5 m/s 也踏不到，实际只有约 0.12 m/s', fast.vChain.toFixed(3));
  near(fast.vChain, fast.vLimit, 1e-12, '目标再高，实际链速也只能等于功率极限');
  ok(fast.vChain < fast.vLimit + 1e-9, '实际链速不超过功率极限');
}

console.log('\n【9】高速打滑：人数增加并不线性增产');
{
  const qs = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => new LonggushuicheSim({ nPeople: n }).derive());
  const Qs = qs.map((d) => d.Q);
  const maxQ = Math.max(...Qs);
  const maxN = Qs.indexOf(maxQ) + 1;
  ok(maxN >= 4 && maxN <= 6, '提水量峰值出现在 4–6 人', `第 ${maxN} 人`);
  ok(qs[7].Q < qs[4].Q, '8 人的提水量低于 5 人（再多力气在搅水）',
    `${(qs[4].Q * 1000).toFixed(2)} → ${(qs[7].Q * 1000).toFixed(2)} L/s`);
  ok(qs[7].fill < 0.5, '8 人时充水系数明显下降', qs[7].fill.toFixed(3));
  ok(qs.every((d, i) => i === 0 || d.fill <= qs[i - 1].fill + 1e-9), '充水系数随链速单调下降');
  ok(qs[7].status === 'slip' && qs[7].statusLevel === 'warn', '高速时状态为 slip/warn');
  const big = new LonggushuicheSim({ nPeople: 8, personPower: 150 }).derive();
  ok(big.fill < 0.2, '功率拉满时充水系数 < 20%', big.fill.toFixed(3));
  // 充水系数模型本身
  const s = new LonggushuicheSim();
  near(s._fill(0), 1, 1e-12, 'fill(0)=1');
  near(s._fill(CONST.fill.vSlip), 0.5, 1e-12, 'fill(v_slip)=0.5');
  ok(s._fill(2.5) < 0.2, 'fill(2.5 m/s) < 0.2');
}

console.log('\n【10】传动效率与功率');
{
  const low = new LonggushuicheSim({ eta: 0.3 }).derive();
  const high = new LonggushuicheSim({ eta: 0.7 }).derive();
  ok(high.Q > low.Q, '效率高 → 提水量高', `${(low.Q * 1000).toFixed(2)} → ${(high.Q * 1000).toFixed(2)} L/s`);
  ok(low.P === high.P, '输入功率不随效率变');
}

console.log('\n【11】动力学：spinUp 后与稳态一致');
{
  const s = new LonggushuicheSim();
  const d = s.derive();
  s.spinUp(60);
  const R = CONST.trough.sprocketR;
  near(s.omega * R, d.vChain, 1e-4, '动力学链速 ≈ 稳态链速');
  near(s.time, 60, 0.05, 'spinUp(60) 推进 60 s');
  ok(s.theta >= 0 && s.theta < TAU, 'theta 归一化在 [0, 2π)');
  ok(s.chainTravel > 5, '链条累计行程 > 5 m', s.chainTravel.toFixed(1));

  const ox = new LonggushuicheSim({ ox: 1 });
  const oxD = ox.derive();
  ox.spinUp(60);
  near(ox.omega * R, oxD.vChain, 1e-4, '牛力动力学也收敛到稳态');

  const slow = new LonggushuicheSim({ vCmd: 0.1 });
  const slowD = slow.derive();
  slow.spinUp(30);
  near(slow.omega * R, slowD.vChain, 1e-4, '目标链速限速时动力学也收敛');
}

console.log('\n【12】step 推进与事件队列');
{
  const s = new LonggushuicheSim();
  const t0 = s.time, th0 = s.theta, ct0 = s.chainTravel;
  s.step(1 / 60);
  ok(s.time > t0, 'time 推进');
  ok(s.theta > th0, 'theta 推进');
  ok(s.chainTravel > ct0, 'chainTravel 推进');
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts() 返回空数组');
  const idle = new LonggushuicheSim({ personPower: 0 }).derive();
  ok(idle.vChain === 0 && idle.Q === 0, '无动力时不转、不提水');
  ok(idle.status === 'idle' && idle.statusLevel === 'idle', '无动力时状态 idle');
}

console.log('\n【13】史料原文核对');
{
  const all = PASSAGE.map((p) => p.text).join('');
  for (const s of [
    '其湖池不流水，或以牛力转盘，或聚数人踏转',
    '车身上长者二丈，短者半之',
    '其内用龙骨拴串板，关水逆流而上',
    '大抵一人竟日之力，灌田五亩，而牛则倍之',
    '其浅池、小浍，不载长车者',
    '一人两手疾转，竟日之功可灌二亩而已',
  ]) ok(all.includes(s), `原文含「${s.slice(0, 12)}…」`);
  ok(PASSAGE.some((p) => p.sec.includes('湖池') && p.ev === 'A'), '核心段标 A 级');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
