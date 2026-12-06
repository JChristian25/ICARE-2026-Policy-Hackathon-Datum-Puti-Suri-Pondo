import { lazy, Suspense, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  ChevronRight,
  Landmark,
  Map,
  ScanSearch,
  ListChecks,
  FileText,
  Database,
  ChartNoAxesColumn,
} from "lucide-react";
import Agenda from "./Agenda";
import Spotlight from "./Spotlight";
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

const workflowRoutes = [
  { step: 1, path: "/", title: "Overview", icon: ScanSearch },
  { step: 2, path: "/agenda", title: "Review queue", icon: ListChecks },
];

const referenceRoutes = [
  { path: "/budget-flow", title: "Budget Flow", icon: Map },
  { path: "/coverage", title: "Coverage", icon: ChartNoAxesColumn },
  { path: "/sources", title: "Sources", icon: Database },
];

function App() {
  const { pathname: requested, search } = useLocationState();
  useEffect(() => installLinkInterceptor(), []);

  // Existing bookmarks with agenda filters used the root path.
  const path = requested === "/" && search ? "/agenda" : requested;
  const id = new URLSearchParams(search).get("id");
  const onBrief = path === "/brief" && Boolean(id);

  return (
    <>
      <a className="skip" href="#workspace">
        Skip to content
      </a>
      <header className="mast">
        <div className="mast-inner">
          <div className="mast-brand">
            <a className="brand" href="/">
              <Landmark aria-hidden="true" /> Suri-Pondo
            </a>
            <span className="mast-tag">Disaster fund triage</span>
          </div>
          <Spotlight />
        </div>
      </header>
      <nav className="tabs" aria-label="Workspace">
        <div className="tabs-inner">
          <div className="nav-workflow" aria-label="Review workflow">
            {workflowRoutes.map(({ step, path: p, title, icon: Icon }, i) => {
              const isCurrent = p === path;
              const isDone =
                (step === 1 && (path === "/agenda" || onBrief)) ||
                (step === 2 && onBrief);
              return (
                <span key={p} className="nav-step-wrap">
                  {i > 0 && (
                    <ChevronRight
                      size={14}
                      className="nav-chevron"
                      aria-hidden="true"
                    />
                  )}
                  <a
                    href={p}
                    className={isDone ? "nav-step-done" : undefined}
                    aria-current={isCurrent ? "page" : undefined}
                  >
                    <span className="nav-step-num" aria-hidden="true">
                      {step}
                    </span>
                    <Icon size={16} aria-hidden="true" />
                    {title}
                  </a>
                </span>
              );
            })}
            <span className="nav-step-wrap">
              <ChevronRight
                size={14}
                className="nav-chevron"
                aria-hidden="true"
              />
              {onBrief ? (
                <span className="nav-brief-active" aria-current="page">
                  <span className="nav-step-num" aria-hidden="true">
                    3
                  </span>
                  <FileText size={16} aria-hidden="true" />
                  LGU brief
                </span>
              ) : (
                <span className="nav-brief-idle">
                  <span className="nav-step-num" aria-hidden="true">
                    3
                  </span>
                  Decide
                </span>
              )}
            </span>
          </div>
          <span className="nav-divider" aria-hidden="true" />
          <div className="nav-reference" aria-label="Reference tools">
            {referenceRoutes.map(({ path: p, title, icon: Icon }) => (
              <a
                key={p}
                href={p}
                aria-current={p === path ? "page" : undefined}
              >
                <Icon size={15} aria-hidden="true" />
                {title}
              </a>
            ))}
          </div>
        </div>
      </nav>
      <main id="workspace" className="workspace">
        <Suspense
          fallback={
            <div className="loading-shell" role="status">
              <div className="skeleton skeleton-title" />
              <div className="skeleton skeleton-row" />
              <p className="muted">Loading workspace…</p>
            </div>
          }
        >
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
              <p>
                Page unavailable. <a href="/agenda">Return to agenda</a>
              </p>
            )}
          </div>
        </Suspense>
      </main>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
