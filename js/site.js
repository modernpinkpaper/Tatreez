// Header, footer, pricing cards and FAQ shared by the public pages.
import { CONFIG } from './config.js';
import { t, apply } from './i18n.js';
import { logoHTML, langToggle, $, $$ } from './ui.js';
import { Account } from './store.js';

export function startHref() { return CONFIG.openAccess || Account.user() ? 'dashboard.html' : 'login.html'; }

export function renderHeader() {
  const el = $('#site-header');
  if (!el) return;
  const open = CONFIG.openAccess;
  const signedIn = open || !!Account.user();
  el.className = 'site-header';
  el.innerHTML = `
  <div class="wrap header-row">
    <a href="index.html" class="logo-link" aria-label="${CONFIG.brandFull}">${logoHTML()}</a>
    <nav class="main-nav" aria-label="Main">
      <a href="index.html#how" data-i18n="nav.how">How it works</a>
      <a href="index.html#motifs" data-i18n="nav.motifs">Motifs</a>
      ${open ? '' : '<a href="pricing.html" data-i18n="nav.pricing">Pricing</a>'}
      <a href="index.html#story" data-i18n="nav.story">Our story</a>
    </nav>
    <div class="header-actions">
      <button class="lang-chip" id="lang-chip" type="button"></button>
      ${signedIn ? `<a class="nav-login" href="dashboard.html" data-i18n="nav.myDesigns">My designs</a>`
                 : `<a class="nav-login" href="login.html" data-i18n="nav.login">Log in</a>`}
      <a class="btn btn-primary" href="${startHref()}" data-i18n="cta.start">Start designing free</a>
      <button class="icon-btn nav-burger" id="nav-burger" aria-label="Menu" aria-expanded="false">☰</button>
    </div>
  </div>`;
  langToggle($('#lang-chip', el));
  $('#nav-burger', el).addEventListener('click', e => {
    const open = el.classList.toggle('nav-open');
    e.currentTarget.setAttribute('aria-expanded', open);
  });
  $$('.main-nav a', el).forEach(a => a.addEventListener('click', () => el.classList.remove('nav-open')));
}

export function renderFooter() {
  const el = $('#site-footer');
  if (!el) return;
  el.className = 'site-footer';
  el.innerHTML = `
  <div class="wrap footer-row">
    <a href="index.html" class="logo-link">${logoHTML()}</a>
    <span class="muted" data-i18n="footer.motifs">Motifs drawn in the traditional style</span>
    <span><a href="${CONFIG.instagram}" target="_blank" rel="noopener">Instagram</a>
      <span class="muted"> · <span data-i18n="footer.support">Customer support:</span></span>
      <a href="mailto:${CONFIG.supportEmail}">${CONFIG.supportEmail}</a></span>
    <span class="footer-legal"><a href="privacy.html" data-i18n="footer.privacy">Privacy Policy</a>
      <a href="terms.html" data-i18n="footer.terms">Terms of Service</a>
      <span class="muted">© ${new Date().getFullYear()} ${CONFIG.brandFull}</span></span>
  </div>`;
}

export function renderPricing(root) {
  if (!root) return;
  let interval = 'yearly';
  const save = Math.round((1 - CONFIG.prices.yearly / (CONFIG.prices.monthly * 12)) * 100);
  const draw = () => {
    const pro = interval === 'yearly'
      ? { price: `$${CONFIG.prices.yearly}`, per: t('pr.perYear', '/year'), note: t('pr.yearNote', m => `Just ${m} a month, billed yearly`, `$${(CONFIG.prices.yearly / 12).toFixed(2)}`) }
      : { price: `$${CONFIG.prices.monthly}`, per: t('pr.perMonth', '/month'), note: t('pr.monthNote', 'Billed monthly. Cancel any time.') };
    root.innerHTML = `
    <div class="interval-toggle" role="radiogroup" aria-label="Billing">
      <button role="radio" aria-checked="${interval === 'monthly'}" data-int="monthly" class="${interval === 'monthly' ? 'on' : ''}">${t('pr.monthly', 'Monthly')}</button>
      <button role="radio" aria-checked="${interval === 'yearly'}" data-int="yearly" class="${interval === 'yearly' ? 'on' : ''}">${t('pr.annual', 'Annual')} <span class="save-chip">${t('pr.save', s => `Save ${s}%`, save)}</span></button>
    </div>
    <div class="price-cards">
      <div class="price-card">
        <div class="plan-name">${t('pr.free', 'Free')}</div>
        <div class="plan-price">$0</div>
        <div class="muted plan-note">${t('pr.freeForever', 'Free forever')}</div>
        <ul class="checks">
          <li>${t('pr.f.motifs', 'The full motif library')}</li>
          <li>${t('pr.f.dmc', 'Full DMC thread catalog')}</li>
          <li>${t('pr.f.canvas', '8 × 8 inch canvas (112 × 112 stitches)')}</li>
          <li>${t('pr.f.saved', n => `${n} saved designs`, CONFIG.free.maxDesigns)}</li>
          <li>${t('pr.f.images', 'Unlimited image exports')}</li>
        </ul>
        <a class="btn btn-outline btn-block" href="${startHref()}">${t('cta.start', 'Start designing free')}</a>
      </div>
      <div class="price-card pro">
        <span class="best-value">${t('pr.best', 'Best value')}</span>
        <div class="plan-name">Pro</div>
        <div class="plan-price">${pro.price}<span class="per">${pro.per}</span></div>
        <div class="muted plan-note">${pro.note}</div>
        <div class="small muted plus">${t('pr.plus', 'Everything in Free, plus:')}</div>
        <ul class="checks pro-checks">
          <li>${t('pr.p.unlimited', 'Unlimited designs')}</li>
          <li>${t('pr.p.canvas', 'Any canvas size, any stitch count')}</li>
          <li>${t('pr.p.pdf', 'PDF chart and OXS export')}</li>
          <li>${t('pr.p.thread', 'Thread list export')}</li>
          <li>${t('pr.p.import', 'OXS import')}</li>
          <li>${t('pr.p.photo', 'Stitch over your own photo')}</li>
        </ul>
        <a class="btn btn-primary btn-block" href="${Account.user() ? 'dashboard.html?upgrade=1' : 'login.html?next=' + encodeURIComponent('dashboard.html?upgrade=1')}">${t('pr.goPro', 'Go Pro')}</a>
      </div>
    </div>`;
    $$('[data-int]', root).forEach(b => b.addEventListener('click', () => { interval = b.dataset.int; draw(); }));
  };
  draw();
  window.addEventListener('localechange', draw);
}

export function faqItems() {
  if (CONFIG.openAccess) return [
    [t('faq.q1open', 'Is it free to use?'), t('faq.a1open', 'Yes. Every tool is free: the whole motif library, any canvas size, unlimited designs, a reference photo behind the grid, and PNG, PDF, OXS and thread list exports. No sign-up needed.')],
    [t('faq.q6open', 'Where are my designs saved?'), t('faq.a6open', 'In your browser, on this device. Use Settings → Download backup to keep a copy or move your designs to another computer.')],
    ...faqItemsArchived().slice(2),
  ];
  return faqItemsArchived();
}
function faqItemsArchived() {
  return [
    [t('faq.q1', 'Is it free to use?'), t('faq.a1', `Yes. The free plan includes the whole motif library, the full DMC thread catalog, an 8 × 8 inch canvas (112 × 112 stitches), ${CONFIG.free.maxDesigns} saved designs, and unlimited image exports. Free image exports come as a share card with your design. With Pro you can also export the full size image. No credit card required.`)],
    [t('faq.q2', 'What’s included in Pro?'), t('faq.a2', `Pro adds unlimited designs, any canvas size and any stitch count, PDF chart and OXS exports, a thread list export, OXS import, a reference photo behind the grid, and PNG exports with grid lines or in stitched view. It’s $${CONFIG.prices.monthly} a month or $${CONFIG.prices.yearly} a year.`)],
    [t('faq.q3', 'Where do the motifs come from?'), t('faq.a3', 'Every motif in the library was drawn in the traditional style of Palestinian tatreez and is tagged by theme, and by place where a motif is closely linked to one. You can also save your own motifs.')],
    [t('faq.q4', 'How do I turn my design into something I can stitch?'), t('faq.a4', 'Export your design as a PNG, or on Pro as a PDF stitch chart with a thread list, or as an OXS file you can open in cross-stitch apps that support the format.')],
    [t('faq.q5', 'Do I need to install anything?'), t('faq.a5', 'No. It runs in your browser, so you can start designing right away on your computer.')],
  ];
}
export function renderFaq(root) {
  if (!root) return;
  const draw = () => {
    root.innerHTML = '';
    faqItems().forEach(([q, a], i) => {
      const item = document.createElement('div');
      item.className = 'faq-item' + (i === 0 ? ' open' : '');
      item.innerHTML = `<button class="faq-q" aria-expanded="${i === 0}"><span>${q}</span><span class="faq-icon" aria-hidden="true"></span></button><div class="faq-a"><p>${a}</p></div>`;
      item.querySelector('.faq-q').addEventListener('click', e => {
        const open = item.classList.toggle('open');
        e.currentTarget.setAttribute('aria-expanded', open);
      });
      root.append(item);
    });
  };
  draw();
  window.addEventListener('localechange', draw);
}

export function initSite() {
  // With open access there are no plans, so the pricing page sends people home.
  if (CONFIG.openAccess && /pricing\.html$/.test(location.pathname)) { location.replace('index.html'); return; }
  renderHeader();
  renderFooter();
  apply(document);
  window.addEventListener('localechange', () => { renderHeader(); renderFooter(); apply(document); });
}
