// Thread color helpers.
import { DMC } from '../data/dmc.js';

export const COLORS = DMC.map(([number, name, hex, pc8]) => ({ id: number, number, name, hex, pc8: !!pc8 }));
const BY_ID = new Map(COLORS.map(c => [c.id, c]));
export const color = id => BY_ID.get(id) || { id, number: id, name: id, hex: '#888888', pc8: false };

export const STITCHES_PER_UNIT = { floss: 750, pc8: 6000 }; // stitches per skein / per ball (14-count, 2 strands)

export function rgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
export function lum(hex) {
  const [r, g, b] = rgb(hex).map(v => v / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function hsl(hex) {
  let [r, g, b] = rgb(hex).map(v => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  let hh = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    hh = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    hh *= 60;
  }
  return [hh, s, l];
}
export const GROUPS = ['Reds', 'Pinks', 'Oranges', 'Yellows', 'Greens', 'Blues', 'Purples', 'Browns', 'Neutrals'];
export function group(hex) {
  const [hh, s, l] = hsl(hex);
  if (s < 0.12 || l > 0.93 || l < 0.08) return 'Neutrals';
  if ((hh < 45 || hh > 330) && l < 0.42 && s < 0.6 && hh > 10 && hh < 45) return 'Browns';
  if (hh >= 345 || hh < 12) return l > 0.7 ? 'Pinks' : 'Reds';
  if (hh >= 300) return 'Pinks';
  if (hh < 42) return (l < 0.45 && s < 0.7) ? 'Browns' : 'Oranges';
  if (hh < 68) return (l < 0.4) ? 'Browns' : 'Yellows';
  if (hh < 170) return 'Greens';
  if (hh < 255) return 'Blues';
  return 'Purples';
}
export function sortByColor(a, b) {
  const ga = GROUPS.indexOf(group(a.hex)), gb = GROUPS.indexOf(group(b.hex));
  if (ga !== gb) return ga - gb;
  return lum(b.hex) - lum(a.hex);
}
export function sortByNumber(a, b) { return String(a.number).localeCompare(String(b.number), undefined, { numeric: true }); }

export function nearest(hex) {
  const [r, g, b] = rgb(hex);
  let best = COLORS[0], bd = Infinity;
  for (const c of COLORS) {
    const [r2, g2, b2] = rgb(c.hex);
    const rm = (r + r2) / 2;
    const d = (2 + rm / 256) * (r - r2) ** 2 + 4 * (g - g2) ** 2 + (2 + (255 - rm) / 256) * (b - b2) ** 2;
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

// Chart symbols, given to colors in order of use.
export const SYMBOLS = '●■▲◆★✚✖○□△◇☆♥♣♠♦⬟⬢✿❖✦✱◐◑◒◓▣▤▥▦▧▨▩⊕⊗⊘⊙⊞⊠ABCDEFGHJKLMNPRSTUVWXYZ123456789'.split('');
export const FABRIC_COLORS = [
  { id: 'white', name: 'White', hex: '#FFFFFF' },
  { id: 'natural', name: 'Natural', hex: '#F3EBDD' },
  { id: 'linen', name: 'Linen', hex: '#D9CBB0' },
  { id: 'black', name: 'Black', hex: '#1B1B1D' },
  { id: 'navy', name: 'Navy', hex: '#1F2A44' },
  { id: 'deepRed', name: 'Deep red', hex: '#6E1F24' },
  { id: 'olive', name: 'Olive', hex: '#5B6233' },
];
export const FABRICS = [
  { id: 'aida11', kind: 'aida', label: 'Aida 11 count', count: 11, over: 1 },
  { id: 'aida12', kind: 'aida', label: 'Aida 12 count', count: 12, over: 1 },
  { id: 'aida14', kind: 'aida', label: 'Aida 14 count', count: 14, over: 1 },
  { id: 'aida16', kind: 'aida', label: 'Aida 16 count', count: 16, over: 1 },
  { id: 'aida18', kind: 'aida', label: 'Aida 18 count', count: 18, over: 1 },
  { id: 'linen28', kind: 'linen', label: 'Linen or evenweave 28 count', count: 28, over: 2 },
  { id: 'linen32', kind: 'linen', label: 'Linen or evenweave 32 count', count: 32, over: 2 },
  { id: 'linen36', kind: 'linen', label: 'Linen or evenweave 36 count', count: 36, over: 2 },
  { id: 'waste10', kind: 'waste', label: 'Waste canvas 10 count', count: 10, over: 1 },
  { id: 'waste12', kind: 'waste', label: 'Waste canvas 12 count', count: 12, over: 1 },
  { id: 'waste14', kind: 'waste', label: 'Waste canvas 14 count', count: 14, over: 1 },
  { id: 'custom', kind: 'custom', label: 'Custom count', count: 14, over: 1 },
];
// stitches per inch for a fabric setting
export const spi = f => (f.count || 14) / (f.over || 1);
