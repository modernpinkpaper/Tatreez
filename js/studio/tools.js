// Pointer handling for every tool on the canvas.
import { S, emit, paint, erase, symPoints, symSegs, composite, checkpoint, commit, touch, getLayer, isGroup, setColor, checklistDone, drawingLayer, visible, locked } from './state.js';
import { toCell, toCorner, cs, zoomAt, selectionBox, handles, RULER } from './render.js';
import * as A from './actions.js';
import { t } from '../i18n.js';
import { toast } from '../ui.js';

let canvas;
let drag = null;        // current pointer gesture
let spaceDown = false;
const ptrs = new Map(); // for pinch zoom
export const UI = { onEyedrop: null, onPendingFill: null, onPlaced: null, onRefChange: null, onViewOnlyTry: null };

export function initTools(cv) {
  canvas = cv;
  cv.addEventListener('pointerdown', down);
  cv.addEventListener('pointermove', move);
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', () => { if (!drag) { S.hover = null; emit(); } });
  cv.addEventListener('wheel', wheel, { passive: false });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('keydown', e => { if (e.code === 'Space' && !isTyping(e)) { spaceDown = true; canvas.style.cursor = 'grab'; e.preventDefault(); } });
  window.addEventListener('keyup', e => { if (e.code === 'Space') { spaceDown = false; setCursor(); } });
  // drag a motif card from the panel onto the canvas
  cv.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('text/motif')) { e.preventDefault(); } });
  cv.addEventListener('drop', e => {
    const id = e.dataTransfer.getData('text/motif');
    if (!id || !UI.findMotif) return;
    e.preventDefault();
    const m = UI.findMotif(id); if (!m) return;
    const c = toCell(e.clientX, e.clientY);
    const l = A.placeMotif(m, c.x - Math.floor(m.w / 2), c.y - Math.floor(m.h / 2));
    if (l) { A.keepOnCanvas([l]); UI.onPlaced && UI.onPlaced(m); emit(); }
  });
}
export const isTyping = e => /input|textarea|select/i.test(e.target.tagName) || e.target.isContentEditable;

export function setCursor() {
  if (!canvas) return;
  const map = { stitch: 'crosshair', eraser: 'cell', fill: 'copy', line: 'crosshair', rect: 'crosshair', eyedropper: 'crosshair', lasso: 'crosshair', rectSelect: 'crosshair', motifSelect: 'default' };
  canvas.style.cursor = S.ghost ? 'copy' : S.viewOnly ? 'grab' : (map[S.tool] || 'default');
}

function wheel(e) {
  e.preventDefault();
  if (e.ctrlKey || e.metaKey) {
    const r = canvas.getBoundingClientRect();
    zoomAt(S.zoom * Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top);
  } else { S.panX -= e.deltaX; S.panY -= e.deltaY; emit('zoom'); }
}

function inBounds(x, y) { return x >= 0 && y >= 0 && x < S.design.w && y < S.design.h; }
function line(x0, y0, x1, y1) {
  const pts = []; const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) { pts.push([x0, y0]); if (x0 === x1 && y0 === y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; } }
  return pts;
}
function withSym(pts) { const out = []; pts.forEach(([x, y]) => symPoints(x, y).forEach(p => out.push(p))); return out; }
function rectPts(a, b) {
  const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
  const pts = [];
  for (let x = x0; x <= x1; x++) { pts.push([x, y0]); if (y1 !== y0) pts.push([x, y1]); }
  for (let y = y0 + 1; y < y1; y++) { pts.push([x0, y]); if (x1 !== x0) pts.push([x1, y]); }
  return pts;
}
function stamp(x, y) {
  const n = S.eraserSize, o = Math.floor((n - 1) / 2), out = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) out.push([x - o + i, y - o + j]);
  return out;
}
function eraseBackAt(fx, fy, r = 0.45) {
  const before = S.design.backstitch.length;
  S.design.backstitch = S.design.backstitch.filter(b => distSeg(fx, fy, b) > r * Math.max(1, S.eraserSize));
  return before !== S.design.backstitch.length;
}
function distSeg(px, py, b) {
  const vx = b.x2 - b.x1, vy = b.y2 - b.y1, wx = px - b.x1, wy = py - b.y1;
  const L = vx * vx + vy * vy || 1; const tt = Math.max(0, Math.min(1, (wx * vx + wy * vy) / L));
  return Math.hypot(px - (b.x1 + tt * vx), py - (b.y1 + tt * vy));
}

// flood fill region on the composite
export function region(x, y) {
  const d = S.design, comp = composite(), target = comp[y * d.w + x];
  const mask = new Uint8Array(d.w * d.h); const stack = [[x, y]];
  while (stack.length) {
    const [cx, cy] = stack.pop();
    if (!inBounds(cx, cy)) continue; const i = cy * d.w + cx;
    if (mask[i] || comp[i] !== target) continue;
    mask[i] = 1; stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
  }
  return { mask, target };
}

function hitHandle(e) {
  if (S.sel?.type !== 'layers') return null;
  const b = selectionBox(); if (!b) return null;
  const r = canvas.getBoundingClientRect(); const c = cs();
  for (const hd of handles(b)) {
    const hx = r.left + S.panX + hd.x * c, hy = r.top + S.panY + hd.y * c;
    if (Math.abs(e.clientX - hx) < 9 && Math.abs(e.clientY - hy) < 9) return hd.k;
  }
  return null;
}
function insideSel(cell) {
  const b = selectionBox(); if (!b) return false;
  if (S.sel.type === 'area') return !!S.sel.mask[cell.y * S.design.w + cell.x];
  return cell.x >= b.x && cell.y >= b.y && cell.x < b.x + b.w && cell.y < b.y + b.h;
}
function refHit(e) {
  const ref = S.design.reference; if (!ref) return null;
  const r = canvas.getBoundingClientRect(), c = cs();
  const rx = r.left + S.panX + ref.x * c, ry = r.top + S.panY + ref.y * c, rw = ref.ws * c, rh = ref.hs * c;
  const corners = { nw: [rx, ry], ne: [rx + rw, ry], sw: [rx, ry + rh], se: [rx + rw, ry + rh] };
  for (const [k, [x, y]] of Object.entries(corners)) if (Math.abs(e.clientX - x) < 10 && Math.abs(e.clientY - y) < 10) return k;
  if (e.clientX >= rx && e.clientX <= rx + rw && e.clientY >= ry && e.clientY <= ry + rh) return 'move';
  return null;
}

function down(e) {
  canvas.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; drag = { kind: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y), z0: S.zoom }; return; }
  const cell = toCell(e.clientX, e.clientY);
  if (e.button === 1 || spaceDown || (e.button === 0 && e.altKey && !S.ghost)) { drag = { kind: 'pan', sx: e.clientX, sy: e.clientY, px: S.panX, py: S.panY }; canvas.style.cursor = 'grabbing'; return; }
  if (e.button === 2) { if (S.ghost) { S.ghost = null; emit('ghost'); } return; }

  // adjusting reference photo
  if (S.refAdjust) {
    const k = refHit(e);
    if (k) { const ref = S.design.reference; drag = { kind: 'ref', k, sx: e.clientX, sy: e.clientY, r0: { ...ref } }; }
    else drag = { kind: 'pan', sx: e.clientX, sy: e.clientY, px: S.panX, py: S.panY };
    return;
  }
  if (S.viewOnly) { drag = { kind: 'pan', sx: e.clientX, sy: e.clientY, px: S.panX, py: S.panY }; UI.onViewOnlyTry && UI.onViewOnlyTry(); return; }

  // placing a motif
  if (S.ghost) {
    const gh = S.ghost;
    const l = A.placeMotif(gh.motif, gh.x, gh.y, gh.cells, gh.w, gh.h);
    if (l) { UI.onPlaced && UI.onPlaced(gh.motif); }
    if (!e.shiftKey) { S.ghost = null; emit('ghost'); }
    setCursor();
    return;
  }
  // pending motif fill: click outside confirms nothing; ignore
  if (S.pending) return;

  // selection handles & moving work with any select tool, and with any tool when clicking inside a layer selection
  const isSel = ['lasso', 'rectSelect', 'motifSelect'].includes(S.tool);
  const hk = hitHandle(e);
  if (hk && (isSel || S.sel)) {
    checkpoint();
    const ls = A.leafLayers(A.selLayers()).filter(l => !locked(l));
    drag = { kind: 'scale', k: hk, base: ls.map(l => ({ id: l.id, x: l.x, y: l.y, w: l.w, h: l.h, cells: l.cells })), box: A.boxOf(ls), shift: e.shiftKey };
    S.scaling = true; return;
  }
  if (isSel && S.sel && insideSel(cell)) {
    checkpoint();
    if (S.sel.type === 'area') { if (!A.liftArea()) { emit(); return; } }
    drag = { kind: 'move', last: cell, moved: false }; return;
  }

  switch (S.tool) {
    case 'stitch': {
      checkpoint();
      if (S.stitchType === 'back') { const c = toCorner(e.clientX, e.clientY); drag = { kind: 'back', a: c, b: c }; return; }
      drag = { kind: 'paint', last: cell };
      withSym([[cell.x, cell.y]]).forEach(([x, y]) => paint(x, y, S.color));
      emit(); return;
    }
    case 'eraser': {
      checkpoint(); drag = { kind: 'erase', last: cell }; doErase(cell, e); emit(); return;
    }
    case 'line': case 'rect': { checkpoint(); drag = { kind: S.tool, a: cell, b: cell }; preview(); return; }
    case 'fill': {
      if (!inBounds(cell.x, cell.y)) return;
      if (S.fillMode === 'motif') {
        if (!S.fillMotif) { toast(t('fill.pickMotif', 'Pick a motif first')); return; }
        const { mask } = region(cell.x, cell.y);
        S.pending = { mask, h: 1, v: 1 };
        UI.onPendingFill && UI.onPendingFill();
        updatePendingPreview(); return;
      }
      const { mask, target } = region(cell.x, cell.y);
      if (target === S.color) return;
      checkpoint();
      mask.forEach((m, i) => { if (m) paint(i % S.design.w, (i / S.design.w) | 0, S.color); });
      commit(); return;
    }
    case 'eyedropper': {
      if (!inBounds(cell.x, cell.y)) return;
      const v = composite()[cell.y * S.design.w + cell.x];
      if (v) { setColor(v); UI.onEyedrop && UI.onEyedrop(v, e); }
      return;
    }
    case 'rectSelect': { drag = { kind: 'rsel', a: cell, b: cell }; S.sel = null; preview(); return; }
    case 'lasso': { drag = { kind: 'lasso', poly: [[cell.fx, cell.fy]] }; S.sel = null; preview(); return; }
    case 'motifSelect': {
      if (!inBounds(cell.x, cell.y)) { A.clearSel(); return; }
      let l = A.selLayers().length && e.shiftKey ? null : null;
      const top = (() => { const L = S.design.layers; for (let i = L.length - 1; i >= 0; i--) { const x = L[i]; if (isGroup(x) || !visible(x)) continue; const lx = cell.x - x.x, ly = cell.y - x.y; if (lx >= 0 && ly >= 0 && lx < x.w && ly < x.h && x.cells[ly * x.w + lx]) return x; } return null; })();
      if (!top) { A.clearSel(); return; }
      l = top.parent ? getLayer(top.parent) : top;
      if (e.shiftKey && S.sel?.type === 'layers') {
        const ids = S.sel.ids.includes(l.id) ? S.sel.ids.filter(i => i !== l.id) : [...S.sel.ids, l.id];
        A.selectLayers(ids);
      } else A.selectLayers([l.id]);
      if (!locked(l)) { checkpoint(); drag = { kind: 'move', last: cell, moved: false }; }
      return;
    }
  }
}

function doErase(cell, e) {
  const mode = S.eraseMode;
  if (mode !== 'back') stamp(cell.x, cell.y).forEach(([x, y]) => withSym([[x, y]]).forEach(([a, b]) => erase(a, b)));
  if (mode !== 'stitches') { const { fx, fy } = toCell(e.clientX, e.clientY); symPoints(0, 0); eraseBackAt(fx, fy); if (S.symmetry !== 'none') { const d = S.design; const pts = { h: [[d.w - fx, fy]], v: [[fx, d.h - fy]], '4': [[d.w - fx, fy], [fx, d.h - fy], [d.w - fx, d.h - fy]], '180': [[d.w - fx, d.h - fy]] }[S.symmetry] || []; pts.forEach(([a, b]) => eraseBackAt(a, b)); } }
}

function move(e) {
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const cell = toCell(e.clientX, e.clientY);
  S.hover = cell;
  if (S.ghost) {
    S.ghost.x = cell.x - Math.floor(S.ghost.w / 2); S.ghost.y = cell.y - Math.floor(S.ghost.h / 2);
  }
  if (!drag) { hoverCursor(e); emit('hover'); return; }
  switch (drag.kind) {
    case 'pinch': { if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const r = canvas.getBoundingClientRect(); zoomAt(drag.z0 * Math.hypot(a.x - b.x, a.y - b.y) / drag.d0, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top); } return; }
    case 'pan': S.panX = drag.px + e.clientX - drag.sx; S.panY = drag.py + e.clientY - drag.sy; emit('zoom'); return;
    case 'paint': line(drag.last.x, drag.last.y, cell.x, cell.y).forEach(p => withSym([p]).forEach(([x, y]) => paint(x, y, S.color))); drag.last = cell; emit(); return;
    case 'erase': line(drag.last.x, drag.last.y, cell.x, cell.y).forEach(([x, y]) => doErase({ x, y }, e)); drag.last = cell; emit(); return;
    case 'back': drag.b = toCorner(e.clientX, e.clientY); preview(); return;
    case 'line': case 'rect': case 'rsel': drag.b = cell; preview(); return;
    case 'lasso': drag.poly.push([cell.fx, cell.fy]); preview(); return;
    case 'move': {
      const dx = cell.x - drag.last.x, dy = cell.y - drag.last.y;
      if (dx || dy) { A.moveSel(dx, dy, { record: false }); drag.last = cell; drag.moved = true; }
      return;
    }
    case 'scale': {
      const B = drag.box; const k = drag.k;
      let nx = k.includes('w') ? B.x + B.w - cell.x : cell.x + 1 - B.x;
      let ny = k.includes('n') ? B.y + B.h - cell.y : cell.y + 1 - B.y;
      nx = Math.max(1, nx); ny = Math.max(1, ny);
      if (!e.shiftKey) { const f = Math.max(nx / B.w, ny / B.h); nx = Math.max(1, Math.round(B.w * f)); ny = Math.max(1, Math.round(B.h * f)); }
      if (nx * ny > 300 * 300) { toast(t('scale.tooLarge', 'This selection is too large to scale. Select a smaller area.')); return; }
      A.scaleSel(nx, ny, drag.base);
      // keep the opposite corner fixed
      const ls = drag.base.map(b => getLayer(b.id)).filter(Boolean);
      const nb = A.boxOf(ls);
      const ax = k.includes('w') ? B.x + B.w - nb.w : B.x, ay = k.includes('n') ? B.y + B.h - nb.h : B.y;
      ls.forEach(l => { l.x += ax - nb.x; l.y += ay - nb.y; }); touch(); emit();
      return;
    }
    case 'ref': {
      const ref = S.design.reference, c = cs(), dx = (e.clientX - drag.sx) / c, dy = (e.clientY - drag.sy) / c, r0 = drag.r0;
      if (drag.k === 'move') { ref.x = r0.x + dx; ref.y = r0.y + dy; }
      else {
        const ratio = r0.ws / r0.hs;
        let w = drag.k.includes('w') ? r0.ws - dx : r0.ws + dx;
        w = Math.max(4, w); const h = w / ratio;
        if (drag.k.includes('w')) ref.x = r0.x + r0.ws - w;
        if (drag.k.includes('n')) ref.y = r0.y + r0.hs - h;
        ref.ws = w; ref.hs = h;
      }
      UI.onRefChange && UI.onRefChange(); emit(); return;
    }
  }
}
function hoverCursor(e) {
  if (S.refAdjust) { const k = refHit(e); canvas.style.cursor = !k ? 'grab' : k === 'move' ? 'move' : (k === 'nw' || k === 'se' ? 'nwse-resize' : 'nesw-resize'); return; }
  const hk = hitHandle(e);
  if (hk) { canvas.style.cursor = hk === 'nw' || hk === 'se' ? 'nwse-resize' : 'nesw-resize'; return; }
  if (['lasso', 'rectSelect', 'motifSelect'].includes(S.tool) && S.sel && insideSel(toCell(e.clientX, e.clientY))) { canvas.style.cursor = 'move'; return; }
  if (!spaceDown) setCursor();
}

function up(e) {
  ptrs.delete(e.pointerId);
  if (!drag) return;
  const d = drag; drag = null;
  switch (d.kind) {
    case 'pinch': case 'pan': setCursor(); return;
    case 'paint': case 'erase': commit(); return;
    case 'back': {
      S.preview = null;
      if (d.a.x === d.b.x && d.a.y === d.b.y) { emit(); return; }
      const seg = { x1: d.a.x, y1: d.a.y, x2: d.b.x, y2: d.b.y, c: S.color };
      symSegs(seg).forEach(s => S.design.backstitch.push(s));
      commit(); return;
    }
    case 'line': case 'rect': {
      const pts = d.kind === 'line' ? line(d.a.x, d.a.y, d.b.x, d.b.y) : rectPts(d.a, d.b);
      withSym(pts).forEach(([x, y]) => paint(x, y, S.color));
      S.preview = null; commit(); return;
    }
    case 'rsel': {
      S.preview = null;
      const x = Math.min(d.a.x, d.b.x), y = Math.min(d.a.y, d.b.y);
      A.setAreaSel(A.maskFromRect(x, y, Math.abs(d.a.x - d.b.x) + 1, Math.abs(d.a.y - d.b.y) + 1));
      return;
    }
    case 'lasso': {
      S.preview = null;
      if (d.poly.length < 3) { A.clearSel(); return; }
      const dd = S.design, mask = new Uint8Array(dd.w * dd.h);
      for (let y = 0; y < dd.h; y++) for (let x = 0; x < dd.w; x++) if (pip(x + .5, y + .5, d.poly)) mask[y * dd.w + x] = 1;
      A.setAreaSel(mask); return;
    }
    case 'move': if (d.moved) commit(); else { emit(); } return;
    case 'scale': S.scaling = false; commit(); toast(t('scale.hint', 'Drag a corner to scale. Hold Shift to change width and height separately.'), { ms: 2500 }); return;
    case 'ref': UI.onRefChange && UI.onRefChange(true); return;
  }
}
function pip(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}

function preview() {
  if (!drag) { S.preview = null; emit(); return; }
  if (drag.kind === 'line' || drag.kind === 'rect') {
    const pts = drag.kind === 'line' ? line(drag.a.x, drag.a.y, drag.b.x, drag.b.y) : rectPts(drag.a, drag.b);
    S.preview = { cells: withSym(pts).map(([x, y]) => [x, y, S.color]) };
  } else if (drag.kind === 'back') {
    S.preview = { segs: symSegs({ x1: drag.a.x, y1: drag.a.y, x2: drag.b.x, y2: drag.b.y, c: S.color }) };
  } else if (drag.kind === 'rsel') {
    S.preview = { rect: { x: Math.min(drag.a.x, drag.b.x), y: Math.min(drag.a.y, drag.b.y), w: Math.abs(drag.a.x - drag.b.x) + 1, h: Math.abs(drag.a.y - drag.b.y) + 1 } };
  } else if (drag.kind === 'lasso') S.preview = { poly: drag.poly };
  emit();
}

// ---------- motif fill ----------
export function pendingCells() {
  const p = S.pending, m = S.fillMotif; if (!p || !m) return [];
  const d = S.design, b = A.maskBounds(p.mask); if (!b) return [];
  const out = [];
  const stepX = m.w + p.h, stepY = m.h + p.v;
  for (let ty = b.y; ty < b.y + b.h; ty += stepY) for (let tx = b.x; tx < b.x + b.w; tx += stepX) {
    // place the whole motif only if all its stitches land inside the area
    let ok = true;
    for (let y = 0; y < m.h && ok; y++) for (let x = 0; x < m.w; x++) {
      if (!m.cells[y * m.w + x]) continue;
      const cx = tx + x, cy = ty + y;
      if (cx >= d.w || cy >= d.h || !p.mask[cy * d.w + cx]) { ok = false; break; }
    }
    if (!ok) continue;
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) { const v = m.cells[y * m.w + x]; if (v) out.push([tx + x, ty + y, v]); }
  }
  return out;
}
export function updatePendingPreview() { S.preview = S.pending ? { cells: pendingCells() } : null; emit(); }
export function confirmPending() {
  const cells = pendingCells();
  S.pending = null; S.preview = null;
  if (!cells.length) { toast(t('fill.noRoom', 'That area is too small for this motif.')); emit(); return; }
  checkpoint(); cells.forEach(([x, y, v]) => paint(x, y, v)); commit();
}
export function cancelPending() { S.pending = null; S.preview = null; emit(); }
