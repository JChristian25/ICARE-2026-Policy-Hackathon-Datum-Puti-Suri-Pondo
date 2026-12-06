import { annualInvestmentPrograms } from "./lib/annualInvestmentPrograms";

type BriefRow = Record<string, string | number | null>;

const planningCalendar =
  "https://www.dbm.gov.ph/wp-content/uploads/Issuances/2024/Joint-Memorandum-Circular/DILG-DHSUD-NEDA-DBM-DOF-JMC-No-1-s-2024.pdf";
const localGovernmentCode =
  "https://elibrary.judiciary.gov.ph/thebookshelf/showdocs/2/53542";

const milestones = [
  { date: "By June 7", label: "AIP approval" },
  { date: "July 15", label: "Department budget proposals" },
  { date: "Before the budget hearing", label: "Proposed disaster fund review for flagged cases" },
  { date: "August 15", label: "Budget hearing" },
  { date: "By October 16", label: "Executive budget due to the Sanggunian" },
  { date: "By December 31", label: "Annual budget enactment" },
];

const pesos = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  maximumFractionDigits: 2,
});
const month = new Intl.DateTimeFormat("en-PH", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function BriefTimeline({
  row,
  year,
  figures,
}: {
  row: BriefRow;
  year: number;
  figures: BriefRow[];
}) {
  const programs = annualInvestmentPrograms.filter(
    (program) =>
      program.region === row.REGION &&
      program.province === row.PROVINCE &&
      program.lgu === row["LGU NAME"] &&
      program.type === row["LGU TYPE"],
  );
  const programFilings = figures.filter((figure) => figure.Component === "70% LDRRMF");

  return (
    <section className="surface brief-timeline brief-no-print" aria-labelledby="brief-timeline-title">
      <h2 id="brief-timeline-title">Budget and activity timeline</h2>
      <h3>Pre-budget milestones</h3>
      <p className="muted">
        Reference calendar for provinces, cities and municipalities, in the year
        before budget implementation. Confirm the LGU’s actual hearing date.
      </p>
      <ol className="brief-timeline-list">
        {milestones.map(({ date, label }) => (
          <li key={date}>
            <span>{date}</span>
            <strong>{label}</strong>
          </li>
        ))}
      </ol>
      <p className="brief-sources">
        <a href={planningCalendar}>Joint Memorandum Circular No. 1, s. 2024, §8.15 and Annex B</a>
        {" · "}
        <a href={localGovernmentCode}>Local Government Code §§318–319</a>
      </p>

      <h3>Planned disaster risk reduction activities</h3>
      <p className="muted">
        Selected Annual Investment Program (AIP) entries show planned amounts and schedules.
      </p>
      <ol className="brief-timeline-list">
        {[year - 1, year].map((fiscalYear) => {
          const yearPrograms = programs.filter((program) => program.year === fiscalYear);
          return (
            <li key={fiscalYear}>
              <strong>FY{fiscalYear}</strong>
              {yearPrograms.length === 0 ? (
                <span className="muted">No verified AIP entries for this LGU and year.</span>
              ) : (
                yearPrograms.map((program) => (
                  <div key={program.source}>
                    <ul className="brief-timeline-activities">
                      {program.activities.map((activity) => (
                        <li key={activity.reference}>
                          <p>
                            <time dateTime={activity.starts}>{month.format(new Date(activity.starts))}</time>
                            {" – "}
                            <time dateTime={activity.ends}>{month.format(new Date(activity.ends))}</time>
                          </p>
                          <strong>{activity.name}</strong>
                          <p>{pesos.format(activity.plannedPhp)} planned · {activity.office}</p>
                          <p className="muted">{activity.funding} · AIP ref. {activity.reference}</p>
                        </li>
                      ))}
                    </ul>
                    <p className="brief-sources"><a href={program.source}>{program.document}</a></p>
                  </div>
                ))
              )}
            </li>
          );
        })}
      </ol>

      <h3>Reported program spending</h3>
      <ol className="brief-timeline-list">
        {programFilings.map((filing) => (
          <li key={filing.FY}>
            <strong>FY{filing.FY}</strong>
            <span>{filing.Appropriated} appropriated · {filing["Reported spent"]} reported spent</span>
          </li>
        ))}
      </ol>
      <p className="brief-sources"><a href="#brief-fiscal-figures">BLGF filing figures and workbook sources</a></p>
    </section>
  );
}
