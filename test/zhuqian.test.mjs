/** 铸钱仿真自检：node test/zhuqian.test.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ZhuQianSim, meltingPoint, hardnessHB, ringScore,
  sandQuality, pourQuality, fileQuality, crucibleKg,
} from '../src/artifacts/zhuqian/sim.js';
import {
  CONST, READOUTS, CHAIN, PASSAGE, PARTS, PARAM_DEFS, QUESTIONS,
  META, SOURCES, HISTORICAL, HISTORICAL_NOTE, EVIDENCE,
} from '../src/artifacts/zhuqian/data.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(6)} vs ${b.toFixed(6)})`);
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

console.log('\n【1】默认参数与数据契约');
{
  const s = new ZhuQianSim();
  const d = s.derive();
  console.log(`    炉温 ${d.furnaceT.toFixed(0)}°C | 熔点 ${d.meltPoint.toFixed(0)}°C | 实际铅比 ${(d.pbActual * 100).toFixed(1)}% | 掷地声 ${(d.ring * 100).toFixed(0)} 分`);
  console.log(`    砂型 ${(d.sandFactor * 100).toFixed(1)}% | 浇注 ${d.pourTime.toFixed(2)} s | 成品率 ${(d.yieldRate * 100).toFixed(1)}% | 日产 ${d.coinDay.toFixed(0)} 文（${d.coinDayKg.toFixed(2)} kg）`);
  for (const r of READOUTS) ok(Number.isFinite(d[r.id]), `读数 ${r.id} 有有限值`, String(d[r.id]));
  ok(d.status === 'ok', '默认状态正常', d.status);
  ok(d.statusLevel === 'ok', '默认 statusLevel 为 ok', d.statusLevel);
  ok(d.bottleneck === -1, '默认没有单一瓶颈', String(d.bottleneck));
  ok(typeof d.statusText === 'string' && d.statusText.length > 10, '默认有 statusText');
  ok(typeof d.chainNote === 'string' && d.chainNote.length > 5, '默认有 chainNote');
  ok(d.melted === true, '默认炉温足以熔透');
  ok(d.yieldRate > 0.99, '默认成品率接近 1', d.yieldRate.toFixed(4));

  // 默认参数与 PARAM_DEFS 一致（否则滑杆位置会与模型脱节）
  for (const p of PARAM_DEFS) {
    ok(s.p[p.id] === p.def, `默认 ${p.id} = ${p.def}`, String(s.p[p.id]));
  }

  // 契约导出齐全
  ok(CHAIN.length === 5 && CHAIN.join('') === '母砂铸锉钱', 'CHAIN 五环：母 砂 铸 锉 钱');
  ok(Array.isArray(PARTS) && PARTS.length === 8, 'PARTS 八项', String(PARTS.length));
  ok(PARTS.every((p) => p.id && p.name && p.role && p.basis && p.tech && p.highlight && p.ev), 'PARTS 字段齐全');
  ok(new Set(PARTS.map((p) => p.id)).size === PARTS.length, 'PARTS id 不重复');
  ok(PARTS.every((p) => EVIDENCE[p.ev]), 'PARTS 证据等级合法');
  ok(PASSAGE.length >= 8, 'PASSAGE 至少 8 段', String(PASSAGE.length));
  ok(PASSAGE.every((p) => p.text && p.note && p.ev), 'PASSAGE 均带 note 与 ev');
  ok(PASSAGE.every((p) => ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), 'PASSAGE 证据等级合法');
  ok(QUESTIONS.length >= 9 && QUESTIONS.every((q) => q.q && q.a && q.why), '思考题 ≥9 且带 a/why');
  ok(PARAM_DEFS.some((p) => p.toggle), '至少一个 toggle 开关');
  ok(PARAM_DEFS.some((p) => p.id === 'fire' && p.toggle), '有起火/停火 toggle');
  ok(META.title === '铸钱', 'META.title 为铸钱');
  ok(META.chapter === '冶铸第八 · 钱', 'META.chapter 正确');
  ok(SOURCES.length >= 4 && SOURCES.every((s2) => s2.cite && s2.note), 'SOURCES 齐全');
  ok(HISTORICAL.length >= 20 && HISTORICAL.every((h) => h.label && h.value && h.source && h.ev), 'HISTORICAL 齐全');
  ok(/复原/.test(HISTORICAL_NOTE), 'HISTORICAL_NOTE 说明复原值');

  // A 级原文必须与 data.js 已核实的文字一致（不得另起炉灶）
  ok(PASSAGE.some((p) => /红铜居六、七，倭铅（京中名水锡）居四、三/.test(p.text)), '原文含铜铅配比');
  ok(PASSAGE.some((p) => /倭铅每见烈火，必耗四分之一/.test(p.text)), '原文含倭铅耗损');
  ok(PASSAGE.some((p) => /罐料十两，土居七而炭居三/.test(p.text)), '原文含坩埚配方');
  ok(PASSAGE.some((p) => /一罐约载铜、铅十斤/.test(p.text)), '原文含一罐十斤');
  ok(PASSAGE.some((p) => /以母钱百文（用锡雕成）/.test(p.text)), '原文含母钱百文');
  ok(PASSAGE.some((p) => /只合十余匡/.test(p.text)), '原文含十余匡');
  ok(PASSAGE.some((p) => /逐一倾入孔中/.test(p.text)), '原文含逐一倾入');
  ok(PASSAGE.some((p) => /磊落百文，如花果附枝/.test(p.text)), '原文含钱树');
  ok(PASSAGE.some((p) => /先锉边沿，以竹木条直贯数百文受锉/.test(p.text)), '原文含先锉边沿');
  ok(PASSAGE.some((p) => /高钱铜九铅一，则掷地作金声矣/.test(p.text)), '原文含高钱金声');
  ok(PASSAGE.some((p) => /每火十耗其一/.test(p.text)), '原文含每火十耗其一');
  ok(PASSAGE.some((p) => /铜用锡和（不用倭铅）/.test(p.text)), '原文含镜用锡不用倭铅（铜铅非铜锡）');
  ok(!PASSAGE.some((p) => /铜用锡和[^（]*\)\s*[^。]*铸钱/.test(p.text)), '铸钱不得混用铜锡系');
  ok(CONST.alloy.meltCu === 1083 && CONST.alloy.meltSlope === 600, '熔点公式为铜铅二元（C/E）');
  ok(!/锡/.test(JSON.stringify(CONST.alloy)), '合金常量里没有锡（钱是铜铅，不是铜锡）');

  // 热点与 PARTS 一一对应（静态检查 build.js）
  const buildSrc = fs.readFileSync(path.join(ROOT, 'src/artifacts/zhuqian/build.js'), 'utf8');
  for (const p of PARTS) {
    ok(new RegExp(`addHotspot\\('${p.id}'`).test(buildSrc), `build.js 有热点 ${p.id}`);
  }
  const hotspotIds = [...buildSrc.matchAll(/addHotspot\('([^']+)'/g)].map((m) => m[1]);
  ok(hotspotIds.length === PARTS.length, '热点数 = PARTS 数', `${hotspotIds.length}/${PARTS.length}`);
}

console.log('\n【2】铜铅配比：熔点、硬度、掷地声');
{
  near(meltingPoint(0), 1083, 1e-12, '纯铜熔点 1083°C');
  near(meltingPoint(0.3), 903, 1e-12, '30% 铅熔点 903°C');
  near(meltingPoint(0.1), 1023, 1e-12, '10% 铅熔点 1023°C（高钱铜九铅一）');
  ok(meltingPoint(0.3) < meltingPoint(0.1) && meltingPoint(0.5) < meltingPoint(0.3), '铅多熔点低');
  near(hardnessHB(0), 50, 1e-12, '纯铜硬度 50 HB');
  near(hardnessHB(0.3), 36.5, 1e-9, '30% 铅硬度 36.5 HB');
  ok(hardnessHB(0.5) < hardnessHB(0.3), '铅多更软');
  near(ringScore(0.1), 1, 1e-12, '铅 10%（高钱）掷地声满分');
  near(ringScore(0.5), 0.1, 1e-12, '铅 50%（对半私铸）声落到下限 0.10');
  ok(ringScore(0.3) < ringScore(0.1) && ringScore(0.4) < ringScore(0.3), '铅越多声越木');

  const d0 = new ZhuQianSim({ pb: 0 }).derive();
  const d10 = new ZhuQianSim({ pb: 10 }).derive();
  const d30 = new ZhuQianSim({ pb: 30 }).derive();
  const d50 = new ZhuQianSim({ pb: 50 }).derive();
  console.log(`    0%: ${d0.status} 成品率 ${(d0.yieldRate * 100).toFixed(1)}% | 10%: ${d10.status} | 30%: ${d30.status} | 50%: ${d50.status}`);
  ok(d0.status === 'underfire' && d0.yieldRate === 0, '纯铜在默认炉温下欠火，成品率 0');
  ok(d0.bottleneck === 2, '欠火瓶颈在铸');
  ok(d10.melted && d10.yieldRate > 0.99, '10% 铅可熔透且成品率接近 1');
  ok(d30.melted && d30.yieldRate > 0.99, '30% 铅（原文常钱配比）正常');
  ok(d50.yieldRate < 0.7 && d50.status !== 'ok', '50% 铅钱软声木，成品率明显下降', d50.yieldRate.toFixed(3));
  ok(d50.bottleneck === 0, '铅过多瓶颈在母（钱质）');
  ok(d50.ring < 0.35, '50% 铅声如木石（低于告警阈值）', d50.ring.toFixed(3));
  ok(d10.ring === 1 && d10.ring > d30.ring, '高钱（铜九铅一）声最好');
}

console.log('\n【3】炉温窗口：欠火、过火与燃料 × 风量');
{
  const d = new ZhuQianSim().derive();
  const low = new ZhuQianSim({ fuel: 50 }).derive();
  const high = new ZhuQianSim({ fuel: 100, air: 100 }).derive();
  console.log(`    木炭 50：${low.furnaceT.toFixed(0)}°C ${low.status} | 木炭/风量 100：${high.furnaceT.toFixed(0)}°C ${high.status}`);
  near(d.furnaceT, 20 + 1500 * 0.8 * ((0.7 / 0.82) * 1.12), 1e-9, '默认炉温 = 20 + 1500·木炭·归一化风量');
  near(high.furnaceT, 20 + 1500 * 1 * 1, 1e-9, '满炭满风炉温 1520°C');
  ok(d.combustionOn, '默认炉火在烧');
  ok(low.furnaceT < d.furnaceT, '木炭少，炉温低');
  ok(low.status === 'underfire' && low.yieldRate === 0, '欠火不出成品');
  ok(high.status === 'overfire' && high.bottleneck === 2, '过火瓶颈在铸', high.status);
  ok(high.metalLoss > 0.10, '过火有明显金属烧损', high.metalLoss.toFixed(4));
  near(high.metalLoss, 0.145, 1e-9, '满炭满火烧损 14.5%（原文「每火十耗其一」上限）');
  ok(high.pbActual < 0.30, '过火时铅先走，实际铅比下降', high.pbActual.toFixed(4));
  ok(high.moldsFilled < d.moldsFilled, '烧损吃掉了铜液，可浇型数减少', `${high.moldsFilled} < ${d.moldsFilled}`);
  ok(high.coinDay < d.coinDay, '过火后日产量下降');

  const noFire = new ZhuQianSim({ fire: 0 }).derive();
  ok(noFire.status === 'idle' && noFire.statusLevel === 'idle' && noFire.bottleneck === 2, '停火→idle，瓶颈在铸');
  const noAir = new ZhuQianSim({ air: 0 }).derive();
  ok(noAir.status === 'stalled' && noAir.yieldRate === 0, '风量 0 烧不起来');
  const noFuel = new ZhuQianSim({ fuel: 0 }).derive();
  ok(noFuel.status === 'stalled' && noFuel.yieldRate === 0, '木炭 0 烧不起来');

  // 固定满风扫木炭：日产量峰值应在中间（过火虽不直接扣成品率，但烧掉铜液、少浇型）
  let best = { fuel: -1, y: -1 };
  for (let f = 0; f <= 100; f += 1) {
    const y = new ZhuQianSim({ fuel: f, air: 100 }).derive().coinDay;
    if (y > best.y) best = { fuel: f, y };
  }
  console.log(`    满风扫描：最佳木炭 ${best.fuel}% / 日产 ${best.y.toFixed(0)} 文`);
  ok(best.fuel > 55 && best.fuel < 95, '温度窗口存在，峰值在中间', `${best.fuel}%`);
  ok(best.y > high.coinDay && best.y > low.coinDay, '峰值高于两端');
  ok(high.coinDay < d.coinDay, '满炭满风虽能出成品，却因为烧损少浇型，产量反而低', `${high.coinDay} < ${d.coinDay}`);
}

console.log('\n【4】型砂：含水率窗口与透气窗口');
{
  const dry = new ZhuQianSim({ moist: 0.5 }).derive();
  const good = new ZhuQianSim({ moist: 3.5 }).derive();
  const wet = new ZhuQianSim({ moist: 6 }).derive();
  const soaked = new ZhuQianSim({ moist: 8 }).derive();
  console.log(`    含水 0.5%: ${(dry.sandFactor * 100).toFixed(1)}% | 3.5%: ${(good.sandFactor * 100).toFixed(1)}% | 6%: ${(wet.sandFactor * 100).toFixed(1)}% | 8%: ${(soaked.sandFactor * 100).toFixed(1)}%`);
  near(dry.sandFactor, 0, 1e-12, '含水 0.5% 印不成形');
  near(good.sandFactor, 1, 1e-12, '含水 3.5%（默认）砂型全合格');
  near(wet.sandFactor, 0.55, 1e-12, '含水 6% 气孔损失 45%');
  near(soaked.sandFactor, 0.10, 1e-12, '含水 8% 气孔损失 90%');
  near(wet.poreLoss, 0.45, 1e-12, '气孔损失 = 1 − wet');
  ok(dry.poreLoss === 0, '干砂没有气孔损失');
  ok(wet.status === 'sandwet' && wet.bottleneck === 1, '型砂太湿瓶颈在砂', wet.status);
  ok(wet.yieldRate < good.yieldRate && soaked.yieldRate < wet.yieldRate, '越湿成品率越低');

  // 透气两端都扣分：不是越高越好
  const v30 = new ZhuQianSim({ vent: 30 }).derive();
  const v65 = new ZhuQianSim({ vent: 65 }).derive();
  const v95 = new ZhuQianSim({ vent: 95 }).derive();
  console.log(`    透气 30%: ${(v30.sandFactor * 100).toFixed(1)}% | 65%: ${(v65.sandFactor * 100).toFixed(1)}% | 95%: ${(v95.sandFactor * 100).toFixed(1)}%`);
  near(v30.sandFactor, smooth(20, 60, 30), 1e-12, '透气 30% 气排不出');
  near(v65.sandFactor, 1, 1e-12, '透气 65%（默认）合格');
  ok(v95.sandFactor < 0.5, '透气 95% 砂松壁塌，合格率下降', v95.sandFactor.toFixed(3));
  ok(v30.sandFactor < v65.sandFactor && v95.sandFactor < v65.sandFactor, '透气是窗口不是单调');
  ok(v30.status === 'ventlow' && v95.status === 'venthigh', '透气过低/过高分别报不同状态', `${v30.status}/${v95.status}`);
  ok(v30.bottleneck === 1 && v95.bottleneck === 1, '透气不当瓶颈在砂');

  // 单元函数
  const q = sandQuality(3.5, 65);
  near(q.factor, 1, 1e-12, 'sandQuality(3.5, 65) = 1');
  near(q.poreLoss, 0, 1e-12, 'sandQuality 气孔损失 0');
}

console.log('\n【5】浇铸：充型时间、冷隔与卷气');
{
  const d = new ZhuQianSim().derive();
  const slow = new ZhuQianSim({ pour: 30 }).derive();
  const fast = new ZhuQianSim({ pour: 100 }).derive();
  const mid = new ZhuQianSim({ pour: 50 }).derive();
  console.log(`    浇速 30%: 充型 ${slow.pourTime.toFixed(1)} s ${slow.status} | 50%: ${mid.pourTime.toFixed(1)} s | 80%: ${d.pourTime.toFixed(1)} s | 100%: ${fast.pourTime.toFixed(1)} s ${fast.status}`);
  // 一罐 5.968 kg 扣烧损后可浇 10 型，每型 0.54 kg，总铜液 5.4 kg
  near(d.metalPerMoldKg, 100 * 0.004 * 1.35, 1e-12, '每型用铜 = 钱数 × 钱坯 × (1 + 空梗 35%)');
  near(d.totalMetalKg, 5.4, 1e-9, '总铜液 = 10 型 × 0.54 kg');
  near(d.pourTime, 5.4 / 0.8, 1e-9, '浇注时间 = 总铜液 /(1.0 kg/s × 浇速)');
  near(slow.pourTime, 18, 1e-9, '浇速 30% → 充型 18 s');
  near(fast.pourTime, 5.4, 1e-9, '浇速 100% → 充型 5.4 s');
  near(d.flowTime, 3 + 0.04 * Math.max(0, d.furnaceT - d.meltPoint), 1e-9, '可流动时间 = 3 s + 0.04·过热度');
  ok(slow.pourTime > d.pourTime && fast.pourTime < d.pourTime, '浇得慢充型长，浇得快充型短');
  ok(slow.coldLap > 0.5, '浇得太慢起冷隔', slow.coldLap.toFixed(3));
  ok(slow.status === 'coldlap' && slow.bottleneck === 2, '冷隔瓶颈在铸', slow.status);
  ok(slow.yieldRate < d.yieldRate, '冷隔降低成品率');
  ok(fast.turbLoss > 0.3, '浇得太急起卷气', fast.turbLoss.toFixed(3));
  ok(fast.status === 'turbulent' && fast.bottleneck === 2, '卷气瓶颈在铸', fast.status);
  ok(fast.yieldRate < d.yieldRate, '卷气降低成品率');
  ok(d.coldLap === 0 && d.turbLoss === 0, '默认 80% 浇速在窗口内');
  ok(d.pourFactor === 1, '默认浇铸合格 100%');

  const q = pourQuality(18, 13.573, 0.3);
  ok(q.coldLap > 0.5 && q.turbLoss === 0, 'pourQuality 冷隔/卷气分开计');
  ok(q.factor < 1, 'pourQuality 合格系数 ≤ 1');
}

console.log('\n【6】批量：母钱百文、一罐十斤、只合十余匡');
{
  const d = new ZhuQianSim().derive();
  const over = new ZhuQianSim({ coins: 150 }).derive();
  const more = new ZhuQianSim({ molds: 16 }).derive();
  const fewer = new ZhuQianSim({ molds: 3 }).derive();
  const burn = new ZhuQianSim({ fuel: 100, air: 100 }).derive();
  console.log(`    母钱 100 → 每型 ${d.coinsPerMold} 文；想排 150 → ${over.coinsPerMold} 文（${over.status}）；想浇 16 型 → ${more.moldsFilled} 型（${more.status}）`);
  near(d.coinsPerMold, 100, 1e-12, '默认每型实排 100 文');
  near(d.moldsFilled, 10, 1e-12, '默认可浇 10 型');
  ok(over.coinsPerMold === 100 && over.motherLimited, '超过母钱百文就排不下');
  ok(over.status === 'mother' && over.bottleneck === 0, '母钱不足瓶颈在母', over.status);
  near(more.moldsFilled, 10, 1e-12, '一罐十斤（扣烧损）只够浇 10 型');
  ok(more.status === 'shortmetal' && more.bottleneck === 2, '铜液不足瓶颈在铸', more.status);
  near(burn.moldsFilled, 9, 1e-12, '过火烧损后只够浇 9 型');
  near(fewer.moldsFilled, 3, 1e-12, '想浇 3 型就浇 3 型');
  ok(fewer.coinDay < d.coinDay, '型数少，日产量按比例下降');
  ok(d.coinDay === d.moldsFilled * d.coinsPerMold * 6 * d.yieldRate, '日产 = 型数 × 每型钱数 × 6 熔次 × 成品率');
  near(d.coinDay, 6000, 1e-9, '默认日产 6000 文');
  near(d.coinDayKg, 6000 * 3.88 / 1000, 1e-9, '日产钱重 = 日产 × 成钱重');
  near(d.metalPerDay, 6 * crucibleKg(), 1e-9, '日熔铜铅 = 6 熔次 × 一罐 5.968 kg');
}

console.log('\n【7】锉边与锉面：毛刺与重量');
{
  const p0 = new ZhuQianSim({ file: 0 }).derive();
  const p2 = new ZhuQianSim({ file: 2 }).derive();
  const p6 = new ZhuQianSim({ file: 6 }).derive();
  const p8 = new ZhuQianSim({ file: 8 }).derive();
  console.log(`    0 遍: 损 ${p0.fileLoss.toFixed(2)} g 重 ${p0.coinWeight.toFixed(2)} g 合格率 ${(p0.yieldRate * 100).toFixed(0)}% | 2 遍: ${p2.fileLoss.toFixed(2)} g ${p2.coinWeight.toFixed(2)} g | 8 遍: ${p8.fileLoss.toFixed(2)} g ${p8.coinWeight.toFixed(2)} g ${(p8.yieldRate * 100).toFixed(0)}%`);
  near(p2.fileLoss, 0.12, 1e-12, '2 遍每枚损 0.12 g');
  near(p2.coinWeight, 3.88, 1e-12, '2 遍成钱重 3.88 g');
  near(p8.fileLoss, 0.48, 1e-12, '8 遍每枚损 0.48 g');
  near(p8.coinWeight, 3.52, 1e-12, '8 遍成钱重 3.52 g');
  near(p8.weightFactor, smooth(3.4, 3.7, 3.52), 1e-12, '重量系数 = smooth(3.4, 3.7, 成钱重)');
  ok(p0.burr === 0 && p0.yieldRate === 0, '不锉就没有毛刺去除，成品率 0');
  ok(p0.status === 'burr' && p0.bottleneck === 3, '毛刺未去瓶颈在锉', p0.status);
  ok(p2.yieldRate > 0.99, '2 遍锉边合格');
  ok(p8.weightFactor < 0.5 && p8.status === 'light' && p8.bottleneck === 3, '锉得太轻钱变轻，瓶颈在锉', p8.status);
  ok(p8.yieldRate < p6.yieldRate && p6.yieldRate < p2.yieldRate, '锉得越多成品率越低（非单调反转）');
  ok(p6.coinWeight > CONST.coin.minWeightG, '6 遍仍在最低合格质量之上', p6.coinWeight.toFixed(2));
  const q = fileQuality(2);
  near(q.factor, 1, 1e-12, 'fileQuality(2) = 1');
}

console.log('\n【8】成品率：五环相乘');
{
  const d = new ZhuQianSim().derive();
  near(d.yieldRate, d.sandFactor * d.pourFactor * d.alloyFactor * d.fileFactor, 1e-12, '成品率 = 熔透 × 砂型 × 浇铸 × 合金 × 锉工');
  ok(d.yieldRate <= 1 && d.yieldRate >= 0, '成品率在 [0,1]');
  const sand = new ZhuQianSim({ moist: 6 }).derive();
  const pour = new ZhuQianSim({ pour: 100 }).derive();
  const alloy = new ZhuQianSim({ pb: 50 }).derive();
  const file = new ZhuQianSim({ file: 8 }).derive();
  ok(sand.yieldRate < d.yieldRate, '砂差 → 成品率降');
  ok(pour.yieldRate < d.yieldRate, '浇差 → 成品率降');
  ok(alloy.yieldRate < d.yieldRate, '合金差 → 成品率降');
  ok(file.yieldRate < d.yieldRate, '锉差 → 成品率降');
  const both = new ZhuQianSim({ moist: 6, pour: 100 }).derive();
  ok(both.yieldRate < Math.min(sand.yieldRate, pour.yieldRate), '两环同时坏，比单坏更低');
}

console.log('\n【9】明代单位换算');
{
  const U = CONST.units;
  near(U.jinKg, U.liangKg * U.liangPerJin, 1e-12, '1 斤 = 16 两');
  near(U.cunM, U.chiM / 10, 1e-12, '1 尺 = 10 寸');
  near(crucibleKg(), 10 * 0.5968, 1e-12, '一罐十斤 ≈ 5.968 kg');
  near(6.5 * U.jinKg, 3.8792, 1e-9, '铜六七（6.5 斤）≈ 3.879 kg');
  near(3.5 * U.jinKg, 2.0888, 1e-9, '铅三四（3.5 斤）≈ 2.089 kg');
  near(6.5 * U.jinKg + 3.5 * U.jinKg, 10 * U.jinKg, 1e-12, '铜六七 + 铅三四 = 十斤');
  near(CONST.coin.blankG / 1000 * 100 * 1.35, 0.54, 1e-12, '每型用铜 0.54 kg（含空梗 35%）');
  near(Math.floor(10 * U.jinKg / 0.54), 11, 1e-12, '不计烧损一罐可浇 11 型');
  ok(CONST.layout.sand.coinGrid.n * CONST.layout.sand.coinGrid.n >= CONST.coin.motherCoins, '砂上排的母钱格数够排百文');
}

console.log('\n【10】步进、预热与相位');
{
  const s = new ZhuQianSim();
  const t0 = s.time;
  s.step(1);
  ok(s.time > t0, 'step 推进 time');
  ok(s.theta > 0 && s.omega > 0, 'step 推进 theta/omega', `θ=${s.theta.toFixed(2)} ω=${s.omega.toFixed(3)}`);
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

  const n = new ZhuQianSim();
  n.spinUp(60);
  const nd = n.derive();
  console.log(`    预热 60s：time ${n.time.toFixed(1)} / phase ${nd.phaseName} / θ ${n.theta.toFixed(2)}`);
  ok(n.time >= 59.9, '预热推进时间', n.time.toFixed(2));
  ok(nd.phaseName === 'pour', '预热后落在浇注段', nd.phaseName);
  ok(n.theta >= 0 && n.theta < Math.PI * 2, 'theta 保持在 [0, 2π)');
  const m = new ZhuQianSim();
  m.step(200);
  ok(m.batchCount >= 1, '步进一个演示周期后会跨过一批', String(m.batchCount));
  ok(m.theta >= 0 && m.theta < Math.PI * 2, '跨批后 theta 仍在 [0, 2π)');
  const off = new ZhuQianSim({ fire: 0 });
  off.step(3);
  ok(off.theta === 0 && off.omega === 0, '停火后演示相位冻结');

  // 相位名覆盖五段
  const seen = new Set();
  for (let i = 0; i < 400; i++) {
    seen.add(m.derive().phaseName);
    m.step(0.1);
  }
  ok(['heat', 'pour', 'cool', 'file', 'collect'].every((k) => seen.has(k)), '相位覆盖 heat/pour/cool/file/collect', [...seen].join(','));
}

console.log('\n【11】状态与瓶颈索引');
{
  const cases = [
    ['idle', { fire: 0 }, 2],
    ['stalled', { air: 0 }, 2],
    ['underfire', { fuel: 50 }, 2],
    ['overfire', { fuel: 100, air: 100 }, 2],
    ['mother', { coins: 150 }, 0],
    ['shortmetal', { molds: 16 }, 2],
    ['sandwet', { moist: 6 }, 1],
    ['ventlow', { vent: 30 }, 1],
    ['coldlap', { pour: 30 }, 2],
    ['turbulent', { pour: 100 }, 2],
    ['wood', { pb: 50 }, 0],
    ['burr', { file: 0 }, 3],
    ['light', { file: 8 }, 3],
  ];
  for (const [want, params, bn] of cases) {
    const d = new ZhuQianSim(params).derive();
    ok(d.status === want, `状态 ${want}`, d.status);
    ok(d.bottleneck === bn, `${want} 的瓶颈索引 ${bn}`, String(d.bottleneck));
    ok(typeof d.statusText === 'string' && d.statusText.length > 10, `${want} 有 statusText`);
    ok(typeof d.chainNote === 'string' && d.chainNote.length > 5, `${want} 有 chainNote`);
    ok(d.statusLevel === 'warn' || d.statusLevel === 'idle', `${want} 的 statusLevel`, d.statusLevel);
  }
  const okd = new ZhuQianSim().derive();
  ok(okd.statusLevel === 'ok' && okd.bottleneck === -1, '默认状态 ok 且无瓶颈');
}

console.log('\n【12】几何常量与内容自洽');
{
  const L = CONST.layout;
  ok(L.alloy.x < L.mother.x && L.mother.x < L.sand.x && L.sand.x < L.furnace.x, '工序列自左向右');
  ok(L.furnace.x < L.pour.x && L.pour.x < L.cool.x && L.cool.x < L.file.x && L.file.x < L.coin.x, '工序位置递进');
  ok(L.sand.boxW > 0.5 && L.sand.boxH > 0.15, '砂箱尺寸为米级');
  ok(L.furnace.rTop < L.furnace.rBottom, '炉身上小下大');
  ok(L.furnace.spoutY > L.furnace.platformH, '出铜嘴高于炉基');
  ok(L.cool.tree.branches * L.cool.tree.coinsPerBranch === 100, '钱树一百文（原文「磊落百文」）');
  ok(L.file.rodLen > 0.8, '竹木条长度够直贯成串');
  ok(CONST.coin.motherCoins === 100, '母钱百文');
  ok(CONST.pour.crucibleJin === 10, '一罐十斤');
  ok(CONST.coin.heatsPerDay > 0 && CONST.coin.heatsPerDay <= 12, '每日熔次为合理正数');
  ok(CONST.heat.superheat === 100, '过热度 100°C');
  ok(CONST.heat.lossStartT < CONST.heat.lossFullT, '过火起点低于上限端点');
  ok(CONST.sand.dryEnd < CONST.sand.wetStart, '干端与湿端不重叠');
  ok(CONST.sand.ventLowEnd < CONST.sand.ventHighStart, '透气窗口两端不重叠');
  ok(CONST.pour.coldStart > 0 && CONST.pour.coldStart < 1, '冷隔阈值在比值 0–1 之间');
  ok(CONST.pour.turbStart > 0 && CONST.pour.turbStart < 1, '卷气阈值在比值 0–1 之间');
  ok(CONST.pour.gatingFrac > 0 && CONST.pour.gatingFrac < 1, '空梗比例在 0–1 之间');
  ok(CONST.quality.warnSand > 0 && CONST.quality.warnPour > 0 && CONST.quality.warnFile > 0, '告警阈值合理');
  ok(CONST.visual.heatShare + CONST.visual.pourShare + CONST.visual.coolShare +
    CONST.visual.fileShare + CONST.visual.collectShare === 1, '演示五段时长占比合计为 1');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
