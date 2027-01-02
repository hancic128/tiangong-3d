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

    if (def.toggle) {
      const lab = document.createElement('label');
      lab.className = 'sw switch';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = !!sim.p[def.id];
      const track = document.createElement('span');
      track.className = 'track';
      track.setAttribute('aria-hidden', 'true');
      const txt = document.createElement('span');
      txt.className = 'swText';
      txt.textContent = def.onLabel || def.name;
      lab.appendChild(cb); lab.appendChild(track); lab.appendChild(txt);
      wrap.appendChild(lab);
      cb.addEventListener('change', () => {
        sim.set(def.id, cb.checked ? 1 : 0);
        hooks.onParam(def.id, cb.checked ? 1 : 0);
      });
      val.textContent = cb.checked ? (def.onLabel || '开') : (def.offLabel || '关');
      cb.addEventListener('change', () => {
        val.textContent = cb.checked ? (def.onLabel || '开') : (def.offLabel || '关');
      });
      paramInputs[def.id] = { input: cb, val, fmt: () => (cb.checked ? '开' : '关') };
      paramsBox.appendChild(wrap);
      continue;
    }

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

  const RO = data.READOUTS || [];
  const roBox = $('#readouts');
  const roEls = {};
  for (const r of RO) {
    const n = el('div', 'ro' + (r.hi ? ' hi' : ''));
    n.appendChild(el('div', 'k', r.label));
    const v = el('div', 'v', '—');
    n.appendChild(v);
    roBox.appendChild(n);
    roEls[r.id] = { v, dec: r.dec ?? 0, unit: r.unit ?? '', scale: r.scale ?? 1 };
  }

  const statusBox = $('#status');

  /* ---------------- 传送链 ---------------- */

  const CHAIN = data.CHAIN || [];
  const chainBox = $('#chain');
  const chainNodes = [];
  CHAIN.forEach((name, i) => {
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
    head.innerHTML = `<div class="lab">${META.chapter}</div>
      <p>底本：${META.edition}。标点为今人整理，个别断句与版本文字可能有出入，已在相应处标注。</p>`;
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
    const img = META.image || {};
    const hasImg = !!img.src;
    wrap.innerHTML = `
      ${hasImg ? `<img class="plate" src="${img.src}" alt="${img.alt || img.caption || ''}" />`
        : `<div class="blk tech"><div class="lab">${img.heading || '插图说明'}</div><p>${img.note || '原刊本无此图。'}</p></div>`}
      ${hasImg ? `<p class="credit">${img.caption || ''}　${img.credit || ''}</p>
      <div class="blk tech" style="margin-top:16px">
        <div class="lab">读图提示</div>
        <p>${img.note || ''}</p>
      </div>
      <div class="blk tech">
        <div class="lab">版权</div>
        <p>插图为公有领域之 1637 年原刊本木刻，数字化版本来源见上方署名。本项目已按要求署名。</p>
      </div>` : ''}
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
    if (data.HISTORICAL_NOTE) {
      tabHist.appendChild(el('div', 'blk tech',
        `<div class="lab">怎么读这组数</div><p>${data.HISTORICAL_NOTE}</p>`));
    }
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

  let lastStatus = '', lastNote = '';
  function update(d) {
    for (const [id, e] of Object.entries(roEls)) {
      const raw = d[id];
      const val = (raw == null) ? NaN : raw * e.scale;
      e.v.innerHTML = `${Number.isFinite(val) ? val.toFixed(e.dec) : '—'}<small>${e.unit}</small>`;
    }

    // 状态提示（文案由器物自己提供）
    const txt = d.statusText || '';
    const cls = d.statusLevel || 'idle';
    if (txt !== lastStatus) {
      statusBox.className = 'status ' + cls;
      statusBox.innerHTML = txt;
      lastStatus = txt;
    }

    // 传送链：点亮瓶颈环节
    const lit = d.bottleneck ?? -1;
    chainNodes.forEach((n, i) => {
      n.classList.toggle('dim', lit >= 0 && i !== lit);
      if (lit >= 0 && i === lit) n.style.color = 'var(--vermilion)';
      else n.style.color = '';
    });
    const note = d.chainNote || '';
    if (note !== lastNote) { chainNote.innerHTML = note; lastNote = note; }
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
