# Project NOAH Hazard Integration — Empirical Insights for Disaster-Fund Accountability

**Sources:**
- UP NOAH / DOST / UP NIGS / PAGASA hazard shapefiles (`Flood/100yr` across 81 provinces; `Storm Surge Advisory 4 >5m` across 70 coastal provinces) via [BetterGov.PH Hugging Face mirror](https://huggingface.co/datasets/bettergovph/project-noah-hazard-maps) (`ODC-ODbL`).
- ICARE 2026 Open Data Repository: BLGF LDRRMF (FY2018–FY2025) & ARI, PSA 2024 POPCEN / PSGC, NAMRIA/PSA OCHA boundaries (`Faeldon v1.1.1`), and BetterGov.PH DPWH Flood Control (`9,646` FY2021–FY2024 pilot contracts).
- Reproducible command: `.venv/bin/python analysis/noah_hazard_insights.py`

---

## 1. Key Findings Summary

- **Severe Flood Exposure Persists Inside the Recurring <50% Queue:** Out of **213** recurring `<50%` LGUs in FY2023–FY2024 (`₱11.07B` reported program gap), **103 LGUs** sit in Project NOAH **High (`10–25%`) or Very High (`>=25%`) 100-year flood exposure** tiers—accounting for **₱6.08B** in unspent 70% mitigation appropriations across **36,737,791 deduplicated residents**.
- **Exposure vs. Execution Distribution:** Across all **1,686** assessable LGUs, recurring `<50%` rates appear across every flood-hazard band (median High+Med 100-yr flood area: **9.89%** among flagged LGUs vs. **12.55%** among compliant LGUs; mean: **12.79%** vs. **16.92%**). High flood hazard alone does not guarantee timely mitigation execution—making hazard-weighted pre-budget hearing triage essential.
- **DPWH Flood-Control GPS Siting (`9,646` Pilot Contracts):** Nationwide spatial cross-checking shows how many flood-control coordinates plot directly inside (`Inside High/Med Flood Zone` / `Inside Low`), adjacent to (`Within 250m` / `250m–500m`), or outside (`Outside 500m`) mapped UP NOAH 100-year flood inundation zones, enabling targeted engineering-plan verification without inferring wrongdoing from GPS coordinates alone.

---

## 2. FY2023–FY2024 LDRRMF Recurring <50% Screening × NOAH 100-Year Flood Exposure

| NOAH 100-yr Exposure Tier (High + Med Flood Area) | Assessable LGUs | Recurring <50% LGUs | Flagged Rate (%) | Share of 213 Flagged | FY2024 Program Gap | Deduplicated Residents (Flagged) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Very High (>=25% High+Med) | 336 | 21 | 6.2% | 9.9% | ₱2.40B | 6,962,280 |
| High (10–25%) | 643 | 82 | 12.8% | 38.5% | ₱3.68B | 30,096,426 |
| Moderate (3–10%) | 358 | 61 | 17.0% | 28.6% | ₱4.14B | 10,580,906 |
| Low (<3%) | 310 | 43 | 13.9% | 20.2% | ₱770.44M | 4,067,139 |
| Uncovered | 39 | 6 | 15.4% | 2.8% | ₱84.14M | 226,428 |

> **Coverage note:** `Guimaras`, `Siquijor`, `Sulu`, and `Tawi-Tawi` (empty upstream `TawiTawi.zip`) are absent from the upstream Project NOAH `Flood/100yr` archive (`Uncovered`) and are never imputed as `0%`. Storm Surge Advisory 4 (`>5m`) data remain available for all four coastal provinces.

---

## 3. High-Exposure × Recurring <50% Priority Watchlist

### 3.1 Top 15 by FY2024 Program Gap (High+Med Flood ≥15% or High Flood ≥10%)

| LGU | Province | Type | FY23→FY24 Util. | FY2024 Program Gap | Gap / ARI | 100-yr High+Med (High) | SSA4 (>5m) |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| Manila City | Metro Manila | City | 0.1% → 0.0% | ₱807.89M | 5.38% | 43.83% (5.33%) | 73.39% |
| Taguig City | Metro Manila | City | 22.4% → 6.6% | ₱711.57M | 3.76% | 28.15% (4.17%) | 0.00% |
| Pasig City | Metro Manila | City | 18.6% → 12.6% | ₱400.38M | 2.51% | 33.24% (9.68%) | 0.00% |
| Cagayan | Cagayan | Province | 3.3% → 9.3% | ₱208.28M | 5.55% | 17.08% (9.03%) | 3.91% |
| Cavite | Cavite | Province | 33.6% → 25.8% | ₱168.76M | 2.43% | 16.77% (6.83%) | 3.78% |
| Pasay City | Metro Manila | City | 4.4% → 38.1% | ₱161.45M | 2.02% | 36.12% (6.05%) | 48.84% |
| Zambales | Zambales | Province | 12.6% → 0.5% | ₱130.55M | 4.68% | 17.77% (9.45%) | 5.98% |
| Mandaue City | Cebu | City | 11.0% → 22.1% | ₱121.23M | 3.58% | 21.15% (5.52%) | 26.04% |
| Isabela | Isabela | Province | 24.1% → 33.3% | ₱115.84M | 1.69% | 17.95% (12.27%) | 0.39% |
| Iloilo City | Iloilo | City | 40.6% → 39.2% | ₱82.66M | 1.99% | 32.28% (5.66%) | 48.38% |
| Abra | Abra | Province | 18.5% → 16.5% | ₱70.90M | 4.40% | 16.36% (11.09%) | Inland |
| Cabuyao City | Laguna | City | 16.1% → 33.3% | ₱64.41M | 2.50% | 19.03% (3.38%) | Inland |
| La Union | La Union | Province | 14.9% → 18.1% | ₱54.98M | 1.52% | 26.96% (17.90%) | 8.18% |
| Ilocos Norte | Ilocos Norte | Province | 40.7% → 41.8% | ₱52.89M | 1.33% | 21.13% (13.11%) | 2.41% |
| Maguindanao Del Norte | Maguindanao Del Norte | Province | 7.1% → 45.5% | ₱44.96M | 2.34% | 23.27% (9.11%) | 2.93% |

### 3.2 Top 10 Small/Fiscal-Strain LGUs by Gap / ARI (%) (High+Med Flood ≥15% or High Flood ≥10%)

| LGU | Province | Type | FY23→FY24 Util. | FY2024 Program Gap | Gap / ARI | Gap / Resident | 100-yr High+Med |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| Cagayan | Cagayan | Province | 3.3% → 9.3% | ₱208.28M | 5.55% | ₱162 | 17.08% |
| Manila City | Metro Manila | City | 0.1% → 0.0% | ₱807.89M | 5.38% | ₱425 | 43.83% |
| Zambales | Zambales | Province | 12.6% → 0.5% | ₱130.55M | 4.68% | ₱192 | 17.77% |
| Narvacan | Ilocos Sur | Municipality | 0.0% → 16.4% | ₱10.80M | 4.55% | ₱233 | 42.15% |
| Abra | Abra | Province | 18.5% → 16.5% | ₱70.90M | 4.40% | ₱287 | 16.36% |
| Milaor | Camarines Sur | Municipality | 5.0% → 45.1% | ₱6.11M | 3.92% | ₱181 | 62.88% |
| Taguig City | Metro Manila | City | 22.4% → 6.6% | ₱711.57M | 3.76% | ₱544 | 28.15% |
| Mandaue City | Cebu | City | 11.0% → 22.1% | ₱121.23M | 3.58% | ₱333 | 21.15% |
| San Rafael | Iloilo | Municipality | 0.1% → 1.2% | ₱3.80M | 3.47% | ₱208 | 16.95% |
| Tukuran | Zamboanga Del Sur | Municipality | 0.0% → 14.9% | ₱7.00M | 3.39% | ₱164 | 15.63% |

### 3.3 Coastal Storm Surge Advisory 4 (>5m) Watchlist Among Flagged LGUs

| LGU | Province | Type | SSA4 Any Severity | 100-yr High+Med Flood | FY2024 Program Gap | FY23→FY24 Util. |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| Noveleta | Cavite | Municipality | 84.16% | 48.93% | ₱4.98M | 24.1% → 46.1% |
| Manila City | Metro Manila | City | 73.39% | 43.83% | ₱807.89M | 0.1% → 0.0% |
| Binmaley | Pangasinan | Municipality | 53.21% | 22.58% | ₱10.20M | 4.5% → 6.2% |
| Pasay City | Metro Manila | City | 48.84% | 36.12% | ₱161.45M | 4.4% → 38.1% |
| Vigan City | Ilocos Sur | City | 48.63% | 79.85% | ₱19.95M | 25.2% → 12.9% |
| Iloilo City | Iloilo | City | 48.38% | 32.28% | ₱82.66M | 40.6% → 39.2% |
| Lapu-Lapu City | Cebu | City | 32.64% | 7.84% | ₱81.67M | 16.0% → 29.9% |
| General Luna | Surigao Del Norte | Municipality | 32.64% | 20.25% | ₱5.94M | 5.4% → 22.5% |
| Calabanga | Camarines Sur | Municipality | 27.04% | 18.97% | ₱7.15M | 18.6% → 37.6% |
| Makato | Aklan | Municipality | 26.99% | 22.09% | ₱4.45M | 19.1% → 14.7% |
| Calapan City | Oriental Mindoro | City | 26.28% | 36.75% | ₱24.97M | 35.9% → 42.7% |
| Mandaue City | Cebu | City | 26.04% | 21.15% | ₱121.23M | 11.0% → 22.1% |
| Santa Maria | Ilocos Sur | Municipality | 23.29% | 57.23% | ₱4.91M | 49.2% → 10.3% |
| Calauag | Quezon | Municipality | 22.35% | 12.11% | ₱14.43M | 20.7% → 4.6% |
| Estancia | Iloilo | Municipality | 21.05% | 22.27% | ₱5.61M | 5.5% → 28.7% |

---

## 4. Signature Case-Study Enrichment

| LGU | Province | Result | FY23→FY24 Util. | Program Gap | Gap / ARI | 100-yr High / Med / Low | SSA4 (>5m) | Tier |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| Cebu City | Cebu | Meets review rule | 1.8% → 12.0% | ₱2.83B | 32.85% | 4.0% / 3.5% / 5.1% | 2.8% | Moderate (3–10%) |
| Manila City | Metro Manila | Meets review rule | 0.1% → 0.0% | ₱807.89M | 5.38% | 5.3% / 38.5% / 22.4% | 73.4% | Very High (>=25% High+Med) |
| Taguig City | Metro Manila | Meets review rule | 22.4% → 6.6% | ₱711.57M | 3.76% | 4.2% / 24.0% / 15.1% | 0.0% | Very High (>=25% High+Med) |
| Pasig City | Metro Manila | Meets review rule | 18.6% → 12.6% | ₱400.38M | 2.51% | 9.7% / 23.6% / 14.0% | 0.0% | Very High (>=25% High+Med) |
| Caluya | Antique | Meets review rule | 37.6% → 14.2% | ₱53.94M | 1.96% | 2.2% / 6.4% / 8.2% | 0.0% | Moderate (3–10%) |
| Boliney | Abra | Meets review rule | 24.8% → 10.6% | ₱4.22M | 3.70% | 7.1% / 5.5% / 1.9% | Inland | High (10–25%) |

---

## 5. DPWH Flood-Control Portfolio (9,646 Pilot Contracts) × NOAH Spatial Siting

| NOAH 100-yr Flood Siting Class | Contracts | Share of Contracts | Total Contract Cost | Share of Cost | Flagged (Sched/Price) | >100% ABC |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Inside High/Med Flood Zone | 5,587 | 57.9% | ₱335.79B | 61.9% | 357 | 440 |
| Inside Low Flood Zone | 604 | 6.3% | ₱29.49B | 5.4% | 28 | 57 |
| Within 250m of Flood Zone | 2,096 | 21.7% | ₱102.39B | 18.9% | 123 | 152 |
| 250m–500m from Flood Zone | 43 | 0.4% | ₱2.34B | 0.4% | 2 | 1 |
| Outside 500m of Mapped Flood Zone | 1,302 | 13.5% | ₱71.70B | 13.2% | 89 | 118 |
| NOAH Layer Unavailable | 14 | 0.1% | ₱864.24M | 0.2% | 0 | 0 |

**Coastal seawall nuance:** Of the `1,302` contracts outside 500m of mapped 100-yr riverine flood polygons, **488** sit inside or within 250m of a UP NOAH **Storm Surge Advisory 4 (>5m)** coastal zone.

**Pilot Case `22GP0062` (Capiz 2nd District Engineering Office, DUMARAO (CAPIZ)):** Siting class = **Inside High/Med Flood Zone**, exact flood level = `3`, 250m buffer = `3`, nearest mapped flood polygon = `0.0m`.

### 5.1 Regional Flood-Control Budget Share vs. NOAH High+Med Flood Exposure

> Note: DPWH flood-control data group provinces into 16 DPWH regions (BARMM has `1` flagged high-exposure LGU — Maguindanao del Norte — outside this 16-region extract).

| Region | DPWH Flood Contracts | DPWH Cost | Share of DPWH Cost | NOAH High+Med Flood Area (km²) | Share of NOAH Area | Flagged High/Very-High LGUs |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Region III | 1,604 | ₱97.30B | 17.9% | 4,804.3 | 13.8% | 5 |
| NCR | 1,045 | ₱51.90B | 9.6% | 141.0 | 0.4% | 4 |
| Region V | 782 | ₱49.61B | 9.1% | 2,640.5 | 7.6% | 10 |
| Region IV-A | 811 | ₱39.83B | 7.3% | 1,726.7 | 5.0% | 13 |
| Region I | 841 | ₱39.31B | 7.2% | 2,650.6 | 7.6% | 9 |
| Region II | 625 | ₱36.28B | 6.7% | 3,540.5 | 10.2% | 7 |
| Region VII | 611 | ₱36.00B | 6.6% | 955.6 | 2.7% | 11 |
| MIMAROPA | 481 | ₱34.57B | 6.4% | 2,133.3 | 6.1% | 3 |
| Region X | 426 | ₱27.05B | 5.0% | 1,838.5 | 5.3% | 5 |
| Region VI | 501 | ₱24.56B | 4.5% | 3,005.3 | 8.6% | 11 |
| Region XIII | 299 | ₱23.88B | 4.4% | 1,091.1 | 3.1% | 2 |
| Region VIII | 511 | ₱23.32B | 4.3% | 3,327.9 | 9.6% | 11 |
| Region XI | 343 | ₱20.53B | 3.8% | 960.3 | 2.8% | 1 |
| CAR | 347 | ₱17.31B | 3.2% | 1,218.3 | 3.5% | 4 |
| Region XII | 289 | ₱15.62B | 2.9% | 1,968.2 | 5.6% | 1 |
| Region IX | 130 | ₱5.49B | 1.0% | 1,157.1 | 3.3% | 5 |

### 5.2 Sample Highest-Cost Contracts Plotting >500m Outside Mapped 100-yr Flood Zones (Documentary Verification Queue)

| Contract ID | Region | Province | Work Type | Contract Cost | SSA4 (>5m) Hit | Flagged? |
| --- | --- | --- | --- | ---: | --- | --- |
| 21F00008 | Region V | SORSOGON | Construction of Flood Mitigation Structure | ₱289.50M | Outside | No |
| 23E00198 | MIMAROPA | ROMBLON | Construction of Flood Mitigation Structure | ₱289.50M | Exact 3 | No |
| 24E00035 | MIMAROPA | OCCIDENTAL MINDORO | Construction of Flood Mitigation Structure | ₱289.50M | Outside | No |
| 24E00117 | MIMAROPA | OCCIDENTAL MINDORO | Construction of Flood Mitigation Structure | ₱289.49M | Exact 3 | No |
| 24E00118 | MIMAROPA | ROMBLON | Construction of Flood Mitigation Structure | ₱289.49M | Exact 2 | No |
| 23E00128 | MIMAROPA | MARINDUQUE | Construction of Flood Mitigation Structure | ₱241.25M | Outside | No |
| 23E00130 | MIMAROPA | MARINDUQUE | Construction of Revetment | ₱241.25M | Exact 3 | No |
| 23E00129 | MIMAROPA | MARINDUQUE | Construction of Revetment | ₱241.25M | Exact 3 | No |
| 24E00017 | MIMAROPA | OCCIDENTAL MINDORO | Construction of Flood Mitigation Structure | ₱241.25M | Outside | No |
| 24E00054 | MIMAROPA | OCCIDENTAL MINDORO | Construction of Flood Mitigation Structure | ₱241.25M | Outside | No |

> **Methodological guardrail (`ETHICAL_USE.md`):** Coordinates outside mapped flood polygons do **not** imply irregularity—they can reflect upland slope protection, drainage outlets outside LiDAR river-basin coverage, or road/barangay-hall GPS pins. They identify projects where Project Monitoring Committees should confirm site coordinates and hydrologic justification in engineering plans.

---

## 6. How Hazard Integration Strengthens Disaster-Fund Governance

1. **Hazard-Weighted Pre-Budget Triage (LDRRMC / RDRRMC):** Without altering the strict two-year `<50%` compliance baseline (`ADR-003`), ranking recurring LGUs alongside NOAH 100-year flood and Storm Surge Advisory 4 exposure stops high-exposure jurisdictions with multi-million peso mitigation backlogs from slipping into routine desk review.
2. **Protecting Small Vulnerable Municipalities (`Gap / ARI` + Exposure):** Combining regular-income strain (`Gap / ARI`) with NOAH flood/surge percentages brings rural high-risk municipalities (e.g., flooded Abra, Cagayan, Bicol, or coastal island LGUs) onto RDRRMC agendas alongside metro cities.
3. **DPWH vs. Local LDRRMF Spatial Alignment (DBM / RDC / PMC):** Comparing regional DPWH flood-control investment share against NOAH flood-exposed land area and local LDRRMF execution gaps helps Regional Development Councils spot whether national flood structures complement or leave local mitigation gaps unaddressed—and gives Project Monitoring Committees concrete GPS siting prompts during contract verification.
