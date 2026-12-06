import { useEffect, useRef, useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import gsap from "gsap";
import { useWorkspaceMotion } from "../lib/gsapMotion";
import { useSlidingIndicator } from "../lib/useSlidingIndicator";
import {
  CalendarDays,
  GitCompareArrows,
  Database,
  FileText,
  Info,
  Landmark,
  ListChecks,
  Map,
  Menu,
  ScanSearch,
  Search,
  SlidersHorizontal,
  Waves,
  X,
} from "lucide-react";
import Spotlight from "../Spotlight";
import { useHearingAgenda } from "../lib/agendaStore";
import { plural } from "../lib/format";
import { useLocationState } from "../lib/router";
import { AuthorityTag } from "./ui/StatusBadge";
import { actionToast, ActionToastViewport } from "./ui/ActionToast";
import { Tooltip } from "./ui/Tooltip";

interface AppShellProps {
  path: string;
  onBrief?: boolean;
  onContract?: boolean;
  motionReady?: boolean;
  routeKey?: string;
  children: ReactNode;
}

function NavLinks({
  path,
  caseActive,
  contractActive,
  onSelect,
}: {
  path: string;
  caseActive: boolean;
  contractActive: boolean;
  onSelect?: () => void;
}) {
  const { localCases, nationalContracts } = useHearingAgenda();
  const count = localCases.length + nationalContracts.length;
  const countRef = useRef<HTMLSpanElement>(null);
  const mountedRef = useRef(false);
  const prevCountRef = useRef(count);

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      prevCountRef.current = count;
      return;
    }
    if (prevCountRef.current === count) return;
    prevCountRef.current = count;

    const el = countRef.current;
    if (count <= 0 || !el) return;

    el.classList.remove("sidebar-count-pulse");
    void el.offsetWidth;
    el.classList.add("sidebar-count-pulse");
    const timer = window.setTimeout(() => {
      el.classList.remove("sidebar-count-pulse");
    }, 480);

    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduced) {
      gsap.fromTo(
        el,
        { scale: 1.3 },
        {
          scale: 1,
          duration: 0.34,
          ease: "back.out(2.2)",
          overwrite: "auto",
          clearProps: "transform",
        },
      );
    }

    return () => window.clearTimeout(timer);
  }, [count]);
  const workflow = [
    { href: "/", title: "Decision Overview", icon: ScanSearch, active: path === "/" },
    { href: "/explore", title: "Priority Explorer", icon: ListChecks, active: ["/explore", "/agenda"].includes(path) },
    { href: "/infrastructure", title: "Infrastructure Review", icon: Waves, active: !contractActive && ["/infrastructure", "/flood-contracts"].includes(path) },
    { href: "/simulator", title: "Policy Simulator", icon: SlidersHorizontal, active: path === "/simulator" },
    { href: "/hearing-agenda", title: "Hearing Agenda", icon: CalendarDays, active: path === "/hearing-agenda", count },
  ];
  const reference = [
    { href: "/fiscal-context", title: "Map & Fiscal Context", icon: Map, active: ["/fiscal-context", "/budget-flow"].includes(path) },
    { href: "/data-methods", title: "Data & Methods", icon: Database, active: ["/data-methods", "/coverage", "/sources"].includes(path) },
    { href: "/about", title: "About", icon: Info, active: path === "/about" },
  ];
  return (
    <>
      <div className="sidebar-group">
        <span className="sidebar-group-label">Decision workflow</span>
        {workflow.map(({ href, title, icon: Icon, active, count }) => (
          <a key={href} href={href} className="sidebar-link" aria-current={active ? "page" : undefined} onClick={onSelect}>
            <Icon size={16} aria-hidden="true" />
            <span>{title}</span>
            {count !== undefined && count > 0 && (
              <span
                ref={countRef}
                className="sidebar-count"
                aria-label={`${count} agenda ${plural(count, "item")}`}
              >
                {count > 99 ? "99+" : count}
              </span>
            )}
          </a>
        ))}
        {path === "/compare" && (
          <span className="sidebar-link sidebar-link-nested" aria-current="page">
            <GitCompareArrows size={15} aria-hidden="true" />
            <span>Comparison Workspace</span>
          </span>
        )}
        {caseActive && (
          <span className="sidebar-link sidebar-link-nested" aria-current="page">
            <FileText size={15} aria-hidden="true" />
            <span>Case Workspace <AuthorityTag>Local LDRRMF</AuthorityTag></span>
          </span>
        )}
        {contractActive && (
          <span className="sidebar-link sidebar-link-nested" aria-current="page">
            <FileText size={15} aria-hidden="true" />
            <span>Contract Evidence <AuthorityTag authority="national">National DPWH</AuthorityTag></span>
          </span>
        )}
      </div>
      <div className="sidebar-group">
        <span className="sidebar-group-label">Context &amp; transparency</span>
        {reference.map(({ href, title, icon: Icon, active }) => (
          <a key={href} href={href} className="sidebar-link" aria-current={active ? "page" : undefined} onClick={onSelect}>
            <Icon size={16} aria-hidden="true" />
            <span>{title}</span>
          </a>
        ))}
      </div>
    </>
  );
}

function SidebarNav({
  path,
  caseActive,
  contractActive,
  label,
  onSelect,
}: {
  path: string;
  caseActive: boolean;
  contractActive: boolean;
  label: string;
  onSelect?: () => void;
}) {
  const navRef = useRef<HTMLElement>(null);
  const indicatorRef = useSlidingIndicator(
    navRef,
    '.sidebar-link[aria-current="page"]',
    [path, caseActive, contractActive],
    { duration: 0.22 },
  );

  return (
    <nav
      ref={navRef}
      className="sidebar-nav has-sliding-indicator"
      aria-label={label}
    >
      <span
        ref={indicatorRef}
        className="sliding-indicator sidebar-active-pill"
        aria-hidden="true"
        role="presentation"
      />
      <NavLinks
        path={path}
        caseActive={caseActive}
        contractActive={contractActive}
        onSelect={onSelect}
      />
    </nav>
  );
}

export function AppShell({
  path,
  onBrief,
  onContract = false,
  motionReady = true,
  routeKey = path,
  children,
}: AppShellProps) {
  const { search } = useLocationState();
  const caseActive = onBrief || path === "/case" || path === "/brief";
  const contractActive = onContract ||
    (["/infrastructure", "/flood-contracts"].includes(path) && Boolean(new URLSearchParams(search).get("contract")));
  const [searchOpen, setSearchOpen] = useState(false);
  const [navDrawerOpen, setNavDrawerOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);

  useWorkspaceMotion(mainRef, { enabled: motionReady, routeKey });

  useEffect(() => {
    actionToast.dismiss();
  }, [routeKey]);

  return (
    <div className="app-shell">
      <a className="skip" href="#workspace">
        Skip to content
      </a>

      <aside className="sidebar brief-no-print">
        <Tooltip content="Targeted Accountability, Transparency, and Administrative Governance for Local Disaster Funds">
          <a className="sidebar-brand" href="/">
            <span className="brand-mark" aria-hidden="true">
              <Landmark size={16} />
            </span>
            <span className="brand-copy">
              <span className="brand-name">TATAG-PONDO</span>
              <span className="brand-sub">Policy Decision Support</span>
              <span className="brand-sub sidebar-team">Team Datum Puti</span>
            </span>
          </a>
        </Tooltip>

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

        <SidebarNav
          path={path}
          caseActive={caseActive}
          contractActive={contractActive}
          label="Workspace"
        />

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
                    TATAG-PONDO
                  </Dialog.Title>
                  <Dialog.Close
                    className="spotlight-close"
                    aria-label="Close navigation"
                  >
                    <X size={16} />
                  </Dialog.Close>
                </div>
                <SidebarNav
                  path={path}
                  caseActive={caseActive}
                  contractActive={contractActive}
                  label="Mobile navigation"
                  onSelect={() => setNavDrawerOpen(false)}
                />
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
          <a className="sidebar-brand" href="/" style={{ padding: 0 }}>
            <span className="brand-mark" aria-hidden="true">
              <Landmark size={15} />
            </span>
            <span className="brand-name">TATAG-PONDO</span>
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

      <main ref={mainRef} id="workspace" className="main-stage">
        <div className="page-container">
          {children}
          <footer className="app-footer brief-no-print">
            Data sources: ICARE 2026 Policy Hackathon Open Data Repository (UP-NCPAG GRIT Labs) — BLGF LIFT &amp; eSRE, BetterGov.PH Flood Control (Aug 2025), and DPWH Contracts (Nov 2025). Budget Flow supplemental data: DBM COMPASS / LBM No. 92-B; boundaries © NAMRIA &amp; PSA via OCHA HDX (CC BY 3.0 IGO) and philippines-json-maps (MIT).
          </footer>
        </div>
      </main>
      <ActionToastViewport />
    </div>
  );
}
