import { expect, test as base, type FileChooser, type Page } from "@playwright/test";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const python = process.env.PYTHON || path.join(root, ".venv/bin/python");
const mmspTitle = "Metro Manila Subway Project Phase I";
const mmspCase = "/national-budget?case=fy2024-mmsp-phase1";
const stressCase = "/national-budget?case=__stress_worst_case__";
const agendaKey = "suri_pondo_hearing_agenda_v1";
const nep = "₱68,374,418,000.00";
const zero = "₱0.00";
const nepSource = "https://www.dbm.gov.ph/wp-content/uploads/NEP2024/DOTr/DOTr.pdf#page=16";
const gaaSource = "https://www.dbm.gov.ph/wp-content/uploads/GAA/GAA2024/VolumeI/DOTr/A.pdf#page=18";
const question = "Which signed instrument and schedule assigns each share of the joint orders to PAP 310102300004000?";
const request = "Produce all three signed SAROs with their project splits and Schedule I";
const notes = "Reconcile the joint allotment orders against the signed project schedules.";

const test = base.extend<{}, { workspace: string }>({
  workspace: [async ({}, use) => {
    const directory = await mkdtemp(path.join(tmpdir(), "suri-national-budget-"));
    const server = spawn(python, ["-m", "uvicorn", "suri_pondo.web:app", "--port", "0"], {
      cwd: root,
      env: {
        ...process.env,
        PYTHONDONTWRITEBYTECODE: "1",
        SURI_PONDO_DB: path.join(directory, "reviews.sqlite3"),
        SURI_PONDO_BUDGET_EVIDENCE: "",
        TATAG_PONDO_DATA_DIR: path.join(root, "data"),
      },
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

test.use({ viewport: { width: 1440, height: 900 } });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("tatag:booted", "1"));
});

function sidebar(page: Page) {
  return page.getByRole("navigation", { name: "Workspace" });
}

function agendaBadge(page: Page) {
  return sidebar(page).getByRole("link", { name: /^Hearing Agenda/ }).locator(".sidebar-count");
}

async function importPacket(page: Page, file: Parameters<FileChooser["setFiles"]>[0]) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import JSON", exact: true }).click();
  await (await chooser).setFiles(file);
}

test("FY2024 subway evidence survives an editable packet round trip and A4 print", async ({ page, workspace }) => {
  test.setTimeout(60_000);
  await page.goto(workspace);
  await sidebar(page).getByRole("link", { name: "National Budget", exact: true }).click();
  const curated = page.getByRole("region", { name: "Verified national budget oversight cases" }).getByRole("table");
  await expect(curated.locator("tbody tr")).toHaveCount(5);
  for (const id of ["fy2024-mmsp-phase1", "fy2022-mmfmp-dpwh", "fy2022-mmfmp-mmda", "fy2026-mmsp-phase1", "fy2026-nscr-system"]) {
    await expect(curated.locator(`a[href="/national-budget?case=${id}"]`)).toBeVisible();
  }
  await expect(curated).not.toContainText("2024:38:001:310102300004000");
  await expect(curated).toContainText("PREXC 310102300004000");
  await expect(page.locator('a[href*="__stress_worst_case__"]')).toHaveCount(0);
  await expect(curated).not.toContainText("Synthetic case");

  await page.setViewportSize({ width: 1280, height: 800 });
  const curatedWrap = page.getByRole("region", { name: "Verified national budget oversight cases" });
  expect(await curatedWrap.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.getByLabel("Fiscal year").selectOption("2022");
  await expect(page.getByLabel("Verified oversight case summary")).toContainText("FY2022");
  await page.getByLabel("Fiscal year").selectOption("");
  await page.setViewportSize({ width: 1440, height: 900 });

  await curated.getByRole("link", { name: mmspTitle, exact: true }).and(page.locator(`a[href="${mmspCase}"]`)).click();
  await expect(page).toHaveURL(workspace + mmspCase);
  await expect(page.getByRole("heading", { name: mmspTitle, exact: true })).toBeVisible();
  const evidence = page.getByRole("table", { name: "Chronological budget stage & release evidence" });
  await expect(evidence).not.toContainText(/loan_proceeds|gop_counterpart/);
  await expect(evidence).toContainText("Loan proceeds");
  await expect(evidence).toContainText("GOP counterpart");
  await expect(evidence.getByRole("row", { name: /Executive proposal \(NEP\)/ })).toContainText(nep);
  const gaa = evidence.getByRole("row", { name: /Enacted DOTr programmed schedule/ });
  await expect(gaa).toContainText(zero);
  await expect(gaa).toContainText("Documented ₱0");
  const sharedPool = evidence.getByRole("row", { name: /Enacted unprogrammed SFAP/ });
  await expect(sharedPool).toContainText("Shared pool");
  await expect(sharedPool.getByText("Unknown", { exact: true })).toBeVisible();
  await expect(evidence.getByRole("row", { name: /Payment reconciliation/ }).getByText("Unknown", { exact: true })).toBeVisible();
  const finding = page.getByRole("region", { name: "Summary finding" });
  await expect(finding.locator('time[datetime="2023-12-23"]')).toHaveText("2023-12-23");
  const timeline = page.getByRole("region", { name: "Judicial & Oversight Timeline" });
  for (const date of ["2025-12-03", "2026-10-07", "2026-11-04"]) {
    await expect(timeline.locator(`time[datetime="${date}"]`)).toHaveText(date);
  }

  await expect(agendaBadge(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Add to Hearing Agenda", exact: true }).click();
  await expect(agendaBadge(page)).toHaveText("1");
  await sidebar(page).getByRole("link", { name: /^Hearing Agenda/ }).click();
  await page.getByRole("tab", { name: "National Budget", exact: true }).click();
  const editor = page.getByRole("region", { name: "Case editor" });
  const followups = editor.locator("summary").filter({ hasText: /^Follow-ups/ });
  const questionBox = editor.getByRole("checkbox", { name: /Which signed instrument and schedule/ });
  const requestBox = editor.getByRole("checkbox", { name: /Produce all three signed SAROs/ });
  const notesField = editor.getByRole("textbox", { name: "Analyst deliberation notes" });
  await followups.click();
  await questionBox.check();
  await requestBox.check();
  await editor.getByText("Analyst notes", { exact: true }).click();
  await notesField.fill(notes);

  const reviewButton = page.getByRole("button", { name: "Review packet", exact: true });
  const hearingDocument = page.getByRole("region", { name: "Hearing document", exact: true });
  async function verifyPreview() {
    await expect(hearingDocument.getByRole("heading", { name: "Congressional & Executive Budget Oversight Packet", exact: true })).toBeVisible();
    const article = hearingDocument.getByRole("article", { name: mmspTitle, exact: true });
    for (const value of [nep, zero, "Unknown", question, request, notes]) {
      await expect(article).toContainText(value);
    }
    const stages = article.getByRole("table", { name: "Budget stage evidence" });
    for (const url of [nepSource, gaaSource]) {
      await expect(stages.locator(`a[href="${url}"]`)).toBeVisible();
    }
  }

  await reviewButton.click();
  await verifyPreview();
  await page.getByRole("button", { name: "More formats" }).click();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Editable packet JSON (.json)", exact: true }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toMatch(/-editable\.json$/);
  const file = (await download.path())!;
  const packet = JSON.parse(await readFile(file, "utf8"));
  expect(packet).toMatchObject({
    schemaVersion: 2,
    format: "tatag-pondo-editable-packet",
    nationalBudgetCases: [{
      caseId: "fy2024-mmsp-phase1",
      proposedAmount: { status: "documented", centavos: 6_837_441_800_000 },
      enactedAmount: { status: "documented", centavos: 0 },
      paymentAmount: { status: "unknown", centavos: null },
      selectedQuestionIds: ["core-question"],
      selectedRequestIds: ["signed-saro-schedules"],
      notes,
      sources: expect.arrayContaining([nepSource, gaaSource]),
    }],
  });

  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(agendaBadge(page)).toHaveCount(0);
  await expect(reviewButton).toHaveCount(0);
  await importPacket(page, file);
  await expect(page.getByText("Imported 0 local, 0 national DPWH, and 1 national budget cases.").first()).toBeVisible();
  await expect(agendaBadge(page)).toHaveText("1");
  await expect(questionBox).toBeChecked();
  await expect(requestBox).toBeChecked();
  if (!(await notesField.isVisible())) await editor.getByText("Analyst notes", { exact: true }).click();
  await expect(notesField).toHaveValue(notes);
  const restored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).nationalBudgetCases, agendaKey);
  expect(restored).toEqual(packet.nationalBudgetCases);

  await reviewButton.click();
  await verifyPreview();
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => document.fonts.ready);
  const pdf = await page.pdf({ format: "A4" });
  expect(pdf.length).toBeGreaterThan(0);
  expect(execFileSync("pdfinfo", ["-"], { input: pdf, encoding: "utf8" })).toMatch(/^Page size:\s+[\d.]+ x [\d.]+ pts \(A4\)$/m);
  const printed = execFileSync("pdftotext", ["-layout", "-", "-"], { input: pdf, encoding: "utf8" });
  for (const value of [nep, zero, "Unknown", notes]) {
    expect(printed.replace(/\s+/g, " ")).toContain(value);
  }
  expect(printed.replace(/\s+/g, "")).toContain(nepSource);
  expect(printed.replace(/\s+/g, "")).toContain(gaaSource);
  await download.delete();
});

test("legacy summary opens as a dismissible read-only preview and keeps the existing shortlist", async ({ page, workspace }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(workspace + mmspCase);
  await page.getByRole("button", { name: "Add to Hearing Agenda", exact: true }).click();
  await page.getByRole("link", { name: "Added · Hearing Agenda →", exact: true }).click();
  const shortlist = page.getByRole("region", { name: "Shortlist" });
  await expect(shortlist.getByRole("button", { name: new RegExp(mmspTitle) })).toBeVisible();
  const savedState = () => page.evaluate((key) => localStorage.getItem(key), agendaKey);
  const before = await savedState();
  expect(before).toBeTruthy();
  await importPacket(page, {
    name: "legacy-summary.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({
      authority: "National Budget Oversight",
      title: "FY2024 archival hearing summary",
      cases: [{ id: "prior-case", title: "Archived rail case", notes: "Retain the signed reconciliation record." }],
    })),
  });
  const banner = page.getByRole("region", { name: "Read-only legacy packet preview" });
  await expect(banner).toContainText(/Legacy summary-only packet detected.*editor state/);
  const preview = banner.getByRole("region", { name: "Legacy hearing document" });
  await expect(preview.getByRole("heading", { name: "FY2024 archival hearing summary" })).toBeVisible();
  await expect(preview.getByRole("article", { name: "Archived rail case" })).toContainText("Retain the signed reconciliation record.");
  await expect(agendaBadge(page)).toHaveText("1");
  await banner.getByRole("button", { name: "Dismiss preview" }).click();
  await expect(banner).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Import JSON", exact: true })).toBeFocused();
  await expect(shortlist.getByRole("button", { name: new RegExp(mmspTitle) })).toBeVisible();
  expect(await savedState()).toBe(before);
  expect(errors).toEqual([]);
});

test("Open Budget Discovery isolates FY2022 agency leaves and adds the scoped MMDA lead", async ({ page, workspace }) => {
  test.setTimeout(60_000);
  await page.goto(workspace + "/national-budget");
  await page.getByRole("tab", { name: "Budget-line search (FY2020–FY2026)" }).click();
  const filters = page.getByRole("group", { name: "Discovery filters" });
  const year = filters.getByLabel("Fiscal year");
  const department = filters.getByLabel("Department");
  const search = filters.getByRole("searchbox", { name: "Search" });
  const leads = page.getByRole("region", { name: "Open Budget discovery leads" });

  async function find(program: string) {
    await search.fill(program);
    await search.press("Enter");
  }
  const lead = (key: string) => leads.locator(`tbody tr[data-scoped-key="${key}"]`);

  await expect(year).toHaveValue("2024");
  await department.selectOption("38");
  await find("310102300004000");
  const dotr = lead("2024:38:001:310102300004000");
  await expect(dotr.getByText("Derived lead", { exact: true })).toBeVisible();
  await expect(dotr).not.toContainText("2024:38:001:310102300004000");
  await expect(dotr).toContainText("PREXC FPAP 310102300004000");
  await expect(dotr.getByRole("cell", { name: nep, exact: true })).toBeVisible();
  await expect(dotr.getByRole("link", { name: "Open verified brief" })).toHaveAttribute("href", mmspCase);

  await year.selectOption("2022");
  await find("320101300001000");
  const dpwh = lead("2022:18:001:320101300001000");
  await expect(dpwh.getByText("Derived lead", { exact: true })).toBeVisible();
  await dpwh.getByRole("button", { name: "Inspect GAA leaves" }).click();
  await expect(leads.getByText(/^Leaf total/)).toContainText("₱100,000,000.00");
  const leaves = leads.getByRole("region", { name: "GAA leaf records" });
  await expect(leaves.getByRole("rowheader")).toHaveText(["1655012", "1655013"]);

  await find("310100300002000");
  const mmda = lead("2022:36:001:310100300002000");
  const dilg = lead("2022:14:001:310100300002000");
  await expect(mmda.getByText("Derived lead", { exact: true })).toBeVisible();
  await expect(mmda).not.toContainText("2022:36:001:310100300002000");
  await expect(mmda).toContainText("Metropolitan Manila Development Authority");
  await expect(mmda).toContainText("PREXC FPAP 310100300002000");
  await expect(dilg.getByText("Derived lead", { exact: true })).toBeVisible();
  await expect(dilg.getByRole("cell", { name: zero, exact: true })).toBeVisible();
  await expect(dilg).not.toContainText("₱714,521,000.00");
  await department.selectOption("36");
  await expect(dilg).toHaveCount(0);
  await expect(mmda.getByRole("cell").nth(2)).toHaveText("₱714,521,000.00");
  const inspect = mmda.getByRole("button", { name: "Inspect GAA leaves" });
  await inspect.click();
  await expect(mmda.getByRole("button", { name: "Hide GAA leaves" })).toHaveAttribute("aria-expanded", "true");
  await expect(leads.getByText(/^Leaf total/)).toContainText("₱714,521,000.00");
  await expect(leaves.getByRole("rowheader")).toHaveText(["1708279", "1708280", "1708281"]);
  await mmda.getByRole("button", { name: "Add lead to agenda" }).click();
  await expect(agendaBadge(page)).toHaveText("1");
  await mmda.getByRole("link", { name: "On agenda →" }).click();
  await expect(page.getByRole("tab", { name: "National Budget", exact: true })).toHaveAttribute("aria-selected", "true");
  const editor = page.getByRole("region", { name: "Case editor" });
  await expect(editor.getByText("Open budget lead", { exact: true })).toBeVisible();
  await expect(editor.getByRole("checkbox", { name: /FY 2022.*Dept 36.*Agency 001.*PREXC FPAP 310100300002000/ })).toBeChecked();
});

test("Simulator removes retired claims and applies FY2026 rail slot policies", async ({ page, workspace }) => {
  await page.goto(workspace);
  await sidebar(page).getByRole("link", { name: "Policy Simulator", exact: true }).click();
  const simulator = page.getByRole("main");
  const tabs = page.getByRole("tablist", { name: "Simulation modules" });
  const retired = /Funds unlocked|incremental pesos mobilized|Current unspent gap|Flagged contract exposure/i;
  for (const [tab, summary] of [
    ["Utilization What-If", "Utilization recovery simulation summary"],
    ["DPWH Flood-Control Cutoffs", "Simulated DPWH flood-control screening totals"],
  ]) {
    await tabs.getByRole("tab", { name: tab, exact: true }).click();
    await expect(simulator.getByLabel(summary)).toBeVisible();
    await expect(simulator.getByText(retired)).toHaveCount(0);
  }

  await tabs.getByRole("tab", { name: "FY2026 Rail Hearing Slots" }).click();
  const rail = page.getByRole("tabpanel", { name: "FY2026 Rail Hearing Slots" });
  const summary = rail.getByLabel("FY2026 rail hearing scenario summary");
  const slots = rail.getByRole("group", { name: "Hearing slot presets" });
  await expect(slots.getByRole("button", { name: "2 slots", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(rail.getByRole("button", { name: "Financial Materiality" })).toHaveAttribute("aria-pressed", "true");
  await expect(summary.getByText("78.76%", { exact: true })).toBeVisible();
  await rail.getByRole("button", { name: "Reserve 1 GOP Counterpart Slot" }).click();
  await expect(summary.getByText("58.54%", { exact: true })).toBeVisible();
  await expect(summary).toContainText(/₱28,793,610,000|₱28\.79B/);
  const components = rail.getByRole("region", { name: "FY2026 rail hearing agenda components" });
  const gop = components.getByRole("row").filter({ has: page.getByRole("rowheader", { name: /NSCR System GOP Counterpart/ }) });
  const loan = components.getByRole("row").filter({ has: page.getByRole("rowheader", { name: /MMSP Phase I Loan Proceeds/ }) });
  await expect(gop.getByText("Added", { exact: true })).toBeVisible();
  await expect(loan.getByText("Deferred", { exact: true })).toBeVisible();

  await slots.getByRole("button", { name: "1 slot", exact: true }).click();
  await expect(summary.getByText("14.47%", { exact: true })).toBeVisible();
  await slots.getByRole("button", { name: "4 slots", exact: true }).click();
  await expect(summary.getByText("100.00%", { exact: true })).toBeVisible();

  const inspect = gop.getByRole("button", { name: "Inspect evidence for NSCR System GOP Counterpart" });
  await page.setViewportSize({ width: 1280, height: 800 });
  expect(await components.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const sensitivityWrap = rail.getByRole("region", { name: "Exact rail agenda sensitivity" });
  expect(await sensitivityWrap.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const inspectBox = await inspect.boundingBox();
  expect(inspectBox).not.toBeNull();
  expect(inspectBox!.x + inspectBox!.width).toBeLessThanOrEqual(1280);
  await page.setViewportSize({ width: 1440, height: 900 });

  await inspect.click();
  const evidence = rail.getByRole("region", { name: "Component evidence · NSCR System GOP Counterpart" });
  await expect(evidence.getByRole("heading", { name: "Component evidence · NSCR System GOP Counterpart" })).toBeFocused();
  await expect(evidence.getByRole("table", { name: "NSCR System GOP Counterpart budget stages" })).toBeVisible();
  await evidence.getByRole("button", { name: "Back to hearing scenario" }).press("Enter");
  await expect(inspect).toBeFocused();
  await expect(evidence).toHaveCount(0);

  await rail.getByRole("button", { name: "Review draft agenda" }).click();
  const draft = rail.getByRole("article", { name: "Draft FY2026 rail hearing agenda" });
  await expect(draft.getByRole("heading", { level: 1 })).toBeFocused();
  await expect(draft.locator("header").getByText("Congressional Budget Oversight · DOTr", { exact: true })).toBeVisible();
  await expect(draft.getByRole("region", { name: "Selected rail components" }).getByRole("rowheader")).toHaveCount(4);
});

test("removing a national budget case offers persistent inline Undo", async ({ page, workspace }) => {
  await page.goto(workspace + mmspCase);
  await page.getByRole("button", { name: "Add to Hearing Agenda", exact: true }).click();
  await page.getByRole("link", { name: "Added · Hearing Agenda →", exact: true }).click();
  const shortlist = page.getByRole("region", { name: "Shortlist" });
  await expect(shortlist.getByRole("button", { name: new RegExp(mmspTitle) })).toBeVisible();
  await page.getByRole("region", { name: "Case editor" }).getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText(`Removed ${mmspTitle}.`)).toBeVisible();
  const undo = page.getByRole("button", { name: "Undo", exact: true });
  await expect(undo).toBeVisible();
  await undo.click();
  await expect(shortlist.getByRole("button", { name: new RegExp(mmspTitle) })).toBeVisible();
});

test("worst-case budget evidence fits desktop, mobile, and 200% text with reduced motion and keyboard access", async ({ page, workspace }) => {
  await page.goto(workspace + stressCase);
  const heading = page.getByRole("heading", { name: /^Synthetic case .*🧾$/ });
  await expect(heading).toBeVisible();
  const amounts = page.getByLabel("Case budget amounts");
  const scroll = page.getByRole("region", { name: "Chronological budget stage & release evidence" });
  const source = scroll.getByRole("link", { name: /MetropolitanTransportInfrastructure.*#page=1234/ });
  const agency = "Office of the Secretary for Metropolitan Transport Infrastructure, Regional Investment Coordination and Inter-Agency Budget Reconciliation";
  const fits = () => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  const verifyContent = async () => {
    await expect(heading).toBeVisible();
    await expect(page.getByText(agency, { exact: false })).toBeVisible();
    await expect(amounts.getByText(zero, { exact: true })).toBeVisible();
    await expect(amounts.getByText("Evidence unavailable", { exact: true })).toBeVisible();
    await expect(amounts.getByTitle("₱9,000,000,000,000.00")).toBeVisible();
    await expect(page.getByText("320100000000000", { exact: true })).toBeVisible();
    await expect(source).toHaveAttribute("href", /^https:\/\/example\.test\/.+\.pdf#page=1234$/);
  };

  await fits();
  await verifyContent();
  await page.setViewportSize({ width: 375, height: 812 });
  await fits();
  await verifyContent();

  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(true);
  const rootTextSize = () => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  const initialSize = await rootTextSize();
  await page.evaluate((size) => { document.documentElement.style.fontSize = `${size * 2}px`; }, initialSize);
  expect(await rootTextSize()).toBe(initialSize * 2);
  await fits();
  await verifyContent();
  expect(await source.evaluate((link) => {
    const range = document.createRange();
    range.selectNodeContents(link);
    const cell = link.closest("td")!.getBoundingClientRect();
    const lines = [...range.getClientRects()];
    return lines.length > 1 && lines.every((line) => line.left >= cell.left && line.right <= cell.right);
  })).toBe(true);

  await expect(scroll).toHaveAttribute("tabindex", "0");
  const detailsButton = page.getByRole("button", { name: "Open budget line details", exact: true });
  await detailsButton.focus();
  await page.keyboard.press("Tab");
  await expect(scroll).toBeFocused();
  await expect(scroll).toHaveCSS("outline-style", "solid");
  await expect(scroll).toHaveCSS("outline-width", "2px");
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => scroll.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
  await page.keyboard.press("Tab");
  await expect(source).toBeFocused();

  const target = (await source.getAttribute("href"))!;
  await page.context().route("https://example.test/**", (route) => route.fulfill({
    contentType: "text/plain",
    body: "Synthetic citation target",
  }));
  const opened = page.waitForEvent("popup");
  await page.keyboard.press("Enter");
  const citation = await opened;
  await expect(citation).toHaveURL(target);
  await citation.close();
  await fits();
});
