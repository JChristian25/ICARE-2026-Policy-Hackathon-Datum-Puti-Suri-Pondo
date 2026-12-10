import { expect, test as base, type Page } from "@playwright/test";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const python = process.env.PYTHON || path.join(root, ".venv/bin/python");
const warnings = "/early-warnings";
const endpoint = "/api/early-warnings";
const biliran = "dpwh-25IA0080";
const quezonCity = "qc-health-26-msli-0037-line-6";
const longTitle = "Rehabilitation of the Metro Manila Flood Management Interceptor and Distribution System across the San Juan, Pasig, and Marikina Corridors — Đường kiểm tra 🧾";
const longReference = "DPWHNCRURBANFLOODMANAGEMENTINTERAGENCYRECONCILIATIONPROJECTFY2026-REVISED-2026-12-31-LOT-002";
const longSource = "https://example.test/InteragencyFloodManagementProjectDetailedEngineeringApprovedScopeAndAppropriationsReconciliation/Vol-17-FINAL-Revised.pdf#page=1234";
const visibleAmount = "₱9,000,000,000,000.00";

const test = base.extend<{}, { workspace: string }>({
  workspace: [async ({}, use) => {
    const directory = await mkdtemp(path.join(tmpdir(), "suri-early-warnings-"));
    const server = spawn(python, ["-m", "uvicorn", "suri_pondo.web:app", "--port", "0"], {
      cwd: root,
      env: {
        ...process.env,
        PYTHONDONTWRITEBYTECODE: "1",
        SURI_PONDO_DB: path.join(directory, "reviews.sqlite3"),
        TATAG_PONDO_DATA_DIR: path.join(root, "data"),
        TATAG_PONDO_DOCKET_DB: "",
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

test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("tatag:booted", "1"));
});

function action(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true }).or(page.getByRole("link", { name, exact: true }));
}

function reviewCase(page: Page) {
  return page.getByRole("link", { name: /^Review case: / });
}

function caseUrl(workspace: string, id: string) {
  return workspace + warnings + "?case=" + id;
}

function expectPageFits(page: Page) {
  return expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

test("filter and inspect the documented Biliran lead without treating archived status as current", async ({ page, workspace }) => {
  test.setTimeout(60_000);
  await page.goto(workspace + warnings);
  await expect(page.getByRole("heading", { name: "Early Warnings", exact: true })).toBeVisible();
  for (const label of ["Stage", "Agency or LGU", "Fund"]) {
    await expect(page.getByRole("combobox", { name: label, exact: true })).toBeVisible();
  }

  const search = page.getByLabel("Search projects or IDs", { exact: true });
  await search.fill("25IA0080");
  await search.press("Enter");
  const review = reviewCase(page);
  await expect(review).toHaveCount(1, { timeout: 20_000 });
  await review.press("Enter");
  await expect.poll(() => new URL(page.url()).searchParams.get("case")).toBe(biliran);

  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: /network development.*road widening/i })).toBeFocused();
  for (const text of ["25IA0080", "25IA0117", "For Procurement", "On-Going"]) {
    await expect(main.getByText(text, { exact: false }).first()).toBeVisible();
  }
  await expect(main).toContainText(/historical/i);
  await expect(main).not.toContainText("₱0.00");

  await action(page, "Back to queue").click();
  await expect.poll(() => new URL(page.url()).searchParams.has("case")).toBe(false);
  await expect(search).toHaveValue("25IA0080");
  await expect(review).toHaveCount(1);
  await expect(review).toBeFocused();
});

test("local and national leads open the right procurement packets and preserve follow-up after reload", async ({ page, workspace }) => {
  test.setTimeout(60_000);
  for (const [id, scope, evidence, response] of [
    [biliran, "national", "25IA0117", "Requested the signed ID reconciliation from Biliran DEO."],
    [quezonCity, "local", "HEALTH-26-MSLI-0037", "Requested the official Line 6 procurement file from the city BAC."],
  ] as const) {
    await page.goto(caseUrl(workspace, id));
    const main = page.getByRole("main");
    await expect(main.getByText(evidence, { exact: false }).first()).toBeVisible({ timeout: 20_000 });
    if (scope === "local") {
      await expect(main.getByRole("link", { name: /^Quezon City Invitation to Bid/ }))
        .toHaveAttribute("href", /quezoncity\.gov\.ph\/.*INVITATION-TO-BID.*\.pdf#page=1$/);
      await expect(main.getByRole("link", { name: /^Quezon City Notice of Award · GS-E2601102/ }))
        .toHaveAttribute("href", /NOA-GS-E2601102\.pdf$/);
      await expect(main).toContainText("₱15,467,738.00");
      await expect(main.getByRole("article").getByText("General Fund", { exact: true })).toBeVisible();
      const separateLot = main.getByRole("region", { name: "Source records" }).getByRole("listitem")
        .filter({ has: page.getByRole("heading", { name: "Separate lot", exact: true }) });
      await expect(separateLot).toContainText("Line 3");
      await expect(separateLot).toContainText("outside the Line 6 amount comparison");
      await expect(separateLot).not.toContainText("₱");
    }

    await action(page, "Prepare records request").click();
    const agendaLink = action(page, "Open hearing agenda");
    if (new URL(page.url()).pathname !== "/hearing-agenda") {
      await agendaLink.click();
    }
    await expect(page.getByRole("heading", { name: "Procurement Review Packet", exact: true })).toBeVisible();
    expect(Object.fromEntries(new URL(page.url()).searchParams)).toMatchObject({ packet: "procurement", scope, case: id });
    await expect(main).toContainText(evidence);
    const office = page.getByLabel("Responsible office", { exact: true });
    await expect(office).not.toHaveValue("");
    const dueDate = page.getByLabel("Due date", { exact: true });
    const responseInput = page.getByRole("textbox", { name: "Response", exact: true });
    const resolution = page.getByRole("combobox", { name: "Resolution", exact: true });
    await dueDate.fill("2027-01-15");
    await responseInput.fill(response);
    await resolution.selectOption("responded");
    await action(page, "Save follow-up").click();
    await page.reload();
    await expect(dueDate).toHaveValue("2027-01-15");
    await expect(responseInput).toHaveValue(response);
    await expect(resolution).toHaveValue("responded");
  }

  await action(page, "National procurement").click();
  await expect(page.getByRole("main")).toContainText("25IA0117");
  await expect(page.getByRole("textbox", { name: "Response", exact: true })).toHaveValue("Requested the signed ID reconciliation from Biliran DEO.");
});

test("long evidence remains readable and keyboard accessible at compact widths", async ({ page, workspace }) => {
  const fixture = {
    case_id: "test-long-record",
    title: longTitle,
    entity: "Metropolitan Regional Infrastructure and Inter-Agency Investment Programming Coordination Office",
    sector: "Flood Control & Drainage",
    fiscal_year: 2026,
    fund: null,
    stage: "pre_award",
    decision_date: null,
    snapshot_date: "2026-12-10",
    historical: true,
    authority_scope: "national",
    signal: "Two records use the same scope while the funding source is unavailable.",
    evidence_status: "needs_records",
    review_office: "Infrastructure Procurement and Inter-Agency Funding Reconciliation Office",
    question: "Which scope and prior procurement reference should the reviewer use?",
    requests: ["Attach the approved scope, procurement reference and funding certification."],
    review_note: "Compare the implementing office and fiscal year before requesting the project files.",
    records: [{
      label: "Planning entry",
      reference: longReference,
      source_title: "DPWHNCRInteragencyFloodManagementProjectDetailedEngineeringReportFinalRevisedVolume17.pdf",
      source_url: longSource,
      amount_php: 9_000_000_000_000,
      amount_label: "Approved budget for the contract",
      record_date: null,
      status: "For Procurement",
      scope: "Metro Manila, Marikina corridor",
    }, {
      label: "Related record",
      reference: "AG-26-001",
      source_title: "Source document pending",
      source_url: null,
      amount_php: null,
      amount_label: null,
      record_date: null,
      status: "Unconfirmed",
      scope: null,
    }],
  };
  await page.route(`**${endpoint}**`, (route) => {
    const url = new URL(route.request().url());
    if (url.pathname !== endpoint) return route.fulfill({ json: fixture });
    return route.fulfill({ json: {
      items: [fixture], total: 1_284, page: 1, page_size: 20, entities: [fixture.entity], funds: [],
      coverage: [{ source: "Infrastructure records", status: "available", case_count: 1_284, snapshot_date: fixture.snapshot_date }],
    } });
  });
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto(workspace + warnings);
  await expect(page.getByText(longTitle, { exact: true })).toBeVisible();
  await expectPageFits(page);
  await expect(page.getByText(/1,284/).first()).toBeVisible();
  await expect(action(page, "Worst case")).toHaveCount(0);
  await reviewCase(page).press("Enter");
  await expect.poll(() => new URL(page.url()).searchParams.get("case")).toBe(fixture.case_id);

  const main = page.getByRole("main");
  const source = main.locator(`a[href="${longSource}"]`);
  const amount = main.getByText(visibleAmount, { exact: true });
  const prepare = action(page, "Prepare records request");
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expectPageFits(page);
    await expect(main.getByText(longReference, { exact: true }).first()).toBeVisible();
    await expect(amount).toBeVisible();
    expect(await amount.evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return range.getClientRects().length;
    }), `amount line count at ${width}px`).toBe(1);
    await expect(source).toBeVisible();
    await expect(prepare).toBeVisible();
    await prepare.scrollIntoViewIfNeeded();
    await expect(prepare).toBeInViewport();
  }
  await page.setViewportSize({ width: 390, height: 900 });
  await page.evaluate(() => {
    const root = document.documentElement;
    root.style.fontSize = `${2 * parseFloat(getComputedStyle(root).fontSize)}px`;
  });
  await expectPageFits(page);
  await expect(prepare).toBeVisible();
  await source.focus();
  await expect(source).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(source).toBeFocused();
  expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(true);
});

test("coverage loss is distinct from an empty result with available sources", async ({ page, workspace }) => {
  const response = (status: "available" | "unavailable") => ({
    items: [], total: 0, page: 1, page_size: 20, entities: [], funds: [],
    coverage: [{ source: "Project data", status, case_count: 0, snapshot_date: null }],
  });
  let status: "available" | "unavailable" = "available";
  await page.route(`**${endpoint}**`, (route) => route.fulfill({ json: response(status) }));

  await page.goto(workspace + warnings + "?q=NoSuchProject");
  await expect(page.getByText("No matching cases.", { exact: true })).toBeVisible();
  await expect(page.getByText("Source records unavailable.", { exact: true })).toHaveCount(0);

  status = "unavailable";
  await page.goto(workspace + warnings);
  await expect(page.getByText("Source records unavailable.", { exact: true })).toBeVisible();
  await expect(page.getByText("No matching cases.", { exact: true })).toHaveCount(0);
});
