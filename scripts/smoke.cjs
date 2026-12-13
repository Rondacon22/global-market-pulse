/**
 * Browser checks that run before every deploy (and locally: npm run test:browser).
 * Opens the built site in Chromium at computer and phone sizes and fails if a
 * page crashes, a main feature stops working, or a page is wider than a phone.
 *
 * Usage: node scripts/smoke.cjs [baseUrl]   (default: starts `vite preview` on dist/)
 */
const { spawn } = require('node:child_process');
const { chromium, devices } = require('playwright');

const PORT = 4199;
const PAGES = ['/', '/features/', '/use-cases/', '/insights/', '/about/', '/help/', '/contact/', '/privacy/', '/terms/', '/inbox/'];
const TABS = ['Live map', 'Weather', 'Routes', 'Sectors & trends', 'Demographics', 'Compare', 'Alerts'];
// The alert server may be unreachable from the test machine; the site falls back to local mode.
const NOISE = /Failed to load resource|net::ERR|CORS|Access-Control|open-meteo|fetch|sync\]|falling back/i;
const SKIP_INTRO = () => localStorage.setItem('gmp.onboarding.v1', JSON.stringify({ welcome: 'done', tour: 'done', checklistHidden: true, siteWelcome: 'done' }));

let failures = 0;
const ok = (cond, label) => { console.log(`${cond ? '  ✓' : '  ✗'} ${label}`); if (!cond) failures += 1; };

async function waitFor(url, ms = 30000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { if ((await fetch(url)).ok) return; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Server did not start: ${url}`);
}

async function run(base) {
  const browser = await chromium.launch();
  for (const [size, opts] of [['computer', { viewport: { width: 1366, height: 900 } }], ['phone', devices['iPhone 13']]]) {
    console.log(`\n${size}`);
    const ctx = await browser.newContext(opts);
    const errors = [];
    const watch = (p) => {
      p.on('pageerror', (e) => errors.push(e.message));
      p.on('console', (m) => { if (m.type() === 'error' && !NOISE.test(m.text())) errors.push(m.text()); });
    };
    const page = await ctx.newPage();
    watch(page);
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

    // Website: first visit shows the "New here?" card and the tour works.
    await page.goto(`${base}/?onboarding=reset`);
    const card = page.getByRole('region', { name: 'New here?' });
    await card.waitFor({ timeout: 8000 }).catch(() => {});
    ok(await card.isVisible(), 'website welcome card appears');
    if (await card.isVisible()) {
      await card.getByRole('button', { name: 'Show me around' }).click();
      let steps = 0;
      for (; steps < 10; steps += 1) {
        const next = page.locator('[aria-labelledby=tour-title]').getByRole('button', { name: /^(Next|Finish)$/ });
        if (!(await next.waitFor({ timeout: 6000 }).then(() => true).catch(() => false))) break;
        const label = await next.innerText();
        await next.click();
        if (label === 'Finish') { steps += 1; break; }
      }
      ok(steps >= 3, `website tour runs (${steps} steps)`);
    }
    await ctx.addInitScript(SKIP_INTRO);

    for (const path of PAGES) {
      const res = await page.goto(`${base}${path}`);
      await page.waitForTimeout(400);
      const h1 = await page.locator('h1').count();
      ok(res.ok() && h1 > 0, `${path} opens`);
      ok((await wide()) <= 0, `${path} fits the screen`);
    }

    // Contact form: empty submit shows helpful errors and doesn't crash.
    await page.goto(`${base}/contact/`);
    await page.getByRole('button', { name: 'Send message' }).click();
    ok(await page.getByText('Please enter your name.').isVisible().catch(() => false), 'contact form explains missing fields');

    // Dashboard: every tab opens.
    await page.goto(`${base}/app/`);
    const tabLink = (t) => page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: new RegExp(`^${t}`) });
    await tabLink('Live map').waitFor({ timeout: 30000 });
    for (const t of TABS) {
      await tabLink(t).click();
      await page.waitForTimeout(700);
      ok((await page.locator('#main [role=alert]').count()) === 0, `dashboard tab “${t}” opens`);
    }
    ok((await wide()) <= 0, 'dashboard fits the screen');

    await tabLink('Weather').click();
    for (const s of ['Commodities', 'Weather vs market', '7-day forecast', 'Events']) {
      await page.getByRole('navigation', { name: 'Weather sections' }).getByRole('tab', { name: s }).click();
    }
    ok((await page.locator('article').count()) >= 0 && errors.length === 0, 'weather sections switch');

    await tabLink('Routes').click();
    for (const s of ['Side-by-side table', 'Places to avoid', 'Route options']) {
      await page.getByRole('navigation', { name: 'Route sections' }).getByRole('tab', { name: s }).click();
    }
    ok(errors.length === 0, 'route sections switch');

    await page.getByRole('button', { name: 'Hide summary' }).click();
    ok(await page.getByRole('button', { name: 'Show summary' }).isVisible(), 'summary strip hides');
    await page.getByRole('button', { name: 'Show summary' }).click();

    ok(errors.length === 0, `no errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
    await ctx.close();
  }
  await browser.close();
}

(async () => {
  let server = null;
  let base = process.argv[2];
  if (!base) {
    server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
    base = `http://localhost:${PORT}`;
    await waitFor(`${base}/`);
  }
  base = base.replace(/\/$/, '');
  try {
    await run(base);
  } catch (e) {
    console.error(e);
    failures += 1;
  } finally {
    if (server) process.kill(-server.pid);
  }
  console.log(failures ? `\n${failures} check(s) failed.` : '\nAll browser checks passed.');
  process.exit(failures ? 1 : 0);
})();
