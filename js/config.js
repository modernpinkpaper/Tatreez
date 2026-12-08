// ============================================================
//  SITE SETTINGS — change your brand, prices and limits here.
// ============================================================
export const CONFIG = {
  // ---------- OPEN ACCESS SWITCH ----------
  // true  = no sign-in, no paywall. Everyone gets every tool, free. (current setting)
  // false = brings back the archived setup: email sign-in, free plan limits
  //         (2 designs, 112 x 112 canvas) and the "Go Pro" paywall.
  openAccess: true,

  brand: 'ghurza',            // shown as "ghurza·studio" in the logo
  brandSuffix: 'studio',
  brandFull: 'Ghurza Studio',
  supportEmail: 'hello@example.com',
  instagram: 'https://instagram.com/',

  prices: { monthly: 9.99, yearly: 99 },   // US dollars
  trialDays: 7,

  free: {
    maxDesigns: 2,           // each new design uses one slot, even if deleted later
    canvas: 112,             // free canvas is 112 x 112 stitches (8 x 8 in on 14-count)
  },
  pro: { maxCanvas: 500 },
  minCanvas: 10,

  // People shown in "Meet the team" on the home page. Edit or add your own.
  team: [
    { name: 'Your Name', ar: 'اسمك', role: 'Founder', motif: 'cypress',
      basedIn: 'Your city', roots: 'Your family village',
      quote: 'Write a sentence here about why tatreez matters to you.' },
  ],
  advisors: [],
};
