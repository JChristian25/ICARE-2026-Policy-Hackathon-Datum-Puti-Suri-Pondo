import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ArrowDownRight, ExternalLink, FileText, GitBranch } from "lucide-react";
import { nationalBudgetCaseHref } from "../lib/router";
import { amount, MoneyList, type Amount } from "./BudgetDestinations";
import { formatAmount, type ReplaySnapshot } from "./comparisons";

export type TopProgram = {
  key: string;
  agency_code: string | null;
  office: string | null;
  program_code: string | null;
  title: string;
  centavos: number;
};

export type YearRecord = {
  fiscal_year: number;
  appropriation_centavos: number;
  new_appropriation_centavos: number | null;
  automatic_appropriation_centavos: number | null;
  appropriation_url: string;
  separate_funds: boolean;
  actual_expenditure: { total_centavos: number; categories: Amount[]; source_url: string } | null;
  top_programs: TopProgram[];
  program_count: number;
};

export type ProjectEvent = {
  id: string;
  case_id: string;
  project: string;
  label: string;
  date: string;
  fiscal_year: number;
  amount_centavos: number | null;
  instrument: string | null;
  source_url: string | null;
};

function sharePercent(part: number, total: number) {
  if (total <= 0) return "0.0%";
  return `${((100 * part) / total).toFixed(1)}%`;
}

function shareRatio(part: number, total: number) {
  if (total <= 0) return 0;
  return Math.max(0.02, Math.min(1, part / total));
}

function ConnectorPaths({ count }: { count: number }) {
  if (count <= 0) return null;
  const height = Math.max(120, count * 64);
  const startY = height / 2;
  return (
    <svg className="branch-connectors" viewBox={`0 0 80 ${height}`} preserveAspectRatio="none" aria-hidden="true">
      {Array.from({ length: count }, (_, idx) => {
        const endY = ((idx + 0.5) / count) * height;
        return (
          <path
            key={idx}
            className="branch-connector-path"
            d={`M 2 ${startY} C 36 ${startY}, 44 ${endY}, 78 ${endY}`}
          />
        );
      })}
    </svg>
  );
}

export function AgencyBranchTree({
  stopKey,
  year,
  release,
  project,
  fy2026Year,
  recipientDepartmentCode,
  onPickProgram,
}: {
  stopKey: string;
  year?: YearRecord;
  release?: ReplaySnapshot;
  project?: ProjectEvent;
  fy2026Year?: YearRecord;
  recipientDepartmentCode: string;
  onPickProgram: (programKey: string, fiscalYear: number) => void;
}) {
  const treeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = treeRef.current;
    if (!container) return;
    const motion = gsap.matchMedia();
    motion.add("(prefers-reduced-motion: no-preference)", () => {
      const paths = container.querySelectorAll<SVGPathElement>(".branch-connector-path");
      paths.forEach((path) => {
        const length = path.getTotalLength();
        gsap.set(path, { strokeDasharray: length, strokeDashoffset: length });
        gsap.to(path, { strokeDashoffset: 0, duration: 0.42, ease: "power2.out", clearProps: "strokeDasharray,strokeDashoffset" });
      });
      const cards = container.querySelectorAll<HTMLElement>(".branch-node-card");
      if (cards.length) {
        gsap.from(cards, { opacity: 0, y: 10, stagger: 0.045, duration: 0.28, ease: "power2.out", clearProps: "opacity,transform" });
      }
      const fills = container.querySelectorAll<HTMLElement>(".branch-bar-fill");
      if (fills.length) {
        gsap.from(fills, { scaleX: 0, transformOrigin: "left center", stagger: 0.04, duration: 0.36, ease: "power2.out", clearProps: "transform" });
      }
    });
    return () => motion.revert();
  }, [stopKey]);

  if (release) {
    const released = release.amount ?? 0;
    const adjusted = release.denominator;
    const balance = Math.max(0, adjusted - released);
    const previewPrograms = fy2026Year?.top_programs.slice(0, 3) ?? [];
    const branchCount = 2 + (previewPrograms.length > 0 ? 1 : 0);

    return (
      <div ref={treeRef} className="branch-tree" data-stop-kind="release">
        <div className="branch-root-card branch-node-card">
          <span className="branch-chip">DBM Release Cutoff · {release.label}</span>
          <h5>Adjusted FY2026 New GAA Program</h5>
          <p className="destination-total">{formatAmount(adjusted)}</p>
          <p className="muted">
            Tracks cumulative allotment releases against the adjusted FY2026 agency program (New GAA).
          </p>
          <a href={release.source.url} target="_blank" rel="noreferrer" className="branch-source-link">
            {release.source.label} <ExternalLink size={14} aria-hidden="true" />
          </a>
        </div>

        <ConnectorPaths count={branchCount} />

        <div className="branch-children">
          <div className="branch-node-card branch-node-accent">
            <div className="branch-node-head">
              <strong>Cumulative allotment released</strong>
              <span>{sharePercent(released, adjusted)}</span>
            </div>
            <p className="branch-node-amount">{formatAmount(released)}</p>
            <div className="branch-bar-track" aria-hidden="true">
              <span className="branch-bar-fill" style={{ width: `${shareRatio(released, adjusted) * 100}%` }} />
            </div>
          </div>

          <div className="branch-node-card">
            <div className="branch-node-head">
              <strong>Unreleased program balance</strong>
              <span>{sharePercent(balance, adjusted)}</span>
            </div>
            <p className="branch-node-amount">{formatAmount(balance)}</p>
            <div className="branch-bar-track" aria-hidden="true">
              <span className="branch-bar-fill branch-bar-muted" style={{ width: `${shareRatio(balance, adjusted) * 100}%` }} />
            </div>
          </div>

          {previewPrograms.length > 0 && (
            <div className="branch-node-card">
              <div className="branch-node-head">
                <strong>Largest FY2026 enacted programs</strong>
                <span>{fy2026Year?.program_count} lines</span>
              </div>
              <ul className="branch-mini-list">
                {previewPrograms.map((prog) => (
                  <li key={prog.key}>
                    <button type="button" onClick={() => onPickProgram(prog.key, 2026)}>
                      <span>{prog.title}</span>
                      <strong>{amount(prog.centavos)}</strong>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (project) {
    return (
      <div ref={treeRef} className="branch-tree" data-stop-kind="project">
        <div className="branch-root-card branch-node-card">
          <span className="branch-chip">Documented Milestone · FY{project.fiscal_year}</span>
          <h5>{project.label}</h5>
          <p className="destination-total">{amount(project.amount_centavos)}</p>
          {project.instrument && <p className="muted">Instrument: {project.instrument}</p>}
        </div>

        <ConnectorPaths count={1} />

        <div className="branch-children">
          <div className="branch-node-card branch-node-accent">
            <div className="branch-node-head">
              <strong>{project.project}</strong>
              <span>{project.date}</span>
            </div>
            <p className="muted">
              Verified project-specific record from National Budget Oversight.
            </p>
            <div className="replay-links">
              {project.source_url && (
                <a href={project.source_url} target="_blank" rel="noreferrer">
                  <FileText size={14} aria-hidden="true" /> Source document
                </a>
              )}
              <a href={nationalBudgetCaseHref(project.case_id)}>
                Open project evidence <ArrowDownRight size={14} aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!year) return null;

  const topPrograms = year.top_programs ?? [];
  const topSum = topPrograms.reduce((acc, row) => acc + row.centavos, 0);
  const remainder = Math.max(0, year.appropriation_centavos - topSum);
  const remainingCount = Math.max(0, year.program_count - topPrograms.length);
  const branchCount = topPrograms.length + (remainingCount > 0 && remainder > 0 ? 1 : 0);
  const isOngoingYear = year.fiscal_year >= 2026;
  const executionRatio = year.actual_expenditure && year.appropriation_centavos > 0
    ? ((100 * year.actual_expenditure.total_centavos) / year.appropriation_centavos).toFixed(1)
    : null;

  return (
    <div ref={treeRef} className="branch-tree" data-stop-kind="year">
      <div className="branch-root-column">
        <div className="branch-root-card branch-node-card">
          <span className="branch-chip">
            <GitBranch size={13} aria-hidden="true" /> FY{year.fiscal_year} Enacted GAA
          </span>
          <h5>Total Enacted Appropriations</h5>
          <p className="destination-total">{amount(year.appropriation_centavos)}</p>
          {year.separate_funds && year.new_appropriation_centavos !== null && year.automatic_appropriation_centavos !== null && (
            <dl className="branch-fund-split">
              <div>
                <dt>New GAA appropriations (101)</dt>
                <dd>{amount(year.new_appropriation_centavos)}</dd>
              </div>
              <div>
                <dt>Automatic / RLIP (104)</dt>
                <dd>{amount(year.automatic_appropriation_centavos)}</dd>
              </div>
            </dl>
          )}
          <a href={year.appropriation_url} target="_blank" rel="noreferrer" className="branch-source-link">
            FY{year.fiscal_year} GAA source <ExternalLink size={14} aria-hidden="true" />
          </a>
        </div>

        <div className="branch-root-card branch-node-card">
          <span className="branch-chip">DBM BESF Table B.9</span>
          <h5>Reported Actual Expenditure</h5>
          {year.actual_expenditure ? (
            <>
              <p className="destination-total">{amount(year.actual_expenditure.total_centavos)}</p>
              {executionRatio && (
                <p className="muted">
                  {executionRatio}% of enacted GAA (includes continuing/released obligations).
                </p>
              )}
              {recipientDepartmentCode === "35" && (
                <p className="muted">National government support recorded under BSGC.</p>
              )}
              <a href={year.actual_expenditure.source_url} target="_blank" rel="noreferrer" className="branch-source-link">
                DBM BESF Table B.9 · Actual <ExternalLink size={14} aria-hidden="true" />
              </a>
              <details className="branch-disclosure">
                <summary>Actual expenditure by expense class</summary>
                <MoneyList name="Reported actual expenditure by expense class" rows={year.actual_expenditure.categories} />
              </details>
            </>
          ) : isOngoingYear ? (
            <>
              <p className="branch-ongoing-status">Ongoing fiscal year</p>
              <p className="muted">
                FY{year.fiscal_year} actual expenditure is published after year-end in the next DBM BESF. Use the Jan–Oct 2026 release stops above for in-year allotment releases.
              </p>
            </>
          ) : (
            <>
              <p className="branch-ongoing-status">Unavailable in BESF Table B.9</p>
              <p className="muted">No reconciled Table B.9 actual row matched this recipient for FY{year.fiscal_year}.</p>
            </>
          )}
        </div>
      </div>

      <ConnectorPaths count={Math.max(1, branchCount)} />

      <div className="branch-children">
        <div className="branch-children-header">
          <strong>Program branches · FY{year.fiscal_year}</strong>
          <span className="muted">Click any program to inspect expenditure objects &amp; regions below</span>
        </div>
        {topPrograms.map((program) => (
          <button
            key={program.key}
            type="button"
            className="branch-node-card branch-program-btn"
            onClick={() => onPickProgram(program.key, year.fiscal_year)}
          >
            <div className="branch-node-head">
              <strong>{program.title}</strong>
              <span>{sharePercent(program.centavos, year.appropriation_centavos)}</span>
            </div>
            <div className="branch-node-meta">
              <small>{program.office}{program.program_code ? ` · ${program.program_code}` : ""}</small>
              <span className="branch-node-amount-inline">{amount(program.centavos)}</span>
            </div>
            <div className="branch-bar-track" aria-hidden="true">
              <span className="branch-bar-fill" style={{ width: `${shareRatio(program.centavos, year.appropriation_centavos) * 100}%` }} />
            </div>
          </button>
        ))}
        {remainingCount > 0 && remainder > 0 && (
          <div className="branch-node-card branch-node-remainder">
            <div className="branch-node-head">
              <strong>Other {remainingCount.toLocaleString("en-PH")} GAA programs</strong>
              <span>{sharePercent(remainder, year.appropriation_centavos)}</span>
            </div>
            <p className="branch-node-amount">{amount(remainder)}</p>
            <div className="branch-bar-track" aria-hidden="true">
              <span className="branch-bar-fill branch-bar-muted" style={{ width: `${shareRatio(remainder, year.appropriation_centavos) * 100}%` }} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
