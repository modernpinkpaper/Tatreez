// Side panels: Motifs, Tools, Colors, Layers.
import { S, emit, on, getLayer, isGroup, visible, locked, usage, setColor, composite } from './state.js';
import * as A from './actions.js';
import { MOTIFS, THEMES, sizeTier, SIZE_TIERS } from '../../data/motifs.js';
import { COLORS, color, sortByColor, sortByNumber, STITCHES_PER_UNIT, group, GROUPS } from '../colors.js';
import { motifCanvas } from '../draw.js';
import { t, fmt, apply, getLocale } from '../i18n.js';
import { $, $$, h, menu, popover, modal, toast, confirmDialog, upgradeDialog } from '../ui.js';
import { MyMotifs, Favorites, LS } from '../store.js';
import { setCursor, updatePendingPreview } from './tools.js';
import * as D from './dialogs.js';

const THEME_LABEL = {
  geometric: ['Geometric', 'هندسية'], flowers: ['Flowers', 'ورود'], trees: ['Trees & Crops', 'أشجار ومحاصيل'], birds: ['Birds', 'طيور'],
  animals: ['Animals', 'حيوانات'], celestial: ['Moon & Stars', 'قمر ونجوم'], architectural: ['Architectural', 'عمارة'], objects: ['Objects', 'أدوات'],
  celebrations: ['Celebrations', 'أفراح ومناسبات'], people: ['Figures & People', 'أشخاص'], borders: ['Borders', 'حواشٍ'],
};
export const themeLabel = th => (getLocale() === 'ar' ? THEME_LABEL[th]?.[1] : THEME_LABEL[th]?.[0]) || th;
const SIZE_LABEL = { s: ['Small', 'صغير'], m: ['Medium', 'متوسط'], l: ['Large', 'كبير'], xl: ['XL', 'كبير جدًا'] };
const colorTier = n => n <= 2 ? '1-2' : n <= 4 ? '3-4' : '5+';

let panelEl;
let myMotifs = [];
export const allMotifs = () => [...MOTIFS, ...myMotifs];
export const findMotif = id => allMotifs().find(m => m.id === id);
export async function loadMyMotifs() { myMotifs = (await MyMotifs.list()).sort((a, b) => b.createdAt - a.createdAt); }

export function initPanels(el) {
  panelEl = el;
  on(kinds => {
    if (S.panel === 'colors' && (kinds.has('change') || kinds.has('color'))) render();
    else if (S.panel === 'layers' && (kinds.has('change') || kinds.has('select'))) render();
    else if (S.panel === 'tools' && (kinds.has('tool') || kinds.has('color'))) render();
    else if (S.panel === 'motifs' && (kinds.has('motifs') || kinds.has('tool'))) render();
  });
}
export function showPanel(p) {
  if (S.panel === p && !document.body.classList.contains('panel-closed')) { document.body.classList.add('panel-closed'); syncRail(); return; }
  document.body.classList.remove('panel-closed');
  S.panel = p; LS.set('panel', p);
  render(); syncRail();
}
function syncRail() {
  $$('#rail button').forEach(b => b.classList.toggle('on', b.dataset.panel === S.panel && !document.body.classList.contains('panel-closed')));
}
export function render() {
  if (!panelEl || !S.design) return;
  const scroll = panelEl.querySelector('.p-scroll')?.scrollTop || 0;
  panelEl.innerHTML = '';
  ({ motifs: motifsPanel, tools: toolsPanel, colors: colorsPanel, layers: layersPanel })[S.panel]?.(panelEl);
  apply(panelEl);
  const sc = panelEl.querySelector('.p-scroll'); if (sc) sc.scrollTop = scroll;
  syncRail();
}

// ================= MOTIFS =================
const F = { tab: 'library', q: '', theme: new Set(), origin: new Set(), size: new Set(), colors: new Set() };
function motifsPanel(root) {
  const tabs = [['library', t('m.tab.library', 'Library')], ['mine', t('m.tab.mine', 'My Motifs')], ['favorites', t('m.tab.fav', 'Favorites')], ['community', t('m.tab.community', 'Community')]];
  root.append(h('div', { class: 'p-head' }, h('h2', {}, t('rail.motifs', 'Motifs'))),
    h('div', { class: 'p-tabs', role: 'tablist', 'aria-label': t('m.source', 'Motif source') }, ...tabs.map(([id, l]) => h('button', {
      role: 'tab', class: F.tab === id ? 'on' : '', 'aria-selected': F.tab === id, disabled: id === 'community' || null,
      title: id === 'community' ? t('m.soon', 'Coming soon') : null,
      onclick: () => { F.tab = id; render(); } }, l, id === 'community' ? h('span', { class: 'badge-soon' }, t('m.soon', 'soon')) : null))));
  const body = h('div', { class: 'p-scroll' });
  root.append(body);
  if (F.tab === 'mine') return mineTab(body);
  if (F.tab === 'favorites') return favTab(body);

  const search = h('div', { class: 'p-search' }, h('span', { 'aria-hidden': 'true' }, '⌕'), h('input', { class: 'input', type: 'search', placeholder: t('m.search', 'Search motifs…'), value: F.q,
    oninput: e => { F.q = e.target.value; clearTimeout(window._mq); window._mq = setTimeout(() => { const pos = e.target.selectionStart; render(); const i = panelEl.querySelector('.p-search input'); i.focus(); i.setSelectionRange(pos, pos); }, 180); } }));
  const list = filtered();
  const filterBtn = (key, label) => h('button', { class: 'filter-btn' + (F[key].size ? ' on' : ''), onclick: e => filterPop(e.currentTarget, key) }, F[key].size ? `${label} · ${F[key].size}` : label, ' ▾');
  const any = F.theme.size || F.origin.size || F.size.size || F.colors.size || F.q;
  body.append(search,
    h('div', { class: 'filters' }, filterBtn('theme', t('m.f.theme', 'Theme')), filterBtn('origin', t('m.f.origin', 'Origin')), filterBtn('size', t('m.f.size', 'Size')), filterBtn('colors', t('m.f.colors', 'Colors'))),
    h('div', { class: 'results-row' }, h('span', { class: 'muted' }, t('m.results', 'Results')), h('b', {}, t('m.count', n => `${n} motifs`, fmt(list.length))),
      any ? h('button', { class: 'link-btn small', 'aria-label': t('m.clearAllAria', 'Clear all filters'), onclick: () => { F.q = ''; ['theme', 'origin', 'size', 'colors'].forEach(k => F[k].clear()); render(); toast(t('m.cleared', n => `Filters cleared. ${n} motifs.`, MOTIFS.length)); } }, t('m.clearAll', 'Clear all')) : null),
    h('div', { class: 'hint-pill' }, S.tool === 'fill' && S.fillMode === 'motif' ? t('m.fillHint', 'Click a motif, then click an area to fill it') : t('m.dragHint', 'Click a motif, then click the canvas to place it')));
  if (!list.length) { body.append(h('p', { class: 'muted center' }, t('m.empty', 'No motifs found.'))); return; }
  body.append(grid(list));
}
function filtered() {
  const q = F.q.trim().toLowerCase();
  return MOTIFS.filter(m => (!q || m.name.toLowerCase().includes(q) || m.ar.includes(q) || m.origin.toLowerCase().includes(q) || themeLabel(m.theme).toLowerCase().includes(q))
    && (!F.theme.size || F.theme.has(m.theme)) && (!F.origin.size || F.origin.has(m.origin))
    && (!F.size.size || F.size.has(sizeTier(m.stitches))) && (!F.colors.size || F.colors.has(colorTier(m.colors.length))));
}
function filterPop(anchor, key) {
  let opts;
  if (key === 'theme') opts = THEMES.filter(th => MOTIFS.some(m => m.theme === th)).map(th => [th, themeLabel(th), MOTIFS.filter(m => m.theme === th).length]);
  if (key === 'origin') opts = [...new Set(MOTIFS.map(m => m.origin))].sort((a, b) => a === 'Unattributed' ? 1 : b === 'Unattributed' ? -1 : a.localeCompare(b)).map(o => [o, o === 'Unattributed' ? t('m.unattributed', 'Unattributed') : o, MOTIFS.filter(m => m.origin === o).length]);
  if (key === 'size') opts = Object.keys(SIZE_TIERS).map(k => { const [a, b] = SIZE_TIERS[k]; return [k, `${getLocale() === 'ar' ? SIZE_LABEL[k][1] : SIZE_LABEL[k][0]} · ${b === Infinity ? `${a}+` : `${a}–${b}`} st`, MOTIFS.filter(m => sizeTier(m.stitches) === k).length]; });
  if (key === 'colors') opts = [['1-2', t('m.c12', '1–2 colors')], ['3-4', t('m.c34', '3–4 colors')], ['5+', t('m.c5', '5 or more colors')]].map(([k, l]) => [k, l, MOTIFS.filter(m => colorTier(m.colors.length) === k).length]);
  let q = '';
  const box = h('div', { class: 'filter-pop' });
  const draw = () => {
    box.innerHTML = '';
    if (key === 'theme' || key === 'origin') box.append(h('input', { class: 'input', placeholder: key === 'theme' ? t('m.searchThemes', 'Search themes...') : t('m.searchOrigins', 'Search origins...'), value: q, oninput: e => { q = e.target.value; draw(); box.querySelector('input').focus(); } }));
    if (key === 'size') box.append(h('div', { class: 'small muted' }, t('m.sizeCaption', 'Counted by total stitches')));
    opts.filter(o => !q || o[1].toLowerCase().includes(q.toLowerCase())).forEach(([v, l, n]) => box.append(h('label', { class: 'check-row' },
      h('input', { type: 'checkbox', checked: F[key].has(v) || null, onchange: e => { e.target.checked ? F[key].add(v) : F[key].delete(v); render(); } }), h('span', {}, l), h('span', { class: 'muted small' }, n))));
    if (F[key].size) box.append(h('button', { class: 'link-btn small', onclick: () => { F[key].clear(); render(); p.close(); } }, t('m.clearFilter', 'Clear')));
  };
  draw();
  const p = popover(anchor, box);
}
function grid(list, { mine = false } = {}) {
  const g = h('div', { class: 'motif-grid' });
  list.forEach(m => {
    const fav = Favorites.has(m.id);
    const card = h('div', { class: 'motif-card' + (S.ghost?.motif.id === m.id || (S.fillMotif?.id === m.id && S.tool === 'fill') ? ' on' : ''), draggable: 'true', role: 'button', tabindex: '0', 'aria-label': m.name,
      ondragstart: e => { e.dataTransfer.setData('text/motif', m.id); e.dataTransfer.effectAllowed = 'copy'; },
      onclick: () => pick(m), onkeydown: e => { if (e.key === 'Enter') pick(m); } });
    const art = h('div', { class: 'mc-art' }); art.append(motifCanvas(m, 64));
    card.append(art, h('div', { class: 'mc-name' }, getLocale() === 'ar' && m.ar ? m.ar : m.name),
      h('div', { class: 'mc-meta muted' }, `${m.origin === 'Unattributed' ? themeLabel(m.theme) || '' : m.origin} · ${m.w}×${m.h}`),
      h('button', { class: 'mc-fav' + (fav ? ' on' : ''), 'aria-label': fav ? t('m.removeFav', 'Remove from favorites') : t('m.addFav', 'Add to favorites'), onclick: e => { e.stopPropagation(); Favorites.toggle(m.id); render(); } }, fav ? '♥' : '♡'),
      h('button', { class: 'mc-prev', 'aria-label': t('m.preview', 'Preview'), title: t('m.preview', 'Preview'), onclick: e => { e.stopPropagation(); preview(m); } }, '⤢'),
      ...(mine ? [h('button', { class: 'mc-menu', 'aria-label': t('m.actions', 'Actions'), onclick: e => { e.stopPropagation(); mineMenu(e.currentTarget, m); } }, '⋯')] : []));
    g.append(card);
  });
  return g;
}
export function pick(m) {
  if (S.viewOnly) return toast(t('r.viewOnly', 'You can view this design but not edit it'));
  if (S.tool === 'fill' && S.fillMode === 'motif') { S.fillMotif = m; if (S.pending) updatePendingPreview(); emit('tool'); render(); return; }
  if (S.ghost?.motif.id === m.id) { S.ghost = null; } else S.ghost = { motif: m, w: m.w, h: m.h, cells: [...m.cells], x: Math.floor((S.design.w - m.w) / 2), y: Math.floor((S.design.h - m.h) / 2) };
  if (document.body.classList.contains('phone') && S.ghost) {
    const l = A.placeMotif(m, S.ghost.x, S.ghost.y); S.ghost = null; if (l) D.onPlaced(m);
  }
  setCursor(); emit('ghost'); render();
}
function preview(m) {
  const big = h('div', { class: 'mp-art' }); big.append(motifCanvas(m, 260, { style: 'stitch', bg: S.design.fabric.color }));
  const box = h('div', { class: 'modal-body motif-preview' }, big,
    h('dl', { class: 'kv' },
      h('dt', {}, t('mp.origin', 'Origin')), h('dd', {}, m.origin === 'Unattributed' ? t('mp.notRecorded', 'Origin not recorded') : m.origin),
      h('dt', {}, t('mp.theme', 'Theme')), h('dd', {}, themeLabel(m.theme) || t('m.tab.mine', 'My Motifs')),
      h('dt', {}, t('mp.size', 'Stitches and size')), h('dd', {}, `${fmt(m.stitches)} ${t('st.stitches', 'stitches')} · ${m.w} × ${m.h}`),
      h('dt', {}, t('mp.colours', 'Colours used')), h('dd', { class: 'mp-colors' }, ...m.colors.map(c => h('span', { class: 'mini-sw', title: `DMC ${c} ${color(c).name}`, style: { background: color(c).hex } })))),
    h('div', { class: 'modal-actions' },
      h('button', { class: 'btn btn-ghost', onclick: () => { Favorites.toggle(m.id); mm.close(); render(); } }, Favorites.has(m.id) ? '♥ ' + t('m.removeFav', 'Remove from favorites') : '♡ ' + t('m.addFav', 'Add to favorites')),
      h('button', { class: 'btn btn-primary', onclick: () => { mm.close(); pick(m); } }, t('mp.place', 'Place on canvas'))));
  const mm = modal(box, { title: getLocale() === 'ar' && m.ar ? m.ar : m.name });
}
function mineTab(body) {
  if (!myMotifs.length) {
    body.append(h('div', { class: 'p-empty' }, h('b', {}, t('mine.empty', 'No saved motifs yet')), h('p', { class: 'muted small' }, t('mine.emptyBody', 'Select stitches on the canvas and choose Save as motif to start your collection.'))));
    return;
  }
  body.append(h('div', { class: 'hint-pill' }, t('m.dragHint', 'Click a motif, then click the canvas to place it')), grid(myMotifs, { mine: true }));
}
function favTab(body) {
  const favs = Favorites.list().map(findMotif).filter(Boolean);
  if (!favs.length) {
    body.append(h('div', { class: 'p-empty' }, h('b', {}, t('fav.empty', 'No favorites yet')), h('p', { class: 'muted small' }, t('fav.emptyBody', 'Tap the heart on any motif to save it here.')),
      h('button', { class: 'btn btn-outline btn-sm', onclick: () => { F.tab = 'library'; render(); } }, t('fav.browse', 'Browse the library'))));
    return;
  }
  body.append(grid(favs));
}
function mineMenu(anchor, m) {
  menu(anchor, [
    { label: t('mine.edit', 'Edit motif'), fn: () => D.editMotif(m, async () => { await loadMyMotifs(); render(); }) },
    { label: t('mine.delete', 'Delete motif'), danger: true, fn: async () => {
      if (await confirmDialog({ title: t('mine.deleteTitle', n => `Delete “${n}”?`, m.name), body: t('mine.deleteBody', 'It will be removed from My Motifs. Designs that already use it won\'t change.'), confirm: t('mine.delete', 'Delete motif'), danger: true })) {
        await MyMotifs.remove(m.id); await loadMyMotifs(); render(); toast(t('mine.deleted', n => `Deleted "${n}"`, m.name));
      } } },
  ]);
}
export function showMine() { F.tab = 'mine'; showPanel('motifs'); }

// ================= TOOLS =================
export const TOOLS = [
  ['stitch', 'Stitch', '✕', 'B'], ['eraser', 'Eraser', '⌫', 'E'], ['fill', 'Fill', '▨', 'G'], ['line', 'Line', '╱', 'L'], ['rect', 'Rectangle', '▭', 'U'], ['eyedropper', 'Eyedropper', '⌖', 'I'],
  ['lasso', 'Lasso', '◌', 'Q'], ['rectSelect', 'Rect select', '⬚', 'M'], ['motifSelect', 'Select motif', '➚', 'V'],
];
export function setTool(id) {
  if (S.viewOnly) return toast(t('vo.toolLocked', 'Editing is locked on view-only designs.'));
  S.tool = id; S.ghost = null;
  if (id !== 'fill') { S.pending = null; S.preview = null; }
  setCursor(); emit('tool');
}
function toolsPanel(root) {
  const btn = ([id, label, ico, key]) => h('button', { class: 'tool-btn' + (S.tool === id ? ' on' : ''), 'aria-pressed': S.tool === id, title: `${t('tool.' + id, label)} (${key})`, disabled: S.viewOnly || null, onclick: () => setTool(id) },
    h('span', { class: 'ti' }, ico), h('span', {}, t('tool.' + id, label)), h('kbd', {}, key));
  const c = color(S.color);
  root.append(h('div', { class: 'p-head' }, h('h2', {}, t('rail.tools', 'Tools'))));
  const body = h('div', { class: 'p-scroll' });
  root.append(body);
  if (S.viewOnly) body.append(h('div', { class: 'notice small' }, t('tools.drawingOff', 'Drawing is off for this design')));
  body.append(
    h('button', { class: 'color-chip', onclick: () => showPanel('colors'), title: t('tools.colorChipHint', 'Current color · open Colors') }, h('span', { class: 'sw', style: { background: c.hex } }), h('span', {}, h('b', {}, c.number), ' ', c.name)),
    h('div', { class: 'p-label' }, t('tools.draw', 'Draw')),
    h('div', { class: 'tool-grid' }, ...TOOLS.slice(0, 6).map(btn)),
    h('div', { class: 'p-label' }, t('tools.select', 'Select')),
    h('div', { class: 'tool-grid' }, ...TOOLS.slice(6).map(btn),
      h('button', { class: 'tool-btn', disabled: S.viewOnly || null, onclick: () => A.selectAll() }, h('span', { class: 'ti' }, '⛶'), h('span', {}, t('tools.selectAll', 'Select all')), h('kbd', {}, '⌘A'))),
    h('div', { class: 'p-label' }, t('tools.layout', 'Layout')),
    h('div', { class: 'tool-grid' },
      h('button', { class: 'tool-btn', disabled: S.viewOnly || null, onclick: () => S.design && (A_isPro() ? D.arrangeDialog() : upgradeDialog('generic')) }, h('span', { class: 'ti' }, '▦'), h('span', {}, t('tools.arrange', 'Arrange')), A_isPro() ? null : h('span', { class: 'badge-pro' }, 'Pro')),
      h('button', { class: 'tool-btn', disabled: S.viewOnly || null, onclick: () => A_isPro() ? D.centerDialog() : upgradeDialog('generic') }, h('span', { class: 'ti' }, '⊕'), h('span', {}, t('tools.center', 'Center 1 motif')), A_isPro() ? null : h('span', { class: 'badge-pro' }, 'Pro'))),
    h('div', { class: 'p-label' }, t('tools.shortcuts', 'Shortcuts')),
    h('dl', { class: 'shortcuts' }, ...[
      ['H · V · R', t('sc.transform', 'Flip or rotate the motif you are placing or the selection')],
      ['K', t('sc.back', 'Switch between cross-stitch and backstitch')],
      ['⌘Z / ⇧⌘Z', t('sc.undo', 'Undo / redo')], ['⌘C · ⌘V', t('sc.copy', 'Copy and paste the selection')], ['⌘D', t('sc.dup', 'Duplicate')],
      ['Delete', t('sc.delete', 'Delete the selection')], ['← ↑ → ↓', t('sc.nudge', 'Nudge the selection')], [t('sc.spaceKey', 'Space + drag'), t('sc.pan', 'Move around the canvas')],
      ['⌘ + scroll', t('sc.zoom', 'Zoom')], ['0 · 1', t('sc.fit', 'Fit to screen · 100%')], ['Q (hold)', t('sc.peek', 'Peek without the reference photo')], ['Esc', t('sc.esc', 'Cancel')],
    ].flatMap(([k, v]) => [h('dt', {}, h('kbd', {}, k)), h('dd', {}, v)])));
}
const A_isPro = () => D.isPro();

// ================= COLORS =================
const C = { family: LS.get('family', 'floss'), q: '', view: LS.get('colorView', 'grid'), sort: LS.get('colorSort', 'number') };
function colorsPanel(root) {
  S.design.family = C.family;
  const { counts, back } = usage();
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  const per = STITCHES_PER_UNIT[C.family === 'pc8' ? 'pc8' : 'floss'];
  const units = [...counts.entries()].reduce((a, [, n]) => a + (n ? Math.ceil(n / per) : 0), 0);
  root.append(h('div', { class: 'p-head' }, h('h2', {}, t('rail.colors', 'Colors'))),
    h('div', { class: 'p-tabs', role: 'tablist', 'aria-label': t('c.family', 'Thread family') },
      h('button', { role: 'tab', class: C.family === 'floss' ? 'on' : '', onclick: () => { C.family = 'floss'; LS.set('family', 'floss'); render(); } }, t('c.floss', 'DMC Floss')),
      h('button', { role: 'tab', class: C.family === 'pc8' ? 'on' : '', onclick: () => { C.family = 'pc8'; LS.set('family', 'pc8'); render(); } }, t('c.pc8', 'Pearl Cotton 8'))));
  const body = h('div', { class: 'p-scroll' }); root.append(body);
  body.append(h('div', { class: 'p-search' }, h('span', {}, '⌕'), h('input', { class: 'input', type: 'search', placeholder: t('c.search', 'Search by name or DMC number…'), value: C.q,
    oninput: e => { C.q = e.target.value; const pos = e.target.selectionStart; render(); const i = panelEl.querySelector('.p-search input'); i.focus(); i.setSelectionRange(pos, pos); } })));
  body.append(h('div', { class: 'summary' },
    h('div', {}, h('b', {}, fmt(total)), h('span', {}, t('c.total', 'Total stitches'))),
    h('div', {}, h('b', {}, fmt(counts.size)), h('span', {}, t('c.inUseN', 'Colors in use'))),
    h('div', {}, h('b', {}, fmt(units)), h('span', {}, C.family === 'pc8' ? t('c.balls', 'Balls (est.)') : t('c.skeins', 'Skeins (est.)')))));
  if (counts.size) {
    body.append(h('div', { class: 'p-label' }, t('c.inUse', 'In use')));
    const list = h('div', { class: 'inuse' });
    [...counts.entries()].sort((a, b) => b[1] - a[1]).forEach(([id, n]) => {
      const c = color(id);
      const notPc8 = C.family === 'pc8' && !c.pc8;
      list.append(h('div', { class: 'inuse-row' + (id === S.color ? ' on' : '') },
        h('button', { class: 'sw', style: { background: c.hex }, title: t('c.drawWith', 'Draw with this color'), onclick: () => setColor(id) }),
        h('button', { class: 'inuse-name', onclick: () => setColor(id) }, h('b', {}, c.number), ' ', h('span', {}, c.name), notPc8 ? h('span', { class: 'warn small' }, ' · ' + t('c.notInPc8', 'not in Pearl Cotton 8')) : null),
        h('span', { class: 'muted small' }, n ? `${fmt(n)} st · ${Math.ceil(n / per)} ${C.family === 'pc8' ? t('c.ball', 'ball') : t('c.sk', 'sk')}` : t('c.backOnly', n => `${n} backstitch`, back.get(id))),
        h('button', { class: 'icon-btn', 'aria-label': t('c.actions', 'Actions'), onclick: e => rowMenu(e.currentTarget, id) }, '⋯')));
    });
    body.append(list);
  }
  let cat = COLORS.filter(c => C.family !== 'pc8' || c.pc8);
  const q = C.q.trim().toLowerCase();
  if (q) cat = cat.filter(c => c.number.toLowerCase().includes(q) || c.name.toLowerCase().includes(q));
  cat.sort(C.sort === 'color' ? sortByColor : sortByNumber);
  body.append(h('div', { class: 'cat-head' }, h('span', { class: 'p-label' }, t('c.catalog', 'DMC catalog'), ' ', h('span', { class: 'muted' }, q ? t('c.matches', n => `${n} matches`, cat.length) : `${cat.length}`)),
    h('select', { class: 'input mini', 'aria-label': t('c.sortBy', 'Sort colors by'), onchange: e => { C.sort = e.target.value; LS.set('colorSort', C.sort); render(); } },
      h('option', { value: 'number', selected: C.sort === 'number' || null }, t('c.byNumber', 'Number')), h('option', { value: 'color', selected: C.sort === 'color' || null }, t('c.byColor', 'Color'))),
    h('button', { class: 'icon-btn' + (C.view === 'grid' ? ' on' : ''), 'aria-label': t('c.grid', 'Grid view'), onclick: () => { C.view = 'grid'; LS.set('colorView', 'grid'); render(); } }, '▦'),
    h('button', { class: 'icon-btn' + (C.view === 'list' ? ' on' : ''), 'aria-label': t('c.list', 'List view'), onclick: () => { C.view = 'list'; LS.set('colorView', 'list'); render(); } }, '☰')));
  if (!cat.length) { body.append(h('p', { class: 'muted' }, t('c.empty', 'No colors found.'))); return; }
  const wrap = h('div', { class: C.view === 'grid' ? 'swatches' : 'swatch-list' });
  const drawSw = c => C.view === 'grid'
    ? h('button', { class: 'swatch' + (c.id === S.color ? ' on' : ''), style: { background: c.hex }, title: `DMC ${c.number} · ${c.name}`, 'aria-label': `DMC ${c.number} ${c.name}`, onclick: () => setColor(c.id) })
    : h('button', { class: 'swatch-row' + (c.id === S.color ? ' on' : ''), onclick: () => setColor(c.id) }, h('span', { class: 'sw', style: { background: c.hex } }), h('b', {}, c.number), h('span', {}, c.name));
  if (C.sort === 'color' && !q) {
    GROUPS.forEach(gname => { const items = cat.filter(c => group(c.hex) === gname); if (!items.length) return; body.append(h('div', { class: 'grp-label small muted' }, t('grp.' + gname, gname))); const w = h('div', { class: C.view === 'grid' ? 'swatches' : 'swatch-list' }); items.forEach(c => w.append(drawSw(c))); body.append(w); });
  } else { cat.forEach(c => wrap.append(drawSw(c))); body.append(wrap); }
}
function rowMenu(anchor, id) {
  const c = color(id);
  menu(anchor, [
    { label: t('c.selectAll', 'Select all of this color'), fn: () => { A.selectAllOfColor(id); } },
    { label: t('c.replace', 'Replace everywhere…'), fn: () => D.replaceDialog(id), disabled: S.viewOnly },
    { label: t('c.drawWith', 'Draw with this color'), fn: () => { setColor(id); if (!['stitch', 'fill', 'line', 'rect'].includes(S.tool)) setTool('stitch'); } },
    '-',
    { label: t('c.removeAll', n => `Remove all stitches of ${n}`, `DMC ${c.number}`), danger: true, disabled: S.viewOnly, fn: async () => {
      if (await confirmDialog({ title: t('c.removeAll', n => `Remove all stitches of ${n}`, `DMC ${c.number}`), body: t('c.removeBody', 'You can undo this.'), confirm: t('delete', 'Delete'), danger: true })) A.removeColor(id);
    } },
  ]);
}

// ================= LAYERS =================
const collapsed = new Set();
function layersPanel(root) {
  const L = S.design.layers;
  const selIds = S.sel?.type === 'layers' ? S.sel.ids : [];
  const real = L.filter(l => !isGroup(l));
  root.append(h('div', { class: 'p-head' }, h('h2', {}, t('rail.layers', 'Layers')),
    h('span', { class: 'muted small' }, t('l.count', (a, b) => `${a} ${a === 1 ? 'layer' : 'layers'} · ${b} selected`, L.length, selIds.length)),
    h('button', { class: 'icon-btn', 'aria-label': t('l.options', 'Layer options'), onclick: e => panelMenu(e.currentTarget) }, '⋯')));
  if (selIds.length > 1 && !S.viewOnly) root.append(h('div', { class: 'group-bar' },
    h('button', { class: 'btn btn-ghost btn-sm', onclick: () => A.groupLayers(selIds) }, t('l.groupN', n => `Group ${n}`, selIds.length)),
    h('button', { class: 'btn btn-ghost btn-sm', onclick: () => A.mergeLayers(selIds) }, t('l.mergeN', n => `Merge ${n}`, selIds.length))));
  const body = h('div', { class: 'p-scroll' }); root.append(body);
  if (!L.length && !S.design.backstitch.length && !S.design.reference) { body.append(h('div', { class: 'p-empty' }, h('p', { class: 'muted' }, t('l.empty', 'No layers yet.')))); }
  const list = h('div', { class: 'layer-list' });
  // top of list = top layer
  [...L].reverse().forEach(l => {
    if (l.parent && collapsed.has(l.parent)) return;
    list.append(layerRow(l, selIds));
  });
  body.append(list);
  if (S.design.backstitch.length) {
    const n = S.design.backstitch.length;
    body.append(h('div', { class: 'layer-row static' }, h('span', { class: 'lr-thumb' }, '╱'), h('div', { class: 'lr-name' }, h('b', {}, t('l.backstitch', 'Backstitch')), h('span', { class: 'muted small' }, t('l.backN', n => `${n} ${n === 1 ? 'line' : 'lines'}`, n))),
      S.viewOnly ? null : h('button', { class: 'icon-btn', 'aria-label': t('delete', 'Delete'), title: t('l.deleteBack', 'Delete all backstitch'), onclick: async () => { if (await confirmDialog({ title: t('l.deleteBackQ', 'Delete all backstitch?'), body: t('c.removeBody', 'You can undo this.'), confirm: t('delete', 'Delete'), danger: true })) { (await import('./state.js')).checkpoint(); S.design.backstitch = []; (await import('./state.js')).commit(); } } }, '🗑')));
  }
  const ref = S.design.reference;
  if (ref) {
    body.append(h('div', { class: 'p-label' }, t('l.bgSection', 'Background · not stitched')),
      h('div', { class: 'layer-row static' },
        h('button', { class: 'icon-btn eye', 'aria-label': ref.visible === false ? t('l.show', 'Show layer') : t('l.hide', 'Hide layer'), onclick: () => { D.setRef({ visible: ref.visible === false }); } }, ref.visible === false ? '◡' : '👁'),
        h('img', { class: 'lr-thumb img', src: ref.src, alt: '' }),
        h('div', { class: 'lr-name' }, h('b', {}, t('l.reference', 'Reference image')), h('span', { class: 'muted small' }, `${ref.wIn.toFixed(1)} × ${ref.hIn.toFixed(1)} in`)),
        h('span', { class: 'muted', title: t('l.lockTooltip', 'Locked. Adjust to move') }, '🔒'),
        h('button', { class: 'icon-btn', 'aria-label': t('ref.options', 'Reference image options'), onclick: e => D.refMenu(e.currentTarget) }, '⋯')));
  }
}
function layerRow(l, selIds) {
  const on = selIds.includes(l.id);
  const kids = isGroup(l) ? S.design.layers.filter(c => c.parent === l.id) : [];
  const kind = isGroup(l) ? t('l.group', 'Group') : l.kind === 'motif' ? t('l.motif', 'Motif') : l.kind === 'border' ? t('l.border', 'Border') : t('l.drawing', 'Drawing');
  const thumb = h('span', { class: 'lr-thumb' });
  if (!isGroup(l) && l.cells.some(Boolean)) thumb.append(motifCanvas(l, 30, { gap: 0 }));
  else if (isGroup(l)) thumb.textContent = '▣';
  const row = h('div', { class: 'layer-row' + (on ? ' on' : '') + (l.parent ? ' child' : '') + (!visible(l) ? ' hidden-l' : ''), draggable: S.viewOnly ? null : 'true', 'data-id': l.id,
    onclick: e => {
      if (e.target.closest('button,input')) return;
      if (e.shiftKey || e.metaKey || e.ctrlKey) { const ids = on ? selIds.filter(i => i !== l.id) : [...selIds, l.id]; A.selectLayers(ids); }
      else A.selectLayers([l.id]);
    },
    ondblclick: e => { if (!e.target.closest('button')) startRename(row, l); },
    ondragstart: e => { e.dataTransfer.setData('text/layer', l.id); row.classList.add('dragging'); },
    ondragend: () => row.classList.remove('dragging'),
    ondragover: e => { if (e.dataTransfer.types.includes('text/layer')) { e.preventDefault(); const r = row.getBoundingClientRect(); row.classList.toggle('drop-above', e.clientY < r.top + r.height / 2); row.classList.toggle('drop-below', e.clientY >= r.top + r.height / 2); } },
    ondragleave: () => row.classList.remove('drop-above', 'drop-below'),
    ondrop: e => { e.preventDefault(); row.classList.remove('drop-above', 'drop-below'); const id = e.dataTransfer.getData('text/layer'); const r = row.getBoundingClientRect(); A.reorder(id, l.id, e.clientY < r.top + r.height / 2); },
  },
    isGroup(l) ? h('button', { class: 'icon-btn chev', 'aria-label': collapsed.has(l.id) ? t('l.expand', 'Expand') : t('l.collapse', 'Collapse'), onclick: () => { collapsed.has(l.id) ? collapsed.delete(l.id) : collapsed.add(l.id); render(); } }, collapsed.has(l.id) ? '▸' : '▾') : h('span', { class: 'drag-h', title: t('l.dragToReorder', 'Drag to reorder') }, '⋮⋮'),
    h('button', { class: 'icon-btn eye', 'aria-label': l.visible ? t('l.hide', 'Hide layer') : t('l.show', 'Show layer'), disabled: S.viewOnly || null, onclick: () => A.toggleVisible(l) }, l.visible ? '👁' : '◡'),
    thumb,
    h('div', { class: 'lr-name' }, h('b', {}, l.name), h('span', { class: 'muted small' }, kind + (isGroup(l) ? ` · ${t('l.layersN', n => `${n} layers`, kids.length)}` : '') + (!l.visible ? ` · ${t('l.hidden', 'hidden')}` : ''))),
    l.locked ? h('button', { class: 'icon-btn', 'aria-label': t('l.unlock', 'Unlock layer'), onclick: () => A.toggleLock(l) }, '🔒') : null,
    S.viewOnly ? null : h('button', { class: 'icon-btn', 'aria-label': t('l.more', 'More options'), onclick: e => isGroup(l) ? groupMenu(e.currentTarget, l) : rowMenuL(e.currentTarget, l) }, '⋯'));
  return row;
}
function startRename(row, l) {
  if (S.viewOnly) return;
  const nm = row.querySelector('.lr-name b');
  const inp = h('input', { class: 'input mini', value: l.name, 'aria-label': t('l.namePh', 'Layer name') });
  nm.replaceWith(inp); inp.focus(); inp.select();
  const done = ok => { if (ok && inp.value.trim()) A.renameLayer(l, inp.value.trim()); else render(); };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); });
  inp.addEventListener('blur', () => done(true));
}
function rowMenuL(anchor, l) {
  const row = anchor.closest('.layer-row');
  menu(anchor, [
    { label: t('l.duplicate', 'Duplicate'), fn: () => A.duplicateLayer(l) },
    { label: t('l.rename', 'Rename'), fn: () => startRename(row, l) },
    l.kind === 'drawing' ? { label: t('l.split', 'Split'), fn: () => A.splitLayer(l) } : null,
    l.parent ? { label: t('l.removeFromGroup', 'Remove from group'), fn: () => A.removeFromGroup(l) } : null,
    { label: l.locked ? t('l.unlockShort', 'Unlock') : t('l.lock', 'Lock'), fn: () => A.toggleLock(l) },
    { label: t('l.mergeDown', 'Merge down'), fn: () => A.mergeDown(l) },
    { label: t('act.saveAsMotif', 'Save as motif'), disabled: !visible(l), title: !visible(l) ? t('l.saveHidden', 'Show this layer to save it as a motif') : null, fn: () => D.saveMotifDialog(A.layersGrid([l])) },
    '-',
    { label: t('delete', 'Delete'), danger: true, fn: () => A.deleteLayers([l.id]) },
  ].filter(Boolean));
}
function groupMenu(anchor, l) {
  const row = anchor.closest('.layer-row');
  menu(anchor, [
    { label: t('l.rename', 'Rename'), fn: () => startRename(row, l) },
    { label: l.visible ? t('l.hideGroup', 'Hide group') : t('l.showGroup', 'Show group'), fn: () => A.toggleVisible(l) },
    { label: t('l.ungroup', 'Ungroup'), fn: () => A.ungroup(l.id) },
    { label: t('l.mergeGroup', 'Merge group'), fn: () => A.mergeLayers([l.id], l.name) },
    { label: t('act.saveAsMotif', 'Save as motif'), fn: () => { const g = A.layersGrid([l]); g ? D.saveMotifDialog(g) : toast(t('l.saveHiddenGroup', 'Show this group or a layer in it to save it as a motif')); } },
    '-',
    { label: t('l.deleteGroup', 'Delete group'), danger: true, fn: () => A.deleteLayers([l.id]) },
  ]);
}
function panelMenu(anchor) {
  const selIds = S.sel?.type === 'layers' ? S.sel.ids : [];
  const L = S.design.layers;
  const vo = S.viewOnly;
  menu(anchor, [
    { label: t('l.selectAll', 'Select all layers'), disabled: !L.length, fn: () => A.selectLayers(L.filter(l => !l.parent).map(l => l.id)) },
    { label: t('l.groupSel', 'Group'), disabled: vo || selIds.length < 2, title: t('r.groupTwo', 'Select two or more layers to group them'), fn: () => A.groupLayers(selIds) },
    { label: t('l.ungroup', 'Ungroup'), disabled: vo || !(selIds.length === 1 && isGroup(getLayer(selIds[0]) || {})), fn: () => A.ungroup(selIds[0]) },
    { label: t('l.mergeSelected', 'Merge selected'), disabled: vo || selIds.length < 2, fn: () => A.mergeLayers(selIds) },
    { label: t('act.saveAsMotif', 'Save as motif'), disabled: !selIds.length, fn: () => { const g = A.layersGrid(A.selLayers()); g ? D.saveMotifDialog(g) : toast(t('l.saveAsMotifDisabled', 'Select a visible layer to save it as a motif')); } },
    { label: t('l.deleteSelected', 'Delete selected'), disabled: vo || !selIds.length, danger: true, fn: () => A.deleteLayers(selIds) },
    '-',
    { label: t('l.deleteAll', 'Delete all layers…'), disabled: vo || !L.length, danger: true, fn: async () => {
      if (await confirmDialog({ title: t('l.deleteAllQ', 'Delete all layers?'), body: t('l.deleteAllBody', n => `This removes ${n} layers and all backstitch. You can undo it.`, L.length), confirm: t('l.deleteAllC', 'Delete all layers'), danger: true })) { A.deleteAllLayers(); toast(t('l.allDeleted', 'All layers deleted')); }
    } },
  ]);
}
