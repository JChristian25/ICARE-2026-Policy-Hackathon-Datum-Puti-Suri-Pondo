import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import gsap from "gsap";
import { useWorkspaceMotion } from "../lib/gsapMotion";
import { useSlidingIndicator } from "../lib/useSlidingIndicator";
import {
  LayoutDashboard,
  CalendarDays,
  FileSearch,
  GitCompareArrows,
  Database,
  FileText,
  Info,
  Landmark,
  ListChecks,
  Map,
  Menu,
  ScanSearch,
  Scale,
  Search,
  SlidersHorizontal,
  Building2,
  X,
} from "lucide-react";
import Spotlight from "../Spotlight";
import { useHearingAgenda } from "../lib/agendaStore";
import { useProcurementDrafts } from "../lib/procurementAgenda";
import { plural } from "../lib/format";
import { useLocationState } from "../lib/router";
import { AuthorityTag } from "./ui/StatusBadge";
import { actionToast, ActionToastViewport } from "./ui/ActionToast";
import { Tooltip } from "./ui/Tooltip";

interface AppShellProps {
  path: string;
  onBrief?: boolean;
  onContract?: boolean;
  onNationalBudgetCase?: boolean;
  motionReady?: boolean;
  routeKey?: string;
  children: ReactNode;
}

function NavLinks({
  path,
  caseActive,
  contractActive,
  budgetCaseActive,
  onSelect,
}: {
  path: string;
  caseActive: boolean;
  contractActive: boolean;
  budgetCaseActive: boolean;
  onSelect?: () => void;
}) {
  const { localCases, nationalContracts, nationalBudgetCases } = useHearingAgenda();
  const procurementDrafts = useProcurementDrafts();
  const count = localCases.length + nationalContracts.length + nationalBudgetCases.length + procurementDrafts.length;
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
    { href: "/decision-overview", title: "Decision Overview", icon: ScanSearch, active: path === "/decision-overview" },
    { href: "/early-warnings", title: "Early Warnings", icon: FileSearch, active: path === "/early-warnings" },
    { href: "/explore", title: "Priority Explorer", icon: ListChecks, active: ["/explore", "/agenda"].includes(path) },
    { href: "/infrastructure", title: "Public Infrastructure", icon: Building2, active: !contractActive && ["/infrastructure", "/flood-contracts"].includes(path) },
    { href: "/national-budget", title: "National Budget", icon: Scale, active: !budgetCaseActive && path === "/national-budget" },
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
      <a href="/" className="sidebar-link" aria-current={path === "/" ? "page" : undefined} onClick={onSelect} lang="fil">
        <LayoutDashboard size={16} aria-hidden="true" />
        <span>Badyet para sa Bayan</span>
      </a>
      <div className="sidebar-group">
        <span className="sidebar-group-label">Decision workflow</span>
        {workflow.map(({ href, title, icon: Icon, active, count }) => (
          <Fragment key={href}>
            <a href={href} className="sidebar-link" aria-current={active ? "page" : undefined} onClick={onSelect}>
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
            {href === "/national-budget" && budgetCaseActive && (
              <span className="sidebar-link sidebar-link-nested" aria-current="page">
                <FileText size={15} aria-hidden="true" />
                <span>Budget Case <AuthorityTag authority="national">National Budget</AuthorityTag></span>
              </span>
            )}
          </Fragment>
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
  budgetCaseActive,
  label,
  onSelect,
}: {
  path: string;
  caseActive: boolean;
  contractActive: boolean;
  budgetCaseActive: boolean;
  label: string;
  onSelect?: () => void;
}) {
  const navRef = useRef<HTMLElement>(null);
  const indicatorRef = useSlidingIndicator(
    navRef,
    '.sidebar-link[aria-current="page"]',
    [path, caseActive, contractActive, budgetCaseActive],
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
        budgetCaseActive={budgetCaseActive}
        onSelect={onSelect}
      />
    </nav>
  );
}

export function AppShell({
  path,
  onBrief,
  onContract = false,
  onNationalBudgetCase = false,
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

  useEffect(() => {
    const openSearch = () => setSearchOpen(true);
    window.addEventListener("tatag:open-search", openSearch);
    return () => window.removeEventListener("tatag:open-search", openSearch);
  }, []);

  return (
    <div className="app-shell">
      <a className="skip" href="#workspace">
        Skip to content
      </a>

      <aside className="sidebar brief-no-print">
        <Tooltip content="Targeted Accountability, Transparency, and Administrative Governance for Public Funds">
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
          aria-label="Search LGUs"
          onClick={() => setSearchOpen(true)}
        >
          <span className="spotlight-trigger-inner">
            <Search size={14} aria-hidden="true" />
            <span className="spotlight-trigger-text">Search LGUs</span>
          </span>
          <kbd aria-hidden="true">⌘K</kbd>
        </button>

        <SidebarNav
          path={path}
          caseActive={caseActive}
          contractActive={contractActive}
          budgetCaseActive={onNationalBudgetCase}
          label="Workspace"
        />

        <div className="sidebar-footer">
          Sources · BLGF, BetterGov DPWH, DBM COMPASS, NEP/GAA/SARO &amp; Open Budget extracts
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
                  budgetCaseActive={onNationalBudgetCase}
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
          aria-label="Search LGUs"
          onClick={() => setSearchOpen(true)}
        >
          <Search size={15} aria-hidden="true" />
          <span className="mobile-search-label">Search LGUs</span>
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
            Data sources include BLGF LIFT &amp; eSRE, BetterGov.PH Flood Control (Aug 2025), and DPWH Contracts (Nov 2025) via the ICARE 2026 Policy Hackathon Open Data Repository (UP-NCPAG GRIT Labs). Budget sources include DBM COMPASS / LBM No. 92-B, DBM NEP/GAA/SARO, and Open Budget extracts. Boundaries © NAMRIA &amp; PSA via OCHA HDX (CC BY 3.0 IGO) and philippines-json-maps (MIT).
          </footer>
        </div>
      </main>
      <ActionToastViewport />
    </div>
  );
}
