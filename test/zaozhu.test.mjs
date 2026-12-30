/** 造竹纸仿真自检：node test/zaozhu.test.mjs */
import { ZaozhuSim } from '../src/artifacts/zaozhu/sim.js';
import {
  CONST, READOUTS, CHAIN, PASSAGE, PARTS, PARAM_DEFS, QUESTIONS, META,
} from '../src/artifacts/zaozhu/data.js';

let fails = 0;
const ok = (c, l, x = '') => { console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`); if (!c) fails++; };
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(4)} vs ${b.toFixed(4)})`);

const cookYieldAt = (days, lime = 1) => {
  const s = new ZaozhuSim({ cookDays: days, lime });
  return s.derive().cookYield;
};

console.log('\n【1】默认参数与数据契约');
{
  const s = new ZaozhuSim();
  const d = s.derive();
  console.log(`    成浆率 ${(d.pulpRate * 100).toFixed(1)}% | 克重 ${d.grammage.toFixed(1)} g/m² | 日产 ${d.sheetsPerDay.toFixed(0)} 张`);
  console.log(`    竹料 ${d.bambooPer1000.toFixed(1)} kg/千张 | 燃料 ${d.fuelPerDay.toFixed(1)} kg/日 | 瓶颈 ${d.bottleneck}`);
  for (const r of READOUTS) ok(Number.isFinite(d[r.id]), `读数 ${r.id} 有有限值`, String(d[r.id]));
  ok(d.pulpRate > 0.35 && d.pulpRate < 0.5, '默认成浆率合理', d.pulpRate.toFixed(4));
  near(d.grammage, 2 * CONST.sheet.massPerDipG / CONST.sheet.area, 1e-9, '每张克重 = 每张浆质量 / 纸幅面积');
  ok(d.statusLevel === 'ok', '默认状态正常', d.statusLevel);
  ok(d.bottleneck === 3, '默认瓶颈在抄纸', String(d.bottleneck));
  ok(CHAIN.length === 6 && CHAIN.includes('抄纸') && CHAIN.includes('焙干'), 'CHAIN 六环');
  ok(Array.isArray(PARTS) && PARTS.length === 9, 'PARTS 九项');
  ok(PARTS.every((p) => p.id && p.name && p.role), 'PARTS 字段齐全');
  ok(PASSAGE.length >= 5 && PASSAGE.every((p) => p.text && p.note && p.ev), 'PASSAGE 均带 note 与 ev');
  ok(PASSAGE.every((p) => ['A', 'B', 'C', 'D', 'E'].includes(p.ev)), 'PASSAGE 证据等级合法');
  ok(QUESTIONS.length >= 5 && QUESTIONS.every((q) => q.q && q.a && q.why), '思考题 ≥5 且带 a/why');
  ok(PARAM_DEFS.some((p) => p.toggle), '至少一个 toggle 开关');
  ok(META.image.src === 'assets/zaozhi-tiangong.png', 'META.image.src 正确');
  ok(/斩竹漂塘图/.test(META.image.caption), '插图 caption 正确');
  ok(/Making Paper\.gif/.test(META.image.credit), '插图 credit 标明 GIF 来源');
}

console.log('\n【2】成浆率随煮料时长非单调');
{
  const y4 = cookYieldAt(4), y8 = cookYieldAt(8), y16 = cookYieldAt(16);
  console.log(`    4 天 ${(y4 * 100).toFixed(1)}% | 8 天 ${(y8 * 100).toFixed(1)}% | 16 天 ${(y16 * 100).toFixed(1)}%`);
  ok(y8 > y4, '8 天得率高于 4 天', `${y8.toFixed(3)} > ${y4.toFixed(3)}`);
  ok(y8 > y16, '8 天得率高于 16 天', `${y8.toFixed(3)} > ${y16.toFixed(3)}`);
  near(y8, 1, 1e-12, '加石灰煮 8 天恰在峰值');
  near(cookYieldAt(8 / 2), Math.pow(0.5, 2) * Math.exp(1), 1e-12, '单峰曲线在 t/t_opt=0.5 的值');
  let best = { d: 0, y: 0 };
  for (let d = 2; d <= 16; d += 0.25) {
    const y = cookYieldAt(d);
    if (y > best.y) best = { d, y };
  }
  ok(Math.abs(best.d - 8) <= 0.5, '数值扫描峰值落在 8 天附近', `${best.d} 天`);
  ok(new ZaozhuSim({ cookDays: 4 }).derive().status === 'undercook', '4 天判为煮不够');
  ok(new ZaozhuSim({ cookDays: 16 }).derive().status === 'overcook', '16 天判为煮过头');
}

console.log('\n【3】石灰把最佳煮料时间由 12 天移到 8 天');
{
  const a = cookYieldAt(8, 1), b = cookYieldAt(8, 0), c = cookYieldAt(12, 0);
  console.log(`    加石灰 8 天 ${(a * 100).toFixed(1)}% | 不加 8 天 ${(b * 100).toFixed(1)}% | 不加 12 天 ${(c * 100).toFixed(1)}%`);
  ok(a > b, '同样 8 天，加石灰得率更高');
  ok(c > b, '不加石灰时 12 天优于 8 天');
  near(c, 1, 1e-12, '不加石灰的峰值在 12 天');
  ok(new ZaozhuSim({ lime: 0 }).derive().cookOptimumDays === 12, '不加石灰标注最佳 12 天');
  ok(new ZaozhuSim({ lime: 0 }).derive().bottleneck === 2, '不加石灰煮 8 天时瓶颈在煮料');
}

console.log('\n【4】厚薄：每张克重与日产量的权衡');
{
  const d1 = new ZaozhuSim({ dips: 1 }).derive();
  const d2 = new ZaozhuSim({ dips: 2 }).derive();
  const d4 = new ZaozhuSim({ dips: 4 }).derive();
  console.log(`    1 荡 ${d1.grammage.toFixed(1)} g/m² / ${d1.sheetsPerDay.toFixed(0)} 张`);
  console.log(`    2 荡 ${d2.grammage.toFixed(1)} g/m² / ${d2.sheetsPerDay.toFixed(0)} 张`);
  console.log(`    4 荡 ${d4.grammage.toFixed(1)} g/m² / ${d4.sheetsPerDay.toFixed(0)} 张`);
  ok(d1.grammage < d2.grammage && d2.grammage < d4.grammage, '荡数越多，每张越重');
  ok(d1.sheetsPerDay > d2.sheetsPerDay && d2.sheetsPerDay > d4.sheetsPerDay, '荡数越多，日产量越低');
  near(d4.grammage, 4 * CONST.sheet.massPerDipG / CONST.sheet.area, 1e-9, '4 荡克重线性叠加');
}

console.log('\n【5】质量守恒与单位换算');
{
  const s = new ZaozhuSim();
  const d = s.derive();
  near(d.pulpPerDay, s.p.feed * d.pulpRate, 1e-12, '日产干浆 = 日投竹料 × 成浆率');
  const pulpUsed = d.sheetsPerDay * d.sheetMassG / 1000;
  ok(pulpUsed <= d.pulpPerDay + 1e-9, '抄纸用浆不超过日产干浆', `${pulpUsed.toFixed(3)} ≤ ${d.pulpPerDay.toFixed(3)} kg`);
  near(d.bambooPer1000, s.p.feed * 1000 / d.sheetsPerDay, 1e-9, '竹料消耗 = 日投竹料 / 日产张数 × 1000');
  near(d.sheetMassG, d.grammage * CONST.sheet.area, 1e-9, '每张质量 = 克重 × 面积');
  near(d.tSheet, CONST.papermaking.baseSec + s.p.dips * CONST.papermaking.perDipSec, 1e-12, '抄纸节拍 = 基础 + 每荡附加');
  near(d.handCap, CONST.papermaking.workHours * 3600 / d.tSheet, 1e-9, '抄纸产能 = 工时 / 每张节拍');
  const sheetAll = d.sheetsPerDay * d.sheetMassG / 1000;
  console.log(`    日投 ${s.p.feed} kg 竹 → ${d.pulpPerDay.toFixed(1)} kg 浆 → 实际用 ${sheetAll.toFixed(1)} kg（${d.sheetsPerDay.toFixed(0)} 张 × ${d.sheetMassG} g）`);
  ok(Math.abs(sheetAll - d.pulpPerDay) < 3, '日产张数对应的浆量与日产浆量接近');
  near(d.fuelPerDay,
    s.p.feed * CONST.fuel.cookKgPerKgPerDay * s.p.cookDays + d.sheetsPerDay * CONST.fuel.dryKgPerSheet,
    1e-9, '日耗燃料 = 煮料燃料 + 焙干燃料');
}

console.log('\n【6】漂塘：浸泡不足成为瓶颈');
{
  const a = new ZaozhuSim({ soakDays: 30 }).derive();
  const b = new ZaozhuSim({ soakDays: 100 }).derive();
  console.log(`    30 天软化 ${(a.soakSoft * 100).toFixed(0)}% / 成浆 ${(a.pulpRate * 100).toFixed(1)}% / ${a.sheetsPerDay.toFixed(0)} 张`);
  ok(a.soakSoft < b.soakSoft, '浸泡越久越软');
  ok(a.pulpRate < b.pulpRate, '浸泡不足，成浆率下降');
  ok(a.sheetsPerDay < b.sheetsPerDay, '浸泡不足，日产量下降');
  ok(a.bottleneck === 1 && a.statusLevel === 'warn', '检出漂塘瓶颈并告警', `${a.bottleneck}/${a.statusLevel}`);
  near(a.soakSoft, 1 - Math.exp(-30 / CONST.soakTauDays), 1e-12, '软化度 = 1 − e^(−t/35)');
}

console.log('\n【7】停火：焙干产能为 0，整条链断在最后一段');
{
  const d = new ZaozhuSim({ fire: 0 }).derive();
  ok(d.sheetsPerDay === 0, '停火后日产为 0');
  ok(d.dryCap === 0, '焙干产能为 0');
  ok(d.bottleneck === 5, '瓶颈在焙干', String(d.bottleneck));
  ok(d.statusLevel === 'idle', '状态为 idle');
  ok(d.pulpRate > 0.3, '前面的成浆率仍然正常', d.pulpRate.toFixed(3));
  ok(d.fuelPerDay > 0, '煮料仍在耗燃料', d.fuelPerDay.toFixed(1));
}

console.log('\n【8】步进、预热与暂停');
{
  const s = new ZaozhuSim();
  const t0 = s.time;
  s.step(1);
  ok(s.time > t0, 'step 推进 time');
  ok(s.theta > 0 && s.omega > 0, 'step 推进 theta/omega', `θ=${s.theta.toFixed(2)} ω=${s.omega.toFixed(2)}`);
  near(s.time, 1, 1e-12, 'timeScale=1 时步进 1 秒');
  const th1 = s.theta;
  s.paused = true;
  s.step(2);
  near(s.theta, th1, 1e-12, '暂停后 theta 不动');
  s.paused = false;
  s.timeScale = 2;
  s.step(1);
  const n = new ZaozhuSim();
  n.spinUp(60);
  ok(n.sheetCount >= 5, '预热 60 秒后已抄出多张', String(n.sheetCount));
  ok(n.time >= 59.9, '预热推进时间', n.time.toFixed(2));
  ok(Array.isArray(s.drainImpacts()) && s.drainImpacts().length === 0, 'drainImpacts 返回空数组');
  ok(n.theta >= 0 && n.theta < Math.PI * 2, 'theta 保持在 [0, 2π)');
}

console.log('\n【9】几何与模型常量自洽');
{
  ok(CONST.drying.positions === CONST.layout.wallCols * CONST.layout.wallRows,
    '焙墙挂点数 = 6 列 × 4 行');
  near(CONST.sheet.area, CONST.sheet.width * CONST.sheet.height, 1e-9, '纸幅面积 = 宽 × 高');
  const wall = CONST.layout.wall;
  ok(CONST.layout.wallCols * CONST.sheet.width <= wall.w + 1e-9, '六列纸幅不超出焙墙宽');
  const topPaper = CONST.layout.wallPaperY0
    + (CONST.layout.wallRows - 1) * CONST.layout.wallPaperStepY
    + CONST.sheet.height / 2;
  ok(topPaper <= wall.h, '顶层纸幅不超出焙墙高', `${topPaper.toFixed(2)} ≤ ${wall.h}`);
  const sv = CONST.layout.screenVat;
  ok(CONST.sheet.width + 0.14 < sv.w && CONST.sheet.height + 0.14 < sv.d, '抄纸帘能放进抄纸槽');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
