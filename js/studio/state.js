// Studio state: the open design, layers, selection, undo/redo, saving.
import { Designs, Account, uid, LS } from '../store.js';
import { CONFIG } from '../config.js';

export const S = {
  design: null,
  viewOnly: false,
  tool: 'stitch',          // stitch | eraser | fill | line | rect | eyedropper | lasso | rectSelect | motifSelect
  stitchType: 'cross',     // cross | back
  eraseMode: 'both',       // both | stitches | back
  eraserSize: 1,
  fillMode: 'color',       // color | motif
  fillMotif: null,
  symmetry: 'none',        // none | h | v | 4 | 180
  color: '321',
  recent: LS.get('recentColors', ['321', '310', '3801', '699', '796', '725']),
  view: LS.get('viewMode', 'block'), // block | stitch | symbol
  zoom: 1, panX: 0, panY: 0,
  sel: null,               // {type:'layers', ids:[]} | {type:'area', mask:Uint8Array, bounds}
  ghost: null,             // motif being placed {motif, x, y, rot, flipH, flipV}
  pending: null,           // pending motif fill
  hover: null,             // {x,y} cursor cell
  panel: LS.get('panel', 'motifs'),
  rulerInches: false,
  peek: false,
  refAdjust: null,
};

const listeners = new Set();
export const on = fn => listeners.add(fn);
let raf = 0;
export function emit(kind = 'render') {
  pendingKinds.add(kind);
  if (!raf) raf = requestAnimationFrame(() => { raf = 0; const k = new Set(pendingKinds); pendingKinds.clear(); listeners.forEach(f => f(k)); });
}
const pendingKinds = new Set();

// ---------- layers ----------
export const layers = () => S.design.layers;
export const getLayer = id => S.design.layers.find(l => l.id === id);
export const isGroup = l => l.kind === 'group';
export function visible(l) {
  if (!l.visible) return false;
  if (l.parent) { const p = getLayer(l.parent); if (p && !p.visible) return false; }
  return true;
}
export function locked(l) {
  if (l.locked) return true;
  if (l.parent) { const p = getLayer(l.parent); if (p && p.locked) return true; }
  return false;
}
export function cellOf(l, x, y) {
  const lx = x - l.x, ly = y - l.y;
  if (lx < 0 || ly < 0 || lx >= l.w || ly >= l.h) return null;
  return l.cells[ly * l.w + lx];
}
export function setCellOf(l, x, y, v) {
  const lx = x - l.x, ly = y - l.y;
  if (lx < 0 || ly < 0 || lx >= l.w || ly >= l.h) return false;
  l.cells[ly * l.w + lx] = v; return true;
}

let compCache = null, compVersion = -1;
let version = 0;
export const touch = () => { version++; };
// composite: what is actually visible on each cell (top layer wins)
export function composite() {
  if (compCache && compVersion === version) return compCache;
  const { w, h } = S.design;
  const out = new Array(w * h).fill(null);
  for (const l of S.design.layers) {
    if (isGroup(l) || !visible(l)) continue;
    for (let y = 0; y < l.h; y++) {
      const cy = l.y + y; if (cy < 0 || cy >= h) continue;
      for (let x = 0; x < l.w; x++) {
        const v = l.cells[y * l.w + x]; if (!v) continue;
        const cx = l.x + x; if (cx < 0 || cx >= w) continue;
        out[cy * w + cx] = v;
      }
    }
  }
  compCache = out; compVersion = version;
  return out;
}
export function topLayerAt(x, y, { includeLocked = false } = {}) {
  const L = S.design.layers;
  for (let i = L.length - 1; i >= 0; i--) {
    const l = L[i];
    if (isGroup(l) || !visible(l)) continue;
    if (!includeLocked && locked(l)) continue;
    if (cellOf(l, x, y)) return l;
  }
  return null;
}

export function newLayer(props) {
  return { id: uid(), name: 'Layer', kind: 'drawing', x: 0, y: 0, w: 1, h: 1, cells: [null], visible: true, locked: false, parent: null, ...props };
}
// The freehand layer stitches are drawn into
export function drawingLayer() {
  const d = S.design;
  if (S.sel?.type === 'layers' && S.sel.ids.length === 1) {
    const l = getLayer(S.sel.ids[0]);
    if (l && l.kind === 'drawing' && !locked(l) && visible(l)) { fitDrawing(l); return l; }
  }
  let l = [...d.layers].reverse().find(l => l.kind === 'drawing' && l.name === 'Drawing' && !locked(l) && visible(l));
  if (!l) {
    l = newLayer({ name: 'Drawing', kind: 'drawing', w: d.w, h: d.h, cells: new Array(d.w * d.h).fill(null) });
    d.layers.push(l);
  }
  fitDrawing(l);
  return l;
}
// make a drawing layer cover the whole canvas
export function fitDrawing(l) {
  const { w, h } = S.design;
  if (l.x === 0 && l.y === 0 && l.w === w && l.h === h) return;
  const cells = new Array(w * h).fill(null);
  for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) {
    const v = l.cells[y * l.w + x]; const cx = l.x + x, cy = l.y + y;
    if (v && cx >= 0 && cy >= 0 && cx < w && cy < h) cells[cy * w + cx] = v;
  }
  Object.assign(l, { x: 0, y: 0, w, h, cells });
}

// Paint one cell into the drawing layer and clear anything above it that would hide it.
export function paint(x, y, v) {
  const { w, h } = S.design;
  if (x < 0 || y < 0 || x >= w || y >= h) return;
  const dl = drawingLayer();
  setCellOf(dl, x, y, v);
  const idx = S.design.layers.indexOf(dl);
  for (let i = idx + 1; i < S.design.layers.length; i++) {
    const l = S.design.layers[i];
    if (isGroup(l) || locked(l) || !visible(l)) continue;
    if (cellOf(l, x, y)) setCellOf(l, x, y, null);
  }
  touch();
}
export function erase(x, y) {
  for (const l of S.design.layers) {
    if (isGroup(l) || locked(l) || !visible(l)) continue;
    if (cellOf(l, x, y)) setCellOf(l, x, y, null);
  }
  touch();
}

// symmetry partner points
export function symPoints(x, y) {
  const { w, h } = S.design;
  const mx = w - 1 - x, my = h - 1 - y;
  switch (S.symmetry) {
    case 'h': return [[x, y], [mx, y]];
    case 'v': return [[x, y], [x, my]];
    case '4': return [[x, y], [mx, y], [x, my], [mx, my]];
    case '180': return [[x, y], [mx, my]];
    default: return [[x, y]];
  }
}
export function symSegs(s) {
  const { w, h } = S.design; // backstitch corner space is 0..w
  const fx = v => w - v, fy = v => h - v;
  const out = [s];
  const add = (x1, y1, x2, y2) => out.push({ ...s, x1, y1, x2, y2 });
  if (S.symmetry === 'h' || S.symmetry === '4') add(fx(s.x1), s.y1, fx(s.x2), s.y2);
  if (S.symmetry === 'v' || S.symmetry === '4') add(s.x1, fy(s.y1), s.x2, fy(s.y2));
  if (S.symmetry === '4' || S.symmetry === '180') add(fx(s.x1), fy(s.y1), fx(s.x2), fy(s.y2));
  return out;
}

// ---------- transforms on cell grids ----------
export function rotGrid(g, cw = true) {
  const { w, h, cells } = g; const out = new Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = cells[y * w + x];
    const nx = cw ? h - 1 - y : y, ny = cw ? x : w - 1 - x;
    out[ny * h + nx] = v;
  }
  return { w: h, h: w, cells: out };
}
export function flipGrid(g, horiz = true) {
  const { w, h, cells } = g; const out = new Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = horiz ? cells[y * w + (w - 1 - x)] : cells[(h - 1 - y) * w + x];
  return { w, h, cells: out };
}
export function scaleGrid(g, nw, nh) {
  const out = new Array(nw * nh);
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
    const sx = Math.min(g.w - 1, Math.floor((x + .5) * g.w / nw)), sy = Math.min(g.h - 1, Math.floor((y + .5) * g.h / nh));
    out[y * nw + x] = g.cells[sy * g.w + sx];
  }
  return { w: nw, h: nh, cells: out };
}
export function trimGrid(g) {
  let x0 = g.w, y0 = g.h, x1 = -1, y1 = -1;
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (g.cells[y * g.w + x]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  if (x1 < 0) return null;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, cells = new Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cells[y * w + x] = g.cells[(y + y0) * g.w + x + x0];
  return { w, h, cells, dx: x0, dy: y0 };
}

// ---------- history ----------
const undoStack = [], redoStack = [];
function snap() {
  const d = S.design;
  return { w: d.w, h: d.h, layers: structuredClone(d.layers), backstitch: structuredClone(d.backstitch), fabric: { ...d.fabric }, reference: d.reference ? { ...d.reference } : null };
}
let lastSnap = null;
export function beginHistory() { lastSnap = snap(); }
// call before a change; commit() after
export function checkpoint() {
  undoStack.push(lastSnap || snap());
  if (undoStack.length > 80) undoStack.shift();
  redoStack.length = 0;
}
export function commit(kind = 'change') {
  lastSnap = snap();
  touch();
  scheduleSave();
  emit(kind);
}
function restore(s) {
  Object.assign(S.design, { w: s.w, h: s.h, layers: s.layers, backstitch: s.backstitch, fabric: s.fabric, reference: s.reference });
  S.sel = null; touch(); lastSnap = snap(); scheduleSave(); emit('change');
}
export function undo() { if (!undoStack.length || S.viewOnly) return; redoStack.push(snap()); restore(undoStack.pop()); }
export function redo() { if (!redoStack.length || S.viewOnly) return; undoStack.push(snap()); restore(redoStack.pop()); }
export const canUndo = () => undoStack.length > 0;
export const canRedo = () => redoStack.length > 0;

// ---------- saving ----------
let saveTimer = 0;
export let saveState = 'saved';
export let thumbMaker = null;
export const setThumbMaker = f => { thumbMaker = f; };
export function scheduleSave() {
  if (S.viewOnly) return;
  saveState = 'saving'; emit('save');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 600);
}
export async function saveNow() {
  clearTimeout(saveTimer);
  try {
    if (thumbMaker) S.design.thumb = thumbMaker();
    await Designs.save(S.design);
    saveState = navigator.onLine === false ? 'offline' : 'saved';
  } catch (e) { console.error(e); saveState = 'error'; }
  emit('save');
}
window.addEventListener('beforeunload', e => { if (saveState === 'saving') { saveNow(); e.preventDefault(); } });

export function isPro() { return Account.isPro(); }
export function maxCanvas() { return isPro() ? CONFIG.pro.maxCanvas : CONFIG.free.canvas; }

export function setColor(id) {
  S.color = id;
  S.recent = [id, ...S.recent.filter(c => c !== id)].slice(0, 10);
  LS.set('recentColors', S.recent);
  const cl = LS.get('checklist', {}); if (!cl.choseColor) { cl.choseColor = true; LS.set('checklist', cl); }
  emit('color');
}
export function checklistDone(k) { const cl = LS.get('checklist', {}); if (!cl[k]) { cl[k] = true; LS.set('checklist', cl); } }

// stitch counts per color (including backstitch-only colors)
export function usage() {
  const counts = new Map();
  for (const v of composite()) if (v) counts.set(v, (counts.get(v) || 0) + 1);
  const back = new Map();
  for (const b of S.design.backstitch) back.set(b.c, (back.get(b.c) || 0) + 1);
  for (const c of back.keys()) if (!counts.has(c)) counts.set(c, 0);
  return { counts, back };
}
