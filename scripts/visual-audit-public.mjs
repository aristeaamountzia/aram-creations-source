#!/usr/bin/env node
/**
 * Reusable LOCAL visual audit for the ARAM public site (Shop + Portfolio, EL/EN).
 * Excludes Back Office. Never places orders / writes data:
 *  - serves the local `dist/` build (run `npx vite build` first), or AUDIT_BASE_URL
 *  - read-only public catalog/portfolio/reviews JSON is fetched ONCE from the
 *    production public endpoints (AUDIT_PROD_API) and replayed to every page,
 *    so the local build shows the real catalog without a local API server
 *  - every non-GET /api/* request (shop-metrics, orders, checkout, ...) is
 *    blocked in-browser and logged; nothing is sent
 *  - Firestore settings/reviews docs are read by the app itself (1 doc each)
 *
 * Usage:
 *   npx vite build
 *   AUDIT_OUT=/path/to/before node scripts/visual-audit-public.mjs
 * Env: AUDIT_OUT (default ./visual-audit-out), AUDIT_ONLY (regex over
 *      "section-locale-WxH", e.g. "shop-el-390x844"), CHROME_PATH,
 *      AUDIT_BASE_URL (skip local dist server), AUDIT_PROD_API.
 * Output: <AUDIT_OUT>/*.png + report.json + report.md
 */
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = process.env.AUDIT_OUT || path.join(root, 'visual-audit-out');
const ONLY = process.env.AUDIT_ONLY ? new RegExp(process.env.AUDIT_ONLY) : null;
const PROD = (process.env.AUDIT_PROD_API || 'https://aramcreationsofficial.netlify.app').replace(/\/$/, '');
const VIEWPORTS = [
  [1920, 1080], [1366, 768], [768, 1024], [1024, 768], [390, 844], [360, 800],
];
const PAGES = [
  { section: 'shop', locale: 'el', url: '/' },
  { section: 'shop', locale: 'en', url: '/en/' },
  { section: 'portfolio', locale: 'el', url: '/portfolio/' },
  { section: 'portfolio', locale: 'en', url: '/en/portfolio/' },
];
fs.mkdirSync(OUT, { recursive: true });

// Note: /opt/meta-chromium/chrome on Hatch VMs refuses standalone launch
// ("Hatch WebGL domain policy is required"); use Playwright's chromium:
//   npx playwright-core install chromium-headless-shell
const pwCache = path.join(process.env.HOME || '', '.cache/ms-playwright');
const pwChromes = fs.existsSync(pwCache) ? fs.readdirSync(pwCache).sort().reverse()
  .flatMap(d => [path.join(pwCache, d, 'chrome-headless-shell-linux64/chrome-headless-shell'),
    path.join(pwCache, d, 'chrome-linux/chrome')]) : [];
const chromePath = [process.env.CHROME_PATH, ...pwChromes,
  '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable', '/opt/meta-chromium/chrome'].find(p => p && fs.existsSync(p));
if (!chromePath) { console.error('No Chromium found; set CHROME_PATH'); process.exit(2); }

// --- read-only production public JSON, fetched once -------------------------
const apiCache = {};
for (const name of ['public-catalog', 'public-portfolio', 'vinted-reviews']) {
  try {
    const r = await fetch(`${PROD}/api/${name}`);
    const body = await r.text();
    let count = null;
    try { const j = JSON.parse(body); count = Array.isArray(j) ? j.length : (j.reviews?.length ?? null); } catch {}
    apiCache[name] = { status: r.status, body, count };
    console.log(`api ${name}: HTTP ${r.status}, items=${count}, bytes=${body.length}`);
  } catch (e) { apiCache[name] = { status: 0, body: '', count: null, error: String(e) }; console.log(`api ${name}: FAILED ${e}`); }
}

// --- local static server for dist/ ------------------------------------------
let base = process.env.AUDIT_BASE_URL;
let server = null;
if (!base) {
  const dist = path.join(root, 'dist');
  if (!fs.existsSync(path.join(dist, 'index.html'))) { console.error('dist/ missing; run: npx vite build'); process.exit(2); }
  const app = express();
  app.use(express.static(dist, { index: false }));
  app.get('*', (req, res) => {
    const p = req.path;
    const file = p.startsWith('/en/portfolio') ? 'en/portfolio/index.html'
      : p.startsWith('/en') ? 'en/index.html'
      : p.startsWith('/portfolio') ? 'portfolio/index.html' : 'index.html';
    res.sendFile(path.join(dist, file));
  });
  server = app.listen(0, '127.0.0.1');
  await new Promise(r => server.on('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
}
console.log('base', base, 'out', OUT, 'chrome', chromePath);

// --- in-page measurements ----------------------------------------------------
const measure = () => {
  const vw = innerWidth, vh = innerHeight;
  const vis = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const rect = el => { if (!el) return null; const r = el.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
  const label = el => (el.getAttribute('aria-label') || el.innerText || el.alt || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 60);
  // horizontal overflow offenders
  const offenders = [];
  for (const el of document.querySelectorAll('body *')) {
    if (!vis(el)) continue; const r = el.getBoundingClientRect();
    if (r.right > vw + 1 || r.left < -1) offenders.push({ el: el.tagName.toLowerCase() + '.' + String(el.className).split(' ')[0],
      text: label(el), left: Math.round(r.left), right: Math.round(r.right) });
    if (offenders.length >= 12) break;
  }
  const header = document.querySelector('header');
  const brand = document.querySelector('#header-brand');
  const nav = document.querySelector('header nav');
  const actions = [...document.querySelectorAll('header a, header button')].filter(vis)
    .map(el => ({ label: label(el), ...rect(el) }));
  const overlap = (a, b) => a && b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  // touch targets: visible interactive elements currently in viewport
  const smallTargets = [];
  for (const el of document.querySelectorAll('a,button,input,select,[role="button"]')) {
    if (!vis(el)) continue; const r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh) continue;
    if (r.width < 44 || r.height < 44) smallTargets.push({ label: label(el), w: Math.round(r.width), h: Math.round(r.height) });
  }
  // small text + contrast (solid backgrounds only; text over imagery skipped)
  const parse = c => { const m = c.match(/[\d.]+/g); return m ? m.map(Number) : null; };
  const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const smallText = [], lowContrast = [], seen = new Set();
  for (const el of document.querySelectorAll('body *')) {
    const text = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (!text || !vis(el)) continue;
    const s = getComputedStyle(el), size = parseFloat(s.fontSize);
    const t = el.innerText.trim().replace(/\s+/g, ' ').slice(0, 50);
    if (size < 12 && smallText.length < 15) smallText.push({ text: t, px: size });
    let bg = null, node = el;
    while (node && node !== document.body) { const c = parse(getComputedStyle(node).backgroundColor);
      if (c && (c[3] === undefined || c[3] > 0.9)) { bg = c; break; } node = node.parentElement; }
    const fg = parse(s.color);
    if (!bg || !fg) continue;
    const [l1, l2] = [lum(fg), lum(bg)].sort((a, b) => b - a);
    const ratio = (l1 + 0.05) / (l2 + 0.05);
    const large = size >= 24 || (size >= 18.66 && parseInt(s.fontWeight) >= 700);
    const key = t + s.color + bg.join();
    if (ratio < (large ? 3 : 4.5) && !seen.has(key)) { seen.add(key);
      lowContrast.push({ text: t, px: size, ratio: +ratio.toFixed(2), color: s.color, bg: `rgb(${bg.slice(0, 3).join(',')})` }); }
  }
  lowContrast.sort((a, b) => a.ratio - b.ratio);
  const canvases = [...document.querySelectorAll('canvas')].map(c => ({ ...rect(c),
    backing: `${c.width}x${c.height}`, cls: String(c.className).slice(0, 60) }));
  let webgl = null;
  try { const gl = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    webgl = gl ? { version: gl.getParameter(gl.VERSION), renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'masked' } : null;
  } catch (e) { webgl = { error: String(e) }; }
  const brokenImgs = [...document.images].filter(i => i.complete && i.naturalWidth === 0 && vis(i))
    .slice(0, 10).map(i => i.currentSrc || i.src);
  return {
    viewport: `${vw}x${vh}`, scrollW: document.documentElement.scrollWidth,
    hOverflow: document.documentElement.scrollWidth > vw + 1, offenders,
    header: rect(header), brand: { ...rect(brand), text: brand?.innerText?.trim().replace(/\s+/g, ' ') },
    nav: rect(nav), headerActions: actions,
    brandNavOverlap: overlap(rect(brand), rect(nav)),
    h1: document.querySelector('h1')?.innerText?.trim().replace(/\s+/g, ' ').slice(0, 120),
    circles: document.querySelectorAll('.collection-circle').length,
    cards: document.querySelectorAll('.studio-product-grid > *, .portfolio-art-grid > *').length,
    canvases, webgl, brokenImgs,
    scene: (() => { const f = document.querySelector('.public-scene-stage iframe');
      const st = document.querySelector('.public-scene-stage');
      return { iframeReady: f?.dataset.ready ?? null, stage: rect(st),
        toggle: rect(document.querySelector('.public-scene-toggle')),
        stillHidden: document.querySelector('.public-scene-still')?.hidden ?? null }; })(),
    smallTargets: smallTargets.slice(0, 20), smallTargetCount: smallTargets.length,
    smallText, lowContrast: lowContrast.slice(0, 15),
    fonts: [...new Set([...document.querySelectorAll('h1,h2,body,button')].map(e => getComputedStyle(e).fontFamily))],
    docHeight: document.documentElement.scrollHeight,
  };
};

// NOTE: do not pass --use-gl=angle/--use-angle=swiftshader here: on this VM it
// made hero screenshots ~7x slower (36s vs 5s at 1366x768, measured 2026-12-31).
const browser = await chromium.launch({ executablePath: chromePath, headless: true,
  args: ['--no-sandbox'] });
// External GETs (product photos, fonts) are replayed through Node fetch with a
// shared cache: the sandbox browser cannot tunnel through the egress proxy
// (ERR_TUNNEL_CONNECTION_FAILED), while Node can. Firestore is aborted: the
// app falls back to build-baked/default settings and the replayed reviews API,
// and no Firestore reads are billed. Settings-dependent hero text/appearance
// may therefore differ from production; catalog/portfolio/reviews are live.
const replayCache = new Map();
async function installRoutes(page, combo) {
  await page.route('**/*', async route => {
    const req = route.request(), url = req.url();
    if (url.startsWith(base)) {
      const name = new URL(url).pathname.replace('/api/', '');
      if (url.includes('/api/')) {
        if (req.method() === 'GET' && apiCache[name]?.status === 200)
          return route.fulfill({ status: 200, contentType: 'application/json', body: apiCache[name].body });
        combo?.blockedWrites.push(`${req.method()} /api/${name}`);
        return route.fulfill({ status: req.method() === 'GET' ? 404 : 204, contentType: 'application/json', body: '{}' });
      }
      return route.continue();
    }
    if (url.includes('firestore.googleapis.com') || url.includes('www.google.com')) return route.abort();
    if (req.method() !== 'GET') { combo?.blockedWrites.push(`${req.method()} ${new URL(url).host}`); return route.abort(); }
    if (!replayCache.has(url)) {
      try { const r = await fetch(url);
        replayCache.set(url, { status: r.status, ct: r.headers.get('content-type') || 'application/octet-stream',
          body: Buffer.from(await r.arrayBuffer()) });
      } catch { replayCache.set(url, null); }
    }
    const c = replayCache.get(url);
    return c ? route.fulfill({ status: c.status, contentType: c.ct, body: c.body }) : route.abort();
  });
}
const report = { when: new Date().toISOString(), base, chrome: chromePath,
  api: Object.fromEntries(Object.entries(apiCache).map(([k, v]) => [k, { status: v.status, count: v.count }])),
  combos: [] };
const sleep = ms => new Promise(r => setTimeout(r, ms));

for (const [w, h] of VIEWPORTS) for (const pg of PAGES) {
  const id = `${pg.section}-${pg.locale}-${w}x${h}`;
  if (ONLY && !ONLY.test(id)) continue;
  const combo = { id, url: pg.url, shots: [], console: [], pageErrors: [], failed: [], blockedWrites: [], states: {} };
  report.combos.push(combo);
  const ctx = await browser.newContext({ viewport: { width: w, height: h },
    isMobile: w < 500, hasTouch: w < 1024, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('console', m => { if (['error', 'warning'].includes(m.type()))
    combo.console.push({ type: m.type(), text: m.text().slice(0, 300) }); });
  page.on('pageerror', e => combo.pageErrors.push(String(e).slice(0, 300)));
  page.on('requestfailed', r => combo.failed.push(`${r.method()} ${r.url().slice(0, 160)} ${r.failure()?.errorText}`));
  await installRoutes(page, combo);
  const shot = async state => {
    const file = `${id}-${state}.png`;
    await page.screenshot({ path: path.join(OUT, file), timeout: 60000 });
    combo.shots.push(file); console.log('shot', file);
  };
  const scrollTo = async sel => {
    const ok = await page.evaluate(s => { const el = document.querySelector(s);
      if (!el) return false; el.scrollIntoView({ block: 'start', behavior: 'instant' }); window.scrollBy(0, -70); return true; }, sel);
    await sleep(1500); return ok;
  };
  try {
    await page.goto(base + pg.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector(pg.section === 'shop' ? '.studio-product-grid > *' : '.portfolio-art-grid > *',
      { timeout: 20000 }).catch(() => combo.states.catalogWait = 'timeout/no cards');
    await sleep(3000); // hero / WebGL settle
    await page.evaluate(() => scrollTo(0, 0)); await sleep(400);
    combo.measureHero = await page.evaluate(measure);
    await shot('hero');
    // keyboard focus evidence (first Tab stop)
    await page.keyboard.press('Tab'); await sleep(250);
    combo.focus = await page.evaluate(() => { const el = document.activeElement, s = getComputedStyle(el);
      return { tag: el.tagName, label: (el.getAttribute('aria-label') || el.innerText || '').trim().slice(0, 60),
        outline: `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`, shadow: s.boxShadow }; });
    await page.evaluate(() => document.activeElement?.blur());
    // Close the 3D scene (a real user state) so later states render fast under
    // software WebGL; hero evidence above is with the scene open and ready.
    combo.states.sceneClosedAfterHero = await page.evaluate(() => {
      const t = document.querySelector('.public-scene-toggle');
      if (t?.getAttribute('aria-expanded') === 'true') { t.click(); return true; } return false;
    });
    await sleep(600);

    if (await scrollTo('.collection-circles')) { combo.measureCircles = await page.evaluate(measure); await shot('circles'); }
    const catalogSel = pg.section === 'shop' ? '#shop-catalog' : '#portfolio-catalog';
    if (await scrollTo(catalogSel)) { combo.measureCatalog = await page.evaluate(measure); await shot('catalog'); }
    // filters panel
    const toggle = page.locator('.public-filter-toggle').first();
    if (await toggle.count() && await toggle.isVisible().catch(() => false)) {
      await toggle.scrollIntoViewIfNeeded(); await toggle.click(); await sleep(700);
      combo.measureFilters = await page.evaluate(measure); await shot('filters-open');
      await page.keyboard.press('Escape'); await sleep(400);
      combo.states.filtersEscClosed = await page.evaluate(() =>
        !document.querySelector('.public-filter-fields'));
      const close = page.locator('.public-filter-done, .public-filter-fields button[aria-label]').first();
      if (await page.locator('.public-filter-fields').count() && await close.count()) { await close.click().catch(() => {}); await sleep(400); }
    }
    // detail: first card's main open control
    const card = page.locator(pg.section === 'shop'
      ? '.studio-product-grid > *' : '.portfolio-art-grid > *').first();
    if (await card.count()) {
      await card.scrollIntoViewIfNeeded(); await sleep(600);
      // click the media area, not favourite/bag buttons inside the card
      await card.click({ position: { x: 50, y: 60 }, timeout: 5000 })
        .catch(e => combo.states.detailClick = String(e).slice(0, 160));
      await sleep(1500);
      combo.states.detailDialogOpen = await page.evaluate(() =>
        !!document.querySelector('[role="dialog"], .detail-view, [class*="detail"]'));
      combo.states.detailUrl = page.url();
      combo.measureDetail = await page.evaluate(measure); await shot('detail');
      // add to bag (local only; metrics/orders blocked) on shop, subset viewports
      if (pg.section === 'shop' && (w === 1920 || w === 390) && pg.locale === 'el') {
        const add = page.locator('[role="dialog"] button, .detail-view button').filter({ hasText: /καλάθι|bag/i }).last();
        if (await add.count()) {
          await add.evaluate(el => el.click()).catch(() => {});
          await sleep(900); await shot('detail-added');
        }
      }
      await page.keyboard.press('Escape'); await sleep(600);
    }
    // cart (empty, or with item where added above)
    if (pg.section === 'shop') {
      await page.evaluate(() => scrollTo(0, 0)); await sleep(400);
      const cartBtn = page.locator('header button').last();
      await cartBtn.click({ timeout: 5000 }).catch(e => combo.states.cartClick = String(e).slice(0, 160));
      await sleep(1000); combo.measureCart = await page.evaluate(measure); await shot('cart');
      await page.keyboard.press('Escape'); await sleep(500);
    }
    // reviews (shop) / footer / legal
    if (pg.section === 'shop') {
      // Approaching reviews expands the catalog grid above it (showAll), which
      // pushes the section far down; re-scroll until it is actually in view.
      for (let i = 0; i < 8; i++) {
        if (!await scrollTo('#customer-reviews')) break;
        const inView = await page.evaluate(() => {
          const r = document.querySelector('#customer-reviews')?.getBoundingClientRect();
          return r && r.top < innerHeight && r.bottom > 0; });
        if (inView) break;
      }
      await sleep(1200); combo.measureReviews = await page.evaluate(measure); await shot('reviews');
    }
    if (await scrollTo('footer.studio-footer')) { combo.measureFooter = await page.evaluate(measure); await shot('footer'); }
    const terms = page.locator('footer a[href="#terms"]').first();
    if (await terms.count()) {
      await terms.scrollIntoViewIfNeeded(); await terms.click(); await sleep(1000);
      combo.measureLegal = await page.evaluate(measure); await shot('legal-terms');
      await page.keyboard.press('Escape'); await sleep(400);
    }
  } catch (e) { combo.error = String(e).slice(0, 400); console.log('ERROR', id, combo.error); }
  const norm = t => t.replace(/^\[[^\]]+\]\s*/, '').replace(/stream 0x[0-9a-f]+/, 'stream …').slice(0, 200);
  combo.console = [...new Map(combo.console.map(c => [c.type + norm(c.text),
    { type: c.type, text: norm(c.text) }])).values()];
  combo.failed = [...new Set(combo.failed.map(f => f.replace(/\?[^ ]*/, '?…')))];
  combo.blockedWrites = [...new Set(combo.blockedWrites)];
  await ctx.close();
}

// reduced-motion hero evidence (EL, mobile + desktop, both sections)
for (const pg of PAGES.filter(p => p.locale === 'el')) for (const [w, h] of [[1920, 1080], [390, 844]]) {
  const id = `${pg.section}-el-${w}x${h}-reduced-motion`;
  if (ONLY && !ONLY.test(id)) continue;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await installRoutes(page, null);
  await page.goto(base + pg.url, { waitUntil: 'domcontentloaded' }).catch(() => {});
  await sleep(3000);
  await page.screenshot({ path: path.join(OUT, `${id}-hero.png`), timeout: 60000 });
  report.combos.push({ id, shots: [`${id}-hero.png`], measureHero: await page.evaluate(measure).catch(() => null) });
  console.log('shot', `${id}-hero.png`);
  await ctx.close();
}

await browser.close(); server?.close();
if (process.env.AUDIT_MERGE && fs.existsSync(path.join(OUT, 'report.json'))) {
  const prev = JSON.parse(fs.readFileSync(path.join(OUT, 'report.json'), 'utf8'));
  const byId = new Map(prev.combos.map(c => [c.id, c]));
  for (const c of report.combos) byId.set(c.id, c);
  report.combos = [...byId.values()];
}
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
const lines = [`# Visual audit (local build) ${report.when}`, `base=${base} chrome=${chromePath}`,
  `api=${JSON.stringify(report.api)}`, ''];
for (const c of report.combos) {
  const m = c.measureHero || {};
  lines.push(`## ${c.id}`, `shots: ${(c.shots || []).join(', ')}`,
    `header h=${m.header?.h} brand=${JSON.stringify(m.brand)} nav=${JSON.stringify(m.nav)} overlap=${m.brandNavOverlap}`,
    `hOverflow=${m.hOverflow} scrollW=${m.scrollW} circles=${m.circles} cards=${m.cards} canvases=${JSON.stringify(m.canvases)}`,
    `webgl=${JSON.stringify(m.webgl)} focus=${JSON.stringify(c.focus)}`,
    `console=${JSON.stringify(c.console || [])} pageErrors=${JSON.stringify(c.pageErrors || [])}`,
    `failed=${JSON.stringify(c.failed || [])} blockedWrites=${JSON.stringify(c.blockedWrites || [])}`,
    `smallTargets(hero)=${m.smallTargetCount} ${JSON.stringify((m.smallTargets || []).slice(0, 8))}`,
    `smallText=${JSON.stringify(m.smallText || [])}`,
    `lowContrast=${JSON.stringify(m.lowContrast || [])}`,
    `offenders=${JSON.stringify(m.offenders || [])} brokenImgs=${JSON.stringify(m.brokenImgs || [])}`,
    c.error ? `ERROR ${c.error}` : '', '');
}
fs.writeFileSync(path.join(OUT, 'report.md'), lines.join('\n'));
console.log(`DONE combos=${report.combos.length} shots=${report.combos.reduce((n, c) => n + (c.shots?.length || 0), 0)}`);
