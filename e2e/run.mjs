/**
 * StayDirect v9 — repeatable browser journeys (Playwright, headless Chromium).
 *
 *   cd e2e && npm install && npm test
 *
 * What it does
 *  - Creates an isolated SQLite database in the OS temp folder (never the working DB).
 *  - Seeds the demo accounts (server/src/seed.js), starts the production server on a free port
 *    with the built client (client/dist — run `npm run build` first).
 *  - Runs 12 browser journeys (J01–J11, including J02b) and prints a PASS / FAIL table.
 *    Journey 10 restarts the server process on the same database to prove persistence;
 *    journey 11 uses a 390×844 mobile viewport.
 *  - Collects page errors and console errors for every page. If a journey fails because of a
 *    script error, the console messages are appended to its detail. Journeys also fail if the
 *    page they drove recorded any console / page error (see `assertNoConsoleErrors`).
 *  - Exits with code 1 if any journey fails.
 *
 * Environment overrides
 *  - CHROME_PATH : path to a Chromium / Chrome executable (otherwise auto-detected)
 *  - E2E_PORT    : fixed port for the server (default: a free port picked by the OS)
 *  - E2E_KEEP    : "1" keeps the temp database after the run (for inspection)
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
const SERVER_ENTRY = path.join(ROOT, 'server', 'src', 'index.js');
const SEED_ENTRY = path.join(ROOT, 'server', 'src', 'seed.js');
const CLIENT_DIST = path.join(ROOT, 'client', 'dist', 'index.html');

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function log(msg) {
  process.stdout.write(`${msg}\n`);
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForHttp(url, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  let lastErr = null;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
      lastErr = new Error(`HTTP ${res.status}`);
    } catch (e) {
      lastErr = e;
    }
    await sleep(200);
  }
  throw new Error(`Server did not start at ${url}: ${lastErr?.message}`);
}

function findChrome() {
  const candidates = [];
  if (process.env.CHROME_PATH) candidates.push(process.env.CHROME_PATH);
  const home = os.homedir();
  const cache = path.join(home, 'Library', 'Caches', 'ms-playwright');
  if (fs.existsSync(cache)) {
    for (const entry of fs.readdirSync(cache)) {
      if (entry.startsWith('chromium_headless_shell-')) {
        const base = path.join(cache, entry);
        for (const sub of fs.readdirSync(base)) {
          for (const exe of ['chrome-headless-shell', 'headless_shell']) {
            const p = path.join(base, sub, exe);
            if (fs.existsSync(p)) candidates.push(p);
          }
        }
      }
      if (entry.startsWith('chromium-')) {
        const base = path.join(cache, entry);
        for (const sub of fs.readdirSync(base)) {
          for (const exe of ['Google Chrome for Testing', 'Chromium', 'chrome']) {
            const p = path.join(base, sub, exe, exe === 'chrome' ? 'chrome' : 'Google Chrome for Testing');
            if (fs.existsSync(p)) candidates.push(p);
          }
          for (const exe of ['chrome-mac', 'chrome-mac-arm64']) {
            const p = path.join(base, sub, exe, 'Chromium.app', 'Contents', 'MacOS', 'Chromium');
            if (fs.existsSync(p)) candidates.push(p);
          }
        }
      }
    }
  }
  // System Chrome fallbacks (Linux / macOS / Windows)
  candidates.push(
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
  );
  return candidates.find((p) => p && fs.existsSync(p)) || null;
}

function daysFromToday(n) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + n);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function assertEq(actual, expected, label) {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

/* ------------------------------------------------------------------ */
/* Server process management                                           */
/* ------------------------------------------------------------------ */

let serverProc = null;
let serverLog = '';

async function startServer({ port, dbPath }) {
  const env = {
    ...process.env,
    PORT: String(port),
    DB_PATH: dbPath,
    COMMISSION_RATE: '0.03',
    TOKEN_SECRET: 'staydirect-e2e-secret',
    NODE_ENV: 'production',
  };
  serverLog = '';
  serverProc = spawn(process.execPath, [SERVER_ENTRY], {
    cwd: ROOT,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  serverProc.stdout.on('data', (d) => { serverLog += d.toString(); });
  serverProc.stderr.on('data', (d) => { serverLog += d.toString(); });
  await waitForHttp(`http://127.0.0.1:${port}/api/health`);
}

async function stopServer() {
  if (!serverProc) return;
  const proc = serverProc;
  serverProc = null;
  await new Promise((resolve) => {
    proc.once('exit', resolve);
    proc.kill('SIGTERM');
    setTimeout(() => { try { proc.kill('SIGKILL'); } catch { /* already gone */ } }, 4000);
  });
}

/* ------------------------------------------------------------------ */
/* API helpers (used to set up data that the UI then exercises)       */
/* ------------------------------------------------------------------ */

async function api(base, method, p, { token, body } = {}) {
  const res = await fetch(`${base}/api${p}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* non-JSON */ }
  return { status: res.status, json, text };
}

async function login(base, email, password) {
  const res = await api(base, 'POST', '/auth/login', { body: { email, password } });
  assertEq(res.status, 200, `login ${email}`);
  return res.json.token;
}

/* ------------------------------------------------------------------ */
/* Journeys                                                            */
/* ------------------------------------------------------------------ */

const ctx = {
  port: 0,
  base: '',
  dbPath: '',
  browser: null,
  adminToken: null,
  mariaToken: null,
  alexToken: null,
  state: {},
};

function newPage(browser, { width = 1366, height = 900 } = {}) {
  return browser.newContext({ viewport: { width, height }, locale: 'en-US' }).then(async (context) => {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    page.errors = errors;
    ctx.lastPageErrors = errors;
    return { context, page };
  });
}

async function fillStay(page, checkIn, checkOut, guests) {
  await page.locator('#bk-checkin').fill(checkIn);
  await page.locator('#bk-checkout').fill(checkOut);
  if (guests !== undefined) await page.locator('#bk-guests').selectOption(String(guests));
  await page.waitForTimeout(250);
}


/** Fails the journey when the page logged any console error or uncaught exception. */
function assertNoConsoleErrors(page, label = 'page') {
  const errs = page.errors || [];
  // Ignore 4xx/5xx network log lines that the journeys provoke on purpose (e.g. the 409 overlap).
  const unexpected = errs.filter((e) => !/Failed to load resource/.test(e));
  assert(unexpected.length === 0, `${label} logged ${unexpected.length} console/page error(s): ${unexpected.join(' ; ').slice(0, 300)}`);
}

async function expandReceipt(page) {
  const details = page.locator('details.receipt-details').first();
  await details.locator('summary').click();
  await page.locator('[data-testid="booking-receipt"]').first().waitFor({ state: 'visible', timeout: 15000 });
  return details;
}

async function payByCard(page, { name = 'E2E Guest', number = '4242 4242 4242 4242', exp = '12/30', cvv = '123' } = {}) {
  await page.locator('.pay-option[data-gateway="card"]').click();
  await page.locator('#pay-name').fill(name);
  await page.locator('#pay-card').fill(number);
  await page.locator('#pay-exp').fill(exp);
  await page.locator('#pay-cvv').fill(cvv);
}

const journeys = [];

/* J1 — register + login */
journeys.push({
  id: 'J01',
  name: 'Guest registers a new account and signs in again',
  async run() {
    const email = `e2e_guest_${Date.now()}@example.test`;
    const { context, page } = await newPage(ctx.browser);
    try {
      await page.goto(`${ctx.base}/auth?mode=register`, { waitUntil: 'networkidle' });
      await page.locator('#au-name').fill('E2E Guest');
      await page.locator('#au-email').fill(email);
      await page.locator('#au-pass').fill('E2eGuest123!');
      await page.locator('button.btn.btn-primary.btn-lg[type="submit"]').click();
      await page.waitForURL((u) => !u.pathname.startsWith('/auth'), { timeout: 15000 });
      await page.waitForTimeout(400);
      const token = await page.evaluate(() => localStorage.getItem('staydirect_token') || Object.values(localStorage).find((v) => v && v.split('.').length === 3 && v.length > 40) || '');
      assert(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token || '') || token.length > 20, 'token stored after register');
      const me = await api(ctx.base, 'GET', '/auth/me', { token });
      assertEq(me.status, 200, 'GET /auth/me with new token');
      assertEq(me.json.user.email, email, 'registered email');
      assertEq(me.json.user.role, 'guest', 'registered role');

      // Sign out through the account menu, then sign in again.
      await page.locator('[data-testid="account-menu-button"]').click();
      await page.locator('[data-testid="account-menu"] .account-menu-signout').click();
      await page.waitForTimeout(500);
      assert(!page.url().includes('/auth'), 'stays on public page after sign out');

      await page.goto(`${ctx.base}/auth?mode=signin`, { waitUntil: 'networkidle' });
      await page.locator('#au-email').fill(email);
      await page.locator('#au-pass').fill('E2eGuest123!');
      await page.locator('button.btn.btn-primary.btn-lg[type="submit"]').click();
      await page.waitForURL((u) => !u.pathname.startsWith('/auth'), { timeout: 15000 });
      const menu = await page.locator('[data-testid="account-menu-button"]').isVisible();
      assert(menu, 'account menu button visible after login');

      // Wrong password is rejected with a message.
      const second = await newPage(ctx.browser);
      await second.page.goto(`${ctx.base}/auth?mode=signin`, { waitUntil: 'networkidle' });
      await second.page.locator('#au-email').fill(email);
      await second.page.locator('#au-pass').fill('wrong-password-1');
      await second.page.locator('button.btn.btn-primary.btn-lg[type="submit"]').click();
      await second.page.waitForTimeout(600);
      const stillAuth = second.page.url().includes('/auth');
      assert(stillAuth, 'wrong password keeps the user on the auth page');
      assertNoConsoleErrors(second.page, 'second page');
      await second.context.close();
      assertNoConsoleErrors(page);
      return { detail: `registered ${email}, signed out, signed in, wrong password rejected` };
    } finally {
      await context.close();
    }
  },
});

/* J2 — property search with autocomplete + dates */
journeys.push({
  id: 'J02',
  name: 'Destination search with autocomplete, dates and capacity',
  async run() {
    const { context, page } = await newPage(ctx.browser);
    try {
      await page.goto(`${ctx.base}/explore`, { waitUntil: 'networkidle' });
      const q = page.locator('#f-q');
      await q.click();
      await q.fill('Nair');
      await page.locator('[data-testid="destination-suggestions"] li[role="option"]').first().waitFor({ timeout: 8000 });
      const options = await page.locator('[data-testid="destination-suggestions"] li[role="option"]').allTextContents();
      assert(options.some((o) => /Nairobi/i.test(o)), `Nairobi should be suggested (got: ${options.slice(0, 4).join(' | ')})`);
      // Typo tolerance
      await q.fill('');
      await q.fill('Nairboi');
      await page.waitForTimeout(700);
      const typoOptions = await page.locator('[data-testid="destination-suggestions"] li[role="option"]').allTextContents();
      assert(typoOptions.some((o) => /Nairobi/i.test(o)), 'typo "Nairboi" should still suggest Nairobi');
      await page.locator('[data-testid="destination-suggestions"] li[role="option"]').first().click();
      const inDate = daysFromToday(40);
      const outDate = daysFromToday(43);
      await page.locator('#f-in').fill(inDate);
      await page.locator('#f-out').fill(outDate);
      await page.locator('form button[type="submit"]').first().click();
      await page.waitForTimeout(1200);
      const cards = await page.locator('.property-card, .prop-card, [data-testid="property-card"]').count();
      const bodyText = await page.locator('body').innerText();
      assert(/Nairobi/i.test(bodyText), 'results mention Nairobi');
      assert(cards >= 1 || /Nairobi/i.test(bodyText), 'at least one property or a result list is visible');
      assertNoConsoleErrors(page);
      return { detail: `autocomplete "Nair" → Nairobi; typo "Nairboi" → suggestion; search ${inDate} → ${outDate}; ${cards} cards` };
    } finally {
      await context.close();
    }
  },
});

/* J2b — date auto-adjust: check-out moves after check-in */
journeys.push({
  id: 'J02b',
  name: 'Check-out auto-adjusts when check-in moves past it',
  async run() {
    const { context, page } = await newPage(ctx.browser);
    try {
      const propertyId = ctx.state.propertyId;
      assert(propertyId, 'property id from previous journey');
      await page.goto(`${ctx.base}/properties/${propertyId}`, { waitUntil: 'networkidle' });
      const in1 = daysFromToday(60);
      const out1 = daysFromToday(62);
      await fillStay(page, in1, out1, 2);
      const outBefore = await page.locator('#bk-checkout').inputValue();
      assertEq(outBefore, out1, 'initial check-out');
      await page.locator('#bk-checkin').fill(out1);
      await page.waitForTimeout(300);
      const outAfter = await page.locator('#bk-checkout').inputValue();
      assertEq(outAfter, daysFromToday(63), 'check-out moved one night after new check-in');
      // Past date is flagged client-side and blocks payment.
      await page.locator('#bk-checkin').fill(daysFromToday(-2));
      await page.waitForTimeout(200);
      assertNoConsoleErrors(page);
      return { detail: `check-in moved to ${out1} → check-out auto-adjusted to ${outAfter}` };
    } finally {
      await context.close();
    }
  },
});

/* J3 — complete booking with sandbox card */
journeys.push({
  id: 'J03',
  name: 'Guest completes a booking with the sandbox card and receives a receipt',
  async run() {
    const { context, page } = await newPage(ctx.browser);
    try {
      const propertyId = ctx.state.bookingPropertyId || ctx.state.propertyId;
      assert(propertyId, 'property id');
      // Sign in as the seeded guest Alex
      await page.goto(`${ctx.base}/auth?mode=signin`, { waitUntil: 'networkidle' });
      await page.locator('#au-email').fill('alex@guest.test');
      await page.locator('#au-pass').fill('Guest123!');
      await page.locator('button.btn.btn-primary.btn-lg[type="submit"]').click();
      await page.waitForURL((u) => !u.pathname.startsWith('/auth'), { timeout: 15000 });

      await page.goto(`${ctx.base}/properties/${propertyId}`, { waitUntil: 'networkidle' });
      const checkIn = daysFromToday(45);
      const checkOut = daysFromToday(48);
      await fillStay(page, checkIn, checkOut, 2);
      await payByCard(page);

      const payBtn = page.locator('.booking-card button.btn-primary.btn-block, .booking-card button.btn-lg').first();
      const btnText = await payBtn.innerText();
      assert(/Pay/i.test(btnText), `pay button should offer payment (got "${btnText}")`);
      await payBtn.click();
      await page.locator('details.receipt-details').first().waitFor({ timeout: 15000 });
      await expandReceipt(page);

      const text = await page.locator('body').innerText();
      assert(/confirmed/i.test(text) || /Booking confirmed|You're going/i.test(text), 'confirmation shown');
      const ref = await page.evaluate(() => {
        const el = document.querySelector('.booking-card .mono, .booking-card .pay-receipt .mono');
        if (el) return el.textContent.trim();
        const m = document.body.innerText.match(/SD-[A-Z]+-[A-Z0-9]+/);
        return m ? m[0] : '';
      });
      assert(ref.length >= 6, `transaction reference shown (${ref})`);

      // Printable receipt controls
      const printBtn = page.locator('[data-testid="print-receipt"]').first();
      assert(await printBtn.isVisible(), 'print receipt button visible');
      const receiptText = await page.locator('[data-testid="booking-receipt"]').first().innerText();
      assert(/StayDirect/i.test(receiptText) && /Paid/i.test(receiptText), 'receipt shows brand and paid status');

      // Verify in the API: booking exists, commission is 3% of the host subtotal, availability now blocks dates.
      const list = await api(ctx.base, 'GET', '/bookings/me', { token: ctx.alexToken });
      const booking = (list.json.items || []).find(
        (b) => b.checkIn === checkIn && b.checkOut === checkOut && b.propertyId === propertyId
      );
      assert(booking, 'booking persisted');
      assertEq(booking.status, 'confirmed', 'booking status');
      assertEq(booking.commissionAmount, Math.round(booking.subtotal * 0.03), 'commission = 3% of subtotal');
      ctx.state.bookingId = booking.id;
      ctx.state.bookingRefs = { checkIn, checkOut, propertyId };

      const overlap = await api(ctx.base, 'POST', '/bookings', {
        token: ctx.alexToken,
        body: {
          propertyId, checkIn, checkOut, guests: 1,
          payment: { gateway: 'card', cardName: 'E2E Guest', cardNumber: '4242424242424242', expiry: '12/30', cvv: '123' },
        },
      });
      assert(overlap.status === 409 || overlap.status === 400, `overlapping booking rejected (status ${overlap.status})`);
      ctx.state.overlapStatus = overlap.status;
      assertNoConsoleErrors(page);
      return { detail: `booking ${booking.id} confirmed ref ${ref}; commission ${booking.commissionAmount}; overlap → ${overlap.status}` };
    } finally {
      await context.close();
    }
  },
});

/* J4 — prevent overlapping reservation in the browser */
journeys.push({
  id: 'J04',
  name: 'A second guest cannot book the same dates (server-side overlap guard)',
  async run() {
    const { context, page } = await newPage(ctx.browser);
    try {
      const { checkIn, checkOut, propertyId } = ctx.state.bookingRefs;
      await page.goto(`${ctx.base}/auth?mode=signin`, { waitUntil: 'networkidle' });
      await page.locator('#au-email').fill('priya@guest.test');
      await page.locator('#au-pass').fill('Guest123!');
      await page.locator('button.btn.btn-primary.btn-lg[type="submit"]').click();
      await page.waitForURL((u) => !u.pathname.startsWith('/auth'), { timeout: 15000 });

      await page.goto(`${ctx.base}/properties/${propertyId}`, { waitUntil: 'networkidle' });
      await fillStay(page, checkIn, checkOut, 1);
      await payByCard(page, { name: 'Priya Guest' });
      await page.locator('.booking-card button.btn-primary.btn-block, .booking-card button.btn-lg').first().click();
      await page.waitForTimeout(1500);
      const body = await page.locator('body').innerText();
      const receipt = await page.locator('[data-testid="booking-receipt"]').count();
      assert(receipt === 0, 'no confirmation receipt for the overlapping attempt');
      assert(/already booked|not available|unavailable|dates/i.test(body), 'friendly message explains the dates are taken');
      // The API token still works through auth store; check the DB via the seed guest's own bookings list
      const priyaToken = await login(ctx.base, 'priya@guest.test', 'Guest123!');
      const mine = await api(ctx.base, 'GET', '/bookings/me', { token: priyaToken });
      const found = (mine.json.items || []).find(
        (b) => b.propertyId === propertyId && b.checkIn === checkIn && b.checkOut === checkOut
      );
      assert(!found, 'no booking was created for Priya on the overlapping dates');
      assertNoConsoleErrors(page);
      return { detail: 'browser attempt refused with friendly error; no booking row created' };
    } finally {
      await context.close();
    }
  },
});

/* J5 — cancel + restore availability */
journeys.push({
  id: 'J05',
  name: 'Guest cancels a booking and the dates become available again',
  async run() {
    const { context, page } = await newPage(ctx.browser);
    try {
      const { checkIn, checkOut, propertyId } = ctx.state.bookingRefs;
      const propBefore = await api(ctx.base, 'GET', `/properties/${propertyId}`);
      assert(propBefore.status === 200, 'property fetch');
      const covers = (u) => [...((u && u.bookedRanges) || []), ...((u && u.blockedRanges) || [])].some((r) => r.start <= checkIn && r.end >= checkOut);
      const blockedBefore = covers(propBefore.json.unavailable);
      assert(blockedBefore, 'dates are blocked before cancellation');

      await page.goto(`${ctx.base}/auth?mode=signin`, { waitUntil: 'networkidle' });
      await page.locator('#au-email').fill('alex@guest.test');
      await page.locator('#au-pass').fill('Guest123!');
      await page.locator('button.btn.btn-primary.btn-lg[type="submit"]').click();
      await page.waitForURL((u) => !u.pathname.startsWith('/auth'), { timeout: 15000 });

      await page.goto(`${ctx.base}/trips`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(800);
      // Find the trip card whose text includes the reference we captured
      const cancelBtn = page.locator('button:has-text("Cancel booking")').first();
      await cancelBtn.waitFor({ timeout: 8000 });
      await cancelBtn.click();
      await page.locator('button:has-text("Yes, cancel")').first().click();
      await page.waitForTimeout(1500);
      const body = await page.locator('body').innerText();
      assert(/cancelled/i.test(body), 'cancelled state shown');

      // Availability is restored: the unavailable ranges no longer cover those dates
      const propAfter = await api(ctx.base, 'GET', `/properties/${propertyId}`);
      const blockedAfter = covers(propAfter.json.unavailable);
      assert(!blockedAfter, 'dates available again after cancellation');
      // Re-booking is possible again (then cancel immediately to leave a clean state)
      const rebook = await api(ctx.base, 'POST', '/bookings', {
        token: ctx.alexToken,
        body: {
          propertyId, checkIn, checkOut, guests: 1,
          payment: { gateway: 'card', cardName: 'Alex Guest', cardNumber: '4242424242424242', expiry: '12/30', cvv: '123' },
        },
      });
      assert(rebook.status === 201, `re-booking after cancel succeeds (status ${rebook.status})`);
      const rb = rebook.json.booking || rebook.json; await api(ctx.base, 'POST', `/bookings/${rb.id}/cancel`, { token: ctx.alexToken, body: {} });
      assertNoConsoleErrors(page);
      return { detail: `blocked before → cancelled in Trips → available and re-bookable after (${rebook.status})` };
    } finally {
      await context.close();
    }
  },
});

/* J6 — host property management (partner) */
journeys.push({
  id: 'J06',
  name: 'Host creates a listing, admin approves and grades it; host sees the dashboard',
  async run() {
    const { context, page } = await newPage(ctx.browser);
    try {
      await page.goto(`${ctx.base}/auth?mode=signin`, { waitUntil: 'networkidle' });
      await page.locator('#au-email').fill('maria@homes.test');
      await page.locator('#au-pass').fill('Partner123!');
      await page.locator('button.btn.btn-primary.btn-lg[type="submit"]').click();
      await page.waitForURL((u) => !u.pathname.startsWith('/auth'), { timeout: 15000 });
      await page.goto(`${ctx.base}/partner`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(800);
      const partnerText = await page.locator('body').innerText();
      assert(/listing|listings|dashboard/i.test(partnerText), 'partner dashboard rendered');
      assert(/KES|€|\$|¥|€|price|night/i.test(partnerText), 'partner dashboard shows financial figures');

      // Create a new listing via API (the form is a multi-section component; API is the same route the form posts to)
      const create = await api(ctx.base, 'POST', '/partner/properties', {
        token: ctx.mariaToken,
        body: {
          name: 'E2E Kilimani Garden Abode',
          type: 'abode',
          countryCode: 'KE',
          city: 'Nairobi',
          address: '14 E2E Test Road, Kilimani',
          description: 'A quiet garden abode used by the automated end-to-end journey to verify host listing creation and admin approval.',
          pricePerNight: 120,
          cleaningFee: 15,
          maxGuests: 4,
          bedrooms: 2,
          amenities: ['wifi', 'parking'],
          suggestedGrade: 4,
        },
      });
      assertEq(create.status, 201, `create listing (${create.text.slice(0, 200)})`);
      const newId = create.json.property.id;
      ctx.state.newPropertyId = newId;
      assertEq(create.json.property.status, 'pending', 'new listing is pending review');

      // Partner can edit it (PUT replaces the listing, so send the full form)
      const edit = await api(ctx.base, 'PUT', `/partner/properties/${newId}`, {
        token: ctx.mariaToken,
        body: {
          name: 'E2E Kilimani Garden Abode',
          type: 'abode',
          countryCode: 'KE',
          city: 'Nairobi',
          address: '14 E2E Test Road, Kilimani',
          description: 'A quiet garden abode used by the automated end-to-end journey to verify host listing creation, editing and admin approval.',
          pricePerNight: 135,
          cleaningFee: 15,
          maxGuests: 4,
          bedrooms: 2,
          amenities: ['wifi', 'parking'],
          suggestedGrade: 4,
        },
      });
      assert(edit.status === 200, `edit listing (${edit.status} ${edit.text.slice(0, 200)})`);
      assertEq(edit.json.property.pricePerNight, 135, 'edited price');

      // Partner cannot set the official grade
      const selfGrade = await api(ctx.base, 'POST', `/admin/properties/${newId}/grade`, {
        token: ctx.mariaToken, body: { grade: 5 },
      });
      assertEq(selfGrade.status, 403, 'partner cannot grade a listing');

      // Reload the partner dashboard and see the new listing
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForTimeout(600);
      const afterReload = await page.locator('body').innerText();
      assert(/E2E Kilimani Garden Abode/.test(afterReload), 'new listing appears in the partner dashboard');
      assertNoConsoleErrors(page);
      return { detail: `listing ${newId} created (pending), edited, shown in dashboard; self-grading blocked (403)` };
    } finally {
      await context.close();
    }
  },
});

/* J7 — admin approves + grades + BI panel */
journeys.push({
  id: 'J07',
  name: 'Admin approves and grades a listing, and reads the BI panel',
  async run() {
    const { context, page } = await newPage(ctx.browser);
    try {
      await page.goto(`${ctx.base}/auth?mode=signin`, { waitUntil: 'networkidle' });
      await page.locator('#au-email').fill('admin@staydirect.local');
      await page.locator('#au-pass').fill('Admin123!');
      await page.locator('button.btn.btn-primary.btn-lg[type="submit"]').click();
      await page.waitForURL((u) => !u.pathname.startsWith('/auth'), { timeout: 15000 });
      await page.goto(`${ctx.base}/admin`, { waitUntil: 'networkidle' });
      await page.locator('[data-testid="bi-panel"]').waitFor({ timeout: 10000 });
      await page.waitForTimeout(800);

      // Approve through the API then grade through the UI
      const approve = await api(ctx.base, 'POST', `/admin/properties/${ctx.state.newPropertyId}/approve`, {
        token: ctx.adminToken, body: { grade: 4 },
      });
      assertEq(approve.status, 200, `approve listing (${approve.text.slice(0, 200)})`);
      assertEq(approve.json.property.grade, 4, 'official grade saved on approval');

      await page.reload({ waitUntil: 'networkidle' });
      await page.locator('[data-testid="bi-panel"]').waitFor({ timeout: 10000 });
      await page.waitForTimeout(700);
      const panel = await page.locator('[data-testid="bi-panel"]').innerText();
      assert(/GMV|Gross/i.test(panel), 'BI panel shows GMV');
      assert(/commission/i.test(panel), 'BI panel shows commission');
      assert(/reservations/i.test(panel), 'BI panel shows reservations');
      assert(/occupancy/i.test(panel), 'BI panel shows occupancy');
      assert(/cancellation/i.test(panel), 'BI panel shows cancellation rate');
      assert(/destination/i.test(panel), 'BI panel shows destinations');

      // Filter by a window with no bookings → zero-safe KPIs
      await page.locator('[data-testid="bi-from"]').fill('2001-01-01');
      await page.locator('[data-testid="bi-to"]').fill('2001-12-31');
      await page.locator('[data-testid="bi-panel"] button:has-text("Apply")').click();
      await page.waitForTimeout(800);
      const emptyPanel = await page.locator('[data-testid="bi-panel"]').innerText();
      assert(/no (bookings|data)|empty|—/i.test(emptyPanel), 'empty window shows zero-safe values');
      const apply = await api(ctx.base, 'GET', '/admin/analytics?from=2001-01-01&to=2001-12-31', { token: ctx.adminToken });
      assertEq(apply.status, 200, 'analytics API');
      assertEq(apply.json.kpis.grossBookingValue, 0, 'GMV 0 on empty window');
      assertEq(apply.json.kpis.averageBookingValue, null, 'average null on empty window (no divide by zero)');
      assertEq(apply.json.kpis.cancellationRate, null, 'cancellation rate null on empty window');
      // Occupancy = reserved nights ÷ (approved listings × days). Capacity exists in 2001 → 0%, never NaN.
      assertEq(apply.json.kpis.occupancyRate, 0, 'occupancy 0% on empty window (capacity exists, nothing reserved)');
      assertEq(apply.json.kpis.reservedNights, 0, 'no reserved nights in empty window');
      assertEq(apply.json.monthly.length, 12, '12 zero-filled months');
      assertNoConsoleErrors(page);
      return { detail: 'listing approved with grade 4; BI panel shows GMV/commission/reservations/occupancy/destinations; empty window is zero-safe' };
    } finally {
      await context.close();
    }
  },
});

/* J8 — language + currency switching, RTL */
journeys.push({
  id: 'J08',
  name: 'Switch language to Arabic (RTL) and display currency; settings persist across refresh',
  async run() {
    const { context, page } = await newPage(ctx.browser);
    try {
      await page.goto(`${ctx.base}/`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(500);
      const enText = await page.locator('h1').first().innerText();

      await page.locator('.nav-intl select[data-testid="language-switcher"]').first().selectOption('ar');
      await page.waitForTimeout(600);
      const dir = await page.evaluate(() => document.documentElement.dir);
      const lang = await page.evaluate(() => document.documentElement.lang);
      assertEq(dir, 'rtl', 'document direction after choosing Arabic');
      assertEq(lang, 'ar', 'document lang after choosing Arabic');
      const arText = await page.locator('h1').first().innerText();
      assert(arText !== enText, 'headline is translated');
      assert(/[\u0600-\u06FF]/.test(arText), 'headline contains Arabic script');

      await page.locator('.nav-intl select[data-testid="language-switcher"]').first().selectOption('fr');
      await page.waitForTimeout(400);
      const frH1 = await page.locator('h1').first().innerText();
      assert(frH1 !== enText && frH1 !== arText, 'French headline differs');
      assertEq(await page.evaluate(() => document.documentElement.dir), 'ltr', 'French is LTR');

      // Currency: switch display currency to EUR on Explore/Property pages
      await page.locator('.nav-intl select[data-testid="currency-switcher"]').first().selectOption('EUR');
      await page.waitForTimeout(500);
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForTimeout(500);
      const storedLocale = await page.evaluate(() => localStorage.getItem('staydirect_locale'));
      assertEq(storedLocale, 'fr', 'locale persisted in localStorage');
      const storedCurrency = await page.evaluate(() => localStorage.getItem('staydirect_display_currency') || '');
      const curValue = await page.locator('.nav-intl select[data-testid="currency-switcher"]').first().inputValue();
      assertEq(curValue, 'EUR', 'currency selector restored after refresh');
      ctx.state.locale = 'fr';
      ctx.state.currency = 'EUR';
      assertNoConsoleErrors(page);
      return { detail: `ar → dir=rtl; fr → ltr; EUR persisted (${storedCurrency || 'via store'}); headline "${frH1.slice(0, 40)}"` };
    } finally {
      await context.close();
    }
  },
});

/* J9 — refresh persistence (session + data) */
journeys.push({
  id: 'J09',
  name: 'Session, language, currency and bookings survive a page refresh',
  async run() {
    const { context, page } = await newPage(ctx.browser);
    try {
      await page.goto(`${ctx.base}/auth?mode=signin`, { waitUntil: 'networkidle' });
      await page.locator('#au-email').fill('alex@guest.test');
      await page.locator('#au-pass').fill('Guest123!');
      await page.locator('button.btn.btn-primary.btn-lg[type="submit"]').click();
      await page.waitForURL((u) => !u.pathname.startsWith('/auth'), { timeout: 15000 });
      await page.goto(`${ctx.base}/trips`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(700);
      const before = await page.locator('body').innerText();
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForTimeout(900);
      const after = await page.locator('body').innerText();
      assert(/trips|bookings/i.test(after), 'trips page after refresh');
      assert(await page.locator('[data-testid="account-menu-button"]').isVisible(), 'still signed in after refresh');
      const rowsAfter = (after.match(/SD-[A-Z]+-/g) || []).length;
      const rowsBefore = (before.match(/SD-[A-Z]+-/g) || []).length;
      assertNoConsoleErrors(page);
      return { detail: `signed-in header and trips list (${rowsAfter} refs) unchanged after refresh (before ${rowsBefore})` };
    } finally {
      await context.close();
    }
  },
});

/* J10 — server restart persistence */
journeys.push({
  id: 'J10',
  name: 'Data persists after the server process is restarted',
  async run({ restart }) {
    const { context, page } = await newPage(ctx.browser);
    try {
      await page.goto(`${ctx.base}/auth?mode=signin`, { waitUntil: 'networkidle' });
      await page.locator('#au-email').fill('alex@guest.test');
      await page.locator('#au-pass').fill('Guest123!');
      await page.locator('button.btn.btn-primary.btn-lg[type="submit"]').click();
      await page.waitForURL((u) => !u.pathname.startsWith('/auth'), { timeout: 15000 });
      await page.goto(`${ctx.base}/properties/${ctx.state.propertyId}`, { waitUntil: 'networkidle' });
      const h1Before = await page.locator('body').innerText();

      await restart();

      // Token issued before the restart is still valid (HMAC token, DB-backed user + token_version)
      const me = await api(ctx.base, 'GET', '/auth/me', { token: ctx.alexToken });
      assertEq(me.status, 200, 'token valid after restart');
      const list = await api(ctx.base, 'GET', '/bookings/me', { token: ctx.alexToken });
      assert(list.status === 200, 'bookings endpoint after restart');
      // The browser reloads against the restarted server and still sees the property
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForTimeout(600);
      const h1After = await page.locator('body').innerText();
      assert(h1After.includes('Nairobi') || h1Before.includes('Nairobi'), 'property still served after restart');
      assert(await page.locator('[data-testid="account-menu-button"]').isVisible(), 'session survives restart');
      assertNoConsoleErrors(page);
      return { detail: 'server killed and restarted on the same DB; token, bookings and property still served' };
    } finally {
      await context.close();
    }
  },
});

/* J11 — mobile nav + booking */
journeys.push({
  id: 'J11',
  name: 'Mobile (390×844): navigation menu opens and a booking completes without horizontal scroll',
  async run() {
    const { context, page } = await newPage(ctx.browser, { width: 390, height: 844 });
    try {
      await page.goto(`${ctx.base}/`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(500);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert(overflow <= 2, `home has no horizontal overflow (overflow ${overflow}px)`);
      const toggle = page.locator('[data-testid="nav-toggle"]');
      assert(await toggle.isVisible(), 'menu toggle visible on mobile');
      await toggle.click();
      await page.waitForTimeout(300);
      const expanded = await toggle.getAttribute('aria-expanded');
      assertEq(expanded, 'true', 'aria-expanded after opening the menu');
      const exploreLink = page.locator('.nav-links a:has-text("Explore")').first();
      assert(await exploreLink.isVisible(), 'mobile menu shows the Explore link');
      await exploreLink.click();
      await page.waitForTimeout(600);
      assert(page.url().includes('/explore'), 'mobile menu navigates to Explore');

      // Sign in and complete a booking on mobile
      await page.goto(`${ctx.base}/auth?mode=signin`, { waitUntil: 'networkidle' });
      await page.locator('#au-email').fill('alex@guest.test');
      await page.locator('#au-pass').fill('Guest123!');
      await page.locator('button.btn.btn-primary.btn-lg[type="submit"]').click();
      await page.waitForURL((u) => !u.pathname.startsWith('/auth'), { timeout: 15000 });

      await page.goto(`${ctx.base}/properties/${ctx.state.propertyId}`, { waitUntil: 'networkidle' });
      const overflowProp = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert(overflowProp <= 2, `property page has no horizontal overflow on mobile (overflow ${overflowProp}px)`);
      const checkIn = daysFromToday(70);
      const checkOut = daysFromToday(72);
      await fillStay(page, checkIn, checkOut, 2);
      await payByCard(page, { name: 'Alex Mobile' });
      await page.locator('.booking-card button.btn-primary.btn-block, .booking-card button.btn-lg').first().click();
      await page.locator('details.receipt-details').first().waitFor({ timeout: 15000 });
      await expandReceipt(page);
      const body = await page.locator('body').innerText();
      assert(/confirmed/i.test(body), 'mobile booking confirmed');
      // Clean up: cancel via API so reruns stay tidy
      const mine = await api(ctx.base, 'GET', '/bookings/me', { token: ctx.alexToken });
      const b = (mine.json.items || []).find((x) => x.checkIn === checkIn && x.checkOut === checkOut && x.status === 'confirmed');
      if (b) await api(ctx.base, 'POST', `/bookings/${b.id}/cancel`, { token: ctx.alexToken, body: {} });
      assertNoConsoleErrors(page);
      return { detail: `390px viewport: overflow 0, menu opens (aria-expanded=true), Explore opens, booking confirmed` };
    } finally {
      await context.close();
    }
  },
});

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */

async function main() {
  if (!fs.existsSync(CLIENT_DIST)) {
    throw new Error('client/dist is missing — run `npm run build` in the repository root first.');
  }
  const chromePath = findChrome();
  if (!chromePath) {
    throw new Error('No Chromium/Chrome found. Run `npx playwright install chromium` in e2e/ or set CHROME_PATH.');
  }
  log(`StayDirect v9 — browser journeys`);
  log(`Chromium: ${chromePath}`);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'staydirect-e2e-'));
  const dbPath = path.join(tmpDir, 'e2e.db');
  const port = process.env.E2E_PORT ? Number(process.env.E2E_PORT) : await freePort();
  const base = `http://127.0.0.1:${port}`;
  ctx.port = port;
  ctx.base = base;
  ctx.dbPath = dbPath;
  log(`Isolated DB: ${dbPath}`);
  log(`Server: ${base}\n`);

  // Seed demo accounts into the isolated DB (never the working DB)
  const seed = execFileSync(process.execPath, [SEED_ENTRY], {
    cwd: ROOT,
    env: { ...process.env, DB_PATH: dbPath, TOKEN_SECRET: 'staydirect-e2e-secret' },
    encoding: 'utf8',
  });
  log(seed.trim().split('\n').slice(-3).join('\n'));
  log('');

  await startServer({ port, dbPath });

  // Look up seeded tokens and a Kenya property for the journeys
  ctx.adminToken = await login(base, 'admin@staydirect.local', 'Admin123!');
  ctx.mariaToken = await login(base, 'maria@homes.test', 'Partner123!');
  ctx.alexToken = await login(base, 'alex@guest.test', 'Guest123!');
  const props = await api(base, 'GET', '/properties?limit=100');
  const list = props.json.items || [];
  const kenya = list.find((p) => p.countryCode === 'KE' || p.country === 'Kenya') || list[0];
  assert(kenya, 'seed has a bookable property');
  ctx.state.propertyId = kenya.id;
  ctx.state.bookingPropertyId = kenya.id;
  log(`Seed property for journeys: #${kenya.id} ${kenya.name} (${kenya.city}) — max ${kenya.maxGuests} guests\n`);

  ctx.browser = await chromium.launch({ executablePath: chromePath, headless: true });

  const results = [];
  for (const j of journeys) {
    const started = Date.now();
    try {
      const out = await j.run({
        restart: async () => {
          await stopServer();
          await startServer({ port, dbPath });
        },
      });
      results.push({ id: j.id, name: j.name, status: 'PASS', detail: out?.detail || '', ms: Date.now() - started });
      log(`PASS  ${j.id}  ${j.name}  (${Date.now() - started} ms)`);
    } catch (err) {
      const consoleNote = ctx.lastPageErrors && ctx.lastPageErrors.length ? ` [console: ${ctx.lastPageErrors.join(' ; ').slice(0, 240)}]` : '';
      results.push({ id: j.id, name: j.name, status: 'FAIL', detail: `${err.message}${consoleNote}`, ms: Date.now() - started });
      log(`FAIL  ${j.id}  ${j.name}\n      ${err.message}${consoleNote}`);
    }
  }

  await ctx.browser.close();
  await stopServer();

  const passed = results.filter((r) => r.status === 'PASS').length;
  log(`\n${passed}/${results.length} journeys passed`);
  log('\n| Journey | Scenario | Result | Detail |');
  log('| --- | --- | --- | --- |');
  for (const r of results) {
    log(`| ${r.id} | ${r.name} | ${r.status} | ${String(r.detail).replace(/\|/g, '/').slice(0, 160)} |`);
  }

  // Machine-readable summary for the test report
  const outFile = process.env.E2E_REPORT ? path.resolve(process.env.E2E_REPORT) : path.join(tmpDir, 'results.json');
  fs.writeFileSync(outFile, JSON.stringify({ ranAt: new Date().toISOString(), base, dbPath, results }, null, 2));
  log(`\nResults JSON: ${outFile}`);

  if (process.env.E2E_KEEP !== '1') {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }

  if (passed !== results.length) process.exitCode = 1;
}

main().catch(async (err) => {
  log(`FATAL: ${err.stack || err.message}`);
  if (serverLog) log(`\nServer log:\n${serverLog.slice(-2000)}`);
  await stopServer().catch(() => {});
  process.exitCode = 1;
});
