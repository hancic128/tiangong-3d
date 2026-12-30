/** 针仿真自检：node test/zhen.test.mjs */
import {
  ZhenSim, drawDiameterMm, trueStrain, breakRiskOf, tipFactorOf, eyeFactorOf,
  needleMassKg, hardnessOf, toughnessOf, smoothstep, sizeFactorMm,
} from '../src/artifacts/zhen/sim.js';
import {
  CONST, READOUTS, CHAIN, PASSAGE, PARTS, PARAM_DEFS, QUESTIONS,
  META, SOURCES, HISTORICAL, HISTORICAL_NOTE, EVIDENCE,
} from '../src/artifacts/zhen/data.js';
import ART from '../src/artifacts/zhen/index.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${Number(a).toFixed(6)} vs ${Number(b).toFixed(6)})`);
const UNIT = CONST.units;

console.log('\n【1】默认参数与数据契约');
{
  const s = new ZhenSim();
  const d = s.derive();
  console.log(`    线径 ${d.wireD.toFixed(3)} mm | 应变 ${d.strain.toFixed(2)} | 断线 ${(d.breakRisk * 100).toFixed(1)}% | 合格 ${(d.yieldRate * 100).toFixed(1)}%`);
  console.log(`    硬度 ${d.hardness.toFixed(0)} HB | 韧性 ${(d.toughness * 100).toFixed(0)} 分 | 每斤 ${d.perJin.toFixed(0)} 枚 | 日产 ${d.perDay.toFixed(0)} 枚`);
  for (const r of READOUTS) ok(Number.isFinite(d[r.id]), `读数 ${r.id} 有有限值`, String(d[r.id]));
  ok(d.status === 'ok', '默认状态正常', d.status);
  ok(d.statusLevel === 'ok', '默认 statusLevel 为 ok', d.statusLevel);
  ok(d.bottleneck === -1, '默认没有单一瓶颈', String(d.bottleneck));
  ok(d.quench === true, '默认淬火');
  ok(d.wire === false, '默认细线');
  ok(d.passes === 8 && d.red === 18 && d.grind === 60 && d.eye === 45, '默认参数为 8 道 / 18% / 60% / 45%');
  ok(d.yieldRate > 0.78 && d.yieldRate < 0.84, '默认针合格率约 81%', d.yieldRate.toFixed(4));
  ok(d.perJin > 2500 && d.perJin < 3500, '默认每斤出针在合理区间', d.perJin.toFixed(0));
  ok(d.perDay > 900 && d.perDay < 1400, '默认日产在合理区间', d.perDay.toFixed(0));

  ok(Array.isArray(READOUTS) && READOUTS.length >= 12, 'READOUTS 数量充足');
  ok(CHAIN.length === 5 && CHAIN.join('') === '线拉尖孔针', 'CHAIN 五环：线、拉、尖、孔、针');
  ok(Array.isArray(PARTS) && PARTS.length === 6, 'PARTS 六项');
  ok(PARTS.every((p) => p.id && p.name && p.role && p.basis && p.highlight && p.ev && p.tech), 'PARTS 字段齐全');
  ok(new Set(PARTS.map((p) => p.id)).size === PARTS.length, 'PARTS id 不重复');
  ok(PARTS.every((p) => EVIDENCE[p.ev]), 'PARTS 证据等级合法');
  ok(PARTS.map((p) => p.id).join(',') === 'wire,die,file,punch,quench,needle', 'PARTS 对应三维热点顺序');

  ok(PASSAGE.length >= 5, 'PASSAGE 至少 5 段', String(PASSAGE.length));
  ok(PASSAGE.every((p) => p.text && p.note && p.ev), 'PASSAGE 均带 note 与 ev');
  ok(PASSAGE.every((p) => p.ev === 'A'), 'PASSAGE 原文均为 A 级');
  ok(PASSAGE.some((p) => /先锤铁为细条/.test(p.text)), '原文含「先锤铁为细条」');
  ok(PASSAGE.some((p) => /锥成线眼/.test(p.text) && /抽过条铁成线/.test(p.text)), '原文含铁尺线眼与抽线');
  ok(PASSAGE.some((p) => /逐寸剪断为针/.test(p.text)), '原文含「逐寸剪断为针」');
  ok(PASSAGE.some((p) => /锉其末成颖/.test(p.text) && /钢锥穿鼻/.test(p.text)), '原文含锉末成颖与钢锥穿鼻');
  ok(PASSAGE.some((p) => /入釜，慢火炒熬/.test(p.text)), '原文含「入釜，慢火炒熬」');
  ok(PASSAGE.some((p) => /留针二三口/.test(p.text) && /入水健之/.test(p.text)), '原文含外针试火候与入水健之');
  ok(PASSAGE.some((p) => /柳条软针/.test(p.text) && /水火健法/.test(p.text)), '原文含柳条软针与水火健法');
  ok(PASSAGE.some((p) => /鎈/.test(p.note)), 'note 说明维基文库本用「鎈」');
  ok(QUESTIONS.length >= 5 && QUESTIONS.every((q) => q.q && q.a && q.why), '思考题 ≥5 且带 a/why');

  const toggles = PARAM_DEFS.filter((p) => p.toggle);
  ok(toggles.length >= 1, '至少一个 toggle 开关');
  ok(PARAM_DEFS.some((p) => p.id === 'quench' && p.toggle), '有淬火/不淬 toggle');
  ok(PARAM_DEFS.some((p) => p.id === 'wire' && p.toggle), '有粗线/细线 toggle');
  ok(PARAM_DEFS.find((p) => p.id === 'passes').def === 8, '默认拉丝 8 道');
  ok(PARAM_DEFS.find((p) => p.id === 'red').def === 18, '默认面缩率 18%');
  ok(PARAM_DEFS.find((p) => p.id === 'grind').def === 60, '默认锉磨 60%');
  ok(PARAM_DEFS.find((p) => p.id === 'eye').def === 45, '默认孔径比 45%');
  ok(PARAM_DEFS.find((p) => p.id === 'eye').min === 20, '孔径比下限 20%');

  ok(META.title === '针', 'META.title 为针');
  ok(META.chapter === '锤锻第十 · 针', 'META.chapter 正确');
  ok(META.image.src === '', 'META.image.src 为空（无可用原图）');
  ok(META.image.caption === '', 'META.image.caption 为空');
  ok(/原刊本有针图/.test(META.image.note), 'META.image.note 说明原刊本有针图');
  ok(/暂未取得可用的公有领域数字化版本/.test(META.image.note), 'META.image.note 说明缺图原因');
  ok(SOURCES.length >= 3 && SOURCES.every((s) => s.cite && s.url), 'SOURCES 齐全');
  ok(SOURCES.some((s) => /天工开物·锤锻第十·针/.test(s.cite)), 'SOURCES 含针节');
  ok(SOURCES.some((s) => /维基文库/.test(s.note) || /维基文库/.test(s.url)), 'SOURCES 注明维基文库底本');
  ok(HISTORICAL.length >= 12 && HISTORICAL.every((h) => h.label && h.value && h.source && h.ev), 'HISTORICAL 齐全');
  ok(HISTORICAL.every((h) => h.ev === 'A'), 'HISTORICAL 均为 A 级');
  ok(/复原/.test(HISTORICAL_NOTE), 'HISTORICAL_NOTE 说明复原值');
  ok(ART.id === 'zhen' && ART.title === '针' && ART.chapter === '锤锻第十 · 针', 'index 契约正确');
  ok(typeof ART.Sim === 'function' && typeof ART.build === 'function', 'index 暴露 Sim/build');
  ok(Array.isArray(ART.views) && ART.views.length >= 2, 'views ≥2');
  ok(ART.views.some((v) => v.id === 'overview' && v.clip === false), '有 overview 视角');
  ok(ART.views.some((v) => v.clip === true), '有 clip:true 的剖视');
  ok(ART.clip && ART.clip.min < ART.clip.max && ART.clip.def >= ART.clip.min && ART.clip.def <= ART.clip.max, 'clip 范围与默认值合法');
}

console.log('\n【2】拉丝公式与细度收益递减');
{
  near(drawDiameterMm(2.0, 8, 18), 2.0 * Math.pow(0.82, 4), 1e-12, 'd_8 = 2.0·0.82^4');
  near(drawDiameterMm(2.0, 0, 18), 2.0, 1e-12, '0 道时直径不变');
  near(trueStrain(8, 18), -8 * Math.log(0.82), 1e-12, 'ε = −8·ln 0.82');
  near(trueStrain(0, 18), 0, 1e-12, '0 道应变为 0');
  near(breakRiskOf(2.0, trueStrain(8, 18)), 0.03 + 0.55 * smoothstep(1.4, 3.4, -8 * Math.log(0.82)), 1e-12, '断线风险 = 0.03 + 0.55·smooth(1.4,3.4,ε)（线不细时无过细项）');
  near(sizeFactorMm(2.0), 0, 1e-12, '2.0 mm 粗条不合格作针');
  near(sizeFactorMm(0.904), 1, 1e-12, '0.904 mm 在线径窗口内');
  near(tipFactorOf(60), 0.84, 0.01, '锉磨 60% → 成颖约 84%');
  near(tipFactorOf(100), 1, 1e-12, '锉磨 100% → 成颖 100%');
  near(eyeFactorOf(0.904, 45), 1, 1e-12, '默认 45% 孔径比穿鼻合格 100%');
  ok(eyeFactorOf(0.904, 80) < eyeFactorOf(0.904, 45), '孔径比 80% 时针鼻变薄');

  const ds = [];
  const risks = [];
  for (let n = 0; n <= 16; n++) {
    ds.push(drawDiameterMm(2.0, n, 18));
    risks.push(breakRiskOf(ds[n], trueStrain(n, 18)));
  }
  let dec = true;
  let dec2 = true;
  for (let n = 2; n <= 16; n++) {
    const last = ds[n - 1] - ds[n];
    const prev = ds[n - 2] - ds[n - 1];
    if (!(last < prev)) dec = false;
    if (n >= 3) {
      const prev2 = ds[n - 3] - ds[n - 2];
      if (!(prev < prev2)) dec2 = false;
    }
  }
  ok(dec && dec2, '每道减径逐道递减（细度收益递减）');
  let riskUp = true;
  for (let n = 1; n <= 16; n++) if (!(risks[n] >= risks[n - 1] - 1e-12)) riskUp = false;
  ok(riskUp, '断线风险随道次不降');
  ok(risks[13] > CONST.drawing.warnRisk, '13 道起断线风险越过告警线', risks[13].toFixed(3));
  ok(risks[16] > 0.6, '16 道断线风险很高', risks[16].toFixed(3));

  const y8 = new ZhenSim({ passes: 8 }).derive();
  const y14 = new ZhenSim({ passes: 14 }).derive();
  ok(y14.yieldRate < y8.yieldRate, '道次太多，针合格率下降');
  let best = { n: 0, y: -1 };
  for (let n = 0; n <= 16; n++) {
    const d = new ZhenSim({ passes: n }).derive();
    if (d.yieldRate > best.y) best = { n, y: d.yieldRate };
  }
  console.log(`    合格率峰值：passes=${best.n}，${(best.y * 100).toFixed(1)}%`);
  ok(best.n > 0 && best.n < 16, '合格率峰值在道次窗口内部（非单调）');
  ok(best.y > new ZhenSim({ passes: 0 }).derive().yieldRate, '峰值高于 0 道（粗条）');

  const fine = new ZhenSim({ passes: 8 }).derive();
  const coarse = new ZhenSim({ wire: 1, passes: 8 }).derive();
  ok(coarse.wireD > fine.wireD, '同样 8 道，粗线坯成品更粗');
  ok(coarse.status === 'underdraw' && coarse.bottleneck === 1, '粗线 8 道判定线太粗，瓶颈在拉');
  const coarse11 = new ZhenSim({ wire: 1, passes: 11 }).derive();
  ok(coarse11.wireD < coarse.wireD && coarse11.wireD > fine.wireD, '粗线 11 道接近但仍粗于细线 8 道');
  ok(coarse11.strain > fine.strain, '粗线补道次使累计应变更高');
  ok(coarse11.breakRisk > fine.breakRisk, '粗线补道次使断线风险更高');
  const fine0 = new ZhenSim({ passes: 0 }).derive();
  ok(fine0.status === 'nodraw' && fine0.statusLevel === 'idle' && fine0.bottleneck === 1, '0 道为未拉丝 idle，瓶颈在拉');
}

console.log('\n【3】面缩率、断线与线径窗口');
{
  const base = new ZhenSim().derive();
  const r10 = new ZhenSim({ red: 10 }).derive();
  const r30 = new ZhenSim({ red: 30 }).derive();
  console.log(`    red 10%: ${r10.wireD.toFixed(3)} mm ${r10.status} | 18%: ${base.wireD.toFixed(3)} mm | 30%: ${r30.wireD.toFixed(3)} mm ${r30.status}`);
  ok(r10.wireD > base.wireD && r30.wireD < base.wireD, '面缩率越大，成品线径越小');
  ok(r30.strain > base.strain && base.strain > r10.strain, '面缩率越大，累计应变越高');
  ok(r30.breakRisk > base.breakRisk, '面缩率越大，断线风险越高');
  ok(r30.status === 'breakrisk' && r30.bottleneck === 1, '30% 面缩率 8 道进入断线风险告警');
  ok(r10.status === 'underdraw' && r10.bottleneck === 1, '10% 面缩率 8 道太粗');
  ok(r10.yieldRate < base.yieldRate, '太粗使合格率下降');
  ok(new ZhenSim({ passes: 14 }).derive().status === 'breakrisk', '14 道进入断线风险告警');
  ok(new ZhenSim({ wire: 1 }).derive().status === 'underdraw', '粗线 8 道太粗');
  ok(new ZhenSim({ passes: 0 }).derive().wireD === CONST.stock.d0FineMm, '细线坯 0 道直径等于 2.0 mm');
  ok(new ZhenSim({ wire: 1, passes: 0 }).derive().wireD === CONST.stock.d0CoarseMm, '粗线坯 0 道直径等于 2.8 mm');
}

console.log('\n【4】成颖、穿鼻、针鼻的两个边界');
{
  const g20 = new ZhenSim({ grind: 20 }).derive();
  const g60 = new ZhenSim({ grind: 60 }).derive();
  const g100 = new ZhenSim({ grind: 100 }).derive();
  console.log(`    grind 20/60/100：成颖 ${(g20.tipFactor * 100).toFixed(0)}/${(g60.tipFactor * 100).toFixed(0)}/${(g100.tipFactor * 100).toFixed(0)}%，工时 ${g20.cycleMin.toFixed(2)}/${g60.cycleMin.toFixed(2)}/${g100.cycleMin.toFixed(2)} min`);
  ok(g20.tipFactor < g60.tipFactor && g60.tipFactor < g100.tipFactor, '锉磨越细，成颖系数越高');
  ok(g60.tipFactor < 1 && g100.tipFactor === 1, '成颖在 80% 后饱和');
  ok(g100.grindSec > g60.grindSec && g60.grindSec > g20.grindSec, '锉磨工时随精细度线性上升');
  ok(g20.status === 'blunt' && g20.bottleneck === 2, '锉磨 20% 判针尖未成颖，瓶颈在尖');
  ok(g20.yieldRate < g60.yieldRate, '锉得不够，合格率下降');
  ok(g100.cycleMin > g60.cycleMin && g100.perDay < g60.perDay, '锉到 100% 后日产反而下降');
  near(g60.grindSec, 32, 1e-12, '默认锉磨工时 = 8 + 40×0.6 = 32 s');

  const e45 = new ZhenSim({ eye: 45 }).derive();
  const e80 = new ZhenSim({ eye: 80 }).derive();
  const p11e20 = new ZhenSim({ passes: 11, eye: 20 }).derive();
  console.log(`    eye 45%: 孔 ${e45.eyeD.toFixed(3)} mm，合格 ${(e45.eyeFactor * 100).toFixed(0)}% | 80%: 孔 ${e80.eyeD.toFixed(3)} mm，合格 ${(e80.eyeFactor * 100).toFixed(0)}% | 11 道+20%: 孔 ${p11e20.eyeD.toFixed(3)} mm，合格 ${(p11e20.eyeFactor * 100).toFixed(0)}%`);
  ok(e80.eyeD > e45.eyeD, '孔径比越大，孔越大');
  ok(e80.eyeFactor < e45.eyeFactor, '孔太大，针鼻强度下降');
  ok(e80.status === 'eye' && e80.bottleneck === 3, '孔太大判穿鼻不合格，瓶颈在孔');
  ok(p11e20.eyeD < e45.eyeD, '线细孔小：11 道 20% 孔径显著缩小');
  ok(p11e20.eyeFactor < 0.3, '孔太小穿鼻合格率低', p11e20.eyeFactor.toFixed(3));
  ok(p11e20.status === 'eye' && p11e20.bottleneck === 3, '孔太小判穿鼻不合格，瓶颈在孔');
  near(eyeFactorOf(0.90424352, 45), 1, 1e-12, '默认孔径比下 eyeFactor = 1');
  ok(e45.eyeSec < e80.eyeSec, '孔径比越大，穿鼻工时越长');
  ok(p11e20.eyeSec > e45.eyeSec, '孔越小，穿鼻越费时');
}

console.log('\n【5】淬火 / 不淬：硬度与韧性的取舍');
{
  const q = new ZhenSim({ quench: 1 }).derive();
  const a = new ZhenSim({ quench: 0 }).derive();
  console.log(`    淬火：${q.hardness.toFixed(0)} HB / 韧性 ${(q.toughness * 100).toFixed(0)} 分 / ${q.cycleMin.toFixed(2)} min | 不淬：${a.hardness.toFixed(0)} HB / ${(a.toughness * 100).toFixed(0)} 分 / ${a.cycleMin.toFixed(2)} min`);
  ok(q.hardness > a.hardness, '淬火硬度高于不淬');
  ok(q.toughness < a.toughness, '淬火韧性低于不淬');
  near(q.hardness, hardnessOf(q.strain, true), 1e-12, '淬火硬度与 hardnessOf 一致');
  near(a.hardness, hardnessOf(a.strain, false), 1e-12, '不淬硬度与 hardnessOf 一致');
  near(q.toughness, toughnessOf(q.strain, true), 1e-12, '淬火韧性与 toughnessOf 一致');
  near(a.toughness, toughnessOf(a.strain, false), 1e-12, '不淬韧性与 toughnessOf 一致');
  ok(a.cycleMin > q.cycleMin, '不淬缓冷使单枚工时更长');
  ok(a.perDay < q.perDay, '不淬缓冷使日产更低');
  ok(q.status === 'ok' && a.status === 'soft' && a.bottleneck === 4, '不淬判为软针，瓶颈在针');
  ok(a.statusLevel === 'warn', '软针为 warn');
  near(q.heatSec, (45 + 10) * 60 / 400, 1e-12, '淬火每炉冷却摊到单枚 = 10 min÷400');
  near(a.heatSec, (45 + 35) * 60 / 400, 1e-12, '不淬每炉冷却摊到单枚 = 35 min÷400');
}

console.log('\n【6】工时、质量、每斤出针与日产');
{
  const d = new ZhenSim().derive();
  const mass = needleMassKg(d.wireD);
  near(d.massMg, mass * 1e6, 1e-12, 'massMg = needleMassKg·10⁶');
  near(mass, 7.85e3 * Math.PI / 4 * Math.pow(0.90424352e-3, 2) * 0.032, 1e-15, '单枚质量 = ρ·π/4·d²·L');
  near(d.massMg, 161.317, 0.01, '默认单枚质量约 161 mg');
  near(d.perJin, (UNIT.jinKg / mass) * d.yieldRate, 1e-9, '每斤出针 = 一斤÷单枚质量×合格率');
  near(d.perDay, (24 * 3600 / d.cycleSec) * d.yieldRate, 1e-9, '日产 = 24 h÷单枚工时×合格率');
  near(d.batchYield, CONST.finish.batchSize * d.yieldRate, 1e-12, '每炉出针 = 一炉 400 枚 × 合格率');
  near(d.cycleSec, d.drawSec + d.cutSec + d.grindSec + d.eyeSec + d.heatSec, 1e-12, '单枚工时由拉、剪、锉、穿鼻、热处理相加');
  near(d.drawSec, 8 * (0.032 / 0.05), 1e-12, '拉丝工时 = 8 道 × 单针长度 ÷ 0.05 m/s');
  near(d.cutSec, 1.5, 1e-12, '剪断工时 1.5 s');
  near(d.eyeSec, 8 + 10 * 0.45 + 14 * (1 - 1), 1e-12, '默认穿鼻工时 = 8 + 10×0.45 = 12.5 s');
  near(d.heatSec, (45 + 10) * 60 / 400, 1e-12, '默认热处理工时 = (45+10) min÷400 枚');
  near(d.cycleMin, d.cycleSec / 60, 1e-12, 'cycleMin = cycleSec / 60');

  const thin = new ZhenSim({ passes: 12 }).derive();
  const defaultRaw = (UNIT.jinKg / needleMassKg(0.90424352));
  const thinRaw = (UNIT.jinKg / needleMassKg(thin.wireD));
  ok(thinRaw > defaultRaw, '线更细，每斤理论毛数更多');
  near(thinRaw / defaultRaw, Math.pow(0.90424352 / thin.wireD, 2), 1e-9, '理论毛数之比 = 线径平方的倒数比');
  ok(d.perJin < defaultRaw, '合格出针低于理论毛数');
  const d14 = new ZhenSim({ passes: 14 }).derive();
  ok(d14.yieldRate < d.yieldRate, '过细时针合格率下降');
  ok(new ZhenSim({ grind: 100 }).derive().perDay < d.perDay, '锉到 100% 时日产下降');
}

console.log('\n【7】明代单位换算与原文数字');
{
  near(UNIT.jinKg, UNIT.liangKg * UNIT.liangPerJin, 1e-12, '1 斤 = 16 两');
  near(UNIT.liangKg / UNIT.qianPerLiang, 0.00373, 1e-12, '1 钱 ≈ 3.73 g');
  near(UNIT.cunPerChi, 10, 1e-12, '1 尺 = 10 寸');
  near(UNIT.cunM * 1000, 32, 1e-12, '1 明寸 ≈ 32 mm');
  near(UNIT.chiM, UNIT.cunM * UNIT.cunPerChi, 1e-12, '1 尺 = 10 寸 = 0.32 m');
  near(UNIT.chiM * 1000, 320, 1e-12, '1 明尺 ≈ 320 mm');
  near(CONST.stock.needleLenM, 0.032, 1e-12, '逐寸剪断：模型针长取 1 明寸 = 0.032 m');
  near(CONST.stock.densityKgM3, 7850, 1e-12, '钢密度 ≈ 7.85 g/cm³');
  const m06 = needleMassKg(0.6);
  near(m06 * 1e6, 71.0, 0.1, '0.6 mm 针单枚质量约 71 mg');
  const raw06 = UNIT.jinKg / m06;
  ok(raw06 > 8000 && raw06 < 8800, '0.6 mm 时每斤理论毛数约 8400 枚', raw06.toFixed(0));
  near(raw06 / (UNIT.jinKg / needleMassKg(0.90424352)), Math.pow(0.90424352 / 0.6, 2), 1e-9, '线径 0.6 mm 的理论毛数是默认的 (0.904/0.6)² 倍');
}

console.log('\n【8】状态、瓶颈与链内诊断');
{
  const cases = [
    ['ok', {}, -1],
    ['nodraw', { passes: 0 }, 1],
    ['underdraw', { passes: 5 }, 1],
    ['breakrisk', { passes: 14 }, 1],
    ['blunt', { grind: 20 }, 2],
    ['eye', { passes: 11, eye: 20 }, 3],
    ['soft', { quench: 0 }, 4],
  ];
  for (const [want, params, bn] of cases) {
    const d = new ZhenSim(params).derive();
    ok(d.status === want, `状态 ${want}`, d.status);
    ok(d.bottleneck === bn, `${want} 的瓶颈索引 ${bn}`, String(d.bottleneck));
    ok(typeof d.statusText === 'string' && d.statusText.length > 10, `${want} 有 statusText`);
    ok(typeof d.chainNote === 'string' && d.chainNote.length > 5, `${want} 有 chainNote`);
    ok(['ok', 'warn', 'idle'].includes(d.statusLevel), `${want} 的 statusLevel 合法`, d.statusLevel);
  }
  const soft = new ZhenSim({ quench: 0 }).derive();
  ok(/水火健法/.test(soft.chainNote), '软针链内提示引用「水火健法」');
  const die = new ZhenSim({ passes: 14 }).derive();
  ok(/断线/.test(die.statusText), '断线告警说明断线风险');
}

console.log('\n【9】步进、预热与演示相位');
{
  const s = new ZhenSim();
  const t0 = s.time;
  s.step(1);
  ok(s.time > t0, 'step 推进 time');
  ok(s.omega > 0 && s.theta >= 0, 'step 推进 theta/omega');
  near(s.time, 1, 1e-12, 'timeScale=1 时步进 1 秒');
  const th1 = s.theta;
  s.paused = true;
  s.step(2);
  near(s.theta, th1, 1e-12, '暂停后 theta 不动');
  s.paused = false;
  s.timeScale = 2;
  const t1 = s.time;
  s.step(1);
  near(s.time, t1 + 2, 1e-12, 'timeScale=2 时步进 2 秒');
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts 返回空数组');

  const n = new ZhenSim();
  n.spinUp(60);
  ok(n.time >= 59.9, '预热推进时间', n.time.toFixed(2));
  ok(n.theta >= 0 && n.theta < Math.PI * 2, 'theta 保持在 [0,2π)');
  near(n.theta, 0, 1e-12, '预热后相位归零');
  near(n.omega, 0, 1e-12, '预热后 omega 归零（等待下一帧）');

  const noDraw = new ZhenSim({ passes: 0 });
  noDraw.step(2);
  near(noDraw.theta, 0, 1e-12, '0 道时演示相位不动');
  near(noDraw.omega, 0, 1e-12, '0 道时 omega 为 0');
  ok(noDraw.time > 0, '0 道时时间仍推进');

  const m = new ZhenSim();
  m.step(200);
  ok(m.theta >= 0 && m.theta < Math.PI * 2, '长时间步进后 theta 仍在 [0,2π)');
}

console.log('\n【10】几何常量与画面自洽');
{
  const B = CONST.layout.bench;
  const W = CONST.layout.wire;
  const D = CONST.layout.die;
  const CUT = CONST.layout.cut;
  const F = CONST.layout.file;
  const P = CONST.layout.punch;
  const Q = CONST.layout.quench;
  const N = CONST.layout.needle;
  near(W.spoolY + W.coilR + W.coilT, D.y, 1e-12, '线卷顶 = 拉丝线的中心高度');
  near(B.h + CUT.h + CUT.topPlateH, D.y, 1e-12, '切段墩顶 = 拉丝线高度');
  near(W.spoolY - W.flangeR, B.h + 0.015, 1e-12, '线卷法兰与台面留有限隙');
  ok(D.x0 < D.x1 && D.count === 8, '模架有 8 道模，自左向右');
  ok(D.holeR0 > D.holeR1, '模孔由粗到细');
  ok(D.y > B.h && D.y < D.frameTopY, '模片在台面与模架顶之间');
  ok(F.wheelY - F.wheelR > B.h, '磨盘下缘高于台面');
  ok(P.displayY > P.anvilTopY && P.displayY < P.tipRestY, '展示针坯在砧面与钢锥尖之间');
  ok(Q.waterY > B.h && Q.waterY < B.h + Q.bucketH, '水面在桶内');
  ok(Q.waterY > Q.potY - Q.potH / 2, '水桶与釜的标高合理');
  ok(Q.potY - Q.potH / 2 > B.h + Q.hearthH, '釜在炉台之上');
  ok(N.x > Q.bucketX && N.x < B.x + B.w / 2, '针盘在淬火桶右侧且仍在工作台上');
  ok(N.x - N.trayW / 2 > Q.bucketX + Q.bucketR, '针盘不压住淬火桶');
  ok(N.x + N.trayW / 2 < B.x + B.w / 2, '针盘在台面范围内');
  ok(W.x > B.x - B.w / 2, '线卷在工作台左端以内');
  ok(CONST.visual.period > 0, '演示周期为正');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
