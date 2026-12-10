import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const root = fileURLToPath(new URL("../../", import.meta.url));
let server: ChildProcess;
let url: string;

test.beforeAll(async () => {
  server = spawn(
    process.env.PYTHON || `${root}.venv/bin/python`,
    ["-m", "uvicorn", "suri_pondo.web:app", "--port", "0"],
    { cwd: root, stdio: ["ignore", "ignore", "pipe"] },
  );
  url = await new Promise<string>((resolve, reject) => {
    let log = "";
    server.once("error", reject);
    server.once("exit", (status) => reject(new Error(`Uvicorn exited ${status}\n${log}`)));
    server.stderr!.on("data", (chunk) => {
      log += chunk;
      const match = log.match(/Uvicorn running on (http:\/\/127\.0\.0\.1:\d+)/);
      if (match) resolve(match[1]);
    });
  });
});

test.afterAll(async () => {
  if (server?.pid && server.exitCode === null) {
    const stopped = once(server, "exit");
    server.kill();
    await stopped;
  }
});

test.use({ reducedMotion: "reduce" });

test("finds another LGU and saves an exact sourced comparison and editable hearing question", async ({ page }) => {
  await page.goto(`${url}/fiscal-context`);
  await page.getByRole("link", { name: "Budget Replay", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Budget Replay" })).toBeVisible();
  await expect(page.getByText("₱9,822,096,800", { exact: true }).first()).toBeVisible();
  await page.getByLabel("Search provinces, cities, and municipalities").fill("Boliney");
  await page.getByLabel("Local government unit").selectOption({ label: "Boliney · Municipality · Abra" });
  await expect(page.getByRole("heading", { name: "Boliney", exact: true })).toBeVisible();

  await page.getByRole("slider", { name: "Replay position" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("heading", { name: "FY2027 · Indicative NTA" })).toBeVisible();
  await page.getByLabel("Compare FY2027 with").selectOption("1");
  const compare = page.getByRole("region", { name: "Compare two snapshots" });
  await expect(compare.getByText("+₱16,719,543", { exact: true })).toBeVisible();
  await compare.getByRole("button", { name: "Add to Hearing Agenda" }).click();

  await expect(page).toHaveURL(/hearing-agenda\?packet=replay/);
  await expect(page.getByRole("heading", { name: "Budget comparisons" })).toBeVisible();
  await expect(page.getByRole("link", { name: "DBM LBM 92-B" })).toHaveAttribute("href", /NO-92B/);
  await expect(page.getByRole("link", { name: "DBM LBM 94", exact: true })).toHaveAttribute("href", /NO\.-94/);
  await expect(page.getByRole("link", { name: /Municipalities, row 4, FY 2027/ })).toHaveAttribute("href", /api\.compass/);
  await page.getByLabel("Hearing question").fill("Please identify the programs adjusted for the indicative share.");
  await page.getByRole("button", { name: "Save question" }).click();
  await expect(page.getByRole("status")).toHaveText("Hearing question saved in this browser.");
  await page.reload();
  await expect(page.getByLabel("Hearing question")).toHaveValue("Please identify the programs adjusted for the indicative share.");
  await page.getByRole("link", { name: "Hearing Agenda", exact: true }).last().click();
  await expect(page.getByRole("link", { name: "Budget comparisons" })).toBeVisible();
});

test("plays dated agency releases, uses the adjusted denominator, and fits mobile", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(`${url}/fiscal-context?view=replay`);
  await page.getByRole("button", { name: "Agency releases" }).click();
  await expect(page.getByRole("heading", { name: "Department of Public Works and Highways" })).toBeVisible();
  await page.getByRole("button", { name: "Previous snapshot" }).click();
  await expect(page.getByRole("heading", { name: "Jan 31, 2026 · Cumulative allotment releases" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to Hearing Agenda" })).toBeDisabled();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Oct 31, 2026 · Cumulative allotment releases" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  await expect(page.getByText("99.6%", { exact: true })).toBeVisible();
  const compare = page.getByRole("region", { name: "Compare two snapshots" });
  await expect(compare.getByText("+₱463,928,595,000", { exact: true })).toBeVisible();
  await expect(compare.getByRole("link", { name: "DBM October report" })).toHaveAttribute("href", /By-Department-October/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("shows reported LGU receipts and drills into DepEd Replay without duplicate stacked timelines", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${url}/fiscal-context?view=replay`);
  const filings = page.getByRole("region", { name: "LGU receipts and spending", exact: true });
  await expect(filings.getByRole("heading", { name: "Reported NTA income · FY2025" })).toBeVisible();
  await expect(filings.getByText("₱8,529,398,948", { exact: true })).toBeVisible();
  await expect(filings.getByText("₱2,677,574,123.53", { exact: true }).first()).toBeVisible();
  await expect(filings.getByText("Showing FY2025", { exact: false })).toBeVisible();
  await filings.getByLabel("Filing year").selectOption("2024");
  await expect(filings.getByText("₱7,189,833,438", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Education · DepEd" }).click();
  await expect(page.getByRole("region", { name: "Budget timeline", exact: true })).toHaveCount(1);
  await expect(page.getByRole("region", { name: "Branching budget timeline" })).toHaveCount(0);

  const appropriations = page.getByRole("region", { name: "Where the agency budget goes", exact: true });
  await expect(appropriations.getByText("₱961,323,626,000", { exact: true })).toBeVisible();
  await appropriations.getByRole("button", { name: /Operation of Schools - Elementary/ }).click();
  await expect(appropriations.getByRole("heading", { name: "Expenditure objects", exact: true })).toBeVisible();
  await expect(appropriations.getByRole("heading", { name: "Regions as recorded in the GAA", exact: true })).toBeVisible();
  await appropriations.getByLabel("Search programs or projects").fill("School-Based Feeding");
  await expect(appropriations.getByRole("button", { name: /School-Based Feeding Program/ }).first()).toBeVisible();
  await appropriations.getByLabel("Appropriation source").selectOption("automatic");
  await expect(appropriations.locator(".destination-total")).toHaveText("₱53,986,051,000");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("opens Budget Breakdown from fiscal context and follows LGU projects and reconciled DepEd breakdown", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(`${url}/fiscal-context`);
  await page.getByRole("link", { name: "Budget Breakdown", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Budget Breakdown" })).toBeVisible();
  await expect(page.getByText("No budget ordinance on file")).toBeVisible();
  await expect(page.getByText("₱9,822,096,800", { exact: true })).toBeVisible();
  await expect(page.getByText(/No itemized Annual Investment Program records/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  await page.getByLabel("Search provinces, cities, and municipalities").fill("Molave");
  await page.getByLabel("Local government unit").selectOption("0907319000");
  await expect(page.getByRole("heading", { name: "Molave", exact: true })).toBeVisible();
  const lguTimeline = page.getByRole("region", { name: "Branching budget timeline" });
  await lguTimeline.getByRole("button", { name: "FY2024 LGU fiscal records" }).click();
  await expect(page.getByRole("heading", { name: "Reported operating expenses by function" })).toBeVisible();
  await expect(page.getByText("Acquisition of one dump truck")).toBeVisible();
  await expect(page.getByText("₱4,648,640.79", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /5th Supplemental AIP/ })).toHaveAttribute("href", /molave\.gov\.ph.*#page=8$/);

  await page.getByRole("button", { name: "Government agencies" }).click();
  await expect(page.getByRole("heading", { name: "Department of Public Works and Highways", exact: true })).toBeVisible();
  await page.getByRole("combobox", { name: "Department or agency", exact: true }).selectOption("DepEd");
  await expect(page.getByRole("heading", { name: "Department of Education", exact: true })).toBeVisible();

  // Reconciled FY2026 totals: 1,015,309,677,000 = 961,323,626,000 New + 53,986,051,000 Automatic.
  const timeline = page.getByRole("region", { name: "Branching budget timeline" });
  await expect(timeline.getByText("₱1,015,309,677,000", { exact: true })).toBeVisible();
  await expect(timeline.getByText("₱961,323,626,000", { exact: true })).toBeVisible();
  await expect(timeline.getByText("₱53,986,051,000", { exact: true })).toBeVisible();
  await expect(timeline.getByText("Ongoing fiscal year")).toBeVisible();

  const appropriations = page.getByRole("region", { name: "Where the agency budget goes", exact: true });
  await expect(appropriations.getByRole("heading", { name: "FY2026 budget · All recorded GAA lines" })).toBeVisible();
  await expect(appropriations.locator(".destination-total")).toHaveText("₱1,015,309,677,000");

  await appropriations.getByRole("button", { name: /Operation of Schools - Elementary/ }).click();
  await expect(appropriations.getByRole("heading", { name: "Expenditure objects" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  await page.getByRole("link", { name: "Budget Replay", exact: true }).click();
  await expect(page).toHaveURL(/view=replay&entity=DepEd$/);
  await expect(page.getByRole("region", { name: "Budget timeline", exact: true })).toBeVisible();
});

test("discovers COA via seal directory, animates branching timeline without hiding breakdown, and traces DPWH events", async ({ page }) => {
  await page.goto(`${url}/fiscal-context?view=breakdown&entity=DepEd`);
  const timeline = page.getByRole("region", { name: "Branching budget timeline" });
  const appropriations = page.getByRole("region", { name: "Where the agency budget goes", exact: true });

  // Inspect Jan 31, 2026 release branch stop and verify breakdown remains mounted.
  await timeline.getByRole("button", { name: /Jan 31, 2026/ }).click();
  await expect(timeline.getByText("82.1%", { exact: true })).toBeVisible();
  await expect(timeline.getByText("₱788,880,009,000", { exact: true })).toBeVisible();
  await expect(appropriations).toBeVisible();

  // Check FY2025 actuals and playback keeping breakdown mounted.
  await timeline.getByRole("button", { name: "FY2025 Annual budget" }).click();
  await expect(timeline.getByText("₱825,116,553,000", { exact: true })).toBeVisible();
  await timeline.getByText("Actual expenditure by expense class", { exact: true }).click();
  await expect(timeline.getByText("₱667,364,913,000", { exact: true })).toBeVisible();
  await expect(timeline.getByRole("link", { name: "DBM BESF Table B.9 · Actual" })).toHaveAttribute("href", /BESF2027\/B9\.pdf#page=2$/);
  await timeline.getByRole("button", { name: "Play timeline", exact: true }).click();
  await expect(timeline.getByRole("button", { name: "FY2026 Annual budget" })).toHaveAttribute("aria-pressed", "true");
  await expect(appropriations).toBeVisible();
  await timeline.getByRole("button", { name: "Pause timeline", exact: true }).click();

  // Open visual seal directory and filter to Constitutional Commissions -> COA.
  await page.getByRole("button", { name: /Browse all agencies/ }).click();
  await page.getByRole("button", { name: /Constitutional/ }).click();
  await page.getByRole("link", { name: /Commission on Audit/ }).click();
  await expect(page).toHaveURL(/entity=COA$/);
  await expect(page.getByRole("heading", { name: "Commission on Audit", exact: true })).toBeVisible();
  await expect(timeline.getByText("₱15,610,903,000", { exact: true })).toBeVisible();
  await timeline.getByRole("button", { name: /Jan 31, 2026/ }).click();
  await expect(timeline.getByText("100.0%", { exact: true })).toBeVisible();
  await expect(timeline.getByText("₱14,415,347,000", { exact: true }).first()).toBeVisible();

  // Navigate to DPWH and trace dated project evidence.
  await page.getByRole("button", { name: /Browse all agencies/ }).click();
  await page.getByRole("link", { name: /Department of Public Works and Highways/ }).click();
  await timeline.getByRole("button", { name: "Jun 23, 2022 Allotment release" }).click();
  await expect(timeline.getByText("Metro Manila Flood Management Project Phase I (DPWH)", { exact: true })).toBeVisible();
  await expect(timeline.getByRole("link", { name: "Open project evidence" })).toHaveAttribute("href", /case=fy2022-mmfmp-dpwh$/);
});
