const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: hold } = require('node:timers/promises');

const project = path.resolve(__dirname, '..');
const { chromium } = require(path.join(project, '../frontend/node_modules/@playwright/test'));
const url = process.env.TATAG_CAPTURE_URL || 'https://tatag-pondo-2026-demo.azurewebsites.net';
const out = path.join(project, 'footage');
const size = { width: 1440, height: 900 };
fs.mkdirSync(out, { recursive: true });

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: size,
    deviceScaleFactor: 1,
    colorScheme: 'light',
    reducedMotion: 'no-preference',
  });
  page.setDefaultTimeout(18_000);

  const role = (type, name) => page.getByRole(type, { name, exact: typeof name === 'string' }).first();
  const h = name => role('heading', name);
  const b = name => role('button', name);
  const a = name => role('link', name);
  const r = name => role('region', name);
  const q = css => page.locator(css).first();
  const report = {};

  async function ready(locator) {
    await locator.waitFor({ state: 'visible' });
    await page.locator('.tatag-preloader').waitFor({ state: 'hidden', timeout: 45_000 });
    await page.evaluate(() => document.fonts.ready);
    await hold(390);
  }

  async function go(route, locator) {
    await page.goto(new URL(route, url).href, { waitUntil: 'domcontentloaded' });
    await ready(locator);
  }

  async function align(locator, y, behavior = 'instant') {
    await locator.evaluate((node, { y, behavior }) => {
      window.scrollTo({ top: window.scrollY + node.getBoundingClientRect().top - y, behavior });
    }, { y, behavior });
    await hold(behavior === 'smooth' ? 670 : 120);
  }

  async function shot(name, action) {
    const take = { route: new URL(page.url()).pathname + new URL(page.url()).search, cues: {} };
    let start;
    await page.screencast.start({
      path: path.join(out, name + '.webm'), size, quality: 94, fps: 30,
      onFrame: ({ timestamp }) => { start ??= timestamp; },
    });
    await hold(190);
    async function mark(key, locator) {
      const rect = locator ? await locator.boundingBox() : null;
      take.cues[key] = {
        second: +((Date.now() - start) / 1000).toFixed(3),
        ...(rect ? { bounds: [rect.x, rect.y, rect.width, rect.height].map(n => +n.toFixed(1)) } : {}),
      };
    }
    try {
      await action(mark);
    } finally {
      await page.screencast.stop();
    }
    take.end = new URL(page.url()).pathname + new URL(page.url()).search;
    report[name] = take;
    fs.writeFileSync(path.join(project, 'footage-coordinates.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(name, JSON.stringify(take));
  }

  await page.screencast.showActions({
    duration: 390,
    style: {
      title: 'display:none',
      point: 'width:20px;height:20px;box-sizing:border-box;border:2px solid #252525;background:#fff6;border-radius:50%',
    },
  });

  try {
    await go('/', a('Open Priority Explorer'));
    const leads = h('Priority leads');
    const leadSection = leads.locator('xpath=ancestor::section[1]');
    const firstLead = leadSection.locator('li').first();
    await align(leads, 55);
    await shot('01-queue', async mark => {
      await mark('lead', firstLead);
      await hold(440);
      await page.mouse.move(887, 512);
      await page.mouse.wheel(0, 112);
      await hold(650);
      await page.mouse.wheel(0, -112);
      await hold(2000);
    });

    await page.evaluate(() => window.scrollTo(0, 0));
    await hold(180);
    await shot('02-overview', async mark => {
      await mark('baseline', q('.metric-strip'));
      await hold(2700);
      await mark('explorerClick', a('Open Priority Explorer'));
      await a('Open Priority Explorer').click();
      await ready(r('Scrollable ranked jurisdictions'));
      await hold(650);
    });

    const table = r('Scrollable ranked jurisdictions');
    const rows = table.locator('tbody tr');
    const resident = b('Gap per resident (PHP)');
    const cebu = a('Open case for Cebu City');
    const caseRoute = await cebu.getAttribute('href');
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot('03-ranking', async mark => {
      await mark('basis', resident);
      await mark('firstRow', rows.first());
      await hold(1510);
      await mark('residentClick', resident);
      await resident.click();
      await table.getByRole('columnheader', { name: 'Gap per resident', exact: true }).waitFor();
      await rows.nth(1).getByText('Caluya', { exact: true }).waitFor();
      await hold(460);
      await align(h('Ranked list'), 227, 'smooth');
      await mark('cebuLink', cebu);
      await mark('caluya', rows.nth(1));
      await hold(1390);
      await mark('caseClick', cebu);
      await cebu.click();
      await ready(h('Cebu City'));
      await hold(300);
    });

    const glance = r('At a glance insights');
    const sourceTab = role('tab', 'Source Provenance');
    const sources = role('tabpanel', 'Source Provenance');
    const filing = sources.getByText(/FY2024-LDRRMF-by-LGU.xlsx/).first();
    await shot('04-case', async mark => {
      await mark('glance', glance);
      await hold(3230);
      await align(sourceTab, 122, 'smooth');
      await mark('tab', sourceTab);
      await hold(270);
      await mark('sourceClick', sourceTab);
      await sourceTab.click();
      await ready(filing);
      await mark('filing', filing);
      await hold(650);
    });
    await align(sourceTab, 108);
    await shot('05-provenance', async mark => {
      await mark('tab', sourceTab);
      await mark('filing', filing);
      await mark('blgf', filing.locator('xpath=ancestor::li[1]/../..'));
      await hold(2550);
      await align(filing, 328, 'smooth');
      await mark('detail', filing);
      await hold(1680);
    });

    await go('/simulator', role('tab', 'Audit Capacity & Coverage'));
    const metrics = q('.sim-tab-panel[data-state="active"] .metric-strip');
    const capacityControls = q('[aria-label="Audit capacity controls"]');
    const queue = r('Simulated hearing queue preview');
    const fixed = () => capacityControls.locator('input, select').evaluateAll(items =>
      items.filter(input => input.id !== 'sim-capacity').map(input => [input.id, input.value]));
    await ready(queue);
    await shot('06-simulator', async mark => {
      await mark('metrics', metrics);
      await hold(2570);
      const inputs = await fixed();
      const before = await metrics.innerText();
      await mark('capacityClick', b('50 LGUs'));
      await b('50 LGUs').click();
      await metrics.getByText('Top-50 gap covered', { exact: true }).waitFor();
      await page.getByText('Observed snapshot · Read-only model', { exact: true }).waitFor();
      assert.deepEqual(await fixed(), inputs);
      takeScenario = [before, await metrics.innerText()];
      await hold(2800);
      await align(queue, 92, 'smooth');
      await mark('queue', queue);
      await hold(2360);
    });

    await go('/infrastructure', r('Infrastructure review case queue'));
    const search = role('searchbox', 'Search contracts');
    await search.fill('22GP0062');
    await b('Apply contract search').click();
    const contractRow = r('Infrastructure review case queue').getByRole('row').filter({ hasText: '22GP0062' }).first();
    await ready(contractRow);
    const dossier = q('.flood-dossier-page .page-header');
    await shot('07-dpwh', async mark => {
      await mark('row', contractRow);
      await hold(2070);
      const review = contractRow.getByRole('link', { name: 'Review case' });
      await mark('dossierClick', review);
      await review.click();
      await ready(dossier);
      assert.match(await dossier.innerText(), /22GP0062/);
      await mark('signals', r('At a glance contract insights'));
      await hold(2410);
      const evidence = h('Component and source evidence');
      await align(evidence, 195, 'smooth');
      await mark('evidence', evidence);
      await hold(1630);
    });

    await go(caseRoute, h('Cebu City'));
    const add = b('Add to Hearing Agenda');
    const editor = r('Case editor');
    await shot('08-shortlist', async mark => {
      await hold(440);
      await mark('shortlistClick', add);
      await add.click();
      await b(/In Hearing Agenda/).waitFor();
      await hold(830);
      await mark('agendaClick', a(/^Hearing Agenda/));
      await a(/^Hearing Agenda/).click();
      await ready(editor);
      await hold(580);
    });

    const follow = editor.locator('summary').filter({ hasText: /^Follow-ups/ }).first();
    await align(follow, 173);
    const question = role('group', 'Hearing questions').getByRole('checkbox').first();
    const request = role('group', 'Document requests').getByRole('checkbox').first();
    await shot('09-followups', async mark => {
      await hold(450);
      await mark('expandClick', follow);
      await follow.click();
      await question.waitFor();
      await hold(410);
      await mark('questionClick', question);
      await question.check();
      await hold(390);
      await mark('requestClick', request);
      await request.check();
      assert(await question.isChecked() && await request.isChecked());
      await hold(780);
      await align(b('Review packet'), 103, 'smooth');
      await mark('packetClick', b('Review packet'));
      await b('Review packet').click();
      await ready(r('Hearing document'));
      await hold(450);
    });

    const packet = r('Hearing document');
    const cebuInPacket = packet.getByRole('article', { name: 'Cebu City', exact: true });
    const packetSources = cebuInPacket.getByRole('heading', { name: 'Source provenance' }).locator('xpath=..');
    const packetQuestion = cebuInPacket.getByRole('heading', { name: 'Hearing questions' }).locator('xpath=..');
    const packetRequests = cebuInPacket.getByRole('heading', { name: 'Document requests' }).locator('xpath=..');
    assert.match(await packetSources.innerText(), /FY2024-LDRRMF-by-LGU\.xlsx/);
    await page.evaluate(() => window.scrollTo(0, 0));
    await hold(180);
    await shot('10-packet', async mark => {
      await mark('heading', h('Review packet'));
      await mark('case', cebuInPacket.locator('header').first());
      await hold(2080);
      await align(packetSources, 184, 'smooth');
      await mark('source', packetSources);
      await mark('question', packetQuestion);
      await mark('request', packetRequests);
      await hold(4430);
    });
    console.log('Scenario comparison', JSON.stringify(takeScenario));
  } finally {
    await browser.close();
  }
}

let takeScenario;
main().catch(error => { console.error(error); process.exitCode = 1; });
