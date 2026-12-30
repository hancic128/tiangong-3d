/** 冶铸（铸钟）仿真自检：node test/yezhu.test.mjs */
import {
  YezhuSim, meltingPoint, hardnessHB, toneScore,
} from '../src/artifacts/yezhu/sim.js';
import {
  CONST, READOUTS, CHAIN, PASSAGE, PARTS, PARAM_DEFS, QUESTIONS,
  META, SOURCES, HISTORICAL, HISTORICAL_NOTE, EVIDENCE,
} from '../src/artifacts/yezhu/data.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(6)} vs ${b.toFixed(6)})`);

console.log('\n【1】默认参数与数据契约');
{
  const s = new YezhuSim();
  const d = s.derive();
  console.log(`    炉温 ${d.furnaceT.toFixed(0)}°C | 熔点 ${d.meltPoint.toFixed(0)}°C | 锡比 ${(d.snActual * 100).toFixed(1)}% | 硬度 ${d.hardness.toFixed(0)} HB`);
  console.log(`    音色 ${(d.tone * 100).toFixed(0)} 分 | 成品率 ${(d.yieldRate * 100).toFixed(1)}% | 收缩 ${d.shrink.toFixed(2)}% | 成钟口径 ${d.finishedDia.toFixed(3)} m`);
  for (const r of READOUTS) ok(Number.isFinite(d[r.id]), `读数 ${r.id} 有有限值`, String(d[r.id]));
  ok(d.status === 'ok', '默认状态正常', d.status);
  ok(d.statusLevel === 'ok', '默认 statusLevel 为 ok', d.statusLevel);
  ok(d.bottleneck === -1, '默认没有单一瓶颈', String(d.bottleneck));
  ok(d.melted === true, '默认炉温足以熔透');
  ok(d.yieldRate > 0.85 && d.yieldRate < 0.95, '默认成品率合理', d.yieldRate.toFixed(4));
  ok(d.tone > 0.99, '默认音色在钟鼎之齐附近', d.tone.toFixed(4));
  near(d.furnaceT, 20 + 1500 * 0.8 * ((0.7 / 0.82) * 1.12), 1e-9, '默认炉温 = 20 + 1500·木炭·归一化风量');
  near(d.meltPoint, 1083 - 600 * 0.17, 1e-9, '默认熔点 = 1083 − 600·0.17');
  near(d.hardness, 50 + 700 * 0.17, 1e-9, '默认硬度 = 50 + 700·0.17');
  near(d.shrink, 1.4 + 1.2 * 0.17, 1e-9, '默认收缩率 = 1.4 + 1.2·0.17');
  near(d.finishedDia, 0.72 * (1 - d.shrink / 100), 1e-9, '成钟口径 = 范口径 × (1 − 收缩率)');

  ok(CHAIN.length === 5 && CHAIN.join('') === '铜锡熔炉泥范浇铸钟', 'CHAIN 五环：铜锡熔炉泥范浇铸钟');
  ok(Array.isArray(PARTS) && PARTS.length === 7, 'PARTS 七项');
  ok(PARTS.every((p) => p.id && p.name && p.role && p.basis && p.highlight && p.ev), 'PARTS 字段齐全');
  ok(new Set(PARTS.map((p) => p.id)).size === PARTS.length, 'PARTS id 不重复');
  ok(PARTS.every((p) => EVIDENCE[p.ev]), 'PARTS 证据等级合法');
  ok(PASSAGE.length >= 8, 'PASSAGE 至少 8 段', String(PASSAGE.length));
  ok(PASSAGE.every((p) => p.text && p.note && p.ev), 'PASSAGE 均带 note 与 ev');
  ok(PASSAGE.every((p) => ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), 'PASSAGE 证据等级合法');
  ok(PASSAGE.some((p) => /铜四万七千斤、锡四千斤/.test(p.text)), '原文含朝钟铜锡之数');
  ok(PASSAGE.some((p) => /油蜡一斤虚位，填铜十斤/.test(p.text)), '原文含「油蜡一斤虚位，填铜十斤」');
  ok(PASSAGE.some((p) => /甲炉既倾，乙炉疾继之/.test(p.text)), '原文含连浇「甲炉既倾，乙炉疾继之」');
  ok(PASSAGE.some((p) => /若相承迂缓，则先入之质欲冻/.test(p.text)), '原文含冷隔之戒');
  ok(PASSAGE.some((p) => /内模缩小分寸/.test(p.text)), '原文含「内模缩小分寸」');
  ok(PASSAGE.some((p) => /响声如木者佳/.test(p.text)), '原文含釜的轻杖试声');
  ok(PASSAGE.some((p) => /高钱铜九铅一，则掷地作金声/.test(p.text)), '原文含钱的高钱金声');
  ok(QUESTIONS.length >= 5 && QUESTIONS.every((q) => q.q && q.a && q.why), '思考题 ≥5 且带 a/why');
  ok(PARAM_DEFS.some((p) => p.toggle), '至少一个 toggle 开关');
  ok(PARAM_DEFS.some((p) => p.id === 'fire' && p.toggle), '有起火/停火 toggle');
  ok(PARAM_DEFS.some((p) => p.id === 'continuous' && p.toggle), '有连续/中断浇注 toggle');
  ok(PARAM_DEFS.find((p) => p.id === 'sn').def === 17, '默认锡比 17%');
  ok(PARAM_DEFS.find((p) => p.id === 'fuel').def === 80, '默认木炭 80%');
  ok(PARAM_DEFS.find((p) => p.id === 'air').def === 70, '默认风量 70%');
  ok(META.title === '冶铸', 'META.title 为冶铸');
  ok(META.chapter === '冶铸第八 · 钟', 'META.chapter 正确');
  ok(META.image.src === 'assets/yezhu-tiangong.jpg', 'META.image.src 正确');
  ok(META.image.caption === '《天工开物》冶铸·铸鼎钟像图', '插图 caption 正确');
  ok(META.image.credit === '原版木刻插图（公有领域），数字图像来自维基共享资源 File:Casting a Tripod, Bell, and Statue.jpg', '插图 credit 合规');
  ok(/鼎/.test(META.image.note) && /钟/.test(META.image.note) && /釜/.test(META.image.note) && /像/.test(META.image.note), '读图提示覆盖四格');
  ok(SOURCES.length >= 6 && SOURCES.every((s) => s.cite && s.url), 'SOURCES 齐全');
  ok(SOURCES.some((s) => /Castings|Casting_a_Tripod|Casting a Tripod/.test(s.url)), 'SOURCES 含维基共享资源图像来源');
  ok(HISTORICAL.length >= 10 && HISTORICAL.every((h) => h.label && h.value && h.source && h.ev), 'HISTORICAL 齐全');
  ok(/复原/.test(HISTORICAL_NOTE), 'HISTORICAL_NOTE 说明复原值');
}

console.log('\n【2】铜锡配比：熔点、硬度、音色');
{
  near(meltingPoint(0), 1083, 1e-12, '纯铜熔点 1083°C');
  near(meltingPoint(0.17), 981, 1e-12, '17% 锡青铜熔点 981°C');
  ok(meltingPoint(0.3) < meltingPoint(0.17), '锡多熔点低');
  near(hardnessHB(0), 50, 1e-12, '纯铜硬度 50 HB');
  ok(hardnessHB(0.3) > hardnessHB(0.17), '锡多硬度高');
  near(toneScore(1 / 6), 1, 1e-12, '音色峰在《考工记》1/6');
  ok(toneScore(0) < 0.2, '纯铜音色低');
  ok(toneScore(0.3) < 0.5, '30% 锡音色低');

  const d0 = new YezhuSim({ sn: 0 }).derive();
  const d17 = new YezhuSim({ sn: 17 }).derive();
  const d30 = new YezhuSim({ sn: 30 }).derive();
  console.log(`    0%: T_need ${d0.meltNeedT.toFixed(0)}°C / ${d0.status} | 17%: ${d17.status} | 30%: ${d30.status}`);
  ok(d0.status === 'underfire', '纯铜在默认炉温下欠火', d0.status);
  ok(d17.melted, '17% 锡可熔透');
  ok(d30.melted && d30.status === 'offalloy', '30% 锡熔透但合金不合格', d30.status);
  ok(d17.hardness > d0.hardness && d30.hardness > d17.hardness, '硬度随锡比上升');
  ok(d17.tone > d0.tone && d17.tone > d30.tone, '音色在 17% 附近最好');
  ok(d17.meltPoint < d0.meltPoint && d30.meltPoint < d17.meltPoint, '熔点随锡比下降');
  ok(d0.bottleneck === 1, '纯铜欠火瓶颈在熔炉');
  ok(d30.bottleneck === 0, '锡过多瓶颈在铜锡');
}

console.log('\n【3】温度窗口：欠火、过火与燃料×风量');
{
  const s = new YezhuSim();
  const d = s.derive();
  const low = new YezhuSim({ fuel: 50, air: 70 }).derive();
  const high = new YezhuSim({ fuel: 100, air: 100 }).derive();
  console.log(`    木炭 50/70：${low.furnaceT.toFixed(0)}°C ${low.status} | 木炭/风量 100：${high.furnaceT.toFixed(0)}°C ${high.status}`);
  ok(d.combustionOn, '默认炉火在烧');
  ok(low.furnaceT < d.furnaceT, '木炭少，炉温低');
  ok(low.status === 'underfire' && low.yieldRate === 0, '欠火不出成品');
  high_ok: {
    ok(high.furnaceT > 1250, '满炭满风越过氧化门槛');
    ok(high.status === 'overfire' && high.bottleneck === 1, '过火瓶颈在熔炉');
    ok(high.metalLoss > 0.1, '过火有明显金属烧损', high.metalLoss.toFixed(4));
    ok(high.snActual < 0.17, '过火时锡先走，实际锡比下降', high.snActual.toFixed(4));
    ok(high.tone < d.tone, '过火后音色下降');
    ok(high.yieldRate < d.yieldRate, '过火后成品率下降');
  }
  const noFire = new YezhuSim({ fire: 0 }).derive();
  ok(noFire.status === 'idle' && noFire.statusLevel === 'idle' && noFire.bottleneck === 1, '停火→idle，瓶颈在熔炉');
  const noAir = new YezhuSim({ air: 0 }).derive();
  ok(noAir.status === 'stalled' && noAir.yieldRate === 0, '风量 0 烧不起来');

  // 固定满风扫木炭：峰值应在中间，而不是两端
  let best = { fuel: -1, y: -1 };
  for (let f = 0; f <= 100; f += 1) {
    const y = new YezhuSim({ fuel: f, air: 100 }).derive().yieldRate;
    if (y > best.y) best = { fuel: f, y };
  }
  console.log(`    满风扫描：最佳木炭 ${best.fuel}% / 成品率 ${(best.y * 100).toFixed(1)}%`);
  ok(best.fuel > 60 && best.fuel < 90, '温度窗口存在，峰值在中间', `${best.fuel}%`);
  ok(best.y > high.yieldRate && best.y > low.yieldRate, '峰值高于两端');
}

console.log('\n【4】泥范、浇铸、冷却');
{
  const dry = new YezhuSim({ moist: 0.5 }).derive();
  const damp = new YezhuSim({ moist: 6 }).derive();
  ok(dry.steamLoss === 0 && dry.yieldRate > 0.99, '范透干，气孔损失为 0');
  ok(damp.steamLoss > 0.7, '范湿，气孔损失大', damp.steamLoss.toFixed(3));
  ok(damp.status === 'damp' && damp.bottleneck === 2, '范没干透瓶颈在泥范');
  ok(damp.yieldRate < dry.yieldRate, '湿范成品率低');

  const d = new YezhuSim().derive();
  const slow = new YezhuSim({ pour: 40 }).derive();
  const fast = new YezhuSim({ pour: 100 }).derive();
  const cut = new YezhuSim({ continuous: 0 }).derive();
  near(d.pourTime, 60 / (12 * 0.8), 1e-9, '浇注时间 = 60 kg /(12 kg/s × 0.8)');
  near(d.flowTime, 2 + 0.04 * d.superheat, 1e-9, '可流动时间 = 2 s + 0.04·过热度');
  ok(slow.pourTime > d.pourTime, '浇得慢，充型时间长');
  ok(slow.status === 'coldlap' && slow.bottleneck === 3, '浇得太慢→冷隔，瓶颈在浇铸', slow.status);
  ok(slow.yieldRate < d.yieldRate, '冷隔降低成品率');
  ok(fast.status === 'turbulent' && fast.bottleneck === 3, '浇得太急→卷气，瓶颈在浇铸', fast.status);
  ok(fast.yieldRate < d.yieldRate, '卷气降低成品率');
  ok(cut.status === 'interrupted' && cut.yieldRate === 0, '中断浇注不出成品', cut.status);
  ok(cut.pourTime === d.pourTime, '中断时浇注时间读数仍给出计划值');

  const c0 = new YezhuSim({ cool: 0 }).derive();
  const c45 = new YezhuSim({ cool: 45 }).derive();
  const c100 = new YezhuSim({ cool: 100 }).derive();
  console.log(`    冷却 0：${(c0.yieldRate * 100).toFixed(1)}% ${c0.status} | 45：${(c45.yieldRate * 100).toFixed(1)}% | 100：${(c100.yieldRate * 100).toFixed(1)}% ${c100.status}`);
  ok(c0.status === 'coarse' && c0.bottleneck === 4, '太慢→晶粒粗，瓶颈在钟');
  ok(c100.status === 'crack' && c100.bottleneck === 4, '太快→开裂，瓶颈在钟');
  ok(c45.yieldRate > c0.yieldRate && c45.yieldRate > c100.yieldRate, '中间冷却成品率最高（非单调）');
  let bestCool = { c: -1, y: -1 };
  for (let c = 0; c <= 100; c += 1) {
    const y = new YezhuSim({ cool: c }).derive().yieldRate;
    if (y > bestCool.y) bestCool = { c, y };
  }
  ok(bestCool.c >= 35 && bestCool.c <= 60, '冷却扫描峰值在 35–60%', `${bestCool.c}%`);
}

console.log('\n【5】收缩、成钟口径与明代单位换算');
{
  const d = new YezhuSim().derive();
  near(d.shrink, 1.604, 1e-9, '17% 锡收缩率 1.604%');
  near(d.finishedDia, 0.7084512, 1e-9, '17% 锡成钟口径 0.7084512 m');
  const s30 = new YezhuSim({ sn: 30 }).derive();
  ok(s30.shrink > d.shrink && s30.finishedDia < d.finishedDia, '锡多收缩大，成钟口径小');

  const U = CONST.units, B = CONST.bell;
  near(U.jinKg, U.liangKg * U.liangPerJin, 1e-12, '1 斤 = 16 两');
  const cuKg = B.cuJin * U.jinKg;
  const snKg = B.snJin * U.jinKg;
  const bellKg = B.finishedJin * U.jinKg;
  console.log(`    朝钟：铜 ${(cuKg / 1000).toFixed(2)} t + 锡 ${(snKg / 1000).toFixed(2)} t → 成器 ${(bellKg / 1000).toFixed(2)} t`);
  near(cuKg, 28049.6, 0.1, '铜 47000 斤 ≈ 28.05 t');
  near(snKg, 2387.2, 0.1, '锡 4000 斤 ≈ 2.39 t');
  near(bellKg, 11936, 0.1, '成器 20000 斤 ≈ 11.94 t');
  near(B.heightChi * U.chiM, 3.68, 1e-9, '高 11.5 尺 = 3.68 m');
  near(B.mouthChi * U.chiM, 2.56, 1e-9, '口径 8 尺 = 2.56 m');
  near(B.snJin / (B.cuJin + B.snJin), 4000 / 51000, 1e-12, '朝钟锡占铜锡约 7.8%');
  near(B.finishedJin / (B.cuJin + B.snJin), 20000 / 51000, 1e-12, '原文成器/投入约 39%（不等于本模型成品率）');
  ok(B.snJin / (B.cuJin + B.snJin) < 1 / 6, '朝钟锡比低于《考工记》钟鼎之齐');
}

console.log('\n【6】步进、预热与相位');
{
  const s = new YezhuSim();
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

  const n = new YezhuSim();
  n.spinUp(60);
  const nd = n.derive();
  console.log(`    预热 60s：time ${n.time.toFixed(1)} / phase ${nd.phaseName} / θ ${n.theta.toFixed(2)}`);
  ok(n.time >= 59.9, '预热推进时间', n.time.toFixed(2));
  ok(nd.phaseName === 'pour', '预热后落在浇注段', nd.phaseName);
  ok(n.theta >= 0 && n.theta < Math.PI * 2, 'theta 保持在 [0, 2π)');
  const m = new YezhuSim();
  m.step(200);
  ok(m.batchCount >= 1, '步进一个演示周期后会跨过一炉', String(m.batchCount));
  ok(m.theta >= 0 && m.theta < Math.PI * 2, '跨炉后 theta 仍在 [0, 2π)');
  const off = new YezhuSim({ fire: 0 });
  off.step(3);
  ok(off.theta === 0 && off.omega === 0, '停火后演示相位冻结');
}

console.log('\n【7】状态与瓶颈索引');
{
  const cases = [
    ['underfire', { fuel: 50 }, 1],
    ['damp', { moist: 6 }, 2],
    ['interrupted', { continuous: 0 }, 3],
    ['coldlap', { pour: 40 }, 3],
    ['turbulent', { pour: 100 }, 3],
    ['crack', { cool: 100 }, 4],
    ['coarse', { cool: 0 }, 4],
    ['offalloy', { sn: 30 }, 0],
  ];
  for (const [want, params, bn] of cases) {
    const d = new YezhuSim(params).derive();
    ok(d.status === want, `状态 ${want}`, d.status);
    ok(d.bottleneck === bn, `${want} 的瓶颈索引 ${bn}`, String(d.bottleneck));
    ok(typeof d.statusText === 'string' && d.statusText.length > 10, `${want} 有 statusText`);
    ok(typeof d.chainNote === 'string' && d.chainNote.length > 5, `${want} 有 chainNote`);
  }
}

console.log('\n【8】几何常量与内容自洽');
{
  const L = CONST.layout;
  ok(L.bell.mouthR < L.mold.mouthR, '成钟口径小于范腔口径');
  ok(L.channel.y0 > L.channel.y1, '泥槽上口高、下口低');
  ok(L.channel.y1 > L.mold.basinTopY, '泥槽末端高于范顶浇口');
  ok(L.furnace.spoutY === L.channel.y0, '出铜嘴与泥槽上口等高');
  ok(L.mold.bodyH > 0.5 && L.bell.bodyH > 0.5, '范与钟的高度为米级');
  ok(L.soundRings.y > 0 && L.soundRings.y < L.bell.hangTopY, '声波环在钟体高度范围');
  ok(CONST.heat.overT < CONST.heat.burnRef, '过火起点低于烧损上限端点');
  ok(CONST.alloy.optTin > 0 && CONST.alloy.optTin < 1, '最佳锡比在 0–1 之间');
  ok(CONST.quality.warnAlloy > 0 && CONST.quality.warnAlloy < 1, '合金告警阈值合理');
  ok(CONST.mold.waxToCopper === 10, '油蜡一斤虚位、填铜十斤');
  ok(typeof CONST.visual.hoursPerSecond === 'number' && CONST.visual.hoursPerSecond > 0, '演示压缩常数合理');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
