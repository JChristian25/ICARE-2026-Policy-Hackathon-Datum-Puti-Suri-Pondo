import { ArrowRight } from "lucide-react";
import { PageHeader } from "./components/ui/PageHeader";
import { dataMethodsHref } from "./lib/router";
import "./about.css";

const creators = [
  "John Christian D. Linaban",
  "Ralph Vincent I. Reyes",
  "Nico B. Cortesiano",
  "Mae Jasmine T. Masagca",
];

export default function About() {
  return (
    <>
      <PageHeader title="About TATAG-PONDO" />

      <div className="surface about-details">
        <section className="about-purpose" aria-labelledby="about-purpose-title">
          <h2 id="about-purpose-title">How TATAG-PONDO works</h2>
          <ol className="about-workflow-list">
            <li><strong>01 Screen</strong> — Flag local disaster funds and flood-control contracts using statutory cutoffs.</li>
            <li><strong>02 Verify</strong> — Trace every flagship figure directly to original BLGF, DPWH, DBM, or GAA filings.</li>
            <li><strong>03 Prepare packets</strong> — Turn findings into printable hearing agendas and official document requests.</li>
          </ol>

          <h2 className="about-subheading">Project purpose</h2>
          <p>
            TATAG-PONDO helps Philippine local officials and oversight teams review
            reported disaster fund spending, trace figures to public records, and
            prepare questions for hearings.
          </p>
          <a className="about-methods-link" href={dataMethodsHref()}>
            Explore Data &amp; Methods <ArrowRight size={16} aria-hidden="true" />
          </a>
        </section>

        <section className="about-team" aria-labelledby="about-team-title">
          <h2 id="about-team-title">Team Datum Puti</h2>
          <p className="about-credit">ICARE 2026 Policy Hackathon · Student Track</p>
          <p className="about-credit">Polytechnic University of the Philippines, Quezon City Campus</p>
          <ul className="about-creators" role="list" aria-label="Creators">
            {creators.map((name) => <li key={name}>{name}</li>)}
          </ul>
          <p className="about-adviser">
            <span>Faculty adviser</span>
            <strong>Royette H. Vergara</strong>
          </p>
        </section>
      </div>
    </>
  );
}
