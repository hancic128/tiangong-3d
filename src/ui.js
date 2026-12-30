/**
 * 界面层：参数、读数、部件卡、原文、插图、史料、思考题。
 */

const $ = (s) => document.querySelector(s);
const el = (tag, cls, html) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html != null) n.innerHTML = html;
  return n;
};

export function initUI({ sim, hooks, data }) {
  const {
    META, EVIDENCE, PASSAGE, PARTS, PARAM_DEFS, QUESTIONS, HISTORICAL, SOURCES,
  } = data;
  /* ---------------- 参数面板 ---------------- */

  const paramsBox = $('#params');
  const paramInputs = {};

  for (const def of PARAM_DEFS) {
    if (def.derived) continue;
    const wrap = el('div', 'param');
    const row = el('div', 'row');
    row.appendChild(el('label', null, def.name));
    const val = el('span', 'val');
    row.appendChild(val);
    wrap.appendChild(row);

    const input = document.createElement('input');
    input.type = 'range';
    input.min = def.min; input.max = def.max; input.step = def.step;
    input.value = sim.p[def.id];
    input.setAttribute('aria-label', def.name);
    wrap.appendChild(input);
    wrap.appendChild(el('div', 'hint', def.hint));

    const fmt = (v) => {
      const dec = def.step < 0.1 ? 2 : (def.step < 1 ? 1 : 0);
      return `${Number(v).toFixed(dec)}${def.unit ? ' ' + def.unit : ''}`;
    };
    val.textContent = fmt(sim.p[def.id]);

    input.addEventListener('input', () => {
      const v = def.discrete ? parseInt(input.value, 10) : parseFloat(input.value);
      sim.set(def.id, v);
      val.textContent = fmt(v);
      hooks.onParam(def.id, v);
    });

    paramInputs[def.id] = { input, val, fmt };
    paramsBox.appendChild(wrap);
  }

  /* ---------------- 读数 ---------------- */

  const RO = [
    { k: '流量', id: 'Q', u: 'L/s', dec: 0, hi: false },
    { k: '可用功率', id: 'P', u: 'kW', dec: 2 },
    { k: '水轮转速', id: 'rpm', u: '转/分', dec: 1, hi: true },
    { k: '舂击频率', id: 'fpm', u: '次/分', dec: 0, hi: true },
    { k: '单次冲击能', id: 'E', u: 'J', dec: 0 },
    { k: '杵抬起高度', id: 'h', u: 'm', dec: 3 },
    { k: '射流可给最大转矩', id: 'tauMax', u: 'N·m', dec: 0 },
    { k: '拨板所需峰值转矩', id: 'tauPeak', u: 'N·m', dec: 0 },
    { k: '接合占空比', id: 'duty', u: '%', dec: 0 },
    { k: '自由落体时间', id: 'fallT', u: 's', dec: 3 },
    { k: '理论日产', id: 'kgDay', u: 'kg', dec: 0 },
    { k: '较人力舂米', id: 'vsHuman', u: '倍', dec: 1 },
  ];
  const roBox = $('#readouts');
  const roEls = {};
  for (const r of RO) {
    const n = el('div', 'ro' + (r.hi ? ' hi' : ''));
    n.appendChild(el('div', 'k', r.k));
    const v = el('div', 'v', '—');
    n.appendChild(v);
    roBox.appendChild(n);
    roEls[r.id] = { v, dec: r.dec, u: r.u };
  }

  const statusBox = $('#status');

  /* ---------------- 传送链 ---------------- */

  const CHAIN = [
    ['溪流', 'Q'],
    ['闸板', 'gate'],
    ['引水槽', null],
    ['立式水轮', 'wheel'],
    ['碓轴', null],
    ['拨板', 'cam'],
    ['碓杆', null],
    ['石杵', null],
    ['石臼', null],
    ['米', null],
  ];
  const chainBox = $('#chain');
  const chainNodes = [];
  CHAIN.forEach(([name], i) => {
    if (i) chainBox.appendChild(el('span', 'arrow', '→'));
    const n = el('span', 'node', name);
    chainBox.appendChild(n);
    chainNodes.push(n);
  });
  const chainNote = $('#chainNote');

  /* ---------------- 部件卡 ---------------- */

  const tabPart = $('#tabPart');
  function showPart(id) {
    const p = PARTS.find((x) => x.id === id);
    if (!p) return;
    const ev = EVIDENCE[p.ev];
    tabPart.innerHTML = `
      <div class="partHead">
        <div class="grp">${p.group}</div>
        <h3>${p.name}</h3>
        <div class="alias">${p.alias}</div>
      </div>
      <div class="ev" style="color:${ev.color}"><b>${ev.key}</b> ${ev.label} · ${ev.short}</div>
      <div class="blk pull"><div class="lab">它在传力链里干什么</div><p>${p.role}</p></div>
      <div class="blk tech"><div class="lab">依据</div><p>${p.basis}</p></div>
      <div class="blk tech"><div class="lab">模型处理</div><p>${p.tech}</p></div>
      <div class="blk highlight"><div class="lab">一句话</div><p>${p.highlight}</p></div>
    `;
    switchTab('part');
  }

  /* ---------------- 原文 ---------------- */

  const tabText = $('#tabText');
  {
    const head = el('div', 'blk');
    head.innerHTML = `<div class="lab">卷中 · 粹精第四 · 攻稻</div>
      <p>底本：明崇祯十年（1637）涂绍煃刊本（涂本）。标点为今人整理，个别断句与版本文字可能有出入，已在相应处标注。</p>`;
    tabText.appendChild(head);
    for (const seg of PASSAGE) {
      const n = el('div', 'passage');
      n.dataset.id = seg.id;
      n.innerHTML = `<div class="sec">${seg.sec}</div><div class="tx">${seg.text}</div>
        <div class="nt">${seg.note}</div>`;
      n.addEventListener('click', () => {
        n.classList.toggle('active');
        hooks.onPassage(seg);
      });
      tabText.appendChild(n);
    }
  }

  /* ---------------- 插图 ---------------- */

  const tabPlate = $('#tabPlate');
  {
    const wrap = el('div');
    wrap.innerHTML = `
      <img class="plate" src="${META.image.src}" alt="《天工开物》水碓图：立式水轮下临水流，水平碓轴上装有拨板，左侧四副石臼排列。" />
      <p class="credit">${META.image.caption}　${META.image.credit}</p>
      <div class="blk tech" style="margin-top:16px">
        <div class="lab">读图提示</div>
        <p>右侧为立式大轮，下缘没入水中受冲；横贯全图的是碓轴，轴上每隔一段插出一块短横木（即拨板）；左下方一字排开的是四副石臼，每副上方有一根斜木杆。画工用的是木刻的写意笔法，透视并不严格——器物的真实尺度与受力关系，以本教具的复原模型为准。</p>
      </div>
      <div class="blk tech">
        <div class="lab">版权</div>
        <p>插图为公有领域之 1637 年原刊本木刻，数字化版本由书格（shuge.org）发布，授权 CC BY 4.0。本项目已按要求署名。</p>
      </div>
    `;
    tabPlate.appendChild(wrap);
  }

  /* ---------------- 史料 ---------------- */

  const tabHist = $('#tabHist');
  {
    const t = el('table', 'hist');
    t.innerHTML = '<tbody>' + HISTORICAL.map((h) => {
      const ev = EVIDENCE[h.ev];
      return `<tr>
        <td><span style="color:${ev.color};font-size:10px">[${ev.key}]</span> ${h.label}
        <div class="s">${h.source}</div></td>
        <td class="v">${h.value}</td></tr>`;
    }).join('') + '</tbody>';
    tabHist.appendChild(el('div', 'blk', '<div class="lab">实绩对照</div>'));
    tabHist.appendChild(t);
    tabHist.appendChild(el('div', 'blk tech', `<div class="lab">怎么读这组数</div>
      <p>《天工开物》说水碓「省人力十倍」，而地方志所记的日产量却只有二三十公斤。
      两组数字并不矛盾：宋应星比较的是<b>人力</b>与<b>水力</b>的替代关系，
      地方志记的则是从砻谷到筛糠的整条人工作业链。真正的瓶颈往往不在舂击那一下，而在
      砻—扇—筛—回砻之间人的往返。</p>`));
    const list = el('ul', 'srclist');
    list.innerHTML = SOURCES.map((s) => `<li><b>${s.cite}</b><br>${s.note}${
      s.url ? ` <a href="${s.url}" target="_blank" rel="noopener">来源</a>` : ''}</li>`).join('');
    tabHist.appendChild(el('div', 'blk', '<div class="lab">引用文献</div>'));
    tabHist.appendChild(list);
  }

  /* ---------------- 思考题 ---------------- */

  const tabQuiz = $('#tabQuiz');
  {
    tabQuiz.appendChild(el('div', 'blk note', '先自己预测，再点开答案对照。题目都可以在本教具里当场验证。'));
    for (const q of QUESTIONS) {
      const n = el('div', 'quiz');
      n.innerHTML = `<div class="q">${q.q}</div>
        <button class="btn">显示答案</button>
        <div class="a"><div class="k">答：${q.a}</div><div class="w">${q.why}</div></div>`;
      const btn = n.querySelector('.btn');
      btn.addEventListener('click', () => {
        const open = n.classList.toggle('open');
        btn.textContent = open ? '收起答案' : '显示答案';
      });
      tabQuiz.appendChild(n);
    }
  }

  /* ---------------- 标签页 ---------------- */

  const tabBtns = [...document.querySelectorAll('.tab')];
  const tabBodies = {
    part: tabPart, text: tabText, plate: tabPlate, hist: tabHist, quiz: tabQuiz,
  };
  function switchTab(name) {
    for (const b of tabBtns) b.classList.toggle('active', b.dataset.tab === name);
    for (const [k, b] of Object.entries(tabBodies)) b.classList.toggle('hidden', k !== name);
  }
  tabBtns.forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));

  /* ---------------- 每帧刷新 ---------------- */

  let lastStatus = '';
  function update(d) {
    const set = (id, val) => {
      const e = roEls[id];
      e.v.innerHTML = `${Number(val).toFixed(e.dec)}<small>${e.u}</small>`;
    };
    set('Q', d.Q * 1000);
    set('P', d.P / 1000);
    set('rpm', d.rpm);
    set('fpm', d.fImpact * 60);
    set('E', d.Wlift);
    set('h', d.hHead);
    set('tauMax', d.tauMax);
    set('tauPeak', d.tauPeak);
    set('duty', d.duty * 100);
    set('fallT', d.fallT);
    set('kgDay', d.kgPerDay);
    // 人力舂米：约 1 杵 / 3 秒 = 20 次/分
    const human = 20;
    const fpm = d.fImpact * 60;
    set('vsHuman', fpm / human);

    // 状态
    let txt, cls = '';
    if (d.status === 'dry') { txt = '闸门关闭：无水，水轮停转。'; cls = 'idle'; }
    else if (d.status === 'jam') {
      txt = `推不动：射流最多给出 ${d.tauMax.toFixed(0)} N·m，而拨板压杵需要 ${d.tauPeak.toFixed(0)} N·m。` +
            '宋应星的办法是「值流水少而地窄者，或两三臼」——减少臼数。';
      cls = 'warn';
    } else if (d.status === 'creep') {
      txt = `吃力：射流只勉强够用，转速 ${d.rpm.toFixed(2)} 转/分。减小碓数或加大水头可解。`;
      cls = 'warn';
    } else {
      txt = `运转正常。负载占空比 ${(d.duty * 100).toFixed(0)}%，每转舂击 ${d.nCams} 次。`;
    }
    if (txt !== lastStatus) {
      statusBox.className = 'status ' + cls;
      statusBox.innerHTML = txt;
      lastStatus = txt;
    }

    // 传送链：点亮瓶颈环节
    const lit = d.status === 'jam' ? 5 : (d.status === 'creep' ? 4 : (d.status === 'dry' ? 1 : -1));
    chainNodes.forEach((n, i) => {
      n.classList.toggle('dim', lit >= 0 && i !== lit);
      if (lit >= 0 && i === lit) n.style.color = 'var(--vermilion)';
      else n.style.color = '';
    });
    chainNote.innerHTML = d.status === 'jam'
      ? '瓶颈在<b>拨板压杵</b>这一环：不是水不够多，而是一次要抬起的重量太大。'
      : '水的能量 → 轮的转动 → 拨板的凸轮 → 杠杆 → 石杵的重量 → 谷壳的破裂。';
  }

  /* ---------------- 外部接口 ---------------- */

  function syncParams() {
    for (const [id, o] of Object.entries(paramInputs)) {
      o.input.value = sim.p[id];
      o.val.textContent = o.fmt(sim.p[id]);
    }
  }

  return { update, showPart, switchTab, syncParams };
}
