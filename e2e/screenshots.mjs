/**
 * StayDirect v9 — preliminary screenshot capture (not the final assessment set).
 *
 *   cd e2e && node screenshots.mjs
 *
 * Starts the built app against an isolated seeded database and writes PNGs into
 * docs/screenshots-v9/. Requires client/dist (run `npm run build` first) and a Chromium
 * executable (CHROME_PATH or the Playwright cache, same detection as run.mjs).
 */
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const OUT = path.join(ROOT, 'docs', 'screenshots-v9');

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => { const { port } = srv.address(); srv.close(() => resolve(port)); });
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findChrome() {
  const c = [];
  if (process.env.CHROME_PATH) c.push(process.env.CHROME_PATH);
  const cache = path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright');
  if (fs.existsSync(cache)) {
    for (const entry of fs.readdirSync(cache)) {
      if (entry.startsWith('chromium_headless_shell-')) {
        const base = path.join(cache, entry);
        for (const sub of fs.readdirSync(base)) {
          const p = path.join(base, sub, 'chrome-headless-shell');
          if (fs.existsSync(p)) c.push(p);
        }
      }
    }
  }
  c.push('/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
  return c.find((p) => p && fs.existsSync(p)) || null;
}

function daysFromToday(n) {
  const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'staydirect-shots-'));
  const dbPath = path.join(tmp, 'shots.db');
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const env = { ...process.env, PORT: String(port), DB_PATH: dbPath, TOKEN_SECRET: 'staydirect-shots', NODE_ENV: 'production' };
  execFileSync(process.execPath, [path.join(ROOT, 'server', 'src', 'seed.js')], { cwd: ROOT, env, stdio: 'ignore' });
  const proc = spawn(process.execPath, [path.join(ROOT, 'server', 'src', 'index.js')], { cwd: ROOT, env, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) {
    try { const r = await fetch(`${base}/api/health`); if (r.ok) break; } catch { /* retry */ }
    await sleep(200);
  }

  const chrome = findChrome();
  const browser = await chromium.launch({ executablePath: chrome, headless: true });
  const shots = [];
  const shot = async (page, name, opts = {}) => {
    await page.waitForTimeout(500);
    const file = path.join(OUT, `${name}.png`);
    await page.screenshot({ path: file, fullPage: opts.fullPage !== false });
    shots.push(name);
    process.stdout.write(`  ${name}.png\n`);
  };

  const token = (await (await fetch(`${base}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'alex@guest.test', password: 'Guest123!' }),
  })).json()).token;
  const props = (await (await fetch(`${base}/api/properties?limit=50`)).json()).items || [];
  const kenya = props.find((p) => p.countryCode === 'KE') || props[0];
  const propId = kenya.id;

  /* Desktop public pages */
  const desktop = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'en-US' });
  const page = await desktop.newPage();
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  await shot(page, '01-home');
  await page.goto(`${base}/explore`, { waitUntil: 'networkidle' });
  await shot(page, '02-explore');
  await page.goto(`${base}/hosts`, { waitUntil: 'networkidle' });
  await shot(page, '03-hosts');
  await page.goto(`${base}/auth?mode=register`, { waitUntil: 'networkidle' });
  await shot(page, '04-register');
  await page.goto(`${base}/auth?mode=signin`, { waitUntil: 'networkidle' });
  await shot(page, '05-login');
  await page.goto(`${base}/properties/${propId}`, { waitUntil: 'networkidle' });
  await shot(page, '06-property-detail');

  /* Register a fresh guest and book */
  await page.goto(`${base}/auth?mode=register`, { waitUntil: 'networkidle' });
  await page.locator('#au-name').fill('Shot Guest');
  await page.locator('#au-email').fill(`shot_${Date.now()}@example.test`);
  await page.locator('#au-pass').fill('ShotGuest123!');
  await page.locator('button.btn.btn-primary.btn-lg[type="submit"]').click();
  await page.waitForURL((u) => !u.pathname.startsWith('/auth'), { timeout: 15000 });
  await page.waitForTimeout(600);
  await shot(page, '07-guest-dashboard');

  await page.goto(`${base}/properties/${propId}`, { waitUntil: 'networkidle' });
  await page.locator('#bk-checkin').fill(daysFromToday(50));
  await page.locator('#bk-checkout').fill(daysFromToday(53));
  await page.locator('#bk-guests').selectOption('2');
  await page.locator('.pay-option[data-gateway="card"]').click();
  await page.waitForTimeout(500);
  await shot(page, '08-booking-widget');
  await page.locator('#pay-name').fill('Shot Guest');
  await page.locator('#pay-card').fill('4242 4242 4242 4242');
  await page.locator('#pay-exp').fill('12/30');
  await page.locator('#pay-cvv').fill('123');
  await page.waitForTimeout(400);
  await shot(page, '09-payment');
  await page.locator('.booking-card button.btn-primary.btn-block, .booking-card button.btn-lg').first().click();
  await page.locator('details.receipt-details').first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(500);
  await shot(page, '10-confirmation');
  await page.locator('details.receipt-details summary').first().click();
  const receipt = page.locator('[data-testid="booking-receipt"]').first();
  await receipt.waitFor({ state: 'visible' });
  await receipt.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await receipt.screenshot({ path: path.join(OUT, '11-receipt.png') });
  shots.push('11-receipt');
  // Print view of the same receipt — exported as A4 PDF (what "Print / Save as PDF" produces)
  await page.emulateMedia({ media: 'print' }).catch(() => {});
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, '12-receipt-print-view.png'), fullPage: true }).catch(() => {});
  shots.push('12-receipt-print-view');
  await page.pdf({ path: path.join(OUT, '12-receipt-print-view.pdf'), format: 'A4', printBackground: true }).catch(() => {});
  shots.push('12-receipt-print-view.pdf');
  await page.emulateMedia({ media: 'screen' }).catch(() => {});

  await page.goto(`${base}/trips`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  await shot(page, '13-trips');
  const cancel = page.locator('button:has-text("Cancel booking")').first();
  if (await cancel.count()) {
    await cancel.click();
    await page.waitForTimeout(300);
    await shot(page, '14-cancel-confirm', { fullPage: false });
    await page.locator('button:has-text("Yes, cancel")').first().click();
    await page.waitForTimeout(1200);
    await shot(page, '15-cancelled');
  }
  await page.goto(`${base}/rewards`, { waitUntil: 'networkidle' });
  await shot(page, '16-rewards');
  await page.goto(`${base}/profile`, { waitUntil: 'networkidle' });
  await shot(page, '17-profile');

  /* Account drop-down */
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  await page.locator('[data-testid="account-menu-button"]').click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, '18-account-menu.png'), clip: { x: 0, y: 0, width: 1366, height: 520 } });
  shots.push('18-account-menu');
  await page.keyboard.press('Escape');

  /* Language + currency */
  await page.locator('.nav-intl select[data-testid="language-switcher"]').first().selectOption('ar');
  await page.waitForTimeout(600);
  await shot(page, '19-language-arabic-rtl', { fullPage: false });
  await page.locator('.nav-intl select[data-testid="language-switcher"]').first().selectOption('fr');
  await page.waitForTimeout(500);
  await page.locator('.nav-intl select[data-testid="currency-switcher"]').first().selectOption('EUR');
  await page.waitForTimeout(500);
  await page.goto(`${base}/properties/${propId}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  await shot(page, '20-currency-eur-french', { fullPage: false });
  await page.locator('.nav-intl select[data-testid="language-switcher"]').first().selectOption('en');
  await page.locator('.nav-intl select[data-testid="currency-switcher"]').first().selectOption('');
  await page.waitForTimeout(400);
  await desktop.close();

  /* Partner dashboard */
  const partnerCtx = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'en-US' });
  const pPage = await partnerCtx.newPage();
  await pPage.goto(`${base}/auth?mode=signin`, { waitUntil: 'networkidle' });
  await pPage.locator('#au-email').fill('maria@homes.test');
  await pPage.locator('#au-pass').fill('Partner123!');
  await pPage.locator('button.btn.btn-primary.btn-lg[type="submit"]').click();
  await pPage.waitForURL((u) => !u.pathname.startsWith('/auth'), { timeout: 15000 });
  await pPage.goto(`${base}/partner`, { waitUntil: 'networkidle' });
  await pPage.waitForTimeout(800);
  await shot(pPage, '21-partner-dashboard');
  await partnerCtx.close();

  /* Admin dashboard + BI panel */
  const adminCtx = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'en-US' });
  const aPage = await adminCtx.newPage();
  await aPage.goto(`${base}/auth?mode=signin`, { waitUntil: 'networkidle' });
  await aPage.locator('#au-email').fill('admin@staydirect.local');
  await aPage.locator('#au-pass').fill('Admin123!');
  await aPage.locator('button.btn.btn-primary.btn-lg[type="submit"]').click();
  await aPage.waitForURL((u) => !u.pathname.startsWith('/auth'), { timeout: 15000 });
  await aPage.goto(`${base}/admin`, { waitUntil: 'networkidle' });
  await aPage.locator('[data-testid="bi-panel"]').waitFor({ timeout: 10000 });
  await aPage.waitForTimeout(800);
  await shot(aPage, '22-admin-dashboard-bi');
  await aPage.locator('[data-testid="bi-panel"]').scrollIntoViewIfNeeded();
  await aPage.waitForTimeout(300);
  await aPage.screenshot({ path: path.join(OUT, '23-admin-bi-panel.png'), clip: { x: 0, y: 80, width: 1366, height: 820 } });
  shots.push('23-admin-bi-panel');
  await adminCtx.close();

  /* Mobile */
  const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US', isMobile: true, hasTouch: true });
  const m = await mobileCtx.newPage();
  await m.goto(`${base}/`, { waitUntil: 'networkidle' });
  await shot(m, '24-mobile-home');
  await m.locator('[data-testid="nav-toggle"]').click();
  await m.waitForTimeout(300);
  await m.screenshot({ path: path.join(OUT, '25-mobile-nav-open.png') });
  shots.push('25-mobile-nav-open');
  await m.goto(`${base}/properties/${propId}`, { waitUntil: 'networkidle' });
  await shot(m, '26-mobile-property');
  await mobileCtx.close();

  await browser.close();
  proc.kill('SIGTERM');
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ }

  fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify({ capturedAt: new Date().toISOString(), note: 'Preliminary screenshot set for v9 — not the final assessment screenshots (those live in docs/final-screenshots, git-ignored).', shots }, null, 2));
  process.stdout.write(`\n${shots.length} screenshots written to ${OUT}\n`);
}

main().catch((e) => { console.error(e); process.exit(1); });
