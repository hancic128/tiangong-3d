/** 《观象》缺卷自检：node test/guanxiang.test.mjs */
import {
  GuanxiangSim,
  DEG, TAU,
  precessionAngleRad, precessionSince1637Rad, precessionSince1637Deg, precessionPeriodYears,
  equatorialToEcliptic, eclipticToEquatorial, precessStar, precessStarDeg,
  equatorialUnitVector, localSiderealTimeRad, altAz, equatorialBasis, horizonUnitVector,
} from '../src/artifacts/guanxiang/sim.js';
import {
  CONST, STARS, MANSIONS, PARAM_DEFS, READOUTS, CHAIN, QUESTIONS,
  PASSAGE, SOURCES, META,
} from '../src/artifacts/guanxiang/data.js';

let fails = 0;
const ok = (c, l, x = '') => {
  console.log(`  ${c ? '✓' : '✗'} ${l}${x ? '  ' + x : ''}`);
  if (!c) fails++;
};
const near = (a, b, tol, l) => ok(Math.abs(a - b) <= tol, l, `(${a.toFixed(6)} vs ${b.toFixed(6)})`);
const finite = (v) => typeof v === 'number' && Number.isFinite(v);

/* ===================== 0. 数据与史料 ===================== */

console.log('\n【0】史料、数据与契约');
{
  const quote = '《观象》、《乐律》二卷，其道太精，自揣非吾事，故临梓删去。';
  ok(PASSAGE.some((p) => p.text.includes(quote)), 'PASSAGE 含《自序》删卷原句');
  ok(PASSAGE.every((p) => p.ev === 'A'), '原文段落均为 A 级');
  ok(META.image.src === '' && META.image.caption === '', '原刊本无图：src/caption 为空');
  ok(META.image.note.includes('临梓删去') && META.image.note.includes('现代星图'), 'META.image.note 说明缺卷与复原示意');
  ok(SOURCES.some((s) => decodeURIComponent(s.url).includes('自序')), 'SOURCES 含维基文库《自序》');
  ok(SOURCES.some((s) => s.url.includes('Axial_precession')), 'SOURCES 含岁差来源');

  ok(STARS.length === 57, '星表 57 颗', String(STARS.length));
  ok(MANSIONS.length === 28, '二十八宿 28 颗距星', String(MANSIONS.length));
  const ids = new Set(STARS.map((s) => s.id));
  ok(ids.size === STARS.length, '恒星 id 唯一');
  ok(new Set(MANSIONS.map((m) => m.n)).size === 28, '宿次 1–28 唯一');
  ok(MANSIONS[0].starId === 'spica' && MANSIONS[4].starId === 'xin'
    && MANSIONS[19].starId === 'zi' && MANSIONS[20].starId === 'shen'
    && MANSIONS[14].starId === 'kui', '明制距星：角/心/觜/参/奎对得上');
  ok(STARS.every((s) => finite(s.ra) && finite(s.dec) && finite(s.mag)
    && s.ra >= 0 && s.ra < 360 && s.dec >= -90 && s.dec <= 90), 'J2000 赤经赤纬范围合法');
  near(STARS.find((s) => s.id === 'sirius').ra, 101.28715, 0.001, '天狼星 J2000 赤经');
  near(STARS.find((s) => s.id === 'sirius').dec, -16.71612, 0.001, '天狼星 J2000 赤纬');
  near(STARS.find((s) => s.id === 'polaris').dec, 89.26411, 0.001, '勾陈一 J2000 赤纬');
  near(STARS.find((s) => s.id === 'vega').dec, 38.78369, 0.001, '织女星 J2000 赤纬');

  ok(PARAM_DEFS.some((p) => p.id === 'year' && p.min === 1000 && p.max === 2500), '年份滑块 1000–2500');
  ok(PARAM_DEFS.some((p) => p.id === 'lat' && p.def === 28.7), '默认纬度 28.7°N');
  ok(PARAM_DEFS.some((p) => p.id === 'hour' && p.def === 20), '默认地方时 20 时');
  ok(PARAM_DEFS.some((p) => p.id === 'names' && p.toggle), '恒星名开关');
  ok(PARAM_DEFS.some((p) => p.id === 'mansions' && p.toggle), '二十八宿开关');
  ok(QUESTIONS.length >= 5 && QUESTIONS.every((q) => q.q && q.a && q.why), `思考题 ${QUESTIONS.length} 道，均含 a/why`);
  ok(CHAIN.length === 5, 'CHAIN 五环');
  ok(READOUTS.every((r) => r.id && r.label), 'READOUTS 定义完整');
}

/* ===================== 1. 岁差公式 ===================== */

console.log('\n【1】岁差公式与周期');
{
  near(precessionAngleRad(2000), 0, 1e-15, 'J2000 旋转角为 0');
  const deg500 = precessionAngleRad(2500) / DEG;
  near(deg500, 50.29 * 500 / 3600, 1e-9, '2500 年相对 J2000 = 50.29″×500');
  near(precessionSince1637Deg(1637), 0, 1e-15, '相对 1637 年：1637 时为 0');
  near(precessionSince1637Deg(2500), 50.29 * 863 / 3600, 1e-9, '相对 1637 年：2500 时为 12.0556°');
  near(precessionSince1637Deg(1000), 50.29 * (1000 - 1637) / 3600, 1e-9, '相对 1637 年：1000 年为 −8.90°');
  near(precessionPeriodYears(), 360 * 3600 / 50.29, 1e-9, '周期 = 360×3600/速率');
  near(precessionPeriodYears(), 25770.5, 2.0, '由速率反推周期约 25,770 年（文献取 25,772）');
  ok(CONST.precession.periodYears === 25772, 'CONST 周期常数 25,772 年');
  near(precessionAngleRad(2000 + 25772), TAU, 0.001, '过一周期回到原方向（±0.06°）');
  near(precessionSince1637Rad(1637 + 25772), TAU, 0.001, '相对 1637 过一周期');
}

console.log('\n【2】岁差保持黄纬、改变黄经');
{
  const eps = CONST.precession.obliquityDeg * DEG;
  ok(eps > 23.43 * DEG && eps < 23.45 * DEG, '黄赤交角约 23.44°');
  for (const id of ['sirius', 'vega', 'polaris', 'spica']) {
    const s = STARS.find((x) => x.id === id);
    const ecl0 = equatorialToEcliptic(s.ra * DEG, s.dec * DEG);
    const angle = 0.31;
    const p = precessStar(s.ra * DEG, s.dec * DEG, angle);
    const ecl1 = equatorialToEcliptic(p.ra, p.dec);
    near(ecl1.lat, ecl0.lat, 1e-12, `${id} 岁差后黄纬不变`);
    const dLon = ((ecl1.lon - ecl0.lon - angle + Math.PI) % TAU + TAU) % TAU - Math.PI;
    near(dLon, 0, 1e-10, `${id} 黄经增加 angle`);
  }
  const back = precessStar(1.0, 0.2, TAU);
  near(back.ra, 1.0, 1e-12, '旋转 2π 回到原赤经');
  near(back.dec, 0.2, 1e-12, '旋转 2π 回到原赤纬');
  near(eclipticToEquatorial(equatorialToEcliptic(1.0, 0.2).lon, equatorialToEcliptic(1.0, 0.2).lat).ra,
    1.0, 1e-12, '赤道↔黄道可逆（赤经）');
}

console.log('\n【3】岁差方向与北极星');
{
  const s = STARS.find((x) => x.id === 'sirius');
  const p2000 = precessStarDeg(s.ra, s.dec, 2000);
  const p2500 = precessStarDeg(s.ra, s.dec, 2500);
  const p1000 = precessStarDeg(s.ra, s.dec, 1000);
  near(p2000.ra, s.ra, 1e-9, '2000 年星表就是 J2000');
  ok(p2500.ra > p2000.ra, '2500 年赤经增大（岁差东移）', `${p2000.ra.toFixed(3)} → ${p2500.ra.toFixed(3)}`);
  ok(p1000.ra < p2000.ra, '1000 年赤经减小', `${p1000.ra.toFixed(3)} → ${p2000.ra.toFixed(3)}`);

  const pol = STARS.find((x) => x.id === 'polaris');
  const d1000 = precessStarDeg(pol.ra, pol.dec, 1000).dec;
  const d2000 = precessStarDeg(pol.ra, pol.dec, 2000).dec;
  const d2500 = precessStarDeg(pol.ra, pol.dec, 2500).dec;
  near(d1000, 83.82, 0.2, '1000 年勾陈一赤纬约 83.8°（距天极约 6.2°）');
  near(d2000, 89.264, 0.2, '2000 年勾陈一赤纬约 89.3°（距天极约 0.7°）');
  near(d2500, 87.73, 0.2, '2500 年勾陈一赤纬约 87.7°（距天极约 2.3°）');
  ok(d2000 > d1000 && d2000 > d2500, '勾陈一在 2000 年前后已接近最靠近北天极（约 2100 年）');
}

/* ===================== 2. 坐标换算 ===================== */

console.log('\n【4】地方恒星时与地平坐标');
{
  near(localSiderealTimeRad(12), 0, 1e-12, '春分日 12 时 → LST 0');
  near(localSiderealTimeRad(20), 120 * DEG, 1e-12, '20 时 → LST 120°');
  near(localSiderealTimeRad(0), 180 * DEG, 1e-12, '0 时 → LST 180°');
  near(localSiderealTimeRad(24), localSiderealTimeRad(0), 1e-12, '24 时与 0 时相同');

  const phi = 28.7 * DEG;
  const ra = 120 * DEG;
  // 上中天：H=0，高度 = 90 − |φ − δ|
  const south = altAz(ra, 20 * DEG, phi, ra);      // δ < φ：南中天
  near(south.alt / DEG, 90 - (28.7 - 20), 1e-9, '上中天高度 90−|φ−δ|（δ<φ）');
  near(south.az / DEG, 180, 1e-9, 'δ<φ 时方位正南');
  const north = altAz(ra, 40 * DEG, phi, ra);      // δ > φ：北中天
  near(north.alt / DEG, 90 - (40 - 28.7), 1e-9, '上中天高度 90−|φ−δ|（δ>φ）');
  near(north.az / DEG, 0, 1e-9, 'δ>φ 时方位正北');

  // 正东地平
  const east = altAz(0, 0, 0, 270 * DEG);
  near(east.alt / DEG, 0, 1e-9, '赤道上的星在正东升起时高度 0');
  near(east.az / DEG, 90, 1e-9, '正东方位 90°');
  // 地平线下
  const below = altAz(ra, 0, phi, ra + 180 * DEG);
  ok(below.alt < 0, '下中天在地平线下', `${(below.alt / DEG).toFixed(2)}°`);

  // 赤道框架与地平坐标必须给出同一个场景方向
  const B = equatorialBasis(phi, localSiderealTimeRad(20));
  const det = B.x[0] * (B.y[1] * B.z[2] - B.z[1] * B.y[2])
    - B.y[0] * (B.x[1] * B.z[2] - B.z[1] * B.x[2])
    + B.z[0] * (B.x[1] * B.y[2] - B.y[1] * B.x[2]);
  near(det, 1, 1e-12, 'equatorialBasis 是纯旋转（行列式 +1）');
  for (const id of ['sirius', 'vega', 'polaris', 'canopus']) {
    const s = STARS.find((x) => x.id === id);
    const aa = altAz(s.ra * DEG, s.dec * DEG, phi, localSiderealTimeRad(20));
    const v = equatorialUnitVector(s.ra * DEG, s.dec * DEG);
    const local = [
      B.x[0] * v[0] + B.y[0] * v[1] + B.z[0] * v[2],
      B.x[1] * v[0] + B.y[1] * v[1] + B.z[1] * v[2],
      B.x[2] * v[0] + B.y[2] * v[1] + B.z[2] * v[2],
    ];
    const dir = horizonUnitVector(aa.alt, aa.az);
    near(Math.hypot(local[0] - dir[0], local[1] - dir[1], local[2] - dir[2]), 0, 1e-12,
      `${id} 赤道框架 ↔ 地平坐标一致`);
  }
  // 北天极在场景中的高度 = 纬度，方位正北（z 为负）
  const ncp = [B.y[0], B.y[1], B.y[2]];
  near(ncp[1], Math.sin(phi), 1e-12, '北天极高度 = sinφ');
  near(ncp[2], -Math.cos(phi), 1e-12, '北天极在正北（场景 −Z）');
}

/* ===================== 3. 仿真读数 ===================== */

console.log('\n【5】默认工况（1637 / 28.7°N / 20 时）');
{
  const s = new GuanxiangSim();
  const d = s.derive();
  console.log(`    年 ${d.year} | 岁差 ${d.precession.toFixed(2)}° | LST ${d.lst.toFixed(2)} h | 北天极 ${d.poleAlt.toFixed(1)}°`);
  console.log(`    天狼 ${d.targetAlt.toFixed(2)}° / 方位 ${d.targetAz.toFixed(1)}° | 勾陈一 ${d.polarisAlt.toFixed(2)}°（距天极 ${d.polarisOff.toFixed(2)}°）`);
  console.log(`    可见 ${d.visible} 颗 / 距星 ${d.mansions} 宿 | 状态 ${d.statusLevel}`);
  ok(d.status === 'ok' && d.statusLevel === 'ok' && d.bottleneck === -1, '默认状态 ok');
  near(d.year, 1637, 1e-12, '默认年份 1637');
  near(d.precession, 0, 1e-12, '默认岁差读数 0');
  near(d.lst, 8, 1e-9, '默认 LST 8h');
  near(d.poleAlt, 28.7, 1e-12, '北天极高度 = 纬度');
  near(d.targetAlt, 39.819, 0.02, '默认天狼星高度约 39.8°');
  near(d.targetAz, 208.9, 0.2, '默认天狼星方位约 208.9°');
  near(d.polarisAlt, 27.636, 0.02, '默认勾陈一高度约 27.6°');
  near(d.polarisOff, 2.650, 0.02, '默认勾陈一距天极约 2.65°');
  near(d.targetDelta, 0, 1e-12, '默认年高度差 0');
  ok(d.visible === 37 && d.mansions === 14, '默认可见 37 颗 / 14 宿', `${d.visible}/${d.mansions}`);
  ok(d.stars.length === STARS.length, 'derive 返回全部恒星');
  for (const r of READOUTS) ok(finite(d[r.id]), `READOUTS ${r.id} 有值`);
  ok(d.statusText.length > 0 && d.chainNote.length > 0, 'statusText / chainNote 非空');
  ok(s.drainImpacts().length === 0, 'drainImpacts 返回空数组');
  ok(Array.isArray(s.drainImpacts()), 'drainImpacts 是数组');
}

console.log('\n【6】年份：岁差与同刻高度差');
{
  const base = new GuanxiangSim({ year: 1637 }).derive();
  const y2500 = new GuanxiangSim({ year: 2500 }).derive();
  const y1000 = new GuanxiangSim({ year: 1000 }).derive();
  near(y2500.precession, 12.0556, 0.001, '2500 年岁差 12.06°');
  near(y1000.precession, -8.8985, 0.001, '1000 年岁差 −8.90°');
  ok(y2500.targetAlt > base.targetAlt, '2500 年天狼星更高', `${base.targetAlt.toFixed(2)} → ${y2500.targetAlt.toFixed(2)}`);
  ok(y1000.targetAlt < base.targetAlt, '1000 年天狼星更低', `${base.targetAlt.toFixed(2)} → ${y1000.targetAlt.toFixed(2)}`);
  near(y2500.targetDelta, y2500.targetAlt - base.targetAlt, 1e-9, 'targetDelta = 当年高度 − 1637 年高度');
  near(y2500.targetDelta, 2.37, 0.05, '2500 年高度差约 +2.37°');
  near(y1000.targetDelta, -3.20, 0.05, '1000 年高度差约 −3.20°');
  ok(y2500.statusLevel === 'warn' && y2500.bottleneck === 4, '岁差 > 8° 时提示瓶颈在岁差');
  ok(y1000.statusLevel === 'warn' && y1000.bottleneck === 4, '1000 年岁差 > 8° 也提示');
}

console.log('\n【7】地方时：天狼星落下');
{
  const d20 = new GuanxiangSim({ hour: 20 }).derive();
  const d8 = new GuanxiangSim({ hour: 8 }).derive();
  ok(d20.targetAlt > 0, '20 时天狼星在地平线上');
  ok(d8.targetAlt < 0, '8 时天狼星在地平线下', `${d8.targetAlt.toFixed(1)}°`);
  ok(d8.status === 'below' && d8.statusLevel === 'idle' && d8.bottleneck === 3, '目标落下时状态 idle / 瓶颈在星官');
  ok(d8.statusText.includes('地平线下'), '状态文案说明地平线下');
}

console.log('\n【8】纬度：地平线切法');
{
  const eq = new GuanxiangSim({ lat: 0 }).derive();
  near(eq.poleAlt, 0, 1e-12, '赤道：北天极高度 0');
  ok(Math.abs(eq.polarisAlt) < 3.5, '赤道：勾陈一在 0° 附近（距天极约 2.6°）', `${eq.polarisAlt.toFixed(2)}°`);
  const south = new GuanxiangSim({ lat: -33.9 }).derive();
  near(south.poleAlt, -33.9, 1e-12, '南纬 33.9°：北天极高度 −33.9°');
  ok(south.polarisAlt < 0, '南半球：勾陈一在地平线下', `${south.polarisAlt.toFixed(1)}°`);

  // 勾陈一在奉新永远不落：一天 24 小时高度都 > 0
  const s = new GuanxiangSim({ year: 1637 });
  let minAlt = 999;
  for (let h = 0; h <= 24; h += 0.5) {
    s.set('hour', h);
    const alt = s.derive().polarisAlt;
    if (alt < minAlt) minAlt = alt;
  }
  ok(minAlt > 0, '28.7°N：勾陈一终年不落', `最低 ${minAlt.toFixed(2)}°`);

  // 老人星在 75°N 永远不升
  const north = new GuanxiangSim({ lat: 75 });
  let maxAlt = -999;
  for (let h = 0; h <= 24; h += 1) {
    north.set('hour', h);
    const can = north.derive().stars.find((x) => x.id === 'canopus').alt;
    if (can > maxAlt) maxAlt = can;
  }
  ok(maxAlt < 0, '75°N：老人星永不升起', `最高 ${maxAlt.toFixed(2)}°`);
}

console.log('\n【9】读数自洽与状态字段');
{
  const s = new GuanxiangSim();
  s.set('year', 2000);
  s.set('lat', 12.5);
  s.set('hour', 3.25);
  const d = s.derive();
  const target = d.stars.find((x) => x.id === 'sirius');
  near(d.targetAlt, target.alt, 1e-12, 'targetAlt = stars[sirius].alt');
  near(d.targetAz, target.az, 1e-12, 'targetAz = stars[sirius].az');
  near(d.polarisOff, 90 - d.stars.find((x) => x.id === 'polaris').dec, 1e-12, 'polarisOff = 90 − δ');
  near(d.visible, d.stars.filter((x) => x.visible).length, 0, 'visible 计数一致');
  near(d.mansions, d.stars.filter((x) => x.visible && x.mansion).length, 0, 'mansions 计数一致');
  near(d.precession, precessionSince1637Deg(2000), 1e-12, 'precession 读数 = 相对 1637 的公式');
  near(d.rate, CONST.precession.rateArcsecPerYear, 1e-12, 'rate 读数 = 50.29″/年');
  ok(['ok', 'warn', 'idle'].includes(d.statusLevel), 'statusLevel 合法');
  ok(d.bottleneck === -1 || (d.bottleneck >= 0 && d.bottleneck < CHAIN.length), 'bottleneck 合法或 −1');
  ok(d.statusText.length > 0 && d.chainNote.length > 0, '状态文案非空');

  // step / spinUp 保留接口
  const t0 = s.time;
  s.step(1);
  ok(s.time > t0, 'step 推进 time');
  const t1 = s.time;
  s.spinUp(5);
  ok(s.time > t1, 'spinUp 推进 time');
  ok(finite(s.theta) && finite(s.omega), 'theta / omega 保持');
  s.timeScale = 0.5; s.paused = true;
  const t2 = s.time;
  s.step(2);
  near(s.time, t2, 1e-12, 'paused 时不推进');
}

console.log(fails === 0 ? '\n全部通过 ✓\n' : `\n${fails} 项未通过 ✗\n`);
process.exit(fails === 0 ? 0 : 1);
