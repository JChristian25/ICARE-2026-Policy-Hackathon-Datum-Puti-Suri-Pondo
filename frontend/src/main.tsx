import { lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { FileQuestion } from "lucide-react";
import { AppShell } from "./components/AppShell";
import { Preloader } from "./components/Preloader";
import { Button } from "./components/ui/button";
import { LoadingState } from "./components/ui/StatePanel";
import { TooltipProvider } from "./components/ui/Tooltip";
import { queryClient } from "./lib/api";
import { startDatasetPreload } from "./lib/preload";
import { installLinkInterceptor, isFloodReview, useLocationState } from "./lib/router";
import "./tokens.css";
import "./styles.css";
import "./apple-polish.css";

const PublicDashboard = lazy(() => import("./PublicDashboard"));
const Overview = lazy(() => import("./Overview"));
const PriorityExplorer = lazy(() => import("./PriorityExplorer"));
const CompareWorkspace = lazy(() => import("./CompareWorkspace"));
const Brief = lazy(() => import("./Brief"));
const FloodContracts = lazy(() => import("./FloodContracts"));
const PublicInfrastructure = lazy(() => import("./PublicInfrastructure"));
const FloodDossier = lazy(() => import("./FloodDossier"));
const NationalBudget = lazy(() => import("./NationalBudget"));
const NationalBudgetCase = lazy(() => import("./NationalBudgetCase"));
const HearingAgenda = lazy(() => import("./HearingAgenda"));
const EarlyWarnings = lazy(() => import("./EarlyWarnings"));
const ProcurementAgenda = lazy(() => import("./ProcurementAgenda"));
const BudgetFlow = lazy(() => import("./BudgetFlow"));
const Simulator = lazy(() => import("./Simulator"));
const DataMethods = lazy(() => import("./DataMethods"));
const About = lazy(() => import("./About"));
const Sources = lazy(() =>
  import("./Sources").then((m) => ({ default: m.Sources })),
);
const Coverage = lazy(() =>
  import("./Sources").then((m) => ({ default: m.Coverage })),
);

const BOOTED_KEY = "tatag:booted";

function shouldShowPreloader(): boolean {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  try {
    return sessionStorage.getItem(BOOTED_KEY) !== "1";
  } catch {
    return true;
  }
}

function routeTitle(path: string, onBrief: boolean, onContract: boolean, onNationalBudgetCase: boolean, onFloodReview: boolean): string {
  const brand = "TATAG-PONDO";
  if (path === "/") return `Badyet para sa Bayan — ${brand}`;
  if (path === "/decision-overview") return `Decision Overview — ${brand}`;
  if (path === "/explore" || path === "/agenda") return `Priority Explorer — ${brand}`;
  if (path === "/compare") return `Comparison Workspace — ${brand}`;
  if (onBrief) return `Case Workspace — ${brand}`;
  if (onContract) return `Contract Evidence — ${brand}`;
  if (onFloodReview) return `DPWH Flood Control Review — ${brand}`;
  if (path === "/infrastructure") return `Public Infrastructure — ${brand}`;
  if (onNationalBudgetCase) return `National Budget Case — ${brand}`;
  if (path === "/national-budget") return `National Budget Oversight — ${brand}`;
  if (path === "/early-warnings") return `Early Warnings — ${brand}`;
  if (path === "/hearing-agenda") return `Hearing Agenda — ${brand}`;
  if (path === "/fiscal-context" || path === "/budget-flow") return `Map & Fiscal Context — ${brand}`;
  if (path === "/simulator") return `Policy Simulator — ${brand}`;
  if (path === "/data-methods") return `Data & Methods — ${brand}`;
  if (path === "/about") return `About — ${brand}`;
  if (path === "/coverage") return `Panel Coverage — ${brand}`;
  if (path === "/sources") return `Source Filings — ${brand}`;
  return `Page Unavailable — ${brand}`;
}

function App() {
  const { pathname: requested, search } = useLocationState();
  useEffect(() => installLinkInterceptor(), []);

  // Existing bookmarks with agenda filters used the root path.
  const params = new URLSearchParams(search);
  const legacyAgenda = [...params.keys()].some((key) => key !== "year");
  const path = requested === "/public" ? "/" : requested === "/" && legacyAgenda ? "/explore" : requested;
  const [intro, setIntro] = useState(() =>
    shouldShowPreloader() ? { preloadDatasets: path !== "/", revealing: false } : null,
  );
  const shellInert = intro !== null && !intro.revealing;
  const id = params.get("id");
  const contractId = params.get("contract");
  const nationalCaseId = params.get("case");
  const onNationalBudgetCase = path === "/national-budget" && Boolean(nationalCaseId);
  const onFloodReview = isFloodReview(path, params);
  const onBrief = (path === "/case" || path === "/brief") && Boolean(id);
  const onContract =
    (path === "/infrastructure" || path === "/flood-contracts") &&
    Boolean(contractId);

  useEffect(() => {
    document.title = routeTitle(path, onBrief, onContract, onNationalBudgetCase, onFloodReview);
  }, [path, onBrief, onContract, onNationalBudgetCase, onFloodReview]);

  useEffect(() => {
    if (path !== "/") startDatasetPreload();
  }, [path]);

  const viewId = onNationalBudgetCase ? nationalCaseId : id || contractId;
  const viewKey = viewId ? `${path}:${viewId}` : path;

  const workspace = (
    <AppShell
      path={path}
      onBrief={onBrief}
      onContract={onContract}
      onNationalBudgetCase={onNationalBudgetCase}
      motionReady={!shellInert}
      routeKey={viewKey}
    >
      <Suspense fallback={<LoadingState label={path === "/" ? "Binubuksan ang Badyet para sa Bayan…" : "Loading workspace…"} />}>
        <div
          key={viewKey}
          className="view-stage"
        >
          {path === "/" ? (
            <PublicDashboard />
          ) : path === "/decision-overview" ? (
            <Overview />
          ) : path === "/explore" || path === "/agenda" ? (
            <PriorityExplorer />
          ) : path === "/compare" ? (
            <CompareWorkspace />
          ) : onBrief && id ? (
            <Brief id={id} />
          ) : onContract && contractId ? (
            <FloodDossier contractId={contractId} />
          ) : onFloodReview ? (
            <FloodContracts />
          ) : path === "/infrastructure" ? (
            <PublicInfrastructure />
          ) : onNationalBudgetCase && nationalCaseId ? (
            <NationalBudgetCase caseId={nationalCaseId} />
          ) : path === "/national-budget" ? (
            <NationalBudget />
          ) : path === "/early-warnings" ? (
            <EarlyWarnings />
          ) : path === "/hearing-agenda" ? (
            params.get("packet") === "procurement" ? <ProcurementAgenda /> : <HearingAgenda />
          ) : path === "/fiscal-context" || path === "/budget-flow" ? (
            <BudgetFlow />
          ) : path === "/simulator" ? (
            <Simulator />
          ) : path === "/data-methods" ? (
            <DataMethods />
          ) : path === "/about" ? (
            <About />
          ) : path === "/coverage" ? (
            <Coverage />
          ) : path === "/sources" ? (
            <Sources />
          ) : (
            <div className="surface state-panel unavailable-route-panel">
              <div className="state-message-row">
                <FileQuestion size={24} aria-hidden="true" className="muted" />
                <div>
                  <h1>Page unavailable</h1>
                  <p className="muted">The requested workspace route was not found.</p>
                </div>
              </div>
              <div className="state-actions">
                <Button asChild><a href="/">Badyet para sa Bayan</a></Button>
                <Button asChild variant="outline"><a href="/explore">Open Priority Explorer</a></Button>
              </div>
            </div>
          )}
        </div>
      </Suspense>
    </AppShell>
  );

  return (
    <>
      {intro && (
        <Preloader
          preloadDatasets={intro.preloadDatasets}
          onRevealStart={() => {
            setIntro((current) => current && { ...current, revealing: true });
            try {
              sessionStorage.setItem(BOOTED_KEY, "1");
            } catch {
              // The reveal still works when session storage is unavailable.
            }
          }}
          onComplete={() => setIntro(null)}
        />
      )}
      <div inert={shellInert}>{workspace}</div>
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <App />
    </TooltipProvider>
  </QueryClientProvider>,
);
