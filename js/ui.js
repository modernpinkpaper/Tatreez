// Shared small UI pieces: logo, toasts, modals, menus, upgrade dialog.
import { CONFIG } from './config.js';
import { t, apply, getLocale, setLocale } from './i18n.js';
import { Account } from './store.js';

// Let el.append(a, cond ? b : null) skip empty values instead of printing "null".
for (const P of [Element.prototype, DocumentFragment.prototype]) { const ap = P.append; P.append = function (...k) { return ap.apply(this, k.filter(x => x != null && x !== false)); }; }
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(kid));
  return el;
}
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function logoSVG(size = 22) {
  // a little cross-stitch "x" made of five stitches
  return `<svg width="${size}" height="${size}" viewBox="0 0 10 10" aria-hidden="true"><g fill="var(--primary)"><rect x="0" y="0" width="3" height="3" rx=".6"/><rect x="7" y="0" width="3" height="3" rx=".6"/><rect x="3.5" y="3.5" width="3" height="3" rx=".6"/><rect x="0" y="7" width="3" height="3" rx=".6"/><rect x="7" y="7" width="3" height="3" rx=".6"/></g></svg>`;
}
export function logoHTML() {
  return `<span class="logo">${logoSVG()}<span class="logo-word">${CONFIG.brand}<span class="logo-suffix">·${CONFIG.brandSuffix}</span></span></span>`;
}

// ---------- toasts ----------
let toastWrap;
export function toast(msg, opts = {}) {
  if (!toastWrap) { toastWrap = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.append(toastWrap); }
  const el = h('div', { class: 'toast' + (opts.error ? ' toast-error' : '') }, h('span', {}, msg));
  if (opts.action) el.append(h('button', { class: 'toast-action', onclick: () => { opts.action.fn(); el.remove(); } }, opts.action.label));
  el.append(h('button', { class: 'toast-x', 'aria-label': t('dismiss', 'Dismiss'), onclick: () => el.remove() }, '×'));
  toastWrap.append(el);
  while (toastWrap.children.length > 3) toastWrap.firstChild.remove();
  setTimeout(() => el.remove(), opts.ms || 5000);
  return el;
}

// ---------- modal ----------
export function modal(content, { title, onClose, wide, cls } = {}) {
  const back = h('div', { class: 'modal-back' });
  const box = h('div', { class: 'modal' + (wide ? ' modal-wide' : '') + (cls ? ' ' + cls : ''), role: 'dialog', 'aria-modal': 'true' });
  if (title) box.append(h('div', { class: 'modal-head' }, h('h2', {}, title), h('button', { class: 'icon-btn modal-x', 'aria-label': t('close', 'Close'), onclick: () => close() }, '×')));
  box.append(content);
  back.append(box);
  const close = () => { back.remove(); document.removeEventListener('keydown', onKey); onClose && onClose(); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  back.addEventListener('mousedown', e => { if (e.target === back) close(); });
  document.addEventListener('keydown', onKey);
  document.body.append(back);
  apply(back);
  const f = box.querySelector('input,button:not(.modal-x)'); f && setTimeout(() => f.focus(), 30);
  return { close, box };
}
export function confirmDialog({ title, body, confirm, cancel, danger }) {
  return new Promise(res => {
    let done = false;
    const m = modal(h('div', { class: 'modal-body' },
      body ? h('p', { class: 'muted' }, body) : null,
      h('div', { class: 'modal-actions' },
        h('button', { class: 'btn btn-ghost', onclick: () => { done = true; m.close(); res(false); } }, cancel || t('cancel', 'Cancel')),
        h('button', { class: 'btn ' + (danger ? 'btn-danger' : 'btn-primary'), onclick: () => { done = true; m.close(); res(true); } }, confirm || 'OK'))),
    { title, onClose: () => { if (!done) res(false); } });
  });
}

// ---------- popover menu ----------
export function popover(anchor, content, { align = 'start', onClose, cls } = {}) {
  closePopovers();
  const pop = h('div', { class: 'popover' + (cls ? ' ' + cls : '') });
  pop.append(content);
  document.body.append(pop);
  const r = anchor.getBoundingClientRect();
  const pw = pop.offsetWidth, ph = pop.offsetHeight;
  let x = align === 'end' ? r.right - pw : r.left;
  let y = r.bottom + 6;
  if (y + ph > innerHeight - 8) y = Math.max(8, r.top - ph - 6);
  x = Math.max(8, Math.min(x, innerWidth - pw - 8));
  pop.style.left = x + 'px'; pop.style.top = y + 'px';
  const close = () => { pop.remove(); document.removeEventListener('mousedown', out, true); document.removeEventListener('keydown', key); onClose && onClose(); };
  const out = e => { if (!pop.contains(e.target) && !anchor.contains(e.target)) close(); };
  const key = e => { if (e.key === 'Escape') close(); };
  setTimeout(() => { document.addEventListener('mousedown', out, true); document.addEventListener('keydown', key); });
  pop._close = close;
  apply(pop);
  return { close, el: pop };
}
export function closePopovers() { $$('.popover').forEach(p => p._close ? p._close() : p.remove()); }

export function menu(anchor, items, opts) {
  const list = h('div', { class: 'menu', role: 'menu' });
  let p;
  for (const it of items) {
    if (it === '-') { list.append(h('div', { class: 'menu-sep' })); continue; }
    if (it.heading) { list.append(h('div', { class: 'menu-heading' }, it.heading)); continue; }
    const b = h('button', { class: 'menu-item' + (it.danger ? ' danger' : ''), role: 'menuitem', disabled: it.disabled || null, title: it.title || null,
      onclick: () => { p.close(); it.fn && it.fn(); } },
      h('span', {}, it.label), it.badge ? h('span', { class: 'badge-pro' }, it.badge) : null, it.kbd ? h('kbd', {}, it.kbd) : null);
    list.append(b);
  }
  p = popover(anchor, list, opts);
  return p;
}

// ---------- language chip ----------
export function langToggle(btn) {
  const upd = () => { btn.textContent = getLocale() === 'ar' ? 'EN' : 'ع'; btn.setAttribute('aria-label', getLocale() === 'ar' ? 'English' : 'العربية'); };
  upd();
  btn.addEventListener('click', () => { setLocale(getLocale() === 'ar' ? 'en' : 'ar'); upd(); });
}

// ---------- upgrade dialog (demo checkout) ----------
export function upgradeDialog(reason = 'designs', { onUpgraded } = {}) {
  const ledes = {
    designs: t('up.designs', 'You\'ve used both free designs. Keep going with Pro. Everything you\'ve made stays exactly as it is.'),
    pdf: t('up.pdf', 'Export print-ready PDF charts with Pro. Everything you\'ve made stays exactly as it is.'),
    oxs: t('up.oxs', 'Export your design as OXS with Pro. Everything you\'ve made stays exactly as it is.'),
    threadlist: t('up.threadlist', 'Export a printable thread list with Pro. Everything you\'ve made stays exactly as it is.'),
    viewOnly: t('up.viewOnly', 'This design is view only on the free plan. Upgrade to keep editing it. Everything you\'ve made stays exactly as it is.'),
    canvas: t('up.canvas', 'Any canvas size and any stitch count come with Pro. Everything you\'ve made stays exactly as it is.'),
    reference: t('up.reference', 'Put a photo, painting or screenshot behind the grid and design your tatreez on top of it.'),
    generic: t('up.generic', 'Unlock every tool. Everything you\'ve made stays exactly as it is.'),
  };
  let plan = 'yearly';
  const save = Math.round((1 - CONFIG.prices.yearly / (CONFIG.prices.monthly * 12)) * 100);
  const opt = (id, title, price, sub) => h('label', { class: 'plan-opt' + (id === plan ? ' on' : '') },
    h('input', { type: 'radio', name: 'plan', value: id, checked: id === plan || null, onchange: e => { plan = id; box.querySelectorAll('.plan-opt').forEach(o => o.classList.toggle('on', o.contains(e.target))); } }),
    h('span', { class: 'plan-opt-title' }, title, id === 'yearly' ? h('span', { class: 'save-chip' }, t('up.save', s => `Save ${s}%`, save)) : null),
    h('span', { class: 'plan-opt-price' }, price), sub ? h('span', { class: 'muted small' }, sub) : null);
  const box = h('div', { class: 'modal-body upgrade' },
    h('span', { class: 'badge-pro big' }, 'PRO'),
    h('p', { class: 'lede' }, ledes[reason] || ledes.generic),
    h('fieldset', { class: 'plan-opts' }, h('legend', { class: 'small muted' }, t('up.legend', 'Choose your plan')),
      opt('yearly', t('up.yearly', 'Yearly'), `$${CONFIG.prices.yearly}`, t('up.perYearAbout', (a, b) => `${a} per year, about ${b} a month`, `$${CONFIG.prices.yearly}`, `$${(CONFIG.prices.yearly / 12).toFixed(2)}`)),
      opt('monthly', t('up.monthly', 'Monthly'), `$${CONFIG.prices.monthly}`, t('up.perMonth', a => `${a} per month`, `$${CONFIG.prices.monthly}`))),
    h('div', { class: 'small strong' }, t('up.includes', 'Pro includes')),
    h('ul', { class: 'checks' },
      ...[t('up.f1', 'Unlimited designs'), t('up.f2', 'Any canvas size, any stitch count'), t('up.f3', 'PDF, OXS and thread list exports'), t('up.f4', 'OXS import'), t('up.f5', 'Reference photo behind the grid'), t('up.f6', 'Full size PNG, grid lines and stitched view')].map(s => h('li', {}, s))),
    h('p', { class: 'demo-note small' }, t('up.demo', 'Demo checkout: no card is charged. Connect a payment provider (for example Stripe) before you launch.')),
    h('div', { class: 'modal-actions' },
      h('button', { class: 'btn btn-ghost', onclick: () => m.close() }, t('up.notNow', 'Not now')),
      h('button', { class: 'btn btn-primary', onclick: () => {
        Account.update({ plan: 'pro', planInterval: plan, renewsAt: Date.now() + (plan === 'yearly' ? 365 : 30) * 864e5 });
        m.close(); toast(t('up.done', 'You\'re on Pro. Every tool is unlocked.'));
        onUpgraded && onUpgraded();
      } }, t('up.cta', 'Upgrade'))));
  const m = modal(box, { title: t('up.title', 'Upgrade to Pro'), cls: 'modal-upgrade' });
  return m;
}

export function fmtDate(ts) { return new Date(ts).toLocaleDateString(getLocale() === 'ar' ? 'ar-EG' : 'en-US', { year: 'numeric', month: 'short', day: 'numeric' }); }
