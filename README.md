# Ghurza Studio

A web app for designing Palestinian tatreez (cross-stitch) patterns. It has the same features as tatreez.io, under its own name, look and motif drawings.

## What's inside

| Page | File | What it does |
|---|---|---|
| Home | `index.html` | Hero, animated studio demo, motif strip, 4-step guide, motif library preview, story, team, pricing, FAQ |
| Pricing | `pricing.html` | Free vs Pro plans, compare table, FAQ |
| Sign in | `login.html` | Email → 6-digit code → name and "how did you hear about us" |
| My designs | `dashboard.html` | Design cards, search, sort, rename, copy, trash, OXS import, settings, plan |
| Studio | `studio.html` | The design editor (motifs, tools, colors, layers, reference photo, export) |
| Legal | `privacy.html`, `terms.html` | Plain-language placeholder text |

There is no build step. It is plain HTML, CSS and JavaScript.

## Run it on your computer

Any static web server works, for example:

```
npx serve .
```

Then open the address it prints. (Opening the files by double-clicking does not work, because the browser blocks JavaScript modules from `file://`.)

## Put it online for free (GitHub Pages)

1. On GitHub, open the repo → **Settings** → **Pages**.
2. Under "Branch", pick `main` and the `/ (root)` folder, then **Save**.
3. After a minute your site is at `https://<your-user>.github.io/<repo>/`.

## Sign-in and paywall: on or off

Right now the site is **open access**: no sign-in, and every tool is free for everyone.

The old setup (email sign-in, free plan limits, "Go Pro" paywall) is archived, not deleted. To bring it back:

1. Open `js/config.js`.
2. Find the line `openAccess: true,` near the top.
3. Change `true` to `false` and save.

That's it. Change it back to `true` to remove sign-in again.

## Change the name, prices and team

Edit `js/config.js`. It holds the brand name, support email, Instagram link, prices, free-plan limits and the team list. The pages read from it.

The story text on the home page is in `index.html` (search for `story`). It is placeholder text: replace it with your own story.

## Change or add motifs

Motifs are in `data/motifs.js`. Each motif is a small grid of letters; each letter is a DMC color (see `LETTERS` at the top of the file). Add a new entry to the `HAND` list and it shows up in the library.

## What is "demo only" right now

These apply when `openAccess` is `false`. These parts work fully inside the browser, but are not connected to real services yet:

- **Sign in.** The 6-digit code is shown on screen instead of being emailed. To go live, connect an email-code login service (for example Supabase Auth, Firebase Auth or Clerk) in `js/login.js` and `js/store.js` (`Account`).
- **Saving.** Designs are saved in the browser (IndexedDB) on that one device. To sync across devices, save them to a database in `js/store.js` (`Designs`, `MyMotifs`).
- **Payments.** "Go Pro" opens a demo checkout that turns Pro on right away. To take real money, send the button to a Stripe Checkout link in `upgradeDialog` in `js/ui.js`.
- **Share and Community** say "Soon", like on the original site.

## Languages

English text lives in the HTML and code. Arabic text lives in `js/ar.js`. The ع / EN button switches language and flips the page right-to-left.

## Third-party code

- `vendor/jspdf.umd.min.js` — jsPDF (MIT license), for PDF export
- `vendor/qrcode.js` — qrcode-generator (MIT license), for the QR code on share images
- DMC color names and numbers in `data/dmc.js` are standard thread color references
