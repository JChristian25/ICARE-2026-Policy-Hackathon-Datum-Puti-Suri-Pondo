import { useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { LineChart } from "@mui/x-charts/LineChart";
import {
  ArrowRight, ArrowUpRight, BarChart3, BookOpen, CalendarDays, ChevronDown,
  CircleHelp, Files, Landmark, Layers3, MapPinned, Newspaper, ReceiptText, Waves,
} from "lucide-react";
import { Button } from "./components/ui/button";
import { MetricStrip } from "./components/ui/MetricStrip";
import { PageHeader } from "./components/ui/PageHeader";
import { SegmentedControl } from "./components/ui/SegmentedControl";
import { ErrorState, LoadingState } from "./components/ui/StatePanel";
import { fetchJson, queryKeys } from "./lib/api";
import { formatInt, formatPct, formatPhp } from "./lib/format";
import {
  budgetCycleSource, budgetGlossary, budgetNews, budgetPhases, nationalBudgetUpdate,
} from "./lib/publicBudgetUpdates";
import { caseHref, exploreHref, navigate, useLocationState } from "./lib/router";
import type { ExploreRow } from "./lib/types";
import "./public-dashboard.css";

type TrendPoint = { year: number; meets: number; assessable: number };
type Region = { region: string; meets: number; assessable: number; share: number | null };
type PublicReport = {
  years: number[];
  baseline: number;
  assessable: number;
  unable: number;
  gap: number;
  trend: TrendPoint[];
  regions: Region[];
  top_cases_by_basis?: { gap_php?: Pick<ExploreRow, "case_id" | "LGU NAME" | "Program gap (PHP)">[] };
};

const reviewYears = [2019, 2020, 2021, 2022, 2023, 2024, 2025];
const fullDate = new Intl.DateTimeFormat("fil-PH", { dateStyle: "medium", timeZone: "Asia/Manila" });
const compactNumber = new Intl.NumberFormat("fil-PH", { notation: "compact", compactDisplay: "long", maximumFractionDigits: 2 });
const budgetAmount = (value: number) => `₱${compactNumber.format(value)}`;
const period = (year: number) => `FY ${year - 1}–${year}`;
const percentage = (count: number, total: number) => total > 0 ? 100 * count / total : null;
const glossaryIcons = [ReceiptText, Landmark, Files, CircleHelp];
const axisLabelStyle = { fill: "var(--ink-secondary)", fontSize: 11 };

function DateLabel({ date }: { date: string }) {
  return <time dateTime={date}>{fullDate.format(new Date(date + "T00:00:00+08:00"))}</time>;
}

function TextLink({ href, children, external = false }: { href: string; children: ReactNode; external?: boolean }) {
  const Icon = external ? ArrowUpRight : ArrowRight;
  return <a className="public-text-link" href={href}>{children}<Icon size={15} aria-hidden="true" /></a>;
}

function BudgetCycle() {
  const update = nationalBudgetUpdate;
  return (
    <section className="surface" aria-labelledby="public-cycle-title">
      <header className="surface-head public-card-head">
        <CalendarDays size={17} aria-hidden="true" />
        <div>
          <h2 id="public-cycle-title">Nasaan na ang pambansang badyet?</h2>
          <p>FY {update.year} · Huling beripikasyon <DateLabel date={update.checkedOn} /></p>
        </div>
      </header>
      <div className="public-proposal">
        <span>Panukalang badyet</span>
        <a href={update.proposal.url} aria-label={`${update.proposal.amount} na panukala, mula sa DBM`}>
          {update.proposal.amount} <ArrowUpRight size={14} aria-hidden="true" />
        </a>
      </div>
      <ol className="public-phases" role="list">
        {budgetPhases.map((phase, index) => (
          <li key={phase.id} aria-current={phase.id === update.phase ? "step" : undefined}>
            <span className="public-phase-number" aria-hidden="true">{index + 1}</span>
            <div>
              <strong>{phase.label}</strong>
              {phase.id === update.phase && <span className="badge badge-info public-phase-current">Dito na</span>}
              <p>{phase.detail}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="public-next">
        <p>{update.next}</p>
        <TextLink href={update.url} external>Basahin ang ulat sa iskedyul</TextLink>
      </div>
    </section>
  );
}

function TrendCard({ report, loading }: { report: PublicReport | undefined; loading: boolean }) {
  const [mode, setMode] = useState<"count" | "share">("count");
  const showShare = mode === "share";
  const trend = report?.trend ?? [];
  const lead = report?.top_cases_by_basis?.gap_php?.[0];
  const leadGap = lead?.["Program gap (PHP)"];
  return (
    <section className="surface public-trend" aria-labelledby="public-trend-title">
      <header className="surface-head public-trend-head">
        <div className="public-card-head">
          <BarChart3 size={17} aria-hidden="true" />
          <div>
            <h2 id="public-trend-title">Mababang paggastos sa magkasunod na taon</h2>
            <p>Mga lokal na pamahalaang gumastos ng mas mababa sa kalahati ng inilaan sa bawat taon ng pares.</p>
          </div>
        </div>
        {trend.length > 0 && (
          <SegmentedControl activeKey={mode} role="group" aria-label="Sukat ng graph">
            <button type="button" aria-pressed={!showShare} onClick={() => setMode("count")}>Bilang</button>
            <button type="button" aria-pressed={showShare} onClick={() => setMode("share")}>Porsiyento</button>
          </SegmentedControl>
        )}
      </header>

      {trend.length > 0 ? (
        <>
          <div className="public-chart">
            <LineChart
              height={215}
              hideLegend
              skipAnimation
              title={showShare ? "Porsiyento ng mga lokal na pamahalaang may mababang paggastos" : "Bilang ng mga lokal na pamahalaang may mababang paggastos"}
              desc="Ang taon sa ibaba ay ang pangalawang taon ng bawat pares. May talahanayan sa ilalim ng graph."
              xAxis={[{
                scaleType: "point", data: trend.map((point) => point.year),
                valueFormatter: (year, context) => context.location === "tick" ? String(year) : period(year),
                tickLabelStyle: axisLabelStyle,
              }]}
              yAxis={[{ min: 0, width: 41, tickNumber: 5, tickLabelStyle: axisLabelStyle, valueFormatter: (value: number) => showShare ? `${value}%` : formatInt(value) }]}
              series={[{
                label: showShare ? "Bahagi ng nasuri" : "Mga kasong susuriin",
                data: trend.map((point) => showShare ? percentage(point.meets, point.assessable) : point.meets),
                valueFormatter: (value) => showShare ? formatPct(value, 1, "Walang datos") : formatInt(value, "Walang datos"),
                color: "var(--accent)", area: true, curve: "linear", showMark: true,
              }]}
              grid={{ horizontal: true }}
              margin={{ top: 12, right: 19, bottom: 4, left: 0 }}
            >
              <defs>
                <linearGradient id="public-trend-fill" x2="0" y2="1" gradientUnits="objectBoundingBox">
                  <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.14" />
                  <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.015" />
                </linearGradient>
              </defs>
            </LineChart>
          </div>
          <div className="public-chart-foot">
            <small>Huling taon ng pares ang nasa graph. Nag-iiba ang dami ng ulat kada taon. Pauna ang 2025.</small>
            <details className="public-chart-data">
              <summary>Datos ng graph <ChevronDown size={14} aria-hidden="true" /></summary>
              <table>
                <caption className="sr-only">Mga lokal na pamahalaang may mababang paggastos</caption>
                <thead><tr><th scope="col">Saklaw</th><th scope="col">Kaso</th><th scope="col">Nasuri</th><th scope="col">Bahagi</th></tr></thead>
                <tbody>
                  {trend.map((point) => (
                    <tr key={point.year}>
                      <th scope="row">{period(point.year)}</th>
                      <td>{formatInt(point.meets)}</td>
                      <td>{formatInt(point.assessable)}</td>
                      <td>{formatPct(percentage(point.meets, point.assessable), 1, "—")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </div>
        </>
      ) : (
        <p className="public-chart-empty">{loading ? "Kinukuha ang datos ng graph…" : "Walang datos na maipapakita sa graph."}</p>
      )}

      {lead && leadGap != null && (
        <div className="public-finding">
          <Layers3 size={17} aria-hidden="true" />
          <div>
            <strong>Kapansin-pansin sa napiling panahon</strong>
            <p><a href={caseHref(lead.case_id)}>{lead["LGU NAME"]}</a> ang may pinakamalaking agwat ng inilaan at naiulat na gastos sa mga kasong minarkahan, <span title={formatPhp(leadGap)}>{budgetAmount(leadGap)}</span>.</p>
          </div>
        </div>
      )}
    </section>
  );
}

function RegionCard({ report, year }: { report: PublicReport | undefined; year: number }) {
  const regions = (report?.regions ?? []).filter((region) => region.share !== null && region.meets > 0).slice(0, 5);
  return (
    <section className="surface" aria-labelledby="public-regions-title">
      <header className="surface-head public-card-head">
        <MapPinned size={17} aria-hidden="true" />
        <div>
          <h2 id="public-regions-title">Saan mas madalas makita?</h2>
          <p>Mga rehiyong may pinakamataas na porsiyento ng minarkahang kaso sa {period(year)}.</p>
        </div>
      </header>
      {regions.length ? (
        <ol className="public-region-list" role="list">
          {regions.map((region) => (
            <li key={region.region}>
              <a href={exploreHref({ year, region: region.region, result: "Meets review rule" })}>
                <span>{region.region} <ArrowUpRight size={13} aria-hidden="true" /></span>
                <small>{formatInt(region.meets)} sa {formatInt(region.assessable)}</small>
                <span className="region-track" aria-hidden="true"><span style={{ width: `${region.share}%` }} /></span>
                <strong>{formatPct(region.share)}</strong>
              </a>
            </li>
          ))}
        </ol>
      ) : <p className="public-missing">{report ? "Walang rehiyong may minarkahang kaso sa panahong ito." : "Lalabas ang mga rehiyon kapag nakuha ang mga ulat."}</p>}
      <TextLink href={exploreHref({ year, result: "Meets review rule" })}>Tingnan ang lahat ng kaso</TextLink>
    </section>
  );
}

function BudgetNews() {
  return (
    <section id="balita" className="surface public-news" aria-labelledby="public-news-title">
      <header className="surface-head public-card-head">
        <Newspaper size={17} aria-hidden="true" />
        <div>
          <h2 id="public-news-title">Mga piniling balita</h2>
          <p>FY {nationalBudgetUpdate.year} · Sinuri noong <DateLabel date={nationalBudgetUpdate.checkedOn} /></p>
        </div>
      </header>
      <ul role="list">
        {budgetNews.map((story) => (
          <li key={story.url}>
            <article>
              <p className="public-news-meta"><DateLabel date={story.date} /> <span aria-hidden="true">·</span> <span lang="en">{story.source}</span></p>
              <h3><TextLink href={story.url} external>{story.title}</TextLink></h3>
              <p>{story.summary}</p>
            </article>
          </li>
        ))}
      </ul>
    </section>
  );
}

function BudgetGuide() {
  return (
    <section id="gabay" className="surface" aria-labelledby="public-guide-title">
      <header className="surface-head public-card-head">
        <BookOpen size={17} aria-hidden="true" />
        <div>
          <h2 id="public-guide-title">Gabay sa pagbasa ng badyet</h2>
          <p>Ano ang ibig sabihin ng mga termino at anong dokumento ang puwedeng tingnan?</p>
        </div>
      </header>
      <div className="public-guide-grid">
        {budgetGlossary.map((item, index) => {
          const Icon = glossaryIcons[index];
          return (
            <details className="public-guide-item" key={item.title}>
              <summary>
                <Icon size={19} aria-hidden="true" />
                <span>{item.title}</span>
                <ChevronDown size={16} aria-hidden="true" />
              </summary>
              <div>
                <p>{item.summary}</p>
                <p>{item.evidence}</p>
                <TextLink href={item.source.url} external={item.source.url.startsWith("https:")}>{item.source.label}</TextLink>
                {item.related && <TextLink href={item.related.url}>{item.related.label}</TextLink>}
              </div>
            </details>
          );
        })}
      </div>
    </section>
  );
}

export default function PublicDashboard() {
  const { search } = useLocationState();
  const requestedYear = Number(new URLSearchParams(search).get("year"));
  const year = reviewYears.includes(requestedYear) ? requestedYear : 2024;
  const report = useQuery({
    queryKey: queryKeys.overview(year, 50),
    queryFn: ({ signal }) => fetchJson<PublicReport>(`/api/overview?year=${year}&threshold=50`, signal),
  });
  const data = report.data;
  const share = data ? percentage(data.baseline, data.assessable) : null;

  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);

  return (
    <div className="public-dashboard" lang="fil">
      <PageHeader
        title="Badyet para sa Bayan"
        subtitle="Alamin kung paano ginastos ang lokal na pondo sa sakuna at sundan ang usad ng pambansang badyet."
        actions={<Button asChild variant="outline"><a href="#gabay"><BookOpen aria-hidden="true" /> Gabay sa badyet</a></Button>}
      />

      <a className="surface public-latest" href="#balita">
        <Newspaper size={17} aria-hidden="true" />
        <span>
          <small>Sa balita · <DateLabel date={budgetNews[0].date} /></small>
          <strong>{budgetNews[0].title}</strong>
        </span>
        <ArrowRight size={16} aria-hidden="true" />
      </a>

      <section id="pondo" aria-labelledby="public-local-title">
        <header className="surface-head public-section-heading">
          <div className="public-card-head"><Waves size={17} aria-hidden="true" /><h2 id="public-local-title">Lokal na pondo sa sakuna</h2></div>
          <label className="field public-period">
            Saklaw ng ulat
            <select value={year} onChange={(event) => navigate(`/?year=${event.target.value}`)}>
              {(data?.years ?? reviewYears).map((value) => (
                <option key={value} value={value}>{period(value)}{value === 2025 ? " (pauna)" : ""}</option>
              ))}
            </select>
          </label>
        </header>

        {data && (
          <MetricStrip label={"Mga ulat sa paggastos · " + period(year)} metrics={[
            { label: "Paulit-ulit na mababang paggastos", value: formatInt(data.baseline), detail: share == null ? "Mga kasong susuriin" : `${formatPct(share)} ng mga lokal na pamahalaang nasuri` },
            { label: "Agwat sa naiulat na paggastos", value: <span title={formatPhp(data.gap)}>{budgetAmount(data.gap)}</span>, detail: "Inilaan bawas nagastos sa mga kasong ito" },
            { label: "Lokal na pamahalaang nasuri", value: formatInt(data.assessable), detail: `${formatInt(data.unable)} pa ang kulang o may problema sa ulat` },
          ]} />
        )}
        {report.isPending && <LoadingState label="Kinukuha ang mga ulat sa paggastos…" />}
        {report.isError && (
          <ErrorState message="May problema sa pagkuha ng mga ulat sa paggastos." extra={
            <Button variant="outline" onClick={() => void report.refetch()} disabled={report.isFetching}>Subukan ulit</Button>
          } />
        )}
      </section>

      <div className="public-panels">
        <TrendCard report={data} loading={report.isPending} />
        <BudgetCycle />
        <RegionCard report={data} year={year} />
        <BudgetNews />
      </div>

      <BudgetGuide />

      <nav className="public-sources" aria-label="Mga sanggunian">
        <TextLink href="/data-methods?tab=filings">Mga ulat mula sa BLGF</TextLink>
        <TextLink href={budgetCycleSource} external>Budget cycle ayon sa DBM</TextLink>
      </nav>
    </div>
  );
}
