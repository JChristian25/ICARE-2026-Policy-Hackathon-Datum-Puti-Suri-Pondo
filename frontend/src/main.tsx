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

function App() {
  const { pathname: requested, search } = useLocationState();
  useEffect(() => installLinkInterceptor(), []);

  // Existing bookmarks with agenda filters used the root path.
  const path = requested === "/" && search ? "/agenda" : requested;
  const id = new URLSearchParams(search).get("id");
  const onBrief = path === "/brief" && Boolean(id);

  return (
    <AppShell path={path} onBrief={onBrief}>
      <Suspense fallback={<LoadingState label="Loading workspace…" />}>
        <div key={path + (id ? ":" + id : "")} className="view-stage">
          {path === "/" ? (
            <Overview />
          ) : path === "/budget-flow" ? (
            <BudgetFlow />
          ) : path === "/agenda" ? (
            <Agenda />
          ) : path === "/brief" && id ? (
            <Brief id={id} />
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
