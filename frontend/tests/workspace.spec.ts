import { expect, test as base } from "@playwright/test";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Locator, Page } from "@playwright/test";

const root = fileURLToPath(new URL("../../", import.meta.url));
const python = process.env.PYTHON || path.join(root, ".venv/bin/python");

async function startServer(directory: string, evidence = "") {
  const server = spawn(
    python,
    ["-m", "uvicorn", "suri_pondo.web:app", "--port", "0"],
    {
      cwd: root,
      env: {
        ...process.env,
        SURI_PONDO_DB: path.join(directory, "reviews.sqlite3"),
        SURI_PONDO_BUDGET_EVIDENCE: evidence,
      },
      stdio: ["ignore", "ignore", "pipe"],
    },
  );
  let log = "";
  const url = await new Promise<string>((resolve, reject) => {
    server.once("error", reject);
    server.once("exit", () => reject(Error(log)));
    server.stderr.on("data", (chunk) => {
      log += chunk;
      const listening = log.match(
        /Uvicorn running on (http:\/\/127\.0\.0\.1:\d+)/,
      );
      if (listening) resolve(listening[1]);
    });
  });
  return {
    url,
    stop: async () => {
      const exited = once(server, "exit");
      server.kill();
      await exited;
    },
  };
}

const test = base.extend<{}, { workspace: { url: string; dir: string } }>({
  workspace: [async ({}, use) => {
    const dir = await mkdtemp(path.join(tmpdir(), "suri-workspace-"));
    try {
      const server = await startServer(dir);
      try {
        await use({ url: server.url, dir });
      } finally {
        await server.stop();
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, { scope: "worker", timeout: 90_000 }],
});

async function download(page: Page, label: string) {
  const pending = page.waitForEvent("download");
  await page.getByRole("link", { name: label, exact: true }).click();
  return (await (await pending).path())!;
}

const desktop = { width: 1366, height: 768 };

function briefPath(year: number, region: string, province: string, lgu: string, type: string) {
  return "/case?" + new URLSearchParams({ id: JSON.stringify([year, region, province, lgu, type]) });
}

async function printA4(page: Page, directory: string, name: string) {
  const pdf = path.join(directory, name + ".pdf");
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: pdf, format: "A4", preferCSSPageSize: true });
  const info = execFileSync("pdfinfo", [pdf], { encoding: "utf8" });
  const printed = execFileSync("pdftotext", ["-layout", pdf, "-"], { encoding: "utf8" });
  await test.info().attach(name + " pdfinfo", { body: info, contentType: "text/plain" });
  await test.info().attach(name + " pdftotext", { body: printed, contentType: "text/plain" });
  expect(info, name).toMatch(/^Pages:\s+1$/m);
  expect(info, name).toMatch(/^Page size:\s+[\d.]+ x [\d.]+ pts \(A4\)$/m);
  return printed.replace(/\s+/g, " ");
}

test("Boliney and both flood dossiers retain their evidence on one A4 page each", async ({ page, workspace }) => {
  test.setTimeout(90_000);
  const { url, dir } = workspace;
  await page.setViewportSize(desktop);
  await page.goto(url + briefPath(2024, "CAR", "Abra", "Boliney", "Municipality"));
  await expect(page.getByRole("heading", { name: "Boliney", exact: true })).toBeVisible();
  const briefText = await printA4(page, dir, "boliney");
  for (const token of [
    "Local LDRRMF",
    "4,219,197.52",
    "500,000.00",
    "FY2023-LDRRMF-by-LGU.xlsx · Sheet By LGU",
    "FY2024-LDRRMF-by-LGU.xlsx · Sheet FY2024",
    "QUICK RESPONSE FUND",
    "State of Calamity",
    "below the 30% statutory allocation",
    "5-year STF check (RA 10121 §21)",
    "Hearing question",
    "Which activities were scheduled under the FY2024 program appropriation",
  ]) {
    expect(briefText).toContain(token);
  }

  for (const [id, office, componentCount] of [
    ["22GP0062", "Capiz 2nd District Engineering Office", 1],
    ["21K00294", "Region X", 2],
  ] as const) {
    await page.goto(url + "/infrastructure?contract=" + id);
    const header = page.locator(".case-brief .page-header");
    await expect(header.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 20_000 });
    await expect(header.getByText(id, { exact: true })).toBeVisible();
    const components = page.getByRole("table", { name: "Flood-control component rows" });
    const rows = components.locator("tbody tr");
    await expect(rows).toHaveCount(componentCount);
    await expect(rows.locator("td:nth-child(4)")).toHaveText(Array(componentCount).fill("2025-08-04"));
    await expect(page.locator(".case-brief")).toContainText("Payment data unavailable");
    await expect(page.locator(".case-brief")).not.toContainText(/Paid\s*₱\s*0/i);
    const dossier = await printA4(page, dir, id);
    for (const token of [
      id, "National DPWH", "Schedule finding", "Price vs. budget finding",
      "Component and source evidence", "Payment data unavailable",
      "2025-08-04", "2025-11-29", "Records requested from " + office,
    ]) {
      expect(dossier).toContain(token);
    }
    expect(dossier).not.toMatch(/Paid\s*₱\s*0/i);
  }
});

async function expectInsideOpeningViewport(locator: Locator, label: string) {
  await expect(locator).toBeVisible();
  const box = (await locator.boundingBox())!;
  expect(box.x, label).toBeGreaterThanOrEqual(0);
  expect(box.y, label).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, label).toBeLessThanOrEqual(desktop.width);
  expect(box.y + box.height, label).toBeLessThanOrEqual(desktop.height);
}

test("Overview ranks priority LGUs and opens the Explorer with a visible first case", async ({ page, workspace }) => {
  test.setTimeout(90_000);
  const { url } = workspace;
  await page.setViewportSize(desktop);
  await page.goto(url + "/decision-overview");
  const purpose = page.getByText(/Review national budgets, agency spending, public projects, and local disaster funds/);
  const national = page.getByRole("region", { name: "National oversight" });
  const metrics = page.getByLabel(/Published screening baseline/);
  const caveat = metrics.getByText(/Cash balance requires separate check/);
  const cta = page.getByRole("link", { name: "Open Priority Explorer", exact: true });
  const priority = page.getByRole("region", { name: "Priority leads" });
  const rankedNames = priority.locator(".lead-jurisdiction strong");
  const firstPriority = priority.locator(".overview-leads > li").first();

  await expect(page.getByRole("combobox", { name: "Review period" }).locator("option:checked")).toHaveText("FY2023–FY2024");
  await expect(metrics.getByText("213", { exact: true })).toBeVisible();
  await expect(metrics.getByText(/12\.6% of assessable/)).toBeVisible();
  await expect(metrics.getByText("1,686", { exact: true })).toBeVisible();
  await expect(metrics.getByText("₱11.07B", { exact: true })).toBeVisible();
  await expect(metrics.getByText("37", { exact: true })).toBeVisible();
  for (const [locator, label] of [
    [purpose, "Purpose statement"],
    [national, "National oversight evidence"],
  ] as const) {
    await expectInsideOpeningViewport(locator, label);
  }
  await expect(caveat).toBeVisible();
  await expect(firstPriority).toBeVisible();
  await expect(priority.getByRole("button", { name: "Largest reported gap", exact: true })).toHaveAttribute("aria-pressed", "true");
  const orderByPeso = await rankedNames.allTextContents();
  const ari = priority.getByRole("button", { name: "Gap / ARI (%)", exact: true });
  await ari.click();
  await expect(ari).toHaveAttribute("aria-pressed", "true");
  await expect(rankedNames).toHaveCount(orderByPeso.length);
  await expect(rankedNames).not.toHaveText(orderByPeso);

  await cta.click();
  await expect(page).toHaveURL(/\/explore(?:\?|$)/);
  const firstCase = page.getByRole("region", { name: "Scrollable ranked jurisdictions" }).locator("tbody tr").first();
  const action = firstCase.getByRole("link", { name: /^Open case for/ });
  await expectInsideOpeningViewport(firstCase, "First Explorer row");
  await expectInsideOpeningViewport(action, "First LGU case action");
  const name = await firstCase.locator('td[data-column="name"] strong').innerText();
  await action.click();
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
});

test("Priority Explorer keeps population counts and restores case focus on both return paths", async ({ page, workspace }) => {
  test.setTimeout(90_000);
  const { url } = workspace;
  await page.setViewportSize(desktop);
  await page.goto(url + "/explore");
  const result = page.getByRole("combobox", { name: "Result cohort" });
  const population = page.getByLabel("Population in the selected geography");
  const table = page.getByRole("region", { name: "Scrollable ranked jurisdictions" });

  for (const [value, total] of [
    ["Assessable", "1,686"],
    ["All results", "1,723"],
    ["Fell below 50%", "131"],
    ["Does not meet review rule", "1,473"],
    ["Unable to assess", "37"],
  ]) {
    await result.selectOption(value);
    await expect(result).toHaveValue(value);
    await expect(page.getByText(total + " matching LGUs", { exact: false })).toBeVisible();
    for (const count of ["1,723", "1,686", "213", "37"]) {
      await expect(population.getByText(count, { exact: true })).toBeVisible();
    }
  }

  for (const method of ["link", "history"]) {
    await result.selectOption("Fell below 50%");
    const ari = page.getByRole("button", { name: "Gap / Regular income (%)" });
    await ari.click();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    const pager = page.getByText(/^Page 2 of /);
    await expect(pager).toBeVisible();
    const row = table.locator("tbody tr").nth(1);
    const caseName = await row.locator('td[data-column="name"] strong').innerText();
    const trigger = table.getByRole("link", { name: `Open case for ${caseName}`, exact: true });
    const queueUrl = page.url();
    await trigger.press("Enter");
    await expect(page).toHaveURL(/\/case\?id=/);
    await expect(page.getByRole("heading", { name: caseName, exact: true })).toBeVisible();
    await page.getByText("Detailed Fiscal Figures, Population & ARI Tables").click();
    await expect(page.getByRole("heading", { name: "ARI Fiscal Composition" })).toBeVisible();
    await expect(page.locator(".brief-ari-composition").getByText("NTA", { exact: true })).toBeVisible();
    const composition = page.locator(".brief-context-panel").filter({ has: page.getByRole("heading", { name: "ARI Fiscal Composition" }) });
    await composition.getByRole("button", { name: /^Source:.*FY2024$/ }).hover();
    await expect(page.getByRole("tooltip")).toContainText(/By-LGU-ARI-and-Dependencies-2024.xlsx · sheet/);
    await page.keyboard.press("Escape");
    await page.getByRole("tab", { name: "Original filings" }).click();
    const workbook = page.getByRole("tabpanel", { name: "Original filings" }).getByRole("listitem").filter({ hasText: "FY2024-LDRRMF-by-LGU.xlsx" });
    await expect(workbook).toContainText(/Sheet FY2024/);

    if (method === "link") await page.getByRole("link", { name: "Back to Priority Explorer" }).press("Enter");
    else await page.goBack();
    await expect(page).toHaveURL(queueUrl);
    await expect(result).toHaveValue("Fell below 50%");
    await expect(ari).toHaveAttribute("aria-pressed", "true");
    await expect(pager).toBeVisible();
    await expect(trigger, `Restores case focus via ${method}`).toBeFocused();
    await page.goto(url + "/explore");
  }
});

test("LGU brief timeline matches cited AIP activities by identity and fiscal year", async ({ page, workspace }) => {
  test.setTimeout(90_000);
  const { url } = workspace;
  const timeline = page.getByRole("region", { name: "Budget Calendar & AIP Evidence" });

  await page.setViewportSize({ width: 375, height: 810 });
  await page.goto(url + briefPath(2024, "Region IX", "Zamboanga Del Sur", "Molave", "Municipality"));
  const timelineTab = page.getByRole("tab", { name: "Budget Calendar & AIP" });
  await expect(timelineTab).toBeVisible();
  await expect(page.locator("[inert] .case-brief")).toHaveCount(0);
  await timelineTab.press("Enter");
  await expect(timelineTab).toBeFocused();
  await expect(timelineTab).toHaveAttribute("aria-selected", "true");
  await expect(timeline.getByRole("heading", { name: "Budget Calendar & AIP Evidence" })).toBeVisible();
  expect(await timeline.evaluate((section) => section.scrollWidth))
    .toBe(await timeline.evaluate((section) => section.clientWidth));
  await expect(timeline).toContainText("August 15");
  await expect(timeline).toContainText("By October 16");
  await expect(timeline).toContainText("Oct 2024 – Dec 2024");
  await expect(timeline).toContainText("₱4,648,640.79 planned");
  await expect(timeline).toContainText("Road concreting at Barangay Sudlon");
  await expect(timeline).toContainText("₱3,800,000.00 planned");
  await expect(timeline.getByRole("link", { name: /5th Supplemental AIP/ }))
    .toHaveAttribute("href", /^https:\/\/www\.molave\.gov\.ph\/.*#page=8$/);
  await expect(timeline).toContainText("These selected entries document planned activities.");
  await expect(timeline).toContainText("Funding may combine LDRRMF and other sources.");
  await expect(timeline).toContainText("Selected Annual Investment Program (AIP) entries");
  const filings = timeline.getByRole("link", { name: "BLGF filing figures and workbook sources" });
  await filings.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#brief-fiscal-figures"))
    .toBeFocused();
  const reportedFigures = page.getByRole("table", { name: "Reported fiscal figures" });
  await expect(reportedFigures).toBeVisible();
  const latestTotal = reportedFigures.getByRole("row", { name: /^2024 TOTAL / });
  await expect(latestTotal.getByRole("cell", { name: /₱14,125,353\.00.*\(4\.19% of actual ARI\)/ })).toBeVisible();
  await expect(page.getByText(/indicative proxy below the 5%/)).toHaveCount(0);

  await page.goto(url + briefPath(2025, "Region I", "La Union", "La Union", "Province"));
  await timelineTab.click();
  await expect(timeline).toContainText("Purchase of emergency/trauma bags");
  await expect(timeline).toContainText("₱50,000.00 planned");
  await expect(timeline).toContainText("These selected entries document planned activities.");
  await expect(timeline).toContainText("Selected Annual Investment Program (AIP) entries");
  await expect(timeline.getByRole("link", { name: /CY 2025 AIP/ }))
    .toHaveAttribute("href", /^https:\/\/launion\.gov\.ph\/.*#page=33$/);

  await page.goto(url + briefPath(2024, "Region I", "La Union", "La Union", "Province"));
  await timelineTab.click();
  await expect(timeline.getByText(/^This workspace has no Annual Investment Program \(AIP\) entries for this LGU and fiscal year\./)).toHaveCount(2);
  await expect(timeline.getByText("Purchase of emergency/trauma bags")).toHaveCount(0);

  await page.goto(url + briefPath(2024, "CAR", "Abra", "Boliney", "Municipality"));
  await timelineTab.click();
  await expect(timeline.getByText(/^This workspace has no Annual Investment Program \(AIP\) entries for this LGU and fiscal year\./)).toHaveCount(2);
  await expect(timeline.getByRole("row", { name: /^FY2024 / })
    .getByRole("cell", { name: "₱500,000.00", exact: true })).toBeVisible();
  await expect(timeline.getByText("Acquisition of one dump truck")).toHaveCount(0);
});

test("LGU project cross-check shows sourced progress and carries open records into the hearing agenda", async ({ page, workspace }) => {
  const { url } = workspace;
  await page.setViewportSize(desktop);
  await page.goto(url + briefPath(2024, "Region IX", "Zamboanga Del Sur", "Molave", "Municipality"));
  await page.getByRole("button", { name: "Project cross-check", exact: true }).click();
  const panel = page.getByRole("tabpanel", { name: "Project cross-check" });
  const figures = panel.getByLabel("FY2024 BLGF disaster program filing");
  await expect(figures).toContainText("₱4,800,345.26");
  await expect(figures).toContainText("51.5%");
  await expect(panel.getByRole("heading", { name: "Road concreting at Barangay Sudlon" })).toBeVisible();
  await expect(panel).toContainText("₱3,800,000.00");
  await expect(panel).toContainText("Continuing LDRRMF appropriation from FY2020–2023");
  await expect(panel).toContainText("Ongoing with time suspension as of August 2025");
  await expect(panel.getByRole("progressbar", { name: "Reported physical progress" })).toHaveAttribute("value", "10");
  await expect(panel.getByText("Payment evidence unavailable", { exact: true })).toBeVisible();
  await expect(panel.getByRole("link", { name: "Supplemental AIP" })).toHaveAttribute("href", /^https:\/\/www\.molave\.gov\.ph\/.*#page=8$/);
  await expect(panel.getByRole("link", { name: "Municipal Engineer report · p. 4, item 22" })).toHaveAttribute("href", /^https:\/\/www\.molave\.gov\.ph\/.*#page=4$/);

  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 810 });
    await expect.poll(() => panel.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
  }
  await page.setViewportSize(desktop);
  await page.getByRole("button", { name: "Add to Hearing Agenda", exact: true }).click();
  await page.getByRole("link", { name: /Customize in Hearing Agenda/ }).click();
  const editor = page.getByRole("region", { name: "Case editor" });
  await expect(editor.getByRole("heading", { name: "Molave", exact: true })).toBeVisible();
  await editor.locator("summary").filter({ hasText: /^Follow-ups/ }).click();
  const request = editor.getByRole("checkbox", { name: /Request the Sudlon road obligation register/ });
  await request.check();
  await page.getByRole("button", { name: "Review packet" }).click();
  await expect(page.getByRole("region", { name: "Hearing document" })).toContainText("Request the Sudlon road obligation register, payment vouchers and LDRRMF ledger entries");

  for (const path of [
    briefPath(2025, "Region IX", "Zamboanga Del Sur", "Molave", "Municipality"),
    briefPath(2024, "CAR", "Abra", "Boliney", "Municipality"),
  ]) {
    await page.goto(url + path);
    await page.getByRole("tab", { name: "Project cross-check" }).press("Enter");
    await expect(panel).toContainText("No matched project records are available for this LGU and fiscal year.");
    await expect(panel.getByText("Road concreting at Barangay Sudlon")).toHaveCount(0);
  }
});

function readCsv(csv: string): { headers: string[]; rows: Record<string, string>[] } {
  return JSON.parse(execFileSync(python, [
    "-c",
    [
      "import csv, json, sys",
      "with open(sys.argv[1], encoding='utf-8-sig', newline='') as file:",
      "    reader = csv.DictReader(file)",
      "    print(json.dumps(dict(headers=reader.fieldnames, rows=list(reader))))",
    ].join("\n"),
    csv,
  ], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 }));
}

test("Brief presents flagged, outside-rule, missing and outlier cases with evidence", async ({ page, workspace }) => {
  test.setTimeout(90_000);
  const { url, dir } = workspace;
  await page.setViewportSize(desktop);
  const open = async (...identity: Parameters<typeof briefPath>) => {
    await page.goto(url + briefPath(...identity));
    await expect(page.getByRole("heading", { name: identity[3], exact: true })).toBeVisible();
  };
  const brief = page.locator(".case-brief");
  await open(2024, "CAR", "Abra", "Boliney", "Municipality");
  await expect(brief.locator(".page-header")).toContainText("Needs document review");
  await page.getByText("Detailed Fiscal Figures, Population & ARI Tables").click();
  const composition = brief.locator(".brief-ari-composition");
  await expect(composition.locator("div").filter({ has: page.getByText("NTA", { exact: true }) })).toContainText("99.76%");
  await expect(composition.locator("div").filter({ hasText: "Locally Sourced Revenue" })).toContainText("0.24%");
  const statutory = brief.locator(".brief-exact-question");
  await statutory.getByText("Statutory reconciliation notes & full question", { exact: true }).click();
  await expect(statutory.getByText(/QRF appropriation is .*below the 30% statutory allocation/)).toBeVisible();
  await expect(statutory.getByText(/^5-year STF check \(RA 10121 §21\)/)).toBeVisible();

  await open(2024, "Region V", "Camarines Sur", "Goa", "Municipality");
  await expect(brief.locator(".page-header")).toContainText("Reached 50% cutoff");

  await page.goto(url + "/agenda?" + new URLSearchParams({ q: "Parañaque City", result: "All results" }));
  const parañaque = page.getByRole("region", { name: "Scrollable ranked jurisdictions" })
    .getByRole("row").filter({ has: page.getByText("Parañaque City", { exact: true }) });
  await expect(parañaque).toContainText("221.0%");
  await expect(parañaque.locator('td[data-column="status"] .badge-neutral')).toContainText("Reached 50% cutoff");
  await expect(parañaque.locator("td").filter({ hasText: "221.0%" }).locator(".util-meter-neutral")).toHaveCount(1);
  await expect(parañaque.locator("td").filter({ hasText: "221.0%" }).locator(".util-meter-ok")).toHaveCount(0);
  await expect(parañaque.locator(".badge-ok")).toHaveCount(0);

  await open(2019, "Region VII", "Cebu", "Bantayan", "Municipality");
  await expect(brief.locator(".page-header")).toContainText("Unable to assess");
  await expect(brief.getByText(/Check the cited BLGF worksheets for missing filings or duplicate entries/).first()).toBeVisible();

  await open(2025, "CAR", "Mountain Province", "Sagada", "Municipality");
  await expect(brief.locator(".page-header")).toContainText("Needs document review");
  await page.getByText("Detailed Fiscal Figures, Population & ARI Tables").click();
  await expect(brief.getByText("ARI composition unavailable", { exact: true })).toBeVisible();
  const latestProgram = brief.getByRole("table", { name: "Reported fiscal figures" }).getByRole("row", { name: /^2025 70% LDRRMF/ });
  await expect(latestProgram.getByRole("cell", { name: "0.0%", exact: true })).toBeVisible();

  await open(2024, "Region VII", "Cebu", "Cebu City", "City");
  const chart = page.getByRole("region", { name: "Historical utilization chart" });
  for (let year = 2018; year <= 2025; year++) {
    await expect(chart.locator("svg").getByText("FY" + year + (year === 2025 ? "*" : ""), { exact: true })).toBeVisible();
  }
  await brief.getByRole("button", { name: /FY2025 preliminary · coverage notes/ }).hover();
  await expect(page.getByRole("tooltip")).toContainText(/Breaks indicate excluded years: FY2021/);
  await page.keyboard.press("Escape");
  const plotted = chart.locator('path[data-series-id]:not([data-series-id="over-100"])[fill="none"]');
  await expect(plotted).toHaveAttribute("d", /M.*M/);
  await expect(brief.getByLabel("Outlier reconciliation")).toContainText("426.9%");
  await expect(brief.getByLabel("Outlier reconciliation")).toContainText("120%");
  await expect(brief.locator("form")).toHaveCount(0);
  expect((await page.request.post(url + "/api/reviews")).status()).toBe(405);
  await expect(stat(path.join(dir, "reviews.sqlite3"))).rejects.toHaveProperty("code", "ENOENT");
});

test("Priority Explorer exports every matching case across pages and preserves headers for empty filters", async ({ page, workspace }) => {
  test.setTimeout(90_000);
  const { url } = workspace;
  await page.setViewportSize(desktop);
  await page.goto(url + "/explore");
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page.getByRole("combobox", { name: "Region", exact: true }).selectOption("CAR");
  await page.getByRole("combobox", { name: "Province", exact: true }).selectOption("Abra");
  await page.getByRole("combobox", { name: "LGU type", exact: true }).selectOption("Municipality");
  await page.getByRole("button", { name: "Close filters" }).click();
  await page.getByRole("combobox", { name: "Result cohort" }).selectOption("Assessable");
  await page.getByRole("button", { name: "Gap / Regular income (%)" }).click();
  const table = page.getByRole("region", { name: "Scrollable ranked jurisdictions" });
  const readGrid = () => table.locator("tbody tr").evaluateAll((rows) => rows.map((row) => {
    const value = (selector: string) => row.querySelector(selector)?.textContent?.trim();
    return [
      value('td[data-column="name"] strong'),
      value('td[data-column="utilization"] > span'),
      value('td[data-column="normalized"] strong'),
      value('td[data-column="gap"]'),
      value('td[data-column="status"] .badge'),
    ];
  }));
  await expect(page.getByText("Page 1 of 2")).toBeVisible();
  const initialRows = await readGrid();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await table.getByRole("checkbox", { name: /Select .* for comparison/ }).last().check();
  const displayed = [...initialRows, ...(await readGrid())];
  const csv = readCsv(await download(page, "Export CSV"));
  expect(csv.rows).toHaveLength(27);
  const pct = (value: string, decimals: number, fallback = "N/A") => value ? Number(value).toFixed(decimals) + "%" : fallback;
  const exactPesos = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });
  const displayResult = (result: string) =>
    result === "Meets review rule" ? "Needs document review"
      : result === "Does not meet review rule" ? "Reached 50% cutoff"
        : result;
  expect(csv.rows.map((row) => [
    row["LGU NAME"], `${pct(row["Earlier %"], 1)} → ${pct(row["Latest %"], 1)}`,
    pct(row["Gap / ARI (%)"], 2, "Unavailable"),
    row["Program gap (PHP)"] ? exactPesos.format(Number(row["Program gap (PHP)"])) : "Unavailable",
    displayResult(row.Result),
  ])).toEqual(displayed);
  for (const row of csv.rows) {
    expect([row.REGION, row.PROVINCE, row["LGU TYPE"]]).toEqual(["CAR", "Abra", "Municipality"]);
  }
  await page.getByRole("searchbox", { name: "Search", exact: true }).fill("no such test municipality");
  await expect(page.getByText("No jurisdictions match this cohort and filter combination.")).toBeVisible();
  expect(readCsv(await download(page, "Export CSV"))).toEqual({ headers: csv.headers, rows: [] });
});

test("Coverage explains exclusions and Sources searches and exports workbook provenance", async ({ page, workspace }) => {
  test.setTimeout(90_000);
  const { url } = workspace;
  await page.setViewportSize(desktop);
  await page.goto(url + "/coverage");
  await expect(page.getByRole("heading", { name: "Adjacent-year screening" })).toBeVisible();
  await expect(page.getByRole("table", { name: "Adjacent-year screening" }).locator("tbody tr")).toHaveCount(7);
  await expect(page.getByRole("table", { name: "Period exclusion reasons" })).toBeVisible();
  await expect(page.getByText(/Unable-to-assess records.*never count as passing/i)).toBeVisible();
  await expect(page.locator("svg").getByText("2024–2025", { exact: true }).first()).toBeVisible();

  await page.goto(url + "/sources");
  await expect(page.getByRole("heading", { name: "Source filings" })).toBeVisible();
  await expect(page.locator('[aria-label="Source filing summary"] svg')).toHaveCount(0);
  const dataset = page.getByRole("combobox", { name: "Dataset", exact: true });
  await dataset.selectOption("LDRRMF");
  const search = page.getByRole("searchbox", { name: /Search LGU, province, workbook, or sheet/ });
  const workbook = "FY2024-LDRRMF-by-LGU.xlsx";
  await search.fill(workbook);
  const table = page.getByRole("table", { name: "LDRRMF source filings" });
  await expect(table.locator("tbody tr").first()).toContainText(workbook);
  await expect(table.getByRole("columnheader", { name: "col_0", exact: true })).toHaveCount(0);
  const filtered = readCsv(await download(page, "Export LDRRMF filings"));
  expect(filtered.rows.length).toBeGreaterThan(25);
  expect(new Set(filtered.rows.map((row) => row.source_file))).toEqual(new Set([workbook]));
  const filing = filtered.rows[0];
  for (const value of [filing["LGU NAME"], filing.PROVINCE, filing.REGION, filing.source_file, filing.source_sheet]) {
    await expect(table.locator("tbody tr").first()).toContainText(value);
  }
  const sheet = filtered.rows[0].source_sheet;
  await search.fill(sheet);
  await expect(table.locator("tbody tr").first()).toContainText(sheet);
  expect(readCsv(await download(page, "Export LDRRMF filings")).rows.every(
    (row) => ["LGU NAME", "PROVINCE", "source_file", "source_sheet"].some(
      (column) => row[column]?.toLowerCase().includes(sheet.toLowerCase()),
    ),
  )).toBe(true);

  await search.clear();
  for (const name of ["LDRRMF", "ARI"]) {
    await dataset.selectOption(name);
    const csv = await download(page, "Export " + name + " filings");
    execFileSync(python, [
      "-c",
      [
        "import pandas as pd, sys",
        "from suri_pondo.panels import FILES",
        "expected = pd.read_parquet(FILES[sys.argv[1]]).to_csv(index=False).encode('utf-8-sig')",
        "assert open(sys.argv[2], 'rb').read() == expected",
      ].join("\n"),
      name,
      csv,
    ], { cwd: root });
  }
});

test("First visit plays the TATAG-PONDO liquid-fill intro once per tab", async ({ page, workspace }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    const progressValues = new Set<number>();
    new MutationObserver((records) => {
      for (const { target } of records) {
        if (target instanceof HTMLProgressElement && target.closest(".tatag-preloader")) {
          if (target.value > 0 && target.value < 100) progressValues.add(target.value);
        }
      }
      document.documentElement.dataset.introSteps = String(progressValues.size);
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["value"] });
  });

  const html = page.locator("html");
  const intro = page.locator(".tatag-preloader");
  const home = page.getByRole("heading", { name: "Badyet para sa Bayan", exact: true });
  await page.goto(workspace.url);
  await expect.poll(async () => Number(await html.getAttribute("data-intro-steps")), { timeout: 5_000 }).toBeGreaterThan(1);
  await expect(intro).toHaveCount(0);
  await expect(home).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("tatag:booted"))).toBe("1");

  await page.reload();
  await expect(home).toBeVisible();
  await expect(intro).toHaveCount(0);
  expect(Number(await html.getAttribute("data-intro-steps"))).toBe(0);
});

test("Reduced motion opens the dashboard without the startup intro", async ({ page, workspace }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(workspace.url);
  await expect(page.getByRole("heading", { name: "Badyet para sa Bayan", exact: true })).toBeVisible();
  await expect(page.locator(".tatag-preloader")).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem("tatag:booted"))).toBeNull();
});

test("The home dashboard shares the workspace and preserves dashboard and filter links", async ({ page, workspace }) => {
  const { url } = workspace;
  await page.setViewportSize(desktop);
  await page.goto(url);
  const home = page.getByRole("heading", { name: "Badyet para sa Bayan", exact: true });
  await expect(home).toBeVisible();
  await expect(page.locator(".main-stage .public-dashboard .metric-strip")).toContainText("213");
  await expect(page.getByRole("link", { name: "Badyet para sa Bayan", exact: true })).toHaveAttribute("aria-current", "page");

  await page.getByLabel("Saklaw ng ulat").selectOption("2025");
  await expect(page).toHaveURL(url + "/?year=2025");
  await expect(page.locator(".public-dashboard .metric-strip")).toContainText("199");
  await page.getByRole("button", { name: "Porsiyento" }).click();
  await expect(page.getByRole("button", { name: "Porsiyento" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: "Gabay sa badyet", exact: true }).click();
  await page.locator("summary").filter({ hasText: "Ano ang procurement?" }).press("Enter");
  await expect(page.getByText(/pagbili ng rescue boat/)).toBeVisible();

  await page.getByRole("link", { name: "Decision Overview", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Decision Overview", exact: true })).toBeVisible();
  await page.getByLabel("Review period").selectOption("2025");
  await expect(page).toHaveURL(url + "/decision-overview?year=2025");
  await page.getByRole("link", { name: "Badyet para sa Bayan", exact: true }).click();
  await expect(page).toHaveURL(url + "/");
  await expect(home).toBeVisible();

  await page.goto(url + "/public?year=2025#balita");
  await expect(home).toBeVisible();
  await expect(page.getByLabel("Saklaw ng ulat")).toHaveValue("2025");
  await expect(page.locator("#balita")).toBeInViewport();
  await page.goto(url + "/?q=Boliney&year=2024");
  await expect(page.getByRole("heading", { name: "Priority Explorer", exact: true })).toBeVisible();
  await expect(page.getByRole("searchbox", { name: "Search" })).toHaveValue("Boliney");
});

test("Workspace routes fit both desktop and mobile viewports", async ({ page, workspace }) => {
  test.setTimeout(110_000);
  const { url } = workspace;
  for (const [route, ready] of [
    ["/", () => page.getByRole("heading", { name: "Badyet para sa Bayan", exact: true })],
    ["/decision-overview", () => page.getByRole("link", { name: "Open Priority Explorer", exact: true })],
    ["/explore", () => page.getByRole("region", { name: "Scrollable ranked jurisdictions" })],
    ["/infrastructure", () => page.getByRole("table", { name: "Infrastructure records" })],
    ["/flood-contracts", () => page.getByRole("region", { name: "Infrastructure review case queue" })],
    ["/fiscal-context", () => page.getByRole("columnheader", { name: "FY2026 Allotment" })],
    ["/data-methods?tab=coverage", () => page.getByRole("table", { name: "Period exclusion reasons" })],
    ["/data-methods?tab=filings", () => page.getByRole("table", { name: "LDRRMF source filings" })],
  ] as const) {
    await page.setViewportSize(desktop);
    await page.goto(url + route);
    await expect(ready()).toBeVisible();
    for (const viewport of [desktop, { width: 390, height: 844 }]) {
      await page.setViewportSize(viewport);
      await expect.poll(() => page.evaluate(() =>
        document.documentElement.scrollWidth - window.innerWidth,
      ), { message: route + " at " + viewport.width + "px" }).toBeLessThanOrEqual(0);
    }
  }
});

test("interactive simulator cutoff, spotlight search, and rapid case triage", async ({ page, workspace }) => {
  test.setTimeout(90_000);
  page.setDefaultTimeout(10_000);
  const { url } = workspace;
  await page.goto(url + "/decision-overview");
  await expect(
    page.getByRole("heading", { name: "Decision Overview" }),
  ).toBeVisible();

  // Switch threshold sensitivity to 40% via the cutoff tile group
  const sensitivityGroup = page.getByRole("group", { name: "Sensitivity cutoff" });
  await sensitivityGroup.getByRole("button", { name: /<40% spent/ }).click();
  await expect(page.getByText(/140 LGUs.*below 40% in both years/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: /cases change cohort/ }),
  ).toBeVisible();

  // Open global Spotlight search with Ctrl+K and jump to Boliney
  await page.keyboard.press("Control+k");
  const searchBox = page.getByRole("combobox", { name: "Search LGUs" });
  const opener = page.getByRole("button", { name: "Search LGUs" });
  await expect(searchBox).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await opener.press("Enter");
  await expect(searchBox).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
  await opener.press("Enter");
  await expect(searchBox).toBeVisible();
  await searchBox.fill("Boliney");
  await expect(
    page.getByRole("option", { name: /Boliney/i }).first(),
  ).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Boliney", exact: true }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Next flagged LGU" }).click();
  await expect(page.locator(".case-brief h1")).not.toHaveText("Boliney");

  // Filter explorer via Search input and verify CSV matches
  await page
    .getByRole("link", { name: "Priority Explorer", exact: true })
    .click();
  await page.getByRole("searchbox", { name: "Search" }).fill("Boliney");
  await expect(page.getByText(/1 matching LGU\b/)).toBeVisible();
  const filteredCsv = await readFile(
    await download(page, "Export CSV"),
    "utf8",
  );
  expect(filteredCsv).toContain("Boliney");
  expect(filteredCsv.trim().split("\n")).toHaveLength(2);

  // Inspect the two source identities and the evidence gaps behind a single-year decline.
  await page.goto(url + "/decision-overview");
  await page.getByRole("tab", { name: /Identity splits/i }).click();
  const splitsPanel = page.getByRole("tabpanel", { name: /Identity splits/i });
  await expect(splitsPanel).toBeVisible();
  await splitsPanel.getByRole("link", { name: "Ozamiz City", exact: true }).click();
  await expect(
    page.getByText("Potential spelling-split filing detected"),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Ozamis City", exact: true }),
  ).toBeVisible();

  await page.goto(url + "/decision-overview");
  await page.getByRole("tab", { name: /Fell below 50%/i }).click();
  const declinesPanel = page.getByRole("tabpanel", { name: /Fell below 50%/i });
  await expect(declinesPanel).toContainText("LGUs fell from at least 50% to below 50%");
  await page.getByRole("tab", { name: /Multi-year trend/i }).click();
  await expect(
    page.getByRole("tabpanel", { name: /Multi-year trend/i }).locator(".MuiChartsSurface-root svg"),
  ).toHaveCount(1);
  await page.getByRole("tab", { name: /Fell below 50%/i }).click();
  await declinesPanel.getByRole("link", { name: "Goa", exact: true }).click();
  await expect(page.locator(".case-brief .page-header")).toContainText(
    "Reached 50% cutoff",
  );
  await expect(page.getByText(/^Reported program utilization fell below 50% in FY2024/)).toBeVisible();
  await expect(page.getByText(/Compare the decline with the annual work plan, procurement milestones/)).toBeVisible();
  await expect(page.locator(".case-brief form")).toHaveCount(0);
});

test("Default Budget Flow shows statutory allotments and stays usable when boundaries fail", async ({ page, workspace }) => {
  test.setTimeout(90_000);
  const { url } = workspace;
  await page.setViewportSize(desktop);
  await page.goto(url + "/budget-flow");
  const budget = page.locator(".budget-flow");
  await expect(budget.getByText(/FY2026 National Tax Allotment · Statutory LGU allotments/)).toBeVisible();
  await expect(budget.getByText(/Direct LGU releases/i)).toHaveCount(0);
  const evidence = budget.getByText("No release or receipt records are included for this selection", { exact: false });
  await expect(evidence).toBeVisible();
  await expect(evidence).toContainText("0 of 83 LGUs with evidence");
  await expect(budget.locator(".visual-donut-legend")).toHaveCount(0);
  const table = budget.getByRole("region", { name: "LGU breakdown table" });
  await expectInsideOpeningViewport(table.getByRole("columnheader", { name: "FY2026 Allotment" }), "FY2026 Allotment column");

  const tier = budget.getByRole("combobox", { name: "LGU type", exact: true });
  const legend = budget.getByRole("list", { name: "Map legend" });
  for (const [kind, firstBand, lastBand] of [
    ["Province", "₱2B", "₱5B"],
    ["City", "₱1B", "₱2B"],
    ["Municipality", "₱150M", "₱350M"],
    ["Barangay", "₱3M", "₱6M"],
  ]) {
    await tier.selectOption(kind);
    await expect(legend.getByRole("listitem").nth(1)).toHaveText("Over ₱0 to under " + firstBand);
    await expect(legend.getByRole("listitem").nth(4)).toHaveText(lastBand + " and up");
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/budget-flow/map?*", (route) => route.abort());
  await page.goto(url + "/budget-flow");
  await expect(budget.getByText("Boundaries are unavailable. Select an LGU in the table.")).toBeVisible();
  const map = budget.getByRole("region", { name: "Budget Flow map" });
  expect((await table.boundingBox())!.y).toBeLessThan((await map.boundingBox())!.y);
  const firstPage = await table.locator("tbody button").first().innerText();
  await table.getByRole("button", { name: "Next", exact: true }).click();
  await expect(table.getByText(/^Page 2 of /)).toBeVisible();
  const firstRow = table.locator("tbody button").first();
  await expect(firstRow).not.toHaveText(firstPage);
  const name = await firstRow.innerText();
  await firstRow.click();
  const detail = budget.getByRole("region", { name: "Selected LGU" });
  await expect(detail.getByRole("heading", { name, exact: true })).toBeVisible();
  await detail.getByRole("button", { name: "View municipalities" }).click();
  await expect(tier).toHaveValue("Municipality");
  await expect(table.locator("tbody button").first()).toBeVisible();
  await expect(budget.getByText("Boundaries are unavailable. Select an LGU in the table.")).toBeVisible();
});

test("Budget Flow map and read-only allotment reconciliation", async ({
  page,
}) => {
  test.setTimeout(75_000);
  page.setDefaultTimeout(10_000);
  const dir = await mkdtemp(path.join(tmpdir(), "suri-budget-"));
  const evidence = path.join(dir, "evidence.json");
  await writeFile(
    evidence,
    JSON.stringify({
      year: 2026,
      lgu: {
        "Provinces-2": {
          receipt: { centavos: 0, date: "2026-07-05", reference: "Test zero receipt" },
        },
        "Provinces-3": {
          release: { centavos: 100000000, date: "2026-07-04", reference: "Test earlier cutoff" },
          receipt: { centavos: 75000000, date: "2026-07-05", reference: "Test later cutoff" },
        },
        "Barangays-41": {
          release: {
            centavos: 100000000,
            date: "2026-07-05",
            reference: "Test release record",
          },
          receipt: {
            centavos: 75000000,
            date: "2026-07-05",
            reference: "Test receipt record",
          },
          finding: {
            status: "Confirmed non-compliance",
            rule: "Test reconciliation requirement",
            reason: "Verified missing report at deadline",
            office: "Test Treasurer",
            due: "2026-07-10",
            reference: "Test signed finding",
          },
        },
      },
    }),
  );
  const server = await startServer(dir, evidence);
  try {
    await page.goto(server.url);
    await page.getByRole("link", { name: "Map & Fiscal Context", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Map & Fiscal Context", exact: true }),
    ).toBeVisible();
    await expect(
      page.locator('[aria-label="Budget Flow visual summary"] .MuiChartsSurface-root svg'),
    ).toHaveCount(1);
    await expect(
      page
        .getByRole("region", { name: "LGU boundaries map" })
        .locator("path.leaflet-interactive"),
    ).toHaveCount(82);

    const search = page.getByRole("searchbox", { name: "Search LGU", exact: true });
    await search.fill("Metro Manila");
    await page
      .getByRole("button", { name: "Metro Manila", exact: true })
      .click();
    await expect(
      page.getByText(/Statutory note \(RA 7924 \/ DBM LBM No\. 92-B\)/),
    ).toBeVisible();
    const chart = page.locator(".bf-detail-chart");
    await expect(chart.getByText("Released · No record", { exact: true })).toBeVisible();
    await expect(chart.getByText("Received · ₱0", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "View cities" }).click();
    await expect(page.getByText("16 records")).toBeVisible();

    await page
      .getByRole("combobox", { name: "LGU type", exact: true })
      .selectOption("Province");
    await page
      .getByRole("combobox", { name: "Region", exact: true })
      .selectOption("Cordillera Administrative Region (CAR)");
    await page
      .getByRole("combobox", { name: "Province", exact: true })
      .selectOption("Abra");
    const map = page.getByRole("region", { name: "LGU boundaries map" });
    await expect(map.locator("path.leaflet-interactive")).toHaveCount(1);
    await map.locator("path.leaflet-interactive").dispatchEvent("click");
    await expect(
      page.getByRole("region", { name: "Selected LGU", exact: true }).getByRole("heading", { name: "Abra", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Abra", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("region", { name: "Selected LGU" }))
      .toContainText("Unavailable — different statement cutoffs");
    await expect(
      page.getByRole("button", { name: "View cities" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "View municipalities" }).click();
    await search.fill("Boliney");
    await page
      .getByRole("button", { name: "Boliney", exact: true })
      .press("Enter");
    await page.getByRole("button", { name: "View barangays" }).click();
    await expect(map.locator("path.leaflet-interactive")).toHaveCount(8);
    await page
      .getByRole("combobox", { name: "Compliance", exact: true })
      .selectOption("Confirmed non-compliance");
    await page.getByRole("combobox", { name: "Map shows" }).selectOption("compliance");
    await expect(map.locator("path.leaflet-interactive")).toHaveAttribute(
      "fill",
      "#8f3d3d",
    );
    await map.locator("path.leaflet-interactive").dispatchEvent("click");
    const detail = page.getByRole("region", { name: "Selected LGU" });
    await expect(detail.getByRole("heading", { name: "Poblacion" })).toBeVisible();
    await expect(detail.locator(".bf-detail-chart .MuiChartsSurface-root svg")).toHaveCount(1);
    await expect(
      detail.getByText("Partial receipt", { exact: false }),
    ).toBeVisible();
    await expect(detail).toContainText("Release less receipt ₱250,000");
    await expect(detail.getByText(/Test signed finding/)).toBeVisible();
    await expect(
      detail.getByRole("link", { name: /DBM workbook, Barangays row 41/ }),
    ).toBeVisible();
    await expect(detail.locator("form")).toHaveCount(0);
    expect((await page.request.post(server.url + "/api/budget-flow/lgu/Barangays-41/reviews")).status()).toBe(405);
    await expect(stat(path.join(dir, "reviews.sqlite3"))).rejects.toHaveProperty("code", "ENOENT");

    const selection = new URL(page.url()).search;
    await page.route("**/api/budget-flow/map?*", (route) => route.abort());
    await page.goto(`${server.url}/budget-flow${selection}`);
    await expect(
      page.getByText("Boundaries are unavailable. Select an LGU in the table."),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Poblacion", exact: true }),
    ).toBeVisible();
  } finally {
    await server.stop();
    await rm(dir, { recursive: true, force: true });
  }
});

test("Public Infrastructure starts nationwide and keeps evidence and legacy flood links usable", async ({ page, workspace }) => {
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(workspace.url + "/infrastructure");
  const table = page.getByRole("table", { name: "Infrastructure records" });
  await expect(page.getByRole("heading", { name: "Public Infrastructure" })).toBeVisible();
  await expect(table.getByRole("row", { name: /Basic Education Facilities/ })).toContainText("Budget");
  await expect(table.getByRole("row", { name: /San Pablo City Hall of Justice/ })).toContainText("Procurement");
  await expect(table.getByRole("row", { name: /Road concreting at Barangay Sudlon/ })).toContainText("Implementation");
  await expect(table.getByRole("link", { name: "North–South Commuter Railway System" })).toHaveAttribute("href", /case=fy2026-nscr-system/);

  await page.getByRole("link", { name: "Next", exact: true }).click();
  await expect(page.getByRole("navigation", { name: "Infrastructure record pages" })).toContainText("Page 2 of");
  await expect(page).toHaveURL(/record_page=2$/);
  await page.getByRole("combobox", { name: "Asset type" }).selectOption("Local civic facilities");
  await page.getByRole("combobox", { name: "Agency", exact: true }).selectOption("LGUs");
  await page.getByRole("combobox", { name: "Evidence stage" }).selectOption("Award");
  const search = page.getByRole("searchbox", { name: "Project, office, or reference" });
  await search.fill("2024-REG-V-022-03");
  await search.press("Enter");
  const award = table.getByRole("row", { name: /CONSTRUCTION OF BARANGAY HALL - BARANGAY MAHABA/ });
  await expect(award).toContainText("Award notice");
  await expect(award.getByRole("link", { name: "PhilGEPS via Love the Philippines" })).toHaveAttribute("href", /^https:\/\//);
  await expect(page).not.toHaveURL(/record_page/);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.goto(workspace.url + "/infrastructure?search=22GP0062&agency=DPWH");
  await table.getByRole("row", { name: /22GP0062/ }).getByRole("link").first().click();
  await page.getByRole("link", { name: "Back to Public Infrastructure" }).click();
  await expect(search).toHaveValue("22GP0062");
  await expect(page.getByRole("combobox", { name: "Agency", exact: true })).toHaveValue("DPWH");
  await page.getByRole("link", { name: "DPWH Flood Control Review", exact: true }).click();
  await expect(page.getByRole("heading", { name: "DPWH Flood Control Review", exact: true })).toBeVisible();
  await page.goto(workspace.url + "/infrastructure?q=22GP0062");
  await expect(page.getByRole("searchbox", { name: "Search contracts" })).toHaveValue("22GP0062");
});

test("Active infrastructure table keeps project names aligned with the Project column", async ({ page, workspace }) => {
  await page.setViewportSize({ width: 1680, height: 900 });
  await page.goto(workspace.url + "/infrastructure?view=active");
  const table = page.getByRole("table", { name: "Active and terminated DPWH flood contracts" });
  const firstRow = table.locator("tbody tr").first();
  await expect(firstRow.locator("code")).toHaveText("23Z00026");

  const project = firstRow.locator("td").first();
  const projectHeader = table.getByRole("columnheader", { name: "Project" });
  await expect(project).toHaveCSS("display", "table-cell");
  const projectBox = (await project.boundingBox())!;
  const headerBox = (await projectHeader.boundingBox())!;
  expect(projectBox.width).toBeCloseTo(headerBox.width, 0);
  for (const cell of await firstRow.locator("td:not(:first-child)").all()) {
    expect((await cell.boundingBox())!.width).toBeLessThan(projectBox.width);
  }
  const title = project.locator("strong");
  expect(await title.evaluate((element) => element.scrollHeight)).toBeLessThanOrEqual((await title.boundingBox())!.height + 1);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(firstRow).toHaveCSS("display", "grid");
  await expect(project).toBeVisible();
  await expect(firstRow).toContainText("₱1,447,499,996.23");
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("Project imagery follows the selected contract in both DPWH views", async ({ page, workspace }) => {
  const metadataLocations: string[] = [];
  await page.route("https://metadata.maptiles.arcgis.com/**", async (route) => {
    const url = new URL(route.request().url());
    metadataLocations.push(url.searchParams.get("geometry") ?? "");
    const date = url.pathname.includes("2022_r01") ? "2020-09-18" : "2025-06-25";
    await route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: { features: [{ attributes: { SRC_DATE2: Date.parse(date), NICE_DESC: "Imagery provider" } }] },
    });
  });
  await page.route("https://wayback.maptiles.arcgis.com/**", (route) => route.abort());

  await page.goto(workspace.url + "/infrastructure?contract=22GP0062");
  const gallery = page.getByRole("region", { name: "Project imagery" });
  await expect(gallery.getByText("Before recorded start")).toBeVisible();
  await expect(gallery.getByText("After recorded completion")).toBeVisible();
  await expect(gallery.getByText("DPWH lists 2 project photos.", { exact: false })).toBeVisible();
  expect(metadataLocations).toContain("122.6759133,11.2999517");
  const enlarge = gallery.getByRole("button", { name: "Enlarge satellite view from 2022 archive" });
  await enlarge.click();
  const lightbox = page.getByRole("dialog", { name: "Before recorded start" });
  await expect(lightbox).toBeVisible();
  await lightbox.getByRole("button", { name: "Close satellite view" }).click();
  await expect(lightbox).toBeHidden();
  await expect(enlarge).toBeFocused();

  await page.goto(workspace.url + "/infrastructure?view=active&q=24I00009");
  await page.getByRole("link", { name: "View project imagery for 24I00009" }).click();
  await expect(gallery.getByText("DPWH lists 208 project photos.", { exact: false })).toBeVisible();
  await expect(gallery.getByRole("link", { name: "DPWH project record" })).toHaveAttribute("href", /project=24I00009$/);
  await expect(gallery.getByText("Captured Jun 25, 2025")).toBeVisible();
  await expect(gallery.getByText("After recorded completion")).toHaveCount(0);
  expect(metadataLocations).toContain("125.0131083,11.2373611");
  await page.getByRole("link", { name: "Back to DPWH portfolio" }).click();
  await expect(page.getByRole("searchbox", { name: "Search active DPWH contracts" })).toHaveValue("24I00009");

  await page.goto(workspace.url + "/infrastructure?contract=16I00099");
  await expect(gallery.getByText("This contract has no usable DPWH coordinates for satellite imagery.")).toBeVisible();
  await expect(gallery.getByText("The DPWH snapshot lists no project photos.", { exact: false })).toBeVisible();
  await expect(gallery.locator("figure")).toHaveCount(0);
});

test("Flood docket cohorts, Capiz 2nd DEO export and returning from the 22GP0062 dossier", async ({ page, workspace }) => {
  test.setTimeout(90_000);
  page.setDefaultTimeout(10_000);
  const { url, dir } = workspace;
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(url);
  await page
    .getByRole("link", { name: "Public Infrastructure", exact: true })
    .click();
  await page.getByRole("link", { name: "DPWH Flood Control Review", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "DPWH Flood Control Review", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".flood-queue .page-header")).toContainText("National DPWH");
  await expect(page.locator(".flood-queue .page-header")).toContainText("FY2021–FY2024 Pilot");

  const totals = page.getByLabel("Screening totals");
  await expect(totals.getByText("599", { exact: true })).toBeVisible();
  await expect(totals.getByText("₱25.74B", { exact: true })).toBeVisible();
  await expect(totals.getByText("508", { exact: true })).toBeVisible();
  await expect(totals.getByText("92", { exact: true })).toBeVisible();
  await expect(page.locator(".flood-queue")).toContainText("Payment data unavailable");
  await expect(page.locator(".flood-queue")).not.toContainText(/Paid\s*₱\s*0/i);

  // Desktop acceptance: first full-width queue contract row and Review case action visible above the fold without overflow
  for (const vp of [
    { width: 1108, height: 692 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(vp);
    const metrics = await page.evaluate(() => {
      const row = document.querySelector(".flood-queue-table tbody tr");
      const reviewLink = row?.querySelector("a[href*='contract=']");
      const rowRect = row?.getBoundingClientRect();
      const linkRect = reviewLink?.getBoundingClientRect();
      return {
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        rowTop: rowRect?.top ?? -1,
        rowBottom: rowRect?.bottom ?? 9999,
        linkBottom: linkRect?.bottom ?? 9999,
      };
    });
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
    expect(metrics.rowTop).toBeGreaterThanOrEqual(0);
    expect(metrics.rowBottom).toBeLessThanOrEqual(metrics.innerHeight);
    expect(metrics.linkBottom).toBeLessThanOrEqual(metrics.innerHeight);
  }

  // Detailed methodology & caveats live inside contextual Popover
  await page.getByRole("button", { name: "Methodology & caveats" }).click();
  const methodPopover = page.getByRole("dialog", { name: "Methodology and caveats" });
  await expect(methodPopover).toBeVisible();
  for (const token of ["Payment data unavailable", "2025-08-04", "2025-11-29"]) {
    await expect(methodPopover).toContainText(token);
  }
  await page.keyboard.press("Escape");
  await expect(methodPopover).toHaveCount(0);

  // Threshold sensitivity segmented control
  const thresholdGroup = page.getByRole("group", { name: "Schedule variance threshold" });
  await thresholdGroup.getByRole("button", { name: "30d", exact: true }).click();
  await expect(totals.getByText("892", { exact: true })).toBeVisible();
  await thresholdGroup.getByRole("button", { name: "60d", exact: true }).click();
  await expect(totals.getByText("686", { exact: true })).toBeVisible();
  await thresholdGroup.getByRole("button", { name: "90d", exact: true }).click();
  await expect(totals.getByText("508", { exact: true })).toBeVisible();

  // Search box filters queue and restores cleanly
  const searchBox = page.getByRole("searchbox", { name: "Search contracts" });
  await searchBox.focus();
  await expect(searchBox).toBeFocused();
  await searchBox.fill("22GP0062");
  await page.getByRole("button", { name: "Apply contract search" }).click();
  await expect(page.locator(".flood-queue-table tbody tr")).toHaveCount(1);
  await searchBox.fill("");
  await expect(totals.getByText("599", { exact: true })).toBeVisible();

  // Filters popover -> Capiz 2nd DEO pilot & CSV export
  await page.getByRole("button", { name: /^Filters/ }).click();
  const filterPopover = page.getByRole("dialog", { name: "Contract filters" });
  await expect(filterPopover).toBeVisible();
  await filterPopover.getByRole("button", { name: "Capiz 2nd DEO pilot" }).click();
  await expect(page.getByText("2 matching contracts")).toBeVisible();
  await expect(page.locator("#flood-review-22GP0056")).toBeVisible();
  await expect(page.locator("#flood-review-22GP0062")).toBeVisible();

  const csvPath = await download(page, "Export CSV");
  const csv = readCsv(csvPath);
  expect(csv.rows.map((row) => row["Contract ID"])).toEqual(["22GP0056", "22GP0062"]);
  for (const record of csv.rows) {
    const row = page.locator(".flood-queue-table tbody tr").filter({
      has: page.locator(`#flood-review-${record["Contract ID"]}`),
    });
    await expect(row).toContainText(record["Screening signal"]);
    await expect(row).toContainText(record["Implementing office"]);
    await expect(row).toContainText(Number(record["Award / ABC (%)"]).toFixed(1) + "%");
  }
  await searchBox.fill("no such test contract");
  await page.getByRole("button", { name: "Apply contract search" }).click();
  await expect(page.locator(".flood-queue-table tbody tr")).toHaveCount(0);
  expect(readCsv(await download(page, "Export CSV"))).toEqual({ headers: csv.headers, rows: [] });
  await searchBox.fill("");
  await expect(page.locator("#flood-review-22GP0062")).toBeVisible();
  const docketUrl = page.url();

  // Open 22GP0062 Evidence Workspace and verify evidence + return focus restoration
  const review22 = page.locator("#flood-review-22GP0062");
  await review22.focus();
  await expect(review22).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: /^Construction of River Control along Panay River Basin/ }),
  ).toBeVisible();
  await expect(page.locator(".case-brief .page-header").getByText("22GP0062", { exact: true })).toBeVisible();
  const comparison = page.locator(".flood-peer-comparison");
  for (const label of ["Lower typical peer (25th pct)", "Typical peer (median)", "Upper typical peer (75th pct)", "Outlier cutoff (high-price limit)", "This contract (Award / ABC)"]) {
    await expect(comparison.locator("dl > div").filter({ hasText: label }).locator(".flood-peer-dot")).toHaveCount(1);
  }
  await expect(comparison).toContainText("100% = full approved budget (ABC)");
  await expect(page.locator(".case-brief")).toContainText("Payment data unavailable");
  await expect(page.locator(".case-brief")).not.toContainText(/Paid\s*₱\s*0/i);
  for (const token of [
    "+116",
    "2023-10-15",
    "2024-02-08",
    "102.37%",
    "100.77%",
    "6,152",
    "43,225,821.07",
    "42,225,822.30",
  ]) {
    await expect(page.locator(".case-brief")).toContainText(token);
  }

  await expect(page.locator(".case-brief form")).toHaveCount(0);
  expect(
    (await page.request.post(url + "/api/flood-contracts")).status(),
  ).toBe(405);
  await expect(
    stat(path.join(dir, "reviews.sqlite3")),
  ).rejects.toHaveProperty("code", "ENOENT");

  await page.getByRole("link", { name: "Back to DPWH Flood Control Review" }).press("Enter");
  await expect(page).toHaveURL(docketUrl);
  await expect(review22).toBeFocused();

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
