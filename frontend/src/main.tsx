import { lazy, Suspense, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Landmark,
  Map,
  ScanSearch,
  ListChecks,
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

const routes = [
  { path: "/", title: "Risk overview", icon: ScanSearch },
  { path: "/budget-flow", title: "Budget Flow", icon: Map },
  { path: "/agenda", title: "Review agenda", icon: ListChecks },
  { path: "/coverage", title: "Panel coverage", icon: ChartNoAxesColumn },
  { path: "/sources", title: "Source filings", icon: Database },
];

function App() {
  const { pathname: requested, search } = useLocationState();
  useEffect(() => installLinkInterceptor(), []);

  // Existing bookmarks with agenda filters used the root path.
  const path = requested === "/" && search ? "/agenda" : requested;
  const id = new URLSearchParams(search).get("id");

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
            <span className="mast-tag">Disaster fund review</span>
          </div>
          <Spotlight />
        </div>
      </header>
      <nav className="tabs" aria-label="Workspace">
        <div>
          {routes.map(({ path: p, title, icon: Icon }) => (
            <a
              key={p}
              href={p}
              aria-current={
                p === path || (path === "/brief" && p === "/agenda")
                  ? "page"
                  : undefined
              }
            >
              <Icon size={17} aria-hidden="true" />
              {title}
            </a>
          ))}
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
