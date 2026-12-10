type InvestmentActivity = {
  reference: string;
  name: string;
  office: string;
  starts: string;
  ends: string;
  plannedPhp: number;
  funding: string;
};

export type InvestmentProgram = {
  psgc: string;
  region: string;
  province: string;
  lgu: string;
  type: string;
  year: number;
  document: string;
  source: string;
  activities: InvestmentActivity[];
};

export const aipCaveats =
  "These selected entries document planned activities. Funding may combine LDRRMF and other sources. Confirm obligations, disbursements and delivery against primary LGU records.";

// Selected DRRM entries transcribed from the public LGU documents.
export const annualInvestmentPrograms: InvestmentProgram[] = [
  {
    psgc: "0907319000",
    region: "Region IX",
    province: "Zamboanga Del Sur",
    lgu: "Molave",
    type: "Municipality",
    year: 2024,
    document: "Municipality of Molave · 5th Supplemental AIP, Annex A",
    source: "https://www.molave.gov.ph/wp-content/uploads/2024/11/Appropriation-Ordinance-No.-11th-15-2024-Supplemental-Budget-No.-5.pdf#page=8",
    activities: [
      {
        reference: "3000-300-39",
        name: "Acquisition of one dump truck",
        office: "MO/MBRMO",
        starts: "2024-10",
        ends: "2024-12",
        // The accompanying ordinance confirms the total in pesos and the partial DRRM funding.
        plannedPhp: 4_648_640.79,
        funding: "Includes ₱3,548,640.79 in realigned DRRM funds",
      },
      {
        reference: "3000-300-40",
        name: "Road concreting at Barangay Sudlon",
        office: "MDRRMC",
        starts: "2024-10",
        ends: "2024-12",
        plannedPhp: 3_800_000,
        funding: "Realigned continuing LDRRMF appropriation",
      },
    ],
  },
  {
    psgc: "0103300000",
    region: "Region I",
    province: "La Union",
    lgu: "La Union",
    type: "Province",
    year: 2025,
    document: "Province of La Union · CY 2025 AIP, Volume 2",
    source: "https://launion.gov.ph/wp-content/uploads/2025/04/AIP-2025-Signed-Volume%202.pdf#page=33",
    activities: [
      {
        reference: "3000-1-03-003-002-03-07-5",
        name: "Purchase of emergency/trauma bags",
        office: "Balaoan District Hospital",
        starts: "2025-01",
        ends: "2025-12",
        plannedPhp: 50_000,
        funding: "GF-5% LDRRMF",
      },
    ],
  },
];
