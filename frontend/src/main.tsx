import { lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { AppShell } from "./components/AppShell";
import { Preloader } from "./components/Preloader";
import { LoadingState } from "./components/ui/StatePanel";
import { TooltipProvider } from "./components/ui/Tooltip";
import { queryClient } from "./lib/api";
import { startDatasetPreload } from "./lib/preload";
import { installLinkInterceptor, useLocationState } from "./lib/router";
import "./tokens.css";
import "./styles.css";
import "./apple-polish.css";

const Overview = lazy(() => import("./Overview"));
const PriorityExplorer = lazy(() => import("./PriorityExplorer"));
const CompareWorkspace = lazy(() => import("./CompareWorkspace"));
const Brief = lazy(() => import("./Brief"));
const FloodContracts = lazy(() => import("./FloodContracts"));
const FloodDossier = lazy(() => import("./FloodDossier"));
const HearingAgenda = lazy(() => import("./HearingAgenda"));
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
  try {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return false;
    }
    if (sessionStorage.getItem(BOOTED_KEY) === "1") {
      return false;
    }
  } catch {
    // Ignore storage or matchMedia unavailability.
  }
  return true;
}

function routeTitle(path: string, onBrief: boolean, onContract: boolean): string {
  const brand = "TATAG-PONDO";
  if (path === "/") return `Decision Overview — ${brand}`;
  if (path === "/explore" || path === "/agenda") return `Priority Explorer — ${brand}`;
  if (path === "/compare") return `Comparison Workspace — ${brand}`;
  if (onBrief) return `Case Workspace — ${brand}`;
  if (onContract) return `Contract Evidence — ${brand}`;
  if (path === "/infrastructure" || path === "/flood-contracts") return `Infrastructure Review — ${brand}`;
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
  const [initialBoot] = useState(shouldShowPreloader);
  const [preloaderActive, setPreloaderActive] = useState(initialBoot);
  const [shellInert, setShellInert] = useState(initialBoot);
  useEffect(() => installLinkInterceptor(), []);

  // Existing bookmarks with agenda filters used the root path.
  const params = new URLSearchParams(search);
  const legacyAgenda = [...params.keys()].some((key) => key !== "year");
  const path = requested === "/" && legacyAgenda ? "/explore" : requested;
  const id = params.get("id");
  const contractId = params.get("contract");
  const onBrief = (path === "/case" || path === "/brief") && Boolean(id);
  const onContract =
    (path === "/infrastructure" || path === "/flood-contracts") &&
    Boolean(contractId);

  useEffect(() => {
    document.title = routeTitle(path, onBrief, onContract);
  }, [path, onBrief, onContract]);

  const viewKey = path + (id ? ":" + id : contractId ? ":" + contractId : "");

  return (
    <>
      {preloaderActive && (
        <Preloader
          onRevealStart={() => {
            setShellInert(false);
            try {
              sessionStorage.setItem(BOOTED_KEY, "1");
            } catch {
              // Ignore storage unavailability.
            }
          }}
          onComplete={() => setPreloaderActive(false)}
        />
      )}
      <div inert={shellInert}>
        <AppShell
          path={path}
          onBrief={onBrief}
          onContract={onContract}
          motionReady={!shellInert}
          routeKey={viewKey}
        >
          <Suspense fallback={<LoadingState label="Loading workspace…" />}>
            <div
              key={viewKey}
              className="view-stage"
            >
              {path === "/" ? (
                <Overview />
              ) : path === "/explore" || path === "/agenda" ? (
                <PriorityExplorer />
              ) : path === "/compare" ? (
                <CompareWorkspace />
              ) : onBrief && id ? (
                <Brief id={id} />
              ) : onContract && contractId ? (
                <FloodDossier contractId={contractId} />
              ) : path === "/infrastructure" || path === "/flood-contracts" ? (
                <FloodContracts />
              ) : path === "/hearing-agenda" ? (
                <HearingAgenda />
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
                <div className="surface">
                  <p>
                    Page unavailable. <a href="/explore">Return to Priority Explorer</a>
                  </p>
                </div>
              )}
            </div>
          </Suspense>
        </AppShell>
      </div>
    </>
  );
}

startDatasetPreload();

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <App />
    </TooltipProvider>
  </QueryClientProvider>,
);
