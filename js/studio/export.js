// Export: PNG image, PDF chart, OXS file, thread list.
import { S, composite, usage, checklistDone } from './state.js';
import { symbolMap } from './render.js';
import { color, lum, STITCHES_PER_UNIT, spi, FABRICS, FABRIC_COLORS } from '../colors.js';
import { drawX, shade } from '../draw.js';
import { buildOXS } from '../oxs.js';
import { CONFIG } from '../config.js';
import { Account, LS } from '../store.js';
import { t, fmt } from '../i18n.js';
import { h, modal, toast, upgradeDialog } from '../ui.js';

const isPro = () => Account.isPro();
const fileBase = () => (S.design.name || 'design').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'design';
function download(blobOrUrl, name) {
  const a = document.createElement('a');
  a.href = typeof blobOrUrl === 'string' ? blobOrUrl : URL.createObjectURL(blobOrUrl);
  a.download = name; document.body.append(a); a.click(); a.remove();
}
const fabricName = () => FABRIC_COLORS.find(f => f.hex === S.design.fabric.color.toUpperCase())?.name || S.design.fabric.color;
const fabricLabel = () => FABRICS.find(f => f.id === S.design.fabric.preset)?.label || `${S.design.fabric.count} count`;

// ---------- draw the design onto any canvas ----------
export function drawDesign(g, ox, oy, s, { style = 'block', grid = false, bg = true, ref = false, symbols = null, bw = false, x0 = 0, y0 = 0, x1 = S.design.w, y1 = S.design.h, white = false } = {}) {
  const d = S.design, comp = composite();
  const W = (x1 - x0) * s, H = (y1 - y0) * s;
  if (bg) { g.fillStyle = white ? '#FFFFFF' : d.fabric.color; g.fillRect(ox, oy, W, H); }
  if (ref && d.reference && refImg) {
    g.save(); g.beginPath(); g.rect(ox, oy, W, H); g.clip();
    g.globalAlpha = (d.reference.opacity ?? 50) / 100; if (d.reference.gray) g.filter = 'grayscale(1)';
    g.drawImage(refImg, ox + (d.reference.x - x0) * s, oy + (d.reference.y - y0) * s, d.reference.ws * s, d.reference.hs * s);
    g.restore();
  }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `600 ${Math.floor(s * 0.66)}px Inter, Arial, sans-serif`;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const v = comp[y * d.w + x]; if (!v) continue;
    const hex = color(v).hex, px = ox + (x - x0) * s, py = oy + (y - y0) * s;
    if (style === 'stitch') drawX(g, px, py, s, hex);
    else if (style === 'symbol') {
      if (!bw) { g.fillStyle = hex; g.globalAlpha = 0.35; g.fillRect(px, py, s, s); g.globalAlpha = 1; }
      g.fillStyle = bw ? '#000' : (lum(hex) > 0.45 ? '#222' : shade(hex, -0.4));
      g.fillText(symbols[v] || '?', px + s / 2, py + s / 2 + 0.5);
    } else { g.fillStyle = hex; g.fillRect(px, py, s, s); }
  }
  if (grid) {
    for (let x = x0; x <= x1; x++) { g.strokeStyle = x % 10 === 0 ? 'rgba(0,0,0,.55)' : 'rgba(0,0,0,.16)'; g.lineWidth = x % 10 === 0 ? Math.max(1, s / 10) : Math.max(.5, s / 30); g.beginPath(); g.moveTo(ox + (x - x0) * s, oy); g.lineTo(ox + (x - x0) * s, oy + H); g.stroke(); }
    for (let y = y0; y <= y1; y++) { g.strokeStyle = y % 10 === 0 ? 'rgba(0,0,0,.55)' : 'rgba(0,0,0,.16)'; g.lineWidth = y % 10 === 0 ? Math.max(1, s / 10) : Math.max(.5, s / 30); g.beginPath(); g.moveTo(ox, oy + (y - y0) * s); g.lineTo(ox + W, oy + (y - y0) * s); g.stroke(); }
  }
  g.lineCap = 'round';
  for (const b of d.backstitch) {
    g.strokeStyle = bw ? '#000' : color(b.c).hex; g.lineWidth = Math.max(1.5, s * 0.18);
    g.beginPath(); g.moveTo(ox + (b.x1 - x0) * s, oy + (b.y1 - y0) * s); g.lineTo(ox + (b.x2 - x0) * s, oy + (b.y2 - y0) * s); g.stroke();
  }
}
let refImg = null;
async function loadRef() {
  if (!S.design.reference) { refImg = null; return; }
  refImg = new Image(); refImg.src = S.design.reference.src;
  await refImg.decode().catch(() => { refImg = null; });
}

// ---------- PNG ----------
async function pngCanvas({ style, share, ref }) {
  await loadRef();
  const d = S.design;
  const s = Math.max(4, Math.min(24, Math.floor(2400 / Math.max(d.w, d.h))));
  const st = style === 'stitch' ? 'stitch' : 'block';
  if (!share) {
    const c = document.createElement('canvas'); c.width = d.w * s; c.height = d.h * s;
    drawDesign(c.getContext('2d'), 0, 0, s, { style: st, grid: style === 'grid', ref });
    return c;
  }
  // share card
  const W = 1200, pad = 70, head = 0, foot = 190;
  const area = W - pad * 2;
  const cs = Math.max(1, Math.floor(area / Math.max(d.w, d.h)));
  const dw = d.w * cs, dh = d.h * cs;
  const H = pad + dh + foot;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#F5ECD9'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#fff'; g.fillRect(pad - 20, pad - 20, area + 40, dh + 40);
  drawDesign(g, pad + (area - dw) / 2, pad, cs, { style: st, grid: style === 'grid', ref });
  const u = Account.user() || {};
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#141114'; g.font = '600 38px Outfit, Inter, sans-serif';
  g.fillText(d.name.slice(0, 40), pad, pad + dh + 80);
  g.fillStyle = '#746c77'; g.font = '24px Literata, Georgia, serif';
  g.fillText(`${u.name ? t('sc.by', n => `by ${n}`, u.name) + ' · ' : ''}${d.w} × ${d.h} ${t('st.stitches', 'stitches')}`, pad, pad + dh + 120);
  g.fillStyle = '#990066'; g.font = '600 22px Outfit, Inter, sans-serif';
  g.fillText(t('sc.made', n => `Made with ${n}`, CONFIG.brandFull), pad, pad + dh + 160);
  // QR code to the site
  try {
    const qr = window.qrcode(0, 'M'); qr.addData(location.origin + location.pathname.replace(/studio\.html$/, 'index.html')); qr.make();
    const n = qr.getModuleCount(), q = 120, m = q / n, qx = W - pad - q, qy = pad + dh + 35;
    g.fillStyle = '#fff'; g.fillRect(qx - 8, qy - 8, q + 16, q + 16);
    g.fillStyle = '#141114';
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) g.fillRect(qx + k * m, qy + r * m, Math.ceil(m), Math.ceil(m));
    g.fillStyle = '#746c77'; g.font = '16px Inter, sans-serif'; g.textAlign = 'right';
    g.fillText(t('sc.scan', 'Scan to design your own'), qx - 16, qy + q - 4);
  } catch (e) { console.warn(e); }
  return c;
}

// ---------- PDF ----------
async function buildPdf({ paper, perPage, views, white, fabricPreview, actualSize, faint }) {
  await loadRef();
  const { jsPDF } = window.jspdf;
  const d = S.design;
  const pdf = new jsPDF({ unit: 'pt', format: paper === 'letter' ? 'letter' : 'a4' });
  const PW = pdf.internal.pageSize.getWidth(), PH = pdf.internal.pageSize.getHeight(), M = 36;
  const title = d.name || 'Tatreez Design';
  const sym = symbolMap();
  const { counts, back } = usage();
  const footer = (n) => { pdf.setFontSize(8); pdf.setTextColor(140); pdf.text(`${CONFIG.brandFull} · ${title}`, M, PH - 18); pdf.text(`${n}`, PW - M, PH - 18, { align: 'right' }); };
  let page = 1;
  const header = (sub) => { pdf.setFontSize(14); pdf.setTextColor(20); pdf.text(title, M, M + 4); pdf.setFontSize(9); pdf.setTextColor(110); pdf.text(sub, M, M + 18); };
  const imgPage = (canvas, x, y, w, hgt) => pdf.addImage(canvas.toDataURL('image/png'), 'PNG', x, y, w, hgt, undefined, 'FAST');

  // overview
  if (views.overview) {
    header(`${d.w} × ${d.h} stitches  ·  ${(d.w / spi(d.fabric)).toFixed(1)} × ${(d.h / spi(d.fabric)).toFixed(1)} in on ${fabricLabel()}  ·  Fabric: ${fabricName()}`);
    const c = document.createElement('canvas'); const s = Math.max(2, Math.floor(1600 / Math.max(d.w, d.h))); c.width = d.w * s; c.height = d.h * s;
    drawDesign(c.getContext('2d'), 0, 0, s, { style: 'stitch', white });
    const maxW = PW - 2 * M, maxH = PH - 2 * M - 60, k = Math.min(maxW / c.width, maxH / c.height);
    imgPage(c, M + (maxW - c.width * k) / 2, M + 40, c.width * k, c.height * k);
    footer(page++);
  }
  // chart pages
  const chartViews = [['chart', 'block', 'Color Block'], ['stitch', 'stitch', 'Stitch'], ['symbol', 'symbol', 'Symbol'], ['symbw', 'symbol', 'Symbol B&W']].filter(([k]) => views[k]);
  const cols = Math.ceil(d.w / perPage), rows = Math.ceil(d.h / perPage), total = cols * rows;
  for (const [k, style, label] of chartViews) {
    let n = 0;
    for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
      n++;
      if (page > 1) pdf.addPage();
      const x0 = q * perPage, y0 = r * perPage, x1 = Math.min(d.w, x0 + perPage), y1 = Math.min(d.h, y0 + perPage);
      header(`${label}  ·  Cols ${x0 + 1}–${x1}  ·  Rows ${y0 + 1}–${y1}  ·  ${d.w}×${d.h} stitches  ·  Page ${n} of ${total}`);
      const s = 28, lab = 40;
      const c = document.createElement('canvas'); c.width = (x1 - x0) * s + lab * 2; c.height = (y1 - y0) * s + lab * 2;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      drawDesign(g, lab, lab, s, { style, grid: true, symbols: sym, bw: k === 'symbw', x0, y0, x1, y1, white: white || k === 'symbw', ref: false });
      // numbers every 10
      g.fillStyle = '#555'; g.font = '16px Inter, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let x = Math.ceil(x0 / 10) * 10; x <= x1; x += 10) { g.fillText(x, lab + (x - x0) * s, lab / 2); g.fillText(x, lab + (x - x0) * s, c.height - lab / 2); }
      for (let y = Math.ceil(y0 / 10) * 10; y <= y1; y += 10) { g.fillText(y, lab / 2, lab + (y - y0) * s); g.fillText(y, c.width - lab / 2, lab + (y - y0) * s); }
      // centre arrows
      g.fillStyle = '#990066';
      const cx = d.w / 2, cy = d.h / 2;
      if (cx >= x0 && cx <= x1) { const px = lab + (cx - x0) * s; g.beginPath(); g.moveTo(px - 8, 4); g.lineTo(px + 8, 4); g.lineTo(px, 16); g.fill(); }
      if (cy >= y0 && cy <= y1) { const py = lab + (cy - y0) * s; g.beginPath(); g.moveTo(4, py - 8); g.lineTo(4, py + 8); g.lineTo(16, py); g.fill(); }
      const maxW = PW - 2 * M, maxH = PH - 2 * M - 40, kk = Math.min(maxW / c.width, maxH / c.height);
      imgPage(c, M, M + 30, c.width * kk, c.height * kk);
      footer(page++);
    }
  }
  // colour key
  if (page > 1) pdf.addPage();
  const fam = S.design.family === 'pc8' ? 'pc8' : 'floss';
  const per = STITCHES_PER_UNIT[fam];
  header(`${d.w} × ${d.h} stitches  ·  ${counts.size} colors  ·  ${fmtN([...counts.values()].reduce((a, b) => a + b, 0))} total stitches  ·  Fabric: ${fabricName()} ${fabricLabel()}`);
  pdf.setFontSize(12); pdf.setTextColor(20); pdf.text('Color key', M, M + 46);
  const cols2 = [M, M + 34, M + 64, M + 120, M + 300, M + 390, M + 460];
  const heads = ['SYM', 'COLOR', 'CODE', 'NAME', 'TYPE', 'STITCHES', 'NEEDED'];
  let y = M + 66;
  pdf.setFontSize(8); pdf.setTextColor(110); heads.forEach((hh, i) => pdf.text(hh, cols2[i], y));
  y += 8; pdf.setDrawColor(220); pdf.line(M, y, PW - M, y); y += 14;
  const symImg = ch => { const c = document.createElement('canvas'); c.width = c.height = 40; const g = c.getContext('2d'); g.fillStyle = '#000'; g.font = '600 30px Inter, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, 20, 21); return c.toDataURL('image/png'); };
  for (const [id, n] of [...counts.entries()].sort((a, b) => b[1] - a[1])) {
    if (y > PH - 60) { footer(page++); pdf.addPage(); y = M + 20; }
    const c = color(id);
    pdf.addImage(symImg(sym[id] || '?'), 'PNG', cols2[0], y - 9, 12, 12);
    const [r, gg, b] = [1, 3, 5].map(i => parseInt(c.hex.slice(i, i + 2), 16));
    pdf.setFillColor(r, gg, b); pdf.setDrawColor(200); pdf.rect(cols2[1], y - 9, 20, 12, 'FD');
    pdf.setFontSize(9); pdf.setTextColor(20);
    pdf.text(`DMC ${c.number}`, cols2[2], y); pdf.text(c.name.slice(0, 32), cols2[3], y);
    pdf.text(fam === 'pc8' ? (c.pc8 ? 'Pearl Cotton 8' : 'Not in PC8') : '6-Strand Floss', cols2[4], y);
    pdf.text(n ? fmtN(n) : `${back.get(id)} backstitch`, cols2[5], y);
    pdf.text(n ? `${Math.ceil(n / per)} ${fam === 'pc8' ? 'ball' : 'skein'}${Math.ceil(n / per) > 1 ? 's' : ''}` : '—', cols2[6], y);
    y += 18;
  }
  if (d.backstitch.length) {
    y += 10; pdf.setFontSize(12); pdf.text(`Backstitch key  ·  ${new Set(d.backstitch.map(b => b.c)).size} threads`, M, y); y += 18;
    pdf.setFontSize(8); pdf.setTextColor(110); ['LINE', 'CODE', 'NAME', 'SEGMENTS', 'LENGTH (ST)'].forEach((hh, i) => pdf.text(hh, [M, M + 60, M + 120, M + 320, M + 400][i], y)); y += 14;
    const byC = new Map(); d.backstitch.forEach(b => { const e = byC.get(b.c) || { n: 0, len: 0 }; e.n++; e.len += Math.hypot(b.x2 - b.x1, b.y2 - b.y1); byC.set(b.c, e); });
    byC.forEach((e, id) => { const c = color(id); const [r, gg, b] = [1, 3, 5].map(i => parseInt(c.hex.slice(i, i + 2), 16)); pdf.setDrawColor(r, gg, b); pdf.setLineWidth(2); pdf.line(M, y - 3, M + 40, y - 3); pdf.setLineWidth(.5); pdf.setFontSize(9); pdf.setTextColor(20); pdf.text(`DMC ${c.number}`, M + 60, y); pdf.text(c.name.slice(0, 34), M + 120, y); pdf.text(String(e.n), M + 320, y); pdf.text(e.len.toFixed(1), M + 400, y); y += 16; });
  }
  pdf.setFontSize(8); pdf.setTextColor(110);
  pdf.text(`Thread estimates assume 2 strands on ${fabricLabel()}: about ${per} stitches per ${fam === 'pc8' ? 'ball' : 'skein'}. Buy one extra of your main colors.`, M, Math.min(PH - 40, y + 20));
  footer(page++);
  // fabric preview
  if (fabricPreview) {
    pdf.addPage(); header(`${title} on ${fabricName()}`);
    const c = document.createElement('canvas'); const s = Math.max(2, Math.floor(1600 / Math.max(d.w, d.h))); c.width = d.w * s; c.height = d.h * s;
    drawDesign(c.getContext('2d'), 0, 0, s, { style: 'stitch' });
    const maxW = PW - 2 * M, maxH = PH - 2 * M - 60, k = Math.min(maxW / c.width, maxH / c.height);
    imgPage(c, M + (maxW - c.width * k) / 2, M + 40, c.width * k, c.height * k);
    footer(page++);
  }
  // actual size page
  if (actualSize && d.reference) {
    const inW = d.w / spi(d.fabric), inH = d.h / spi(d.fabric);
    const ptW = inW * 72, ptH = inH * 72;
    pdf.addPage();
    header(`${title} · Actual size · ${d.w} × ${d.h} st · ${inW.toFixed(1)} × ${inH.toFixed(1)} in`);
    if (ptW <= PW - 2 * M && ptH <= PH - 2 * M - 110) {
      const c = document.createElement('canvas'); const s = 8; c.width = d.w * s; c.height = d.h * s;
      drawDesign(c.getContext('2d'), 0, 0, s, { style: 'block', ref: faint, white: true });
      imgPage(c, M, M + 40, ptW, ptH);
    } else { pdf.setFontSize(11); pdf.setTextColor(150, 0, 80); pdf.text('Too large for one page at actual size', M, M + 60); }
    pdf.setDrawColor(20); pdf.setLineWidth(1); pdf.rect(PW - M - 72, PH - M - 90, 72, 72);
    pdf.setFontSize(8); pdf.setTextColor(60); pdf.text('1 in', PW - M - 36, PH - M - 50, { align: 'center' });
    pdf.text('This square should measure exactly 1 inch. If it doesn\'t, reprint at 100% scale.', M, PH - M - 10);
    footer(page++);
  }
  return pdf;
}
const fmtN = n => Number(n).toLocaleString('en-US');

// ---------- thread list ----------
function threadListPdf() {
  const { jsPDF } = window.jspdf;
  const d = S.design, { counts, back } = usage();
  const fam = d.family === 'pc8' ? 'pc8' : 'floss', per = STITCHES_PER_UNIT[fam];
  const pdf = new jsPDF({ unit: 'pt', format: 'letter' });
  const M = 48, PW = pdf.internal.pageSize.getWidth();
  pdf.setFontSize(18); pdf.text(`${d.name} – Thread List`, M, M + 10);
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  pdf.setFontSize(10); pdf.setTextColor(100);
  pdf.text(`${d.w} × ${d.h} stitches  ·  ${counts.size} colors  ·  ${fmtN(total)} total stitches${d.backstitch.length ? `  ·  ${d.backstitch.length} backstitches` : ''}  ·  Fabric: ${fabricName()} ${fabricLabel()}`, M, M + 30);
  const c = document.createElement('canvas'); const s = Math.max(1, Math.floor(240 / Math.max(d.w, d.h))); c.width = d.w * s; c.height = d.h * s;
  drawDesign(c.getContext('2d'), 0, 0, s, {});
  pdf.addImage(c.toDataURL('image/png'), 'PNG', PW - M - 110, M - 6, 110, 110 * c.height / c.width);
  let y = M + 140;
  const X = [M, M + 26, M + 90, M + 260, M + 360, M + 430];
  pdf.setFontSize(8); pdf.setTextColor(110); ['', 'CODE', 'NAME', 'TYPE', 'STITCHES', 'NEEDED'].forEach((hh, i) => pdf.text(hh, X[i], y)); y += 8; pdf.setDrawColor(220); pdf.line(M, y, PW - M, y); y += 16;
  let units = 0;
  for (const [id, n] of [...counts.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0]), undefined, { numeric: true }))) {
    if (y > 740) { pdf.addPage(); y = M; }
    const col = color(id); const [r, g, b] = [1, 3, 5].map(i => parseInt(col.hex.slice(i, i + 2), 16));
    pdf.setFillColor(r, g, b); pdf.setDrawColor(200); pdf.rect(X[0], y - 9, 16, 12, 'FD');
    pdf.setFontSize(10); pdf.setTextColor(20);
    pdf.text(`DMC ${col.number}`, X[1], y); pdf.text(col.name.slice(0, 30), X[2], y);
    pdf.text(fam === 'pc8' ? (col.pc8 ? 'Pearl Cotton 8' : 'Not in PC8') : '6-Strand Floss', X[3], y);
    pdf.text(n ? fmtN(n) : `${back.get(id)} backstitch`, X[4], y);
    const u = n ? Math.ceil(n / per) : 1; units += u;
    pdf.text(`${u} ${fam === 'pc8' ? 'ball' : 'skein'}${u > 1 ? 's' : ''}`, X[5], y);
    pdf.rect(PW - M - 12, y - 9, 10, 10); // checkbox for shopping
    y += 20;
  }
  y += 6; pdf.line(M, y, PW - M, y); y += 16; pdf.setFontSize(11); pdf.text(`Total: ${units} ${fam === 'pc8' ? 'balls' : 'skeins'}`, X[5] - 40, y);
  return pdf;
}

// ---------- the dialog ----------
export async function exportDialog() {
  const pro = isPro();
  let fmtSel = null;
  const o = { style: 'clean', share: true, ref: false, paper: LS.get('paper', 'letter'), perPage: 60, views: { overview: true, chart: true, stitch: false, symbol: true, symbw: false }, white: false, fabricPreview: false, actualSize: !!S.design.reference, faint: false };
  if (pro) o.share = LS.get('shareCard', false);
  const body = h('div', { class: 'modal-body export' });
  const formats = [
    ['png', t('ex.png', 'PNG Image'), t('ex.pngD', 'High-res image file'), false],
    ['pdf', t('ex.pdf', 'PDF Chart'), t('ex.pdfD', 'Printable stitch chart'), true],
    ['oxs', t('ex.oxs', 'OXS File'), t('ex.oxsD', 'Embroidery software'), true],
    ['threadlist', t('ex.thread', 'Thread List'), t('ex.threadD', 'DMC shopping list'), true],
  ];
  const tags = { png: t('ex.tag.png', 'Photo optional'), pdf: t('ex.tag.pdf', 'Actual size page'), oxs: t('ex.tag.oxs', 'Pattern only, no photo'), threadlist: t('ex.tag.thread', 'Photo not counted') };
  const level1 = () => {
    body.innerHTML = '';
    body.append(h('p', { class: 'muted' }, t('ex.choose', 'Choose a format')));
    if (S.design.reference) body.append(h('div', { class: 'notice small' }, t('ex.refBanner', 'Your reference image is a guide, not part of your pattern. Only PNG and PDF can show it, and only if you choose.')));
    body.append(h('div', { class: 'format-grid' }, ...formats.map(([id, name, desc, proOnly]) => h('button', { class: 'format-card', 'data-format': id, onclick: () => { if (proOnly && !pro) { m.close(); upgradeDialog(id === 'threadlist' ? 'threadlist' : id); return; } fmtSel = id; level2(); } },
      h('span', { class: 'fc-ico' }, { png: '🖼', pdf: '📄', oxs: '⌗', threadlist: '🧵' }[id]),
      h('b', {}, name), h('span', { class: 'muted small' }, desc),
      S.design.reference ? h('span', { class: 'small tag' }, tags[id]) : null,
      h('span', { class: proOnly ? 'badge-pro' : 'badge-free' }, proOnly ? 'Pro' : t('pr.free', 'Free'))))));
  };
  const level2 = async () => {
    body.innerHTML = '';
    body.append(h('button', { class: 'link-btn', onclick: level1 }, '‹ ' + t('ex.back', 'Back to formats')));
    const go = h('button', { class: 'btn btn-primary', onclick: async () => { go.disabled = true; go.textContent = t('ex.exporting', 'Exporting…'); try { await run(); checklistDone('exported'); m.close(); toast(t('ex.done', 'Exported')); } catch (e) { console.error(e); toast(t('ex.failed', 'Export failed. Try again.'), { error: true }); go.disabled = false; } } },
      { png: t('ex.btnPng', 'Export PNG'), pdf: t('ex.btnPdf', 'Export PDF'), oxs: t('ex.btnOxs', 'Export OXS'), threadlist: t('ex.btnThread', 'Export Thread List') }[fmtSel]);
    if (fmtSel === 'png') {
      const prev = h('div', { class: 'png-prev' });
      const upd = async () => {
        prev.innerHTML = '';
        if (!composite().some(Boolean) && !S.design.backstitch.length) { prev.append(h('p', { class: 'muted' }, t('ex.nothing', 'Nothing stitched yet'))); return; }
        const c = await pngCanvas(o); const img = h('img', { src: c.toDataURL(), alt: t('ex.prevAlt', 'Preview of the PNG export') });
        prev.append(img, h('div', { class: 'small muted' }, `${c.width} × ${c.height} px · ${S.design.w} × ${S.design.h} ${t('st.stitches', 'stitches')}`));
      };
      const opt = (k, v, label, locked) => h('label', { class: 'radio-row' + (locked ? ' locked' : '') }, h('input', { type: 'radio', name: 'style', checked: o.style === v || null, disabled: locked || null, onchange: () => { o.style = v; upd(); } }), label, locked ? h('span', { class: 'badge-pro' }, 'Pro') : null);
      body.append(h('h3', {}, t('ex.png', 'PNG Image')), h('div', { class: 'ex-cols' },
        h('div', {},
          h('div', { class: 'p-label' }, t('ex.style', 'Style')),
          opt('style', 'grid', t('ex.grid', 'With grid lines'), !pro), opt('style', 'clean', t('ex.clean', 'Clean (no grid)'), false), opt('style', 'stitch', t('ex.stitched', 'Stitched view'), !pro),
          h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: o.share || null, disabled: !pro || null, onchange: e => { o.share = e.target.checked; LS.set('shareCard', o.share); upd(); } }), t('ex.shareCard', 'Export as a share card')),
          h('div', { class: 'small muted' }, pro ? t('ex.markHelp', 'On gives the share card with your name and a QR code. Off gives the full size image.') : t('ex.markFree', 'Free image exports come as a share card. With Pro you can also export the full size image.')),
          !pro ? h('button', { class: 'link-btn small', onclick: () => { m.close(); upgradeDialog('generic'); } }, t('up.title', 'Upgrade to Pro')) : null,
          S.design.reference ? h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: o.ref || null, onchange: e => { o.ref = e.target.checked; upd(); } }), h('span', {}, t('ex.includeRef', 'Include reference image'), h('div', { class: 'small muted' }, t('ex.includeRefHelp', 'For mockups and sharing. Off by default.')))) : null),
        prev), h('div', { class: 'modal-actions' }, h('button', { class: 'btn btn-ghost', onclick: () => m.close() }, t('cancel', 'Cancel')), go));
      upd();
    } else if (fmtSel === 'pdf') {
      const cnt = h('span', { class: 'small muted' });
      const updCount = () => {
        const d = S.design; const chartPages = Math.ceil(d.w / o.perPage) * Math.ceil(d.h / o.perPage);
        const nViews = ['chart', 'stitch', 'symbol', 'symbw'].filter(k => o.views[k]).length;
        const n = (o.views.overview ? 1 : 0) + chartPages * nViews + 1 + (o.fabricPreview ? 1 : 0) + (o.actualSize && d.reference ? 1 : 0);
        cnt.textContent = t('ex.pageCount', n => `= ${n} pages (incl. color key)`, n);
      };
      const cb = (k, label, extra) => h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: o.views[k] || null, onchange: e => { o.views[k] = e.target.checked; updCount(); } }), label, extra ? h('span', { class: 'badge-soon' }, extra) : null);
      body.append(h('h3', {}, t('ex.pdf', 'PDF Chart')), h('p', { class: 'small muted' }, t('ex.pdfSub', 'Printable chart with grid, symbols & color key')),
        h('div', { class: 'ex-cols' }, h('div', {},
          h('div', { class: 'p-label' }, t('ex.paper', 'Paper size')),
          h('div', { class: 'seg' }, ...[['a4', 'A4'], ['letter', t('ex.letter', 'US Letter')]].map(([k, l]) => h('button', { class: o.paper === k ? 'on' : '', onclick: e => { o.paper = k; LS.set('paper', k); e.currentTarget.parentNode.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === e.currentTarget)); } }, l))),
          h('div', { class: 'p-label' }, t('ex.perPage', 'Stitches per page')),
          h('select', { class: 'input', onchange: e => { o.perPage = +e.target.value; updCount(); } }, ...[40, 50, 60, 70, 80, 100].map(n => h('option', { value: n, selected: n === o.perPage || null }, `${n} × ${n}`))),
          cnt,
          h('div', { class: 'p-label' }, t('ex.views', 'Include views')),
          cb('overview', t('ex.v.overview', 'Full design overview')), cb('chart', t('vm.block', 'Color Block')), cb('stitch', t('vm.stitch', 'Stitch')), cb('symbol', t('vm.symbol', 'Symbol')), cb('symbw', t('ex.v.symbw', 'Symbol B&W')),
        ), h('div', {},
          h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: o.white || null, onchange: e => o.white = e.target.checked }), h('span', {}, t('ex.printer', 'Printer-friendly (white background)'), h('div', { class: 'small muted' }, t('ex.printerHelp', 'Prints the chart on white to save ink. The color key still lists your fabric.')))),
          h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: o.fabricPreview || null, onchange: e => { o.fabricPreview = e.target.checked; updCount(); } }), h('span', {}, t('ex.fabricPrev', 'Show on fabric color'), h('span', { class: 'badge-soon' }, '+1 pg'), h('div', { class: 'small muted' }, t('ex.fabricPrevHelp', 'Adds a preview page on the fabric color')))),
          S.design.reference ? h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: o.actualSize || null, onchange: e => { o.actualSize = e.target.checked; updCount(); } }), h('span', {}, t('ex.actual', 'Actual size page'), h('div', { class: 'small muted' }, t('ex.actualHelp', 'Prints your design at real size on one page so you can check it against your printed photo. Print at 100%, not Fit to page.')))) : null,
          S.design.reference ? h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: o.faint || null, onchange: e => o.faint = e.target.checked }), t('ex.faint', 'Show reference image faintly')) : null,
          S.design.reference ? h('div', { class: 'small muted' }, t('ex.chartNote', 'Chart pages, the color key and stitch counts never include the reference image.')) : null)),
        h('div', { class: 'modal-actions' }, h('button', { class: 'btn btn-ghost', onclick: () => m.close() }, t('cancel', 'Cancel')), go));
      updCount();
    } else if (fmtSel === 'oxs') {
      body.append(h('h3', {}, t('ex.oxs', 'OXS File')), h('p', { class: 'muted' }, t('ex.oxsBody', 'An open cross-stitch file. Open it in cross-stitch apps that support OXS. It holds the pattern only, never the reference photo.')),
        h('div', { class: 'modal-actions' }, h('button', { class: 'btn btn-ghost', onclick: () => m.close() }, t('cancel', 'Cancel')), go));
    } else {
      const { counts } = usage();
      body.append(h('h3', {}, t('ex.thread', 'Thread List')), h('p', { class: 'muted' }, t('ex.threadBody', n => `A printable shopping list of the ${n} DMC colors in this design, with how many skeins to buy.`, counts.size)),
        h('div', { class: 'modal-actions' }, h('button', { class: 'btn btn-ghost', onclick: () => m.close() }, t('cancel', 'Cancel')), go));
    }
  };
  const run = async () => {
    const base = fileBase();
    if (fmtSel === 'png') { const c = await pngCanvas(o); await new Promise(r => c.toBlob(b => { download(b, base + '.png'); r(); })); }
    if (fmtSel === 'pdf') { const pdf = await buildPdf(o); pdf.save(base + '.pdf'); }
    if (fmtSel === 'oxs') { const d = S.design; const x = buildOXS({ title: d.name, w: d.w, h: d.h, cells: composite(), backstitch: d.backstitch, fabric: d.fabric, symbols: symbolMap() }); download(new Blob([x], { type: 'application/xml' }), base + '.oxs'); }
    if (fmtSel === 'threadlist') threadListPdf().save(base + '-thread-list.pdf');
  };
  const m = modal(body, { title: t('ex.title', 'Export design'), wide: true });
  level1();
}
