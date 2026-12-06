import { expect, test as base } from "@playwright/test";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { CompareResponse, ExploreResponse, RegistryResponse } from "../src/lib/types";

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

test("overview rankings, scenario sensitivity, and map preserve the population denominator", async ({ page, workspace }) => {
  test.setTimeout(90_000);
  await page.goto(workspace);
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
  const spotlightOpener = page.getByRole("button", { name: "Search LGU (LDRRMF)…" });
  await spotlightOpener.press("Enter");
  await expect(page.getByRole("combobox", { name: "Search LGU (LDRRMF)…" })).toBeFocused();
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

  await page.getByRole("button", { name: "Geographic map" }).click();
  await expect(page.locator(".leaflet-container path.leaflet-interactive").first()).toBeVisible();
  await expect(page.getByLabel(/^Legend for /)).toBeVisible();
  await expect(population).toContainText("1,723");
  await page.getByRole("button", { name: "Ranked list", exact: true }).click();
  await expect(ranked).toBeVisible();
  await expect(page.getByRole("button", { name: "Gap per resident (PHP)", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(population).toContainText("1,723");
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
  await expect(page.getByRole("heading", { name: "Population Context" })).toBeVisible();
  await expect(page.getByText(/residents · PSA 2024/i)).toBeVisible();
  await expect(page.getByRole("heading", { name: "ARI Fiscal Composition" })).toBeVisible();
  await page.getByRole("tab", { name: "Procurement Context", exact: true }).click();
  const awards = page.getByRole("table", { name: "PhilGEPS awards" });
  await expect(awards.locator("tbody tr").first()).toBeVisible();
  await expect(page.getByText(/Award ≠ payment, expenditure or delivery/)).toBeVisible();
  await expect(awards.getByRole("columnheader", { name: "Funding-source status" })).toBeVisible();

  await page.getByRole("link", { name: /^Hearing Agenda/ }).click();
  await expect(page.getByText(/saved locally in this browser/)).toBeVisible();
  await expect(page.getByRole("tab", { name: /Local LDRRMF Hearing Agenda \(3 LGUs\)/ })).toBeVisible();
  await page.getByRole("button", { name: "Export JSON" }).waitFor();
  await expect(page.getByRole("button", { name: "Export JSON" })).toBeEnabled();
  const lastCase = page.getByRole("article", { name: "Caluya" });
  await lastCase.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("searchbox", { name: "Quick-add LGU" }).fill("Caluya");
  await page.getByRole("button", { name: "Add Caluya" }).click();
  await expect(lastCase).toBeVisible();
  await expect(lastCase.getByRole("group", { name: "Recommended hearing questions" }).getByRole("checkbox").first()).toBeVisible();
  await page.getByRole("textbox", { name: "Hearing Title" }).fill("PDSS verification hearing");
  const cards = page.getByRole("article");
  const promoted = await cards.nth(1).getAttribute("aria-label");
  expect(promoted).toBeTruthy();
  const card = page.getByRole("article", { name: promoted! });
  await card.getByRole("button", { name: "Move up" }).click();
  await expect(cards.first()).toHaveAttribute("aria-label", promoted!);
  const question = card.getByRole("group", { name: "Recommended hearing questions" }).getByRole("checkbox").first();
  const request = card.getByRole("group", { name: "Recommended documentary requests" }).getByRole("checkbox").first();
  await expect(question).toBeChecked();
  await expect(request).toBeChecked();
  const questionText = (await question.evaluate((input: HTMLInputElement) => input.labels?.[0]?.querySelector("span")?.firstChild?.textContent))!;
  const requestText = (await request.evaluate((input: HTMLInputElement) => input.labels?.[0]?.querySelector("span")?.firstChild?.textContent))!;
  await question.uncheck();
  await request.uncheck();
  await card.getByRole("textbox", { name: "Custom question" }).fill("What did the committee verify?");
  await card.getByRole("button", { name: "Add question", exact: true }).click();
  await card.getByRole("textbox", { name: "Custom request" }).fill("Provide the certified committee minutes.");
  await card.getByRole("button", { name: "Add request", exact: true }).click();
  const notes = "Reconcile obligations against signed records.";
  await card.getByRole("textbox", { name: "Analyst deliberation notes" }).fill(notes);

  const showPreview = () => page.getByRole("tab", { name: "Document Preview" }).click();
  async function verifyPreview() {
    const document = page.getByRole("region", { name: "Hearing document" });
    await expect(document.getByRole("heading", { name: "PDSS verification hearing" })).toBeVisible();
    const casePreview = document.getByRole("article").first();
    await expect(casePreview).toHaveAttribute("aria-label", promoted!);
    for (const value of [notes, "What did the committee verify?", "Provide the certified committee minutes.", "Evidence, Source Provenance & Caveat", "FY2024-LDRRMF-by-LGU.xlsx", "wrongdoing"]) {
      await expect(casePreview).toContainText(value);
    }
    for (const value of [questionText, requestText]) {
      expect(value).toBeTruthy();
      await expect(casePreview).not.toContainText(value);
    }
  }
  await showPreview();
  await verifyPreview();
  await page.reload();
  await expect(card.getByRole("textbox", { name: "Analyst deliberation notes" })).toHaveValue(notes);
  await expect(question).not.toBeChecked();
  await expect(request).not.toBeChecked();
  await showPreview();
  await verifyPreview();

  const entries = await page.evaluate(() => JSON.parse(localStorage.getItem("suri_pondo_hearing_agenda_v1")!).localCases);
  expect(entries.map(({ lguName }: { lguName: string }) => lguName)).toContain(promoted);
  expect(entries[0].notes).toBe(notes);

  for (const [label, suffix] of [["Export Markdown (.md)", ".md"], ["Export JSON", ".json"], ["Export CSV", ".csv"]]) {
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: label, exact: true }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(new RegExp(suffix.replace(".", "\\.") + "$"));
    const content = await readFile((await file.path())!, "utf8");
    expect(content).toContain(notes);
    expect(content).toContain("Provide the certified committee minutes.");
  }
  const pdf = testInfo.outputPath("hearing-agenda.pdf");
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: pdf, preferCSSPageSize: true });
  const info = execFileSync("pdfinfo", [pdf], { encoding: "utf8" });
  const printed = execFileSync("pdftotext", ["-layout", pdf, "-"], { encoding: "utf8" });
  expect(info).toMatch(/^Page size:\s+[\d.]+ x [\d.]+ pts \(A4\)$/m);
  expect(Number(info.match(/^Pages:\s+(\d+)$/m)?.[1])).toBeGreaterThan(1);
  for (const text of [...names, notes, "Evidence, Source Provenance & Caveat", "FY2024-LDRRMF-by-LGU.xlsx", "4,219,197.52", "500,000.00"]) {
    expect(printed.replace(/\s+/g, " ")).toContain(text);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.getByRole("link", { name: "Infrastructure Review", exact: true }).click();
  const search = page.getByRole("searchbox", { name: "Search contracts" });
  await search.fill("22GP0062");
  await search.press("Enter");
  await page.getByRole("row").filter({ hasText: "22GP0062" }).getByRole("link", { name: "Review case" }).click();
  await expect(page.getByRole("heading", { name: "22GP0062", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Add to National Review Packet" }).click();
  await page.getByRole("link", { name: /^Hearing Agenda/ }).click();
  await expect(page.getByRole("tab", { name: /Local LDRRMF Hearing Agenda \(3 LGUs\)/ })).toHaveAttribute("aria-selected", "true");
  await showPreview();
  await expect(page.getByRole("region", { name: "Hearing document" })).not.toContainText("22GP0062");
  await page.getByRole("tab", { name: /National DPWH Review Packet \(1 contract\)/ }).click();
  const national = page.getByRole("region", { name: "Hearing document" });
  await expect(national).toContainText("22GP0062");
  await expect(national).toContainText("Payment data unavailable");
  await expect(national.getByRole("rowheader", { name: "Contract cost" })).toBeVisible();
  await expect(national.getByRole("rowheader", { name: "Program gap" })).toHaveCount(0);
  for (const name of names) await expect(national).not.toContainText(name);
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
  await registryTab.focus();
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
