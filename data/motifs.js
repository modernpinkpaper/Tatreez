// Motif library.
// Every motif here was drawn for this project in the traditional style of
// Palestinian tatreez. Origins are only filled in where a motif is widely
// linked with a place; everything else is "Unattributed".
// To add your own motif: copy one entry, draw it with letters, and give it a new id.
//
// Letters -> DMC thread numbers ("." = empty fabric)
export const LETTERS = {
  r: '321',   // Red
  d: '815',   // Medium Garnet
  m: '3801',  // Very Dark Melon
  p: '3806',  // Light Cyclamen Pink
  g: '699',   // Green
  l: '704',   // Bright Chartreuse
  e: '3346',  // Hunter Green
  y: '725',   // Topaz
  o: '783',   // Medium Topaz
  b: '796',   // Dark Royal Blue
  s: '334',   // Medium Baby Blue
  n: '939',   // Very Dark Navy Blue
  k: '310',   // Black
  v: '550',   // Very Dark Violet
  u: '3837',  // Ultra Dark Lavender
  c: '3865',  // Winter White
  t: '3371',  // Black Brown
  a: '977',   // Light Golden Brown
};

export const THEMES = [
  'geometric', 'flowers', 'trees', 'birds', 'animals',
  'celestial', 'architectural', 'objects', 'celebrations', 'people', 'borders',
];

// ---------- helpers that turn drawings into full motifs ----------
function mirrorH(rows) { // rows are the left half incl. the centre column
  return rows.map(r => r + r.slice(0, -1).split('').reverse().join(''));
}
function mirrorV(rows) { // rows are the top half incl. the centre row
  return rows.concat(rows.slice(0, -1).reverse());
}
function quad(rows) { return mirrorV(mirrorH(rows)); }
function flipRow(r) { return r.split('').reverse().join(''); }
function pad(rows) {
  const w = Math.max(...rows.map(r => r.length));
  return rows.map(r => r.padEnd(w, '.'));
}

// ---------- hand drawn motifs ----------
const HAND = [
  { id: 'cypress', name: 'Cypress Tree', ar: 'السروة', theme: 'trees', origin: 'Unattributed',
    rows: mirrorH([
      '.....r',
      '....rr',
      '....rg',
      '...rgg',
      '...rgr',
      '..rggg',
      '..rgrg',
      '.rgggg',
      '.rgrgr',
      'rggggg',
      '....rr',
      '....rr',
      '...yyy',
    ]) },
  { id: 'palm', name: 'Palm (Nakhleh)', ar: 'النخلة', theme: 'trees', origin: 'Ramallah',
    rows: mirrorH([
      'r...r...r',
      '.r..r..r.',
      '..r.r.r..',
      'r..rrr..r',
      '.r..r..r.',
      '..r.r.r..',
      'r..rrr..r',
      '.r..r..r.',
      '..r.r.r..',
      '...rrr...',
      '....r....',
      '....r....',
      '...kkk...',
    ].map(r => r.slice(0, 5))) },
  { id: 'star-bethlehem', name: 'Star of Bethlehem', ar: 'نجمة بيت لحم', theme: 'celestial', origin: 'Bayt Lahm (Bethlehem)',
    rows: quad([
      '.......r',
      '......rr',
      '..r..rmr',
      '..rr.rmr',
      '...rrmmr',
      '..rrmmyr',
      '.rmmmyyy',
      'rrrryyyg',
    ]) },
  { id: 'moon', name: 'Moon', ar: 'القمر', theme: 'celestial', origin: 'Unattributed',
    rows: quad([
      '.....bbb',
      '....b...',
      '...b.yyy',
      '..b.y...',
      '.b.y.rrr',
      'b..y.r..',
      'b.y.r.yy',
      'b.y.r.yr',
    ]) },
  { id: 'eight-rose', name: 'Rose Disc', ar: 'وردة', theme: 'flowers', origin: 'Unattributed',
    rows: quad([
      '......g.',
      '.....ggg',
      '..r...g.',
      '.rrr.rrr',
      '..rrrmrr',
      '...rmmmy',
      '.g.rmmyy',
      'ggrrmyyk',
    ]) },
  { id: 'flower-pot', name: 'Flower Pot', ar: 'أصيص الورد', theme: 'flowers', origin: 'Unattributed',
    rows: mirrorH([
      '.r....r',
      'rmr..rm',
      '.r....g',
      '.g..r.g',
      '..g.mrg',
      '..g.r.g',
      '...g.gg',
      '....ggg',
      '......g',
      '..bbbbb',
      '..bysys',
      '...bbbb',
      '....bbb',
    ]) },
  { id: 'carnation', name: 'Carnation', ar: 'القرنفل', theme: 'flowers', origin: 'Unattributed',
    rows: mirrorH([
      'r.r.r',
      'rrrrr',
      '.rmmr',
      '..rmm',
      '...rr',
      '....g',
      '.g..g',
      'gg..g',
      '.gg.g',
      '...gg',
      '....g',
    ]) },
  { id: 'tulip-row', name: 'Three Tulips', ar: 'ثلاث زنابق', theme: 'flowers', origin: 'Unattributed',
    rows: mirrorH([
      'p.p...p.p',
      'ppp...ppp',
      '.p.....p.',
      '.g..r..g.',
      '.g.rmr.g.',
      '..g.r.g..',
      '...ggg...',
      '....g....',
      'yyyyyyyyy',
    ].map(r => r.slice(0, 5))) },
  { id: 'wheat', name: 'Wheat Ears', ar: 'سنابل القمح', theme: 'trees', origin: 'Unattributed',
    rows: mirrorH([
      '...o...',
      '..o.o.o',
      '...o.o.',
      '..o.o.o',
      '...o.o.',
      '..o.o.o',
      '...o.o.',
      '......o',
      '......o',
      '......g',
      '....g.g',
      '.....gg',
      '......g',
    ]) },
  { id: 'bird-pair', name: 'Facing Birds', ar: 'عصفوران متقابلان', theme: 'birds', origin: 'Unattributed',
    rows: mirrorH([
      '.....nn..',
      '....nnnr.',
      '.b..nnn..',
      'bbbbbnn..',
      '.bbsbbb..',
      '..bsbsb..',
      '...bbbb..',
      '....b.b..',
      '....y.y..',
      'ggggggggg',
    ]) },
  { id: 'rooster', name: 'Rooster', ar: 'الديك', theme: 'birds', origin: 'Unattributed',
    rows: pad([
      '..rr.........',
      '.rrrr........',
      '..kkk......g.',
      '.ykkkk....gg.',
      'yykkkk...ggg.',
      '...kkk..gggg.',
      '...kkkkkrrgg.',
      '...kkrrrrrg..',
      '...krrrrrrr..',
      '....rrrrrr...',
      '.....rrrr....',
      '......y.y....',
      '.....yy.yy...',
    ]) },
  { id: 'dove', name: 'Dove', ar: 'الحمامة', theme: 'birds', origin: 'Unattributed',
    rows: pad([
      '.........bb..',
      '........bbbo.',
      '........bb...',
      '...s...bbb...',
      '..sss.bbbb...',
      '.sssssbbbb...',
      'sssssbbbbb...',
      '..sssbbbbbb..',
      '....bbbbbbbb.',
      '.......y..bbb',
      '......yy.....',
    ]) },
  { id: 'peacock', name: 'Peacock', ar: 'الطاووس', theme: 'birds', origin: 'Unattributed',
    rows: pad([
      '......n.....',
      '.....nnn....',
      '......n.....',
      '......nn....',
      '.....ynn....',
      '......nn....',
      '..g...nnn...',
      '.gbg.nnnnn..',
      'gbybgnnnnnn.',
      '.gbg.nnnnnnn',
      '..g.gbgnnnnn',
      '...gbybgnnn.',
      '....gbg..y..',
      '.....g..yy..',
    ]) },
  { id: 'butterfly', name: 'Butterfly', ar: 'الفراشة', theme: 'animals', origin: 'Unattributed',
    rows: mirrorH([
      'v.....k',
      '.v...k.',
      'pppp..k',
      'pmmpp.k',
      'pmymp.k',
      'pmmpp.k',
      '.ppp..k',
      '.vvvv.k',
      'vvyvv.k',
      '.vvv..k',
      '......k',
    ]) },
  { id: 'camel', name: 'Camel', ar: 'الجمل', theme: 'animals', origin: 'Unattributed',
    rows: pad([
      '.aa...........',
      'aaa...........',
      '.aa.....aa....',
      '..a....aaaa...',
      '..aa..aaaaaa..',
      '..aaaaaaaaaaa.',
      '...aaaaaaaaaa.',
      '...aaaaaaaaa.a',
      '....a.a..a.a.a',
      '....a.a..a.a..',
      '....a.a..a.a..',
      '...tt.tt.tt.tt',
    ]) },
  { id: 'deer', name: 'Gazelle', ar: 'الغزال', theme: 'animals', origin: 'Unattributed',
    rows: pad([
      '..o.o.......',
      '...oo.......',
      '...ooo......',
      '..ooo.......',
      '....oo......',
      '....ooooooo.',
      '....oooooooo',
      '.....oooooo.',
      '.....o.o.o.o',
      '.....o.o.o.o',
      '....t..t.t.t',
    ]) },
  { id: 'tent', name: 'Tents', ar: 'الخيام', theme: 'architectural', origin: 'Unattributed',
    rows: mirrorH([
      '......k',
      '.....kk',
      '....kkk',
      '...kkrk',
      '..kkrrk',
      '.kkrrrk',
      'kkrrrrk',
      'rrrr...',
      'rrrr...',
      'yyyyyyy',
    ]) },
  { id: 'arch-window', name: 'Arched Window', ar: 'الشبّاك', theme: 'architectural', origin: 'Unattributed',
    rows: mirrorH([
      '....n',
      '..nnn',
      '.nn.s',
      '.n.ss',
      'nn.s.',
      'n.ss.',
      'n.s.y',
      'n.s.y',
      'n.s.y',
      'n.s.y',
      'n.sss',
      'nnnnn',
    ]) },
  { id: 'dome', name: 'Dome', ar: 'القبة', theme: 'architectural', origin: 'Unattributed',
    rows: mirrorH([
      '.......y',
      '.......y',
      '......yy',
      '....oooo',
      '...ooooo',
      '..oooooo',
      '..oooooo',
      '.bbbbbbb',
      '.bsbsbsb',
      '.bbbbbbb',
      '.bbsbbbs',
      '.bbsbbbs',
      'nnnnnnnn',
    ]) },
  { id: 'lantern', name: 'Lantern', ar: 'الفانوس', theme: 'objects', origin: 'Unattributed',
    rows: mirrorH([
      '...k',
      '...k',
      '..kk',
      '.kkk',
      'kyyy',
      'kyoy',
      'kyoo',
      'kyoy',
      'kyyy',
      '.kkk',
      '..kk',
      '...k',
    ]) },
  { id: 'key', name: 'Key of Return', ar: 'مفتاح العودة', theme: 'objects', origin: 'Unattributed',
    rows: pad([
      '..kkk.............',
      '.k...k............',
      'k.....kkkkkkkkkkkk',
      'k.....k........k.k',
      '.k...k.........k.k',
      '..kkk.............',
    ]) },
  { id: 'vase', name: 'Vase', ar: 'المزهرية', theme: 'objects', origin: 'Unattributed',
    rows: mirrorH([
      'r..r',
      '.r.r',
      'rmrr',
      '..gg',
      '...g',
      '.ddd',
      '..dy',
      'dddd',
      'dyyd',
      'dydd',
      'dddd',
      '.ddd',
      '..dd',
    ]) },
  { id: 'comb', name: 'Comb', ar: 'المشط', theme: 'objects', origin: 'Unattributed',
    rows: pad([
      'ttttttttttt',
      'tayayayayat',
      'ttttttttttt',
      't.t.t.t.t.t',
      't.t.t.t.t.t',
      't.t.t.t.t.t',
    ]) },
  { id: 'coffee-pot', name: 'Coffee Pot (Dalleh)', ar: 'الدلّة', theme: 'objects', origin: 'Unattributed',
    rows: pad([
      '.....oo....',
      '....oooo...',
      '.....oo....',
      '....oooo...',
      'o..oooooo..',
      '.o.oooooo.o',
      '..ooooooo.o',
      '...oooooooo',
      '...oooooo..',
      '..oooooooo.',
    ]) },
  { id: 'bride', name: 'Bride', ar: 'العروس', theme: 'people', origin: 'Unattributed',
    rows: mirrorH([
      '....y',
      '...yy',
      '...cc',
      '...cc',
      '..rrr',
      '.rrry',
      'r.rrr',
      '..rry',
      '.rrrr',
      '.rrry',
      'rrrrr',
      '...k.',
    ]) },
  { id: 'dancers', name: 'Dabke Dancers', ar: 'دبكة', theme: 'people', origin: 'Unattributed',
    rows: pad([
      '.k...k...k...k.',
      'kkkkkkkkkkkkkkk',
      '.r...r...r...r.',
      '.r...r...r...r.',
      'r.r.r.r.r.r.r.r',
      'k.k.k.k.k.k.k.k',
    ]) },
  { id: 'wedding-candle', name: 'Wedding Candles', ar: 'شموع العرس', theme: 'celebrations', origin: 'Unattributed',
    rows: mirrorH([
      '.o...o',
      '.y...y',
      '.p...p',
      '.p...p',
      '.p.r.p',
      '.p.r.p',
      '.prrrp',
      'ggggg.',
      '.g.gg.',
      '..ggg.',
      '...ggg',
    ]) },
  { id: 'henna-hand', name: 'Henna Hand', ar: 'كف الحنّة', theme: 'celebrations', origin: 'Unattributed',
    rows: mirrorH([
      '.d.d.d',
      '.d.d.d',
      '.d.d.d',
      '.dddddd'.slice(0, 6),
      'd.dddd',
      'd.dyyd',
      '.ddydy',
      '..dddd',
      '...ddd',
    ]) },
  { id: 'chalice', name: 'Wedding Cup', ar: 'كأس العرس', theme: 'celebrations', origin: 'Unattributed',
    rows: mirrorH([
      'm.....m',
      'mmmmmmm',
      '.mrrrrr',
      '..mryry',
      '...mrrr',
      '....mmm',
      '......m',
      '......m',
      '....mmm',
      '...mmmm',
    ]) },
  { id: 'old-mans-teeth', name: 'Old Man\'s Teeth', ar: 'أسنان العجوز', theme: 'borders', origin: 'Unattributed',
    rows: [
      'rrrrrrrrrrrrrrrr',
      'r.rr.rr.rr.rr.r.',
      '..r..r..r..r..r.',
    ] },
];

// ---------- generated geometric families ----------
function starRows(n, outer, inner, core) {
  // eight-pointed star made of diamonds, size (2n+1)
  const N = 2 * n + 1, rows = [];
  for (let y = 0; y < N; y++) {
    let row = '';
    for (let x = 0; x < N; x++) {
      const dx = Math.abs(x - n), dy = Math.abs(y - n);
      const diamond = dx + dy <= n;
      const square = Math.max(dx, dy) <= Math.ceil(n * 0.6);
      let c = '.';
      if (diamond || square) c = outer;
      if ((dx + dy <= n - 2 && diamond) || Math.max(dx, dy) <= Math.ceil(n * 0.6) - 2) c = inner;
      if (dx + dy <= Math.max(1, Math.floor(n / 3))) c = core;
      if ((dx === 0 || dy === 0 || dx === dy) && dx + dy > 0 && c === inner && n > 4) c = outer;
      row += c;
    }
    rows.push(row);
  }
  return rows;
}
function diamondRows(n, colors) {
  const N = 2 * n + 1, rows = [];
  for (let y = 0; y < N; y++) {
    let row = '';
    for (let x = 0; x < N; x++) {
      const d = Math.abs(x - n) + Math.abs(y - n);
      row += d > n ? '.' : (d % 2 === 0 ? colors[(d / 2) % colors.length] : (d === n ? colors[0] : '.'));
    }
    rows.push(row);
  }
  return rows;
}
function squareDisc(n, colors) {
  const N = 2 * n + 1, rows = [];
  for (let y = 0; y < N; y++) {
    let row = '';
    for (let x = 0; x < N; x++) {
      const dx = Math.abs(x - n), dy = Math.abs(y - n), m = Math.max(dx, dy);
      let c = (m % 2 === 0) ? colors[(m / 2) % colors.length] : '.';
      if (dx === dy && m % 2 === 1) c = colors[colors.length - 1];
      if (dx + dy <= 2) c = colors[1 % colors.length];
      row += c;
    }
    rows.push(row);
  }
  return rows;
}
function crossRows(n, a, b) {
  const N = 2 * n + 1, rows = [];
  for (let y = 0; y < N; y++) {
    let row = '';
    for (let x = 0; x < N; x++) {
      const dx = Math.abs(x - n), dy = Math.abs(y - n);
      let c = '.';
      if (dx <= 1 || dy <= 1) c = a;
      if ((dx <= 1 && dy <= 1)) c = b;
      if ((dx === n || dy === n) && (dx <= 2 || dy <= 2)) c = b;
      if (dx === dy && dx > 2 && dx < n) c = b;
      row += c;
    }
    rows.push(row);
  }
  return rows;
}
function chevronBorder(len, h, a, b) {
  const rows = [];
  for (let y = 0; y < h; y++) {
    let row = '';
    for (let x = 0; x < len; x++) {
      const p = x % (2 * (h - 1) || 1);
      const peak = p < h ? p : 2 * (h - 1) - p;
      row += peak === y ? a : (peak === y - 1 || peak === y + 1 ? b : '.');
    }
    rows.push(row);
  }
  return rows;
}
function diamondChain(count, n, a, b) {
  const one = diamondRows(n, [a, b]);
  return one.map(r => (r.slice(0, -1)).repeat(count) + r.slice(-1));
}
function triangleBorder(count, h, a, b) {
  const rows = [];
  const w = 2 * h - 1;
  for (let y = 0; y < h; y++) {
    let row = '';
    for (let i = 0; i < count; i++) {
      for (let x = 0; x < w; x++) {
        const dx = Math.abs(x - (h - 1));
        row += dx <= y ? (dx === y ? a : b) : '.';
      }
    }
    rows.push(row);
  }
  rows.push(a.repeat(count * w));
  return rows;
}

const GEN = [];
const starSets = [['r', 'y', 'g'], ['m', 'p', 'y'], ['b', 's', 'r'], ['n', 'y', 'r'], ['d', 'o', 'g'], ['v', 'p', 'y'], ['k', 'r', 'y'], ['e', 'l', 'r']];
[4, 5, 6, 7, 8, 10].forEach((n, i) => {
  for (let j = 0; j < 2; j++) {
    const set = starSets[(i * 2 + j) % starSets.length];
    GEN.push({ id: `star-${n}-${j}`, name: n >= 8 ? 'Great Star' : 'Star', ar: 'نجمة', theme: 'geometric', origin: 'Unattributed', rows: starRows(n, ...set) });
  }
});
const discSets = [['r', 'g', 'y'], ['b', 'r', 'y'], ['m', 'g', 'o'], ['n', 's', 'r'], ['k', 'r', 'y'], ['d', 'y', 'e']];
[5, 6, 7, 9].forEach((n, i) => {
  GEN.push({ id: `disc-${n}`, name: 'Square Disc', ar: 'قرص مربّع', theme: 'geometric', origin: 'Unattributed', rows: squareDisc(n, discSets[i]) });
  GEN.push({ id: `diamond-${n}`, name: 'Diamond', ar: 'معيّن', theme: 'geometric', origin: 'Unattributed', rows: diamondRows(n, discSets[(i + 2) % discSets.length]) });
});
[4, 6, 8].forEach((n, i) => {
  GEN.push({ id: `cross-${n}`, name: 'Cross Rosette', ar: 'وردة صليبية', theme: 'geometric', origin: 'Unattributed', rows: crossRows(n, ['r', 'b', 'm'][i], ['y', 'r', 'g'][i]) });
});
[['r', 'm'], ['b', 's'], ['g', 'l'], ['n', 'y']].forEach(([a, b], i) => {
  GEN.push({ id: `chevron-${i}`, name: 'Chevron Border', ar: 'حاشية متعرّجة', theme: 'borders', origin: 'Unattributed', rows: chevronBorder(24, 4 + (i % 2), a, b) });
  GEN.push({ id: `chain-${i}`, name: 'Diamond Chain', ar: 'سلسلة معيّنات', theme: 'borders', origin: 'Unattributed', rows: diamondChain(4, 3 + (i % 2), a, b) });
  GEN.push({ id: `teeth-${i}`, name: 'Triangle Border', ar: 'حاشية مثلثات', theme: 'borders', origin: 'Unattributed', rows: triangleBorder(5, 3 + (i % 2), a, b) });
});

function finish(m) {
  const rows = pad(m.rows);
  const h = rows.length, w = rows[0].length;
  const cells = [];
  const colors = new Set();
  let stitches = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = rows[y][x];
    if (ch === '.' || ch === ' ') { cells.push(null); continue; }
    const code = LETTERS[ch];
    if (!code) throw new Error(`Motif ${m.id}: unknown letter "${ch}"`);
    cells.push(code); colors.add(code); stitches++;
  }
  return { id: m.id, name: m.name, ar: m.ar || m.name, theme: m.theme, origin: m.origin, w, h, cells, colors: [...colors], stitches };
}

export const MOTIFS = [...HAND, ...GEN].map(finish);

export function sizeTier(stitches) {
  if (stitches <= 60) return 's';
  if (stitches <= 150) return 'm';
  if (stitches <= 300) return 'l';
  return 'xl';
}
export const SIZE_TIERS = { s: [0, 60], m: [61, 150], l: [151, 300], xl: [301, Infinity] };
