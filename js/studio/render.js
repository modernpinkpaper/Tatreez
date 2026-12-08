// Draws the canvas: fabric, reference photo, stitches, grid, rulers, selection, previews.
import { S, composite, getLayer, isGroup, visible, emit } from './state.js';
import { color, SYMBOLS, lum } from '../colors.js';
import { drawX, shade } from '../draw.js';

export const RULER = 22;
export const BASE = 16; // px per stitch at 100%
export const cs = () => BASE * S.zoom;

let cv, g, stage, dpr = 1;
const bitmap = document.createElement('canvas');
let bitmapVersion = null;
const refImg = new Image();
let refSrc = null;

export function initRender(canvas, stageEl) {
  cv = canvas; stage = stageEl; g = cv.getContext('2d');
  new ResizeObserver(resize).observe(stage);
  resize();
}
function resize() {
  dpr = window.devicePixelRatio || 1;
  const r = stage.getBoundingClientRect();
  cv.width = Math.max(1, r.width * dpr); cv.height = Math.max(1, r.height * dpr);
  cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px';
  draw();
}
export function viewSize() { return { w: cv.width / dpr, h: cv.height / dpr }; }

export function toCell(clientX, clientY) {
  const r = cv.getBoundingClientRect();
  const x = (clientX - r.left - S.panX) / cs(), y = (clientY - r.top - S.panY) / cs();
  return { x: Math.floor(x), y: Math.floor(y), fx: x, fy: y };
}
export function toCorner(clientX, clientY) {
  const { fx, fy } = toCell(clientX, clientY);
  return { x: Math.round(fx), y: Math.round(fy) };
}

export function fit() {
  const { w, h } = viewSize();
  const d = S.design;
  const z = Math.min((w - RULER - 48) / (d.w * BASE), (h - RULER - 110) / (d.h * BASE));
  S.zoom = Math.max(0.05, Math.min(8, z));
  center();
}
export function center() {
  const { w, h } = viewSize(); const d = S.design;
  S.panX = RULER + (w - RULER - d.w * cs()) / 2;
  S.panY = RULER + 30 + (h - RULER - 30 - d.h * cs()) / 2;
  emit();
}
export function zoomAt(z, sx, sy) {
  z = Math.max(0.05, Math.min(8, z));
  if (sx == null) { const v = viewSize(); sx = v.w / 2; sy = v.h / 2; }
  const wx = (sx - S.panX) / cs(), wy = (sy - S.panY) / cs();
  S.zoom = z;
  S.panX = sx - wx * cs(); S.panY = sy - wy * cs();
  emit('zoom');
}

// symbol for each color, given in order of most used
export function symbolMap() {
  const counts = new Map();
  for (const v of composite()) if (v) counts.set(v, (counts.get(v) || 0) + 1);
  for (const b of S.design.backstitch) if (!counts.has(b.c)) counts.set(b.c, 0);
  const ids = [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a));
  const m = {}; ids.forEach((id, i) => m[id] = SYMBOLS[i % SYMBOLS.length]);
  return m;
}

function refreshBitmap(comp) {
  const d = S.design;
  if (bitmapVersion === comp && bitmap.width === d.w && bitmap.height === d.h) return;
  bitmap.width = d.w; bitmap.height = d.h;
  const bg = bitmap.getContext('2d');
  const img = bg.createImageData(d.w, d.h);
  const cache = new Map();
  for (let i = 0; i < comp.length; i++) {
    const v = comp[i]; if (!v) continue;
    let rgb = cache.get(v);
    if (!rgb) { const n = parseInt(color(v).hex.slice(1), 16); rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; cache.set(v, rgb); }
    img.data[i * 4] = rgb[0]; img.data[i * 4 + 1] = rgb[1]; img.data[i * 4 + 2] = rgb[2]; img.data[i * 4 + 3] = 255;
  }
  bg.putImageData(img, 0, 0);
  bitmapVersion = comp;
}

export function draw() {
  if (!g || !S.design) return;
  const d = S.design, c = cs();
  const { w: VW, h: VH } = viewSize();
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--canvas-bg') || '#f1f0ec';
  g.fillRect(0, 0, VW, VH);

  const ox = S.panX, oy = S.panY;
  const W = d.w * c, H = d.h * c;
  // shadow + fabric
  g.save(); g.shadowColor = 'rgba(0,0,0,.12)'; g.shadowBlur = 8; g.shadowOffsetY = 1;
  g.fillStyle = d.fabric.color; g.fillRect(ox, oy, W, H); g.restore();
  const dark = lum(d.fabric.color) < 0.3;

  // reference photo
  const ref = d.reference;
  if (ref && ref.src && ref.visible !== false && !S.peek) {
    if (refSrc !== ref.src) { refSrc = ref.src; refImg.onload = () => emit(); refImg.src = ref.src; }
    if (refImg.complete && refImg.naturalWidth) {
      const rx = ox + ref.x * c, ry = oy + ref.y * c, rw = ref.ws * c, rh = ref.hs * c;
      g.save();
      g.filter = ref.gray ? 'grayscale(1)' : 'none';
      g.globalAlpha = (ref.opacity ?? 50) / 100 * 0.35;
      g.drawImage(refImg, rx, ry, rw, rh); // faded outside canvas
      g.beginPath(); g.rect(ox, oy, W, H); g.clip();
      g.globalAlpha = (ref.opacity ?? 50) / 100;
      g.drawImage(refImg, rx, ry, rw, rh);
      g.restore();
      if (S.refAdjust) {
        g.strokeStyle = '#990066'; g.lineWidth = 1.5; g.setLineDash([5, 4]); g.strokeRect(rx, ry, rw, rh); g.setLineDash([]);
        g.fillStyle = '#fff';
        [[rx, ry], [rx + rw, ry], [rx, ry + rh], [rx + rw, ry + rh]].forEach(([x, y]) => { g.fillRect(x - 5, y - 5, 10, 10); g.strokeRect(x - 5, y - 5, 10, 10); });
      }
    }
  }

  // visible cell range
  const x0 = Math.max(0, Math.floor((-ox) / c)), y0 = Math.max(0, Math.floor((-oy) / c));
  const x1 = Math.min(d.w, Math.ceil((VW - ox) / c)), y1 = Math.min(d.h, Math.ceil((VH - oy) / c));

  const comp = composite();
  const sym = S.view === 'symbol' ? symbolMap() : null;
  g.save(); g.beginPath(); g.rect(ox, oy, W, H); g.clip();
  if (c < 6 || (S.view === 'symbol' && c < 10)) {
    refreshBitmap(comp);
    g.imageSmoothingEnabled = false;
    g.globalAlpha = S.view === 'symbol' ? 0.55 : 1;
    g.drawImage(bitmap, ox, oy, W, H);
    g.globalAlpha = 1;
  } else {
    const gap = S.view === 'block' ? Math.max(0.5, c * 0.06) : 0;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `600 ${Math.floor(c * 0.62)}px Inter, system-ui, sans-serif`;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const v = comp[y * d.w + x]; if (!v) continue;
      const hex = color(v).hex, px = ox + x * c, py = oy + y * c;
      if (S.view === 'stitch') drawX(g, px, py, c, hex);
      else if (S.view === 'symbol') {
        g.fillStyle = hex; g.globalAlpha = 0.35; g.fillRect(px, py, c, c); g.globalAlpha = 1;
        g.fillStyle = lum(hex) > 0.45 ? '#222' : shade(hex, -0.35);
        if (lum(hex) < 0.08) g.fillStyle = '#000';
        g.fillText(sym[v] || '?', px + c / 2, py + c / 2 + 0.5);
      } else { g.fillStyle = hex; g.fillRect(px + gap / 2, py + gap / 2, c - gap, c - gap); }
    }
  }
  // grid
  if (c >= 5) {
    g.lineWidth = 1;
    const thin = dark ? 'rgba(255,255,255,.10)' : 'rgba(120,90,40,.13)';
    const thick = dark ? 'rgba(255,255,255,.28)' : 'rgba(120,90,40,.32)';
    for (let x = x0; x <= x1; x++) { g.strokeStyle = x % 10 === 0 ? thick : thin; const px = Math.round(ox + x * c) + .5; g.beginPath(); g.moveTo(px, oy); g.lineTo(px, oy + H); g.stroke(); }
    for (let y = y0; y <= y1; y++) { g.strokeStyle = y % 10 === 0 ? thick : thin; const py = Math.round(oy + y * c) + .5; g.beginPath(); g.moveTo(ox, py); g.lineTo(ox + W, py); g.stroke(); }
  }
  // centre lines
  g.strokeStyle = 'rgba(153,0,102,.55)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(Math.round(ox + d.w / 2 * c) + .5, oy); g.lineTo(Math.round(ox + d.w / 2 * c) + .5, oy + H);
  g.moveTo(ox, Math.round(oy + d.h / 2 * c) + .5); g.lineTo(ox + W, Math.round(oy + d.h / 2 * c) + .5); g.stroke();
  // symmetry axes
  if (S.symmetry !== 'none') {
    g.setLineDash([6, 4]); g.strokeStyle = 'rgba(0,78,70,.8)'; g.lineWidth = 1.5; g.beginPath();
    if (S.symmetry === 'h' || S.symmetry === '4' || S.symmetry === '180') { g.moveTo(ox + W / 2, oy); g.lineTo(ox + W / 2, oy + H); }
    if (S.symmetry === 'v' || S.symmetry === '4' || S.symmetry === '180') { g.moveTo(ox, oy + H / 2); g.lineTo(ox + W, oy + H / 2); }
    g.stroke(); g.setLineDash([]);
  }
  // backstitch
  g.lineCap = 'round';
  for (const b of d.backstitch) {
    g.strokeStyle = S.view === 'symbol' ? shade(color(b.c).hex, -0.2) : color(b.c).hex;
    g.lineWidth = Math.max(1.5, c * 0.16);
    g.beginPath(); g.moveTo(ox + b.x1 * c, oy + b.y1 * c); g.lineTo(ox + b.x2 * c, oy + b.y2 * c); g.stroke();
  }
  // area selection tint
  if (S.sel?.type === 'area') {
    const m = S.sel.mask; g.fillStyle = 'rgba(153,0,102,.16)';
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (m[y * d.w + x]) g.fillRect(ox + x * c, oy + y * c, c, c);
  }
  // tool previews (line / rect / lasso / fill pending)
  const P = S.preview;
  if (P?.cells) {
    g.globalAlpha = 0.75;
    for (const [x, y, v] of P.cells) { if (x < 0 || y < 0 || x >= d.w || y >= d.h) continue; g.fillStyle = v ? color(v).hex : '#fff'; g.fillRect(ox + x * c + .5, oy + y * c + .5, c - 1, c - 1); }
    g.globalAlpha = 1;
  }
  if (P?.segs) { g.lineWidth = Math.max(1.5, c * .16); for (const s of P.segs) { g.strokeStyle = color(s.c).hex; g.beginPath(); g.moveTo(ox + s.x1 * c, oy + s.y1 * c); g.lineTo(ox + s.x2 * c, oy + s.y2 * c); g.stroke(); } }
  if (P?.poly && P.poly.length > 1) {
    g.strokeStyle = '#990066'; g.setLineDash([4, 3]); g.lineWidth = 1.5; g.beginPath();
    P.poly.forEach(([x, y], i) => i ? g.lineTo(ox + x * c, oy + y * c) : g.moveTo(ox + x * c, oy + y * c)); g.stroke(); g.setLineDash([]);
  }
  if (P?.rect) { const r = P.rect; g.strokeStyle = '#990066'; g.setLineDash([4, 3]); g.lineWidth = 1.5; g.strokeRect(ox + r.x * c, oy + r.y * c, r.w * c, r.h * c); g.setLineDash([]); }
  g.restore();

  // ghost motif
  if (S.ghost) {
    const gh = S.ghost;
    g.globalAlpha = 0.55;
    for (let y = 0; y < gh.h; y++) for (let x = 0; x < gh.w; x++) { const v = gh.cells[y * gh.w + x]; if (v) { g.fillStyle = color(v).hex; g.fillRect(ox + (gh.x + x) * c + .5, oy + (gh.y + y) * c + .5, c - 1, c - 1); } }
    g.globalAlpha = 1;
    g.strokeStyle = '#990066'; g.setLineDash([4, 3]); g.lineWidth = 1.2; g.strokeRect(ox + gh.x * c, oy + gh.y * c, gh.w * c, gh.h * c); g.setLineDash([]);
  }
  // layer selection box + handles
  const box = selectionBox();
  if (box) {
    g.strokeStyle = '#990066'; g.lineWidth = 1.5; g.setLineDash([5, 4]);
    g.strokeRect(ox + box.x * c, oy + box.y * c, box.w * c, box.h * c); g.setLineDash([]);
    if (S.sel.type === 'layers' && !S.viewOnly) {
      g.fillStyle = '#fff'; g.strokeStyle = '#990066';
      handles(box).forEach(({ x, y }) => { g.beginPath(); g.rect(ox + x * c - 5, oy + y * c - 5, 10, 10); g.fill(); g.stroke(); });
    }
    if (S.scaling) {
      g.fillStyle = '#990066'; g.font = '600 12px Inter, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'bottom';
      g.fillText(`${box.w} × ${box.h} st`, ox + box.x * c, oy + box.y * c - 6);
    }
  }
  // hover / eraser cursor
  if (S.hover && !S.ghost && !S.viewOnly && ['stitch', 'eraser', 'fill', 'line', 'rect', 'eyedropper'].includes(S.tool)) {
    const { x, y } = S.hover;
    if (S.tool === 'stitch' && S.stitchType === 'back') {
      const cx = Math.round(S.hover.fx), cy = Math.round(S.hover.fy);
      g.fillStyle = '#990066'; g.beginPath(); g.arc(ox + cx * c, oy + cy * c, 3.5, 0, 7); g.fill();
    } else {
      const sz = S.tool === 'eraser' ? S.eraserSize : 1; const o = Math.floor((sz - 1) / 2);
      g.strokeStyle = S.tool === 'eraser' ? '#333' : '#990066'; g.lineWidth = 1.5;
      g.strokeRect(ox + (x - o) * c, oy + (y - o) * c, sz * c, sz * c);
    }
  }
  // rulers
  drawRulers(VW, VH);
}

export function handles(b) {
  return [{ x: b.x, y: b.y, k: 'nw' }, { x: b.x + b.w, y: b.y, k: 'ne' }, { x: b.x, y: b.y + b.h, k: 'sw' }, { x: b.x + b.w, y: b.y + b.h, k: 'se' }];
}
export function selectionBox() {
  if (!S.sel) return null;
  if (S.sel.type === 'area') return S.sel.bounds;
  const ls = S.sel.ids.map(getLayer).filter(Boolean).flatMap(l => isGroup(l) ? S.design.layers.filter(c => c.parent === l.id) : [l]);
  if (!ls.length) return null;
  const x = Math.min(...ls.map(l => l.x)), y = Math.min(...ls.map(l => l.y));
  const x2 = Math.max(...ls.map(l => l.x + l.w)), y2 = Math.max(...ls.map(l => l.y + l.h));
  return { x, y, w: x2 - x, h: y2 - y };
}

function drawRulers(VW, VH) {
  const d = S.design, c = cs();
  g.fillStyle = 'rgba(241,240,236,.96)';
  g.fillRect(0, 0, VW, RULER); g.fillRect(0, 0, RULER, VH);
  g.fillStyle = '#8a8288'; g.font = '10px Inter, system-ui, sans-serif'; g.textBaseline = 'middle';
  const spiN = (d.fabric.count || 14) / (d.fabric.over || 1);
  let step = 10;
  if (S.rulerInches) step = spiN;
  while (step * c < 34) step *= 2;
  g.textAlign = 'center';
  for (let v = 0; v <= d.w + 0.001; v += step) {
    const px = S.panX + v * c; if (px < RULER || px > VW) continue;
    g.fillText(S.rulerInches ? `${+(v / spiN).toFixed(1)}"` : Math.round(v), px, RULER / 2);
  }
  for (let v = 0; v <= d.h + 0.001; v += step) {
    const py = S.panY + v * c; if (py < RULER || py > VH) continue;
    g.save(); g.translate(RULER / 2, py); g.rotate(-Math.PI / 2); g.fillText(S.rulerInches ? `${+(v / spiN).toFixed(1)}"` : Math.round(v), 0, 0); g.restore();
  }
  if (S.hover) {
    g.fillStyle = 'rgba(153,0,102,.25)';
    g.fillRect(S.panX + S.hover.x * c, 0, c, RULER); g.fillRect(0, S.panY + S.hover.y * c, RULER, c);
  }
  g.fillStyle = '#e6e2dc'; g.fillRect(0, 0, RULER, RULER);
}

// Small picture of the design for the dashboard card
export function makeThumb(max = 220) {
  const d = S.design;
  const s = Math.max(1, Math.floor(max / Math.max(d.w, d.h)));
  const c = document.createElement('canvas'); c.width = d.w * s; c.height = d.h * s;
  const t = c.getContext('2d');
  t.fillStyle = d.fabric.color; t.fillRect(0, 0, c.width, c.height);
  const comp = composite();
  for (let i = 0; i < comp.length; i++) { const v = comp[i]; if (v) { t.fillStyle = color(v).hex; t.fillRect((i % d.w) * s, Math.floor(i / d.w) * s, s, s); } }
  t.lineCap = 'round';
  for (const b of d.backstitch) { t.strokeStyle = color(b.c).hex; t.lineWidth = Math.max(1, s * .3); t.beginPath(); t.moveTo(b.x1 * s, b.y1 * s); t.lineTo(b.x2 * s, b.y2 * s); t.stroke(); }
  return c.toDataURL('image/png');
}
