// Loads the real extension in Chromium and serves mock.html in place of irctc.co.in.  Run: node test/run.js
const { chromium } = require('playwright');
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
require('../extension/lib.js');
const T = globalThis.TFF;

// Pure helpers
const base = { ...T.newTrip(), date: '2026-12-25' };
assert.equal(new Date(T.tatkalOpensAt(base)).toISOString(), '2026-12-24T04:30:00.000Z');
assert.equal(new Date(T.tatkalOpensAt({ ...base, cls: 'SL', originOffset: '1' })).toISOString(), '2026-12-23T05:30:00.000Z');
assert.equal(T.tatkalOpensAt({ ...base, quota: 'GENERAL' }), null);
assert.equal(T.countdown(90061000), '1d 01:01:01');
assert.equal(T.pickStation(['DELHI - DLI', 'NEW DELHI - NDLS'], 'ndls'), 1);
assert.equal(T.pickStation(['NEW DELHI - NDLS'], 'delhi'), -1);

(async () => {
  const ext = path.join(__dirname, '../extension');
  const shots = process.env.SHOTS;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'tff-')), {
    channel: 'chromium', headless: true, viewport: { width: 1100, height: 900 }, deviceScaleFactor: 2,
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  try {
    await ctx.route('https://www.irctc.co.in/**', (r) => r.fulfill({ contentType: 'text/html', body: fs.readFileSync(path.join(__dirname, 'mock.html')) }));
    const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
    const errors = [];

    // Enter everything through the options page, as a person would
    const opt = await ctx.newPage();
    opt.on('pageerror', (e) => errors.push(e.message));
    await opt.goto(`chrome-extension://${sw.url().split('/')[2]}/options.html`);
    const people = [['Asha Verma', '34', 'F', 'LB', 'Aadhaar', '999900001111'], ['Ravi Verma', '9', 'M', 'SU', '', ''], ['Sanjay Kumar Verma Singh', '61', 'M', 'UB', '', '']];
    for (const [i, [name, age, gender, berth, idType, idNumber]] of people.entries()) {
      await opt.click('#addPassenger');
      const c = opt.locator('#passengers .card').nth(i);
      await c.locator('[name=name]').fill(name);
      await c.locator('[name=age]').fill(age);
      await c.locator('[name=gender]').selectOption(gender);
      await c.locator('[name=berth]').selectOption(berth);
      await c.locator('[name=idType]').selectOption(idType);
      await c.locator('[name=idNumber]').fill(idNumber);
    }
    await opt.click('#addTrip');
    const t = opt.locator('#trips .card');
    for (const [k, v] of Object.entries({ from: 'ndls', to: 'MMCT', date: '2030-01-15', train: '12951', mobile: '9876543210' })) await t.locator(`[name=${k}]`).fill(v);
    await t.locator('[name=insurance]').selectOption('no');
    await t.locator('[name=payment]').selectOption('2');
    assert((await t.locator('.issues').innerText()).includes('Select at least one passenger'));
    for (const p of people) await t.getByLabel(p[0]).check();
    assert.equal(await t.locator('.issues li').count(), 0);
    if (shots) await opt.screenshot({ path: `${shots}/setup.png`, fullPage: true });
    await opt.reload();
    assert.equal(await opt.locator('#trips [name=from]').inputValue(), 'NDLS');

    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('https://www.irctc.co.in/nget/train-search');
    const button = page.locator('#tff-panel #fill'), log = page.locator('#tff-panel #log');
    const run = async (label) => { await page.getByRole('button', { name: label }).click(); await log.getByText(/ done\. /).waitFor(); return log.innerText(); };

    assert.match(await run('Fill journey details'), /^5 of 5 done/);
    assert.deepEqual(await page.evaluate(() => [origin2('#origin'), origin2('#destination'), origin2('#jDate'), ...[...document.querySelectorAll('.ui-dropdown-label')].map((e) => e.textContent)]
      .map(String), await page.evaluate(() => { window.origin2 = (s) => document.querySelector(s).dataset.model; })),
      ['NEW DELHI - NDLS (NEW DELHI)', 'MUMBAI CENTRAL - MMCT (MUMBAI)', '15/01/2030', 'AC 3 Tier (3A)', 'TATKAL']);
    assert.match(await run('Fill journey details'), /^5 of 5 done/); // safe to press twice

    await page.evaluate(() => results());
    assert.match(await run('Find my train'), /^2 of 2 done/);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('[data-tff-mark]')].map((e) => e.className)), ['row', 'pre-avl']);

    await page.evaluate(() => passengers());
    const out = await run('Fill passenger details');
    if (shots) await page.locator('#tff-panel section').screenshot({ path: `${shots}/panel.png` });
    const got = await page.evaluate(() => ({
      rows: [...document.querySelectorAll('app-passenger')].map((r) => [...r.querySelectorAll('input,select')].map((e) => e.value)),
      other: [...document.querySelectorAll('#app > input')].map((e) => (/checkbox|radio/.test(e.type) ? e.checked : e.value)),
      clicked,
    }));
    assert.deepEqual(got.rows, [
      ['Asha Verma', '34', '1: F', 'IN', 'LB', 'U', '999900001111'],
      ['Ravi Verma', '9', '0: M', 'IN', 'SU', '', ''],
      ['', '61', '0: M', 'IN', '', '', ''],
    ]);
    assert.deepEqual(got.other, ['9876543210', false, true, false, true, false, true]);
    assert.match(out, /Singh: name: IRCTC allows only 16 characters/);
    assert.match(out, /Singh: berth: "Upper" is not offered here/);
    assert.match(out, /Ravi Verma: child: check/);
    assert.deepEqual(got.clicked, [], 'must never click Search, Book, a class or Continue');
    assert.equal(await page.getByRole('button', { name: 'Copy ID: Asha Verma' }).count(), 1);
    assert.deepEqual(errors, []);
    console.log('All tests passed');
  } finally { await ctx.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
