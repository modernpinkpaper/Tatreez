// Pop-ups: canvas size, fabric, replace color, save/edit motif, repeat, arrange, center, reference photo.
import { S, emit, checkpoint, commit, getLayer, isGroup, touch, fitDrawing, composite, checklistDone, setColor } from './state.js';
import * as A from './actions.js';
import { CONFIG } from '../config.js';
import { Account, LS } from '../store.js';
import { color, COLORS, FABRICS, FABRIC_COLORS, spi, sortByNumber } from '../colors.js';
import { motifCanvas } from '../draw.js';
import { t, fmt } from '../i18n.js';
import { $, h, modal, popover, toast, confirmDialog, upgradeDialog, menu, closePopovers } from '../ui.js';
import { center, fit } from './render.js';

export const isPro = () => Account.isPro();
export function onPlaced(m) { checklistDone('placedMotif'); }

// ---------- canvas size ----------
export function canvasSizePopover(anchor) {
  if (!isPro()) {
    const box = h('div', { class: 'pop-pad', style: { width: '300px' } }, h('b', {}, t('cs.title', 'Canvas size')),
      h('p', { class: 'small muted' }, `${S.design.w} × ${S.design.h} ${t('st.stitches', 'stitches')} · ${(S.design.w / spi(S.design.fabric)).toFixed(1)} × ${(S.design.h / spi(S.design.fabric)).toFixed(1)} in`),
      h('p', { class: 'small' }, t('cs.locked', 'Resizing the canvas is a Pro feature.')),
      h('button', { class: 'btn btn-primary btn-sm', onclick: () => { p.close(); upgradeDialog('canvas'); } }, t('up.title', 'Upgrade to Pro')),
      h('hr'), fabricSection(f => { if (S.viewOnly) return; checkpoint(); Object.assign(S.design.fabric, f); commit(); p.close(); }));
    const p = popover(anchor, box);
    return;
  }
  const d = S.design;
  let W = d.w, H = d.h, unit = LS.get('unit', 'in'), anchorPos = 'c';
  const fab = { ...d.fabric };
  const box = h('form', { class: 'pop-pad cs-pop', onsubmit: e => { e.preventDefault(); apply(); } });
  const draw = () => {
    const per = spi(fab) / (unit === 'cm' ? 2.54 : 1);
    box.innerHTML = '';
    // number fields update the others in place (no rebuild), so typing and clicking between them never loses focus
    const wSt = h('input', { class: 'input', type: 'number', min: CONFIG.minCanvas, max: CONFIG.pro.maxCanvas, value: W, oninput: e => { W = Math.round(+e.target.value || 0); refresh(e.target); } });
    const hSt = h('input', { class: 'input', type: 'number', min: CONFIG.minCanvas, max: CONFIG.pro.maxCanvas, value: H, oninput: e => { H = Math.round(+e.target.value || 0); refresh(e.target); } });
    const wIn = h('input', { class: 'input', type: 'number', step: '0.1', value: (W / per).toFixed(1), oninput: e => { W = Math.round(+e.target.value * per); refresh(e.target); } });
    const hIn = h('input', { class: 'input', type: 'number', step: '0.1', value: (H / per).toFixed(1), oninput: e => { H = Math.round(+e.target.value * per); refresh(e.target); } });
    const sum = h('div', { class: 'small muted' }), errEl = h('div', { class: 'form-error' }), remEl = h('div', { class: 'warn small' });
    const go = h('button', { class: 'btn btn-primary' });
    const refresh = (src) => {
      const err = W < CONFIG.minCanvas || H < CONFIG.minCanvas ? t('cs.min', n => `Minimum size is ${n} stitches per side.`, CONFIG.minCanvas)
        : W > CONFIG.pro.maxCanvas || H > CONFIG.pro.maxCanvas ? t('cs.max', n => `Maximum size is ${n} stitches per side.`, CONFIG.pro.maxCanvas) : '';
      const removed = err ? 0 : willRemove(W, H, anchorPos);
      if (src !== wSt) wSt.value = W; if (src !== hSt) hSt.value = H;
      if (src !== wIn) wIn.value = (W / per).toFixed(1); if (src !== hIn) hIn.value = (H / per).toFixed(1);
      sum.textContent = `${W} × ${H} ${t('st.stitches', 'stitches')} · ${(W / per).toFixed(1)} × ${(H / per).toFixed(1)} ${unit} · ${FABRICS.find(f => f.id === fab.preset)?.label || ''}`;
      errEl.textContent = err; errEl.hidden = !err;
      remEl.textContent = removed ? t('cs.removed', n => `${n} stitches will be removed`, removed) : ''; remEl.hidden = !removed;
      go.className = 'btn ' + (removed ? 'btn-danger' : 'btn-primary'); go.disabled = !!err;
      go.textContent = removed ? t('cs.confirmClip', 'Remove and resize') : t('cs.resize', 'Resize');
    };
    box.append(h('b', {}, t('cs.title', 'Canvas size')),
      h('div', { class: 'p-label' }, t('cs.stitches', 'Size in stitches')),
      h('div', { class: 'row2' }, h('label', {}, t('cs.width', 'Width'), wSt), h('label', {}, t('cs.height', 'Height'), hSt)),
      h('div', { class: 'small muted' }, t('cs.stitchesHelper', 'Changing stitches updates the finished size below.')),
      h('div', { class: 'p-label' }, t('cs.finished', 'Finished size'),
        h('span', { class: 'seg mini' }, ...['in', 'cm'].map(u => h('button', { type: 'button', class: unit === u ? 'on' : '', onclick: () => { unit = u; LS.set('unit', u); draw(); } }, u)))),
      h('div', { class: 'row2' }, h('label', {}, `${t('cs.width', 'Width')} (${unit})`, wIn), h('label', {}, `${t('cs.height', 'Height')} (${unit})`, hIn)),
      h('div', { class: 'small muted' }, t('cs.finishedHelper', 'Typing a size converts it to stitches using this fabric. The design itself never changes when you switch fabric.')),
      fabricSection(f => { Object.assign(fab, f); draw(); }, fab),
      h('div', { class: 'p-label' }, t('cs.anchor', 'Anchor: where the current design sits in the new canvas')),
      h('div', { class: 'anchor-grid' }, ...['nw', 'n', 'ne', 'w', 'c', 'e', 'sw', 's', 'se'].map(k => h('button', { type: 'button', class: anchorPos === k ? 'on' : '', 'aria-label': k, onclick: () => { anchorPos = k; draw(); } }, anchorPos === k ? '●' : '·'))),
      h('button', { type: 'button', class: 'link-btn small', onclick: () => { const b = A.layersGrid(S.design.layers.filter(l => !l.parent)); if (b) { W = Math.max(CONFIG.minCanvas, b.w); H = Math.max(CONFIG.minCanvas, b.h); anchorPos = 'fit'; draw(); } } }, t('cs.fitToDesign', 'Fit to design')),
      sum, errEl, remEl,
      h('div', { class: 'modal-actions' }, h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => p.close() }, t('cancel', 'Cancel')), go));
    refresh();
  };
  const apply = () => {
    if (W < CONFIG.minCanvas || H < CONFIG.minCanvas || W > CONFIG.pro.maxCanvas || H > CONFIG.pro.maxCanvas) return;
    checkpoint();
    resizeCanvas(W, H, anchorPos);
    Object.assign(S.design.fabric, fab);
    commit(); p.close(); fit();
  };
  draw();
  const p = popover(anchor, box);
}
function offsets(W, H, a) {
  const d = S.design;
  if (a === 'fit') { const b = A.layersGrid(d.layers.filter(l => !l.parent)); return b ? [-b.x + Math.floor((W - b.w) / 2), -b.y + Math.floor((H - b.h) / 2)] : [0, 0]; }
  const dx = a.includes('w') ? 0 : a.includes('e') ? W - d.w : Math.floor((W - d.w) / 2);
  const dy = a.includes('n') ? 0 : a.includes('s') ? H - d.h : Math.floor((H - d.h) / 2);
  return [dx, dy];
}
function willRemove(W, H, a) {
  const d = S.design, [dx, dy] = offsets(W, H, a); let n = 0;
  composite().forEach((v, i) => { if (!v) return; const x = i % d.w + dx, y = ((i / d.w) | 0) + dy; if (x < 0 || y < 0 || x >= W || y >= H) n++; });
  return n;
}
export function resizeCanvas(W, H, a = 'c') {
  const d = S.design, [dx, dy] = offsets(W, H, a);
  d.layers.forEach(l => { if (!isGroup(l)) { l.x += dx; l.y += dy; } });
  d.backstitch = d.backstitch.map(b => ({ ...b, x1: b.x1 + dx, x2: b.x2 + dx, y1: b.y1 + dy, y2: b.y2 + dy })).filter(b => [b.x1, b.x2].every(v => v >= 0 && v <= W) && [b.y1, b.y2].every(v => v >= 0 && v <= H));
  if (d.reference) { d.reference.x += dx; d.reference.y += dy; }
  d.w = W; d.h = H;
  // crop layers to canvas
  d.layers.forEach(l => {
    if (isGroup(l)) return;
    if (l.kind === 'drawing' && l.name === 'Drawing') { fitDrawing(l); return; }
    const x0 = Math.max(0, l.x), y0 = Math.max(0, l.y), x1 = Math.min(W, l.x + l.w), y1 = Math.min(H, l.y + l.h);
    if (x0 === l.x && y0 === l.y && x1 === l.x + l.w && y1 === l.y + l.h) return;
    if (x1 <= x0 || y1 <= y0) { l.cells = []; l.w = 0; l.h = 0; return; }
    const nw = x1 - x0, nh = y1 - y0, cells = new Array(nw * nh);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) cells[y * nw + x] = l.cells[(y0 - l.y + y) * l.w + (x0 - l.x + x)];
    Object.assign(l, { x: x0, y: y0, w: nw, h: nh, cells });
  });
  d.layers = d.layers.filter(l => isGroup(l) || l.w > 0);
  S.sel = null; touch();
}
function fabricSection(onChange, fab = S.design.fabric) {
  const cur = FABRICS.find(f => f.id === fab.preset) || FABRICS[2];
  const wrap = h('div', {},
    h('div', { class: 'p-label' }, t('fab.section', 'Fabric')),
    h('select', { class: 'input', onchange: e => { const f = FABRICS.find(x => x.id === e.target.value); onChange({ preset: f.id, count: f.id === 'custom' ? fab.count : f.count, over: f.over }); } },
      ...['aida', 'linen', 'waste', 'custom'].map(k => h('optgroup', { label: { aida: 'Aida', linen: t('fab.linen', 'Linen or evenweave'), waste: t('fab.waste', 'Waste canvas'), custom: t('fab.custom', 'Custom') }[k] },
        ...FABRICS.filter(f => f.kind === k).map(f => h('option', { value: f.id, selected: f.id === cur.id || null }, f.label))))));
  if (cur.kind === 'linen') wrap.append(h('label', { class: 'small' }, t('fab.over', 'Stitch over'), ' ', h('select', { class: 'input mini', onchange: e => onChange({ over: +e.target.value }) }, h('option', { value: 1, selected: fab.over === 1 || null }, '1'), h('option', { value: 2, selected: fab.over !== 1 || null }, '2')), ' ', t('fab.threads', 'threads')));
  if (cur.kind === 'custom') wrap.append(h('label', { class: 'small' }, t('fab.custom', 'Stitches per inch'), ' ', h('input', { class: 'input mini', type: 'number', min: 4, max: 60, value: fab.count, onchange: e => { const v = +e.target.value; if (v < 4 || v > 60) return toast(t('fab.customInvalid', 'Enter a count from 4 to 60.')); onChange({ count: v }); } })));
  return wrap;
}

// ---------- fabric color ----------
export function fabricColorPopover(anchor) {
  const d = S.design;
  const box = h('div', { class: 'pop-pad', style: { width: '290px' } },
    h('b', {}, t('fc.title', 'Fabric color')),
    h('p', { class: 'small muted' }, t('fc.helper', 'Preview your design on the fabric you plan to stitch on. Your pattern stays the same.')),
    h('div', { class: 'fabric-swatches' }, ...FABRIC_COLORS.map(f => h('button', { class: 'fab-sw' + (d.fabric.color.toUpperCase() === f.hex ? ' on' : ''), style: { background: f.hex }, title: f.name, 'aria-label': t('fc.fabric', n => `Fabric: ${n}`, f.name),
      onclick: () => { setFabric(f.hex, f.id); p.close(); } }))),
    h('label', { class: 'small row-c' }, t('fc.custom', 'Custom'), h('input', { type: 'color', value: d.fabric.color, onchange: e => { setFabric(e.target.value.toUpperCase(), 'custom'); p.close(); } })),
    h('hr'),
    fabricSection(f => { if (S.viewOnly) return; checkpoint(); Object.assign(S.design.fabric, f); commit(); p.close(); }));
  const p = popover(anchor, box);
}
function setFabric(hex, id) { if (S.viewOnly) return; checkpoint(); S.design.fabric.color = hex; S.design.fabric.colorId = id; commit(); }
export const fabricName = () => FABRIC_COLORS.find(f => f.hex === S.design.fabric.color.toUpperCase())?.name || S.design.fabric.color;

// ---------- replace color ----------
export function replaceDialog(from) {
  let to = null, scope = S.sel ? 'selection' : 'whole', q = '';
  const f = color(from);
  const box = h('div', { class: 'modal-body' });
  const draw = () => {
    box.innerHTML = '';
    const inUse = composite().includes(to) || S.design.backstitch.some(b => b.c === to);
    let list = COLORS.filter(c => c.id !== from); if (q) list = list.filter(c => c.number.toLowerCase().includes(q) || c.name.toLowerCase().includes(q));
    box.append(
      h('div', { class: 'replace-row' }, h('div', {}, h('div', { class: 'small muted' }, t('rc.from', 'Being replaced')), h('span', { class: 'sw big', style: { background: f.hex } }), h('b', {}, f.number), ' ', f.name),
        h('span', { class: 'arrow' }, '→'),
        h('div', {}, h('div', { class: 'small muted' }, t('rc.pickNew', 'Pick the new color')), to ? [h('span', { class: 'sw big', style: { background: color(to).hex } }), h('b', {}, color(to).number), ' ', color(to).name] : h('span', { class: 'muted' }, t('rc.noNew', 'Pick a color below')))),
      h('div', { class: 'p-label' }, t('rc.scope', 'Replace in')),
      h('div', { class: 'seg' }, h('button', { class: scope === 'whole' ? 'on' : '', onclick: () => { scope = 'whole'; draw(); } }, t('rc.whole', 'Whole design')),
        h('button', { class: scope === 'selection' ? 'on' : '', disabled: !S.sel || null, onclick: () => { scope = 'selection'; draw(); } }, t('rc.selection', 'Selection only'))),
      !S.sel ? h('div', { class: 'small muted' }, t('rc.selHint', 'Select an area first to replace only part of the design.')) : null,
      to && inUse ? h('div', { class: 'notice small' }, t('rc.merge', n => `${n} is already in your design. The two colors will merge into one.`, `DMC ${color(to).number}`)) : null,
      h('input', { class: 'input', placeholder: t('c.search', 'Search by name or DMC number…'), value: q, oninput: e => { q = e.target.value.toLowerCase(); const pos = e.target.selectionStart; draw(); const i = box.querySelector('input'); i.focus(); i.setSelectionRange(pos, pos); } }),
      h('div', { class: 'swatches small-sw' }, ...list.sort(sortByNumber).map(c => h('button', { class: 'swatch' + (c.id === to ? ' on' : ''), style: { background: c.hex }, title: `DMC ${c.number} ${c.name}`, onclick: () => { to = c.id; draw(); } }))),
      h('div', { class: 'modal-actions' }, h('button', { class: 'btn btn-ghost', onclick: () => m.close() }, t('cancel', 'Cancel')),
        h('button', { class: 'btn btn-primary', disabled: !to || null, onclick: () => { const n = A.replaceColor(from, to, scope); m.close(); toast(t('rc.applied', (a, b) => `Replaced ${a} with ${b}`, `DMC ${f.number}`, `DMC ${color(to).number}`) + ` · ${fmt(n)} st`); } }, t('rc.apply', 'Apply'))));
  };
  draw();
  const m = modal(box, { title: t('rc.title', 'Replace color'), wide: true });
}

// ---------- save / edit motif ----------
export function saveMotifDialog(grid) {
  if (!grid) return toast(t('r.saveNeedsStitches', 'Select some stitches first'));
  const name = h('input', { class: 'input', placeholder: t('motif.untitled', 'Untitled motif') });
  const prev = h('div', { class: 'save-prev' }); prev.append(motifCanvas(grid, 140));
  const m = modal(h('form', { class: 'modal-body', onsubmit: async e => {
    e.preventDefault();
    const btn = e.target.querySelector('.btn-primary'); btn.textContent = t('saving', 'Saving…'); btn.disabled = true;
    const mo = await A.saveAsMotif(name.value.trim(), grid);
    m.close();
    const P = await import('./panels.js'); await P.loadMyMotifs(); P.render();
    toast(t('motif.saved', n => `Saved "${n}" to My Motifs`, mo.name), { action: { label: t('motif.view', 'View in My Motifs'), fn: () => P.showMine() } });
  } }, prev, h('div', { class: 'small muted center' }, `${grid.w} × ${grid.h} · ${fmt(grid.cells.filter(Boolean).length)} ${t('st.stitches', 'stitches')}`),
    h('label', { class: 'field' }, t('motif.name', 'Name')), name,
    h('p', { class: 'small muted' }, t('motif.notice', 'Your selection stays on the canvas — this adds a copy to My Motifs.')),
    h('div', { class: 'modal-actions' }, h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => m.close() }, t('cancel', 'Cancel')), h('button', { class: 'btn btn-primary' }, t('save', 'Save')))),
  { title: t('act.saveAsMotif', 'Save as motif') });
}
export function editMotif(mo, done) {
  const { MyMotifs } = { MyMotifs: null };
  let grid = { w: mo.w, h: mo.h, cells: [...mo.cells] };
  let erase = false, dirty = false;
  const cv = h('canvas', { class: 'edit-cv' });
  const s = Math.max(8, Math.floor(360 / Math.max(grid.w, grid.h)));
  const redraw = () => {
    cv.width = grid.w * s; cv.height = grid.h * s; const g = cv.getContext('2d');
    g.fillStyle = S.design.fabric.color; g.fillRect(0, 0, cv.width, cv.height);
    grid.cells.forEach((v, i) => { if (v) { g.fillStyle = color(v).hex; g.fillRect((i % grid.w) * s + 1, ((i / grid.w) | 0) * s + 1, s - 2, s - 2); } });
    g.strokeStyle = 'rgba(0,0,0,.08)'; for (let x = 0; x <= grid.w; x++) { g.beginPath(); g.moveTo(x * s + .5, 0); g.lineTo(x * s + .5, cv.height); g.stroke(); } for (let y = 0; y <= grid.h; y++) { g.beginPath(); g.moveTo(0, y * s + .5); g.lineTo(cv.width, y * s + .5); g.stroke(); }
  };
  let down = false;
  const paintAt = e => { const r = cv.getBoundingClientRect(); const x = Math.floor((e.clientX - r.left) / r.width * grid.w), y = Math.floor((e.clientY - r.top) / r.height * grid.h); if (x < 0 || y < 0 || x >= grid.w || y >= grid.h) return; grid.cells[y * grid.w + x] = erase ? null : S.color; dirty = true; redraw(); };
  cv.addEventListener('pointerdown', e => { down = true; cv.setPointerCapture(e.pointerId); paintAt(e); });
  cv.addEventListener('pointermove', e => down && paintAt(e));
  cv.addEventListener('pointerup', () => down = false);
  redraw();
  const store = async (asCopy) => {
    if (!grid.cells.some(Boolean)) return toast(t('edit.emptyReason', 'Draw at least one stitch first'));
    if (!dirty && !asCopy) return toast(t('edit.unchanged', 'Nothing has changed yet'));
    const { MyMotifs: MM } = await import('../store.js');
    const out = { ...mo, w: grid.w, h: grid.h, cells: grid.cells, colors: [...new Set(grid.cells.filter(Boolean))], stitches: grid.cells.filter(Boolean).length };
    if (asCopy) { out.id = 'my-' + Date.now().toString(36); out.name = t('edit.copyName', n => `${n} copy`, mo.name); out.createdAt = Date.now(); }
    await MM.save(out); m.close(); toast(t('edit.saved', 'Motif saved')); done && done();
  };
  const tb = h('div', { class: 'row-c' },
    h('button', { class: 'btn btn-sm ' + (!erase ? 'btn-primary' : 'btn-ghost'), onclick: e => { erase = false; tb.querySelectorAll('.btn').forEach(b => b.className = 'btn btn-sm btn-ghost'); e.currentTarget.className = 'btn btn-sm btn-primary'; } }, '✕ ' + t('tool.stitch', 'Stitch')),
    h('button', { class: 'btn btn-sm btn-ghost', onclick: e => { erase = true; tb.querySelectorAll('.btn').forEach(b => b.className = 'btn btn-sm btn-ghost'); e.currentTarget.className = 'btn btn-sm btn-primary'; } }, '⌫ ' + t('tool.eraser', 'Eraser')),
    h('span', { class: 'sw', style: { background: color(S.color).hex } }), h('span', { class: 'small muted' }, `DMC ${color(S.color).number} — ${t('edit.colorHint', 'change color in the Colors panel')}`));
  const m = modal(h('div', { class: 'modal-body' }, tb, h('div', { class: 'edit-wrap' }, cv),
    h('div', { class: 'modal-actions' },
      h('button', { class: 'btn btn-ghost', onclick: async () => { if (!dirty || await confirmDialog({ title: t('edit.discardTitle', 'Discard your changes?'), body: t('edit.discardBody', 'The motif stays as it was.'), confirm: t('edit.discard', 'Discard'), cancel: t('edit.keep', 'Keep editing'), danger: true })) m.close(); } }, t('cancel', 'Cancel')),
      h('button', { class: 'btn btn-ghost', onclick: () => store(true) }, t('edit.saveCopy', 'Save as copy')),
      h('button', { class: 'btn btn-primary', onclick: () => store(false) }, t('save', 'Save')))),
  { title: t('edit.bar', 'Editing motif') + ' · ' + mo.name, wide: true });
}

// ---------- repeat border ----------
export function repeatPopover(anchor) {
  const ls = A.selLayers();
  if (ls.length !== 1 || isGroup(ls[0])) return toast(t('r.repeatOneMotif', 'Select one motif to repeat it as a border'));
  let l = ls[0];
  checkpoint();
  let src = l.border ? l.border.src : { w: l.w, h: l.h, cells: [...l.cells] };
  if (l.border) {
    const expect = A.buildBorder(src, l.border);
    if (expect.cells.join() !== l.cells.join()) { toast(t('rep.converted', 'This border is now regular stitches, so its repeats can\'t be changed.')); l.border = null; src = { w: l.w, h: l.h, cells: [...l.cells] }; }
  }
  const opt = l.border ? { ...l.border } : { dir: 'h', count: 2, gap: 0 };
  const orig = { x: l.x, y: l.y, w: l.w, h: l.h, cells: l.cells, kind: l.kind, name: l.name, border: l.border };
  const apply = () => {
    const cap = A.maxRepeats(src, opt.dir, opt.gap, l);
    opt.count = Math.max(1, Math.min(opt.count, cap));
    const g = A.buildBorder(src, opt);
    Object.assign(l, { w: g.w, h: g.h, cells: g.cells, kind: 'border', border: { ...opt, src } });
    touch(); emit(); draw(cap);
  };
  const box = h('div', { class: 'pop-pad', style: { width: '280px' } });
  const step = (k, d) => () => { opt[k] = Math.max(k === 'gap' ? 0 : 1, opt[k] + d); apply(); };
  const draw = (cap) => {
    box.innerHTML = '';
    box.append(h('b', {}, t('rep.title', 'Repeat')),
      h('div', { class: 'p-label' }, t('rep.dir', 'Repeat direction')),
      h('div', { class: 'seg' }, h('button', { class: opt.dir === 'h' ? 'on' : '', onclick: () => { opt.dir = 'h'; apply(); } }, t('rep.h', 'Horizontal')), h('button', { class: opt.dir === 'v' ? 'on' : '', onclick: () => { opt.dir = 'v'; apply(); } }, t('rep.v', 'Vertical'))),
      h('div', { class: 'stepper' }, h('span', {}, t('rep.count', 'Repeats')), h('button', { 'aria-label': t('rep.less', 'Less repeats'), onclick: step('count', -1) }, '−'), h('b', {}, opt.count), h('button', { 'aria-label': t('rep.more', 'More repeats'), onclick: step('count', 1) }, '+')),
      h('div', { class: 'stepper' }, h('span', {}, t('rep.gap', 'Gap')), h('button', { onclick: step('gap', -1) }, '−'), h('b', {}, opt.gap), h('button', { onclick: step('gap', 1) }, '+')),
      h('button', { class: 'btn btn-ghost btn-sm', onclick: () => { opt.count = A.maxRepeats(src, opt.dir, opt.gap, l); apply(); } }, t('rep.extend', 'Extend to edge')),
      cap && opt.count >= cap ? h('div', { class: 'small muted' }, t('rep.capped', n => `Only ${n} repeats fit on the canvas`, cap)) : null,
      h('div', { class: 'modal-actions' },
        h('button', { class: 'btn btn-ghost', onclick: () => { Object.assign(l, orig); touch(); emit(); p.close(); } }, t('cancel', 'Cancel')),
        h('button', { class: 'btn btn-primary', onclick: () => { commit(); p.close(); toast(orig.border ? t('rep.updated', 'Border updated') : t('rep.added', 'Border added as one layer'), { action: { label: t('undo', 'Undo'), fn: async () => (await import('./state.js')).undo() } }); } }, t('done', 'Done'))));
  };
  apply();
  const p = popover(anchor, box);
}

// ---------- arrange & center ----------
export function arrangeDialog() {
  let ls = A.selLayers().filter(l => !isGroup(l));
  if (ls.length < 2) ls = S.design.layers.filter(l => !l.parent && !isGroup(l) && l.kind !== 'drawing');
  if (ls.length < 2) return toast(t('ar.need', 'Place two or more motifs to arrange them.'));
  checkpoint();
  const start = ls.map(l => ({ l, x: l.x, y: l.y }));
  const startSize = { w: S.design.w, h: S.design.h };
  const o = { layout: 'grid', cols: 0, space: 4, margin: 6 };
  const box = h('div', { class: 'modal-body' });
  const preview = () => {
    const r = A.arrangePositions(ls, o);
    ls.forEach((l, i) => { l.x = r.pos[i].x; l.y = r.pos[i].y; }); touch(); emit();
    return r;
  };
  const draw = () => {
    const r = preview();
    const tooBig = r.needW > S.design.w || r.needH > S.design.h;
    box.innerHTML = '';
    box.append(
      h('div', { class: 'p-label' }, t('ar.layout', 'Layout')),
      h('div', { class: 'seg' }, h('button', { class: o.layout === 'grid' ? 'on' : '', onclick: () => { o.layout = 'grid'; draw(); } }, t('ar.grid', 'Even grid')), h('button', { class: o.layout === 'rows' ? 'on' : '', onclick: () => { o.layout = 'rows'; draw(); } }, t('ar.rows', 'Flowing rows'))),
      h('div', { class: 'p-label' }, t('ar.columns', 'Columns')),
      h('div', { class: 'row-c' }, h('div', { class: 'seg' }, h('button', { class: !o.cols ? 'on' : '', onclick: () => { o.cols = 0; draw(); } }, t('ar.auto', 'Auto')), h('button', { class: o.cols ? 'on' : '', onclick: () => { o.cols = r.cols || 2; draw(); } }, t('ar.custom', 'Custom'))),
        o.cols ? h('input', { class: 'input mini', type: 'number', min: 1, max: ls.length, value: o.cols, 'aria-label': t('ar.colsN', 'Number of columns'), onchange: e => { const v = Math.round(+e.target.value); if (v < 1 || v > ls.length) return toast(t('ar.invalid', n => `Enter a whole number from 1 to ${n}.`, ls.length)); o.cols = v; draw(); } }) : null),
      h('div', { class: 'stepper' }, h('span', {}, t('ar.space', 'Space between motifs')), h('button', { onclick: () => { o.space = Math.max(0, o.space - 1); draw(); } }, '−'), h('b', {}, o.space), h('button', { onclick: () => { o.space++; draw(); } }, '+')),
      h('div', { class: 'stepper' }, h('span', {}, t('ar.margin', 'Margin from edge')), h('button', { onclick: () => { o.margin = Math.max(0, o.margin - 1); draw(); } }, '−'), h('b', {}, o.margin), h('button', { onclick: () => { o.margin++; draw(); } }, '+')),
      h('div', { class: tooBig ? 'warn small' : 'small muted' }, tooBig ? t('ar.tooBig', (a, b) => `Needs ${a} × ${b} stitches. Try fewer columns or less space.`, r.needW, r.needH) : t('ar.fits', (a, b) => `Fits on ${a} × ${b}`, S.design.w, S.design.h)),
      tooBig ? (Math.max(r.needW, r.needH) > CONFIG.pro.maxCanvas ? h('div', { class: 'small warn' }, t('ar.enlargeTooBig', n => `That's larger than the biggest canvas, ${n} × ${n} stitches.`, CONFIG.pro.maxCanvas))
        : h('button', { class: 'btn btn-ghost btn-sm', onclick: () => { resizeCanvas(Math.max(S.design.w, r.needW), Math.max(S.design.h, r.needH), 'nw'); fit(); toast(t('ar.enlarged', (a, b) => `Canvas enlarged to ${a} × ${b}. Cancel puts it back.`, S.design.w, S.design.h)); draw(); } }, t('ar.enlargeTo', (a, b) => `Enlarge canvas to ${a} × ${b}`, Math.max(S.design.w, r.needW), Math.max(S.design.h, r.needH)))) : null,
      h('div', { class: 'small muted' }, t('ar.hint', 'Changes show on the canvas. Nothing is saved until you apply.')),
      h('div', { class: 'modal-actions' }, h('button', { class: 'btn btn-ghost', onclick: cancel }, t('cancel', 'Cancel')), h('button', { class: 'btn btn-primary', onclick: () => { A.keepOnCanvas(ls); done = true; m.close(); commit(); toast(t('ar.arranged', n => `Arranged ${n} motifs`, ls.length), { action: { label: t('undo', 'Undo'), fn: async () => (await import('./state.js')).undo() } }); } }, t('apply', 'Apply'))));
  };
  let done = false;
  const cancel = () => { m.close(); };
  const m = modal(box, { title: t('ar.title', 'Arrange motifs'), cls: 'side-modal', onClose: () => { if (!done) { if (S.design.w !== startSize.w || S.design.h !== startSize.h) { S.design.w = startSize.w; S.design.h = startSize.h; } (async () => { (await import('./state.js')).undo(); fit(); })(); } } });
  draw();
}
export function centerDialog() {
  let ls = A.leafLayers(A.selLayers());
  if (!ls.length) { const ms = S.design.layers.filter(l => !l.parent && !isGroup(l)); if (ms.length === 1) ls = ms; }
  if (!ls.length) return toast(t('ce.need', 'Select one motif to center it.'));
  checkpoint();
  const B0 = A.boxOf(ls), start = ls.map(l => ({ l, x: l.x, y: l.y }));
  let axis = 'both', done = false;
  const box = h('div', { class: 'modal-body' });
  const draw = () => {
    start.forEach(s => { s.l.x = s.x; s.l.y = s.y; });
    const d = S.design;
    const dx = axis !== 'vertical' ? Math.floor((d.w - B0.w) / 2) - B0.x : 0;
    const dy = axis !== 'horizontal' ? Math.floor((d.h - B0.h) / 2) - B0.y : 0;
    ls.forEach(l => { l.x += dx; l.y += dy; }); touch(); emit();
    const B = A.boxOf(ls);
    box.innerHTML = '';
    box.append(h('div', { class: 'p-label' }, t('ce.axis', 'Center')),
      h('div', { class: 'seg' }, ...[['both', t('ce.both', 'Both')], ['horizontal', t('ce.h', 'Left–right')], ['vertical', t('ce.v', 'Top–bottom')]].map(([k, l]) => h('button', { class: axis === k ? 'on' : '', onclick: () => { axis = k; draw(); } }, l))),
      h('div', { class: 'p-label' }, t('ce.remaining', 'Fabric left on each side, in stitches')),
      h('dl', { class: 'kv' }, h('dt', {}, t('ce.left', 'Left')), h('dd', {}, B.x), h('dt', {}, t('ce.right', 'Right')), h('dd', {}, d.w - B.x - B.w), h('dt', {}, t('ce.top', 'Top')), h('dd', {}, B.y), h('dt', {}, t('ce.bottom', 'Bottom')), h('dd', {}, d.h - B.y - B.h)),
      h('div', { class: 'small muted' }, t('ar.hint', 'Changes show on the canvas. Nothing is saved until you apply.')),
      h('div', { class: 'modal-actions' }, h('button', { class: 'btn btn-ghost', onclick: () => m.close() }, t('cancel', 'Cancel')), h('button', { class: 'btn btn-primary', onclick: () => { done = true; m.close(); commit(); toast(t('ce.centered', 'Motif centered'), { action: { label: t('undo', 'Undo'), fn: async () => (await import('./state.js')).undo() } }); } }, t('apply', 'Apply'))));
  };
  const m = modal(box, { title: t('ce.title', 'Center 1 motif'), cls: 'side-modal', onClose: () => { if (!done) { start.forEach(s => { s.l.x = s.x; s.l.y = s.y; }); touch(); emit(); } } });
  draw();
}

// ---------- reference photo ----------
export function setRef(patch, record = true) {
  if (!S.design.reference) return;
  if (record) checkpoint();
  Object.assign(S.design.reference, patch);
  if (record) commit(); else emit();
}
export function refMenu(anchor) {
  const ref = S.design.reference;
  menu(anchor, [
    { label: t('ref.adjust', 'Adjust'), fn: startAdjust },
    { label: t('ref.editCrop', 'Edit crop'), fn: () => referenceWizard({ src: ref.origSrc || ref.src, step: 2, crop: ref.crop }) },
    { label: t('ref.replace', 'Replace'), fn: () => referenceWizard() },
    '-',
    { label: t('ref.remove', 'Remove'), danger: true, fn: async () => { if (await confirmDialog({ title: t('ref.removeTitle', 'Remove reference image?'), body: t('ref.removeBody', 'Your stitches stay.'), confirm: t('ref.remove', 'Remove'), danger: true })) { checkpoint(); S.design.reference = null; commit(); } } },
  ]);
}
export function refPopover(anchor) {
  const ref = S.design.reference; if (!ref) return;
  const box = h('div', { class: 'pop-pad', style: { width: '280px' } },
    h('b', {}, t('ref.title', 'Reference image')),
    h('div', { class: 'small muted' }, `${ref.wIn.toFixed(1)} × ${ref.hIn.toFixed(1)} in · ${Math.round(ref.ws)} × ${Math.round(ref.hs)} ${t('st.stitches', 'stitches')}`),
    h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: ref.visible !== false || null, onchange: e => setRef({ visible: e.target.checked }) }), t('ref.show', 'Show')),
    h('label', { class: 'small' }, t('ref.opacity', 'Opacity'), ' ', h('input', { type: 'range', min: 5, max: 100, value: ref.opacity ?? 50, oninput: e => setRef({ opacity: +e.target.value }, false), onchange: e => setRef({ opacity: +e.target.value }) })),
    h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: ref.gray || null, onchange: e => setRef({ gray: e.target.checked }) }), h('span', {}, t('ref.gray', 'Grayscale'), h('span', { class: 'small muted' }, ' · ' + t('ref.grayHint', 'Judge thread colors without the photo\'s colors')))),
    h('div', { class: 'small muted' }, '🔒 ' + t('ref.locked', 'Locked in place') + ' · ' + t('ref.lockedHint', 'Adjust to move')),
    h('div', { class: 'row-c wrap' },
      h('button', { class: 'btn btn-ghost btn-sm', onclick: () => { p.close(); startAdjust(); } }, t('ref.adjust', 'Adjust')),
      h('button', { class: 'btn btn-ghost btn-sm', onclick: () => { p.close(); referenceWizard({ src: ref.origSrc || ref.src, step: 2, crop: ref.crop }); } }, t('ref.editCrop', 'Edit crop')),
      h('button', { class: 'btn btn-ghost btn-sm', onclick: () => { p.close(); referenceWizard(); } }, t('ref.replace', 'Replace')),
      h('button', { class: 'btn btn-ghost btn-sm danger', onclick: async () => { p.close(); if (await confirmDialog({ title: t('ref.removeTitle', 'Remove reference image?'), body: t('ref.removeBody', 'Your stitches stay.'), confirm: t('ref.remove', 'Remove'), danger: true })) { checkpoint(); S.design.reference = null; commit(); } } }, t('ref.remove', 'Remove'))));
  const p = popover(anchor, box);
}
export let adjustBar = null;
export function startAdjust() {
  const ref = S.design.reference; if (!ref) return;
  checkpoint();
  const before = { ...ref };
  S.refAdjust = true; S.sel = null; emit('ref');
  const stage = $('#stage');
  adjustBar?.remove();
  const per = spi(S.design.fabric);
  const bar = h('div', { class: 'adjust-bar' });
  const draw = () => {
    ref.wIn = ref.ws / per; ref.hIn = ref.hs / per;
    bar.innerHTML = '';
    bar.append(h('b', {}, t('ref.adjusting', 'Adjusting reference image')),
      h('label', {}, 'W ', h('input', { class: 'input mini', type: 'number', step: '0.1', value: ref.wIn.toFixed(1), 'aria-label': t('ref.widthIn', 'Photo width in inches'), onchange: e => { const w = Math.max(1, +e.target.value); const r = ref.ws / ref.hs; ref.ws = w * per; ref.hs = ref.ws / r; emit(); draw(); } }), ' in'),
      h('label', {}, 'H ', h('input', { class: 'input mini', type: 'number', step: '0.1', value: ref.hIn.toFixed(1), 'aria-label': t('ref.heightIn', 'Photo height in inches'), onchange: e => { const hh = Math.max(1, +e.target.value); const r = ref.ws / ref.hs; ref.hs = hh * per; ref.ws = ref.hs * r; emit(); draw(); } }), ' in'),
      h('span', { class: 'small muted', title: t('ref.ratioLocked', 'Aspect ratio locked') }, `🔗 = ${Math.round(ref.ws)} × ${Math.round(ref.hs)} st`),
      h('label', { class: 'small' }, t('ref.opacity', 'Opacity'), h('input', { type: 'range', min: 5, max: 100, value: ref.opacity ?? 50, oninput: e => { ref.opacity = +e.target.value; emit(); } })),
      h('label', { class: 'small check-row' }, h('input', { type: 'checkbox', checked: ref.gray || null, onchange: e => { ref.gray = e.target.checked; emit(); } }), t('ref.gray', 'Grayscale')),
      h('button', { class: 'btn btn-ghost btn-sm', onclick: () => { const d = S.design; const r = ref.ws / ref.hs; if (d.w / d.h > r) { ref.hs = d.h; ref.ws = d.h * r; } else { ref.ws = d.w; ref.hs = d.w / r; } ref.x = (d.w - ref.ws) / 2; ref.y = (d.h - ref.hs) / 2; emit(); draw(); } }, t('ref.fit', 'Fit to canvas')),
      h('button', { class: 'btn btn-ghost btn-sm', onclick: () => { Object.assign(ref, before); emit(); draw(); } }, t('ref.reset', 'Reset')),
      h('span', { class: 'small muted' }, t('ref.hint', 'Drag to move · Drag corners to resize')),
      h('button', { class: 'btn btn-ghost btn-sm', onclick: () => { Object.assign(ref, before); end(false); } }, t('cancel', 'Cancel')),
      h('button', { class: 'btn btn-primary btn-sm', onclick: () => end(true) }, t('done', 'Done')));
  };
  const end = ok => {
    S.refAdjust = null; bar.remove(); adjustBar = null;
    if (ok) { commit(); if (!LS.get('refTipSeen')) { LS.set('refTipSeen', true); toast(t('ref.tip', 'Your photo is locked in place. Stitch right on top of it. Use the Reference chip to show, hide or adjust it.'), { ms: 8000 }); } }
    else { (async () => (await import('./state.js')).undo())(); }
    emit('ref');
  };
  draw();
  bar._redraw = draw;
  stage.append(bar);
  adjustBar = bar;
}

// 3-step wizard: Choose → Crop → Size
export function referenceWizard(opts = {}) {
  if (!isPro()) return upgradeDialog('reference');
  if (S.viewOnly) return toast(t('r.viewOnly', 'You can view this design but not edit it'));
  let step = opts.step || 1, src = opts.src || null, img = null;
  let crop = opts.crop ? { ...opts.crop } : null; // in image pixels {x,y,w,h,shape,rot}
  let mode = 'print', unit = 'in', printW = 8, printH = 10, setW = S.design.w;
  const fab = { ...S.design.fabric };
  const body = h('div', { class: 'modal-body ref-wiz' });
  const stepper = () => h('div', { class: 'wiz-steps' }, ...[t('rw.choose', 'Choose'), t('rw.crop', 'Crop'), t('rw.size', 'Size')].map((l, i) => h('span', { class: step === i + 1 ? 'on' : step > i + 1 ? 'done' : '' }, `${i + 1}. ${l}`)));
  const load = s => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = s; });
  const readFile = async f => {
    if (!f) return;
    if (!/^image\/(jpeg|png|webp|heic|heif|gif)$/.test(f.type)) return toast(t('rw.unsupported', 'That file type isn\'t supported. Try JPEG, PNG, HEIC or WebP.'), { error: true });
    if (f.size > 25 * 1024 * 1024) return toast(t('rw.tooLarge', 'That photo is too large. Up to 25 MB.'), { error: true });
    body.innerHTML = ''; body.append(stepper(), h('p', {}, t('rw.reading', 'Reading your photo…')));
    const s = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); });
    try { img = await load(s); src = await downscale(img); img = await load(src); crop = { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight, shape: 'original', rot: 0 }; step = 2; draw(); }
    catch { toast(t('rw.decodeFailed', 'We couldn\'t read that photo. Try another one, or save it as a JPEG first.'), { error: true }); step = 1; draw(); }
  };
  const draw = async () => {
    body.innerHTML = '';
    body.append(stepper());
    if (step === 1) {
      const inp = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/heic,image/gif', hidden: true, onchange: e => readFile(e.target.files[0]) });
      const drop = h('div', { class: 'drop-zone', ondragover: e => { e.preventDefault(); drop.classList.add('over'); }, ondragleave: () => drop.classList.remove('over'), ondrop: e => { e.preventDefault(); readFile(e.dataTransfer.files[0]); } },
        h('b', {}, t('rw.dropTitle', 'Drag a photo here')), h('span', { class: 'muted' }, t('rw.or', 'or')),
        h('button', { class: 'btn btn-primary', onclick: () => inp.click() }, t('rw.pick', 'Choose from your computer')), inp,
        h('span', { class: 'small muted' }, t('rw.sizeLimit', 'Up to 25 MB')));
      body.append(drop, h('p', { class: 'small muted' }, t('rw.hint', 'You can also paste a screenshot with Ctrl/⌘ + V, or drag a photo straight onto the canvas.')),
        h('p', { class: 'small muted' }, t('rw.attribution', 'Using someone else\'s artwork? Keep a note of the artist so you can credit them if you share your design.')));
      wiz.onPaste = f => readFile(f);
      return;
    }
    if (!img) img = await load(src);
    if (!crop) crop = { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight, shape: 'original', rot: 0 };
    if (step === 2) return drawCrop();
    drawSize();
  };
  function drawCrop() {
    const stage = h('div', { class: 'crop-stage' });
    const maxW = 520, maxH = 340;
    const rotated = crop.rot % 180 !== 0;
    const IW = rotated ? img.naturalHeight : img.naturalWidth, IH = rotated ? img.naturalWidth : img.naturalHeight;
    const sc = Math.min(maxW / IW, maxH / IH);
    const cv = h('canvas', { width: IW * sc, height: IH * sc });
    const g = cv.getContext('2d');
    g.save(); g.translate(cv.width / 2, cv.height / 2); g.rotate(crop.rot * Math.PI / 180); g.drawImage(img, -img.naturalWidth * sc / 2, -img.naturalHeight * sc / 2, img.naturalWidth * sc, img.naturalHeight * sc); g.restore();
    // clamp crop to rotated space
    crop.x = Math.max(0, Math.min(crop.x, IW - 10)); crop.y = Math.max(0, Math.min(crop.y, IH - 10));
    crop.w = Math.min(crop.w, IW - crop.x); crop.h = Math.min(crop.h, IH - crop.y);
    const frame = h('div', { class: 'crop-frame', 'aria-label': t('rw.frame', 'Crop frame') }, ...['nw', 'ne', 'sw', 'se'].map(k => h('span', { class: 'crop-h ' + k, 'data-k': k })));
    const place = () => Object.assign(frame.style, { left: crop.x * sc + 'px', top: crop.y * sc + 'px', width: crop.w * sc + 'px', height: crop.h * sc + 'px' });
    place();
    let dr = null;
    frame.addEventListener('pointerdown', e => { frame.setPointerCapture(e.pointerId); dr = { k: e.target.dataset.k || 'move', sx: e.clientX, sy: e.clientY, c: { ...crop } }; });
    frame.addEventListener('pointermove', e => {
      if (!dr) return; const dx = (e.clientX - dr.sx) / sc, dy = (e.clientY - dr.sy) / sc, c = dr.c;
      if (dr.k === 'move') { crop.x = Math.max(0, Math.min(IW - c.w, c.x + dx)); crop.y = Math.max(0, Math.min(IH - c.h, c.y + dy)); }
      else {
        let x0 = c.x, y0 = c.y, x1 = c.x + c.w, y1 = c.y + c.h;
        if (dr.k.includes('w')) x0 = Math.min(x1 - 10, Math.max(0, c.x + dx)); else x1 = Math.max(x0 + 10, Math.min(IW, x1 + dx));
        if (dr.k.includes('n')) y0 = Math.min(y1 - 10, Math.max(0, c.y + dy)); else y1 = Math.max(y0 + 10, Math.min(IH, y1 + dy));
        if (crop.shape === 'square') { const s = Math.min(x1 - x0, y1 - y0); if (dr.k.includes('w')) x0 = x1 - s; else x1 = x0 + s; if (dr.k.includes('n')) y0 = y1 - s; else y1 = y0 + s; }
        crop.x = x0; crop.y = y0; crop.w = x1 - x0; crop.h = y1 - y0;
      }
      place(); badge.textContent = `${Math.round(crop.w)} × ${Math.round(crop.h)} px`;
    });
    frame.addEventListener('pointerup', () => dr = null);
    stage.append(h('div', { class: 'crop-inner' }, cv, frame));
    const badge = h('span', { class: 'small muted' }, `${Math.round(crop.w)} × ${Math.round(crop.h)} px`);
    const shapeBtn = (k, l) => h('button', { class: crop.shape === k ? 'on' : '', onclick: () => {
      crop.shape = k;
      if (k === 'original') Object.assign(crop, { x: 0, y: 0, w: IW, h: IH });
      if (k === 'square') { const s = Math.min(IW, IH); Object.assign(crop, { x: (IW - s) / 2, y: (IH - s) / 2, w: s, h: s }); }
      drawCrop2();
    } }, l);
    const drawCrop2 = () => { body.innerHTML = ''; body.append(stepper()); drawCrop(); };
    body.append(h('h3', {}, t('rw.cropTitle', 'Crop your photo')), h('p', { class: 'small muted' }, t('rw.cropBody', 'Match the shape of your print, or keep the whole photo.')), stage,
      h('div', { class: 'small muted' }, t('rw.cropCaption', 'Drag to move the frame · Drag corners to resize'), ' · ', badge),
      h('div', { class: 'row-c wrap' }, h('span', { class: 'small' }, t('rw.shape', 'Shape')), h('div', { class: 'seg' }, shapeBtn('original', t('rw.original', 'Original')), shapeBtn('square', t('rw.square', 'Square')), shapeBtn('free', t('rw.free', 'Free'))),
        h('button', { class: 'btn btn-ghost btn-sm', onclick: () => { crop.rot = (crop.rot + 90) % 360; const r = crop.rot % 180 !== 0; Object.assign(crop, { x: 0, y: 0, w: r ? img.naturalHeight : img.naturalWidth, h: r ? img.naturalWidth : img.naturalHeight }); drawCrop2(); } }, '⟳ ' + t('rw.rotate', 'Rotate 90°')),
        h('button', { class: 'btn btn-ghost btn-sm', onclick: () => { Object.assign(crop, { x: 0, y: 0, w: IW, h: IH, shape: 'original' }); drawCrop2(); } }, t('rw.reset', 'Reset'))),
      h('p', { class: 'small muted' }, t('rw.kept', 'Your full photo is kept. You can change the crop later from the Reference menu.')),
      h('div', { class: 'modal-actions' },
        opts.step === 2 ? null : h('button', { class: 'btn btn-ghost', onclick: () => { step = 1; draw(); } }, t('back', 'Back')),
        h('button', { class: 'btn btn-primary', onclick: () => { if (opts.step === 2 && S.design.reference) { saveCrop(); } else { step = 3; draw(); } } }, opts.step === 2 ? t('rw.saveCrop', 'Save crop') : t('rw.next', 'Next: Size'))));
  }
  async function cropped() {
    const rotated = crop.rot % 180 !== 0;
    const IW = rotated ? img.naturalHeight : img.naturalWidth, IH = rotated ? img.naturalWidth : img.naturalHeight;
    const full = document.createElement('canvas'); full.width = IW; full.height = IH;
    const g = full.getContext('2d'); g.translate(IW / 2, IH / 2); g.rotate(crop.rot * Math.PI / 180); g.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    const out = document.createElement('canvas'); out.width = Math.round(crop.w); out.height = Math.round(crop.h);
    out.getContext('2d').drawImage(full, crop.x, crop.y, crop.w, crop.h, 0, 0, out.width, out.height);
    return out.toDataURL('image/jpeg', 0.88);
  }
  async function saveCrop() {
    const ref = S.design.reference; const c = await cropped();
    checkpoint();
    const per = spi(S.design.fabric);
    const ratio = crop.w / crop.h;
    ref.src = c; ref.crop = { ...crop }; ref.hs = ref.ws / ratio; ref.hIn = ref.hs / per;
    commit(); wiz.close();
    toast(t('rw.cropChanged', n => `Crop changed. Height is now ${n} in.`, ref.hIn.toFixed(1)), { action: { label: t('undo', 'Undo'), fn: async () => (await import('./state.js')).undo() } });
  }
  function drawSize() {
    const ratio = crop.w / crop.h, per = spi(fab), d = S.design;
    const presets = [[4, 6], [5, 7], [8, 10], [11, 14], [12, 16]];
    let ws, hs;
    if (mode === 'print') { const w = printW, hh = w / ratio; ws = Math.round(w * per); hs = Math.round(hh * per); }
    else if (mode === 'fit') { if (d.w / d.h > ratio) { hs = d.h; ws = Math.round(d.h * ratio); } else { ws = d.w; hs = Math.round(d.w / ratio); } }
    else { ws = setW; hs = Math.round(setW / ratio); }
    const tooBig = ws > d.w || hs > d.h;
    const invalid = ws < per || ws > CONFIG.pro.maxCanvas || hs > CONFIG.pro.maxCanvas;
    body.append(h('h3', {}, t('rw.sizeTitle', 'How big is this photo in real life?')), h('p', { class: 'small muted' }, t('rw.sizeBody', 'This sets how many stitches it covers.')),
      h('div', { class: 'seg' }, ...[['print', t('rw.print', 'Match a print size')], ['fit', t('rw.fit', 'Fit to my canvas')], ['stitches', t('rw.setStitches', 'Set stitches')]].map(([k, l]) => h('button', { class: mode === k ? 'on' : '', onclick: () => { mode = k; draw(); } }, l, k === 'print' ? h('span', { class: 'badge-free' }, t('rw.recommended', 'Recommended')) : null))));
    if (mode === 'print') body.append(h('div', { class: 'chips-row' }, ...presets.map(([a, b]) => { const [w] = ratio >= 1 ? [Math.max(a, b)] : [Math.min(a, b)]; return h('button', { class: 'chip-sm' + (printW === w ? ' on' : ''), onclick: () => { printW = w; draw(); } }, `${ratio >= 1 ? Math.max(a, b) : Math.min(a, b)} × ${ratio >= 1 ? Math.min(a, b) : Math.max(a, b)} in`); }),
      h('label', { class: 'small' }, t('rw.custom', 'Custom'), ' ', h('input', { class: 'input mini', type: 'number', step: '0.5', min: 1, value: unit === 'cm' ? (printW * 2.54).toFixed(1) : printW, onchange: e => { printW = Math.max(1, +e.target.value / (unit === 'cm' ? 2.54 : 1)); draw(); } }), ' ',
        h('select', { class: 'input mini', onchange: e => { unit = e.target.value; draw(); } }, h('option', { value: 'in', selected: unit === 'in' || null }, 'in'), h('option', { value: 'cm', selected: unit === 'cm' || null }, 'cm')), ' ', t('rw.widthWord', 'wide'), ' · ', h('span', { class: 'muted' }, t('rw.ratioLocked', 'Height follows your crop')))));
    if (mode === 'stitches') body.append(h('label', { class: 'small' }, t('cs.width', 'Width'), ' ', h('input', { class: 'input mini', type: 'number', value: setW, onchange: e => { setW = Math.max(4, Math.round(+e.target.value)); draw(); } }), ' st'));
    body.append(fabricSection(f => { Object.assign(fab, f); draw(); }, fab),
      h('div', { class: 'summary-line' }, `${(ws / per).toFixed(1)} × ${(hs / per).toFixed(1)} in · ${fab.count}-count = `, h('b', {}, `${ws} × ${hs} ${t('st.stitches', 'stitches')}`)),
      h('div', { class: 'small muted' }, t('rw.detail', 'Fewer stitches means less detail. Same photo on other fabrics:'), ' ', ...[11, 14, 18].filter(c => c !== fab.count).map(c => h('button', { class: 'link-btn small', onclick: () => { Object.assign(fab, { preset: 'aida' + c, count: c, over: 1 }); draw(); } }, ` ${c} ct ${Math.round(ws / per * c)} × ${Math.round(hs / per * c)} `))),
      invalid ? h('div', { class: 'form-error' }, t('rw.invalid', n => `Use at least 1 in on each side and up to ${n} stitches.`, CONFIG.pro.maxCanvas)) : null);
    let resize = tooBig;
    if (tooBig && !invalid) {
      body.append(h('div', { class: 'notice' }, h('b', {}, t('rw.canvasTitle', (a, b) => `Your canvas is ${a} × ${b}`, d.w, d.h)),
        h('label', { class: 'check-row' }, h('input', { type: 'radio', name: 'rz', checked: true, onchange: () => resize = true }), t('rw.resize', 'Resize canvas to fit photo'), h('span', { class: 'small muted' }, ` ${Math.max(ws, d.w)} × ${Math.max(hs, d.h)}`)),
        h('label', { class: 'check-row' }, h('input', { type: 'radio', name: 'rz', onchange: () => resize = false }), t('rw.keep', (a, b) => `Keep canvas ${a} × ${b}`, d.w, d.h), h('span', { class: 'small muted' }, ' · ' + t('rw.keepDetail', 'center the photo'))),
        h('div', { class: 'small muted' }, t('rw.note', 'Resizing adds empty rows and columns around your stitches. Nothing you\'ve stitched moves.'))));
    }
    body.append(h('p', { class: 'small muted' }, t('rw.never', 'The photo is never stitched, counted or exported in your pattern.')),
      h('div', { class: 'modal-actions' }, h('button', { class: 'btn btn-ghost', onclick: () => { step = 2; draw(); } }, t('back', 'Back')),
        h('button', { class: 'btn btn-primary', disabled: invalid || null, onclick: async () => {
          const c = await cropped();
          checkpoint();
          if (fab.preset !== S.design.fabric.preset || fab.count !== S.design.fabric.count) Object.assign(S.design.fabric, fab);
          if (tooBig && resize) resizeCanvas(Math.max(ws, d.w), Math.max(hs, d.h), 'nw');
          const dd = S.design;
          S.design.reference = { src: c, origSrc: src, crop: { ...crop }, ws, hs, wIn: ws / per, hIn: hs / per, x: Math.round((dd.w - ws) / 2), y: Math.round((dd.h - hs) / 2), opacity: 50, gray: false, visible: true };
          commit(); fit(); wiz.close();
          toast(t('rw.placed', (a, b) => `Photo placed: ${a} × ${b} stitches. It's behind the grid and never part of your pattern.`, ws, hs), { action: { label: t('undo', 'Undo'), fn: async () => (await import('./state.js')).undo() } });
        } }, t('rw.place', 'Place photo'))));
  }
  const wiz = modal(body, { title: t('rw.title', 'Add reference image'), wide: true, onClose: () => { wiz.onPaste = null; currentWizard = null; } });
  currentWizard = wiz;
  draw();
  if (opts.file) readFile(opts.file);
  return wiz;
}
export let currentWizard = null;
async function downscale(im, max = 2000) {
  const s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
  const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
  c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.9);
}
