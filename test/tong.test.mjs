/** 铜仿真自检：node test/tong.test.mjs */
import { TongSim } from '../src/artifacts/tong/sim.js';
import {
  CONST, READOUTS, PARAM_DEFS, CHAIN, PASSAGE, PARTS, QUESTIONS, META, HISTORICAL,
  SOURCES, HISTORICAL_NOTE,
} from '../src/artifacts/tong/data.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(6)} vs ${b.toFixed(6)})`);
const TAU = Math.PI * 2;

const base = new TongSim();
const D = base.derive();

console.log('\n【1】默认参数与全部读数');
{
  console.log(`    入炉品位 ${D.feedGrade.toFixed(2)}% | 炉温 ${D.furnaceT.toFixed(0)} °C | 炼出铜 ${D.cuOut.toFixed(2)} kg`);
  console.log(`    上孔出铅 ${D.leadOut.toFixed(3)} kg | 有效配料 ${(D.effFrac * 100).toFixed(2)}% | 色泽 ${(D.color * 100).toFixed(1)} 分 | 延性 ${(D.ductility * 100).toFixed(1)} 分`);
  for (const r of READOUTS) {
    ok(Number.isFinite(D[r.id]), `读数 ${r.id} 有值`, String(D[r.id]));
  }
  ok(D.status === 'ok', '默认工况状态正常', D.status);
  ok(D.bottleneck === -1, '默认没有瓶颈节点');
  ok(D.twoHole === true, '默认（共生铅 8%）走高低二孔');
  ok(D.silverUse === 0, '默认已掺倭铅 ⇒ 不能造伪银');
}

console.log('\n【2】淘洗：去土与铜流失方向相反 ⇒ 入炉品位是驼峰');
{
  // 对时长：固定水流 45%
  const g0 = new TongSim({ washTime: 0 }).derive().feedGrade;
  const gPeak = new TongSim({ washTime: 30 }).derive().feedGrade;
  const gLong = new TongSim({ washTime: 120 }).derive().feedGrade;
  ok(g0 < gPeak, '不淘洗的品位低于适度淘洗', `${g0.toFixed(3)} → ${gPeak.toFixed(3)}`);
  ok(gLong < gPeak, '洗太久品位反而回落（细粒铜被冲走）', `${gPeak.toFixed(3)} → ${gLong.toFixed(3)}`);
  ok(new TongSim({ washTime: 30 }).derive().washRemove > 0.99, '去土率随时长饱和到接近 1');
  ok(new TongSim({ washTime: 120 }).derive().cuLost > new TongSim({ washTime: 0 }).derive().cuLost,
    '铜流失随时长增加');

  // 对水流：固定时长 20 min
  const f0 = new TongSim({ waterFlow: 0 }).derive().feedGrade;
  const fPeak = new TongSim({ waterFlow: 30 }).derive().feedGrade;
  const fMax = new TongSim({ waterFlow: 100 }).derive().feedGrade;
  ok(f0 < fPeak, '不冲水的品位低于适度冲水', `${f0.toFixed(3)} → ${fPeak.toFixed(3)}`);
  ok(fMax < fPeak, '水太急品位反而回落', `${fPeak.toFixed(3)} → ${fMax.toFixed(3)}`);
  ok(new TongSim({ waterFlow: 100 }).derive().cuLost > new TongSim({ waterFlow: 10 }).derive().cuLost,
    '铜流失随水流急增');

  // 品位 = 洗后铜 ÷ 洗后料重
  const w = new TongSim({ washTime: 25, waterFlow: 55 }).derive();
  near(w.feedGrade, (w.cuIn / w.feedMass) * 100, 1e-9, '入炉品位 = 洗后铜 ÷ 洗后料重');
}

console.log('\n【3】煎炼：炉温窗口 ⇒ 铜收率是驼峰');
{
  const cold = new TongSim({ furnaceT: 900 }).derive();
  const mid = new TongSim({ furnaceT: 1120 }).derive();
  const hot = new TongSim({ furnaceT: 1400 }).derive();
  ok(cold.cuOut < mid.cuOut / 5, '温度太低：还原不完全、残留氧化铜',
    `${cold.cuOut.toFixed(3)} kg vs ${mid.cuOut.toFixed(3)} kg`);
  ok(hot.cuOut < mid.cuOut / 5, '温度太高：结渣黏结、铜被渣吃掉',
    `${hot.cuOut.toFixed(3)} kg vs ${mid.cuOut.toFixed(3)} kg`);
  ok(cold.tempWin < 0.1 && mid.tempWin > 0.99 && hot.tempWin < 0.3,
    '温度窗口两端都低、中间是平台',
    `${(cold.tempWin * 100).toFixed(0)}/${(mid.tempWin * 100).toFixed(0)}/${(hot.tempWin * 100).toFixed(0)}%`);
  ok(cold.status !== 'ok' && hot.status !== 'ok', '两端都会报警', `${cold.status} / ${hot.status}`);

  // 扫描找峰值
  let best = -1, bestT = 0;
  for (let T = 900; T <= 1400; T += 10) {
    const v = new TongSim({ furnaceT: T }).derive().cuOut;
    if (v > best) { best = v; bestT = T; }
  }
  ok(bestT > 1000 && bestT < 1250, '最优炉温落在 1000–1250 °C', `${bestT} °C`);
  ok(best > 10, '峰值收率合理', `${best.toFixed(2)} kg`);

  // 鼓风不足 ⇒ 炉温上不去 ⇒ 收率掉
  const noWind = new TongSim({ blast: 0 }).derive();
  ok(noWind.furnaceT < mid.furnaceT - 100, '停风后实际炉温远低于设定',
    `${noWind.furnaceT.toFixed(0)} °C vs ${mid.furnaceT.toFixed(0)} °C`);
  ok(noWind.cuOut < mid.cuOut / 5, '停风则几乎炼不出铜', `${noWind.cuOut.toFixed(3)} kg`);
}

console.log('\n【4】煎炼时长：高温下过度延长会自我消耗（非单调）');
{
  const hot = 1300;
  const v60 = new TongSim({ furnaceT: hot, smeltTime: 60 }).derive().cuOut;
  const v90 = new TongSim({ furnaceT: hot, smeltTime: 90 }).derive().cuOut;
  const v180 = new TongSim({ furnaceT: hot, smeltTime: 180 }).derive().cuOut;
  const v240 = new TongSim({ furnaceT: hot, smeltTime: 240 }).derive().cuOut;
  ok(v90 > v60, '高温段延长确能多还原一点', `${v60.toFixed(3)} → ${v90.toFixed(3)} kg`);
  ok(v180 < v90, '但拖得太久会自我消耗（继续氧化结渣）', `${v90.toFixed(3)} → ${v180.toFixed(3)} kg`);
  ok(v240 < v90, '再拖更久也回不来', `${v240.toFixed(3)} kg`);
  const d240 = new TongSim({ furnaceT: hot, smeltTime: 240 }).derive();
  ok(d240.overCook > 0, '高温久炼的自我消耗项被触发', d240.overCook.toFixed(3));
  const d0 = new TongSim({ furnaceT: hot, smeltTime: 0 }).derive();
  ok(d0.cuOut < 1e-6, '不煎炼则没有铜');
}

console.log('\n【5】分质：高低二孔 vs 洪炉单炼');
{
  const two = new TongSim({ leadShare: 8 }).derive();
  const one = new TongSim({ leadShare: 0 }).derive();
  ok(two.twoHole === true && one.twoHole === false, '共生铅决定走哪条路');
  ok(two.leadOut > 0.9, '高低二孔：上孔出铅', `${two.leadOut.toFixed(3)} kg`);
  ok(one.leadOut === 0, '洪炉单炼：不出铅（本来就没有铅可分）');
  ok(one.residualPb === 0, '洪炉单炼：铜中残铅为 0（不夹铅银）');
  ok(two.cuOut > 0 && one.cuOut > 0, '两条路都炼出铜');
  ok(one.cuOut > two.cuOut * 0.95, '洪炉单炼不吃分质的亏',
    `${one.cuOut.toFixed(3)} vs ${two.cuOut.toFixed(3)} kg`);

  // 炉温不对 ⇒ 清浊不分 ⇒ 铜里留铅
  const cold = new TongSim({ leadShare: 20, furnaceT: 900 }).derive();
  ok(cold.sepQuality < 0.1, '温度太低：分质清浊度塌掉', cold.sepQuality.toFixed(3));
  ok(cold.cuOut < 1e-6, '铜化不了，出不了下孔', cold.cuOut.toFixed(4));
  ok(cold.status !== 'ok', '状态栏报警', cold.status);

  const hot = new TongSim({ leadShare: 20, furnaceT: 1360 }).derive();
  ok(hot.residualPb > 0, '温度太高：铜里留下残铅', hot.residualPb.toFixed(4));
  ok(hot.status !== 'ok', '状态栏报警', hot.status);
}

console.log('\n【6】质量守恒：投入 = 产出 + 损耗');
{
  const cases = [
    {}, { leadShare: 0 }, { leadShare: 40 }, { leadShare: 40, furnaceT: 900 },
    { leadShare: 40, furnaceT: 1400 }, { route: 0 }, { waterFlow: 100, washTime: 120 },
    { oreGrade: 20, charge: 1000 }, { oreGrade: 1, charge: 50 },
  ];
  for (const o of cases) {
    const d = new TongSim(o).derive();
    near(d.metalIn, d.cuStream + d.leadOut + d.smeltLoss, 1e-9,
      `守恒 ${JSON.stringify(o)}：投入金属 = 铜流 + 铅流 + 损耗`);
    ok(d.smeltLoss >= 0, `损耗非负 ${JSON.stringify(o)}`, d.smeltLoss.toFixed(4));
    ok(d.cuStream >= d.cuOut, `铜流包含残铅 ${JSON.stringify(o)}`);
  }
  const d = new TongSim().derive();
  near(d.metalIn, d.cuIn + d.leadIn, 1e-9, '投入金属 = 洗后铜 + 共生铅');
}

console.log('\n【7】倭铅损耗：每炼一次必耗四分之一（A 级）');
{
  for (let n = 1; n <= 6; n++) {
    const d = new TongSim({ fires: n, route: 1 }).derive();
    near(d.retainRate, Math.pow(0.75, n), 1e-12, `炼 ${n} 次：留存 = 0.75ⁿ`);
    near(d.retainPerFire, 0.75, 1e-12, `炼 ${n} 次：每次留存 0.75`);
    // 留存质量按 0.75ⁿ 衰减
    const baseAlloy = new TongSim({ fires: 1, route: 1 }).derive();
    near(d.allyEff / baseAlloy.allyEff, Math.pow(0.75, n - 1), 1e-9,
      `炼 ${n} 次：留存倭铅质量按 0.75ⁿ 衰减`);
  }
  const n1 = new TongSim({ fires: 1 }).derive();
  const n3 = new TongSim({ fires: 3 }).derive();
  ok(n3.effFrac < n1.effFrac, '炼次越多，有效配料含量越低',
    `${(n1.effFrac * 100).toFixed(2)}% → ${(n3.effFrac * 100).toFixed(2)}%`);
  near(n1.effFrac, 0.3401, 2e-3, '炼 1 次（配 40%）有效配料约 34.0%');
  near(n3.effFrac, 0.2356, 2e-3, '炼 3 次（配 40%）有效配料约 23.6%');
}

console.log('\n【8】「色」与「性」方向相反：越黄越脆');
{
  const low = new TongSim({ allyFrac: 20, fires: 2 }).derive();
  const mid = new TongSim({ allyFrac: 40, fires: 2 }).derive();
  const high = new TongSim({ allyFrac: 60, fires: 2 }).derive();
  ok(high.effFrac > mid.effFrac && mid.effFrac > low.effFrac, '有效配料含量随配比升高',
    `${(low.effFrac * 100).toFixed(1)}/${(mid.effFrac * 100).toFixed(1)}/${(high.effFrac * 100).toFixed(1)}%`);
  ok(high.color > mid.color && mid.color > low.color, '色泽随有效含量升高（红→黄→金黄）',
    `${(low.color * 100).toFixed(1)}/${(mid.color * 100).toFixed(1)}/${(high.color * 100).toFixed(1)} 分`);
  ok(high.ductility < mid.ductility && mid.ductility < low.ductility, '延性随有效含量下降（铅多则脆）',
    `${(low.ductility * 100).toFixed(1)}/${(mid.ductility * 100).toFixed(1)}/${(high.ductility * 100).toFixed(1)} 分`);
  ok(high.status !== 'ok', '铅太多时状态栏报警', high.status);

  // 反向：炼次越多 → 铅越少 → 色降、性升
  const f1 = new TongSim({ fires: 1 }).derive();
  const f4 = new TongSim({ fires: 4 }).derive();
  ok(f4.color < f1.color && f4.ductility > f1.ductility, '多炼几次：色降、性升',
    `色 ${(f1.color * 100).toFixed(1)}→${(f4.color * 100).toFixed(1)}，延性 ${(f1.ductility * 100).toFixed(1)}→${(f4.ductility * 100).toFixed(1)}`);
}

console.log('\n【9】炉甘石路线 vs 倭铅路线：老法不稳定');
{
  const cal = new TongSim({ route: 0 }).derive();
  const lead = new TongSim({ route: 1 }).derive();
  ok(cal.stability < lead.stability, '炉甘石路线成品稳定度更低',
    `${(cal.stability * 100).toFixed(0)} vs ${(lead.stability * 100).toFixed(0)} 分`);
  ok(cal.effFrac < lead.effFrac, '炉甘石挥发多，有效含量更低',
    `${(cal.effFrac * 100).toFixed(2)}% vs ${(lead.effFrac * 100).toFixed(2)}%`);

  // 炉甘石路线的成品随炉温剧烈变化；倭铅路线几乎不变（0.75ⁿ 与炉温无关）
  const calHot = new TongSim({ route: 0, furnaceT: 1350 }).derive();
  const calCool = new TongSim({ route: 0, furnaceT: 1000 }).derive();
  const leadHot = new TongSim({ route: 1, furnaceT: 1350 }).derive();
  const leadCool = new TongSim({ route: 1, furnaceT: 1000 }).derive();
  const calSwing = Math.abs(calHot.effFrac - calCool.effFrac);
  const leadSwing = Math.abs(leadHot.effFrac - leadCool.effFrac);
  ok(calSwing > leadSwing * 3, '炉甘石路线对炉温极敏感，倭铅路线几乎不敏感',
    `${(calSwing * 100).toFixed(2)}% vs ${(leadSwing * 100).toFixed(2)}%`);
  near(leadHot.effFrac, leadCool.effFrac, 1e-9, '倭铅路线的成分与炉温无关（必耗四分之一是固定比例）');
  near(lead.stability, 0.95, 1e-9, '倭铅路线稳定度恒为 95 分');
  ok(calHot.stability < 0.45, '高温下炉甘石路线失稳', `${(calHot.stability * 100).toFixed(0)} 分`);
}

console.log('\n【10】辨伪：唯本色红铜可入');
{
  const pure = new TongSim({ pure: 1, leadShare: 0 }).derive();
  const impure = new TongSim({ pure: 0, leadShare: 0 }).derive();
  ok(pure.silverUse === 1, '本色红铜：和合性满分', String(pure.silverUse));
  ok(impure.silverUse === 0, '掺倭铅·砒·矾：永不和合', String(impure.silverUse));
  ok(impure.effFrac > 0 && pure.effFrac === 0, '掺料后不再是本色红铜（有效配料含量 > 0）');

  // 分质不清 ⇒ 铜里残铅 ⇒ 也不能造伪银
  const muddy = new TongSim({ pure: 1, leadShare: 30, furnaceT: 1360 }).derive();
  ok(muddy.residualPb > 0 && muddy.silverUse < 1, '铜中残铅 ⇒ 和合性下降',
    `残铅 ${(muddy.residualPb * 100).toFixed(2)}%，和合性 ${(muddy.silverUse * 100).toFixed(0)} 分`);
}

console.log('\n【11】边界工况：不出现 NaN / Infinity');
{
  let bad = 0;
  for (const pd of PARAM_DEFS) {
    for (const v of [pd.min, pd.max, pd.def]) {
      const o = {};
      o[pd.id] = v;
      const d = new TongSim(o).derive();
      for (const r of READOUTS) {
        if (!Number.isFinite(d[r.id])) { console.log(`      ✗ ${pd.id}=${v} → ${r.id}=${d[r.id]}`); bad++; }
      }
      if (!Number.isInteger(d.bottleneck)) { console.log(`      ✗ ${pd.id}=${v} bottleneck`); bad++; }
      if (typeof d.statusText !== 'string' || !d.statusText.length) { bad++; }
    }
  }
  ok(bad === 0, '每个参数的 min/max/默认值下读数都有限', `${bad} 处异常`);

  const extremes = [
    { charge: 50, oreGrade: 1, leadShare: 0, washTime: 0, waterFlow: 0, furnaceT: 800, blast: 0, smeltTime: 0, allyFrac: 10, fires: 1, pure: 1 },
    { charge: 1000, oreGrade: 20, leadShare: 40, washTime: 120, waterFlow: 100, furnaceT: 1400, blast: 100, smeltTime: 240, allyFrac: 70, fires: 6, pure: 0 },
  ];
  for (const o of extremes) {
    const d = new TongSim(o).derive();
    ok(READOUTS.every((r) => Number.isFinite(d[r.id])), `极端组合读数有限 ${JSON.stringify(o).slice(0, 30)}…`);
  }
}

console.log('\n【12】接口与动画相位');
{
  const s = new TongSim();
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts() 返回 []');
  const t0 = s.time, th0 = s.theta;
  s.step(1 / 60);
  ok(s.time > t0, 'step 推进 time');
  ok(s.theta !== th0, 'step 推进 theta');
  ok(s.theta >= 0 && s.theta < TAU, 'theta 归一化到 [0,2π)');
  const ts = s.timeScale;
  s.spinUp(5);
  near(s.timeScale, ts, 1e-12, 'spinUp 恢复 timeScale');
  const before = s.time;
  s.paused = true;
  s.step(0.1);
  near(s.time, before, 1e-12, 'paused 时 step 不推进');
  s.paused = false;
  s.timeScale = 2;
  s.step(0.1);
  near(s.time, before + 0.2, 1e-9, 'timeScale 缩放 dt');
  const d = s.derive();
  ok(Number.isFinite(d.phase) && d.phase >= 0 && d.phase < 1, '相位在 [0,1)');
}

console.log('\n【13】数据契约与史料边界');
{
  ok(META.image.src === '', 'META.image.src 为空（不放版权不明插图）');
  ok(/未放原图/.test(META.image.note), 'META.image.note 说明无图');
  ok(/复原/.test(META.disclaimer) && /炉温/.test(META.disclaimer) && /品位/.test(META.disclaimer),
    'disclaimer 写明哪些是复原值、并点出「未给炉温与品位」');
  ok(PASSAGE.length >= 8, '原文按段提供', `${PASSAGE.length} 段`);
  ok(PASSAGE.every((p) => p.id && p.sec && p.text && p.note && p.ev), '每条 PASSAGE 字段完整');
  ok(PASSAGE.every((p) => ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), '原文证据等级合法');
  ok(PASSAGE.some((p) => p.text.includes('倭铅每见烈火，必耗四分之一。')), '原文含「倭铅每见烈火，必耗四分之一」');
  ok(PASSAGE.some((p) => p.text.includes('傍通高低二孔，铅质先化，从上孔流出，铜质后化从下孔流出。')),
    '原文含高低二孔一句');
  ok(PASSAGE.some((p) => p.text.includes('每红铜六斤，入倭铅四斤')), '原文含红铜六、倭铅四的配比');
  ok(PASSAGE.some((p) => p.text.includes('唯本色红铜可入')), '原文含辨伪一句');

  ok(PARTS.length >= 9, '部件至少 9 件', `${PARTS.length} 件`);
  ok(PARTS.every((p) => p.id && p.name && p.alias && p.group && p.ev && p.basis && p.role && p.tech && p.highlight),
    '每个部件都有 basis / role / tech / highlight');
  ok(PARTS.every((p) => ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), '部件证据等级合法');
  ok(PARTS.some((p) => p.id === 'twohole'), '部件含「高低二孔」');

  ok(QUESTIONS.length >= 9, '思考题至少 9 道', `${QUESTIONS.length} 道`);
  ok(QUESTIONS.every((q) => q.id && q.q && q.a && q.why), '思考题都有 a 与 why');
  ok(QUESTIONS.every((q) => /\d/.test(q.a)), '每道题的答案都带具体数字');

  ok(CHAIN.length === 5 && CHAIN.join('→') === '矿石→淘洗→煎炼→分质→合金', 'CHAIN = 矿石、淘洗、煎炼、分质、合金');

  ok(PARAM_DEFS.length >= 8, '参数至少 8 个', `${PARAM_DEFS.length} 个`);
  ok(PARAM_DEFS.every((p) => p.id in new TongSim().p), '每个滑杆都有默认值');
  ok(PARAM_DEFS.filter((p) => !p.toggle).every((p) => p.min <= p.def && p.def <= p.max),
    '滑杆默认值都落在取值范围内');
  ok(PARAM_DEFS.some((p) => p.toggle), '至少一个 toggle 开关');
  ok(PARAM_DEFS.every((p) => !p.derived), '没有 derived 参数（滑杆都要能调）');

  ok(HISTORICAL.some((h) => h.ev === 'A' && /倭铅/.test(h.value)), '史料表保留 A 级倭铅原文');
  ok(HISTORICAL.some((h) => h.ev === 'A' && /炉甘石烟洪飞损/.test(h.value)), '史料表保留「炉甘石烟洪飞损」');
  ok(HISTORICAL.some((h) => h.ev === 'E'), '史料表把复原数字标成 E');
  ok(HISTORICAL.some((h) => h.ev === 'C'), '史料表标出 C 级今人常识');
  ok(typeof HISTORICAL_NOTE === 'string' && HISTORICAL_NOTE.length > 80, '有「怎么读这组数」说明');

  ok(SOURCES.length >= 4, '引用文献至少 4 条', `${SOURCES.length} 条`);
  ok(SOURCES.some((s) => s.url && s.url.includes('%E4%BA%94%E9%87%91')), '含《五金》底本 URL');
  ok(SOURCES.some((s) => (s.cite + s.note).includes('冶铸第八·钱')), '注明《冶铸第八·钱》的出处');
  ok(SOURCES.some((s) => (s.cite + s.note).includes('锤锻第十·治铜')), '注明《锤锻第十·治铜》的出处');
  ok(SOURCES.every((s) => s.cite && s.note), '每条文献都有 cite 与 note');
}

console.log('\n【14】几何自洽：CONST.geom 覆盖场景用到的构件');
{
  const G = CONST.geom;
  const need = ['mine', 'ore', 'wash', 'furnace', 'leadBasin', 'copperTrough',
    'honglu', 'crucible', 'alloyPile', 'tinPile', 'bell', 'ingot', 'slag'];
  ok(need.every((k) => !!G[k]), '场景构件都在 CONST.geom 里');
  ok(Number.isFinite(G.copperTrough.x0) && Number.isFinite(G.copperTrough.x1), '铜槽的两端坐标都在 CONST.geom 里');
  ok(G.furnace.holeLowY < G.furnace.holeHighY, '下孔（铜）在上孔（铅）之下');
  ok(G.furnace.baseY < G.furnace.holeLowY && G.furnace.holeHighY < G.furnace.baseY + G.furnace.bodyH,
    '两孔都在炉体高度范围内');
  ok(G.ore.x < G.wash.x && G.wash.x < G.furnace.x && G.furnace.x < G.crucible.x && G.crucible.x < G.ingot.x,
    '工艺链在 X 轴上从左到右排列');
  ok(G.copperTrough.x1 > G.furnace.x && G.copperTrough.x1 <= G.crucible.x,
    '铜槽从炉子通到泥瓦罐');
  // 炉体半径公式：孔位由炉体推出
  const F = G.furnace;
  const r = (y) => F.rBottom + (F.rTop - F.rBottom) * Math.max(0, Math.min(1, (y - F.baseY) / F.bodyH));
  ok(r(F.holeLowY) > r(F.holeHighY), '炉体上窄下宽 ⇒ 高孔处半径更小');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
