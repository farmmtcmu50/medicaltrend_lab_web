// Books on every customer page in a real browser, with and without ad links, against a LOCAL Worker only:
//   npm run db:migrate:local && npm run dev:worker     (.dev.vars: ADMIN_DEV_EMAIL=dev@example.test)
//   node test/booking-source.e2e.mjs                   (needs Playwright; SHOTS=dir also saves Console screenshots)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = 'http://127.0.0.1:8787';
const admin = async (path, data) => {
  const r = await fetch(BASE + '/api/admin' + path, data ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) } : {});
  assert.ok(r.ok, path + ' ' + r.status);
  return r.json();
};
const UTM = 'utm_source=facebook&utm_medium=paid&utm_campaign=MT+Web+Booking+-+3+Posts&fbclid=SECRETCLICK';
const CAMPAIGN = 'MT Web Booking - 3 Posts';

await admin('/settings/analytics', { ids: '', pixel: '1142996939840347', scope: 'all' });
await admin('/closures', { items: [] });
const browser = await chromium.launch();

/** New visitor. Meta's script is blocked, so its calls stay in fbq.queue where they can be read; nothing leaves the machine. */
async function visitor(consent) {
  const ctx = await browser.newContext({ locale: 'th-TH' });
  const tried = [];
  await ctx.route(u => u.hostname !== '127.0.0.1', r => { tried.push(r.request().url()); return r.abort(); });
  await ctx.addInitScript(c => localStorage.setItem('mt_cookie_consent_v2', c), consent);
  const page = await ctx.newPage();
  page.setDefaultTimeout(10_000);
  return { ctx, page, tried };
}

async function finish(page, pixel) {
  await page.waitForURL('**/booking-success**');
  await page.waitForLoadState('load');
  const ref = (await page.locator('main').innerText()).match(/MT-\d{6}-[A-Z0-9]{4}/)[0];
  const events = await page.evaluate(() => (window.fbq?.queue ?? []).map(a => [...a]));
  const n = events.filter(e => e[1] === 'Schedule').length;
  assert.equal(n, pixel ? 1 : 0, 'Schedule events');
  assert.ok(!JSON.stringify(events).includes(ref) && !JSON.stringify(events).includes(CAMPAIGN), 'nothing private to Meta');
  return admin('/bookings/' + ref);
}

async function bookMain(page) {
  await page.waitForLoadState('networkidle');
  await page.locator('button.h-cta', { hasText: /จอง|book/i }).last().click();
  await page.fill('#bk-name', 'ทดสอบ ระบบ');
  await page.fill('#bk-phone', '0812345678');
  await page.locator('form input[type=checkbox]').check();
  await page.locator('form button[type=submit]').click();
}

async function bookStd(page) {
  await page.waitForLoadState('networkidle');
  await page.fill('#bk-name', 'ทดสอบ ระบบ');
  await page.fill('#bk-email', 'test@example.test');
  await page.fill('#bk-phone', '0812345678');
  await page.locator('.s-opt').nth(2).click();
  await page.locator('.s-pkopt').first().click();
  await page.locator('.s-round').last().click(); // next month, so the test also works on the last days of a month
  await page.locator('.s-day:enabled').nth(2).click();
  await page.locator('.s-slot').first().click();
  await page.check('#bk-consent');
  await page.locator('.s-submit').click();
}

const FB = 'https://l.facebook.com/';
const cases = [
  ['home, tagged ad', '/?pkg=PAC-01&' + UTM, FB, null, 'facebook', CAMPAIGN],
  ['home, no tags', '/?pkg=PAC-01', '', null, 'direct', null],
  ['home, Facebook without tags', '/?pkg=PAC-01&fbclid=SECRETCLICK', FB, null, 'ext:facebook.com', null],
  ['/checkup, tagged Google ad', '/checkup?pkg=PAC-01&utm_source=google&utm_campaign=Checkup&gclid=SECRETCLICK', '', null, 'google', 'Checkup'],
  ['/checkup, no tags', '/checkup?pkg=PAC-01', '', null, 'direct', null],
  ['/std, tagged ad', '/std?' + UTM, FB, null, 'facebook', CAMPAIGN],
  ['/std, no tags', '/std', '', null, 'direct', null],
  ['/en/health-check to /checkup, tagged ad', '/en/health-check?' + UTM, FB, 'a[href*="PAC-01"]', 'facebook', CAMPAIGN],
  ['/en/health-check to /checkup, Facebook without tags', '/en/health-check?fbclid=SECRETCLICK', FB, 'a[href*="PAC-01"]', 'ext:facebook.com', null],
  ['/en/health-check to /checkup, no tags', '/en/health-check', '', 'a[href*="PAC-01"]', 'en-health-check', null],
  ['home ad, then books on /std', '/?' + UTM, FB, 'a[href="/std?ref=main-nav"]', 'facebook', CAMPAIGN],
];
const one = async ([name, path, referer, click, ref, campaign], i) => {
  const consent = i % 2 ? 'denied' : 'granted';
  const { ctx, page, tried } = await visitor(consent);
  await page.goto(BASE + path, referer ? { referer } : {});
  if (click) { await page.waitForLoadState('load'); await page.locator(click).first().click(); await page.waitForURL(/\/(checkup|std)\?/); }
  const std = new URL(page.url()).pathname === '/std';
  await (std ? bookStd : bookMain)(page);
  const b = await finish(page, consent === 'granted' && !std);
  assert.deepEqual([b.referrer, b.campaign], [ref, campaign], name);
  assert.ok(!JSON.stringify(b).includes('SECRETCLICK'), 'click id stored');
  if (consent === 'denied') assert.ok(!tried.some(u => u.includes('facebook')), 'Meta contacted without consent');
  await ctx.close();
  console.log('ok  ' + name + '  (cookies ' + consent + ')');
};
for (let i = 0; i < cases.length; i += 4) await Promise.all(cases.slice(i, i + 4).map((c, j) => one(c, i + j)));

// Company holiday still refuses bookings on both forms, whatever the source.
const day = new Date(Date.now() + 7 * 3600_000 + 5 * 86400_000).toISOString().slice(0, 10);
await admin('/closures', { items: [{ id: 'x', from: day, to: day, all: true, branches: [], home: false, th: 'ทดสอบ', en: 'Test' }] });
const form = new FormData();
form.set('payload', JSON.stringify({ mode: 'lab', branch: 'sankamphaeng', visitDate: day, slot: '09:00', persons: [{ packages: [], tests: ['ANA profile'] }], contact: { name: 'ทดสอบ', phone: '0812345678' }, pdpaConsent: true, expectedTotal: 1800, ref: 'facebook', campaign: CAMPAIGN }));
const a = await fetch(BASE + '/api/bookings', { method: 'POST', body: form });
const s = await fetch(BASE + '/api/std/bookings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'ทดสอบ', email: 'a@b.co', phone: '0812345678', branch: 'sankamphaeng', date: day, time: '09:00', pdpaConsent: true, ref: 'facebook', campaign: CAMPAIGN }) });
for (const r of [a, s]) assert.deepEqual([r.status, (await r.json()).error], [409, 'date_closed']);
await admin('/closures', { items: [] });
console.log('ok  company holiday refused on both forms');

const sum = await admin('/summary');
const fb = sum.referrers.find(r => r.source === 'web' && r.referrer === 'facebook');
assert.ok(fb.campaigns.some(c => c.name === CAMPAIGN && c.count >= 2 && c.count <= fb.count));
console.log('ok  count by source');

if (process.env.SHOTS) {
  const page = await browser.newPage({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 });
  const row = (await admin('/bookings')).rows.find(r => r.campaign);
  for (const [name, hash] of [['summary', '#/'], ['list', '#/bookings'], ['detail', '#/b/' + row.ref]]) {
    await page.goto(BASE + '/admin' + hash);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
  }
}
await browser.close();
