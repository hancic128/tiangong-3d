/** 矾（明矾 / 皂矾）仿真自检：node test/fan.test.mjs */
import { FanSim, crystRate, tempWindow, evapRate } from '../src/artifacts/fan/sim.js';
import {
  CONST, READOUTS, PARAM_DEFS, CHAIN, PASSAGE, PARTS, QUESTIONS, META, HISTORICAL,
  SOURCES, HISTORICAL_NOTE, EVIDENCE,
} from '../src/artifacts/fan/data.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(4)} vs ${b.toFixed(4)})`);

const A = CONST.A;
const base = new FanSim();

console.log('\n【1】默认参数与全部读数');
{
  const s = new FanSim();
  const d = s.derive();
  console.log(`    炉温 ${d.kilnTemp.toFixed(0)} °C | 充分度 ${(d.roastX * 100).toFixed(1)}% | 浸解 ${(d.leachRate * 100).toFixed(1)}% | 浓缩 ${d.boilRatio.toFixed(2)} 倍`);
  console.log(`    结晶率 ${(d.crystRate * 100).toFixed(1)}% | 吊矾 ${d.diaofan.toFixed(1)} 斤 | 缸矾 ${d.gangfan.toFixed(1)} 斤 | 成品 ${d.alumMass.toFixed(1)} 斤（${(d.totalYield * 100).toFixed(1)}%）`);
  for (const r of READOUTS) {
    ok(Number.isFinite(d[r.id]), `读数 ${r.id} 有值`, String(d[r.id]));
  }
  ok(d.status === 'ok', '默认工况状态正常', d.status);
  ok(d.bottleneck === -1, '默认没有瓶颈节点');
  ok(typeof d.statusText === 'string' && d.statusText.length > 4, '状态栏有文案');
  ok(typeof d.chainNote === 'string' && d.chainNote.length > 4, '传送链有说明');
  ok(d.statusLevel === 'ok', '状态等级为 ok');
}

console.log('\n【2】A 级原文的量：模型默认值要对得上');
{
  const s = base;
  const d = base.derive();
  near(d.coalUsed, 1100, 1, '炉内煤耗 ≈ 千余斤（原文 A）');
  near(d.leachWater, 10, 0.01, '浸解用水 ≈ 10 石（原文 A：每水十石）');
  near(s.p.burnDays, 10, 0, '煅烧日数 = 10 日（原文 A：此火度经十日方熄）');
  near(s.p.soakTime, 3, 0, '浸解时长 = 3 个时（原文 A：浸三个时）');
  near(s.p.waterRatio, 2.4, 0.01, '水矿比 = 2.4 倍（十石 ÷ 五百斤，E 折算）');
  near(s.p.coalRatio, 2.2, 0.01, '煤矿比 = 2.2 倍（千余斤 ÷ 五百斤，E 折算）');
  ok(d.boilRatio > 8 && d.boilRatio < 13, '实际浓缩比落在「每水十石煎至一石」附近', d.boilRatio.toFixed(2));
  ok(d.cycleDays > 10 && d.cycleDays < 20, '一炉周期约十余日', d.cycleDays.toFixed(2));
  // 「每斤入黄土四两」＝ 4/16 = 0.25 斤/斤
  near(A.redClayPerJin, 0.25, 1e-12, '矾红配比 = 每斤入黄土四两（A）');
  near(d.redAlum, d.timeAlum * (1 + A.redClayPerJin) * CONST.red.redYield, 1e-9, '矾红 = 时矾 ×（1 + 四两）× 收率');
}

console.log('\n【3】总收率与「五百斤 → 二百斤」对账');
{
  const d = base.derive();
  ok(d.totalYield > 0.33 && d.totalYield < 0.46, '总收率落在原文 40% 附近', (d.totalYield * 100).toFixed(1) + '%');
  ok(d.alumMass > 165 && d.alumMass < 235, '成品皂矾与「成皂矾二百斤」同量级', d.alumMass.toFixed(1) + ' 斤');
  near(d.totalYield, d.alumMass / A.batchOre, 1e-12, '总收率 = 成品皂矾 ÷ 原石五百斤');
  // 质量守恒：原石 = 失重 + 成品 + 裹杂 + 时矾 + 釜中矾滓 + 矾滓与废料
  const sum = d.lossMass + d.crystalMass + d.trapped + d.timeAlum + d.panSlag + d.residue;
  near(sum, A.batchOre, 1e-6, '物料守恒：原石 500 斤 = 失重 + 成品 + 矾滓 + 矾红料 + 裹杂');
  ok(d.residue > 0, '矾滓与废料非零', d.residue.toFixed(1) + ' 斤');
  ok(d.trapped >= 0 && d.trapped < d.crystalMass, '裹进晶体的杂质少于成品');
  // 成品拆成四份：釜中上结 + 缸中吊矾 + 缸矾
  near(d.crystalMass, d.panGood + d.diaofan + d.gangfan, 1e-9, '结晶合计 = 釜中上结 + 吊矾 + 缸矾');
  near(d.diaofan + d.gangfan, d.vatAlum, 1e-9, '吊矾 + 缸矾 = 澄缸里析出的晶体');
}

console.log('\n【4】煅烧温度窗口：过低与过高都变差');
{
  const curve = [];
  for (let air = 0; air <= 100; air += 2) {
    curve.push(new FanSim({ air }).derive());
  }
  const ys = curve.map((d) => d.roastYield);
  const best = ys.indexOf(Math.max(...ys));
  ok(best > 0 && best < ys.length - 1, '最优煅烧率出现在通风区间内部', `通风 ${curve[best].p ? '' : ''}${best * 2}%`);
  ok(ys[0] < ys[best] * 0.5, '通风过低时煅烧率大跌（生烧）', ys[0].toFixed(3));
  ok(ys[ys.length - 1] < ys[best] * 0.5, '通风过高时煅烧率大跌（过火烧结）', ys[ys.length - 1].toFixed(3));
  // 窗口函数本身
  near(tempWindow(600), 1, 1e-12, '600 °C 在火候窗口内');
  near(tempWindow(300), 0, 1e-12, '300 °C 火起不来');
  near(tempWindow(900), 0, 1e-12, '900 °C 已过烧');
  ok(tempWindow(700) < 1 && tempWindow(700) > 0, '700 °C 落在窗口的下降段', tempWindow(700).toFixed(3));
  ok(tempWindow(500) > tempWindow(400), '上升段：温度越高窗口越大');
  // 熄火则煅烧不推进
  const off = new FanSim({ fire: 0 }).derive();
  ok(off.roastX === 0, '熄火后煅烧充分度为 0');
  ok(off.status === 'idle' && off.bottleneck === 1, '熄火时状态停摆，瓶颈在「煅烧」');
}

console.log('\n【5】煤比：不是越多越好');
{
  const d22 = new FanSim({ coalRatio: 2.2 }).derive();
  const d30 = new FanSim({ coalRatio: 3.0 }).derive();
  const d40 = new FanSim({ coalRatio: 4.0 }).derive();
  ok(d30.kilnTemp > d22.kilnTemp, '煤比升高炉温上升', `${d22.kilnTemp.toFixed(0)} → ${d30.kilnTemp.toFixed(0)} °C`);
  ok(d30.roastYield < d22.roastYield, '煤比过高则过火，可用率下降', `${(d22.roastYield * 100).toFixed(1)}% → ${(d30.roastYield * 100).toFixed(1)}%`);
  ok(d40.coalWaste > 0, '煤比 4 倍时出现浪费煤（壅火）', d40.coalWaste.toFixed(0) + ' 斤');
  ok(d40.coalPerAlum > d22.coalPerAlum, '煤比 4 倍时「煤/矾」明显变差', `${d22.coalPerAlum.toFixed(2)} → ${d40.coalPerAlum.toFixed(2)}`);
  const d10 = new FanSim({ coalRatio: 1.0 }).derive();
  ok(d10.roastYield < d22.roastYield, '煤太少也烧不透', `${(d10.roastYield * 100).toFixed(1)}% vs ${(d22.roastYield * 100).toFixed(1)}%`);
}

console.log('\n【6】煅烧日数：单调递增而饱和');
{
  // 采样步长不等（2/4 日），边际收益必须按「每单位时间」比较，不能拿两次差直接比
  let prev = null;
  let prevDays = null;
  let prevRate = Infinity;
  for (const days of [2, 4, 6, 8, 10, 12, 16, 20]) {
    const d = new FanSim({ burnDays: days }).derive();
    if (prev !== null) {
      ok(d.roastX > prev, `${days} 日：充分度高于前一日`, `${(d.roastX * 100).toFixed(1)}%`);
      const rate = (d.roastX - prev) / (days - prevDays);
      ok(rate <= prevRate + 1e-12, `${days} 日：单位时间边际收益递减`, `${(rate * 100).toFixed(2)}%/日`);
      prevRate = rate;
    }
    prev = d.roastX;
    prevDays = days;
  }
  ok(new FanSim({ burnDays: 20 }).derive().cycleDays > new FanSim({ burnDays: 2 }).derive().cycleDays,
    '烧得越久，一炉周期越长');
}

console.log('\n【7】浸解率：随时间单调递增且饱和');
{
  let prev = null;
  let prevT = null;
  let prevRate = Infinity;
  for (const t of [0.5, 1, 2, 3, 4, 6, 8, 12]) {
    const d = new FanSim({ soakTime: t }).derive();
    if (prev !== null) {
      ok(d.leachRate > prev, `${t} 个时：浸解率更高`, `${(d.leachRate * 100).toFixed(1)}%`);
      const rate = (d.leachRate - prev) / (t - prevT);
      ok(rate <= prevRate + 1e-12, `${t} 个时：单位时间边际收益递减`, `${(rate * 100).toFixed(2)}%/时`);
      prevRate = rate;
    }
    prev = d.leachRate;
    prevT = t;
  }
  const hot = new FanSim({ soakTemp: 50 }).derive();
  const cold = new FanSim({ soakTemp: 10 }).derive();
  ok(hot.leachRate > cold.leachRate, '水温高则浸解更快', `${(cold.leachRate * 100).toFixed(1)}% → ${(hot.leachRate * 100).toFixed(1)}%`);
  const short = new FanSim({ soakTime: 1 }).derive();
  ok(short.status !== 'ok' && short.bottleneck === 2, '浸得太短时瓶颈在「浸解」', short.status);
}

console.log('\n【8】蒸发速率随浓度递减');
{
  let prev = Infinity;
  for (let sigma = 0; sigma <= 3; sigma += 0.1) {
    const r = evapRate(sigma);
    ok(r <= prev + 1e-12, `饱和度 ${sigma.toFixed(1)}：蒸发速率不高于更低浓度`, r.toFixed(2));
    prev = r;
  }
  ok(evapRate(0) > evapRate(0.5), '稀汤蒸发快', `${evapRate(0).toFixed(1)} → ${evapRate(0.5).toFixed(1)} 斤/时`);
  ok(evapRate(0.9) > evapRate(1.2), '接近饱和时蒸发明显变慢', `${evapRate(0.9).toFixed(1)} → ${evapRate(1.2).toFixed(1)} 斤/时`);
  // 同一模型里：汤越稀（加水越多），末态蒸发速率越高
  const thin = new FanSim({ waterRatio: 6 }).derive();
  const thick = new FanSim({ waterRatio: 2.4 }).derive();
  ok(thin.evapRate > thick.evapRate, '水多则汤稀，蒸发速率更高', `${thick.evapRate.toFixed(1)} → ${thin.evapRate.toFixed(1)} 斤/时`);
}

console.log('\n【9】结晶量非单调：存在驼峰');
{
  const hours = [4, 8, 12, 16, 20, 24, 30, 36, 48];
  const mass = hours.map((h) => new FanSim({ boilHours: h }).derive().crystalMass);
  const rate = hours.map((h) => new FanSim({ boilHours: h }).derive().crystRate);
  hours.forEach((h, i) => console.log(`    ${String(h).padStart(2)} 时  结晶率 ${(rate[i] * 100).toFixed(1)}%  结晶 ${mass[i].toFixed(1)} 斤`));
  let peak = 0;
  for (let i = 1; i < mass.length; i++) if (mass[i] > mass[peak]) peak = i;
  ok(peak > 0 && peak < mass.length - 1, '结晶量最大值出现在内部（不是单调也不是单调递减）', `${hours[peak]} 时`);
  ok(mass[peak] > mass[0] * 3, '过稀时几乎结晶不出', `${mass[0].toFixed(1)} → ${mass[peak].toFixed(1)} 斤`);
  ok(mass[mass.length - 1] < mass[peak] * 0.8, '熬过头后结晶量回落（太浓裹杂）', `${mass[peak].toFixed(1)} → ${mass[mass.length - 1].toFixed(1)} 斤`);
  // 驼峰函数本身
  let rpeak = 0;
  for (let s = 0.8; s <= 2.4; s += 0.02) if (crystRate(s) > crystRate(rpeak)) rpeak = s;
  ok(rpeak > 1.2 && rpeak < 2.2, '结晶率驼峰峰值在有效饱和度 1.8 附近', rpeak.toFixed(2));
  ok(crystRate(0.9) === 0, '未饱和的汤结晶不出');
  ok(crystRate(rpeak) > crystRate(2.4), '过浓时结晶率低于峰值', crystRate(rpeak).toFixed(3));
  // 冷却天数也是一条驼峰
  const cd = [1, 2, 3, 5, 8, 11, 15];
  const cm = cd.map((c) => new FanSim({ coolDays: c }).derive().crystalMass);
  let cpeak = 0;
  for (let i = 1; i < cm.length; i++) if (cm[i] > cm[cpeak]) cpeak = i;
  ok(cpeak > 0 && cpeak < cm.length - 1, '澄缸冷却天数也存在内部最优', `${cd[cpeak]} 日`);
}

console.log('\n【10】蝴蝶矾：过火溅出，却是「矾已成」的信号');
{
  const d65 = new FanSim({ boilHeat: 65 }).derive();
  const d80 = new FanSim({ boilHeat: 80 }).derive();
  const d100 = new FanSim({ boilHeat: 100 }).derive();
  ok(d65.butterfly === 0, '火力 65% 不溅蝴蝶矾');
  ok(d80.butterfly > 0, '火力 80% 溅出蝴蝶矾', d80.butterfly.toFixed(2) + ' 斤');
  ok(d100.butterfly > d80.butterfly, '火力越大溅得越多', `${d80.butterfly.toFixed(2)} → ${d100.butterfly.toFixed(2)} 斤`);
  ok(d100.whiteness < d80.whiteness, '火力过头则焦糊，洁白度下降', `${(d80.whiteness * 100).toFixed(1)}% → ${(d100.whiteness * 100).toFixed(1)}%`);
  const hot = new FanSim({ boilHeat: 85 }).derive();
  ok(hot.status !== 'ok', '火力过大时状态栏给出警告', hot.status);
}

console.log('\n【11】边界工况：参数取 min / max 不出 NaN / Infinity');
{
  const defaults = new FanSim().p;
  let bad = [];
  for (const def of PARAM_DEFS) {
    if (def.toggle) continue;
    for (const v of [def.min, def.max, (def.min + def.max) / 2]) {
      const d = new FanSim({ [def.id]: v }).derive();
      for (const r of READOUTS) {
        if (!Number.isFinite(d[r.id])) bad.push(`${def.id}=${v} → ${r.id}=${d[r.id]}`);
      }
      if (!Number.isFinite(d.statusText.length)) bad.push(`${def.id}=${v} → statusText`);
    }
  }
  ok(bad.length === 0, '各参数取 min / max 时读数全为有限值', bad.slice(0, 3).join('; '));
  // 极端组合
  const wild = [
    { oreGrade: 0, coalRatio: 0, air: 0, burnDays: 0, soakTime: 0, soakTemp: 0, waterRatio: 0, boilHeat: 0, boilHours: 0, coolDays: 0 },
    { oreGrade: 100, coalRatio: 5, air: 100, burnDays: 30, soakTime: 20, soakTemp: 80, waterRatio: 10, boilHeat: 100, boilHours: 120, coolDays: 30 },
    { fire: 0 }, { fire: 1, air: 0 }, { fire: 1, coalRatio: 0, air: 100 },
  ];
  for (const w of wild) {
    const d = new FanSim(w).derive();
    let allFinite = true;
    for (const r of READOUTS) if (!Number.isFinite(d[r.id])) allFinite = false;
    ok(allFinite, `极端组合 ${JSON.stringify(w)} 读数全有限`);
  }
}

console.log('\n【12】接口与动力学');
{
  const s = new FanSim();
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts() 返回 []');
  const t0 = s.time;
  s.step(1 / 60);
  ok(s.time > t0, 'step 推进 time');
  const before = s.time;
  s.paused = true;
  s.step(0.1);
  near(s.time, before, 1e-12, 'paused 时 step 不推进');
  s.paused = false;
  s.timeScale = 2;
  s.step(0.1);
  near(s.time, before + 0.2, 1e-9, 'timeScale 缩放 dt');
  const ts = s.timeScale;
  s.spinUp(5);
  near(s.timeScale, ts, 1e-12, 'spinUp 恢复 timeScale');
  ok(Number.isFinite(s.derive().alumMass), 'spinUp 后读数仍有限');
  s.set('oreGrade', 50);
  near(s.p.oreGrade, 50, 1e-12, 'set() 改参数');
  ok(s.derive().alumMass !== new FanSim().derive().alumMass, '改参数后结果随之变化');
}

console.log('\n【13】数据契约与史料边界');
{
  ok(META.image.src === '', 'META.image.src 为空（不放版权不明插图）');
  ok(/未放原图/.test(META.image.note) && /公有领域/.test(META.image.note), 'META.image.note 说明无图');
  ok(/A 级/.test(META.disclaimer) && /E 级/.test(META.disclaimer), 'disclaimer 写明 A 级与 E 级的界限');
  ok(PASSAGE.length >= 4, '原文按段提供', PASSAGE.length + ' 段');
  ok(PASSAGE.every((p) => p.id && p.sec && p.text && p.note && p.ev), '每条 PASSAGE 字段完整');
  ok(PASSAGE.every((p) => ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), '原文证据等级合法');
  ok(PASSAGE.some((p) => p.text.includes('层叠煤炭饼锻炼，如烧石灰样')), '原文含「如烧石灰样」原句');
  ok(PASSAGE.some((p) => p.text.includes('原石五百斤，成皂矾二百斤')), '原文含「五百斤 → 二百斤」原句');
  ok(PASSAGE.some((p) => p.text.includes('每水十石，煎至一石')), '原文含「每水十石煎至一石」原句');
  ok(PASSAGE.some((p) => p.text.includes('俗名蝴蝶矾者，则矾成矣')), '原文含「蝴蝶矾」原句');
  ok(PARTS.length >= 8, '部件至少 8 个', PARTS.length + ' 个');
  ok(PARTS.every((p) => p.id && p.name && p.alias && p.group && p.basis && p.role && p.tech && p.highlight), '部件字段完整');
  ok(PARTS.every((p) => ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), '部件证据等级合法');
  ok(new Set(PARTS.map((p) => p.id)).size === PARTS.length, '部件 id 不重复');
  ok(QUESTIONS.length >= 8, '思考题至少 8 道', QUESTIONS.length + ' 道');
  ok(QUESTIONS.every((q) => q.id && q.q && q.a && q.why), '思考题都有 q / a / why');
  ok(QUESTIONS.every((q) => !/待填/.test(q.a)), '思考题答案都已填写');
  ok(QUESTIONS.filter((q) => /\d/.test(q.a)).length >= 8, '每题答案都带具体数字');
  ok(CHAIN.length === 5 && CHAIN.join('→') === '矿石→煅烧→浸解→煎炼→结晶', 'CHAIN = 矿石、煅烧、浸解、煎炼、结晶');
  ok(PARAM_DEFS.length >= 8, '参数至少 8 个', PARAM_DEFS.length + ' 个');
  ok(PARAM_DEFS.every((p) => p.id in new FanSim().p), '每个 PARAM_DEFS.id 都在 sim.p 中');
  ok(PARAM_DEFS.every((p) => (p.toggle && (p.onLabel && p.offLabel))
    || (p.min !== undefined && p.max !== undefined && p.def >= p.min && p.def <= p.max)), '参数区间与默认值合法');
  ok(PARAM_DEFS.some((p) => p.toggle), '至少一个 toggle 开关');
  ok(READOUTS.length >= 12, '读数至少 12 项', READOUTS.length + ' 项');
  ok(new Set(READOUTS.map((r) => r.id)).size === READOUTS.length, '读数 id 不重复');
  ok(HISTORICAL.some((h) => h.ev === 'A' && /五百斤/.test(h.value)), '史料表保留 A 级原文数字');
  ok(HISTORICAL.some((h) => h.ev === 'E'), '史料表把复原数字标成 E');
  ok(HISTORICAL.some((h) => h.ev === 'C'), '史料表把现代解释标成 C');
  ok(HISTORICAL_NOTE && HISTORICAL_NOTE.length > 80, '有「怎么读这组数」说明');
  ok(SOURCES.length >= 3, '引用文献至少 3 条', SOURCES.length + ' 条');
  ok(SOURCES.some((s) => /wikisource/.test(s.url || '')), '给出维基文库底本 URL');
  ok(SOURCES.some((s) => /燔石/.test(s.cite)), '引用注明《燔石第十一》篇名');
  ok(EVIDENCE && Object.keys(EVIDENCE).join('') === 'ABCDE', '证据等级字典齐全');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
