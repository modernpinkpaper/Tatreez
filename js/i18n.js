// English / Arabic switching.
// English text lives right in the HTML (or in the code). Arabic lives in ar.js.
// Mark text with data-i18n="key"; attributes with data-i18n-attr="placeholder:key;title:key2".
import { AR } from './ar.js';

export function getLocale() { return localStorage.getItem('gz.locale') || 'en'; }

export function setLocale(l) {
  localStorage.setItem('gz.locale', l);
  applyDir();
  apply(document);
  window.dispatchEvent(new CustomEvent('localechange', { detail: l }));
}

function applyDir() {
  const l = getLocale();
  document.documentElement.lang = l;
  document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr';
}

// t('key', 'English text') or t('key', n => `${n} motifs`, n)
export function t(key, en, ...args) {
  const v = getLocale() === 'ar' && AR[key] != null ? AR[key] : en;
  return typeof v === 'function' ? v(...args) : v;
}

export function apply(root = document) {
  const ar = getLocale() === 'ar';
  root.querySelectorAll('[data-i18n]').forEach(el => {
    if (el.dataset.en == null) el.dataset.en = el.innerHTML;
    const k = el.dataset.i18n;
    el.innerHTML = ar && AR[k] != null ? AR[k] : el.dataset.en;
  });
  root.querySelectorAll('[data-i18n-attr]').forEach(el => {
    el.dataset.i18nAttr.split(';').forEach(pair => {
      const [attr, k] = pair.split(':').map(s => s.trim());
      const store = 'en_' + attr.replace(/[^a-z]/gi, '');
      if (el.dataset[store] == null) el.dataset[store] = el.getAttribute(attr) || '';
      el.setAttribute(attr, ar && AR[k] != null ? AR[k] : el.dataset[store]);
    });
  });
}

export function fmt(n) { return Number(n).toLocaleString(getLocale() === 'ar' ? 'ar-EG' : 'en-US'); }

applyDir();
