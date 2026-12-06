import { lazy, Suspense, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { AppShell } from "./components/AppShell";
import { LoadingState } from "./components/ui/StatePanel";
import { installLinkInterceptor, useLocationState } from "./lib/router";
import "./styles.css";

const Brief = lazy(() => import("./Brief"));
const Sources = lazy(() =>
  import("./Sources").then((m) => ({ default: m.Sources })),
);
const Coverage = lazy(() =>
  import("./Sources").then((m) => ({ default: m.Coverage })),
);
const BudgetFlow = lazy(() => import("./BudgetFlow"));
const Overview = lazy(() => import("./Overview"));
const Agenda = lazy(() => import("./Agenda"));
const FloodContracts = lazy(() => import("./FloodContracts"));
const FloodDossier = lazy(() => import("./FloodDossier"));

function App() {
  const { pathname: requested, search } = useLocationState();
  useEffect(() => installLinkInterceptor(), []);

  // Existing bookmarks with agenda filters used the root path.
  const params = new URLSearchParams(search);
  const legacyAgenda = [...params.keys()].some((key) => key !== "year");
  const path = requested === "/" && legacyAgenda ? "/agenda" : requested;
  const id = params.get("id");
  const contractId = params.get("contract");
  const onBrief = path === "/brief" && Boolean(id);
  const onContract = path === "/flood-contracts" && Boolean(contractId);

  return (
    <AppShell path={path} onBrief={onBrief} onContract={onContract}>
      <Suspense fallback={<LoadingState label="Loading workspace…" />}>
        <div
          key={
            path +
            (id ? ":" + id : contractId ? ":" + contractId : "")
          }
          className="view-stage"
        >
          {path === "/" ? (
            <Overview />
          ) : path === "/budget-flow" ? (
            <BudgetFlow />
          ) : path === "/agenda" ? (
            <Agenda />
          ) : path === "/brief" && id ? (
            <Brief id={id} />
          ) : onContract && contractId ? (
            <FloodDossier contractId={contractId} />
          ) : path === "/flood-contracts" ? (
            <FloodContracts />
          ) : path === "/coverage" ? (
            <Coverage />
          ) : path === "/sources" ? (
            <Sources />
          ) : (
            <div className="surface">
              <p>
                Page unavailable. <a href="/agenda">Return to LGU screening</a>
              </p>
            </div>
          )}
        </div>
      </Suspense>
    </AppShell>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
