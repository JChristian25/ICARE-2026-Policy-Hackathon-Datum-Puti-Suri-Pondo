import { expect, test as base } from "@playwright/test";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const python = process.env.PYTHON || path.join(root, ".venv/bin/python");

const test = base.extend<{}, { workspace: string }>({
  workspace: [async ({}, use) => {
    const directory = await mkdtemp(path.join(tmpdir(), "suri-ui-overhaul-"));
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

test("Decision Overview leads with national evidence and scopes the review period to local funds", async ({ page, workspace }) => {
  test.setTimeout(60_000);
  const endpoints = ["/api/national-budget/cases", "/api/budget-flow/agencies", "/api/infrastructure", "/api/early-warnings"];
  const responses = endpoints.map((endpoint) => page.waitForResponse(
    (response) => new URL(response.url()).pathname === endpoint && response.ok(),
    { timeout: 40_000 },
  ));
  await page.goto(workspace + "/decision-overview");
  const [budget, agencies, infrastructure, warnings] = await Promise.all(responses.map(async (response) => (await response).json()));
  const national = page.getByRole("region", { name: "National oversight" });
  for (const [title, count, href] of [
    ["National Budget", budget.count, "/national-budget"],
    ["Agency Budgets & Spending", agencies.recipients.length, "/fiscal-context?view=breakdown&entity=DPWH"],
    ["Public Infrastructure", infrastructure.total, "/infrastructure"],
    ["Early Warnings", warnings.total, "/early-warnings"],
  ] as const) {
    const card = national.getByRole("article").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
    await expect(card.getByText(new Intl.NumberFormat("en-PH").format(count), { exact: true })).toBeVisible();
    await expect(card.locator(`a[href="${href}"]`)).toBeVisible();
  }

  const local = page.getByRole("region", { name: "Local disaster funds (LDRRMF)" });
  expect((await national.boundingBox())!.y).toBeLessThan((await local.boundingBox())!.y);
  await national.getByRole("link", { name: "Jump to local disaster funds" }).click();
  await expect(page).toHaveURL(/#lgu-disaster-funds$/);
  await local.getByLabel("Review period").selectOption("2025");
  await expect(local.getByLabel("Published screening baseline for FY2024–FY2025")).toBeVisible();
  await expect(national.getByText(new Intl.NumberFormat("en-PH").format(infrastructure.total), { exact: true })).toBeVisible();

  for (const width of [1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});

test("Decision Overview keeps available evidence visible when a source fails", async ({ page, workspace }) => {
  test.setTimeout(60_000);
  await page.route("**/api/infrastructure*", (route) => route.fulfill({ status: 503 }));
  await page.goto(workspace + "/decision-overview");

  const national = page.getByRole("region", { name: "National oversight" });
  const infrastructure = national.getByRole("article").filter({
    has: page.getByRole("heading", { name: "Public Infrastructure", exact: true }),
  });
  await expect(infrastructure.getByText("Records unavailable.", { exact: false })).toBeVisible();
  await expect(infrastructure.getByText("0", { exact: true })).toHaveCount(0);
  await expect(national.getByText("documented cases", { exact: false })).toBeVisible();
  await expect(page.getByLabel("Published screening baseline for FY2023–FY2024")).toBeVisible();

  await page.unroute("**/api/infrastructure*");
  await infrastructure.getByRole("button", { name: "Retry public infrastructure" }).click();
  await expect(infrastructure.getByText("catalog records", { exact: false })).toBeVisible({ timeout: 15_000 });
});

test("Find an LGU spotlight and LGU Spending & Progress work on desktop", async ({ page, workspace }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto(workspace + "/decision-overview");

  await page.getByRole("button", { name: "Find an LGU" }).click();
  const searchBox = page.getByRole("combobox", { name: "Search LGUs" });
  await expect(searchBox).toBeVisible();
  await expect(searchBox).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(searchBox).toHaveCount(0);

  const progress = page.getByRole("region", { name: "LGU Spending & Progress" });
  await expect(progress).toBeVisible();
  const highestBtn = progress.getByRole("button", { name: "Highest reported utilization" });
  const improvedBtn = progress.getByRole("button", { name: "Biggest improvement" });
  await expect(highestBtn).toHaveAttribute("aria-pressed", "true");

  const tierGroup = progress.getByRole("group", { name: "Filter by LGU type" });
  for (const label of ["All LGUs", "Cities", "Provinces", "Municipalities"]) {
    await expect(tierGroup.getByRole("button", { name: label, exact: true })).toBeVisible();
  }

  await improvedBtn.click();
  await expect(improvedBtn).toHaveAttribute("aria-pressed", "true");
  await tierGroup.getByRole("button", { name: "Cities", exact: true }).click();

  const filingLink = progress.getByRole("link", { name: /View filing/ }).first();
  await expect(filingLink).toBeVisible();
  await expect(filingLink).toHaveAttribute("href", /^\/case\?id=/);
  await filingLink.click();
  await expect(page).toHaveURL(/\/case\?id=/);
});

test("Mobile layouts fit 390px without horizontal overflow and keep actions accessible", async ({ page, workspace }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });

  const assertFitsViewport = async (label: string) => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${label} horizontal overflow`).toBeLessThanOrEqual(0);
  };

  await page.goto(workspace + "/explore?year=2024");
  const exploreLink = page.locator(".explore-table tbody tr a").first();
  await expect(exploreLink).toBeVisible({ timeout: 20_000 });
  const exploreBox = (await exploreLink.boundingBox())!;
  expect(exploreBox.x + exploreBox.width).toBeLessThanOrEqual(390);
  await assertFitsViewport("Priority Explorer");

  await page.goto(workspace + "/flood-contracts");
  const contractQueue = page.getByRole("region", { name: "Infrastructure review case queue" });
  const contractLink = contractQueue.locator("tbody tr a").first();
  await expect(contractLink).toBeVisible({ timeout: 20_000 });
  const contractBox = (await contractLink.boundingBox())!;
  expect(contractBox.x + contractBox.width).toBeLessThanOrEqual(390);
  await assertFitsViewport("Infrastructure Queue");

  await page.goto(workspace + "/fiscal-context?layer=dpwh");
  const regionButton = page.locator(".flood-region-list li button").first();
  await expect(regionButton).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(".flood-region-detail")).toBeVisible();
  await assertFitsViewport("DPWH Map initial");
  const regionPoly = page.locator(".leaflet-interactive").first();
  await expect(regionPoly).toBeVisible({ timeout: 20_000 });
  await regionPoly.click({ force: true });
  await expect(page.locator(".flood-region-detail")).toBeVisible();
  await assertFitsViewport("DPWH Map after region click");

  await page.goto(workspace + "/fiscal-context");
  const switcher = page.getByRole("group", { name: "NTA map or LGU list" });
  await expect(switcher).toBeVisible();
  await expect(switcher.getByRole("button", { name: "Map" })).toHaveAttribute("aria-pressed", "true");
  await switcher.getByRole("button", { name: "List" }).click();
  await expect(switcher.getByRole("button", { name: "List" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".bf-table tbody tr").first()).toBeVisible();
  await assertFitsViewport("NTA Fiscal Context mobile list");
});

test("Drawers and progress stepper render cleanly across Data & Methods, National Budget, and Hearing Agenda", async ({ page, workspace }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1280, height: 800 });

  await page.goto(workspace + "/data-methods");
  const firstCard = page.locator(".methods-registry-card").first();
  await expect(firstCard).toBeVisible();
  await expect(firstCard).toContainText("SHA-256 checksum");
  await firstCard.getByRole("button", { name: "Open details" }).click();
  const registryDialog = page.getByRole("dialog");
  await expect(registryDialog).toBeVisible();
  await expect(registryDialog).toContainText("Fields used");
  await expect(registryDialog).toContainText("Join method");
  await page.keyboard.press("Escape");
  await expect(registryDialog).toHaveCount(0);

  await page.goto(workspace + "/national-budget?case=fy2024-mmsp-phase1");
  const pipeline = page.getByLabel("Case budget amounts");
  await expect(pipeline).toBeVisible();
  await expect(pipeline).toContainText("Evidence unavailable");
  await page.getByRole("button", { name: "Open budget line details" }).click();
  const budgetDialog = page.getByRole("dialog");
  await expect(budgetDialog).toBeVisible();
  await expect(budgetDialog).toContainText("Appropriation FY");
  await page.keyboard.press("Escape");
  await expect(budgetDialog).toHaveCount(0);

  await page.goto(workspace + "/hearing-agenda");
  const stepper = page.getByRole("navigation", { name: "Hearing packet progress" });
  await expect(stepper).toBeVisible();
  await expect(stepper).toContainText("Shortlist");
  await expect(stepper).toContainText("Questions & records");
  await expect(stepper).toContainText("Preview & print");
});
