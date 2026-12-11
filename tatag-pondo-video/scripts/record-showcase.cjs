const fs = require('node:fs/promises');
const path = require('node:path');
const { setTimeout: hold } = require('node:timers/promises');
const { chromium } = require('../../frontend/node_modules/@playwright/test');

const root = path.resolve(__dirname, '..', 'showcase', 'media');
const origin = process.env.TATAG_CAPTURE_URL || 'https://tatag-pondo-2026-demo.azurewebsites.net';
const size = { width: 1440, height: 900 };
const subway = '/national-budget?case=fy2024-mmsp-phase1';

async function openPage(browser) {
  const page = await browser.newPage({ viewport: size, reducedMotion: 'reduce' });
  page.setDefaultTimeout(12_000);
  await page.addInitScript(() => sessionStorage.setItem('tatag:booted', '1'));
  return page;
}

async function go(page, route, ready) {
  await page.goto(new URL(route, origin).href, { waitUntil: 'domcontentloaded' });
  await ready.waitFor({ state: 'visible' });
  await page.evaluate(() => document.fonts.ready);
}

async function frame(locator, viewportY = 66) {
  await locator.evaluate((node, y) => {
    window.scrollTo({ top: window.scrollY + node.getBoundingClientRect().top - y, behavior: 'instant' });
  }, viewportY);
}

async function take(page, name, action) {
  await page.screencast.start({ path: path.join(root, name + '.webm'), size, quality: 94, fps: 30 });
  try {
    await hold(600);
    await action();
    await hold(900);
  } finally {
    await page.screencast.stop();
  }
  console.log(name);
}

async function shootSubway(browser) {
  const page = await openPage(browser);
  const title = page.getByRole('heading', { name: 'Metro Manila Subway Project Phase I', exact: true });
  const evidence = page.getByRole('table', { name: 'Chronological budget stage & release evidence' });
  const first = evidence.getByRole('row', { name: /Executive proposal \(NEP\)/ });
  const orders = evidence.getByRole('row', { name: /SARO/ }).first();
  const heading = page.getByRole('heading', { name: 'Budget release pipeline' });
  const add = page.getByRole('button', { name: 'Add to Hearing Agenda', exact: true });
  await go(page, subway, title);
  await frame(first, 230);
  await take(page, 'subway-stages', async () => {
    await hold(1900);
    await first.hover();
    await hold(1100);
    await orders.scrollIntoViewIfNeeded();
    await hold(2100);
  });
  await frame(heading, 135);
  await take(page, 'subway-releases', async () => {
    await hold(2100);
    await page.mouse.move(1090, 465);
    await page.mouse.wheel(0, 470);
    await hold(2700);
  });

  await frame(title, 105);
  await take(page, 'subway-agenda', async () => {
    await hold(900);
    await add.click();
    await hold(900);
    await page.getByRole('navigation', { name: 'Workspace' }).getByRole('link', { name: /^Hearing Agenda/ }).click();
    await page.getByRole('tab', { name: 'National Budget', exact: true }).click();
    const editor = page.getByRole('region', { name: 'Case editor' });
    await editor.locator('summary').filter({ hasText: /^Follow-ups/ }).click();
    const requestBox = editor.getByRole('checkbox', { name: /Produce all three signed SAROs/ });
    await frame(requestBox, 460);
    await editor.getByRole('checkbox', { name: /Which signed instrument and schedule/ }).check();
    await requestBox.check();
    await hold(2200);
  });

  const review = page.getByRole('button', { name: 'Review packet', exact: true });
  await review.click();
  const document = page.getByRole('region', { name: 'Hearing document' });
  await document.getByRole('heading', { name: 'Congressional & Executive Budget Oversight Packet' }).waitFor();
  await take(page, 'subway-packet', async () => {
    await hold(2200);
    await page.mouse.move(1150, 600);
    await page.mouse.wheel(0, 550);
    await hold(2000);
  });
  await page.close();
}

async function shootLocal(browser) {
  const page = await openPage(browser);
  const table = page.getByRole('region', { name: 'Scrollable ranked jurisdictions' });
  await go(page, '/explore', table);
  const resident = page.getByRole('button', { name: 'Gap per resident (PHP)', exact: true });
  await frame(resident, 265);
  await take(page, 'local-ranking', async () => {
    await hold(1400);
    await resident.click();
    await table.getByText('Caluya', { exact: true }).waitFor();
    await hold(800);
    await frame(table, 160);
    await hold(2600);
  });
  await page.close();
}

async function shootReplay(browser) {
  const page = await openPage(browser);
  await go(page, '/fiscal-context?view=replay&entity=DPWH', page.getByRole('heading', { name: 'Budget Replay' }));
  const agency = page.getByRole('button', { name: 'Agency releases' });
  if ((await agency.getAttribute('aria-pressed')) !== 'true') await agency.click();
  await page.getByRole('heading', { name: 'Department of Public Works and Highways' }).waitFor();
  const play = page.getByRole('button', { name: 'Play', exact: true });
  if (await page.getByRole('heading', { name: /^Jun 30, 2026/ }).isVisible()) {
    await page.getByRole('button', { name: 'Previous snapshot' }).click();
  }
  await frame(play, 150);
  await take(page, 'replay', async () => {
    await hold(1150);
    await play.click();
    await hold(4500);
  });
  await page.close();
}

async function shootStills(browser) {
  const page = await openPage(browser);
  const baseline = page.getByLabel(/Published screening baseline/);
  await go(page, '/decision-overview', baseline);
  await frame(baseline, 215);
  await page.screenshot({ path: path.join(root, 'local-overview.png') });
  const records = page.getByRole('table', { name: 'Infrastructure records' });
  await go(page, '/infrastructure', records);
  await frame(records, 242);
  await page.screenshot({ path: path.join(root, 'public-infra.png') });
  await page.close();
}

async function main() {
  await fs.mkdir(root, { recursive: true });
  const browser = await chromium.launch();
  try {
    const tasks = { subway: shootSubway, local: shootLocal, replay: shootReplay, stills: shootStills };
    const keys = process.argv.slice(2);
    const results = await Promise.allSettled((keys.length ? keys : Object.keys(tasks)).map(key => tasks[key](browser)));
    const failures = results.filter(result => result.status === 'rejected').map(result => result.reason);
    if (failures.length) throw new AggregateError(failures, 'One or more showcase captures failed');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
