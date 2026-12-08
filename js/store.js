// Saves everything in the browser (IndexedDB for designs and motifs,
// localStorage for small settings). No server needed.
import { CONFIG } from './config.js';

const DB_NAME = 'ghurza';
let dbPromise;
function db() {
  if (!dbPromise) dbPromise = new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains('designs')) d.createObjectStore('designs', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('motifs')) d.createObjectStore('motifs', { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbPromise;
}
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const s = t.objectStore(store);
    const out = fn(s);
    t.oncomplete = () => res(out && 'result' in out ? out.result : out);
    t.onerror = () => rej(t.error);
  });
}
const all = store => tx(store, 'readonly', s => s.getAll());
const get = (store, id) => tx(store, 'readonly', s => s.get(id));
const put = (store, v) => tx(store, 'readwrite', s => s.put(v));
const del = (store, id) => tx(store, 'readwrite', s => s.delete(id));

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

// ---------- small settings ----------
const LS = {
  get(k, d) { try { const v = localStorage.getItem('gz.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { localStorage.setItem('gz.' + k, JSON.stringify(v)); },
  del(k) { localStorage.removeItem('gz.' + k); },
};
export { LS };

// ---------- account ----------
// Lets CSS hide sign-in and paywall bits (Pro badges, plan box) while open access is on.
if (typeof document !== 'undefined') document.documentElement.classList.toggle('open-access', !!CONFIG.openAccess);

export const Account = {
  // With open access there is no sign-in: a local "guest" profile is made on first visit.
  user() {
    let u = LS.get('user', null);
    if (!u && CONFIG.openAccess) { u = { email: '', name: '', plan: 'free', guest: true, createdAt: Date.now(), slotsUsed: 0, heardFrom: null }; LS.set('user', u); }
    return u;
  },
  signIn(email) {
    let u = LS.get('user', null);
    if (!u || u.email !== email) u = { email, name: '', plan: 'free', createdAt: Date.now(), slotsUsed: 0, heardFrom: null };
    LS.set('user', u); return u;
  },
  update(patch) { const u = { ...LS.get('user', {}), ...patch }; LS.set('user', u); return u; },
  signOut() { LS.del('user'); },
  isPro() { return CONFIG.openAccess || (LS.get('user', {}) || {}).plan === 'pro'; },
  requireUser(next) {
    if (CONFIG.openAccess) return this.user();
    const u = LS.get('user', null);
    if (!u) { location.href = 'login.html?next=' + encodeURIComponent(next || location.pathname.split('/').pop() + location.search); return null; }
    return u;
  },
};

// ---------- designs ----------
export function blankDesign(name) {
  const n = new Date();
  return {
    id: uid(),
    name: name || `Untitled Design ${n.toLocaleDateString()}, ${n.toLocaleTimeString()}`,
    w: CONFIG.free.canvas, h: CONFIG.free.canvas,
    fabric: { color: '#F3EBDD', colorId: 'natural', preset: 'aida14', count: 14, over: 1 },
    family: 'floss',
    layers: [], backstitch: [], reference: null,
    createdAt: Date.now(), updatedAt: Date.now(), openedAt: Date.now(),
    trashed: false, thumb: null,
  };
}
export const Designs = {
  async list() { return (await all('designs')).filter(d => !d.trashed); },
  async listAll() { return all('designs'); },
  get: id => get('designs', id),
  async save(d) { d.updatedAt = Date.now(); await put('designs', d); return d; },
  async create(d) {
    const u = Account.user();
    if (u) Account.update({ slotsUsed: (u.slotsUsed || 0) + 1 });
    d = d || blankDesign();
    await put('designs', d); return d;
  },
  async trash(id) { const d = await get('designs', id); if (d) { d.trashed = true; await put('designs', d); } },
  async restore(id) { const d = await get('designs', id); if (d) { d.trashed = false; await put('designs', d); } },
  remove: id => del('designs', id),
  async canCreate() {
    if (Account.isPro()) return true;
    const u = Account.user() || {};
    return (u.slotsUsed || 0) < CONFIG.free.maxDesigns;
  },
  // On the free plan the N most recently edited designs stay editable.
  async editableIds() {
    const list = (await this.list()).sort((a, b) => b.updatedAt - a.updatedAt);
    if (Account.isPro()) return new Set(list.map(d => d.id));
    return new Set(list.slice(0, CONFIG.free.maxDesigns).map(d => d.id));
  },
};

// ---------- my motifs & favorites ----------
export const MyMotifs = {
  list: () => all('motifs'),
  get: id => get('motifs', id),
  save: m => put('motifs', m),
  remove: id => del('motifs', id),
};
export const Favorites = {
  list() { return LS.get('favorites', []); },
  has(id) { return this.list().includes(id); },
  toggle(id) { const f = this.list(); const i = f.indexOf(id); if (i >= 0) f.splice(i, 1); else f.push(id); LS.set('favorites', f); return i < 0; },
};
