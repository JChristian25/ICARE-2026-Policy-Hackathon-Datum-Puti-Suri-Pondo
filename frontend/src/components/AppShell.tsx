import { useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ChartNoAxesColumn,
  Database,
  FileText,
  Landmark,
  ListChecks,
  Map,
  Menu,
  ScanSearch,
  Search,
  Waves,
  X,
} from "lucide-react";
import Spotlight from "../Spotlight";
import { AuthorityTag } from "./ui/StatusBadge";

interface AppShellProps {
  path: string;
  onBrief: boolean;
  onContract?: boolean;
  children: ReactNode;
}

const disasterRoutes = [
  { path: "/", title: "Overview", icon: ScanSearch },
  { path: "/agenda", title: "LGU screening", icon: ListChecks },
];

const referenceRoutes = [
  { path: "/budget-flow", title: "Budget Flow", context: "FY2026 NTA", icon: Map },
  { path: "/coverage", title: "Panel coverage", icon: ChartNoAxesColumn },
  { path: "/sources", title: "Source filings", icon: Database },
];

function NavLinks({
  path,
  onBrief,
  onContract,
  onSelect,
}: {
  path: string;
  onBrief: boolean;
  onContract: boolean;
  onSelect?: () => void;
}) {
  return (
    <>
      <div className="sidebar-group">
        <span className="sidebar-group-label">Local LDRRMF review</span>
        {disasterRoutes.map(({ path: routePath, title, icon: Icon }) => (
          <a
            key={routePath}
            href={routePath}
            className="sidebar-link"
            aria-current={routePath === path ? "page" : undefined}
            onClick={onSelect}
          >
            <Icon size={16} aria-hidden="true" />
            <span>{title}</span>
          </a>
        ))}
        {onBrief && (
          <span
            className="sidebar-link sidebar-link-nested"
            aria-current="page"
          >
            <FileText size={15} aria-hidden="true" />
            <span>LGU brief <AuthorityTag>Local LDRRMF</AuthorityTag></span>
          </span>
        )}
      </div>
      <div className="sidebar-group">
        <span className="sidebar-group-label">Companion reference modules</span>
        <a
          href="/flood-contracts"
          className="sidebar-link"
          aria-current={
            path === "/flood-contracts" && !onContract ? "page" : undefined
          }
          onClick={onSelect}
        >
          <Waves size={16} aria-hidden="true" />
          <span>Flood contracts <small>National DPWH</small></span>
        </a>
        {onContract && (
          <span
            className="sidebar-link sidebar-link-nested"
            aria-current="page"
          >
            <FileText size={15} aria-hidden="true" />
            <span>Contract dossier <AuthorityTag>National DPWH</AuthorityTag></span>
          </span>
        )}
        {referenceRoutes.map(({ path: routePath, title, context, icon: Icon }) => (
          <a
            key={routePath}
            href={routePath}
            className="sidebar-link"
            aria-current={routePath === path ? "page" : undefined}
            onClick={onSelect}
          >
            <Icon size={16} aria-hidden="true" />
            <span>{title}{context && <small>{context}</small>}</span>
          </a>
        ))}
      </div>
    </>
  );
}

export function AppShell({
  path,
  onBrief,
  onContract = false,
  children,
}: AppShellProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [navDrawerOpen, setNavDrawerOpen] = useState(false);

  return (
    <div className="app-shell">
      <a className="skip" href="#workspace">
        Skip to content
      </a>

      <aside className="sidebar brief-no-print">
        <a className="sidebar-brand" href="/">
          <span className="brand-mark" aria-hidden="true">
            <Landmark size={16} />
          </span>
          <span className="brand-copy">
            <span className="brand-name">Datum Puti</span>
            <span className="brand-sub">Suri-Pondo · Policy Review</span>
          </span>
        </a>

        <button
          type="button"
          className="spotlight-trigger"
          aria-label="Search LGU (LDRRMF)…"
          onClick={() => setSearchOpen(true)}
        >
          <span className="spotlight-trigger-inner">
            <Search size={14} aria-hidden="true" />
            <span className="spotlight-trigger-text">Search LGU (LDRRMF)…</span>
          </span>
          <kbd aria-hidden="true">⌘K</kbd>
        </button>

        <nav className="sidebar-nav" aria-label="Workspace">
          <NavLinks path={path} onBrief={onBrief} onContract={onContract} />
        </nav>

        <div className="sidebar-footer">
          Sources · BLGF, DBM &amp; BetterGov DPWH
        </div>
      </aside>

      <header className="mobile-topbar brief-no-print">
        <div className="mobile-topbar-left">
          <Dialog.Root open={navDrawerOpen} onOpenChange={setNavDrawerOpen}>
            <Dialog.Trigger asChild>
              <button
                type="button"
                className="mobile-menu-btn"
                aria-label="Open workspace navigation"
              >
                <Menu size={17} aria-hidden="true" />
              </button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="overlay" />
              <Dialog.Content className="drawer" aria-describedby={undefined}>
                <div className="drawer-head">
                  <Dialog.Title className="brand-name">
                    Datum Puti · Suri-Pondo
                  </Dialog.Title>
                  <Dialog.Close
                    className="spotlight-close"
                    aria-label="Close navigation"
                  >
                    <X size={16} />
                  </Dialog.Close>
                </div>
                <nav className="sidebar-nav" aria-label="Mobile navigation">
                  <NavLinks
                    path={path}
                    onBrief={onBrief}
                    onContract={onContract}
                    onSelect={() => setNavDrawerOpen(false)}
                  />
                </nav>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
          <a className="sidebar-brand" href="/" style={{ padding: 0 }}>
            <span className="brand-mark" aria-hidden="true">
              <Landmark size={15} />
            </span>
            <span className="brand-name">Datum Puti</span>
          </a>
        </div>

        <button
          type="button"
          className="mobile-search-btn"
          aria-label="Search LGU (LDRRMF)…"
          onClick={() => setSearchOpen(true)}
        >
          <Search size={15} aria-hidden="true" />
          <span className="mobile-search-label">Search LGU (LDRRMF)…</span>
        </button>
      </header>

      <Spotlight
        open={searchOpen}
        onOpenChange={setSearchOpen}
        hideTrigger
      />

      <main id="workspace" className="main-stage">
        <div className="page-container">
          {children}
          <footer className="app-footer brief-no-print">
            Data sources: ICARE 2026 Policy Hackathon Open Data Repository (UP-NCPAG GRIT Labs) — BLGF LIFT &amp; eSRE, BetterGov.PH Flood Control (Aug 2025), and DPWH Contracts (Nov 2025). Budget Flow supplemental data: DBM COMPASS / LBM No. 92-B; boundaries © NAMRIA &amp; PSA via OCHA HDX (CC BY 3.0 IGO) and philippines-json-maps (MIT).
          </footer>
        </div>
      </main>
    </div>
  );
}
