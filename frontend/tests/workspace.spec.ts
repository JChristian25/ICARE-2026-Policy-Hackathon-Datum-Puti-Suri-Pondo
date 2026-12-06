import { expect, test } from "@playwright/test";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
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

test("review hearing, restart, print, agenda and source exports", async ({
  page,
}) => {
  test.setTimeout(120_000);
  page.setDefaultTimeout(10_000);
  const dir = await mkdtemp(path.join(tmpdir(), "suri-browser-"));
  let server = await startServer(dir);
  try {
    await page.goto(server.url);
    await expect(
      page.getByRole("heading", { name: "Disaster fund overview" }),
    ).toBeVisible();
    await expect(page.locator(".summary-value").first()).toHaveText("213 LGUs");
    await expect(
      page.locator('[aria-label="Regional screening rates"] svg'),
    ).toHaveCount(1);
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
      .getByRole("link", { name: "Review queue", exact: true })
      .click();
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
    const briefPath = new URL(page.url()).search;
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

    for (const decision of ["Evidence requested", "Follow-up assigned"]) {
      await page.getByLabel("Review decision").selectOption(decision);
      await page.getByLabel("Responsible office").fill("Budget office");
      await page.getByLabel("Requested record").fill("Review work plan");
      await page.getByLabel("Due date").fill("2027-01-10");
      await page.getByLabel("Illustrative demo entry").check();
      const pending = page.waitForRequest(
        (r) => r.method() === "POST" && r.url().endsWith("/api/reviews"),
      );
      await page.getByRole("button", { name: "Save decision" }).click();
      const request = await pending;
      await expect(page.locator(".brief-history li").first()).toContainText(
        decision,
      );
      expect(
        (
          await page.request.post(request.url(), {
            data: request.postDataJSON(),
          })
        ).ok(),
      ).toBe(true);
    }

    await server.stop();
    server = await startServer(dir);
    await page.goto(server.url + "/" + agendaPath);
    await expect(page.locator("tbody")).toContainText("Due 2027-01-10");
    await page.goto(server.url + "/brief" + briefPath);
    await expect(page.locator(".brief-history li")).toHaveCount(2);

    await page.getByLabel("Review decision").selectOption("Closed");
    await page.getByLabel("Responsible office").fill("Council");
    await page.getByLabel("Closure rationale").fill("Reviewed local records");
    await page.getByLabel("Redacted evidence").fill("Private reference");
    await page.getByRole("button", { name: "Save decision" }).click();
    await expect(page.locator(".brief-history li")).toHaveCount(3);

    await page.goto(server.url + "/" + agendaPath);
    const finalCsv = await readFile(
      await download(page, "Export filtered agenda"),
      "utf8",
    );
    expect(finalCsv).toContain("Closed,Council,,,");
    expect(finalCsv).not.toMatch(/Private reference|Reviewed local records/i);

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

    await page
      .getByRole("button", { name: "Open workspace navigation" })
      .click();
    await page
      .getByRole("link", { name: "Source filings", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Source filings" }),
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

    // Click quick-fill preset, save, and jump to next awaiting LGU
    await page.getByRole("button", { name: "Work plan & vouchers" }).click();
    await expect(page.getByLabel("Responsible office")).toHaveValue("LDRRMO");
    await page.getByRole("button", { name: "Save decision" }).click();
    await expect(page.getByText("Council decision saved.")).toBeVisible();
    await expect(
      page.getByText("1 of 213 flagged cases actioned"),
    ).toBeVisible();
    await page
      .getByRole("link", { name: /Review next awaiting LGU/i })
      .click();
    await expect(page.locator(".brief-title h1")).not.toHaveText("Boliney");

    // Filter agenda via Find LGU search input and verify CSV matches
    await page
      .getByRole("link", { name: "Review queue", exact: true })
      .click();
    await page.getByLabel("Find LGU").fill("Boliney");
    await expect(page.getByText("1 LGUs", { exact: true })).toBeVisible();
    const filteredCsv = await readFile(
      await download(page, "Export filtered agenda"),
      "utf8",
    );
    expect(filteredCsv).toContain("Boliney");
    expect(filteredCsv.trim().split("\n")).toHaveLength(2);

    // Pilot workflow: refer Iloilo Province sharp decline with structured findings & verify Ozamis/Ozamiz split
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
    await page.getByRole("tab", { name: /Sharp declines/i }).click();
    await expect(
      page.getByRole("heading", { name: "Sharp single-year declines" }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Iloilo", exact: true }).first().click();
    await expect(page.locator(".brief-title")).toContainText(
      "Does not meet review rule",
    );
    await page.getByRole("button", { name: "Refer for council review" }).click();
    await page.getByLabel("Responsible office").fill("Provincial LDRRMO");
    await page
      .getByLabel("Requested record")
      .fill("Submit procurement timeline");
    await page.getByLabel("Due date").fill("2027-02-01");
    await page
      .getByLabel("What the evidence established")
      .selectOption("Procurement or bidding delay");
    await page
      .getByLabel("Council action chosen")
      .selectOption("Revise procurement or implementation milestone");
    await page.getByLabel("Procurement milestones").check();
    await page.getByRole("button", { name: "Save decision" }).click();
    await expect(page.locator(".brief-history li").first()).toContainText(
      "Procurement or bidding delay",
    );
    await expect(page.locator(".brief-history li").first()).toContainText(
      "Revise procurement or implementation milestone",
    );
    await expect(page.locator(".brief-history li").first()).toContainText(
      "Sharp decline (<50% latest year)",
    );
  } finally {
    await server.stop();
    await rm(dir, { recursive: true, force: true });
  }
});

test("Budget Flow map, compliance filters, and persistent barangay follow-up", async ({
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
        "Barangays-41": {
          release: {
            centavos: 100000000,
            date: "2026-07-05",
            reference: "Test release record",
          },
          receipt: {
            centavos: 75000000,
            date: "2026-07-06",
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
  let server = await startServer(dir, evidence);
  try {
    await page.goto(server.url);
    await page.getByRole("link", { name: "Budget Flow", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Budget Flow" }),
    ).toBeVisible();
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
    await expect(
      detail.getByText("Partial receipt", { exact: false }),
    ).toBeVisible();
    await expect(detail.getByText(/Test signed finding/)).toBeVisible();
    await expect(
      detail.getByRole("link", { name: /DBM workbook, Barangays row 41/ }),
    ).toBeVisible();
    await detail.getByLabel("Responsible office").fill("Barangay Treasurer");
    await detail
      .getByLabel("Requested record or next action")
      .fill("Provide bank credit advice");
    await detail.getByLabel("Due date").fill("2026-12-07");
    await detail.getByLabel("Illustrative demo entry").check();
    await detail.getByRole("button", { name: "Save follow-up" }).click();
    await expect(
      detail.getByText("Provide bank credit advice", { exact: false }),
    ).toBeVisible();
    await expect(
      detail
        .locator(".bf-actions-list")
        .getByText("Illustrative demo entry", { exact: true }),
    ).toBeVisible();

    const selection = new URL(page.url()).search;
    await server.stop();
    server = await startServer(dir, evidence);
    await page.goto(`${server.url}/budget-flow${selection}`);
    await expect(
      detail.getByText("Provide bank credit advice", { exact: false }),
    ).toBeVisible();
    await expect(
      detail
        .locator(".bf-actions-list")
        .getByText("Illustrative demo entry", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("navigation", { name: "Workspace" })
      .locator('a[href="/agenda"]')
      .click();
    await page
      .getByRole("link", { name: "View Budget Flow follow-ups" })
      .click();
    await expect(
      page.getByRole("button", { name: "Poblacion", exact: true }),
    ).toBeVisible();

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
