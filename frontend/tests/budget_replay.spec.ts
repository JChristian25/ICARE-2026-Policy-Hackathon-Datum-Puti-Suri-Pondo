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
