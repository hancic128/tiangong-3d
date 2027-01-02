/**
 * 自定义控件：下拉选择器、开关、滑块填充。
 *
 * 为什么不用原生控件：
 *   - 原生 <select> 在深色底上是系统浅色面板，与全站配色割裂，macOS / Windows / Linux 三家长得都不一样；
 *   - 原生 checkbox 的外观同样由系统决定（accent-color 只能改颜色，改不了形状）；
 *   - 原生 range 的轨道填充无法与主题同步。
 * 所以这三样都自己画，但保留原生 input 作为无障碍载体（键盘、读屏、表单语义都还在）。
 */

/* ---------------- 下拉选择器 ---------------- */

/**
 * @param {HTMLElement} root 容器，内含 [data-dd-btn] 与 [data-dd-menu]
 * @param {{ value?: string, onChange?: (value: string) => void }} opts
 */
export function initDropdown(root, opts = {}) {
  const btn = root.querySelector('[data-dd-btn]');
  const menu = root.querySelector('[data-dd-menu]');
  const labelEl = btn.querySelector('.ddLabel');
  const options = [...menu.querySelectorAll('[role="option"]')];
  const { onChange } = opts;

  let open = false;
  let active = 0;

  function paint() {
    options.forEach((o, i) => {
      const on = o.dataset.value === String(current);
      o.setAttribute('aria-selected', on ? 'true' : 'false');
      o.classList.toggle('sel', on);
      o.classList.toggle('cursor', i === active);
      if (on) active = i;
    });
    const sel = options.find((o) => o.dataset.value === String(current));
    if (sel && labelEl) labelEl.textContent = sel.textContent.trim();
  }

  let current = opts.value
    ?? options.find((o) => o.getAttribute('aria-selected') === 'true')?.dataset.value
    ?? options[0]?.dataset.value;

  function show() {
    if (open) return;
    open = true;
    menu.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    root.classList.add('open');
    options[active]?.scrollIntoView({ block: 'nearest' });
  }

  function hide() {
    if (!open) return;
    open = false;
    menu.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    root.classList.remove('open');
  }

  function setValue(value, notify = true) {
    current = String(value);
    paint();
    if (notify) onChange?.(current);
  }

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    open ? hide() : show();
  });

  menu.addEventListener('click', (e) => {
    const o = e.target.closest('[role="option"]');
    if (!o) return;
    setValue(o.dataset.value);
    hide();
    btn.focus();
  });

  btn.addEventListener('keydown', (e) => {
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        e.preventDefault();
        if (!open) { show(); return; }
        const d = e.key === 'ArrowDown' ? 1 : -1;
        active = (active + d + options.length) % options.length;
        paint();
        options[active].scrollIntoView({ block: 'nearest' });
        break;
      }
      case 'Home':
        e.preventDefault(); active = 0; paint(); break;
      case 'End':
        e.preventDefault(); active = options.length - 1; paint(); break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (open) { setValue(options[active].dataset.value); hide(); btn.focus(); }
        else show();
        break;
      case 'Escape':
        if (open) { hide(); btn.focus(); }
        break;
      default:
        break;
    }
  });

  document.addEventListener('click', (e) => {
    if (open && !root.contains(e.target)) hide();
  });

  paint();

  return {
    setValue,
    show,
    hide,
    get value() { return current; },
  };
}

/* ---------------- 开关 ---------------- */

/**
 * 把已有的原生 checkbox 包成统一样式的开关。
 * input 仍然保留（透明度 0，覆盖在轨道上），键盘与读屏行为不变。
 *
 * @param {HTMLElement} input
 * @param {string} [text] 开关旁边的文字
 */
export function initSwitch(input, text) {
  const label = input.closest('label') || input.parentElement;
  label.classList.add('switch');
  if (!input.nextElementSibling?.classList.contains('track')) {
    const track = document.createElement('span');
    track.className = 'track';
    track.setAttribute('aria-hidden', 'true');
    input.after(track);
  }
  if (text != null) {
    let txt = input.parentElement.querySelector(':scope > .swText');
    if (!txt) {
      txt = document.createElement('span');
      txt.className = 'swText';
      input.parentElement.appendChild(txt);
    }
    txt.textContent = text;
  }
  return label;
}

/* ---------------- 滑块填充 ---------------- */

/**
 * 给 range 输入加一条「已走过的进度」填充，用 CSS 变量 --p（0–1）驱动。
 * @param {ParentNode} [scope]
 */
export function syncRangeFill(scope = document) {
  const list = scope.querySelectorAll('input[type="range"]');
  const one = (el) => {
    const min = parseFloat(el.min || '0');
    const max = parseFloat(el.max || '100');
    const v = parseFloat(el.value);
    const p = max > min ? (v - min) / (max - min) : 0;
    el.style.setProperty('--p', String(Number.isFinite(p) ? p : 0));
  };
  list.forEach((el) => {
    one(el);
    if (!el.dataset.fillBound) {
      el.dataset.fillBound = '1';
      el.addEventListener('input', () => one(el));
    }
  });
  return list;
}
