# TATAG-PONDO PDSS engineering handbook

TATAG-PONDO (Targeted Accountability, Transparency, and Administrative Governance for Local Disaster Funds) is a policy decision support system for reviewing reported Philippine local disaster-fund use, screening national flood-control contracts, and checking the evidence behind FY2026 National Tax Allotments. It helps reviewers identify cases, trace source records, and prepare hearing questions and document requests. [Application title](../../frontend/index.html)

This handbook describes the working tree based on `605ad08`, including in-progress application changes visible during the audit. The architecture decision records (ADRs) reconstruct implemented choices from code and project guidance. They record the evidence and tradeoffs visible today.

| Document | Use it to find |
| --- | --- |
| [Architecture and technology stack](architecture.md) | Runtime components, API contracts, state ownership, and deployment boundaries |
| [Data engineering and lineage](data-pipeline.md) | Inputs, outputs, identity joins, validation, and refresh procedures |
| [Screening methodology](methodology.md) | Formulas, eligibility, denominators, and interpretation limits |
| [Reviewer workflows](flows.md) | Local and national review, fiscal reconciliation, and evidence exports |
| [Architecture decision records](decisions.md) | Six implemented decisions, their rationale, and their consequences |
| [Audit findings and verification](audit.md) | Current findings, supporting evidence, and verification limits |

See the [project README](../../README.md) for the project and submission overview, the [original scope](../../specs/disaster-fund-review/spec.md) for acceptance intent, and the [prior pipeline audit](../../analysis/pipeline_audit.md) for historical defects and their fixtures.
