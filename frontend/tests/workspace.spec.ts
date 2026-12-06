import { expect, test } from "@playwright/test";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";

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

async function download(page: Page, label: string) {
  const pending = page.waitForEvent("download");
  await page.getByRole("link", { name: label, exact: true }).click();
  return (await (await pending).path())!;
}

test("LGU brief timeline matches cited AIP activities by identity and fiscal year", async ({ page }) => {
  const dir = await mkdtemp(path.join(tmpdir(), "suri-aip-"));
  const server = await startServer(dir);
  const briefUrl = (year: number, region: string, province: string, lgu: string, type: string) =>
    server.url + "/brief?" + new URLSearchParams({ id: JSON.stringify([year, region, province, lgu, type]) });
  const timeline = page.getByRole("region", { name: "Budget and activity timeline" });

  try {
    await page.setViewportSize({ width: 375, height: 810 });
    await page.goto(briefUrl(2024, "Region IX", "Zamboanga Del Sur", "Molave", "Municipality"));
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
    const filings = timeline.getByRole("link", { name: "BLGF filing figures and workbook sources" });
    await filings.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "Reported fiscal figures", exact: true }))
      .toBeFocused();

    await page.goto(briefUrl(2025, "Region I", "La Union", "La Union", "Province"));
    await expect(timeline).toContainText("Purchase of emergency/trauma bags");
    await expect(timeline).toContainText("₱50,000.00 planned");
    await expect(timeline.getByRole("link", { name: /CY 2025 AIP/ }))
      .toHaveAttribute("href", /^https:\/\/launion\.gov\.ph\/.*#page=33$/);

    await page.goto(briefUrl(2024, "Region I", "La Union", "La Union", "Province"));
    await expect(timeline.getByText("No verified AIP entries for this LGU and year.")).toHaveCount(2);
    await expect(timeline.getByText("Purchase of emergency/trauma bags")).toHaveCount(0);

    await page.goto(briefUrl(2024, "CAR", "Abra", "Boliney", "Municipality"));
    await expect(timeline.getByText("No verified AIP entries for this LGU and year.")).toHaveCount(2);
    await expect(timeline.getByRole("row", { name: /^FY2024 / })
      .getByRole("cell", { name: "₱500,000.00", exact: true })).toBeVisible();
    await expect(timeline.getByText("Acquisition of one dump truck")).toHaveCount(0);
  } finally {
    await server.stop();
    await rm(dir, { recursive: true, force: true });
  }
});

test("read-only screening, printable brief, and source exports", async ({
  page,
}) => {
  test.setTimeout(120_000);
  page.setDefaultTimeout(10_000);
  const dir = await mkdtemp(path.join(tmpdir(), "suri-browser-"));
  const server = await startServer(dir);
  try {
    await page.goto(server.url);
    await expect(
      page.getByRole("heading", { name: "Disaster fund overview" }),
    ).toBeVisible();
    await expect(page.locator(".summary-value").first()).toHaveText("213 LGUs");
    await expect(
      page.getByRole("region", { name: "Screening outcomes" }).locator("li"),
    ).toHaveText(["Meet rule 213", "Outside rule 1,473", "Exceptions 37"]);
    await expect(
      page.locator('[aria-label="Regional screening rates"] svg'),
    ).toHaveCount(1);
    await expect(page.locator(".metric-grid .MuiChartsSurface-root svg")).toHaveCount(4);
    await expect(page.locator("#panel-simulator svg")).toHaveCount(1);

    for (const [threshold, changes, direction] of [
      [40, 73, "leave"],
      [60, 108, "enter"],
    ] as const) {
      await page.getByRole("radio", { name: threshold + "%" }).check();
      await expect(
        page.getByRole("heading", {
          name: new RegExp(`LGUs that would ${direction} review`),
        }),
      ).toBeVisible();
      await expect(page.locator("#affected tbody tr")).toHaveCount(changes);
    }

    const caseLink = page.locator("#affected tbody a").first();
    const affectedName = await caseLink.innerText();
    await caseLink.click();
    await expect(
      page.getByRole("heading", { name: affectedName, exact: true }),
    ).toBeVisible();
    await expect(page.locator(".brief-title")).toContainText(
      "Does not meet review rule",
    );

    await page.goto(server.url);
    await page.getByText(/Region table/).click();
    await page.getByRole("link", { name: "CAR", exact: true }).click();
    await expect(page.getByLabel("Region", { exact: true })).toHaveValue("CAR");

    await page
      .getByRole("link", { name: "LGU screening", exact: true })
      .click();
    await expect(
      page.locator('[aria-label="Agenda visual summary"] .MuiChartsSurface-root svg'),
    ).toHaveCount(2);
    const scopeCounts = page.locator(
      '[data-metric="meets"] .segmented-count, [data-metric="assessable"] .segmented-count, [data-metric="unable"] .segmented-count',
    );
    await expect(scopeCounts).toHaveText(["213", "1,686", "37"]);

    await page.getByLabel("Order by").selectOption("LGU name");
    await expect(
      page.getByRole("link", { name: "Export filtered agenda" }),
    ).toHaveCSS("color", "rgb(255, 255, 255)");
    const agenda = await download(page, "Export filtered agenda");
    const expected = JSON.parse(
      execFileSync(
        python,
        [
          "-c",
          "import csv,json,sys; print(json.dumps([r['LGU NAME'] for r in csv.DictReader(open(sys.argv[1], encoding='utf-8-sig'))]))",
          agenda,
        ],
        { encoding: "utf8" },
      ),
    );
    const displayed: string[] = [];
    for (let n = 1; n <= 9; n++) {
      await expect(page.getByText("Page " + n + " of 9")).toBeVisible();
      displayed.push(...(await page.locator(".case-link").allTextContents()));
      if (n < 9) await page.getByRole("button", { name: "Next" }).click();
    }
    expect(displayed).toEqual(expected);

    await page.getByLabel("Region", { exact: true }).selectOption("CAR");
    await page.getByLabel("Province").selectOption("Abra");
    await page.getByLabel("LGU type").selectOption("Municipality");
    await expect(scopeCounts).toHaveText(["1", "27", "0"]);
    await page.reload();
    const agendaPath = new URL(page.url()).search;

    const link = page.getByRole("link", { name: "Boliney" });
    await link.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "Boliney" })).toBeVisible();
    await expect(page.locator(".brief-kpi-strip .MuiChartsSurface-root svg")).toHaveCount(2);
    await expect(page.locator(".brief-chart-block .MuiChartsSurface-root svg")).toHaveCount(2);
    const pdf = path.join(dir, "brief.pdf");
    await page.pdf({ format: "A4", path: pdf });
    expect(execFileSync("pdfinfo", [pdf], { encoding: "utf8" })).toMatch(
      /Pages:\s+1\b/,
    );
    const printed = execFileSync("pdftotext", [pdf, "-"], { encoding: "utf8" });
    for (const text of [
      "4,219,197.52",
      "FY2023-LDRRMF-by-LGU.xlsx",
      "FY2024-LDRRMF-by-LGU.xlsx",
      "QUICK RESPONSE FUND",
      "ICARE 2026 Policy Hackathon",
      "State of Calamity",
    ]) {
      expect(printed).toContain(text);
    }

    await expect(page.getByText("Recommended checks.")).toBeVisible();
    await expect(page.locator(".case-brief form")).toHaveCount(0);
    expect((await page.request.post(server.url + "/api/reviews")).status()).toBe(405);
    await expect(stat(path.join(dir, "reviews.sqlite3"))).rejects.toHaveProperty("code", "ENOENT");

    await page.goto(server.url + "/" + agendaPath);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Agenda filters" }).click();
    const dialog = page.getByRole("dialog");
    await dialog
      .getByLabel("Screening result")
      .selectOption("Does not meet review rule");
    await dialog.getByRole("button", { name: "View agenda" }).click();
    await expect(page.getByText("26 LGUs", { exact: true })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);

    await page
      .getByRole("button", { name: "Open workspace navigation" })
      .click();
    await page.getByRole("link", { name: "Panel coverage" }).click();
    await expect(
      page
        .getByRole("table", { name: "Adjacent-year screening" })
        .locator("tbody tr"),
    ).toHaveCount(7);
    await expect(page.locator(".chart-frame .MuiChartsSurface-root svg")).toHaveCount(3);
    await page.getByText(/Inspect annual source inventory table/).click();
    await expect(
      page.getByRole("table", { name: "Annual source inventory" }),
    ).toBeVisible();

    await page
      .getByRole("button", { name: "Open workspace navigation" })
      .click();
    await page
      .getByRole("link", { name: "Source filings", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Source filings" }),
    ).toBeVisible();
    await expect(
      page.locator('[aria-label="Source filing summary"] .MuiChartsSurface-root svg'),
    ).toHaveCount(1);
    await page.getByText(/Dataset notes & caveats/).click();
    await expect(
      page.getByText(/RA 12000 Negros Island Region reclassifications/),
    ).toBeVisible();
    for (const dataset of ["LDRRMF", "ARI"]) {
      await page.getByLabel("Dataset", { exact: true }).selectOption(dataset);
      const csv = await download(page, "Export " + dataset + " filings");
      execFileSync(
        python,
        [
          "-c",
          [
            "import pandas as pd, sys",
            "from suri_pondo.panels import FILES",
            "expected = pd.read_parquet(FILES[sys.argv[1]]).to_csv(index=False).encode('utf-8-sig')",
            "assert open(sys.argv[2],'rb').read() == expected",
          ].join("\n"),
          dataset,
          csv,
        ],
        { cwd: root },
      );
    }
  } finally {
    await server.stop();
    await rm(dir, { recursive: true, force: true });
  }
});

test("interactive simulator slider, spotlight search, and rapid case triage", async ({
  page,
}) => {
  test.setTimeout(90_000);
  page.setDefaultTimeout(10_000);
  const dir = await mkdtemp(path.join(tmpdir(), "suri-overhaul-"));
  const server = await startServer(dir);
  try {
    await page.goto(server.url);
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
    const searchBox = page.getByLabel("Search LGUs, provinces, or regions");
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
    await expect(page.locator(".brief-title h1")).not.toHaveText("Boliney");

    // Filter agenda via Find LGU search input and verify CSV matches
    await page
      .getByRole("link", { name: "LGU screening", exact: true })
      .click();
    await page.getByLabel("Find LGU").fill("Boliney");
    await expect(page.getByText("1 LGUs", { exact: true })).toBeVisible();
    const filteredCsv = await readFile(
      await download(page, "Export filtered agenda"),
      "utf8",
    );
    expect(filteredCsv).toContain("Boliney");
    expect(filteredCsv.trim().split("\n")).toHaveLength(2);

    // Inspect the two source identities and the evidence gaps behind a single-year decline.
    await page.goto(server.url);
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

    await page.goto(server.url);
    await page.getByRole("tab", { name: /Fell below 50%/i }).click();
    await expect(
      page.getByRole("heading", { name: "LGUs that fell below 50%" }),
    ).toBeVisible();
    await expect(page.locator("#panel-declines .MuiChartsSurface-root svg")).toHaveCount(1);
    await page.getByRole("tab", { name: /Multi-year trend/i }).click();
    await expect(page.locator("#panel-trend .MuiChartsSurface-root svg")).toHaveCount(2);
    await page.getByRole("tab", { name: /Fell below 50%/i }).click();
    await page.locator("#panel-declines").getByRole("link", { name: "Goa", exact: true }).click();
    await expect(page.locator(".brief-title")).toContainText(
      "Does not meet review rule",
    );
    await expect(page.getByRole("heading", { name: "Program utilization fell below 50%" })).toBeVisible();
    await expect(page.locator(".brief-records")).toContainText("procurement milestones");
    await expect(page.locator(".case-brief form")).toHaveCount(0);
  } finally {
    await server.stop();
    await rm(dir, { recursive: true, force: true });
  }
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
    await page.getByRole("link", { name: "Budget Flow", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Budget Flow" }),
    ).toBeVisible();
    await expect(
      page.locator('[aria-label="Budget Flow visual summary"] .MuiChartsSurface-root svg'),
    ).toHaveCount(2);
    await expect(
      page
        .getByRole("region", { name: "LGU boundaries map" })
        .locator("path.leaflet-interactive"),
    ).toHaveCount(82);

    await page.getByLabel("Search LGU").fill("Metro Manila");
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
    await expect(
      page.getByRole("button", { name: "View cities" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "View municipalities" }).click();
    await page.getByLabel("Search LGU").fill("Boliney");
    await page
      .getByRole("button", { name: "Boliney", exact: true })
      .press("Enter");
    await page.getByRole("button", { name: "View barangays" }).click();
    await expect(map.locator("path.leaflet-interactive")).toHaveCount(8);
    await page
      .getByRole("combobox", { name: "Compliance", exact: true })
      .selectOption("Confirmed non-compliance");
    await page.getByRole("combobox", { name: "Map shows" }).selectOption("status");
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

test("Flood-control contract verification docket, Capiz 2nd DEO pilot, and printable 22GP0062 dossier", async ({
  page,
}) => {
  test.setTimeout(90_000);
  page.setDefaultTimeout(10_000);
  const dir = await mkdtemp(path.join(tmpdir(), "suri-flood-"));
  const server = await startServer(dir);
  try {
    await page.goto(server.url);
    await page
      .getByRole("link", { name: "Flood contracts", exact: true })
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
    await expect(sidePanel.locator(".flood-panel-gauges .MuiChartsSurface-root svg")).toHaveCount(2);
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
      "DPWH amount_paid_php is ₱0",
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
    const ids = JSON.parse(
      execFileSync(
        python,
        [
          "-c",
          "import csv,json,sys; print(json.dumps([r['Contract ID'] for r in csv.DictReader(open(sys.argv[1], encoding='utf-8-sig'))]))",
          csvPath,
        ],
        { encoding: "utf8" },
      ),
    );
    expect(ids).toEqual(["22GP0056", "22GP0062"]);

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
    await sidePanel
      .getByRole("button", { name: "Copy records request" })
      .click();
    await expect(
      sidePanel.getByRole("button", { name: "Copied request" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Open pilot case (22GP0062)" }),
    ).toHaveAttribute("href", "/flood-contracts?contract=22GP0062");

    // Open full evidence brief from side panel and verify 1-page printable dossier
    await sidePanel
      .getByRole("link", { name: "Open full evidence brief" })
      .click();
    await expect(
      page.getByRole("heading", { name: "22GP0062", exact: true }),
    ).toBeVisible();
    await expect(page.locator(".flood-dossier-charts .MuiChartsSurface-root svg")).toHaveCount(2);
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
      (await page.request.post(server.url + "/api/flood-contracts")).status(),
    ).toBe(405);
    await expect(
      stat(path.join(dir, "reviews.sqlite3")),
    ).rejects.toHaveProperty("code", "ENOENT");

    const pdf = path.join(dir, "contract-22gp0062.pdf");
    await page.pdf({ format: "A4", path: pdf });
    expect(execFileSync("pdfinfo", [pdf], { encoding: "utf8" })).toMatch(
      /Pages:\s+1\b/,
    );
    const printed = execFileSync("pdftotext", [pdf, "-"], { encoding: "utf8" });
    for (const text of [
      "22GP0062",
      "Capiz 2nd District Engineering Office",
      "43,225,821.07",
      "102.37%",
      "ICARE 2026 Policy Hackathon",
    ]) {
      expect(printed).toContain(text);
    }

    // Mobile reflow verification across dossier, workspace, filters, and dialogs
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
    await page.getByRole("link", { name: "Back to flood contracts" }).click();
    await expect(
      page.getByRole("heading", { name: "Flood contract review", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);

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
  } finally {
    await server.stop();
    await rm(dir, { recursive: true, force: true });
  }
});
