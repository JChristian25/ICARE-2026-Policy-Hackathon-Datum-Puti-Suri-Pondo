import { annualInvestmentPrograms } from "./annualInvestmentPrograms";
import type { StructuredPrompt } from "./types";

const molaveSudlon = {
  psgc: "0907319000",
  budgetYear: 2024,
  aipReference: "3000-300-40",
  site: "Purok 2, Barangay Sudlon",
  enactedOn: "2024-10-16",
  funding: "Continuing LDRRMF appropriation from FY2020–2023, realigned in Molave’s 5th Supplemental Budget for FY2024.",
  implementation: {
    asOf: "2025-08",
    startedOn: "2025-01-02",
    targetOn: "2025-05-02",
    status: "Ongoing with time suspension",
    progressPct: 10,
    procurementMode: "Public bidding",
    contractor: "NRMM Construction and Development Corp.",
    source: "https://www.molave.gov.ph/wp-content/uploads/2025/08/REPORT-AS-OF-August-2025-2.pdf#page=4",
  },
  hearingRequests: [
    { id: "r_sudlon_contract", category: "Sudlon road concreting", text: "Request the signed Sudlon road contract, notice of award and notice to proceed from the Municipal BAC." },
    { id: "r_sudlon_progress", category: "Sudlon road concreting", text: "Request the latest statement of work accomplished and the suspension or resumption order for the Sudlon road from the Municipal Engineer." },
    { id: "r_sudlon_payment", category: "Sudlon road concreting", text: "Request the Sudlon road obligation register, payment vouchers and LDRRMF ledger entries from the Municipal Accounting Office. Confirm which fiscal year and fund account recorded each payment." },
  ] satisfies StructuredPrompt[],
};

type FiledIdentity = Partial<Record<"psgc" | "REGION" | "PROVINCE" | "LGU NAME" | "LGU TYPE", string | number | null>>;

export function findLguProjectCrossCheck(row: FiledIdentity, year: number) {
  if (year !== molaveSudlon.budgetYear || (row.psgc && row.psgc !== molaveSudlon.psgc)) return;

  const program = annualInvestmentPrograms.find((entry) =>
    entry.psgc === molaveSudlon.psgc && entry.year === year &&
    entry.region === row.REGION && entry.province === row.PROVINCE &&
    entry.lgu === row["LGU NAME"] && entry.type === row["LGU TYPE"],
  );
  const activity = program?.activities.find((entry) => entry.reference === molaveSudlon.aipReference);
  if (!program || !activity) return;

  const ordinance = program.source.split("#")[0];
  return { ...molaveSudlon, program, activity, ordinance: `${ordinance}#page=2`, realignment: `${ordinance}#page=34` };
}

export type LguProjectCrossCheck = NonNullable<ReturnType<typeof findLguProjectCrossCheck>>;
