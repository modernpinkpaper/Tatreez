// Studio boot + top bar, tool bars, bottom bar and keyboard shortcuts.
import { S, on, emit, composite, beginHistory, setThumbMaker, saveNow, undo, redo, canUndo, canRedo, setColor, checklistDone, usage, getLayer, isGroup } from './state.js';
import * as St from './state.js';
import { initRender, draw, fit, zoomAt, makeThumb, toCell, cs } from './render.js';
import * as A from './actions.js';
import { UI, initTools, isTyping, setCursor, confirmPending, cancelPending, updatePendingPreview } from './tools.js';
import { initPanels, showPanel, render as renderPanel, loadMyMotifs, findMotif, setTool, TOOLS, pick } from './panels.js';
import * as D from './dialogs.js';
import { exportDialog } from './export.js';
import { color, lum, spi, FABRICS } from '../colors.js';
import { Account, Designs, blankDesign, LS } from '../store.js';
import { parseOXS } from '../oxs.js';
import { CONFIG } from '../config.js';
import { t, apply as applyI18n, getLocale } from '../i18n.js';
import { $, $$, h, toast, modal, menu, popover, confirmDialog, upgradeDialog, logoSVG, langToggle } from '../ui.js';

const qs = new URLSearchParams(location.search);
const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
const phone = () => window.matchMedia('(max-width: 760px)').matches;

// ---------- boot ----------
async function boot() {
  const user = Account.requireUser(); if (!user) return;
  applyI18n();
  document.body.classList.toggle('phone', phone());
  window.matchMedia('(max-width: 760px)').addEventListener('change', () => document.body.classList.toggle('phone', phone()));
  $('#st-logo').innerHTML = logoSVG(26);

  let id = qs.get('design'), d = null;
  if (!id) {
    if (!(await Designs.canCreate())) { location.replace('dashboard.html?upgrade=1'); return; }
    d = await Designs.create(blankDesign());
    history.replaceState(null, '', `studio.html?design=${d.id}${qs.get('panel') ? '&panel=' + qs.get('panel') : ''}`);
  } else d = await Designs.get(id);

  if (!d) return message(t('msg.notFound', 'Design not found'), t('msg.notFoundBody', 'It may have been deleted for good, or the link is wrong.'), [h('a', { class: 'btn btn-primary', href: 'dashboard.html' }, t('msg.back', 'Back to my designs'))]);
  if (d.trashed) return message(t('msg.trashed', 'This design is in the trash'), t('msg.trashedBody', 'Restore it to keep working on it.'), [
    h('a', { class: 'btn btn-ghost', href: 'dashboard.html' }, t('msg.back', 'Back to my designs')),
    h('button', { class: 'btn btn-primary', onclick: async () => { await Designs.restore(d.id); location.reload(); } }, t('msg.restore', 'Restore design'))]);

  const editable = await Designs.editableIds();
  S.design = d;
  S.viewOnly = !editable.has(d.id);
  d.openedAt = Date.now();
  if (!S.viewOnly) Designs.save(d);

  await loadMyMotifs();
  beginHistory();
  setThumbMaker(() => makeThumb());
  initRender($('#cv'), $('#stage'));
  Object.assign(UI, {
    findMotif,
    onPlaced: m => { D.onPlaced(m); checklistDone('placedMotif'); },
    onEyedrop: v => toast(t('eye.picked', n => `Picked DMC ${n}`, color(v).number)),
    onPendingFill: () => emit('tool'),
    onRefChange: open => { if (open) D.refPopover($('#ref-chip')); emit('ref'); },
    onViewOnlyTry: () => nudgeViewOnly(),
  });
  initTools($('#cv'));
  initPanels($('#panel'));
  const p = qs.get('panel');
  if (p && ['motifs', 'tools', 'colors', 'layers'].includes(p)) { S.panel = p; }
  document.body.classList.add('panel-closed');
  showPanel(S.panel);
  if (phone()) { document.body.classList.add('panel-closed'); $$('#rail button').forEach(b => b.classList.remove('on')); }
  $$('#rail button').forEach(b => b.onclick = () => showPanel(b.dataset.panel));
  if (S.viewOnly) setupViewOnly();

  // small read-only hook used by the automated tests
  window.__dbg = () => ({ panX: S.panX, panY: S.panY, cs: cs(), tool: S.tool, layers: S.design.layers.map(l => `${l.kind}:${l.name}@${l.x},${l.y} ${l.w}x${l.h}`) });
  wireTop(); wireBottom(); wireStage(); wireKeys(); wirePanelResize();
  on(kinds => {
    draw();
    if (kinds.has('save') || kinds.has('change')) topState();
    updateBars(kinds);
  });
  requestAnimationFrame(() => { fit(); topState(); updateBars(new Set(['all'])); });
  document.addEventListener('localechange', () => { applyI18n(); renderPanel(); topState(); updateBars(new Set(['all'])); });
}

function message(title, body, actions) {
  const m = $('#studio-msg'); m.hidden = false; $('#studio').hidden = true;
  m.innerHTML = '';
  m.append(h('div', { class: 'sm-card' }, h('div', { class: 'sm-logo', html: logoSVG(34) }), h('h1', {}, title), h('p', { class: 'muted' }, body), h('div', { class: 'sm-actions' }, ...actions)));
}

// ---------- view-only ----------
function setupViewOnly() {
  const b = $('#view-only'); b.hidden = false;
  b.append(h('span', {}, '🔒 ', h('b', {}, t('vo.title', 'View only')), ' · ', t('vo.body', n => `On the free plan you can edit your ${n} most recent designs.`, CONFIG.free.maxDesigns)),
    h('button', { class: 'btn btn-primary btn-sm', onclick: () => upgradeDialog('viewonly', { onUpgraded: () => location.reload() }) }, t('vo.unlock', 'Unlock with Pro')));
  document.body.classList.add('view-only');
}
let voT = 0;
function nudgeViewOnly() { const b = $('#view-only'); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); clearTimeout(voT); voT = setTimeout(() => b.classList.remove('shake'), 600); }

// ---------- top bar ----------
function wireTop() {
  $('#file-btn').onclick = e => menu(e.currentTarget, [
    { label: t('file.new', 'New design'), fn: newDesign },
    { label: t('file.copy', 'Make a copy'), fn: makeCopy },
    { label: t('file.mine', 'My designs'), fn: async () => { await saveNow(); location.href = 'dashboard.html'; } },
    '-',
    { label: t('file.import', 'Import OXS file'), pro: true, fn: () => { if (!Account.isPro()) return upgradeDialog('import'); $('#oxs-input').click(); } },
    { label: S.design.reference ? t('file.replaceRef', 'Replace reference image') : t('file.addRef', 'Add reference image'), pro: true, fn: () => D.referenceWizard() },
    '-',
    { label: t('file.feedback', 'Send feedback'), fn: feedback },
    { label: t('file.trash', 'Move to trash'), danger: true, disabled: S.viewOnly, fn: trashDesign },
  ].map(i => i === '-' ? i : { ...i, badge: i.pro && !Account.isPro() ? 'Pro' : null }));
  $('#undo-btn').onclick = undo; $('#redo-btn').onclick = redo;
  $('#size-btn').onclick = e => D.canvasSizePopover(e.currentTarget);
  $('#export-btn').onclick = () => exportDialog();
  $('#design-name').onclick = renameInline;
  $('#more-btn').onclick = e => menu(e.currentTarget, [
    { label: t('top.export', 'Export'), fn: exportDialog },
    { label: t('more.lang', 'العربية / English'), fn: () => { import('../i18n.js').then(m => m.setLocale(getLocale() === 'ar' ? 'en' : 'ar')); } },
    { label: t('more.help', 'Help & shortcuts'), fn: helpDialog },
    { label: t('file.mine', 'My designs'), fn: () => location.href = 'dashboard.html' },
  ]);
  $('#oxs-input').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const r = parseOXS(await f.text(), f.name.replace(/\.(oxs|xml)$/i, ''));
      if (!(await Designs.canCreate())) return upgradeDialog('designs');
      const nd = await Designs.create(r.design);
      toast(t('imp.done', n => `Imported ${n} stitches`, r.stitchCount));
      location.href = 'studio.html?design=' + nd.id;
    } catch (err) { console.error(err); toast(t('imp.failed', "We couldn't read that file. Is it an OXS file?"), { error: true }); }
  };
  $('#ref-input').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) D.referenceWizard({ file: f }); };
}
function topState() {
  const d = S.design; if (!d) return;
  $('#undo-btn').disabled = !canUndo() || S.viewOnly; $('#redo-btn').disabled = !canRedo() || S.viewOnly;
  $('#size-label').textContent = `${d.w} × ${d.h}`;
  const ss = St.saveState;
  $('#save-state').textContent = S.viewOnly ? t('save.viewOnly', 'View only') : { saved: t('save.saved', 'Saved'), saving: t('save.saving', 'Saving…'), offline: t('save.offline', 'Saved on this device'), error: t('save.error', "Couldn't save") }[ss] || '';
  $('#save-state').className = 'save-state ' + ss;
  const nm = $('#design-name'); if (!nm.querySelector('input')) nm.textContent = d.name;
  document.title = `${d.name} — ${CONFIG.brandFull}`;
}
function renameInline() {
  if (S.viewOnly) return nudgeViewOnly();
  const btn = $('#design-name'); if (btn.querySelector('input')) return;
  const inp = h('input', { class: 'name-input', value: S.design.name, maxlength: 80, 'aria-label': t('top.rename', 'Design name') });
  btn.textContent = ''; btn.append(inp); inp.focus(); inp.select();
  let done = false;
  const finish = ok => {
    if (done) return; done = true;
    const v = inp.value.trim();
    if (ok && v && v !== S.design.name) { St.checkpoint(); S.design.name = v; St.commit(); checklistDone('renamed'); }
    inp.remove(); topState();
  };
  inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); };
  inp.onblur = () => finish(true);
  inp.onclick = e => e.stopPropagation();
}
async function newDesign() {
  await saveNow();
  if (!(await Designs.canCreate())) return upgradeDialog('designs');
  const d = await Designs.create(blankDesign());
  location.href = 'studio.html?design=' + d.id;
}
async function makeCopy() {
  await saveNow();
  if (!(await Designs.canCreate())) return upgradeDialog('designs');
  const c = JSON.parse(JSON.stringify(S.design));
  Object.assign(c, { id: Math.random().toString(36).slice(2, 10) + Date.now().toString(36), name: t('copyOf', n => `Copy of ${n}`, S.design.name), createdAt: Date.now(), updatedAt: Date.now(), openedAt: Date.now() });
  const nd = await Designs.create(c);
  toast(t('copy.done', 'Copy made'), { action: { label: t('copy.open', 'Open copy'), fn: () => location.href = 'studio.html?design=' + nd.id } });
}
function trashDesign() {
  confirmDialog({ title: t('trash.title', 'Move this design to the trash?'), body: t('trash.body', 'You can restore it from the link for a while. It still counts toward your free designs.'), confirm: t('trash.confirm', 'Move to trash'), danger: true })
    .then(async ok => { if (!ok) return; await saveNow(); await Designs.trash(S.design.id); location.href = 'dashboard.html?trashed=' + S.design.id; });
}
function feedback() {
  const ta = h('textarea', { class: 'input', rows: 5, placeholder: t('fb.ph', 'What would make the studio better for you?') });
  const m = modal(h('div', { class: 'modal-body' }, ta, h('div', { class: 'modal-actions' },
    h('button', { class: 'btn btn-ghost', onclick: () => m.close() }, t('cancel', 'Cancel')),
    h('button', { class: 'btn btn-primary', onclick: () => { if (!ta.value.trim()) return ta.focus(); location.href = `mailto:${CONFIG.supportEmail}?subject=${encodeURIComponent('Studio feedback')}&body=${encodeURIComponent(ta.value)}`; m.close(); toast(t('fb.thanks', 'Thank you! Your email app will open to send it.')); } }, t('fb.send', 'Send')))), { title: t('file.feedback', 'Send feedback') });
  setTimeout(() => ta.focus(), 50);
}
function helpDialog() {
  const rows = [
    ...TOOLS.map(([id, label, , key]) => [key, t('tool.' + id, label)]),
    ['K', t('sc.back', 'Switch between cross-stitch and backstitch')], ['H · V · R', t('sc.transform', 'Flip or rotate the motif you are placing or the selection')],
    [isMac ? '⌘Z / ⇧⌘Z' : 'Ctrl+Z / Ctrl+Y', t('sc.undo', 'Undo / redo')], [isMac ? '⌘C · ⌘V' : 'Ctrl+C · Ctrl+V', t('sc.copy', 'Copy and paste the selection')],
    [isMac ? '⌘D' : 'Ctrl+D', t('sc.dup', 'Duplicate')], [isMac ? '⌘A' : 'Ctrl+A', t('tools.selectAll', 'Select all')], ['Delete', t('sc.delete', 'Delete the selection')],
    ['← ↑ → ↓', t('sc.nudge', 'Nudge the selection (Shift = 10)')], [t('sc.spaceKey', 'Space + drag'), t('sc.pan', 'Move around the canvas')],
    [isMac ? '⌘ + scroll' : 'Ctrl + scroll', t('sc.zoom', 'Zoom')], ['+ · −', t('sc.zoomKeys', 'Zoom in · out')], ['0 · 1', t('sc.fit', 'Fit to screen · 100%')],
    ['Q (hold)', t('sc.peek', 'Peek without the reference photo')], ['Esc', t('sc.esc', 'Cancel')],
  ];
  modal(h('div', { class: 'modal-body help' },
    h('p', { class: 'muted' }, t('help.intro', 'Pick a motif from the library and click the canvas to place it. Use the tools to draw stitch by stitch. Everything saves by itself.')),
    h('dl', { class: 'shortcuts' }, ...rows.flatMap(([k, v]) => [h('dt', {}, h('kbd', {}, k)), h('dd', {}, v)])),
    h('p', { class: 'small muted' }, t('help.contact', 'Questions? Email '), h('a', { href: 'mailto:' + CONFIG.supportEmail }, CONFIG.supportEmail))), { title: t('help.title', 'Help & shortcuts'), wide: true });
}

// ---------- bars ----------
function swatchBtn(id, extra = {}) {
  const c = color(id);
  return h('button', { class: 'sw' + (id === S.color ? ' on' : ''), style: { background: c.hex }, title: `DMC ${c.number} · ${c.name}`, 'aria-label': `DMC ${c.number} ${c.name}`, onclick: () => setColor(id), ...extra });
}
function colorChip() {
  const c = color(S.color);
  return h('button', { class: 'color-chip', title: t('sb.changeColor', 'Change color'), onclick: () => showPanel('colors') },
    h('span', { class: 'cc-sw', style: { background: c.hex } }), h('span', {}, `DMC ${c.number}`));
}
function seg(items, cur, onPick, cls = '') {
  return h('div', { class: 'seg ' + cls }, ...items.map(([v, label, title]) => h('button', { class: v === cur ? 'on' : '', 'aria-pressed': v === cur, title: title || null, onclick: () => onPick(v) }, label)));
}
function updateBars(kinds) {
  if (!S.design) return;
  const any = (...k) => kinds.has('all') || k.some(x => kinds.has(x));
  // only rebuild the floating bars when something they show changed, so clicks on them are never lost
  if (any('tool', 'color', 'ghost', 'change', 'select', 'view')) stitchBar();
  if (any('select', 'change', 'ghost', 'tool')) ctxBar();
  if (any('ref', 'change')) refChip();
  if (kinds.size === 1 && kinds.has('hover') || kinds.has('render') && kinds.size === 1) { $('#bb-cursor').textContent = S.hover ? `${S.hover.x + 1}, ${S.hover.y + 1}` : '—, —'; return; }
  bottomBar(); emptyState();
}
function stitchBar() {
  const bar = $('#stitch-bar'); bar.innerHTML = '';
  if (S.viewOnly) { bar.hidden = true; return; }
  bar.hidden = false;
  const recent = h('div', { class: 'recent' }, ...S.recent.slice(0, 6).map(id => swatchBtn(id)));
  const toolName = h('span', { class: 'sb-tool' }, t('tool.' + S.tool, TOOLS.find(x => x[0] === S.tool)?.[1] || ''));
  const add = (...k) => bar.append(...k.filter(Boolean));
  if (S.ghost) {
    add(h('span', { class: 'sb-tool' }, '✦ ' + S.ghost.motif.name), h('span', { class: 'small muted' }, phone() ? t('gh.hintPhone', 'Tap the canvas to place') : t('gh.hint', 'Click to place · H/V flip · R rotate · Esc cancel')),
      h('button', { class: 'icon-btn', title: t('ctx.flipH', 'Flip horizontal') + ' (H)', onclick: () => A.transform('flipH') }, '⇋'),
      h('button', { class: 'icon-btn', title: t('ctx.flipV', 'Flip vertical') + ' (V)', onclick: () => A.transform('flipV') }, '⇅'),
      h('button', { class: 'icon-btn', title: t('ctx.rotate', 'Rotate') + ' (R)', onclick: () => A.transform('cw') }, '↻'),
      h('button', { class: 'btn btn-ghost btn-sm', onclick: () => { S.ghost = null; setCursor(); emit('ghost'); renderPanel(); } }, t('cancel', 'Cancel')));
    return;
  }
  switch (S.tool) {
    case 'stitch':
      add(toolName, seg([['cross', '✕ ' + t('sb.cross', 'Cross'), 'K'], ['back', '╲ ' + t('sb.back', 'Backstitch'), 'K']], S.stitchType, v => { S.stitchType = v; emit('tool'); }),
        colorChip(), recent, h('span', { class: 'sb-sep' }),
        h('span', { class: 'small muted' }, t('sb.sym', 'Mirror')),
        seg([['none', t('sym.off', 'Off')], ['h', '⇋', t('sym.h', 'Left–right')], ['v', '⇅', t('sym.v', 'Top–bottom')], ['4', '✣', t('sym.4', '4-way')], ['180', '↻', t('sym.180', '180° turn')]], S.symmetry, v => { S.symmetry = v; emit('tool'); }));
      break;
    case 'eraser':
      add(toolName, seg([['both', t('er.both', 'Both')], ['stitches', t('er.stitches', 'Stitches')], ['back', t('er.back', 'Backstitch')]], S.eraseMode, v => { S.eraseMode = v; emit('tool'); }),
        h('span', { class: 'small muted' }, t('er.size', 'Size')), seg([[1, '1'], [2, '2'], [3, '3'], [5, '5']], S.eraserSize, v => { S.eraserSize = v; emit('tool'); }));
      break;
    case 'fill':
      add(toolName, seg([['color', t('fill.color', 'Color')], ['motif', t('fill.motif', 'Motif')]], S.fillMode, v => { S.fillMode = v; if (v === 'color') cancelPending(); emit('tool'); renderPanel(); }));
      if (S.fillMode === 'color') add(colorChip(), recent, h('span', { class: 'small muted' }, t('fill.hint', 'Click an area to fill it')));
      else {
        add(S.fillMotif ? h('span', { class: 'fill-motif' }, '✦ ' + S.fillMotif.name) : h('span', { class: 'small muted' }, t('fill.pick', 'Pick a motif to fill with')),
          h('button', { class: 'btn btn-ghost btn-sm', onclick: () => showPanel('motifs') }, S.fillMotif ? t('fill.change', 'Change motif') : t('fill.pickBtn', 'Pick motif')));
        if (S.pending) {
          const step = (k, label) => h('label', { class: 'stepper' }, label,
            h('button', { onclick: () => { S.pending[k] = Math.max(0, S.pending[k] - 1); if (S.pending.link) S.pending[k === 'h' ? 'v' : 'h'] = S.pending[k]; updatePendingPreview(); emit('tool'); } }, '−'),
            h('b', {}, S.pending[k]),
            h('button', { onclick: () => { S.pending[k] = Math.min(20, S.pending[k] + 1); if (S.pending.link) S.pending[k === 'h' ? 'v' : 'h'] = S.pending[k]; updatePendingPreview(); emit('tool'); } }, '+'));
          add(h('span', { class: 'small muted' }, t('fill.spacing', 'Spacing')), step('h', '↔'),
            h('button', { class: 'icon-btn' + (S.pending.link ? ' on' : ''), title: t('fill.link', 'Link spacing'), onclick: () => { S.pending.link = !S.pending.link; if (S.pending.link) { S.pending.v = S.pending.h; updatePendingPreview(); } emit('tool'); } }, '🔗'),
            step('v', '↕'),
            h('button', { class: 'btn btn-ghost btn-sm', onclick: cancelPending }, t('cancel', 'Cancel')),
            h('button', { class: 'btn btn-primary btn-sm', onclick: () => { confirmPending(); checklistDone('placedMotif'); } }, t('fill.confirm', 'Fill')));
        } else if (S.fillMotif) add(h('span', { class: 'small muted' }, t('fill.hintMotif', 'Click an area to fill it with the motif')));
      }
      break;
    case 'line': case 'rect':
      add(toolName, colorChip(), recent, h('span', { class: 'small muted' }, S.tool === 'line' ? t('line.hint', 'Drag to draw a straight line') : t('rect.hint', 'Drag to draw a box · Shift for a square')));
      break;
    case 'eyedropper':
      add(toolName, colorChip(), h('span', { class: 'small muted' }, t('eye.hint', 'Click a stitch to pick up its color')));
      break;
    default:
      add(toolName, h('span', { class: 'small muted' }, { lasso: t('lasso.hint', 'Draw around stitches to select them'), rectSelect: t('rs.hint', 'Drag a box to select stitches'), motifSelect: t('ms.hint', 'Click a motif to select it · Shift-click for more') }[S.tool] || ''));
  }
}
function ctxBar() {
  const bar = $('#ctx-bar'); bar.innerHTML = '';
  const sel = S.sel;
  if (!sel || S.viewOnly || S.ghost) { bar.hidden = true; return; }
  bar.hidden = false;
  const ls = sel.type === 'layers' ? A.selLayers() : [];
  const count = sel.type === 'area' ? A.areaStitchCount() : null;
  const b = (ico, label, fn, extra = {}) => h('button', { class: 'ctx-btn', title: label, 'aria-label': label, onclick: fn, ...extra }, h('span', { class: 'ci' }, ico), h('span', { class: 'cl' }, label));
  const one = ls.length === 1 && !isGroup(ls[0]) ? ls[0] : null;
  bar.append(
    h('span', { class: 'ctx-what' }, sel.type === 'area' ? t('ctx.area', n => `${n} stitches`, count) : one ? one.name : t('ctx.layers', n => `${n} selected`, ls.length)),
    b('↺', t('ctx.rotL', 'Rotate left'), () => A.transform('ccw')),
    b('↻', t('ctx.rotR', 'Rotate right'), () => A.transform('cw')),
    b('⇋', t('ctx.flipH', 'Flip horizontal'), () => A.transform('flipH')),
    b('⇅', t('ctx.flipV', 'Flip vertical'), () => A.transform('flipV')),
    b('⧉', t('ctx.dup', 'Duplicate'), () => A.duplicateSel()),
    b('◫', t('ctx.mirror', 'Mirror copy'), () => A.mirrorCopy()),
    one && one.kind === 'motif' ? b('⋯', t('ctx.repeat', 'Repeat as border'), e => D.repeatPopover(e.currentTarget)) : null,
    one && one.kind === 'border' ? b('⋯', t('ctx.editRepeat', 'Edit repeat'), e => D.repeatPopover(e.currentTarget)) : null,
    one && one.original ? b('⟲', t('ctx.restore', 'Restore original'), () => A.restoreOriginal()) : null,
    b('♡', t('ctx.saveMotif', 'Save as motif'), () => D.saveMotifDialog(A.selectionGrid())),
    b('🗑', t('ctx.delete', 'Delete'), () => A.deleteSel(), { class: 'ctx-btn danger' }),
    b('✕', t('ctx.deselect', 'Deselect'), () => { A.clearSel(); }));
  if (sel.type === 'layers' && ls.length) bar.append(h('span', { class: 'small muted ctx-hint' }, t('ctx.scaleHint', 'Drag a corner to resize')));
}
function refChip() {
  const chip = $('#ref-chip'); const ref = S.design.reference;
  if (!ref || S.refAdjust) { chip.hidden = true; return; }
  chip.hidden = false; chip.innerHTML = '';
  const shown = ref.visible !== false;
  chip.append(
    h('button', { class: 'rc-eye', title: shown ? t('ref.hide', 'Hide reference') : t('ref.show', 'Show reference'), onclick: () => D.setRef({ visible: !shown }) }, shown ? '👁' : '⊘'),
    h('button', { class: 'rc-main', onclick: e => D.refPopover(e.currentTarget.parentNode) }, h('img', { src: ref.src, alt: '' }), h('span', {}, t('ref.chip', 'Reference')), h('span', { class: 'muted' }, `${ref.opacity ?? 50}%`), ref.gray ? h('span', { class: 'muted' }, 'B&W') : null),
    h('button', { class: 'rc-more', 'aria-label': t('ref.more', 'Reference options'), onclick: e => D.refMenu(e.currentTarget) }, '⋯'));
}
function bottomBar() {
  const d = S.design, per = spi(d.fabric);
  $('#bb-dim').textContent = `${d.w} × ${d.h} ${t('st.st', 'st')} · ${(d.w / per).toFixed(1)} × ${(d.h / per).toFixed(1)} in`;
  const n = composite().reduce((a, v) => a + (v ? 1 : 0), 0);
  $('#bb-filled').textContent = t('bb.filled', k => `${k.toLocaleString()} stitches`, n) + (d.backstitch.length ? ` · ${d.backstitch.length} ${t('bb.back', 'backstitch')}` : '');
  $('#bb-cursor').textContent = S.hover ? `${S.hover.x + 1}, ${S.hover.y + 1}` : '—, —';
  const fc = $('#fabric-chip'); fc.innerHTML = '';
  fc.append(h('span', { class: 'fc-sw', style: { background: d.fabric.color } }), h('span', {}, `${D.fabricName()} · ${FABRICS.find(f => f.id === d.fabric.preset)?.label || d.fabric.count + ' ct'}`));
  const hint = { stitch: S.stitchType === 'back' ? t('h.back', 'Drag between grid corners for backstitch') : t('h.stitch', 'Click or drag to stitch · Right-click to erase'), eraser: t('h.eraser', 'Click or drag to erase'), fill: t('h.fill', 'Click an area to fill it'), motifSelect: t('h.ms', 'Click a motif to select it') }[S.tool] || '';
  $('#bb-hint').textContent = S.viewOnly ? t('vo.hint', 'View only · you can look around and export') : hint;
  $('#zoom').value = Math.log2(S.zoom).toFixed(2);
  $('#zoom-pct').textContent = Math.round(S.zoom * 100) + '%';
  $$('#view-mode button').forEach(b => { const on = b.dataset.view === S.view; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  $('#ruler-btn').classList.toggle('on', S.rulerInches);
}
function emptyState() {
  const empty = !S.design.layers.some(l => l.cells?.some(Boolean)) && !S.design.backstitch.length && !S.design.reference && !S.ghost;
  $('#empty-canvas').hidden = !empty || S.viewOnly;
}

// ---------- bottom bar ----------
function wireBottom() {
  $('#zoom').oninput = e => zoomAt(2 ** +e.target.value);
  $('#zoom-pct').onclick = () => zoomAt(1);
  $('#zoom-fit').onclick = () => fit();
  $$('#view-mode button').forEach(b => b.onclick = () => { S.view = b.dataset.view; LS.set('viewMode', S.view); emit('view'); });
  $('#ruler-btn').onclick = () => { S.rulerInches = !S.rulerInches; toast(S.rulerInches ? t('ruler.in', 'Rulers show inches on your fabric') : t('ruler.st', 'Rulers show stitch numbers')); emit(); };
  $('#fabric-chip').onclick = e => { if (S.viewOnly) return nudgeViewOnly(); D.fabricColorPopover(e.currentTarget); };
  $('#help-btn').onclick = helpDialog;
  $('#empty-canvas').onclick = () => showPanel('motifs');
}

// ---------- stage: drop / paste images ----------
function wireStage() {
  const stage = $('#stage'), ov = $('#drop-overlay');
  let depth = 0;
  const hasFile = e => [...(e.dataTransfer?.types || [])].includes('Files');
  stage.addEventListener('dragenter', e => { if (!hasFile(e)) return; depth++; ov.hidden = false; });
  stage.addEventListener('dragleave', e => { if (!hasFile(e)) return; if (--depth <= 0) { depth = 0; ov.hidden = true; } });
  stage.addEventListener('dragover', e => { if (hasFile(e)) e.preventDefault(); });
  stage.addEventListener('drop', e => {
    if (!hasFile(e)) return;
    e.preventDefault(); depth = 0; ov.hidden = true;
    const f = [...e.dataTransfer.files].find(f => f.type.startsWith('image/') || /\.oxs$/i.test(f.name));
    if (!f) return toast(t('drop.bad', 'Drop an image (JPG, PNG, WebP) or an OXS file'), { error: true });
    if (/\.oxs$/i.test(f.name)) { if (!Account.isPro()) return upgradeDialog('import'); const dt = new DataTransfer(); dt.items.add(f); $('#oxs-input').files = dt.files; $('#oxs-input').onchange({ target: $('#oxs-input') }); return; }
    D.referenceWizard({ file: f });
  });
  document.addEventListener('paste', e => {
    if (isTyping(e)) return;
    const f = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/'));
    if (!f) return;
    e.preventDefault();
    if (D.currentWizard?.onPaste) return D.currentWizard.onPaste(f);
    D.referenceWizard({ file: f });
  });
}

// ---------- keyboard ----------
let clip = null;
function wireKeys() {
  window.addEventListener('keydown', e => {
    if (isTyping(e) || document.querySelector('.modal-back')) return;
    const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
    if (mod) {
      if (k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
      if (k === 'y') { e.preventDefault(); redo(); return; }
      if (k === 'a') { e.preventDefault(); if (!S.viewOnly) A.selectAll(); return; }
      if (k === 'd') { e.preventDefault(); if (!S.viewOnly && S.sel) A.duplicateSel(); return; }
      if (k === 'c') { const g = S.sel && A.selectionGrid(); if (g) { clip = g; toast(t('clip.copied', 'Copied')); } return; }
      if (k === 'x') { const g = S.sel && A.selectionGrid(); if (g && !S.viewOnly) { clip = g; A.deleteSel(); } return; }
      if (k === 'v') { if (clip && !S.viewOnly) { e.preventDefault(); const m = { id: 'clip', name: t('clip.name', 'Pasted stitches'), ...clip }; S.ghost = { motif: m, w: m.w, h: m.h, cells: [...m.cells], x: Math.floor((S.design.w - m.w) / 2), y: Math.floor((S.design.h - m.h) / 2) }; setCursor(); emit('ghost'); } return; }
      if (k === 's') { e.preventDefault(); saveNow(); toast(t('save.saved', 'Saved')); return; }
      if (k === '=' || k === '+') { e.preventDefault(); zoomAt(S.zoom * 1.25); return; }
      if (k === '-') { e.preventDefault(); zoomAt(S.zoom / 1.25); return; }
      if (k === '0') { e.preventDefault(); fit(); return; }
      return;
    }
    if (e.altKey) return;
    if (e.key === 'Escape') {
      if (S.refAdjust) return;
      if (S.ghost) { S.ghost = null; setCursor(); emit('ghost'); renderPanel(); return; }
      if (S.pending) { cancelPending(); emit('tool'); return; }
      if (S.sel) { A.clearSel(); return; }
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') { if (S.sel && !S.viewOnly) { e.preventDefault(); A.deleteSel(); } return; }
    if (e.key === 'Enter' && S.pending) { confirmPending(); emit('tool'); return; }
    if (e.key.startsWith('Arrow') && S.sel && !S.viewOnly) {
      e.preventDefault(); const n = e.shiftKey ? 10 : 1;
      A.moveSel({ ArrowLeft: -n, ArrowRight: n }[e.key] || 0, { ArrowUp: -n, ArrowDown: n }[e.key] || 0);
      return;
    }
    if ((S.ghost || S.sel) && ['h', 'v', 'r'].includes(k) && !S.viewOnly) { e.preventDefault(); A.transform(k === 'h' ? 'flipH' : k === 'v' ? 'flipV' : (e.shiftKey ? 'ccw' : 'cw')); return; }
    if (k === 'q' && S.design.reference) { if (!e.repeat) { peekStart = Date.now(); S.peek = true; emit(); } e.preventDefault(); return; }
    if (k === 'k') { if (S.viewOnly) return; if (S.tool !== 'stitch') setTool('stitch'); S.stitchType = S.stitchType === 'back' ? 'cross' : 'back'; emit('tool'); return; }
    if (k === '0') { fit(); return; }
    if (k === '1') { zoomAt(1); return; }
    if (k === '=' || k === '+') { zoomAt(S.zoom * 1.25); return; }
    if (k === '-' || k === '_') { zoomAt(S.zoom / 1.25); return; }
    const tool = TOOLS.find(x => x[3].toLowerCase() === k);
    if (tool) { if (S.viewOnly) return nudgeViewOnly(); e.preventDefault(); setTool(tool[0]); }
  });
  window.addEventListener('keyup', e => {
    if (e.key.toLowerCase() === 'q' && S.peek) {
      S.peek = false; emit();
      // a quick tap of Q (no reference held) picks the lasso
      if (Date.now() - peekStart < 220 && !S.viewOnly) setTool('lasso');
    }
  });
  window.addEventListener('blur', () => { if (S.peek) { S.peek = false; emit(); } });
}
let peekStart = 0;

// ---------- panel resize ----------
function wirePanelResize() {
  const r = $('#panel-resize');
  const set = w => { document.documentElement.style.setProperty('--panel-w', w + 'px'); };
  const saved = LS.get('panelW', 0); if (saved) set(saved);
  r.addEventListener('pointerdown', e => {
    r.setPointerCapture(e.pointerId);
    const start = e.clientX, w0 = $('#panel').getBoundingClientRect().width, rtl = document.dir === 'rtl';
    const mv = ev => { const w = Math.max(240, Math.min(520, w0 + (rtl ? start - ev.clientX : ev.clientX - start))); set(w); LS.set('panelW', w); };
    const upF = () => { r.removeEventListener('pointermove', mv); r.removeEventListener('pointerup', upF); };
    r.addEventListener('pointermove', mv); r.addEventListener('pointerup', upF);
  });
  r.addEventListener('dblclick', () => { document.documentElement.style.removeProperty('--panel-w'); LS.del('panelW'); });
}

boot().catch(e => { console.error(e); message(t('msg.error', 'Something went wrong'), String(e.message || e), [h('button', { class: 'btn btn-primary', onclick: () => location.reload() }, t('msg.reload', 'Reload'))]); });
