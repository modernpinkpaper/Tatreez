// Everything you can do to a selection or to layers.
import { S, emit, getLayer, isGroup, visible, locked, composite, cellOf, setCellOf, newLayer, checkpoint, commit,
  rotGrid, flipGrid, scaleGrid, trimGrid, touch, drawingLayer, fitDrawing } from './state.js';
import { selectionBox } from './render.js';
import { t } from '../i18n.js';
import { toast } from '../ui.js';
import { uid, MyMotifs } from '../store.js';

export const selLayers = () => (S.sel?.type === 'layers' ? S.sel.ids.map(getLayer).filter(Boolean) : []);
// expand groups to their children
export const leafLayers = ls => ls.flatMap(l => isGroup(l) ? S.design.layers.filter(c => c.parent === l.id) : [l]);

export function selectLayers(ids) { S.sel = ids.length ? { type: 'layers', ids } : null; emit('select'); }
export function clearSel() { S.sel = null; S.scaling = false; emit('select'); }
export function maskFromRect(x, y, w, h) {
  const d = S.design; const mask = new Uint8Array(d.w * d.h);
  const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(d.w, x + w), y1 = Math.min(d.h, y + h);
  for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) mask[yy * d.w + xx] = 1;
  return mask;
}
export function maskBounds(mask) {
  const d = S.design; let x0 = d.w, y0 = d.h, x1 = -1, y1 = -1;
  for (let i = 0; i < mask.length; i++) if (mask[i]) { const x = i % d.w, y = (i / d.w) | 0; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
export function setAreaSel(mask) {
  const b = maskBounds(mask);
  S.sel = b ? { type: 'area', mask, bounds: b } : null;
  emit('select');
}
export function areaStitchCount() {
  if (S.sel?.type !== 'area') return 0;
  const comp = composite(); let n = 0;
  S.sel.mask.forEach((m, i) => { if (m && comp[i]) n++; });
  return n;
}
export function selectAll() {
  const ls = S.design.layers.filter(l => !l.parent && visible(l));
  if (ls.length) selectLayers(ls.map(l => l.id));
}

// Turn the selected area into its own layer so it can be moved and transformed.
export function liftArea() {
  if (S.sel?.type !== 'area') return null;
  const d = S.design, { mask, bounds: b } = S.sel;
  const cells = new Array(b.w * b.h).fill(null);
  let any = false;
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    const cx = b.x + x, cy = b.y + y; if (!mask[cy * d.w + cx]) continue;
    for (let i = d.layers.length - 1; i >= 0; i--) {
      const l = d.layers[i]; if (isGroup(l) || !visible(l)) continue;
      const v = cellOf(l, cx, cy); if (!v) continue;
      if (locked(l)) break;
      cells[y * b.w + x] = v; any = true;
      for (const l2 of d.layers) if (!isGroup(l2) && !locked(l2) && visible(l2)) setCellOf(l2, cx, cy, null);
      break;
    }
  }
  if (!any) return null;
  const l = newLayer({ name: t('layer.selection', 'Selection'), kind: 'drawing', x: b.x, y: b.y, w: b.w, h: b.h, cells });
  d.layers.push(l);
  touch();
  S.sel = { type: 'layers', ids: [l.id] };
  return l;
}
// make sure the selection is a set of layers we can transform
function asLayers() {
  if (S.sel?.type === 'area') liftArea();
  return leafLayers(selLayers()).filter(l => !locked(l));
}

function reason(msg) { toast(msg); return false; }

export function transform(kind) {
  if (S.viewOnly) return reason(t('r.viewOnly', 'You can view this design but not edit it'));
  if (S.ghost) { ghostTransform(kind); return; }
  checkpoint();
  const ls = asLayers();
  if (!ls.length) { emit(); return reason(t('r.empty', 'Nothing to transform in this selection')); }
  const d = S.design;
  const B = boxOf(ls);
  if ((kind === 'cw' || kind === 'ccw') && (B.h > d.w || B.w > d.h)) { emit(); return reason(t('r.tooLargeToRotate', 'Selection is too large to rotate on this canvas')); }
  const cx = B.x + B.w / 2, cy = B.y + B.h / 2;
  for (const l of ls) {
    let g = { w: l.w, h: l.h, cells: l.cells }, nx = l.x, ny = l.y;
    if (kind === 'cw') { g = rotGrid(g, true); nx = Math.round(cx + cy - l.y - l.h); ny = Math.round(cy + l.x - cx); }
    if (kind === 'ccw') { g = rotGrid(g, false); nx = Math.round(cx + (l.y - cy)); ny = Math.round(cy - (l.x + l.w - cx)); }
    if (kind === 'flipH') { g = flipGrid(g, true); nx = Math.round(2 * cx - (l.x + l.w)); }
    if (kind === 'flipV') { g = flipGrid(g, false); ny = Math.round(2 * cy - (l.y + l.h)); }
    Object.assign(l, { w: g.w, h: g.h, cells: g.cells, x: nx, y: ny });
  }
  keepOnCanvas(ls);
  commit();
}
function ghostTransform(kind) {
  const gh = S.ghost;
  let g = { w: gh.w, h: gh.h, cells: gh.cells };
  if (kind === 'cw' || kind === 'r') g = rotGrid(g, true);
  if (kind === 'ccw') g = rotGrid(g, false);
  if (kind === 'flipH' || kind === 'h') g = flipGrid(g, true);
  if (kind === 'flipV' || kind === 'v') g = flipGrid(g, false);
  Object.assign(gh, g); emit();
}
export function boxOf(ls) {
  const x = Math.min(...ls.map(l => l.x)), y = Math.min(...ls.map(l => l.y));
  return { x, y, w: Math.max(...ls.map(l => l.x + l.w)) - x, h: Math.max(...ls.map(l => l.y + l.h)) - y };
}
export function keepOnCanvas(ls) {
  const d = S.design, B = boxOf(ls);
  let dx = 0, dy = 0;
  if (B.x < 0) dx = -B.x; else if (B.x + B.w > d.w) dx = Math.max(-B.x, d.w - B.x - B.w);
  if (B.y < 0) dy = -B.y; else if (B.y + B.h > d.h) dy = Math.max(-B.y, d.h - B.y - B.h);
  ls.forEach(l => { l.x += dx; l.y += dy; });
}
export function moveSel(dx, dy, { record = true } = {}) {
  if (S.viewOnly) return;
  if (record) checkpoint();
  const ls = asLayers();
  ls.forEach(l => { l.x += dx; l.y += dy; });
  touch();
  if (record) commit(); else emit();
}

export function scaleSel(nw, nh, base) {
  // base: [{id, x,y,w,h,cells}] snapshot from drag start
  const B = boxOf(base);
  const fx = nw / B.w, fy = nh / B.h;
  for (const b of base) {
    const l = getLayer(b.id); if (!l) continue;
    const w = Math.max(1, Math.round(b.w * fx)), h = Math.max(1, Math.round(b.h * fy));
    const g = scaleGrid(b, w, h);
    Object.assign(l, { w, h, cells: g.cells, x: B.x + Math.round((b.x - B.x) * fx), y: B.y + Math.round((b.y - B.y) * fy) });
  }
  touch(); emit();
}

export function deleteSel() {
  if (S.viewOnly || !S.sel) return;
  checkpoint();
  const d = S.design;
  if (S.sel.type === 'area') {
    S.sel.mask.forEach((m, i) => { if (!m) return; const x = i % d.w, y = (i / d.w) | 0; for (const l of d.layers) if (!isGroup(l) && !locked(l) && visible(l)) setCellOf(l, x, y, null); });
  } else {
    const ids = new Set(S.sel.ids);
    d.layers.forEach(l => { if (l.parent && ids.has(l.parent)) ids.add(l.id); });
    d.layers = d.layers.filter(l => !ids.has(l.id) || locked(l));
  }
  S.sel = null;
  commit();
}

export function duplicateSel() {
  if (S.viewOnly) return;
  checkpoint();
  if (S.sel?.type === 'area') {
    const grid = areaGrid(); if (!grid) { emit(); return reason(t('r.duplicateOneMotif', 'Select one motif, or an area, to duplicate')); }
    const l = newLayer({ name: t('layer.copy', 'Copy'), kind: 'drawing', ...grid, x: grid.x + 2, y: grid.y + 2 });
    S.design.layers.push(l); keepOnCanvas([l]); S.sel = { type: 'layers', ids: [l.id] }; commit(); return;
  }
  const ls = leafLayers(selLayers());
  if (!ls.length) { emit(); return reason(t('r.duplicateOneMotif', 'Select one motif, or an area, to duplicate')); }
  const B = boxOf(ls), d = S.design;
  const dx = B.x + B.w * 2 + 2 <= d.w ? B.w + 2 : 2, dy = dx === 2 ? 2 : 0;
  const copies = ls.map(l => ({ ...structuredClone(l), id: uid(), x: l.x + dx, y: l.y + dy, name: l.name, parent: null, locked: false }));
  S.design.layers.push(...copies);
  keepOnCanvas(copies);
  S.sel = { type: 'layers', ids: copies.map(c => c.id) };
  commit();
}

function sameCells(a, b) { if (a.w !== b.w || a.h !== b.h) return false; for (let i = 0; i < a.cells.length; i++) if ((a.cells[i] || null) !== (b.cells[i] || null)) return false; return true; }
export function mirrorCopy() {
  if (S.viewOnly) return;
  const ls = selLayers();
  if (ls.length !== 1 || ls[0].kind !== 'motif') return reason(t('r.mirrorCopyWholeMotifs', 'Mirror copy works on whole motifs only'));
  const l = ls[0], d = S.design;
  const axes = S.symmetry === 'v' ? ['v'] : S.symmetry === '4' ? ['h', 'v', 'hv'] : S.symmetry === '180' ? ['hv'] : ['h'];
  checkpoint();
  const made = [];
  for (const ax of axes) {
    let g = { w: l.w, h: l.h, cells: l.cells }, x = l.x, y = l.y;
    if (ax.includes('h')) { g = flipGrid(g, true); x = d.w - l.x - l.w; }
    if (ax.includes('v')) { g = flipGrid(g, false); y = d.h - l.y - l.h; }
    if (x === l.x && y === l.y && sameCells(g, l)) continue;
    if (d.layers.some(o => o !== l && o.x === x && o.y === y && sameCells(o, g))) continue;
    const c = { ...structuredClone(l), id: uid(), x, y, w: g.w, h: g.h, cells: g.cells, name: l.name + ' ' + t('layer.mirror', '(mirror)') };
    d.layers.push(c); made.push(c.id);
  }
  if (!made.length) {
    emit();
    const already = axes.length === 1 && l.x === d.w - l.x - l.w;
    return reason(already ? t('r.alreadySymmetric', 'Already symmetric on this axis') : t('r.nothingToAdd', 'Those mirrored copies are already there'));
  }
  S.sel = { type: 'layers', ids: [l.id, ...made] };
  commit();
}

export function restoreOriginal() {
  const ls = selLayers().filter(l => l.kind === 'motif' && l.original);
  const changed = ls.filter(l => !sameCells(l, l.original));
  if (!changed.length) return reason(t('r.restoreNeedsChangedMotif', 'Select a motif that differs from its original'));
  checkpoint();
  changed.forEach(l => Object.assign(l, { w: l.original.w, h: l.original.h, cells: [...l.original.cells] }));
  commit();
}

// grid of composite cells inside the area selection, trimmed
export function areaGrid() {
  if (S.sel?.type !== 'area') return null;
  const d = S.design, b = S.sel.bounds, comp = composite();
  const cells = new Array(b.w * b.h).fill(null);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) { const i = (b.y + y) * d.w + b.x + x; if (S.sel.mask[i]) cells[y * b.w + x] = comp[i]; }
  const tr = trimGrid({ w: b.w, h: b.h, cells });
  return tr ? { x: b.x + tr.dx, y: b.y + tr.dy, w: tr.w, h: tr.h, cells: tr.cells } : null;
}
// grid of one or more layers merged
export function layersGrid(ls) {
  ls = leafLayers(ls).filter(visible);
  if (!ls.length) return null;
  const B = boxOf(ls);
  const cells = new Array(B.w * B.h).fill(null);
  const order = S.design.layers.filter(l => ls.includes(l));
  for (const l of order) for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) { const v = l.cells[y * l.w + x]; if (v) cells[(l.y - B.y + y) * B.w + (l.x - B.x + x)] = v; }
  const tr = trimGrid({ w: B.w, h: B.h, cells });
  return tr ? { x: B.x + tr.dx, y: B.y + tr.dy, w: tr.w, h: tr.h, cells: tr.cells } : null;
}
export function selectionGrid() { return S.sel?.type === 'area' ? areaGrid() : layersGrid(selLayers()); }

export async function saveAsMotif(name, grid) {
  const m = { id: 'my-' + uid(), name: name || t('motif.untitled', 'Untitled motif'), theme: 'mine', origin: 'Unattributed', w: grid.w, h: grid.h, cells: grid.cells, createdAt: Date.now() };
  m.colors = [...new Set(grid.cells.filter(Boolean))];
  m.stitches = grid.cells.filter(Boolean).length;
  await MyMotifs.save(m);
  return m;
}

export function selectAllOfColor(c) {
  const comp = composite();
  if (!c) {
    const g = selectionGrid(); const cols = g ? [...new Set(g.cells.filter(Boolean))] : [];
    if (cols.length !== 1) return reason(t('r.selectAllNeedsOneColor', 'Select stitches of one color first'));
    c = cols[0];
  }
  const mask = new Uint8Array(comp.length);
  comp.forEach((v, i) => { if (v === c) mask[i] = 1; });
  setAreaSel(mask);
}

export function replaceColor(from, to, scope = 'whole') {
  checkpoint();
  const d = S.design, mask = scope === 'selection' && S.sel?.type === 'area' ? S.sel.mask : null;
  const selIds = scope === 'selection' && S.sel?.type === 'layers' ? new Set(leafLayers(selLayers()).map(l => l.id)) : null;
  let n = 0;
  for (const l of d.layers) {
    if (isGroup(l) || locked(l)) continue;
    if (selIds && !selIds.has(l.id)) continue;
    for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) {
      const i = y * l.w + x; if (l.cells[i] !== from) continue;
      if (mask) { const cx = l.x + x, cy = l.y + y; if (cx < 0 || cy < 0 || cx >= d.w || cy >= d.h || !mask[cy * d.w + cx]) continue; }
      l.cells[i] = to; n++;
    }
  }
  if (!mask && !selIds) d.backstitch.forEach(b => { if (b.c === from) { b.c = to; n++; } });
  commit();
  return n;
}
export function removeColor(c) {
  checkpoint();
  const d = S.design;
  for (const l of d.layers) { if (isGroup(l) || locked(l)) continue; for (let i = 0; i < l.cells.length; i++) if (l.cells[i] === c) l.cells[i] = null; }
  d.backstitch = d.backstitch.filter(b => b.c !== c);
  commit();
}

// ---------- layers panel ops ----------
export function toggleVisible(l) { checkpoint(); l.visible = !l.visible; commit(); }
export function toggleLock(l) { checkpoint(); l.locked = !l.locked; commit(); }
export function renameLayer(l, name) { checkpoint(); l.name = name || l.name; commit(); }
export function deleteLayers(ids) {
  checkpoint();
  const set = new Set(ids);
  S.design.layers.forEach(l => { if (l.parent && set.has(l.parent)) set.add(l.id); });
  S.design.layers = S.design.layers.filter(l => !set.has(l.id));
  S.sel = null; commit();
}
export function deleteAllLayers() { checkpoint(); S.design.layers = []; S.design.backstitch = []; S.sel = null; commit(); }
export function duplicateLayer(l) {
  checkpoint();
  const kids = isGroup(l) ? S.design.layers.filter(c => c.parent === l.id) : [];
  const copy = { ...structuredClone(l), id: uid(), name: l.name + ' ' + t('copySuffix', 'copy') };
  const i = S.design.layers.indexOf(isGroup(l) ? kids[kids.length - 1] || l : l);
  const newKids = kids.map(k => ({ ...structuredClone(k), id: uid(), parent: copy.id }));
  S.design.layers.splice(i + 1, 0, ...newKids, copy);
  S.sel = { type: 'layers', ids: [copy.id] };
  commit();
}
export function groupLayers(ids) {
  const ls = ids.map(getLayer).filter(l => l && !isGroup(l));
  if (ls.length < 2) return reason(t('r.groupTwo', 'Select two or more layers to group them'));
  checkpoint();
  const n = S.design.layers.filter(isGroup).length + 1;
  const gp = newLayer({ name: `${t('layer.group', 'Group')} ${n}`, kind: 'group', w: 0, h: 0, cells: [] });
  const top = Math.max(...ls.map(l => S.design.layers.indexOf(l)));
  ls.forEach(l => l.parent = gp.id);
  // move children together just under the group row
  const rest = S.design.layers.filter(l => !ls.includes(l));
  const at = rest.indexOf(S.design.layers[top + 1]);
  const ordered = S.design.layers.filter(l => ls.includes(l));
  if (at < 0) rest.push(...ordered, gp); else rest.splice(at, 0, ...ordered, gp);
  S.design.layers = rest;
  S.sel = { type: 'layers', ids: [gp.id] };
  commit();
}
export function ungroup(gid) {
  const gp = getLayer(gid); if (!gp || !isGroup(gp)) return reason(t('r.ungroupSel', 'Select a group to ungroup it'));
  checkpoint();
  const kids = S.design.layers.filter(l => l.parent === gid);
  kids.forEach(k => { k.parent = null; if (!gp.visible) k.visible = false; if (gp.locked) k.locked = true; });
  S.design.layers = S.design.layers.filter(l => l !== gp);
  S.sel = { type: 'layers', ids: kids.map(k => k.id) };
  commit();
}
export function removeFromGroup(l) { checkpoint(); l.parent = null; commit(); }
export function mergeLayers(ids, name) {
  let ls = leafLayers(ids.map(getLayer).filter(Boolean));
  const hidden = ls.filter(l => !visible(l)).length;
  ls = ls.filter(visible);
  const lockedL = ls.find(locked);
  if (lockedL) return reason(t('merge.refusedLocked', n => `Can't merge: "${n}" is locked. Unlock it first.`, lockedL.name));
  if (ls.length < 2) return reason(t('merge.nothing', 'Nothing to merge. Hidden layers and backstitch are not merged.'));
  checkpoint();
  const g = layersGrid(ls);
  const bottom = S.design.layers.find(l => ls.includes(l));
  const idx = S.design.layers.indexOf(bottom);
  const merged = newLayer({ name: name || bottom.name, kind: 'drawing', ...g, parent: bottom.parent });
  const groups = new Set(ids.filter(id => isGroup(getLayer(id) || {})));
  S.design.layers = S.design.layers.filter(l => !ls.includes(l) && !groups.has(l.id));
  S.design.layers.splice(Math.min(idx, S.design.layers.length), 0, merged);
  if (groups.size) merged.parent = null;
  S.sel = { type: 'layers', ids: [merged.id] };
  commit();
  toast(t('merge.done', n => `Merged into "${n}"`, merged.name) + (hidden ? ' · ' + t('merge.hiddenSkipped', n => `${n} hidden skipped`, hidden) : ''));
}
export function mergeDown(l) {
  const L = S.design.layers; let i = L.indexOf(l) - 1;
  while (i >= 0 && (isGroup(L[i]) || L[i].parent !== l.parent)) i--;
  if (i < 0) return reason(t('merge.downDisabledBottom', 'There is no layer below to merge with'));
  const below = L[i];
  if (locked(below)) return reason(t('merge.downDisabledBelowLocked', 'Layer below is locked'));
  if (!visible(below)) return reason(t('merge.downDisabledBelowHidden', 'Layer below is hidden'));
  mergeLayers([below.id, l.id], below.name);
}
export function splitLayer(l) {
  // split a drawing into its connected shapes
  const seen = new Uint8Array(l.w * l.h); const parts = [];
  for (let i = 0; i < l.cells.length; i++) {
    if (!l.cells[i] || seen[i]) continue;
    const stack = [i]; const part = []; seen[i] = 1;
    while (stack.length) {
      const j = stack.pop(); part.push(j); const x = j % l.w, y = (j / l.w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= l.w || ny >= l.h) continue;
        const k = ny * l.w + nx; if (l.cells[k] && !seen[k]) { seen[k] = 1; stack.push(k); }
      }
    }
    parts.push(part);
  }
  if (parts.length < 2) return reason(t('layer.splitSingle', 'This drawing is a single connected shape'));
  checkpoint();
  const idx = S.design.layers.indexOf(l);
  const news = parts.map((p, n) => {
    const cells = new Array(l.w * l.h).fill(null); p.forEach(j => cells[j] = l.cells[j]);
    const tr = trimGrid({ w: l.w, h: l.h, cells });
    return newLayer({ name: `${l.name} ${n + 1}`, kind: 'drawing', x: l.x + tr.dx, y: l.y + tr.dy, w: tr.w, h: tr.h, cells: tr.cells, parent: l.parent });
  });
  S.design.layers.splice(idx, 1, ...news);
  S.sel = { type: 'layers', ids: news.map(n => n.id) };
  commit();
}
export function reorder(dragId, targetId, after) {
  const L = S.design.layers;
  const a = getLayer(dragId), b = getLayer(targetId); if (!a || !b || a === b) return;
  checkpoint();
  const moving = isGroup(a) ? [...L.filter(l => l.parent === a.id), a] : [a];
  const rest = L.filter(l => !moving.includes(l));
  let i = rest.indexOf(isGroup(b) && !after ? (L.find(l => l.parent === b.id) || b) : b);
  if (after) i += 1;
  rest.splice(i, 0, ...moving);
  if (!isGroup(a)) a.parent = isGroup(b) && after ? null : b.parent;
  S.design.layers = rest;
  commit();
}

// ---------- placing motifs ----------
export function placeMotif(m, x, y, cells = m.cells, w = m.w, h = m.h) {
  if (S.viewOnly) return null;
  checkpoint();
  const l = newLayer({ name: m.name, kind: 'motif', motifId: m.id, x, y, w, h, cells: [...cells], original: { w: m.w, h: m.h, cells: [...m.cells] } });
  S.design.layers.push(l);
  S.sel = { type: 'layers', ids: [l.id] };
  commit();
  return l;
}

// ---------- repeat border ----------
export function buildBorder(src, { dir, count, gap }) {
  const W = dir === 'h' ? src.w * count + gap * (count - 1) : src.w;
  const H = dir === 'v' ? src.h * count + gap * (count - 1) : src.h;
  const cells = new Array(W * H).fill(null);
  for (let k = 0; k < count; k++) {
    const ox = dir === 'h' ? k * (src.w + gap) : 0, oy = dir === 'v' ? k * (src.h + gap) : 0;
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) { const v = src.cells[y * src.w + x]; if (v) cells[(oy + y) * W + ox + x] = v; }
  }
  return { w: W, h: H, cells };
}
export function maxRepeats(src, dir, gap, from) {
  const d = S.design;
  const room = dir === 'h' ? d.w - from.x : d.h - from.y;
  const unit = (dir === 'h' ? src.w : src.h) + gap;
  return Math.max(1, Math.floor((room + gap) / unit));
}

// ---------- arrange & center ----------
export function arrangePositions(ls, { layout, cols, space, margin }) {
  const d = S.design;
  const pos = [];
  if (layout === 'grid') {
    const n = ls.length;
    const c = cols || Math.max(1, Math.min(n, Math.floor((d.w - 2 * margin + space) / (Math.max(...ls.map(l => l.w)) + space))) || 1);
    const cw = Math.max(...ls.map(l => l.w)), ch = Math.max(...ls.map(l => l.h));
    const rows = Math.ceil(n / c);
    const needW = 2 * margin + c * cw + (c - 1) * space, needH = 2 * margin + rows * ch + (rows - 1) * space;
    const offX = Math.max(margin, Math.floor((d.w - needW) / 2) + margin), offY = Math.max(margin, Math.floor((d.h - needH) / 2) + margin);
    ls.forEach((l, i) => { const r = Math.floor(i / c), k = i % c; pos.push({ x: offX + k * (cw + space) + Math.floor((cw - l.w) / 2), y: offY + r * (ch + space) + Math.floor((ch - l.h) / 2) }); });
    return { pos, needW, needH, cols: c };
  }
  // flowing rows
  let x = margin, y = margin, rowH = 0, maxW = 0, c = 0, used = 0;
  ls.forEach(l => {
    const limit = cols ? used >= cols : x + l.w > d.w - margin && x > margin;
    if (limit) { y += rowH + space; x = margin; rowH = 0; used = 0; }
    pos.push({ x, y }); x += l.w + space; rowH = Math.max(rowH, l.h); maxW = Math.max(maxW, x - space + margin); used++; c = Math.max(c, used);
  });
  return { pos, needW: maxW, needH: y + rowH + margin, cols: c };
}
