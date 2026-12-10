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
  workspace: [
    async ({}, use) => {
      const directory = await mkdtemp(path.join(tmpdir(), "suri-micro-"));
      const server = spawn(python, ["-m", "uvicorn", "suri_pondo.web:app", "--port", "0"], {
        cwd: root,
        env: {
          ...process.env,
          SURI_PONDO_DB: path.join(directory, "reviews.sqlite3"),
          SURI_PONDO_BUDGET_EVIDENCE: "",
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
    },
    { scope: "worker", timeout: 90_000 },
  ],
});

test.use({ actionTimeout: 12_000 });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    try {
      sessionStorage.setItem("tatag:booted", "1");
    } catch {
      // Ignore storage unavailability.
    }
  });
});

test("sliding active indicators track navigation, segmented controls, tabs, and Spotlight", async ({
  page,
  workspace,
}) => {
  await page.setViewportSize({ width: 1366, height: 820 });
  await page.goto(workspace + "/decision-overview");

  const sidebarPill = page.locator('nav[aria-label="Workspace"] .sidebar-active-pill');
  await expect
    .poll(async () => {
      const box = await sidebarPill.boundingBox();
      const opacity = await sidebarPill.evaluate((el) => getComputedStyle(el).opacity);
      return box && opacity === "1" ? box.width : 0;
    })
    .toBeGreaterThan(50);

  const basisGroup = page.getByRole("group", { name: "Prioritization basis" });
  const basisPill = basisGroup.locator(".segmented-indicator");
  await expect(basisPill).toBeVisible();
  const initialBasisX = (await basisPill.boundingBox())!.x;
  await basisGroup.getByRole("button", { name: "Gap / ARI (%)", exact: true }).click();
  await expect
    .poll(async () => (await basisPill.boundingBox())?.x ?? 0)
    .toBeGreaterThan(initialBasisX + 40);

  const signalsTabs = page.getByRole("tablist", { name: "Exploratory signals" });
  const tabsPill = signalsTabs.locator(".tabs-indicator");
  await expect(tabsPill).toBeVisible();
  const initialTabX = (await tabsPill.boundingBox())!.x;
  await signalsTabs.getByRole("tab", { name: "Fell below 50%" }).click();
  await expect
    .poll(async () => (await tabsPill.boundingBox())?.x ?? 0)
    .toBeGreaterThan(initialTabX + 40);

  await page.getByRole("button", { name: "Search LGUs" }).click();
  const listbox = page.getByRole("listbox", { name: "Matching LGUs" });
  await expect(listbox.getByRole("option").first()).toBeVisible();
  const spotlightPill = listbox.locator(".spotlight-active-pill");
  await expect
    .poll(async () => (await spotlightPill.boundingBox())?.height ?? 0)
    .toBeGreaterThan(20);
  const initialSpotlightY = (await spotlightPill.boundingBox())!.y;
  await page.getByRole("combobox", { name: "Search LGUs" }).press("ArrowDown");
  await expect
    .poll(async () => (await spotlightPill.boundingBox())?.y ?? 0)
    .toBeGreaterThan(initialSpotlightY + 20);
  await page.keyboard.press("Escape");
});

test("Policy Simulator uses precision range sliders and rolling GSAP telemetry", async ({
  page,
  workspace,
}) => {
  await page.setViewportSize({ width: 1366, height: 820 });
  await page.goto(workspace + "/simulator");

  const capacitySlider = page.locator("#sim-capacity");
  await expect(capacitySlider).toHaveClass(/ui-range-slider/, { timeout: 20_000 });
  const initialPct = await capacitySlider.evaluate((el) =>
    el.style.getPropertyValue("--range-pct").trim(),
  );
  expect(initialPct).not.toBe("");

  const kpiStrip = page.getByLabel("Simulated LDRRMF audit cohort summary");
  const flaggedNum = kpiStrip.locator(".animated-num").first();
  const baselineFlagged = (await flaggedNum.textContent())?.trim();
  expect(baselineFlagged).toBe("213");

  await page
    .getByRole("group", { name: "Capacity presets" })
    .getByRole("button", { name: "50 LGUs", exact: true })
    .click();
  await expect
    .poll(() =>
      capacitySlider.evaluate((el) => el.style.getPropertyValue("--range-pct").trim()),
    )
    .not.toBe(initialPct);

  await page
    .getByRole("group", { name: "Spending cutoff presets" })
    .getByRole("button", { name: "60%", exact: true })
    .click();
  await expect(page.locator(".sim-live-pill .sim-live-dot")).toBeVisible();
  await expect(page.locator(".sim-live-pill")).toContainText("Scenario results from reported filings");
  await expect
    .poll(async () => (await flaggedNum.textContent())?.trim())
    .not.toBe(baselineFlagged);

  const simTabs = page.getByRole("tablist", { name: "Simulation modules" });
  const simTabsPill = simTabs.locator(".tabs-indicator");
  const initialSimTabX = (await simTabsPill.boundingBox())!.x;
  await simTabs.getByRole("tab", { name: "Utilization What-If" }).click();
  await expect
    .poll(async () => (await simTabsPill.boundingBox())?.x ?? 0)
    .toBeGreaterThan(initialSimTabX + 40);

  const recoveryStrip = page.getByLabel("Utilization recovery simulation summary");
  await expect(recoveryStrip.locator(".animated-num").first()).toContainText(/^₱/);

  const resetBtn = page.getByRole("button", { name: "Reset parameters" });
  await expect(resetBtn).toBeEnabled();
  await resetBtn.click();
  await expect(resetBtn).toBeDisabled();
});

test("docket-building toast, sidebar count badge, and Hearing Agenda View Transitions stay coherent", async ({
  page,
  workspace,
}) => {
  const pageErrors: Error[] = [];
  page.on("pageerror", (err) => pageErrors.push(err));

  await page.setViewportSize({ width: 1366, height: 820 });
  await page.goto(workspace + "/decision-overview");

  const rows = page.locator(".overview-leads > li");
  await expect(rows).toHaveCount(5);

  const sidebarCount = page.locator('nav[aria-label="Workspace"] .sidebar-count');
  await expect(sidebarCount).toHaveCount(0);

  await rows.nth(0).getByRole("button", { name: /Add .* to agenda/ }).click();
  await expect(sidebarCount).toHaveText("1");
  const toast = page.locator(".action-toast");
  await expect(toast).toContainText(/Added .* to Hearing Agenda/);
  await toast.getByRole("button", { name: "Undo" }).click();
  await expect(sidebarCount).toHaveCount(0);

  await rows.nth(0).getByRole("button", { name: /Add .* to agenda/ }).click();
  await rows.nth(1).getByRole("button", { name: /Add .* to agenda/ }).click();
  await expect(sidebarCount).toHaveText("2");

  await page.locator('nav[aria-label="Workspace"]').getByRole("link", { name: /^Hearing Agenda/ }).click();
  const shortlist = page.getByRole("region", { name: "Shortlist" });
  const items = shortlist.locator(".hearing-shortlist-item");
  await expect(items).toHaveCount(2);

  const vtNames = await items.evaluateAll((els) =>
    els.map((el) => (el as HTMLElement).style.viewTransitionName),
  );
  expect(vtNames[0]).toMatch(/^hr-[0-9a-f]+$/);
  expect(vtNames[1]).toMatch(/^hr-[0-9a-f]+$/);
  expect(vtNames[0]).not.toBe(vtNames[1]);

  const secondName = ((await items.nth(1).locator("strong").textContent()) ?? "").trim();
  await items.nth(1).click();
  await page.getByRole("button", { name: "Move up" }).click();
  await expect(items.nth(0)).toContainText(secondName);

  await page
    .getByRole("region", { name: "Case editor" })
    .getByRole("button", { name: "Remove", exact: true })
    .click();
  await expect(items).toHaveCount(1);
  const undoButtons = page.getByRole("button", { name: "Undo" });
  await expect(undoButtons).toHaveCount(1);
  await undoButtons.click();
  await expect(items).toHaveCount(2);

  const authorityList = page.getByRole("tablist", { name: "Review authority" });
  const authorityIndicator = authorityList.locator(".hearing-authorities-indicator");
  const initialAuthX = (await authorityIndicator.boundingBox())!.x;
  await authorityList.getByRole("tab", { name: "National DPWH" }).click();
  await expect
    .poll(async () => (await authorityIndicator.boundingBox())?.x ?? 0)
    .toBeGreaterThan(initialAuthX + 40);

  expect(pageErrors).toEqual([]);
});

test("Priority Explorer cutoff sweep and Simulator updates remain intact under reduced motion", async ({
  page,
  workspace,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1366, height: 820 });
  await page.goto(workspace + "/explore");

  await page.getByRole("button", { name: /^Filters/ }).click();
  const range = page.getByRole("dialog", { name: "Explorer filters" }).locator('input[type="range"]');
  await expect(range).toHaveClass(/ui-range-slider/);
  expect(await range.evaluate((el) => el.style.getPropertyValue("--range-pct").trim())).toBe("50%");

  await page.getByRole("dialog", { name: "Explorer filters" }).getByRole("button", { name: "40%", exact: true }).click();
  await expect
    .poll(() => range.evaluate((el) => el.style.getPropertyValue("--range-pct").trim()))
    .toBe("37.5%");
  await page.keyboard.press("Escape");

  const cutoffLine = page.locator(".util-meter-cutoff").first();
  await expect
    .poll(() => cutoffLine.evaluate((el) => (el as HTMLElement).style.left))
    .toBe("40%");

  await page.goto(workspace + "/simulator");
  const kpiStrip = page.getByLabel("Simulated LDRRMF audit cohort summary");
  const flaggedNum = kpiStrip.locator(".animated-num").first();
  await expect(flaggedNum).toHaveText("213");
  await page
    .getByRole("group", { name: "Spending cutoff presets" })
    .getByRole("button", { name: "60%", exact: true })
    .click();
  await expect(page.locator(".sim-live-pill")).toContainText("Scenario results from reported filings");
  await expect(flaggedNum).not.toHaveText("213");
});
