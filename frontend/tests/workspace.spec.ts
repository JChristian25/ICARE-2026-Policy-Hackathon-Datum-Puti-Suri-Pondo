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
  return "/brief?" + new URLSearchParams({ id: JSON.stringify([year, region, province, lgu, type]) });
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
    await page.goto(url + "/flood-contracts?contract=" + id);
    await expect(page.getByRole("heading", { name: id, exact: true })).toBeVisible();
    const components = page.getByRole("table", { name: "Flood-control component rows" });
    const rows = components.locator("tbody tr");
    await expect(rows).toHaveCount(componentCount);
    await expect(rows.locator("td:nth-child(4)")).toHaveText(Array(componentCount).fill("2025-08-04"));
    await expect(page.locator(".case-brief")).toContainText("Payment data unavailable");
    await expect(page.locator(".case-brief")).not.toContainText(/Paid\s*₱\s*0/i);
    const dossier = await printA4(page, dir, id);
    for (const token of [
      id, "National DPWH", "Schedule finding", "Award / ABC finding",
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

test("Overview ranks priority LGUs and opens the Agenda with a visible first case", async ({ page, workspace }) => {
  test.setTimeout(90_000);
  const { url } = workspace;
  await page.setViewportSize(desktop);
  await page.goto(url);
  const purpose = page.getByText(/Identify which reported program spending gaps/);
  const metrics = page.getByRole("region", { name: "Screening insights" });
  const caveat = page.getByText(/Reported program gap is not verified cash on hand/);
  const cta = page.getByRole("link", { name: "Review 213 LGUs", exact: true });
  const priority = page.getByRole("region", { name: "Priority flagged LGUs" });
  const firstPriority = priority.locator("tbody tr").first();

  await expect(page.getByRole("combobox", { name: "Review period" }).locator("option:checked")).toHaveText("FY2023–FY2024");
  await expect(metrics.getByText("213 LGUs", { exact: true })).toBeVisible();
  await expect(metrics.getByText(/12\.6% of 1,686 assessable/)).toBeVisible();
  await expect(metrics.getByText("₱11.07B", { exact: true })).toBeVisible();
  await expect(metrics.getByText("37 LGUs", { exact: true })).toBeVisible();
  for (const [locator, label] of [
    [purpose, "Purpose statement"],
    [metrics, "Headline measures"],
    [caveat, "Non-cash caveat"],
    [cta, "Review 213 LGUs"],
    [firstPriority, "First priority LGU"],
  ] as const) {
    await expectInsideOpeningViewport(locator, label);
  }
  await expect(priority.getByRole("columnheader", { name: "Program gap (PHP)" })).toBeVisible();
  const rankedLinks = priority.locator("tbody").getByRole("link");
  const orderByPeso = await rankedLinks.allTextContents();
  await priority.getByRole("button", { name: "Gap / ARI (%)", exact: true }).click();
  await expect(priority.getByRole("columnheader", { name: "Gap / ARI (%)" })).toBeVisible();
  await expect(rankedLinks).toHaveCount(orderByPeso.length);
  await expect(rankedLinks).not.toHaveText(orderByPeso);

  await cta.click();
  await expect(page).toHaveURL(/\/agenda(?:\?|$)/);
  const firstCase = page.getByRole("region", { name: "Meeting agenda" }).locator("tbody tr").first();
  const inspector = page.getByRole("complementary", { name: "Selected LGU" });
  await expectInsideOpeningViewport(firstCase, "First Agenda queue row");
  await expectInsideOpeningViewport(inspector.getByRole("heading"), "Selected LGU heading");
  await expectInsideOpeningViewport(
    inspector.getByRole("link", { name: "Open hearing brief" }),
    "Selected LGU preview action",
  );
  await expect(inspector.getByRole("heading")).toHaveText(await firstCase.getByRole("button").innerText());
});

test("Agenda keeps population counts and restores a selected case after both return paths", async ({ page, workspace }) => {
  test.setTimeout(90_000);
  const { url } = workspace;
  await page.setViewportSize(desktop);
  await page.goto(url + "/agenda");
  const scope = page.getByRole("group", { name: "Screening scope" });
  const result = page.getByRole("combobox", { name: "Screening result" });
  const population = page.getByLabel("Screening population");
  const order = page.getByRole("combobox", { name: "Order by" });
  const table = page.getByRole("region", { name: "Meeting agenda" });
  const preview = page.getByRole("complementary", { name: "Selected LGU" });
  for (const [name, value, total] of [
    ["Assessable", "Assessable", "1,686"],
    ["All observed", "All results", "1,723"],
    ["Fell below 50%", "Fell below 50%", "131"],
  ]) {
    const tab = scope.getByRole("button", { name: name + " " + total, exact: true });
    await tab.click();
    await expect(result.locator("option:checked")).toHaveText(name);
    await expect(result).toHaveValue(value);
    await expect(population).toContainText("Showing " + total + " matched");
    await result.selectOption("Meets review rule");
    await expect(tab).toHaveAttribute("aria-pressed", "false");
    await result.selectOption(value);
    await expect(tab).toHaveAttribute("aria-pressed", "true");
  }

  for (const [value, total] of [
    ["Does not meet review rule", "1,473"],
    ["Unable to assess", "37"],
  ]) {
    await result.selectOption(value);
    await expect(population).toContainText("Showing " + total + " matched");
    for (const count of ["Assessable 1,686", "Meets rule 213 (12.6% of assessable)", "Unable to assess 37"]) {
      await expect(population).toContainText(count);
    }
  }

  for (const method of ["link", "history"]) {
    await result.selectOption("Fell below 50%");
    await order.selectOption("Gap / ARI (%)");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    const pager = page.getByText(/^Page 2 of /);
    await expect(pager).toBeVisible();
    const row = table.locator("tbody tr").nth(1);
    const caseName = await row.getByRole("button").innerText();
    const trigger = table.getByRole("button", { name: caseName, exact: true });
    await trigger.press("Enter");
    await expect(preview.getByRole("heading", { name: caseName, exact: true })).toBeVisible();
    const queueUrl = page.url();
    await preview.getByRole("link", { name: "Open hearing brief" }).press("Enter");
    await expect(page).toHaveURL(/\/brief\?id=/);
    await expect(page.getByRole("heading", { name: caseName, exact: true })).toBeVisible();
    await expect(page.locator(".brief-sources").first()).toContainText(/FY2024-LDRRMF-by-LGU.xlsx · Sheet/);
    await expect(page.getByRole("heading", { name: "Fiscal context (same-year ARI composition)" })).toBeVisible();
    await expect(page.locator(".brief-ari-composition").getByText("NTA", { exact: true })).toBeVisible();
    await expect(page.getByText(/By-LGU-ARI-and-Dependencies-2024.xlsx · sheet/)).toBeVisible();

    if (method === "link") await page.getByRole("link", { name: "Back to LGU screening" }).press("Enter");
    else await page.goBack();
    await expect(page).toHaveURL(queueUrl);
    await expect(result).toHaveValue("Fell below 50%");
    await expect(order).toHaveValue("Gap / ARI (%)");
    await expect(pager).toBeVisible();
    await expect(trigger).toHaveAttribute("aria-pressed", "true");
    await expect(trigger).toBeFocused();
    await expect(preview.getByRole("heading", { name: caseName, exact: true })).toBeVisible();
    await page.goto(url + "/agenda");
  }
});

test("LGU brief timeline matches cited AIP activities by identity and fiscal year", async ({ page, workspace }) => {
  test.setTimeout(90_000);
  const { url } = workspace;
  const timeline = page.getByRole("region", { name: "Budget and activity timeline" });

  await page.setViewportSize({ width: 375, height: 810 });
  await page.goto(url + briefPath(2024, "Region IX", "Zamboanga Del Sur", "Molave", "Municipality"));
  const jump = page.getByRole("link", { name: "Budget timeline", exact: true });
  await jump.focus();
  await page.keyboard.press("Enter");
  await expect(timeline.getByRole("heading", { name: "Budget and activity timeline" }))
    .toBeFocused();
  await expect(page).toHaveURL(/#brief-timeline-title$/);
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
  await expect(timeline).toContainText("Planned amounts describe programming only.");
  await expect(timeline).toContainText("Mixed funding includes non-DRRM funds.");
  await expect(timeline).toContainText("These selections cover part of the annual plan.");
  const filings = timeline.getByRole("link", { name: "BLGF filing figures and workbook sources" });
  await filings.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Reported fiscal figures", exact: true }))
    .toBeFocused();

  await page.goto(url + briefPath(2025, "Region I", "La Union", "La Union", "Province"));
  await expect(timeline).toContainText("Purchase of emergency/trauma bags");
  await expect(timeline).toContainText("₱50,000.00 planned");
  await expect(timeline).toContainText("Planned amounts describe programming only.");
  await expect(timeline).toContainText("These selections cover part of the annual plan.");
  await expect(timeline.getByRole("link", { name: /CY 2025 AIP/ }))
    .toHaveAttribute("href", /^https:\/\/launion\.gov\.ph\/.*#page=33$/);

  await page.goto(url + briefPath(2024, "Region I", "La Union", "La Union", "Province"));
  await expect(timeline.getByText(/^No verified public AIP entry is loaded for this LGU and fiscal year\./)).toHaveCount(2);
  await expect(timeline.getByText("Purchase of emergency/trauma bags")).toHaveCount(0);

  await page.goto(url + briefPath(2024, "CAR", "Abra", "Boliney", "Municipality"));
  await expect(timeline.getByText(/^No verified public AIP entry is loaded for this LGU and fiscal year\./)).toHaveCount(2);
  await expect(timeline.getByRole("row", { name: /^FY2024 / })
    .getByRole("cell", { name: "₱500,000.00", exact: true })).toBeVisible();
  await expect(timeline.getByText("Acquisition of one dump truck")).toHaveCount(0);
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
  await expect(brief.locator(".page-header")).toContainText("Meets review rule");
  const composition = brief.locator(".brief-ari-composition");
  await expect(composition.locator("div").filter({ has: page.getByText("NTA", { exact: true }) })).toContainText("99.76%");
  await expect(composition.locator("div").filter({ hasText: "Locally-sourced revenue" })).toContainText("0.24%");
  await expect(brief.getByText(/QRF appropriation is .*below the 30% statutory allocation/)).toBeVisible();
  await expect(brief.getByText(/^5-year STF check \(RA 10121 §21\)/)).toBeVisible();

  await open(2024, "Region V", "Camarines Sur", "Goa", "Municipality");
  await expect(brief.locator(".page-header")).toContainText("Does not meet review rule");

  await page.goto(url + "/agenda?" + new URLSearchParams({ q: "Parañaque City", result: "All results" }));
  const parañaque = page.getByRole("region", { name: "Meeting agenda" })
    .getByRole("row").filter({ has: page.getByRole("button", { name: "Parañaque City", exact: true }) });
  await expect(parañaque).toContainText("221.0%");
  await expect(parañaque.locator(".badge-neutral")).toContainText("Does not meet review rule");
  await expect(parañaque.locator("td").filter({ hasText: "221.0%" }).locator(".util-meter-neutral")).toHaveCount(1);
  await expect(parañaque.locator("td").filter({ hasText: "221.0%" }).locator(".util-meter-ok")).toHaveCount(0);
  await expect(parañaque.locator(".badge-ok")).toHaveCount(0);

  await open(2019, "Region VII", "Cebu", "Bantayan", "Municipality");
  await expect(brief.locator(".page-header")).toContainText("Unable to assess");
  await expect(brief.getByText(/Check the cited BLGF worksheets for missing filings or duplicate entries/).first()).toBeVisible();

  await open(2025, "CAR", "Mountain Province", "Sagada", "Municipality");
  await expect(brief.locator(".page-header")).toContainText("Meets review rule");
  await expect(brief.getByText("ARI composition unavailable", { exact: true })).toBeVisible();
  await expect(brief.locator(".brief-kpi").filter({ hasText: "FY2025 program utilization" })).toContainText("0.0%");

  await open(2024, "Region VII", "Cebu", "Cebu City", "City");
  const chart = page.getByRole("region", { name: "Historical utilization chart" });
  for (let year = 2018; year <= 2025; year++) {
    await expect(chart.locator("svg").getByText("FY" + year + (year === 2025 ? "*" : ""), { exact: true })).toBeVisible();
  }
  await expect(brief.getByText(/Breaks indicate excluded years: FY2021/)).toBeVisible();
  const plotted = chart.locator('path[data-series-id]:not([data-series-id="over-100"])[fill="none"]');
  await expect(plotted).toHaveAttribute("d", /M.*M/);
  await expect(brief.getByLabel("Outlier reconciliation")).toContainText("426.9%");
  await expect(brief.getByLabel("Outlier reconciliation")).toContainText("120%");
  await expect(brief.locator("form")).toHaveCount(0);
  expect((await page.request.post(url + "/api/reviews")).status()).toBe(405);
  await expect(stat(path.join(dir, "reviews.sqlite3"))).rejects.toHaveProperty("code", "ENOENT");
});

test("Agenda exports every matching case across pages and preserves headers for empty filters", async ({ page, workspace }) => {
  test.setTimeout(90_000);
  const { url } = workspace;
  await page.setViewportSize(desktop);
  await page.goto(url + "/agenda");
  await page.getByRole("combobox", { name: "Region", exact: true }).selectOption("CAR");
  await page.getByRole("combobox", { name: "Province", exact: true }).selectOption("Abra");
  await page.getByRole("combobox", { name: "LGU type", exact: true }).selectOption("Municipality");
  await page.getByRole("combobox", { name: "Screening result" }).selectOption("Assessable");
  await page.getByRole("combobox", { name: "Order by" }).selectOption("Gap / ARI (%)");
  const table = page.getByRole("region", { name: "Meeting agenda" });
  const readGrid = () => table.locator("tbody tr").evaluateAll((rows) => rows.map((row) => {
    const cells = Array.from(row.querySelectorAll("td"), (cell) => cell.innerText.split("\n"));
    const [name, earlier, latest, metrics, screening] = cells;
    return [name[0], earlier[0], latest[0], ...metrics, screening[0]];
  }));
  await expect(page.getByText("Page 1 of 2")).toBeVisible();
  const initialRows = await readGrid();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await table.locator("tbody tr button").last().click();
  const displayed = [...initialRows, ...(await readGrid())];
  const csv = readCsv(await download(page, "Export filtered agenda"));
  expect(csv.rows).toHaveLength(27);
  const pct = (value: string, decimals: number) => value ? Number(value).toFixed(decimals) + "%" : "N/A";
  const compactPesos = new Intl.NumberFormat("en-PH", {
    style: "currency", currency: "PHP", notation: "compact", maximumFractionDigits: 2,
  });
  expect(csv.rows.map((row) => [
    row["LGU NAME"], pct(row["Earlier %"], 1), pct(row["Latest %"], 1),
    pct(row["Gap / ARI (%)"], 2),
    row["Program gap (PHP)"] ? compactPesos.format(Number(row["Program gap (PHP)"])) : "Gap unavailable",
    row.Result,
  ])).toEqual(displayed);
  for (const row of csv.rows) {
    expect([row.REGION, row.PROVINCE, row["LGU TYPE"]]).toEqual(["CAR", "Abra", "Municipality"]);
  }
  await page.getByRole("searchbox", { name: "Find LGU" }).fill("no such test municipality");
  await expect(page.getByText("No LGUs match these filters.")).toBeVisible();
  expect(readCsv(await download(page, "Export filtered agenda"))).toEqual({ headers: csv.headers, rows: [] });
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

test("Workspace routes fit both desktop and mobile viewports", async ({ page, workspace }) => {
  test.setTimeout(110_000);
  const { url } = workspace;
  for (const [route, ready] of [
    ["/", () => page.getByRole("link", { name: "Review 213 LGUs", exact: true })],
    ["/agenda", () => page.getByRole("region", { name: "Meeting agenda" })],
    ["/flood-contracts", () => page.getByRole("region", { name: "Flood-control verification docket" })],
    ["/budget-flow", () => page.getByRole("columnheader", { name: "FY2026 Allotment" })],
    ["/coverage", () => page.getByRole("table", { name: "Period exclusion reasons" })],
    ["/sources", () => page.getByRole("table").first()],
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

test("interactive simulator slider, spotlight search, and rapid case triage", async ({ page, workspace }) => {
  test.setTimeout(90_000);
  page.setDefaultTimeout(10_000);
  const { url } = workspace;
  await page.goto(url);
  await expect(
    page.getByRole("heading", { name: "Disaster fund overview" }),
  ).toBeVisible();

  // Scrub continuous threshold slider to 35%
  const slider = page.getByLabel("Custom spending threshold");
  await slider.fill("35");
  await expect(page.locator(".sim-caption")).toContainText("of 1,686");
  await expect(
    page.getByRole("heading", { name: /LGUs that would leave review/ }),
  ).toBeVisible();

  // Open global Spotlight search with Ctrl+K and jump to Boliney
  await page.keyboard.press("Control+k");
  const searchBox = page.getByRole("combobox", { name: "Search LGU (LDRRMF)…" });
  const opener = page.getByRole("button", { name: "Search LGU (LDRRMF)…" });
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

  // Filter agenda via Find LGU search input and verify CSV matches
  await page
    .getByRole("link", { name: "LGU screening", exact: true })
    .click();
  await page.getByLabel("Find LGU").fill("Boliney");
  await expect(page.getByText("Showing 1 matched", { exact: true })).toBeVisible();
  const filteredCsv = await readFile(
    await download(page, "Export filtered agenda"),
    "utf8",
  );
  expect(filteredCsv).toContain("Boliney");
  expect(filteredCsv.trim().split("\n")).toHaveLength(2);

  // Inspect the two source identities and the evidence gaps behind a single-year decline.
  await page.goto(url);
  await page.getByRole("tab", { name: /Identity splits/i }).click();
  await expect(
    page.getByRole("heading", {
      name: "Potential spelling-split and region-transfer filings",
    }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Ozamiz City", exact: true }).click();
  await expect(
    page.getByText("Potential spelling-split filing detected"),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Ozamis City", exact: true }),
  ).toBeVisible();

  await page.goto(url);
  await page.getByRole("tab", { name: /Fell below 50%/i }).click();
  await expect(
    page.getByRole("heading", { name: "LGUs that fell below 50%" }),
  ).toBeVisible();
  await expect(page.locator("#panel-declines .MuiChartsSurface-root svg")).toHaveCount(1);
  await page.getByRole("tab", { name: /Multi-year trend/i }).click();
  await expect(page.locator("#panel-trend .MuiChartsSurface-root svg")).toHaveCount(2);
  await page.getByRole("tab", { name: /Fell below 50%/i }).click();
  await page.locator("#panel-declines").getByRole("link", { name: "Goa", exact: true }).click();
  await expect(page.locator(".case-brief .page-header")).toContainText(
    "Does not meet review rule",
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
  const evidence = budget.getByRole("region", { name: "Evidence coverage" });
  await expect(evidence).toContainText("Release & receipt evidence: Not loaded");
  await expect(evidence).toContainText("0 of 83 LGUs evidenced");
  await expect(budget.locator(".visual-donut-legend")).toHaveCount(0);
  const table = budget.getByRole("region", { name: "Budget Flow table" });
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
    await page.getByRole("link", { name: "Budget Flow FY2026 NTA", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Budget Flow" }),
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
      page.getByRole("heading", { name: "Abra", exact: true }),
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
      "#ac3533",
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

test("Flood docket cohorts, Capiz 2nd DEO export and returning from the 22GP0062 dossier", async ({ page, workspace }) => {
  test.setTimeout(90_000);
  page.setDefaultTimeout(10_000);
  const { url, dir } = workspace;
  await page.goto(url);
  await page
    .getByRole("link", { name: "Flood contracts National DPWH", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Flood contract review", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "Choose a contract, check the evidence, and prepare a records request.",
    ),
  ).toBeVisible();
  await expect(
    page.getByText("Current project conditions require verification", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page
      .getByLabel("Coverage and snapshot metadata")
      .getByText(/separate from local LGU LDRRMF/i),
  ).toBeVisible();

  const sidePanel = page.getByLabel("Selected contract review");
  await expect(sidePanel.getByText("Why this case appears")).toBeVisible();
  await expect(sidePanel.getByText("What the source records say")).toBeVisible();
  await expect(sidePanel.getByText("What needs verification")).toBeVisible();
  await expect(sidePanel.getByText("Next review action")).toBeVisible();
  await expect(
    sidePanel.getByRole("link", { name: "Open full evidence brief" }),
  ).toBeVisible();
  const metrics = sidePanel.locator(".flood-panel-metrics");
  await expect(metrics.getByText("Schedule variance", { exact: true })).toBeVisible();
  await expect(metrics.getByText("Award / ABC ratio", { exact: true })).toBeVisible();
  await expect(
    page.locator('[aria-label="Portfolio screening charts"] .MuiChartsSurface-root svg'),
  ).toHaveCount(2);

  // Desktop 130% zoom acceptance: first contract and review action visible without scrolling
  for (const vp of [
    { width: 1108, height: 692 },
    { width: 985, height: 615 },
  ]) {
    await page.setViewportSize(vp);
    const metrics = await page.evaluate(() => {
      const row = document.querySelector(".flood-queue-table tbody tr");
      const rowBrief = row?.querySelector(".flood-row-brief");
      const sideBrief = document.querySelector(
        ".flood-detail-pane a[href*='contract=']",
      );
      const rowRect = row?.getBoundingClientRect();
      const rowBriefRect = rowBrief?.getBoundingClientRect();
      const sideBriefRect = sideBrief?.getBoundingClientRect();
      return {
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        rowTop: rowRect?.top ?? -1,
        rowBottom: rowRect?.bottom ?? 9999,
        rowBriefBottom: rowBriefRect?.bottom ?? 9999,
        sideBriefBottom: sideBriefRect?.bottom ?? 9999,
      };
    });
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
    expect(metrics.rowTop).toBeGreaterThanOrEqual(0);
    expect(metrics.rowBottom).toBeLessThanOrEqual(metrics.innerHeight);
    expect(metrics.rowBriefBottom).toBeLessThanOrEqual(metrics.innerHeight);
    expect(metrics.sideBriefBottom).toBeLessThanOrEqual(metrics.innerHeight);
  }

  await page.setViewportSize({ width: 1280, height: 800 });

  const mix = page.locator('[aria-label="Portfolio screening charts"] .visual-donut-legend');
  const cohorts = [
    ["Schedule only", 507],
    ["Price only", 91],
    ["Both rules", 1],
    ["Unassessable only", 148],
    ["Assessed — outside rules", 8899],
  ] as const;
  for (const [label, count] of cohorts) {
    await expect(mix.getByRole("listitem").filter({ hasText: label })).toContainText(count.toLocaleString("en-PH"));
  }
  expect(cohorts.reduce((total, [, count]) => total + count, 0)).toBe(9646);
  await expect(page.getByText("508 schedule + 92 price − 1 both = 599 unique flagged contracts")).toBeVisible();

  // Consolidated overlapping counts and threshold sensitivity
  await expect(
    page.locator('[data-reason="flagged"] .segmented-count'),
  ).toHaveText("599");
  await expect(
    page.locator('[data-reason="schedule"] .segmented-count'),
  ).toHaveText("508");
  await expect(
    page.locator('[data-reason="price"] .segmented-count'),
  ).toHaveText("92");
  await expect(
    page.locator('[data-reason="both"] .segmented-count'),
  ).toHaveText("1");
  await expect(
    page.locator('[data-reason="unassessable"] .segmented-count'),
  ).toHaveText("155");
  await expect(
    page.locator('[data-reason="all"] .segmented-count'),
  ).toHaveText("9,646");

  // Detailed methodology/exclusions/data quality sit behind "Sources & methodology"
  await page.getByRole("button", { name: "Sources & methodology" }).click();
  const methodDialog = page.getByRole("dialog", {
    name: "Sources & methodology",
  });
  await expect(methodDialog).toBeVisible();
  for (const token of [
    "Payment data unavailable",
    "248,220",
    "4,269",
    "9,855",
    "9,698",
    "109",
    "39",
    ">30d: 892",
    ">60d: 686",
    ">90d: 508",
  ]) {
    await expect(methodDialog).toContainText(token);
  }
  await page.keyboard.press("Escape");
  await expect(methodDialog).toHaveCount(0);

  // Threshold sensitivity select
  await page
    .getByLabel("Schedule threshold", { exact: true })
    .selectOption("30");
  await expect(
    page.locator('[data-reason="schedule"] .segmented-count'),
  ).toHaveText("892");
  await page
    .getByLabel("Schedule threshold", { exact: true })
    .selectOption("60");
  await expect(
    page.locator('[data-reason="schedule"] .segmented-count'),
  ).toHaveText("686");
  await page
    .getByLabel("Schedule threshold", { exact: true })
    .selectOption("90");
  await expect(
    page.locator('[data-reason="schedule"] .segmented-count'),
  ).toHaveText("508");

  // Keyboard focus stays visible across interactive controls
  const searchBox = page.getByLabel("Find contract", { exact: true });
  await searchBox.focus();
  await expect(searchBox).toBeFocused();
  await searchBox.fill("22GP0062");
  await expect(searchBox).toBeFocused();
  await expect(
    page.locator(".flood-queue-table tbody tr"),
  ).toHaveCount(1);
  await searchBox.fill("");
  await expect(
    page.locator('[data-reason="flagged"] .segmented-count'),
  ).toHaveText("599");

  // Accessible "More filters" disclosure and secondary filters + sorting
  const moreBtn = page.getByRole("button", { name: /More filters/ });
  await expect(moreBtn).toHaveAttribute("aria-expanded", "false");
  await moreBtn.focus();
  const outlineStyle = await moreBtn.evaluate((el) => {
    const style = getComputedStyle(el);
    return { style: style.outlineStyle, width: style.outlineWidth };
  });
  expect(outlineStyle.style).not.toBe("none");
  expect(outlineStyle.width).not.toBe("0px");

  await moreBtn.click();
  await expect(moreBtn).toHaveAttribute("aria-expanded", "true");
  await page.getByLabel("Region", { exact: true }).selectOption("Region VI");
  await page.getByLabel("Fiscal year", { exact: true }).selectOption("2022");
  await expect(
    page.getByRole("button", { name: /Region: Region VI/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Year: 2022/ }),
  ).toBeVisible();

  await page.getByLabel("Order by", { exact: true }).selectOption("award_ratio");
  await expect(page.locator(".flood-row-trigger").first()).toHaveText(
    "22GP0062",
  );
  await page.getByLabel("Order by", { exact: true }).selectOption("contract_id");
  await expect(page.locator(".flood-row-trigger").first()).toHaveText(
    "22G00061",
  );

  // Chip removal updates filters
  await page.getByRole("button", { name: /Year: 2022/ }).click();
  await expect(
    page.getByRole("button", { name: /Year: 2022/ }),
  ).toHaveCount(0);

  // Pilot navigation & CSV export
  await page
    .getByRole("button", { name: /Capiz 2nd DEO pilot/ })
    .click();
  await expect(
    page.locator('[data-reason="all"] .segmented-count'),
  ).toHaveText("15");
  await expect(
    page.locator('[data-reason="flagged"] .segmented-count'),
  ).toHaveText("2");
  await expect(
    page.getByRole("button", { name: "22GP0056", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "22GP0062", exact: true }),
  ).toBeVisible();

  const csvPath = await download(page, "Export filtered docket");
  const csv = readCsv(csvPath);
  expect(csv.rows.map((row) => row["Contract ID"])).toEqual(["22GP0056", "22GP0062"]);
  const pesos = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });
  for (const record of csv.rows) {
    const row = page.locator(".flood-queue-table tbody tr").filter({
      has: page.getByRole("button", { name: record["Contract ID"], exact: true }),
    });
    await expect(row).toContainText(record["Screening signal"]);
    await expect(row).toContainText(record["Implementing office"]);
    await expect(row).toContainText(Number(record["Award / ABC (%)"]).toFixed(2) + "%");
    await expect(row.locator("td").last().locator("strong")).toHaveAttribute(
      "title", pesos.format(Number(record["Contract cost (PHP)"])),
    );
  }
  await searchBox.fill("no such test contract");
  await expect(page.locator(".flood-queue-table tbody .flood-row-trigger")).toHaveCount(0);
  expect(readCsv(await download(page, "Export filtered docket"))).toEqual({ headers: csv.headers, rows: [] });
  await searchBox.clear();
  await expect(page.getByRole("button", { name: "22GP0062", exact: true })).toBeVisible();

  // Select 22GP0062 via real keyboard Tab and inspect desktop side panel
  await page
    .getByRole("link", { name: "Open full evidence brief for 22GP0056" })
    .focus();
  await page.keyboard.press("Tab");
  const trigger22 = page.getByRole("button", { name: "22GP0062", exact: true });
  await expect(trigger22).toBeFocused();
  const rowOutline = await trigger22.evaluate((el) => {
    const style = getComputedStyle(el);
    return {
      matchesFocusVisible: el.matches(":focus-visible"),
      style: style.outlineStyle,
      width: style.outlineWidth,
    };
  });
  expect(rowOutline.matchesFocusVisible).toBe(true);
  expect(rowOutline.style).not.toBe("none");
  expect(rowOutline.width).not.toBe("0px");
  await page.keyboard.press("Enter");

  await expect(sidePanel.getByRole("heading", { name: "22GP0062" })).toBeVisible();
  for (const token of [
    "Why this case appears",
    "What the source records say",
    "What needs verification",
    "Next review action",
    "+116",
    "2023-10-15",
    "2024-02-08",
    "102.37%",
    "100.77%",
    "6,152",
    "43,225,821.07",
    "42,225,822.30",
  ]) {
    await expect(sidePanel).toContainText(token);
  }
  await expect(sidePanel.locator("form")).toHaveCount(0);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await sidePanel
    .getByRole("button", { name: "Copy records request" })
    .click();
  await expect(
    sidePanel.getByRole("button", { name: "Copied request" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Open pilot case (22GP0062)" }),
  ).toHaveAttribute("href", "/flood-contracts?contract=22GP0062");

  await expect(sidePanel).toContainText("Payment data unavailable");
  await expect(sidePanel).not.toContainText(/Paid\s*₱\s*0/i);
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("Payment data unavailable");
  expect(copied).not.toMatch(/Paid\s*₱\s*0/i);
  const docketUrl = page.url();

  // Open the dossier and check the peer markers before returning to the docket
  await sidePanel
    .getByRole("link", { name: "Open full evidence brief" })
    .click();
  await expect(
    page.getByRole("heading", { name: "22GP0062", exact: true }),
  ).toBeVisible();
  const comparison = page.locator(".flood-peer-comparison");
  for (const label of ["Peer Q1", "Peer median", "Peer Q3", "Peer outlier cutoff", "Contract Award / ABC"]) {
    await expect(comparison.locator("dl > div").filter({ hasText: label }).locator(".flood-peer-dot")).toHaveCount(1);
  }
  await expect(comparison).toContainText("100% ABC reference");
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

  await page.getByRole("link", { name: "Back to flood contracts" }).press("Enter");
  await expect(page).toHaveURL(docketUrl);
  await expect(trigger22).toBeFocused();
  await expect(trigger22).toHaveAttribute("aria-pressed", "true");
  await expect(sidePanel.getByRole("heading", { name: "22GP0062" })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  // Open mobile review dialog and verify no overflow
  await page.getByRole("button", { name: "22GP0062", exact: true }).click();
  const mobileReview = page.getByRole("dialog", {
    name: /Contract review · 22GP0062/,
  });
  await expect(mobileReview).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.keyboard.press("Escape");
  await expect(mobileReview).toHaveCount(0);

  // Mobile More filters and Sources & methodology reflow without overflow
  await page.getByRole("button", { name: /More filters/ }).click();
  await expect(
    page.getByRole("region", { name: "Secondary filters" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);

  await page.getByRole("button", { name: "Sources & methodology" }).click();
  await expect(
    page.getByRole("dialog", { name: "Sources & methodology" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.keyboard.press("Escape");
});
