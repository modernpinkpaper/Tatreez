import { CONFIG } from './config.js';
import { MOTIFS, THEMES } from '../data/motifs.js';
import { COLORS, color } from './colors.js';
import { t, fmt, apply } from './i18n.js';
import { initSite, renderPricing, renderFaq, startHref } from './site.js';
import { motifCanvas, drawX } from './draw.js';
import { $, $$, h } from './ui.js';

// With open access, say "no sign-up" instead of "no credit card".
if (CONFIG.openAccess) { const nc = document.querySelector('[data-i18n="hero.noCard"]'); if (nc) { nc.dataset.i18n = 'hero.noSignup'; nc.textContent = 'No sign-up needed'; delete nc.dataset.en; } }

const M = id => MOTIFS.find(m => m.id === id) || MOTIFS[0];
export const THEME_LABEL = {
  geometric: ['Geometric', 'هندسية'], flowers: ['Flowers', 'ورود'], trees: ['Trees & Crops', 'أشجار ومحاصيل'], birds: ['Birds', 'طيور'],
  animals: ['Animals', 'حيوانات'], celestial: ['Moon & Stars', 'قمر ونجوم'], architectural: ['Architectural', 'عمارة'], objects: ['Objects', 'أدوات'],
  celebrations: ['Celebrations', 'أفراح ومناسبات'], people: ['Figures & People', 'أشخاص'], borders: ['Borders', 'حواشٍ'],
};
const themeLabel = th => t('theme.' + th, THEME_LABEL[th]?.[0] || th);

initSite();
$$('.js-start').forEach(a => a.href = startHref());

function hero() {
  $('#hero-pill').textContent = t('hero.pill', n => `${n} motifs. One canvas.`, fmt(MOTIFS.length));
  const av = $('#hero-avatars'); av.innerHTML = '';
  ['eight-rose', 'bird-pair', 'star-bethlehem'].forEach(id => {
    const d = h('span', { class: 'avatar' }); d.append(motifCanvas(M(id), 34)); av.append(d);
  });
  av.append(h('span', { class: 'avatar more' }, '+' + Math.max(0, CONFIG.team.length + CONFIG.advisors.length)));
}

// ---------- animated studio demo ----------
function demo() {
  const grid = $('#demo-grid');
  const picks = ['eight-rose', 'tulip-row', 'star-7-0', 'cypress', 'bird-pair', 'peacock', 'star-bethlehem', 'vase', 'moon'];
  picks.forEach(id => { const c = h('div', { class: 'demo-card' }); c.append(motifCanvas(M(id), 40)); grid.append(c); });
  const cv = $('#demo-canvas'), g = cv.getContext('2d');
  const cols = 64, rows = 48, s = cv.width / cols;
  const placed = [];
  const plan = [{ id: 'eight-rose', x: 6, y: 6 }, { id: 'star-bethlehem', x: 26, y: 9 }, { id: 'cypress', x: 46, y: 8 }, { id: 'bird-pair', x: 8, y: 28 }, { id: 'tulip-row', x: 29, y: 30 }, { id: 'moon', x: 46, y: 28 }];
  let step = 0, ghost = null, tick = 0;
  function draw() {
    g.fillStyle = '#fbf8f1'; g.fillRect(0, 0, cv.width, cv.height);
    g.strokeStyle = '#efe6d2'; g.lineWidth = 1;
    for (let i = 0; i <= cols; i++) { g.beginPath(); g.moveTo(i * s + .5, 0); g.lineTo(i * s + .5, cv.height); g.stroke(); }
    for (let j = 0; j <= rows; j++) { g.beginPath(); g.moveTo(0, j * s + .5); g.lineTo(cv.width, j * s + .5); g.stroke(); }
    g.strokeStyle = '#99006655'; g.beginPath(); g.moveTo(cols / 2 * s, 0); g.lineTo(cols / 2 * s, cv.height); g.moveTo(0, rows / 2 * s); g.lineTo(cv.width, rows / 2 * s); g.stroke();
    let filled = 0;
    const paint = (p, alpha) => {
      const m = M(p.id); g.globalAlpha = alpha;
      for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) { const v = m.cells[y * m.w + x]; if (!v) continue; filled += alpha === 1 ? 1 : 0; g.fillStyle = color(v).hex; g.fillRect((p.x + x) * s + .6, (p.y + y) * s + .6, s - 1.2, s - 1.2); }
      g.globalAlpha = 1;
    };
    placed.forEach(p => paint(p, 1));
    if (ghost) { paint(ghost, .45); g.strokeStyle = '#990066'; g.setLineDash([3, 3]); const m = M(ghost.id); g.strokeRect(ghost.x * s, ghost.y * s, m.w * s, m.h * s); g.setLineDash([]); }
    $('#demo-filled').textContent = `${fmt(filled)} filled`;
  }
  function loop() {
    tick++;
    const target = plan[step % plan.length];
    const phase = tick % 60;
    $$('.demo-card', grid).forEach((c, i) => c.classList.toggle('on', picks[i] === target.id));
    if (phase < 40) ghost = { id: target.id, x: Math.round(target.x - 14 + phase * 14 / 40), y: Math.round(target.y + 10 - phase * 10 / 40) };
    else if (phase === 40) { placed.push({ ...target }); ghost = null; }
    if (phase === 59) { step++; if (step % plan.length === 0) placed.length = 0; }
    draw();
  }
  draw();
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) setInterval(loop, 70);
  else { plan.forEach(p => placed.push(p)); draw(); }
}

function strip() {
  const ids = ['star-bethlehem', 'eight-rose', 'disc-6', 'star-8-1', 'wheat', 'cross-6', 'star-7-0', 'tulip-row', 'cypress', 'lantern', 'butterfly', 'diamond-7'];
  const row = $('#strip');
  ids.forEach(id => { const d = h('div', { class: 'strip-item' }); d.append(motifCanvas(M(id), 64)); row.append(d); });
}

// ---------- 4 step slider ----------
function steps() {
  let cur = 0, timer;
  const tabs = $$('.step-tab'), track = $('#steps-track');
  const go = i => {
    cur = (i + 4) % 4;
    tabs.forEach((b, j) => { b.classList.toggle('on', j === cur); b.classList.toggle('done', j < cur); b.setAttribute('aria-selected', j === cur); });
    track.style.transform = `translateX(${(document.dir === 'rtl' ? 1 : -1) * cur * 100}%)`;
    $('#step-prev').disabled = cur === 0;
    clearTimeout(timer); timer = setTimeout(() => go(cur + 1), 7000);
  };
  tabs.forEach((b, i) => b.addEventListener('click', () => go(i)));
  $('#step-prev').addEventListener('click', () => go(cur - 1));
  $('#step-next').addEventListener('click', () => go(cur + 1));
  go(0);
  // art: step 1
  const mg = $('#mini-grid');
  ['vase', 'dove', 'rooster', 'disc-9', 'flower-pot', 'eight-rose', 'disc-7', 'wheat'].forEach(id => { const c = h('div', { class: 'mini-tile' }); c.append(motifCanvas(M(id), 56)); mg.append(c); });
  // step 2
  const pc = $('#place-art'), pg = pc.getContext('2d'); const ps = 8;
  pg.fillStyle = '#fbf8f1'; pg.fillRect(0, 0, pc.width, pc.height);
  pg.strokeStyle = '#efe6d2';
  for (let x = 0; x <= pc.width; x += ps) { pg.beginPath(); pg.moveTo(x + .5, 0); pg.lineTo(x + .5, pc.height); pg.stroke(); }
  for (let y = 0; y <= pc.height; y += ps) { pg.beginPath(); pg.moveTo(0, y + .5); pg.lineTo(pc.width, y + .5); pg.stroke(); }
  const b = M('bird-pair'); const half = Math.ceil(b.w / 2);
  const put = (m, ox, oy, flip) => { for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) { const v = m.cells[y * m.w + (flip ? m.w - 1 - x : x)]; if (v) { pg.fillStyle = color(v).hex; pg.fillRect((ox + x) * ps + 1, (oy + y) * ps + 1, ps - 2, ps - 2); } } };
  put(M('rooster'), 4, 8, false); put(M('rooster'), 26, 8, true);
  pg.strokeStyle = '#990066'; pg.setLineDash([4, 4]); pg.strokeRect(26 * ps, 8 * ps, 13 * ps, 13 * ps); pg.setLineDash([]);
  // step 3
  const ta = $('#thread-art');
  [['3801', 1240], ['977', 610], ['3799', 380], ['312', 950]].forEach(([id, n]) => {
    const c = color(id);
    ta.append(h('div', { class: 'thread-row' }, h('span', { class: 'sw', style: { background: c.hex } }), h('b', {}, c.number), h('span', { class: 'muted' }, c.name), h('span', { class: 'sk' }, `${fmt(n)} st · ${Math.ceil(n / 750)} sk`)));
  });
  // step 4
  const ec = $('#export-art'), eg = ec.getContext('2d');
  const sm = M('star-bethlehem'); const es = Math.floor(230 / sm.w);
  eg.fillStyle = '#F3EBDD'; eg.fillRect(0, 0, 230, 230);
  for (let y = 0; y < sm.h; y++) for (let x = 0; x < sm.w; x++) { const v = sm.cells[y * sm.w + x]; if (v) drawX(eg, x * es + 2, y * es + 2, es, color(v).hex); }
  $('#export-name').textContent = sm.name; $('#export-size').textContent = `${sm.w} × ${sm.h}`;
}

// ---------- library preview ----------
function library() {
  const themes = THEMES.filter(th => MOTIFS.some(m => m.theme === th));
  $('#lib-title').textContent = t('lib.h', n => `${n} motifs. Every one with a story.`, fmt(MOTIFS.length));
  const st = $('#lib-stats'); st.innerHTML = '';
  [[MOTIFS.length, t('lib.motifs', 'motifs')], [themes.length, t('lib.themes', 'themes')], [COLORS.length, t('lib.threads', 'DMC thread colors')]].forEach(([n, l]) => st.append(h('div', {}, h('dt', {}, fmt(n)), h('dd', {}, l))));
  const chips = $('#lib-chips'), cards = $('#lib-cards');
  let active = 'all';
  const draw = () => {
    chips.innerHTML = '';
    ['all', 'flowers', 'birds', 'celestial', 'trees', 'geometric'].forEach(th => chips.append(h('button', { class: 'chip' + (active === th ? ' on' : ''), role: 'tab', 'aria-selected': active === th, onclick: () => { active = th; draw(); } }, th === 'all' ? t('lib.all', 'All themes') : themeLabel(th))));
    cards.innerHTML = '';
    const list = (active === 'all' ? MOTIFS.filter(m => m.theme !== 'borders') : MOTIFS.filter(m => m.theme === active)).slice(0, 12);
    list.forEach(m => {
      const art = h('div', { class: 'lib-art' }); art.append(motifCanvas(m, 104));
      cards.append(h('a', { class: 'lib-card', href: startHref() }, art, h('div', { class: 'lib-meta' }, h('b', {}, m.name), h('span', { class: 'muted' }, m.origin === 'Unattributed' ? themeLabel(m.theme) : m.origin))));
    });
  };
  draw();
  window.addEventListener('localechange', () => { draw(); hero(); });
}

function story() {
  const c = $('#story-art'), g = c.getContext('2d');
  g.fillStyle = '#efe4cf'; g.fillRect(0, 0, c.width, c.height);
  const s = 12;
  const panel = (m, ox, oy) => { for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) { const v = m.cells[y * m.w + x]; if (v) drawX(g, ox + x * s, oy + y * s, s, color(v).hex); } };
  for (let i = 0; i < 4; i++) panel(M('chevron-0'), 0 + i * 0, 12 + i * 0, 0);
  panel(M('star-bethlehem'), 144, 96);
  panel(M('cypress'), 60, 320); panel(M('cypress'), 270, 320);
  const border = M('chain-0'); for (let k = 0; k < 2; k++) panel(border, k * border.w * s - 20, 530);
}

function team() {
  const root = $('#team-cards'); root.innerHTML = '';
  CONFIG.team.forEach(p => {
    const art = h('div', { class: 'team-art' }); art.append(motifCanvas(M(p.motif), 120, { style: 'stitch' }));
    root.append(h('article', { class: 'team-card' }, art,
      h('div', { class: 'team-name' }, h('h3', {}, p.name), h('span', { class: 'ar', lang: 'ar' }, p.ar)),
      h('div', { class: 'role' }, p.role), h('div', { class: 'small muted' }, `${t('team.motif', 'Motif')}: ${M(p.motif).name}`),
      h('dl', { class: 'team-dl' }, h('dt', {}, t('team.based', 'Based in')), h('dd', {}, p.basedIn), h('dt', {}, t('team.roots', 'Roots in')), h('dd', {}, p.roots)),
      h('p', { class: 'quote' }, `“${p.quote}”`)));
  });
  const adv = $('#advisors'); adv.innerHTML = '';
  if (CONFIG.advisors.length) {
    adv.append(h('div', { class: 'eyebrow muted' }, t('team.adv', 'Advisors & mentors')));
    const row = h('div', { class: 'adv-cards' });
    CONFIG.advisors.forEach(a => row.append(h('div', { class: 'adv-card' }, h('div', { class: 'team-name' }, h('h3', {}, a.name), h('span', { class: 'ar' }, a.ar || '')), h('div', { class: 'role' }, a.role), h('div', { class: 'small muted' }, `${t('team.based', 'Based in')} ${a.basedIn} · ${t('team.roots', 'Roots in')} ${a.roots}`))));
    adv.append(row);
  }
}

function cta() {
  [['cta-left', 'star-5-0'], ['cta-right', 'star-5-1']].forEach(([id, mid]) => {
    const c = $('#' + id), g = c.getContext('2d'), m = M(mid), s = Math.floor(112 / m.w);
    const pal = ['#e9a6cf', '#f5b400'];
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) { const v = m.cells[y * m.w + x]; if (v) { g.fillStyle = pal[(x + y) % 3 === 0 ? 1 : 0]; g.fillRect(x * s + 1, y * s + 1, s - 2, s - 2); } }
  });
}

hero(); demo(); strip(); steps(); library(); story(); team(); cta();
renderPricing($('#pricing-root'));
renderFaq($('#faq-root'));
const mail = $('#faq-mail'); mail.href = 'mailto:' + CONFIG.supportEmail; mail.textContent = CONFIG.supportEmail;
window.addEventListener('localechange', () => { team(); });
apply(document);
