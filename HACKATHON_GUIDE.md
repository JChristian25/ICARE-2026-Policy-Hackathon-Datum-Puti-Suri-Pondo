# ICARE 2026 POLICY HACKATHON — TECHNICAL GUIDELINES & PARTICIPANT GUIDE

**Interdisciplinary Coalition on Accountability, Reform, and Engagement (ICARE)**  
**Theme:** *“Debugging the Bureaucracy: Decision Support Systems for Enhancing Public Sector Accountability”*

---

| Memo Metadata | Details |
| :--- | :--- |
| **To** | Participants of the ICARE 2026 Policy Hackathon |
| **From** | The ICARE 2026 Policy Hackathon Organizing Team |
| **Subject** | Hackathon Technical Guidelines, Eligibility, Deliverables & Submission Mechanics |
| **Submission Deadline** | **December 07, 2026 — 2:00 PM (PHT / UTC+8)** |

---

## Welcome

Welcome to the **2026 Interdisciplinary Coalition on Accountability, Reform, and Engagement (ICARE) Policy Hackathon**! We commend your efforts in leveraging data science and technology for accountability and reform against corruption. To ensure a fair, secure, and productive competition, all participants must adhere to the technical guidelines below.

---

## 1. Eligibility & Track Requirements

The ICARE 2026 Policy Hackathon features two separate competition tracks—**Professional Track** and **Student Track**—evaluated independently with separate sets of winners.

### 1.1 Side-by-Side Track Comparison

| Criterion | Professional Track | Student Track |
| :--- | :--- | :--- |
| **Eligible Applicants** | Filipino adults aged **18 years and above** (including enrolled students aged 18+ who opt into the Professional Track) | Currently enrolled **undergraduate and graduate** college/university students |
| **Proof of Status** | **1 valid government/official ID** (proof of age and Philippine citizenship) + proof of organizational affiliation (if representing a public/private entity; freelancers/enthusiasts welcome) | **Valid proof of current enrollment** (validated school ID, Certificate of Matriculation, or official registration form for the current term) |
| **Team Size** | **1 to 3 members** (individual or team) | **Exactly 4 members** (no more, no fewer) |
| **Institutional Rule** | Open across organizations; must disclose affiliations | **Single-institution teams only** (cross-university composite teams are not permitted; multiple teams per institution allowed) |
| **Discipline Mix** | Open | **Multidisciplinary composition required** (members must represent different academic degree programs) |
| **Faculty Adviser** | Not required | **Required (1 faculty adviser)** with proof of active academic appointment / faculty status |

### 1.2 General Registration & Conflict-of-Interest Rules

* **Single-Track & Single-Team Rule:** An individual may compete in **only one (1) track** and belong to **only one (1) team**.
* **Team Composition Changes:** In cases of sudden incapacity, an invited team must immediately notify the Organizing Committee via official email and attach supporting documentation for the roster change.
* **Team Naming:** Teams may choose any creative name provided it contains no offensive, derogatory, or inappropriate language (subject to Organizing Committee confirmation).
* **Conflict of Interest:** Employees and working staff of the event’s organizer, judges, or partners—and relatives within the **first degree of affinity or consanguinity**—are ineligible to compete.
* **Capacity & Verification:** Registration is evaluated on a **first-come, first-served basis** and is finalized only upon complete submission and verification of all required credentials. Falsification of identity, enrollment, or affiliation results in **immediate disqualification**.
* **Organizing Committee Authority:** The Organizing Committee reserves the right to refuse participation or require any participant to withdraw if they fail to comply with these guidelines or engage in illegal, anti-social, or disruptive behavior. All such decisions are final and conclusive.

---

## 2. Expected Outputs & Deliverables

By the end of the hackathon, every team must produce **three (3) core deliverables**:

### Deliverable 1: Policy Recommendations Document
* A written policy analysis of the hackathon datasets paired with concrete, evidence-based policy recommendations.
* Must be embedded directly in your team repository's root `README.md` file (and optionally accompanied by a full policy brief in your repository).

### Deliverable 2: Decision Support System (DSS)
* A functional software artifact, analytical pipeline, dashboard, scorecard, or early-warning tool that directly operationalizes your team's policy recommendations.
* All source code, notebooks, and configuration files must be committed to your public GitHub repository with a clear setup and user guide in `README.md`.

### Deliverable 3: Pitch Presentations & Live Q&A
1. **5-Minute Recorded Video Pitch (Required for Initial Judging):**
   * Maximum duration: **5 minutes (`05:00`)** — *any content beyond the 5:00 mark will not be evaluated*.
   * Must demonstrate your working Decision Support System and explain its impact on tackling corruption and strengthening public sector accountability.
2. **5-Minute Live Floor Pitch & 5-Minute Q&A (Shortlisted Finalists Only):**
   * Shortlisted finalists will present a **5-minute live pitch** using a slide deck before the judging panel and live audience, followed immediately by a **5-minute Q&A**.
3. **Finalist Slide Deck:**
   * A concise presentation deck used for the live floor pitch (not scored separately during initial judging; may be submitted prior to **December 09, 2026 PHT**).

---

## 3. Mandatory GitHub Repository Structure & `README.md` Template

All project code, data analysis, and documentation must be hosted in a **public GitHub repository**.

### 3.1 Repository Naming Convention
Name your repository strictly in **kebab-case** following this exact pattern:

```text
icare2026-[team-name]-[project-name]

```

*Example:* `icare2026-data-bayan-fiscal-early-warning`

### 3.2 Mandatory `README.md` Sections

Your root `README.md` **must** include all **nine (9)** sections below:

```markdown
# [Project Title]

## 1. Project Title and Overview
[Concise summary of the public accountability problem and your Decision Support System]

## 2. Team Members
- [Member 1 Name] — [Role / Degree Program or Affiliation]
- [Member 2 Name] — [Role / Degree Program or Affiliation]
- [Member 3 Name] — [Role / Degree Program or Affiliation]
- [Member 4 Name] — [Role / Degree Program or Affiliation (Student Track)]
- [Faculty Adviser Name] — [Department / Institution (Student Track)]

## 3. Policy Overview
[Context, target public sector agencies/LGUs, and statutory/governance relevance]

## 4. Technology Stack
[Programming languages, frameworks, libraries, and deployment tools used]

## 5. Methodology
[Data joins, feature engineering, scoring formulas, thresholds, and validation approach]

## 6. Insights and Analyses
[Key empirical findings and corresponding actionable Policy Recommendations]

## 7. Setup and Installation Guide
[Step-by-step commands to install dependencies and run the Decision Support Tool locally]

## 8. Data Source(s)
[Complete list and citations of official ICARE 2026 datasets and any supplemental public sources]

## 9. Video Pitch Presentation Link
[Unlisted YouTube URL — max 5:00 runtime]

```

---

## 4. Data Usage, Citation & Integrity Rules

### 4.1 Primary & Supplemental Data Sources

* **Primary Source:** Teams must use the official datasets provided in the **ICARE 2026 Open Data Repository** (`BLGF`, `PSA`, and `BetterGov.PH` suites) as their primary foundation, adhering to the caveats documented in each module's Data Dictionary (`docs/`).
* **Permitted Supplemental Sources:** Teams may enrich their models with external publicly available datasets from:
1. Official Philippine government portals (e.g., PSA OpenSTAT, DBM, COA, BLGF, PhilGEPS, COMELEC)
2. Public APIs
3. Reputable international institutions (e.g., World Bank, ADB, UN agencies)


* **Mandatory Disclosure & Citation:**
* Cite all supplemental sources in both your **`README.md`** and directly on any **data visualization charts** that display them.
* If using external datasets, you **must notify the Organizing Committee** and share the data source link(s) so they can be made accessible to all participants.



### 4.2 Strictly Prohibited Data Practices

* **No Unauthorized Access:** Hacking, intrusive scraping, or bypassing access controls on any government or private website is strictly forbidden.
* **No Sensitive or Illegally Obtained Data:** Do not use personal, confidential, classified, or leaked/illegally sourced data.
* **No Data Fabrication:** Do not fabricate, falsify, or maliciously alter the provided datasets. All insights and tool outputs must be grounded in verifiable data.

---

## 5. Submission Guidelines & Deadlines

* **Final Submission Cutoff:** **December 07, 2026, at 2:00 PM (PHT / UTC+8)** via the official Hackathon Communications Channel.
* **Commit Freeze Policy:** Only the **last commit pushed on or before December 07, 2026, at 2:00 PM (PHT)** will be evaluated. Commits pushed after the deadline are invalid.
* **Video Pitch Hosting:**
* Upload your 5-minute pitch video to **YouTube** set to **Unlisted** (*do not set to Private*, or judges will be unable to view it).
* Paste the Unlisted YouTube link into the **Video Pitch Presentation Link** section of your root `README.md` prior to the `2:00 PM` cutoff.



---

## 6. Open Source Licensing & Promotional Rights

* **Mandatory Open Source License:** Every repository must include a `LICENSE.md` file in the project root specifying an approved open-source license:
* **MIT License** *(Recommended)*
* **BSD License** (2-Clause or 3-Clause)
* **Apache 2.0 License**


* **Promotional Use:** All hackathon submissions may be featured in official promotional materials across ICARE 2026 channels and partner networks.
* **Policy Updates:** Any updates to licensing protocols prior to the hackathon proper will be promptly communicated to all registered teams.

---

## 7. Code of Conduct & Ethical Standards

All projects and participant interactions must uphold rigorous ethical and professional standards:

1. **Privacy & PII Redaction:** Redact any Personally Identifiable Information (PII) in your outputs, tables, and visualizations.
2. **Evidence-Based Reasoning:** Ground all assertions in sound statistical analysis. Frame risk flags, anomaly scores, and index rankings as **exploratory decision-support indicators**, not conclusive proof of wrongdoing.
3. **Prohibited Content:** Submissions must **not** contain:
* Defamatory, libelous, or personally targeted accusations against specific individuals, officials, contractors, schools, or LGUs;
* Incitements to violence or hate speech;
* Unverified claims presented as established fact.


4. **Systemic Focus:** The goal of ICARE 2026 is to build analytical tools for transparency, awareness, and systemic institutional improvement—**not** individual targeting or harassment.
5. **Professional Conduct:** Respectful, professional behavior toward organizers, partners, judges, and fellow participants is mandatory throughout the competition. Harassment or misconduct will result in immediate disqualification.

---

## 8. Judging & Declaration of Winners

* **Evaluation Criteria:** Entries are evaluated separately within the **Professional Track** and **Student Track** by an appointed panel of judges based on:
* **Alignment with Competition Themes** (relevance to public accountability and anti-corruption reform)
* **Quality of Execution** (analytical rigor, code quality, data hygiene, and usability of the Decision Support System)
* **Originality & Creativity** (novel cross-dataset synthesis and problem framing)
* **Policy Actionability** (clarity, feasibility, and institutional grounding of recommendations)


* **Prizes:** The prize pool includes cash awards, sponsor packages, and promotional/development opportunities, with exact tier breakdowns announced prior to the close of submissions.
* **Finality of Decisions:** All decisions of the judging panel and Organizing Committee regarding eligibility, submission validity, scoring, tie-breakers, and winner selection are **final, conclusive, and binding**. Individual scorecards will not be released, and no appeals or re-evaluation requests will be entertained.

---

## 9. Indicative Event Calendar

| Date | Milestone / Event |
| --- | --- |
| **October 09, 2026** | Opening of Hackathon Registration and Mechanics |
| **November 12, 2026** | Closing of Hackathon Registration |
| **November 19, 2026** | Hackathon Orientation |
| **December 06, 2026** | **Hackathon Day 1** |
| **December 07, 2026** | **Hackathon Day 2 — Expected Output Submission Deadline (`2:00 PM PHT`)** |
| **December 09, 2026** | Announcement of Hackathon Finalists *(Finalist Slide Deck due prior to live pitch)* |
| **December 10, 2026** | Live Finalist Pitches, Awarding, and Showcase of Hackathon Winners |

**Dates are indicative and subject to change with prior notice from the Organizing Committee.*