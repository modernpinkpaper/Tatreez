// Drawing helpers for motif pictures and stitch shapes.
import { color } from './colors.js';

// Draw a motif ({w,h,cells}) into a canvas so it fits `box` pixels.
export function motifCanvas(m, box = 96, { gap = 0.12, fit = true, bg = null, style = 'block' } = {}) {
  const c = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const s = fit ? Math.max(1, Math.floor(box / Math.max(m.w, m.h))) : box;
  c.width = m.w * s * dpr; c.height = m.h * s * dpr;
  c.style.width = m.w * s + 'px'; c.style.height = m.h * s + 'px';
  const g = c.getContext('2d');
  g.scale(dpr, dpr);
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, m.w * s, m.h * s); }
  const gp = s >= 4 ? Math.max(0.5, s * gap) : 0;
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const v = m.cells[y * m.w + x];
    if (!v) continue;
    const hex = color(v).hex;
    if (style === 'stitch' && s >= 6) drawX(g, x * s, y * s, s, hex);
    else { g.fillStyle = hex; g.fillRect(x * s + gp / 2, y * s + gp / 2, s - gp, s - gp); }
  }
  return c;
}

// one cross stitch, drawn as two thick strokes with a soft shade
export function drawX(g, x, y, s, hex) {
  const p = s * 0.14, w = Math.max(1, s * 0.26);
  g.lineCap = 'round';
  g.lineWidth = w;
  g.strokeStyle = shade(hex, -0.18);
  g.beginPath(); g.moveTo(x + p, y + p); g.lineTo(x + s - p, y + s - p); g.stroke();
  g.strokeStyle = hex;
  g.beginPath(); g.moveTo(x + s - p, y + p); g.lineTo(x + p, y + s - p); g.stroke();
  if (s >= 10) {
    g.lineWidth = Math.max(0.5, w * 0.25);
    g.strokeStyle = shade(hex, 0.35);
    g.beginPath(); g.moveTo(x + s - p * 1.6, y + p * 1.9); g.lineTo(x + s * 0.55, y + s * 0.42); g.stroke();
  }
}
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const f = v => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  return '#' + [f(r), f(g), f(b)].map(v => v.toString(16).padStart(2, '0')).join('');
}
