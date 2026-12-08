// Sign in with an email code.
// DEMO MODE: there is no email server yet, so the code is shown on screen.
// To go live, send the code from a server (for example Supabase Auth or Firebase Auth).
import { Account } from './store.js';
import { CONFIG } from './config.js';
import { t, apply } from './i18n.js';
import { $, $$, h, logoHTML, langToggle } from './ui.js';

$('#auth-logo').innerHTML = logoHTML();
langToggle($('#lang-chip'));
apply(document);

const params = new URLSearchParams(location.search);
// With open access there is no sign-in: skip straight to where the person was going.
if (CONFIG.openAccess) { const n = params.get('next') || 'dashboard.html'; location.replace(/^[\w./?=&%-]+$/.test(n) && !n.includes('//') ? n : 'dashboard.html'); }
const next = params.get('next') || 'dashboard.html';
const go = () => { location.href = /^[\w./?=&%-]+$/.test(next) && !next.includes('//') ? next : 'dashboard.html'; };

if (Account.user() && Account.user().name !== undefined && params.get('switch') == null) go();

let email = '', code = '', timer;
const show = id => ['step-email', 'step-code', 'step-name'].forEach(s => $('#' + s).hidden = s !== id);

$('#step-email').addEventListener('submit', e => {
  e.preventDefault();
  email = $('#email').value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { $('#email-error').textContent = t('auth.sendFailed', 'We could not send the code. Check the email address and try again.'); return; }
  $('#email-error').textContent = '';
  const btn = $('#send-code'); btn.disabled = true; btn.textContent = t('auth.sending', 'Sending your code…');
  setTimeout(() => { btn.disabled = false; btn.textContent = t('auth.sendCode', 'Send my code'); sendCode(); show('step-code'); boxes[0].focus(); }, 500);
});
function sendCode() {
  code = String(Math.floor(100000 + Math.random() * 900000));
  $('#code-email').textContent = email;
  $('#demo-code').innerHTML = t('auth.demo', c => `Demo mode (no email server yet): your code is <b>${c}</b>`, code);
  boxes.forEach(b => b.value = '');
  let left = 30; const rs = $('#resend'); rs.disabled = true;
  clearInterval(timer);
  timer = setInterval(() => { left--; $('#resend-timer').textContent = left > 0 ? `${t('auth.in', 'in')} ${left}s` : ''; if (left <= 0) { rs.disabled = false; clearInterval(timer); } }, 1000);
}
$('#code-back').addEventListener('click', () => show('step-email'));
$('#resend').addEventListener('click', sendCode);

// six code boxes
const wrap = $('#code-boxes');
const boxes = Array.from({ length: 6 }, (_, i) => {
  const b = h('input', { class: 'code-box', inputmode: 'numeric', maxlength: '1', 'aria-label': `Digit ${i + 1}`, autocomplete: i ? 'off' : 'one-time-code' });
  b.addEventListener('input', () => {
    const v = b.value.replace(/\D/g, '');
    if (v.length > 1) { v.split('').slice(0, 6 - i).forEach((d, k) => boxes[i + k].value = d); boxes[Math.min(5, i + v.length - 1)].focus(); }
    else { b.value = v; if (v && i < 5) boxes[i + 1].focus(); }
    if (boxes.every(x => x.value)) $('#step-code').requestSubmit();
  });
  b.addEventListener('keydown', e => { if (e.key === 'Backspace' && !b.value && i > 0) boxes[i - 1].focus(); });
  wrap.append(b); return b;
});
$('#step-code').addEventListener('submit', e => {
  e.preventDefault();
  const entered = boxes.map(b => b.value).join('');
  if (entered !== code) { $('#code-error').textContent = t('auth.wrongCode', 'This code is not correct. Check the code, or resend a new one.'); return; }
  $('#code-error').textContent = '';
  const u = Account.signIn(email);
  if (u.name) go(); else show('step-name');
});

const HEARD = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['tiktok', 'TikTok'], ['youtube', 'YouTube'], ['search', 'A web search'], ['friend', 'A friend or family'], ['shared_design', 'A design someone shared'], ['workshop', 'A class or workshop'], ['other', 'Something else']];
let heard = null;
HEARD.forEach(([id, en]) => $('#heard-opts').append(h('button', { type: 'button', class: 'chip-sm', 'data-id': id, onclick: e => { heard = heard === id ? null : id; $$('.chip-sm').forEach(c => c.classList.toggle('on', c.dataset.id === heard)); } }, t('heard.' + id, en))));
$('#step-name').addEventListener('submit', e => {
  e.preventDefault();
  Account.update({ name: $('#first-name').value.trim(), heardFrom: heard });
  $('#start-designing').textContent = t('auth.opening', 'Opening your canvas…');
  go();
});
