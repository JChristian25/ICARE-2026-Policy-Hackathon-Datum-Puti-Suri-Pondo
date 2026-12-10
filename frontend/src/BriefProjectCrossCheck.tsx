import { MetricStrip } from "./components/ui/MetricStrip";
import { EmptyState } from "./components/ui/StatePanel";
import { UnavailableTag } from "./components/ui/StatusBadge";
import { formatPct, formatPhp } from "./lib/format";
import type { LguProjectCrossCheck } from "./lib/lguProjectCrossCheck";

const date = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "UTC" });
const month = new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric", timeZone: "UTC" });

export function BriefProjectCrossCheck({ project, filing, citation }: {
  project?: LguProjectCrossCheck;
  filing?: Record<string, string | number | null>;
  citation?: string;
}) {
  if (!project) {
    return <EmptyState message="No matched project records are available for this LGU and fiscal year. The pilot covers Molave FY2024. Use Calendar & AIP and Procurement Context for records available for this case." />;
  }

  const { activity, budgetYear, implementation, program } = project;
  return (
    <section className="brief-project-check" aria-labelledby="brief-project-check-title">
      <header className="surface-head">
        <div>
          <h3 id="brief-project-check-title">Project cross-check</h3>
          <p>{program.lgu} · FY{budgetYear} · One matched project</p>
        </div>
      </header>

      <MetricStrip label={`FY${budgetYear} BLGF disaster program filing`} metrics={[
        { label: "70% program appropriation", value: filing?.Appropriated ?? "Unavailable" },
        { label: "Reported spending", value: filing?.["Reported spent"] ?? "Unavailable" },
        { label: "Reported program gap", value: filing?.Gap ?? "Unavailable" },
        { label: "Reported utilization", value: filing?.Utilization ?? "Unavailable" },
      ]} />
      <p className="brief-timeline-note brief-project-context">
        The BLGF filing covers the whole municipal disaster program. The project below uses a realigned continuing appropriation. A transaction in the LGU ledger is needed to link any payment to the fiscal filing.
        {citation && <span className="brief-project-citation">{citation}</span>}
      </p>

      <article className="surface" aria-labelledby="brief-project-name">
        <header className="surface-head">
          <div>
            <h4 id="brief-project-name">{activity.name}</h4>
            <p>{project.site} · AIP {activity.reference}</p>
          </div>
        </header>

        <dl className="brief-project-stages">
          <div>
            <dt>Funding approved</dt>
            <dd><strong>{formatPhp(activity.plannedPhp)}</strong></dd>
            <dd>{project.funding}</dd>
            <dd>Enacted <time dateTime={project.enactedOn}>{date.format(new Date(project.enactedOn))}</time></dd>
            <dd className="brief-timeline-source">
              <a href={program.source}>Supplemental AIP</a>
              <a href={project.ordinance}>Appropriation ordinance</a>
              <a href={project.realignment}>MDRRMC realignment resolution</a>
            </dd>
          </div>
          <div>
            <dt>Procurement</dt>
            <dd><strong>{implementation.procurementMode}</strong></dd>
            <dd>The engineer’s report lists {implementation.contractor} as contractor.</dd>
            <dd><UnavailableTag>Signed contract unavailable</UnavailableTag></dd>
          </div>
          <div>
            <dt>Physical progress</dt>
            <dd><strong>{formatPct(implementation.progressPct, 0)} complete</strong></dd>
            <dd><progress aria-label="Reported physical progress" value={implementation.progressPct} max={100} /></dd>
            <dd>{implementation.status} as of <time dateTime={implementation.asOf}>{month.format(new Date(implementation.asOf))}</time>.</dd>
            <dd>
              Started <time dateTime={implementation.startedOn}>{date.format(new Date(implementation.startedOn))}</time>.
              Reported target <time dateTime={implementation.targetOn}>{date.format(new Date(implementation.targetOn))}</time>.
            </dd>
            <dd className="brief-timeline-source"><a href={implementation.source}>Municipal Engineer report · p. 4, item 22</a></dd>
          </div>
          <div>
            <dt>Amount paid</dt>
            <dd><UnavailableTag>Payment evidence unavailable</UnavailableTag></dd>
            <dd>Request the dated vouchers and ledger entries to confirm any payment.</dd>
          </div>
        </dl>

        <p className="brief-timeline-note">
          The project description, barangay, amount and FY2024 supplemental budget match across the AIP, ordinance and engineering report.
        </p>
        <section className="brief-project-follow-up" aria-labelledby="brief-project-follow-up-title">
          <h4 id="brief-project-follow-up-title">Records to request for the hearing</h4>
          <ul className="brief-evidence-notes">
            {project.hearingRequests.map((request) => <li key={request.id}>{request.text}</li>)}
          </ul>
        </section>
      </article>
    </section>
  );
}
