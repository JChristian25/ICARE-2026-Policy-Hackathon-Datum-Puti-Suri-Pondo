import { annualInvestmentPrograms, aipCaveats } from "./lib/annualInvestmentPrograms";

type BriefRow = Record<string, string | number | null>;

const planningCalendar =
  "https://www.dbm.gov.ph/wp-content/uploads/Issuances/2024/Joint-Memorandum-Circular/DILG-DHSUD-NEDA-DBM-DOF-JMC-No-1-s-2024.pdf";
const localGovernmentCode =
  "https://elibrary.judiciary.gov.ph/thebookshelf/showdocs/2/53542";

const milestones = [
  { date: "By June 7", label: "AIP approval" },
  { date: "July 15", label: "Department budget proposals" },
  {
    date: "Before the hearing",
    label: "Proposed disaster fund review for flagged cases",
  },
  { date: "August 15", label: "Budget hearing", hearing: true },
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
  const programFilings = figures.filter(
    (figure) => figure.Component === "70% LDRRMF",
  );

  return (
    <section
      className="surface brief-timeline brief-no-print"
      aria-labelledby="brief-timeline-title"
    >
      <header className="brief-timeline-heading">
        <h2 id="brief-timeline-title" tabIndex={-1}>
          Budget Calendar & AIP Evidence
        </h2>
        <span>FY{year - 1}–FY{year}</span>
      </header>

      <div className="brief-timeline-layout">
        <div className="brief-timeline-evidence">
          <section aria-labelledby="brief-timeline-aip">
            <h3 id="brief-timeline-aip">
              Planned disaster risk reduction activities
            </h3>
            <p className="brief-timeline-note">
              Selected Annual Investment Program (AIP) entries
            </p>
            <ol className="brief-timeline-years" role="list">
              {[year - 1, year].map((fiscalYear) => {
                const yearPrograms = programs.filter(
                  (program) => program.year === fiscalYear,
                );
                return (
                  <li key={fiscalYear}>
                    <h4>FY{fiscalYear}</h4>
                    {yearPrograms.length === 0 ? (
                      <p className="brief-timeline-note">
                        This workspace has no Annual Investment Program (AIP) entries for this LGU and fiscal year. The BLGF filings cover appropriation and reported expenditure. Request the approved AIP and LDRRMF Investment Plan from the LDRRMO.
                      </p>
                    ) : (
                      <div className="brief-timeline-programs">
                        <p className="brief-timeline-note">{aipCaveats}</p>
                        {yearPrograms.map((program) => (
                          <div key={program.source}>
                            <ul className="brief-timeline-activities" role="list">
                              {program.activities.map((activity) => (
                                <li key={activity.reference}>
                                  <div className="brief-timeline-activity-heading">
                                    <strong>{activity.name}</strong>
                                    <span className="brief-timeline-amount">
                                      {pesos.format(activity.plannedPhp)} planned
                                    </span>
                                  </div>
                                  <p className="brief-timeline-note">
                                    <time dateTime={activity.starts}>
                                      {month.format(new Date(activity.starts))}
                                    </time>
                                    {" – "}
                                    <time dateTime={activity.ends}>
                                      {month.format(new Date(activity.ends))}
                                    </time>
                                    {" · "}
                                    {activity.office}
                                  </p>
                                  <p className="brief-timeline-note">
                                    {activity.funding} · AIP ref. {activity.reference}
                                  </p>
                                </li>
                              ))}
                            </ul>
                            <p className="brief-timeline-source">
                              <a href={program.source}>{program.document}</a>
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>

          <section aria-labelledby="brief-timeline-spending">
            <h3 id="brief-timeline-spending">Reported spending · 70% LDRRMF</h3>
            <table
              className="brief-timeline-spending"
              aria-labelledby="brief-timeline-spending"
            >
              <thead>
                <tr>
                  <th scope="col">Fiscal year</th>
                  <th scope="col">Appropriated</th>
                  <th scope="col">Reported spent</th>
                </tr>
              </thead>
              <tbody>
                {programFilings.map((filing) => (
                  <tr key={filing.FY}>
                    <th scope="row">FY{filing.FY}</th>
                    <td>{filing.Appropriated}</td>
                    <td>{filing["Reported spent"]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="brief-timeline-source">
              <a
                href="#brief-fiscal-figures"
                onClick={() => {
                  const heading = document.getElementById("brief-fiscal-figures");
                  const disclosure = heading?.closest("details");
                  if (disclosure) disclosure.open = true;
                  heading?.focus();
                }}
              >
                BLGF filing figures and workbook sources
              </a>
            </p>
          </section>
        </div>

        <section
          className="brief-timeline-calendar"
          aria-labelledby="brief-timeline-calendar"
        >
          <h3 id="brief-timeline-calendar">Pre-budget reference calendar</h3>
          <p className="brief-timeline-note">
            Reference for provinces, cities and municipalities in the year before
            budget implementation. Confirm the LGU’s actual hearing date.
          </p>
          <ol className="brief-timeline-milestones" role="list">
            {milestones.map(({ date, label, hearing }) => (
              <li
                key={date}
                className={hearing ? "brief-timeline-hearing" : undefined}
              >
                <strong>{date}</strong>
                <span>{label}</span>
              </li>
            ))}
          </ol>
          <ul className="brief-timeline-source brief-timeline-calendar-sources" role="list">
            <li>
              <a href={planningCalendar}>JMC No. 1, s. 2024, §8.15 and Annex B</a>
            </li>
            <li>
              <a href={localGovernmentCode}>Local Government Code §§318–319</a>
            </li>
          </ul>
        </section>
      </div>
    </section>
  );
}
