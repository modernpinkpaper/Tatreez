import { CONFIG } from './config.js';
import { Account, Designs, blankDesign, LS } from './store.js';
import { t, apply, fmt } from './i18n.js';
import { $, $$, h, logoHTML, langToggle, toast, modal, menu, upgradeDialog, confirmDialog, fmtDate } from './ui.js';
import { parseOXS } from './oxs.js';
import { color } from './colors.js';

const user = Account.requireUser('dashboard.html' + location.search);
if (!user) throw new Error('redirecting');

$('#dash-logo').innerHTML = logoHTML();
langToggle($('#lang-chip'));
$('#side-toggle').addEventListener('click', () => document.body.classList.toggle('side-open'));

let sort = LS.get('dashSort', 'recent'), query = '';

function profile() {
  const u = Account.user();
  const nm = u.name || (u.email ? u.email.split('@')[0] : t('prof.you', 'You'));
  $('#profile-name').textContent = nm;
  $('#avatar').textContent = (nm[0] || '?').toUpperCase();
  const pro = Account.isPro();
  $('#side-plan').innerHTML = pro
    ? `<div class="plan-chip pro">Pro</div><a href="#subscription" class="small" data-i18n="side.manage">Manage subscription</a>`
    : `<div class="plan-chip">${t('pr.free', 'Free')}</div><button class="btn btn-primary btn-sm" id="side-upgrade">${t('up.title', 'Upgrade to Pro')}</button>`;
  $('#side-upgrade')?.addEventListener('click', () => upgradeDialog('generic', { onUpgraded: route }));
}
$('#profile-btn').addEventListener('click', e => {
  const u = Account.user();
  menu(e.currentTarget, [
    // With open access there is no account, so no email, subscription or sign-out.
    ...(CONFIG.openAccess ? [] : [{ heading: u.email }]),
    { label: u.name ? t('prof.rename', 'Edit your name') : t('prof.addName', 'Add your name'), fn: editName },
    { label: t('prof.settings', 'Settings'), fn: () => location.hash = 'settings' },
    ...(CONFIG.openAccess ? [] : [
      { label: t('prof.subscription', 'Subscription'), fn: () => location.hash = 'subscription' },
      '-',
      { label: t('prof.signOut', 'Sign out'), fn: () => { Account.signOut(); location.href = 'index.html'; } }]),
  ], { align: 'end' });
});
function editName() {
  const inp = h('input', { class: 'input', value: Account.user().name || '', placeholder: t('prof.namePh', 'Your name') });
  const m = modal(h('form', { class: 'modal-body', onsubmit: e => { e.preventDefault(); Account.update({ name: inp.value.trim() }); m.close(); profile(); route(); } },
    h('label', { class: 'field' }, t('prof.name', 'Name')), inp,
    h('div', { class: 'modal-actions' }, h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => m.close() }, t('cancel', 'Cancel')), h('button', { class: 'btn btn-primary' }, t('prof.saveName', 'Save name')))),
  { title: t('prof.name', 'Name') });
}

// ---------- designs view ----------
const ago = ts => {
  const s = (Date.now() - ts) / 1000;
  if (s < 60) return t('ago.now', 'just now');
  if (s < 3600) return t('ago.min', n => `${n} min ago`, Math.floor(s / 60));
  if (s < 86400) return t('ago.hr', n => `${n} h ago`, Math.floor(s / 3600));
  return fmtDate(ts);
};

async function newDesign() {
  if (!(await Designs.canCreate())) return upgradeDialog('designs', { onUpgraded: route });
  const d = await Designs.create(blankDesign());
  location.href = 'studio.html?design=' + d.id;
}
async function importOxs() {
  if (!Account.isPro()) return upgradeDialog('generic', { onUpgraded: route });
  $('#oxs-input').click();
}
$('#oxs-input').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  const body = h('div', { class: 'modal-body' }, h('p', {}, t('oxs.reading', 'Reading file…')));
  const m = modal(body, { title: t('oxs.title', 'Import OXS file') });
  try {
    const { design, notes, stitchCount } = parseOXS(await f.text(), f.name);
    const prev = h('canvas', { class: 'oxs-preview', width: design.w, height: design.h, 'aria-label': t('oxs.preview', 'Imported design preview') });
    const g = prev.getContext('2d'); g.fillStyle = design.fabric.color; g.fillRect(0, 0, design.w, design.h);
    design.layers[0].cells.forEach((c, i) => { if (c) { g.fillStyle = color(c).hex; g.fillRect(i % design.w, Math.floor(i / design.w), 1, 1); } });
    const inches = (design.w / design.fabric.count).toFixed(1) + ' × ' + (design.h / design.fabric.count).toFixed(1);
    body.innerHTML = '';
    body.append(prev,
      h('p', { class: 'strong' }, design.name),
      h('p', { class: 'muted' }, `${design.w} × ${design.h} ${t('st.stitches', 'stitches')} · ${inches} in · ${design.fabric.count}-count · ${fmt(stitchCount)} ${t('st.filled', 'filled')}`),
      notes.length ? h('ul', { class: 'small muted notes' }, ...notes.map(n => h('li', {}, n))) : null,
      h('div', { class: 'modal-actions' },
        h('button', { class: 'btn btn-ghost', onclick: () => m.close() }, t('cancel', 'Cancel')),
        h('button', { class: 'btn btn-primary', onclick: async ev => {
          ev.currentTarget.textContent = t('oxs.creating', 'Creating…');
          await Designs.create(design); location.href = 'studio.html?design=' + design.id;
        } }, t('oxs.create', 'Create design'))));
  } catch (err) {
    body.innerHTML = '';
    body.append(h('p', { class: 'strong' }, t('oxs.failed', 'Couldn\'t import this file')), h('p', { class: 'muted' }, err.message),
      h('div', { class: 'modal-actions' }, h('button', { class: 'btn btn-primary', onclick: () => m.close() }, t('close', 'Close'))));
  }
});

async function copyDesign(d) {
  if (!(await Designs.canCreate())) return upgradeDialog('designs', { onUpgraded: route });
  const c = structuredClone(d);
  c.id = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
  c.name = d.name + ' ' + t('copySuffix', 'copy');
  c.createdAt = c.updatedAt = c.openedAt = Date.now();
  await Designs.create(c); toast(t('dash.copied', 'Copy made')); route();
}
async function renameDesign(d) {
  const inp = h('input', { class: 'input', value: d.name });
  const m = modal(h('form', { class: 'modal-body', onsubmit: async e => { e.preventDefault(); d.name = inp.value.trim() || d.name; await Designs.save(d); m.close(); route(); } },
    inp, h('div', { class: 'modal-actions' }, h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => m.close() }, t('cancel', 'Cancel')), h('button', { class: 'btn btn-primary' }, t('rename', 'Rename')))),
  { title: t('rename', 'Rename') });
}
async function trashDesign(d) {
  const pro = Account.isPro();
  const u = Account.user();
  const ok = await confirmDialog(pro
    ? { title: t('trash.title', n => `Move “${n}” to trash?`, d.name), body: t('trash.body', 'You can undo right after.'), confirm: t('trash.confirm', 'Move to trash'), danger: true }
    : { title: t('trash.freeTitle', n => `Delete “${n}”?`, d.name), body: t('trash.freeBody', (a, b) => `Still ${a} of ${b} used after deleting. Deleted designs still count toward your free plan.`, Math.min(u.slotsUsed || 0, CONFIG.free.maxDesigns), CONFIG.free.maxDesigns), confirm: t('trash.delete', 'Delete design'), danger: true });
  if (!ok) return;
  await Designs.trash(d.id);
  route();
  toast(t('trash.moved', n => `“${n}” moved to trash`, d.name), { action: { label: t('undo', 'Undo'), fn: async () => { await Designs.restore(d.id); toast(t('trash.restored', n => `Restored “${n}”`, d.name)); route(); } } });
}

function checklist() {
  const steps = [
    ['placedMotif', t('chk.motif', 'Place a motif on the canvas')],
    ['choseColor', t('chk.color', 'Pick a DMC thread color')],
    ['renamed', t('chk.name', 'Give your design a name')],
    ['exported', t('chk.export', 'Export your design')],
  ];
  const done = LS.get('checklist', {});
  if (LS.get('checklistHidden', false) || steps.every(([k]) => done[k])) return null;
  const n = steps.filter(([k]) => done[k]).length;
  return h('section', { class: 'checklist' },
    h('div', { class: 'checklist-head' }, h('h2', {}, t('chk.title', 'Getting started')), h('span', { class: 'muted small' }, `${n} / ${steps.length}`),
      h('button', { class: 'icon-btn', 'aria-label': t('dismiss', 'Dismiss'), onclick: () => { LS.set('checklistHidden', true); route(); } }, '×')),
    h('div', { class: 'progress' }, h('span', { style: { width: (n / steps.length * 100) + '%' } })),
    h('ul', {}, ...steps.map(([k, l]) => h('li', { class: done[k] ? 'done' : '' }, h('span', { class: 'tick' }, done[k] ? '✓' : ''), l))));
}

async function viewDesigns(root) {
  const pro = Account.isPro();
  const u = Account.user();
  let list = await Designs.list();
  const editable = await Designs.editableIds();
  const total = list.length;
  if (query) list = list.filter(d => d.name.toLowerCase().includes(query.toLowerCase()));
  list.sort(sort === 'name' ? (a, b) => a.name.localeCompare(b.name) : (a, b) => (b.openedAt || b.updatedAt) - (a.openedAt || a.updatedAt));
  const used = Math.min(u.slotsUsed || 0, 99);
  const atLimit = !pro && used >= CONFIG.free.maxDesigns;

  const head = h('div', { class: 'dash-head' },
    h('h1', {}, t('dash.heading', 'My designs')),
    h('div', { class: 'dash-actions' },
      h('div', { class: 'search-box' }, h('span', { 'aria-hidden': 'true' }, '⌕'), h('input', { class: 'input', type: 'search', placeholder: t('dash.search', 'Search your designs…'), 'aria-label': t('dash.searchLabel', 'Search your designs'), value: query, oninput: e => { query = e.target.value; clearTimeout(window._q); window._q = setTimeout(route, 150); } })),
      h('select', { class: 'input sort', 'aria-label': t('dash.sortLabel', 'Sort designs'), onchange: e => { sort = e.target.value; LS.set('dashSort', sort); route(); } },
        h('option', { value: 'recent', selected: sort === 'recent' || null }, t('dash.sortRecent', 'Recently opened')),
        h('option', { value: 'name', selected: sort === 'name' || null }, t('dash.sortName', 'Name A-Z'))),
      h('button', { class: 'btn btn-ghost', onclick: importOxs }, t('dash.importOxs', 'Import OXS'), pro ? null : h('span', { class: 'badge-pro' }, 'Pro')),
      h('button', { class: 'btn btn-primary', id: 'new-design', onclick: newDesign }, '+ ' + t('dash.newDesign', 'New design'))));
  root.append(head);

  if (!pro) {
    root.append(h('div', { class: 'slots-bar' },
      h('span', {}, t('dash.slotsUsed', (a, b) => `${a} of ${b} free designs used`, Math.min(used, CONFIG.free.maxDesigns), CONFIG.free.maxDesigns)),
      h('div', { class: 'progress' }, h('span', { style: { width: Math.min(100, used / CONFIG.free.maxDesigns * 100) + '%' } })),
      h('span', { class: 'muted small' }, used >= CONFIG.free.maxDesigns - 1 && used < CONFIG.free.maxDesigns ? t('dash.oneLeft', 'You have 1 free design left. Deleting a design doesn\'t give it back.') : t('dash.slotsHelp', 'Each new design uses one, even if you delete it later.')),
      h('button', { class: 'link-btn', onclick: () => upgradeDialog('designs', { onUpgraded: route }) }, t('dash.upgradeMore', 'Upgrade for unlimited designs'))));
    if (atLimit) root.append(h('div', { class: 'limit-banner' },
      h('div', {}, h('b', {}, t('dash.limitTitle', 'You\'ve used both free designs')), h('p', {}, t('dash.limitBody', 'Upgrade to keep designing, with no limit on how many patterns you make. Your current designs stay exactly as they are.'))),
      h('button', { class: 'btn btn-primary', onclick: () => upgradeDialog('designs', { onUpgraded: route }) }, t('upgrade', 'Upgrade'))));
    if (total > CONFIG.free.maxDesigns) root.append(h('div', { class: 'notice' }, t('dash.viewOnlyLine', (a, b) => `Your ${a} most recently edited designs stay editable. Upgrade to edit all ${b}.`, CONFIG.free.maxDesigns, total)));
  }
  const cl = checklist(); if (cl) root.append(cl);

  if (!total) {
    root.append(h('div', { class: 'empty' },
      h('div', { class: 'empty-art' }, '✣'),
      h('h2', {}, t('dash.emptyTitle', 'Start designing')),
      h('p', { class: 'muted' }, t('dash.emptyBody', 'Browse traditional Palestinian motifs, or start with a blank canvas.')),
      h('div', { class: 'row-gap' },
        h('button', { class: 'btn btn-outline', onclick: async () => { if (!(await Designs.canCreate())) return upgradeDialog('designs'); const d = await Designs.create(blankDesign()); location.href = 'studio.html?design=' + d.id + '&panel=motifs'; } }, t('dash.browseMotifs', 'Browse motifs')),
        h('button', { class: 'btn btn-primary', onclick: newDesign }, t('dash.startBlank', 'Start blank'))),
      h('p', { class: 'small muted' }, t('dash.orImport', 'or'), ' ', h('button', { class: 'link-btn', onclick: importOxs }, t('dash.importLink', 'import an OXS file')))));
    return;
  }
  if (!list.length) { root.append(h('p', { class: 'muted' }, t('dash.noMatch', q => `No designs match “${q}”.`, query))); return; }

  const grid = h('div', { class: 'design-grid' });
  list.forEach(d => {
    const viewOnly = !editable.has(d.id);
    const more = h('button', { class: 'icon-btn card-more', 'aria-label': t('dash.more', 'More'), onclick: e => {
      e.preventDefault(); e.stopPropagation();
      menu(e.currentTarget, [
        { label: t('dash.open', 'Open'), fn: () => location.href = 'studio.html?design=' + d.id },
        { label: t('rename', 'Rename'), fn: () => renameDesign(d), disabled: viewOnly },
        { label: t('dash.makeCopy', 'Make a copy'), fn: () => copyDesign(d) },
        '-',
        { label: t('dash.moveToTrash', 'Move to trash'), danger: true, fn: () => trashDesign(d) },
      ], { align: 'end' });
    } }, '⋯');
    const thumb = h('div', { class: 'thumb', style: { background: d.fabric?.color || '#F3EBDD' } });
    if (d.thumb) thumb.append(h('img', { src: d.thumb, alt: t('dash.thumbAlt', 'design') }));
    grid.append(h('a', { class: 'design-card', href: 'studio.html?design=' + d.id }, thumb,
      h('div', { class: 'design-meta' }, h('div', { class: 'design-name' }, d.name), h('div', { class: 'muted small' }, `${d.w} × ${d.h} · ${ago(d.updatedAt)}`),
        viewOnly ? h('span', { class: 'view-only-badge' }, t('dash.viewOnly', 'View only')) : null), more));
  });
  if (!pro) {
    for (let i = used; i < CONFIG.free.maxDesigns; i++) grid.append(h('button', { class: 'slot-card', onclick: newDesign }, h('span', { class: 'plus' }, '+'), h('b', {}, t('dash.slotStart', 'Start a design')), h('span', { class: 'muted small' }, t('dash.slotNumber', (a, b) => `Free design ${a} of ${b}`, i + 1, CONFIG.free.maxDesigns)), h('span', { class: 'badge-free' }, t('dash.slotAvailable', 'Available'))));
    const deleted = Math.max(0, Math.min(used, CONFIG.free.maxDesigns) - total);
    for (let i = 0; i < deleted; i++) grid.append(h('div', { class: 'slot-card used' }, h('b', {}, t('dash.slotDeleted', 'Used: deleted design')), h('span', { class: 'muted small' }, t('dash.slotDeletedBody', 'Deleted designs still count toward your free plan.'))));
  }
  root.append(grid);
}

function viewShared(root) {
  root.append(h('h1', {}, t('shared.title', 'Shared with me')), h('div', { class: 'empty' }, h('div', { class: 'empty-art' }, '⇄'), h('p', { class: 'muted' }, t('shared.empty', 'No designs have been shared with you yet.'))));
}
function viewCommunity(root) {
  root.append(h('h1', {}, t('comm.title', 'Community'), h('span', { class: 'badge-soon' }, t('comm.soon', 'Coming soon'))),
    h('div', { class: 'empty' }, h('div', { class: 'empty-art' }, '✦'), h('p', { class: 'muted', style: { maxWidth: '520px' } }, t('comm.body', 'A place to share and discover tatreez designs from the community — browse patterns from other stitchers and copy them into your own workspace.'))));
}
function viewSettings(root) {
  const u = Account.user();
  root.append(h('h1', {}, t('set.title', 'Settings')),
    h('section', { class: 'panel-card' }, h('h2', {}, t('set.account', 'Account')),
      h('dl', { class: 'kv' },
        h('dt', {}, t('set.name', 'Name')), h('dd', {}, u.name || '—', ' ', h('button', { class: 'link-btn', onclick: editName }, t('set.edit', 'Edit'))),
        ...(CONFIG.openAccess ? [] : [h('dt', {}, t('set.email', 'Email')), h('dd', {}, u.email),
          h('dt', {}, t('set.plan', 'Plan')), h('dd', {}, Account.isPro() ? 'Pro' : t('pr.free', 'Free'))]),
        h('dt', {}, t('set.language', 'Language')), h('dd', {}, document.documentElement.lang === 'ar' ? 'العربية' : 'English'))),
    h('p', { class: 'muted small' }, t('set.hint', 'More account settings — notifications and beyond — are coming soon.')),
    h('section', { class: 'panel-card' }, h('h2', {}, t('set.data', 'Your data')),
      h('p', { class: 'muted small' }, t('set.dataBody', 'Your designs are saved in this browser. Download a backup to keep them safe or move them to another computer.')),
      h('div', { class: 'row-gap' },
        h('button', { class: 'btn btn-ghost', onclick: backup }, t('set.backup', 'Download backup')),
        h('button', { class: 'btn btn-ghost', onclick: restore }, t('set.restore', 'Restore from backup')))));
}
async function backup() {
  const data = { version: 1, user: Account.user(), designs: await Designs.listAll(), favorites: LS.get('favorites', []) };
  const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' })), download: 'ghurza-backup.json' });
  a.click();
}
function restore() {
  const inp = h('input', { type: 'file', accept: '.json' });
  inp.onchange = async () => {
    try {
      const data = JSON.parse(await inp.files[0].text());
      for (const d of data.designs || []) await Designs.save(d);
      if (data.favorites) LS.set('favorites', data.favorites);
      toast(t('set.restored', 'Backup restored')); route();
    } catch { toast(t('set.restoreFailed', 'That file is not a backup from this studio.'), { error: true }); }
  };
  inp.click();
}
function viewSubscription(root) {
  const u = Account.user();
  const pro = Account.isPro();
  root.append(h('h1', {}, t('sub.title', 'Subscription')),
    h('section', { class: 'panel-card' },
      h('div', { class: 'muted small' }, t('sub.current', 'Current plan')),
      h('div', { class: 'plan-big' }, pro ? 'Pro' : t('pr.free', 'Free')),
      pro ? h('p', {}, t('sub.renews', d => `Renews on ${d}.`, fmtDate(u.renewsAt || Date.now())), ' ', h('span', { class: 'muted' }, u.planInterval === 'monthly' ? `$${CONFIG.prices.monthly}/mo` : `$${CONFIG.prices.yearly}/yr`)) : null,
      h('p', { class: 'muted' }, pro ? t('sub.proSummary', 'You have unlimited designs, all export formats and the full motif library.')
        : t('sub.freeSummary', n => `You have ${n} designs, a 112 × 112 canvas and image exports.`, CONFIG.free.maxDesigns)),
      pro ? h('button', { class: 'btn btn-ghost', onclick: async () => {
        if (await confirmDialog({ title: t('sub.cancelTitle', 'Cancel Pro?'), body: t('sub.cancelBody', 'Your designs stay yours. On the free plan your 2 most recently edited designs stay editable and the rest become view only.'), confirm: t('sub.cancelConfirm', 'Cancel Pro'), danger: true })) {
          Account.update({ plan: 'free' }); toast(t('sub.cancelled', 'You are back on the free plan.')); route();
        }
      } }, t('sub.manage', 'Manage subscription'))
        : h('button', { class: 'btn btn-primary', onclick: () => upgradeDialog('generic', { onUpgraded: route }) }, t('up.title', 'Upgrade to Pro'))),
    h('p', { class: 'demo-note small' }, t('up.demo', 'Demo checkout: no card is charged. Connect a payment provider (for example Stripe) before you launch.')));
}

async function route() {
  const v = (location.hash.slice(1) || 'designs');
  $$('.side-nav a').forEach(a => a.classList.toggle('on', a.dataset.view === v));
  document.body.classList.remove('side-open');
  profile();
  const root = $('#view'); root.innerHTML = '';
  if (v === 'shared') viewShared(root);
  else if (v === 'community') viewCommunity(root);
  else if (v === 'settings') viewSettings(root);
  else if (v === 'subscription' && !CONFIG.openAccess) viewSubscription(root);
  else await viewDesigns(root);
  apply(document);
}
window.addEventListener('hashchange', route);
window.addEventListener('localechange', route);
await route();
if (new URLSearchParams(location.search).get('upgrade') && !CONFIG.openAccess) { history.replaceState(null, '', 'dashboard.html'); upgradeDialog('generic', { onUpgraded: route }); }
