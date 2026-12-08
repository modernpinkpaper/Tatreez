// OXS (open cross-stitch XML) read & write.
import { COLORS, color, nearest } from './colors.js';
import { uid, blankDesign } from './store.js';

const xmlEsc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// grid: {w,h,cells:[code|null]}, backstitch: [{x1,y1,x2,y2,c}] (corner coords)
export function buildOXS({ title, w, h, cells, backstitch = [], fabric, symbols = {} }) {
  const used = [];
  const idx = new Map();
  const add = c => { if (!idx.has(c)) { idx.set(c, used.length + 1); used.push(c); } };
  cells.forEach(c => c && add(c));
  backstitch.forEach(b => add(b.c));
  const cloth = (fabric?.color || '#FFFFFF').slice(1).toUpperCase();
  let x = `<?xml version="1.0" encoding="UTF-8"?>\n<chart>\n`;
  x += `<format comments01="Exported by Ghurza Studio" />\n`;
  x += `<properties oxsversion="1.0" software="Ghurza Studio" software_version="1.0" chartheight="${h}" chartwidth="${w}" charttitle="${xmlEsc(title || 'Design')}" author="" copyright="" instructions="" stitchesperinch="${fabric?.count || 14}" stitchesperinch_y="${fabric?.count || 14}" palettecount="${used.length}" />\n`;
  x += `<palette>\n<palette_item index="0" number="cloth" name="cloth" color="${cloth}" printcolor="${cloth}" blendcolor="nil" comments="aida" strands="2" symbol="0" dashpattern="" bsstrands="0" bscolor="${cloth}" />\n`;
  used.forEach((c, i) => {
    const col = color(c), hex = col.hex.slice(1).toUpperCase();
    x += `<palette_item index="${i + 1}" number="DMC ${xmlEsc(col.number)}" name="${xmlEsc(col.name)}" color="${hex}" printcolor="${hex}" blendcolor="nil" comments="" strands="2" symbol="${xmlEsc(symbols[c] || '')}" dashpattern="" bsstrands="1" bscolor="${hex}" />\n`;
  });
  x += `</palette>\n<fullstitches>\n`;
  for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) { const c = cells[yy * w + xx]; if (c) x += `<stitch x="${xx}" y="${yy}" palindex="${idx.get(c)}" />\n`; }
  x += `</fullstitches>\n<partstitches>\n</partstitches>\n<backstitches>\n`;
  backstitch.forEach(b => { x += `<backstitch x1="${b.x1}" x2="${b.x2}" y1="${b.y1}" y2="${b.y2}" palindex="${idx.get(b.c)}" objecttype="backstitch" sequence="0" />\n`; });
  x += `</backstitches>\n<ornaments_inc_knots_and_beads>\n</ornaments_inc_knots_and_beads>\n<commentboxes>\n</commentboxes>\n</chart>\n`;
  return x;
}

// Returns { design, notes[] } or throws Error with a friendly message
export function parseOXS(text, fileName = 'Imported design') {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror') || !doc.querySelector('chart')) throw new Error('This file is not a readable OXS chart.');
  const props = doc.querySelector('properties');
  let w = +props?.getAttribute('chartwidth') || 0, hh = +props?.getAttribute('chartheight') || 0;
  const title = props?.getAttribute('charttitle') || fileName.replace(/\.oxs$/i, '');
  const spi = +props?.getAttribute('stitchesperinch') || 0;
  const notes = [];
  const pal = new Map();
  let clothHex = null;
  const skipped = new Map();
  doc.querySelectorAll('palette > palette_item').forEach(p => {
    const i = p.getAttribute('index');
    const num = (p.getAttribute('number') || '').trim();
    if (num.toLowerCase() === 'cloth' || i === '0') { clothHex = '#' + (p.getAttribute('color') || 'FFFFFF'); return; }
    if ((p.getAttribute('blendcolor') || 'nil') !== 'nil' && p.getAttribute('blendcolor')) { skipped.set(i, { name: p.getAttribute('name'), num, why: 'blended' }); return; }
    const m = num.match(/^(?:DMC\s*)?(\w+)$/i);
    let c = m && COLORS.find(c => c.number.toUpperCase() === m[1].toUpperCase());
    if (!c) {
      const hex = '#' + (p.getAttribute('color') || '888888');
      c = nearest(hex);
      notes.push(`${num || p.getAttribute('name')} isn't in our catalogue — mapped to DMC ${c.number} ${c.name}`);
    }
    pal.set(i, c.id);
  });
  if (!pal.size) throw new Error('None of this chart’s colors could be matched — there’s nothing to import.');
  const stitches = [...doc.querySelectorAll('fullstitches > stitch')].map(s => ({ x: +s.getAttribute('x'), y: +s.getAttribute('y'), p: s.getAttribute('palindex') }));
  stitches.forEach(s => { w = Math.max(w, s.x + 1); hh = Math.max(hh, s.y + 1); });
  if (!w || !hh) throw new Error('This chart has no size and no stitches.');
  const cells = new Array(w * hh).fill(null);
  let bad = 0; const skipCount = new Map();
  stitches.forEach(s => {
    if (skipped.has(s.p)) { skipCount.set(s.p, (skipCount.get(s.p) || 0) + 1); return; }
    const c = pal.get(s.p); if (!c) { bad++; return; }
    if (s.x >= 0 && s.y >= 0) cells[s.y * w + s.x] = c;
  });
  skipCount.forEach((n, p) => { const s = skipped.get(p); notes.push(`${s.num} (${s.name}): ${n} stitches skipped — blended thread not supported yet`); });
  if (bad) notes.push(`${bad} stitches referenced a color that isn't in this file`);
  const back = []; let badBack = 0;
  doc.querySelectorAll('backstitches > backstitch').forEach(b => {
    const c = pal.get(b.getAttribute('palindex'));
    const seg = { x1: +b.getAttribute('x1'), y1: +b.getAttribute('y1'), x2: +b.getAttribute('x2'), y2: +b.getAttribute('y2'), c };
    if (!c || [seg.x1, seg.x2].some(v => v < 0 || v > w) || [seg.y1, seg.y2].some(v => v < 0 || v > hh)) { badBack++; return; }
    back.push(seg);
  });
  if (badBack) notes.push(`${badBack} backstitches skipped (unknown colour or outside the chart)`);
  const part = doc.querySelectorAll('partstitches > partstitch').length;
  if (part) notes.push(`${part} part stitches skipped (not supported yet)`);
  const orn = doc.querySelectorAll('ornaments_inc_knots_and_beads > object').length;
  if (orn) notes.push(`${orn} knots/beads skipped (not supported yet)`);
  if (!spi) notes.push('(fabric count not specified, using 14-count default)');
  if (!clothHex) notes.push('fabric color not specified in file');

  const d = blankDesign(title);
  d.w = w; d.h = hh;
  if (spi) { const preset = [11, 12, 14, 16, 18].includes(spi) ? 'aida' + spi : 'custom'; d.fabric = { ...d.fabric, preset, count: spi, over: 1 }; }
  if (clothHex) d.fabric.color = clothHex.toUpperCase();
  d.layers = [{ id: uid(), name: 'Imported chart', kind: 'drawing', x: 0, y: 0, w, h: hh, cells, visible: true, locked: false, parent: null }];
  d.backstitch = back;
  return { design: d, notes, stitchCount: cells.filter(Boolean).length };
}
