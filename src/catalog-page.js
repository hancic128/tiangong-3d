/**
 * 目录页：分类筛选 + 预览卡片。
 * 不带 ?a= 参数时显示目录；带 ?a=<id> 时跳转到对应器物页（兼容旧链接）。
 */
import { CATEGORIES, CATALOG } from './catalog.js';

const params = new URLSearchParams(location.search);
const wanted = params.get('a');
if (wanted) {
  location.replace(`viewer.html?a=${encodeURIComponent(wanted)}`);
}

const grid = document.getElementById('grid');
const filters = document.getElementById('filters');
let active = 'all';

function countBy(catId) {
  return catId === 'all' ? CATALOG.length : CATALOG.filter((c) => c.category === catId).length;
}

function renderFilters() {
  filters.innerHTML = '';
  const items = CATEGORIES
    .map((c) => ({ ...c, count: countBy(c.id) }))
    .filter((c) => c.id === 'all' || c.count > 0);
  for (const cat of items) {
    const b = document.createElement('button');
    b.className = 'fbtn' + (cat.id === active ? ' active' : '');
    b.type = 'button';
    b.innerHTML = `${cat.label}<span class="cnt">${cat.count}</span>`;
    b.addEventListener('click', () => { active = cat.id; renderFilters(); renderGrid(); });
    filters.appendChild(b);
  }
}

function card(c) {
  const ready = c.status === 'ready';
  const el = document.createElement(ready ? 'a' : 'div');
  el.className = 'card ' + (ready ? 'ready' : 'planned');
  if (ready) el.href = `viewer.html?a=${encodeURIComponent(c.id)}`;
  const thumb = ready && c.preview
    ? `<img src="${c.preview}" alt="${c.title} 预览" loading="lazy" />`
    : `<div class="ph"><span class="ph-char">${c.title.slice(0, 1)}</span><span class="ph-ch">${c.chapter}</span></div>`;
  el.innerHTML = `
    <div class="thumb">
      ${thumb}
      <span class="badge">${ready ? '已上线' : '规划中'}</span>
    </div>
    <div class="body">
      <div class="chapter">${c.chapter}</div>
      <h3>${c.title}</h3>
      <p>${c.desc}</p>
      ${ready ? '<span class="go">进入 3D 教具 →</span>' : ''}
    </div>`;
  return el;
}

function renderGrid() {
  grid.innerHTML = '';
  const list = CATALOG.filter((c) => active === 'all' || c.category === active)
    .sort((a, b) => (a.status === b.status ? 0 : a.status === 'ready' ? -1 : 1));
  for (const c of list) grid.appendChild(card(c));
}

document.getElementById('nReady').textContent = CATALOG.filter((c) => c.status === 'ready').length;
document.getElementById('nPlanned').textContent = CATALOG.filter((c) => c.status === 'planned').length;

renderFilters();
renderGrid();
