import { expect, test as base } from "@playwright/test";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { CompareResponse, ExploreMapResponse, ExploreResponse, RegistryResponse } from "../src/lib/types";

const root = fileURLToPath(new URL("../../", import.meta.url));
const python = process.env.PYTHON || path.join(root, ".venv/bin/python");
const test = base.extend<{}, { workspace: string }>({
  workspace: [async ({}, use) => {
    const directory = await mkdtemp(path.join(tmpdir(), "suri-pdss-"));
    const server = spawn(python, ["-m", "uvicorn", "suri_pondo.web:app", "--port", "0"], {
      cwd: root,
      env: { ...process.env, SURI_PONDO_DB: path.join(directory, "reviews.sqlite3"), SURI_PONDO_BUDGET_EVIDENCE: "" },
      stdio: ["ignore", "ignore", "pipe"],
    });
    try {
      const url = await new Promise<string>((resolve, reject) => {
        let log = "";
        server.once("error", reject);
        server.once("exit", () => reject(Error(log)));
        server.stderr.on("data", (chunk) => {
          log += chunk;
          const listening = log.match(/Uvicorn running on (http:\/\/127\.0\.0\.1:\d+)/);
          if (listening) resolve(listening[1]);
        });
      });
      await use(url);
    } finally {
      if (server.pid && server.exitCode == null && server.signalCode == null) {
        const exited = once(server, "exit");
        server.kill();
        await exited;
      }
      await rm(directory, { recursive: true, force: true });
    }
  }, { scope: "worker", timeout: 90_000 }],
});

test.use({ actionTimeout: 12_000 });

test("contextual tooltips describe tabs on hover and keyboard focus", async ({ page, workspace }) => {
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(workspace + "/decision-overview");
  const cutoff = page.getByRole("tab", { name: "Spending cutoffs" });
  const tooltip = page.getByRole("tooltip");
  await cutoff.hover({ position: { x: 5, y: 15 }, timeout: 30_000 });
  await expect(tooltip).toContainText("40%, 50%, or 60%");
  await expect(cutoff).toHaveAccessibleDescription(/40%, 50%, or 60%/);
  await expect(cutoff).toHaveAttribute("data-state", "active");

  await page.getByRole("link", { name: "Data & Methods", exact: true }).click();
  const registry = page.getByRole("tab", { name: "Source Registry & Compliance" });
  const coverage = page.getByRole("tab", { name: "Panel Coverage & Exclusions" });
  await registry.focus();
  await expect(tooltip).toContainText("recorded checksum");
  await page.keyboard.press("ArrowRight");
  await expect(coverage).toBeFocused();
  await expect(coverage).toHaveAttribute("data-state", "active");
  await expect(tooltip).toContainText("which were excluded");
  await page.keyboard.press("Escape");
  await expect(tooltip).toHaveCount(0);
  await expect(coverage).toBeFocused();
});

test("overview rankings, scenario sensitivity, and map preserve the population denominator", async ({ page, workspace }) => {
  test.setTimeout(90_000);
  await page.goto(workspace + "/decision-overview");
  await expect(page.getByRole("heading", { name: "Decision Overview" })).toBeVisible();
  const baseline = page.getByLabel(/Published screening baseline/);
  for (const value of ["213", "1,686", "37", "₱11.07B"]) {
    await expect(baseline.getByText(value, { exact: true })).toBeVisible();
  }
  const leads = page.locator(".overview-leads .lead-jurisdiction strong");
  await expect(leads).toHaveCount(5);
  const pesoLeads = await leads.allTextContents();
  await page.getByRole("button", { name: "Gap / ARI (%)", exact: true }).click();
  await expect(leads).toHaveCount(5);
  await expect(leads).not.toHaveText(pesoLeads);
  const spotlightOpener = page.getByRole("button", { name: "Search LGUs" });
  await spotlightOpener.press("Enter");
  await expect(page.getByRole("combobox", { name: "Search LGUs" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(spotlightOpener).toBeFocused();
  await page.getByRole("link", { name: "Open Priority Explorer" }).click();

  const population = page.getByLabel("Population in the selected geography");
  await expect(population).toContainText("1,723");
  const ranked = page.getByRole("region", { name: "Scrollable ranked jurisdictions" });
  const perResident = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/agenda" && url.searchParams.get("sort") === "Gap per resident (PHP)";
  });
  await page.getByRole("button", { name: "Gap per resident (PHP)", exact: true }).click();
  const ranking = await perResident;
  expect(ranking.ok()).toBe(true);
  const rankedData: ExploreResponse = await ranking.json();
  expect(rankedData.rows.length).toBeGreaterThan(1);
  expect(rankedData.rows[0]["Program gap per resident (PHP)"]).toBeGreaterThanOrEqual(
    rankedData.rows[1]["Program gap per resident (PHP)"]!,
  );
  await expect(ranked.locator("tbody tr").first()).toContainText(rankedData.rows[0]["LGU NAME"]);
  await expect(population).toContainText("1,723");

  await page.getByRole("button", { name: "Filters", exact: true }).click();
  const scenario = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/agenda" && url.searchParams.get("threshold") === "40";
  });
  await page.getByRole("button", { name: "40%", exact: true }).click();
  await page.keyboard.press("Escape");
  const scenarioResponse = await scenario;
  expect(scenarioResponse.ok()).toBe(true);
  const scenarioData: ExploreResponse = await scenarioResponse.json();
  expect(scenarioData.is_scenario).toBe(true);
  expect(scenarioData.population).toBe(rankedData.population);
  expect(scenarioData.counts.assessable).toBe(rankedData.counts.assessable);
  expect(scenarioData.counts.meets).toBeLessThan(rankedData.counts.meets);
  await expect(page.getByRole("status").filter({ hasText: "40% cutoff" })).toContainText("published baseline remains 50%");
  await expect(population).toContainText("1,723");

  const mapResponse = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/explore/map" && url.searchParams.get("threshold") === "40";
  });
  const rankedUrl = page.url();
  await page.getByRole("link", { name: "Geographic map", exact: true }).click();
  expect((await mapResponse).ok()).toBe(true);
  await expect(page.locator(".leaflet-container path.leaflet-interactive").first()).toBeVisible();
  const legend = page.getByLabel(/^Legend for /);
  await expect(legend).toBeVisible();
  await expect(legend).toContainText("Needs review (<40%)");
  await page.getByRole("link", { name: "Open Priority Explorer", exact: true }).click();
  await expect(page).toHaveURL(rankedUrl);
  await expect(ranked).toBeVisible();
  await expect(page.getByRole("button", { name: "Gap per resident (PHP)", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(population).toContainText("1,723");
});

test("single-year simulator sends the same cohort to Explorer and its map", async ({ page, workspace }) => {
  test.setTimeout(90_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(workspace + "/simulator?years_required=1");
  await expect(page.getByText("349 LGUs reported spending below 50% in FY2024.")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("link", { name: "Open in Priority Explorer" }).click();
  await expect(page).toHaveURL(/\/explore\?.*years_required=1/);
  await expect(page.getByLabel("Population in the selected geography")).toContainText("349");
  await expect(page.getByRole("link", { name: "Export CSV" })).toHaveAttribute("href", /years_required=1/);
  const map = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/explore/map" && url.searchParams.get("years_required") === "1";
  });
  await page.getByRole("link", { name: "Geographic map" }).click();
  expect((await map).ok()).toBe(true);
  await expect(page.getByRole("heading", { name: "LGU map" })).toBeVisible();
});

test("NOAH map controls shade hazards, show coverage gaps, and preserve the selected layer", async ({ page, workspace }) => {
  const mapResponse = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/explore/map");
  await page.goto(workspace + "/fiscal-context?year=2024&layer=ldrrmf");
  const map: ExploreMapResponse = await (await mapResponse).json();
  const stormSurgePct = map.features.find(({ properties }) =>
    properties.name === "Isabela" && properties.province === "Isabela" && properties.lgu_type === "Province"
  )?.properties.hazard_storm_surge_pct;
  expect(stormSurgePct).toEqual(expect.any(Number));
  const mode = page.getByRole("button", { name: "NOAH hazards" });
  const isabela = page.getByRole("button", { name: "Inspect Isabela, Isabela", exact: true });
  await expect(isabela).toHaveAttribute("fill", "#bd7620");
  await mode.click();
  await expect(mode).toHaveAttribute("aria-pressed", "true");
  await expect(isabela).toHaveAttribute("fill", "#dc5324");
  await expect(page.getByRole("button", { name: "Inspect Guimaras, Guimaras", exact: true })).toHaveAttribute("fill", "#B7C1CE");
  await expect(page.getByLabel(/^Legend for /)).toContainText("No data");

  await isabela.focus();
  await page.keyboard.press("Enter");
  const inspector = page.getByRole("complementary", { name: "Selected jurisdiction" });
  await expect(inspector.getByText("17.95%", { exact: true })).toBeVisible();
  await expect(inspector.getByText("Gap per resident (PHP)", { exact: true })).toBeHidden();
  await inspector.getByText("Details", { exact: true }).click();
  await expect(inspector.getByText("Gap per resident (PHP)", { exact: true })).toBeVisible();

  await page.getByLabel("Map shows").selectOption("hazard_storm_surge_pct");
  await expect(inspector.getByText(`${stormSurgePct?.toFixed(2)}%`, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await expect(page.getByLabel("Review period")).toHaveValue("2024");
  await expect(page.getByLabel("Result cohort")).toHaveValue("All results");
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(page.getByLabel("Map shows")).toHaveValue("hazard_storm_surge_pct");

  await page.goto(workspace + "/decision-overview?year=2024");
  await page.getByRole("link", { name: "Open NOAH hazard map" }).click();
  await expect(mode).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Map shows")).toHaveValue("hazard_flood_high_med_pct");
  await expect(isabela).toHaveAttribute("fill", "#dc5324");
});

test("comparison preset and selection limits follow the shareable URL", async ({ page, workspace }) => {
  await page.goto(workspace + "/compare");
  const preset = page.getByRole("button", { name: "Compare representative cases" });
  await preset.click();
  const selected = page.getByLabel("Selected LGUs");
  await expect(selected).toContainText("3 of 4 selected");
  const presetIds = new URL(page.url()).searchParams.getAll("id");
  expect(presetIds).toHaveLength(3);
  for (const name of ["Cebu City", "Boliney", "Caluya"]) {
    await expect(selected.getByRole("button", { name: `Remove ${name}`, exact: true })).toBeVisible();
  }
  const picker = page.getByRole("searchbox", { name: "Search LGUs to compare" });
  await picker.fill("Goa");
  await page.getByRole("button", { name: "Add Goa", exact: true }).click();
  await expect(picker).toBeDisabled();
  await expect(selected).toContainText("4 of 4 selected");
  await page.reload();
  await expect(selected).toContainText("4 of 4 selected");
  await page.goBack();
  await expect(selected).toContainText("3 of 4 selected");
  expect(new URL(page.url()).searchParams.getAll("id")).toEqual(presetIds);
  await page.goBack();
  await expect(selected).toContainText("0 of 4 selected");
  await expect(preset).toBeVisible();
  const savedIds = await page.evaluate(() => JSON.parse(sessionStorage.getItem("suri_pondo_compare_v1")!));
  expect(savedIds).toEqual([]);
});

test("three LGUs move from comparison through case evidence to a persisted two-authority hearing workspace", async ({ page, workspace }, testInfo) => {
  test.setTimeout(120_000);
  await page.goto(workspace + "/compare");
  const names = ["Cebu City", "Boliney", "Caluya"];
  const picker = page.getByRole("searchbox", { name: "Search LGUs to compare" });
  await expect(page.getByRole("button", { name: "Compare representative cases" })).toBeVisible();
  for (const name of names) {
    await picker.fill(name);
    await page.getByRole("button", { name: `Add ${name}`, exact: true }).click();
  }
  const selectedIds = new URL(page.url()).searchParams.getAll("id");
  expect(selectedIds).toHaveLength(3);
  const response = await page.request.get(workspace + "/api/compare?" + new URL(page.url()).searchParams);
  expect(response.ok()).toBe(true);
  const comparison: CompareResponse = await response.json();

  const rank = page.getByRole("table", { name: "Prioritization rank shifts" });
  await expect(rank.locator("tbody tr")).toHaveCount(3);
  for (const item of comparison.items) {
    const row = rank.getByRole("row", { name: new RegExp(item.lgu_name) });
    for (const [key, index] of [
      ["gap_php_rank", 0], ["gap_ari_rank", 1], ["gap_per_resident_rank", 2],
    ] as const) {
      const exact = item.rank_positions[key];
      await expect(row.getByRole("cell").nth(index)).toContainText(exact == null ? "Unavailable" : "#" + exact.toLocaleString("en-PH"));
    }
  }
  await expect(page.getByRole("region", { name: "Compatibility disclosure" })).toContainText("Mixed LGU types");
  const matrix = page.getByRole("table", { name: "Side-by-side evidence" });
  await expect(matrix.getByRole("columnheader", { name: /Cebu City|Boliney|Caluya/ })).toHaveCount(3);
  for (const label of ["Program appropriation", "Reported expenditure", "2024 Population", "Gap per resident", "NTA / IRA and local revenue", "Statutory flags", "PhilGEPS pilot", "Hazard context"]) {
    await expect(matrix.getByRole("row", { name: new RegExp("^" + label) }).getByRole("cell")).toHaveCount(3);
  }
  const charts = matrix.getByRole("row", { name: /^FY2018–FY2025/ });
  await expect(charts.locator(".MuiChartsSurface-root")).toHaveCount(3);
  const levels = await charts.locator(".MuiChartsSurface-root").evaluateAll(
    (elements) => elements.map((element) => [...element.querySelectorAll("text")].map((tick) => tick.textContent).filter((text) => text?.endsWith("%"))),
  );
  expect(levels[0].length).toBeGreaterThan(1);
  expect(levels[1]).toEqual(levels[0]);
  expect(levels[2]).toEqual(levels[0]);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.getByRole("button", { name: "Add All to Hearing Agenda →" }).click();
  await expect(matrix.getByRole("button", { name: "On Hearing Agenda" })).toHaveCount(3);

  const cebuCol = comparison.items.findIndex((item) => item.lgu_name === "Cebu City");
  await matrix.getByRole("row", { name: /^Case actions/ }).getByRole("cell").nth(cebuCol)
    .getByRole("link", { name: "Open Case Workspace" }).click();
  await expect(page).toHaveURL(/\/case\?id=/);
  await expect(page.getByRole("heading", { name: "Cebu City", exact: true })).toBeVisible();
  await page.getByText("Detailed Fiscal Figures, Population & ARI Tables").click();
  await expect(page.getByRole("heading", { name: "Population Context" })).toBeVisible();
  await expect(page.getByRole("region", { name: "At a glance insights" }).getByText(/residents · PSA 2024/i)).toBeVisible();
  await expect(page.getByRole("heading", { name: "ARI Fiscal Composition" })).toBeVisible();
  await page.getByRole("tab", { name: "Procurement Context", exact: true }).click();
  const awards = page.getByRole("table", { name: "PhilGEPS awards" });
  await expect(awards.locator("tbody tr").first()).toBeVisible();
  await page.getByRole("button", { name: "Reconciliation note" }).focus();
  await expect(page.getByRole("tooltip")).toContainText("Award ≠ payment, expenditure or delivery");
  await expect(awards.getByRole("columnheader", { name: "Funding-source status" })).toBeVisible();

  await page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: /^Hearing Agenda/ }).click();
  await expect(page.getByText("Saved on this device")).toBeVisible();
  const localTab = page.getByRole("tab", { name: "Local LDRRMF" });
  const nationalTab = page.getByRole("tab", { name: "National DPWH" });
  await expect(localTab).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "Review packet" })).toBeEnabled();

  const shortlist = page.getByRole("region", { name: "Shortlist" });
  const caseRow = (name: string) => shortlist.getByRole("button", { name: new RegExp(name) });
  const editor = page.getByRole("region", { name: "Case editor" });
  const card = editor.getByRole("article");
  await caseRow("Caluya").click();
  await editor.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(caseRow("Caluya")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(caseRow("Caluya")).toBeVisible();
  await caseRow("Caluya").click();
  await editor.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("button", { name: "Add LGUs" }).click();
  await expect(page.getByRole("searchbox", { name: "Search LGUs to add" })).toBeFocused();
  await page.getByRole("searchbox", { name: "Search LGUs to add" }).fill("Caluya");
  await page.getByRole("button", { name: "Add Caluya" }).click();
  await expect(card.getByRole("heading", { name: "Caluya" })).toBeVisible();
  await page.getByRole("button", { name: "Add LGUs" }).click();
  await expect(page.getByLabel("Hearing title", { exact: true })).toBeHidden();
  await page.getByText("Session details", { exact: true }).click();
  await page.getByLabel("Hearing title", { exact: true }).fill("PDSS verification hearing");

  const rows = shortlist.locator(".hearing-shortlist-row");
  const promoted = ((await rows.nth(1).locator("strong").textContent()) ?? "").trim();
  expect(promoted).toBeTruthy();
  await caseRow(promoted).click();
  await card.getByRole("button", { name: "Move up" }).click();
  await expect(rows.first()).toContainText(promoted);
  const showPreview = () => page.getByRole("button", { name: "Review packet" }).click();
  const edit = () => page.getByRole("button", { name: "Edit packet" }).click();
  const document = page.getByRole("region", { name: "Hearing document" });
  await showPreview();
  await expect(page.getByRole("button", { name: "Print A4 PDF" })).toBeEnabled();
  await expect(document.getByRole("article")).toHaveCount(3);
  await expect(document.getByRole("heading", { name: "Hearing questions" })).toHaveCount(0);
  await expect(document.getByRole("heading", { name: "Document requests" })).toHaveCount(0);
  await expect(document).toContainText("4,219,197.52");
  await expect(document).toContainText("FY2024-LDRRMF-by-LGU.xlsx");
  await edit();

  const openFollowups = () => card.locator("summary").filter({ hasText: /^Follow-ups/ }).click();
  await openFollowups();
  const question = card.getByRole("group", { name: "Hearing questions" }).getByRole("checkbox").first();
  const request = card.getByRole("group", { name: "Document requests" }).getByRole("checkbox").first();
  await expect(question).not.toBeChecked();
  await expect(request).not.toBeChecked();
  const questionText = (await question.evaluate((input: HTMLInputElement) => input.labels?.[0]?.querySelector("span")?.firstChild?.textContent))!;
  const requestText = (await request.evaluate((input: HTMLInputElement) => input.labels?.[0]?.querySelector("span")?.firstChild?.textContent))!;
  await question.check();
  await card.getByRole("textbox", { name: "Custom question" }).fill("What did the committee verify?");
  const otherCase = names.find((name) => name !== promoted)!;
  await caseRow(otherCase).click();
  await openFollowups();
  await expect(card.getByRole("textbox", { name: "Custom question" })).toHaveValue("");
  await caseRow(promoted).click();
  await expect(card.getByRole("textbox", { name: "Custom question" })).toHaveValue("What did the committee verify?");
  await card.getByRole("button", { name: "Add question", exact: true }).click();
  await card.getByRole("textbox", { name: "Custom request" }).fill("Provide the certified committee minutes.");
  await card.getByRole("button", { name: "Add request", exact: true }).click();
  await card.getByRole("textbox", { name: "Custom request" }).fill("Unsubmitted request");
  const notes = "Reconcile obligations against signed records. " +
    "Verify the dated work plans, approved purchase orders and corresponding disbursement records. ".repeat(19) +
    "Confirm the final ledger entry.";
  await card.getByText("Analyst notes", { exact: true }).click();
  await card.getByRole("textbox", { name: "Analyst deliberation notes" }).fill(notes);

  async function verifyPreview() {
    await expect(document.getByRole("heading", { name: "PDSS verification hearing" })).toBeVisible();
    const casePreview = document.getByRole("article").first();
    await expect(casePreview).toHaveAttribute("aria-label", promoted);
    for (const value of [notes, questionText, "What did the committee verify?", "Provide the certified committee minutes.", "Evidence and sources", "FY2024-LDRRMF-by-LGU.xlsx"]) {
      await expect(casePreview).toContainText(value);
    }
    await expect(document).toContainText("wrongdoing");
    for (const value of [requestText, "Unsubmitted request"]) {
      expect(value).toBeTruthy();
      await expect(casePreview).not.toContainText(value);
    }
    const documentText = await casePreview.innerText();
    expect(documentText.indexOf("Evidence and sources")).toBeLessThan(documentText.indexOf("Hearing questions"));
  }
  await showPreview();
  await verifyPreview();
  await edit();
  await expect(card.getByRole("textbox", { name: "Custom request" })).toHaveValue("Unsubmitted request");
  await page.reload();
  await expect(card.getByRole("textbox", { name: "Analyst deliberation notes" })).toHaveValue(notes);
  await expect(question).toBeChecked();
  await expect(request).not.toBeChecked();
  await showPreview();
  await verifyPreview();

  const entries = await page.evaluate(() => JSON.parse(localStorage.getItem("suri_pondo_hearing_agenda_v1")!).localCases);
  expect(entries.map(({ lguName }: { lguName: string }) => lguName)).toContain(promoted);
  expect(entries[0].notes).toBe(notes);

  const formats = [["Markdown (.md)", ".md"], ["JSON summary (read-only)", ".json"], ["CSV spreadsheet", ".csv"]] as const;
  async function downloadPacket(label: string, filename: string) {
    const moreFormats = page.getByRole("button", { name: "More formats" });
    await moreFormats.click();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: label, exact: true }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe(filename);
    return readFile((await file.path())!, "utf8");
  }

  for (const [label, suffix] of formats) {
    const content = await downloadPacket(label, "local-ldrrmf-hearing-agenda" + suffix);
    expect(content).toContain(notes);
    expect(content).toContain(questionText);
    expect(content).toContain("Provide the certified committee minutes.");
    expect(content).not.toContain("Unsubmitted request");
  }
  const pdf = testInfo.outputPath("hearing-agenda.pdf");
  await page.evaluate(() => window.document.fonts.ready);
  await page.pdf({ path: pdf, preferCSSPageSize: true });
  const info = execFileSync("pdfinfo", [pdf], { encoding: "utf8" });
  const printed = execFileSync("pdftotext", ["-layout", pdf, "-"], { encoding: "utf8" });
  expect(info).toMatch(/^Page size:\s+[\d.]+ x [\d.]+ pts \(A4\)$/m);
  expect(Number(info.match(/^Pages:\s+(\d+)$/m)?.[1])).toBeGreaterThan(1);
  for (const value of [...names, "Reconcile obligations against signed records.", "Confirm the final ledger entry.", "Evidence and sources", "FY2024-LDRRMF-by-LGU.xlsx", "4,219,197.52", "500,000.00"]) {
    expect(printed.replace(/\s+/g, " ")).toContain(value);
  }

  await edit();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => window.document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await expect(shortlist).toBeVisible();
  await expect(editor).toBeHidden();
  await caseRow(promoted).click();
  await expect(editor.getByRole("heading", { name: promoted, exact: true })).toBeFocused();
  await expect(shortlist).toBeHidden();
  await editor.getByRole("button", { name: "Back to shortlist" }).click();
  await expect(caseRow(promoted)).toBeFocused();
  await page.setViewportSize({ width: 1366, height: 768 });

  await page.getByRole("link", { name: "Public Infrastructure", exact: true }).click();
  await page.getByRole("link", { name: "DPWH Flood Control Review", exact: true }).click();
  const search = page.getByRole("searchbox", { name: "Search contracts" });
  await search.fill("22GP0062");
  await search.press("Enter");
  await page.getByRole("row").filter({ hasText: "22GP0062" }).getByRole("link", { name: "Review case" }).click();
  await expect(page).toHaveURL(/contract=22GP0062/);
  await expect(page.getByRole("main").getByText("22GP0062", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Add to Review Packet" }).click();
  await page.getByRole("link", { name: "Open review packet" }).click();
  await expect(nationalTab).toHaveAttribute("aria-selected", "true");
  await expect(card).toHaveAccessibleName("22GP0062");
  await nationalTab.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(localTab).toBeFocused();
  await expect(localTab).toHaveAttribute("aria-selected", "true");
  await expect(card).toHaveAccessibleName(promoted);
  await showPreview();
  await expect(document).not.toContainText("22GP0062");
  await nationalTab.click();
  await expect(nationalTab).toHaveAttribute("aria-selected", "true");
  await expect(document).toContainText("22GP0062");
  await expect(document).toContainText("Payment data unavailable");
  await expect(document.getByRole("rowheader", { name: "Contract cost" })).toBeVisible();
  await expect(document.getByRole("heading", { name: "Hearing questions" })).toHaveCount(0);
  await expect(document.getByRole("heading", { name: "Document requests" })).toHaveCount(0);
  await expect(document).toContainText("DPWH contract snapshot");
  await expect(document.getByRole("rowheader", { name: "Program gap" })).toHaveCount(0);
  for (const name of names) await expect(document).not.toContainText(name);
  for (const [label, suffix] of formats) {
    const content = await downloadPacket(label, "national-dpwh-review-packet" + suffix);
    expect(content).toContain("22GP0062");
    expect(content).toContain("Payment data unavailable");
    for (const name of names) expect(content).not.toContain(name);
  }
  const nationalPdf = testInfo.outputPath("national-review-packet.pdf");
  await page.pdf({ path: nationalPdf, preferCSSPageSize: true });
  const nationalPrinted = execFileSync("pdftotext", [nationalPdf, "-"], { encoding: "utf8" });
  expect(nationalPrinted).toContain("22GP0062");
  expect(nationalPrinted).toContain("Payment data unavailable");
  for (const name of names) expect(nationalPrinted).not.toContain(name);

  await edit();
  await openFollowups();
  const scheduleQuestion = card.getByRole("checkbox", { name: /116 days/ });
  await expect(scheduleQuestion).not.toBeChecked();
  await scheduleQuestion.check();
  await showPreview();
  await expect(document).toContainText("116 days after original target");
  await expect(document.getByRole("heading", { name: "Document requests" })).toHaveCount(0);
  await edit();
  await page.getByRole("button", { name: "Defer", exact: true }).click();
  await expect(page.getByText("All cases are deferred.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Review packet" })).toHaveCount(0);
  const deferredDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Editable packet JSON (.json)", exact: true }).click();
  const draft = await deferredDownload;
  expect(draft.suggestedFilename()).toBe("national-dpwh-review-packet-editable.json");
  const editable = JSON.parse(await readFile((await draft.path())!, "utf8"));
  expect(editable.nationalContracts).toEqual([expect.objectContaining({ contractId: "22GP0062", deferred: true })]);
  await draft.delete();
  await page.getByRole("button", { name: "Restore to packet" }).click();
  await expect(page.getByRole("button", { name: "Review packet" })).toBeEnabled();
});

test("hearing shortlist handles long and duplicate names, missing values and failed browser saves", async ({ page, workspace }) => {
  const key = "suri_pondo_hearing_agenda_v1";
  await page.addInitScript((key) => {
    const entry = {
      year: 2024, region: "Eastern Visayas", lguType: "Municipality", result: "Unable to assess",
      earlierPct: null, latestPct: null, programGapPhp: null, gapAriPct: null, gapPerResidentPhp: null,
      population: null, populationYear: null, statutoryFlags: [], summaryFinding: "The source does not report a usable figure.",
      recommendedQuestions: [], recommendedRequests: [], sources: [],
      evidence: { appropriation: "Unavailable", expenditure: "Unavailable", income: "Unavailable", populationCaveat: "Unavailable", statutoryNotes: [], incomeSources: [] },
      selectedQuestionIds: [], selectedRequestIds: [], customQuestions: [], customRequests: [], notes: "",
      addedAt: "2026-12-07T00:00:00Z",
    };
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      localCases: [
        { ...entry, caseId: "isidro-samar", lguName: "San Isidro", province: "Northern Samar" },
        { ...entry, caseId: "isidro-leyte", lguName: "San Isidro", province: "Leyte", deferred: true },
        ...Array.from({ length: 211 }, (_, index) => ({
          ...entry, caseId: "audit-" + index, lguName: index === 210 ? "Island Garden City of Samal" : "Test case " + (index + 1),
          province: index === 210 ? "Davao del Norte" : "Leyte",
        })),
      ],
    }));
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === key && document.documentElement.dataset.failAgendaSave === "true") {
        throw new DOMException("Simulated full storage", "QuotaExceededError");
      }
      return original.call(this, name, value);
    };
  }, key);

  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto(workspace + "/hearing-agenda");
  const shortlist = page.getByRole("region", { name: "Shortlist" });
  const editor = page.getByRole("region", { name: "Case editor" });
  const filter = page.getByRole("searchbox", { name: "Search shortlist" });
  await expect(shortlist).toBeInViewport();
  await expect(page.getByText("212 included", { exact: true })).toBeVisible();
  await expect(page.getByText("1 deferred", { exact: true })).toBeVisible();
  await filter.fill("San Isidro");
  await expect(shortlist.getByRole("button", { name: /San Isidro/ })).toHaveCount(2);
  await expect(shortlist.getByRole("button", { name: /San Isidro.*Northern Samar/ })).toBeVisible();
  await expect(shortlist.getByRole("button", { name: /San Isidro.*Leyte/ })).toBeVisible();
  await filter.fill("Davao del Norte");
  const samal = shortlist.getByRole("button", { name: /Island Garden City of Samal/ });
  await samal.click();
  await expect(editor.locator("dd").first()).toHaveText("Unavailable");
  await expect(page.locator(".hearing-case")).toHaveCount(1);
  await page.evaluate(() => { document.documentElement.dataset.failAgendaSave = "true"; });
  const note = "Verify https://documents.example.org/2024/CertifiedLocalDisasterRiskReductionAndManagementFundFinancialStatement";
  const notes = editor.getByRole("textbox", { name: "Analyst deliberation notes" });
  await editor.getByText("Analyst notes", { exact: true }).click();
  await notes.fill(note);
  await expect(page.getByRole("alert")).toContainText("Changes are unsaved");
  await expect(page.getByText("Saved on this device")).toHaveCount(0);
  await page.evaluate(() => { delete document.documentElement.dataset.failAgendaSave; });
  await page.getByRole("button", { name: "Retry save" }).click();
  await expect(page.getByText("Saved on this device")).toBeVisible();
  await page.reload();
  await filter.fill("Davao del Norte");
  await samal.click();
  await expect(notes).toHaveValue(note);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test("hearing contract suggestions honor the docket cutoff and preserve saved follow-ups", async ({ page, workspace }) => {
  test.setTimeout(90_000);
  await page.goto(workspace + "/infrastructure?q=22GP0062&threshold_days=150");
  await page.getByRole("button", { name: "Add 22GP0062 to national review packet" }).click();
  await page.evaluate(() => {
    const key = "suri_pondo_hearing_agenda_v1";
    const saved = JSON.parse(localStorage.getItem(key)!);
    saved.nationalContracts.push({
      ...saved.nationalContracts[0],
      contractId: "22GP0056",
      thresholdDays: undefined,
      selectedQuestionIds: ["q_schedule"],
      customQuestions: ["Check the previous committee minutes."],
      selectedRequestIds: ["r_coa_dpwh"],
      notes: "Carry forward the previous session’s follow-up.",
    });
    localStorage.setItem(key, JSON.stringify(saved));
  });
  await page.goto(workspace + "/hearing-agenda?packet=national");
  const editor = page.getByRole("region", { name: "Case editor" });
  await expect(editor.getByRole("link", { name: "View contract evidence" })).toHaveAttribute("href", /threshold_days=150/);
  const response = page.waitForResponse((res) => res.url().includes("/api/flood-contracts/22GP0062?threshold_days=150"));
  await editor.locator("summary").filter({ hasText: /^Follow-ups/ }).click();
  expect((await response).ok()).toBe(true);
  const awardQuestion = editor.getByRole("checkbox", { name: /Recorded award-to-ABC ratio/ });
  await expect(awardQuestion).toBeVisible();
  await expect(awardQuestion).not.toBeChecked();
  await expect(editor.getByText(/after original target/)).toHaveCount(0);
  await awardQuestion.check();

  await page.getByRole("button", { name: "Review packet" }).click();
  const document = page.getByRole("region", { name: "Hearing document" });
  const current = document.getByRole("article", { name: "22GP0062" });
  const legacy = document.getByRole("article", { name: "22GP0056" });
  await expect(current).toContainText("Recorded award-to-ABC ratio");
  await expect(current).toContainText("DPWH contract snapshot");
  await expect(current.getByRole("heading", { name: "Document requests" })).toHaveCount(0);
  await expect(legacy).toContainText("Which approved schedules, extensions, and accomplishment records");
  await expect(legacy).toContainText("Obtain the signed contract");
  await expect(legacy).toContainText("Check the previous committee minutes.");
  await expect(legacy).toContainText("Carry forward the previous session’s follow-up.");
});

test("data methods exposes checksums, keyboard tabs, empty filings and browser history", async ({ page, workspace }) => {
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(true);
  await page.goto(workspace + "/data-methods");
  await expect(page.getByRole("heading", { name: "Hackathon External-Data & Compliance Notice" })).toBeVisible();
  const registry = await page.request.get(workspace + "/api/registry");
  expect(registry.ok()).toBe(true);
  const data: RegistryResponse = await registry.json();
  const datasets = [...data.primary_datasets, ...data.supplemental_datasets];
  const checksums = datasets.map(({ sha256 }) => sha256).filter((value): value is string => value != null);
  expect(checksums.length).toBeGreaterThan(0);
  for (const dataset of datasets) {
    const card = page.locator(".methods-registry-card").filter({ has: page.getByRole("heading", { name: dataset.dataset_name, exact: true }) });
    await expect(card.getByText("SHA-256 checksum", { exact: true })).toBeVisible();
    if (dataset.sha256) {
      expect(dataset.sha256).toMatch(/^[a-f\d]{64}$/i);
      await expect(card.getByText(dataset.sha256, { exact: true })).toBeVisible();
    }
  }

  const registryTab = page.getByRole("tab", { name: "Source Registry & Compliance" });
  const coverage = page.getByRole("tab", { name: "Panel Coverage & Exclusions" });
  const methods = page.getByRole("tab", { name: "Methodology & Formulas" });
  const filings = page.getByRole("tab", { name: "Raw Source Filings" });
  await registryTab.click({ timeout: 30_000 });
  await page.keyboard.press("ArrowRight");
  await expect(coverage).toBeFocused();
  await expect(coverage).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("table", { name: "Adjacent-year screening" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Supplemental join coverage" })).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(methods).toBeFocused();
  await expect(page.getByRole("heading", { name: "Reproducibility" })).toBeVisible();
  await expect(page.locator("code").filter({ hasText: data.reproducibility.build_command })).toBeVisible();
  await page.keyboard.press("End");
  await expect(filings).toBeFocused();
  await expect(page).toHaveURL(/tab=filings$/);
  const filter = page.getByRole("searchbox", { name: /Search LGU, province, workbook, or sheet/ });
  await filter.fill("no such source filing 2aeb32d4");
  await expect(page.getByText(/No filings match/)).toBeVisible();
  await page.goBack();
  await expect(methods).toHaveAttribute("aria-selected", "true");
  await page.goBack();
  await expect(page).toHaveURL(/tab=coverage$/);
  await expect(coverage).toHaveAttribute("aria-selected", "true");
  await page.goBack();
  await expect(registryTab).toHaveAttribute("aria-selected", "true");
});
