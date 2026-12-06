import { lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { AppShell } from "./components/AppShell";
import { Preloader } from "./components/Preloader";
import { LoadingState } from "./components/ui/StatePanel";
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

function App() {
  const { pathname: requested, search } = useLocationState();
  const [preloaderActive, setPreloaderActive] = useState(true);
  const [shellInert, setShellInert] = useState(true);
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

  const viewKey = path + (id ? ":" + id : contractId ? ":" + contractId : "");

  return (
    <>
      {preloaderActive && (
        <Preloader
          onRevealStart={() => setShellInert(false)}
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
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </QueryClientProvider>,
);
