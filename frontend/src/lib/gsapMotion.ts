import { useEffect, type RefObject } from "react";
import gsap from "gsap";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia(REDUCED_MOTION_QUERY).matches
  );
}

function animateChartSvg(svg: SVGSVGElement, seen: WeakSet<Element>): void {
  if (seen.has(svg)) return;

  // Scenario plots own their data transitions through MUI and explicit markers.
  if (svg.closest('[data-chart-motion="native"]')) return;

  const barCandidates = Array.from(
    svg.querySelectorAll<SVGGraphicsElement>(
      ".MuiBarChart-element",
    ),
  );
  const lineElements = Array.from(
    svg.querySelectorAll<SVGPathElement>(".MuiLineChart-line"),
  );
  const markElements = Array.from(
    svg.querySelectorAll<SVGElement>(".MuiLineChart-mark"),
  );
  const pieArcs = Array.from(
    svg.querySelectorAll<SVGPathElement>(".MuiPieChart-arc"),
  );

  if (
    barCandidates.length === 0 &&
    lineElements.length === 0 &&
    pieArcs.length === 0
  ) {
    return;
  }

  seen.add(svg);

  if (barCandidates.length > 0) {
    // Infer bar orientation from shared baseline geometry.
    const boxes = barCandidates.map((el) => {
      try {
        return el.getBBox();
      } catch {
        return { x: 0, y: 0, width: 0, height: 0 };
      }
    });
    const isHorizontal =
      boxes.length > 1
        ? Math.abs(boxes[0].x - boxes[1].x) < 2 &&
          Math.abs(boxes[0].y - boxes[1].y) > 2
        : (boxes[0]?.width ?? 0) > (boxes[0]?.height ?? 0);

    gsap.from(barCandidates, {
      ...(isHorizontal
        ? { scaleX: 0, transformOrigin: "0% 50%" }
        : { scaleY: 0, transformOrigin: "50% 100%" }),
      autoAlpha: 0,
      duration: 0.46,
      stagger: 0.032,
      ease: "power3.out",
      overwrite: "auto",
      clearProps: "transform,opacity,visibility",
    });
  }

  if (lineElements.length > 0) {
    for (const path of lineElements) {
      if (getComputedStyle(path).strokeDasharray !== "none") {
        gsap.from(path, { opacity: 0.45, duration: 0.3, clearProps: "opacity" });
        continue;
      }
      let length = 0;
      try {
        length = path.getTotalLength();
      } catch {
        length = 0;
      }
      if (length > 0) {
        gsap.set(path, {
          strokeDasharray: length,
          strokeDashoffset: length,
        });
        gsap.to(path, {
          strokeDashoffset: 0,
          duration: 0.62,
          ease: "power2.inOut",
          overwrite: "auto",
          clearProps: "strokeDasharray,strokeDashoffset",
        });
      }
    }

    if (markElements.length > 0) {
      gsap.from(markElements, {
        scale: 0,
        autoAlpha: 0,
        transformOrigin: "50% 50%",
        duration: 0.28,
        delay: 0.18,
        stagger: 0.024,
        ease: "back.out(1.7)",
        overwrite: "auto",
        clearProps: "transform,opacity,visibility",
      });
    }
  }

  if (pieArcs.length > 0) {
    gsap.from(pieArcs, {
      scale: 0.88,
      autoAlpha: 0,
      transformOrigin: "50% 50%",
      duration: 0.42,
      stagger: 0.045,
      ease: "power2.out",
      overwrite: "auto",
      clearProps: "transform,opacity,visibility",
    });
  }
}

function animateBatch(root: HTMLElement, seen: WeakSet<Element>): void {
  if (prefersReducedMotion()) return;

  const newNodes = <T extends Element>(selector: string): T[] =>
    Array.from(root.querySelectorAll<T>(selector)).filter((el) => {
      if (seen.has(el)) return false;
      if (el.closest(".ui-popover, .ui-tooltip, .leaflet-container")) return false;
      seen.add(el);
      return true;
    });

  // 1. Page header & key KPI strips
  const headers = newNodes<HTMLElement>(".page-header");
  const kpiCells = newNodes<HTMLElement>(
    ".metric-strip > div, .summary-band > .summary-cell",
  );
  const cutoffTiles = newNodes<HTMLElement>(".overview-cutoff-tile");

  if (headers.length || kpiCells.length || cutoffTiles.length) {
    const tl = gsap.timeline({
      defaults: {
        ease: "power3.out",
        overwrite: "auto",
        clearProps: "transform,opacity,visibility",
      },
    });
    if (headers.length) {
      tl.from(headers, { y: 8, autoAlpha: 0, duration: 0.26 });
    }
    if (kpiCells.length) {
      tl.from(
        kpiCells,
        { y: 10, autoAlpha: 0, duration: 0.28, stagger: 0.032 },
        headers.length ? "<0.04" : 0,
      );
    }
    if (cutoffTiles.length) {
      tl.from(
        cutoffTiles,
        { y: 8, autoAlpha: 0, duration: 0.26, stagger: 0.04 },
        0.04,
      );
    }
  }

  // 2. Cards, sections, filter bars, and lead rows
  const blocks = newNodes<HTMLElement>(
    ".filter-bar, .queue-bar, .surface, .overview-section, .flood-chart-card, .bf-detail",
  );
  if (blocks.length) {
    gsap.from(blocks, {
      y: 10,
      autoAlpha: 0,
      duration: 0.3,
      stagger: 0.035,
      ease: "power3.out",
      overwrite: "auto",
      clearProps: "transform,opacity,visibility",
    });
  }

  const leadRows = newNodes<HTMLElement>(
    ".overview-leads > li, .overview-regions > li",
  );
  if (leadRows.length) {
    gsap.from(leadRows.slice(0, 14), {
      y: 6,
      autoAlpha: 0,
      duration: 0.24,
      stagger: 0.02,
      ease: "power2.out",
      overwrite: "auto",
      clearProps: "transform,opacity,visibility",
    });
  }

  // 3. Utilization & region progress meters via GPU scaleX
  const meters = newNodes<HTMLElement>(
    ".util-meter-fill, .region-track > span",
  );
  if (meters.length) {
    gsap.from(meters, {
      scaleX: 0,
      transformOrigin: "0% 50%",
      duration: 0.46,
      stagger: 0.018,
      ease: "power3.out",
      overwrite: "auto",
      clearProps: "transform",
    });
  }

  // 4. Table rows (cap animated rows per batch to keep large tables responsive)
  const focusedElement = root.ownerDocument.activeElement;
  const tbodies = Array.from(root.querySelectorAll<HTMLElement>("table tbody"));
  for (const tbody of tbodies) {
    if (tbody.closest(".ui-popover, .ui-tooltip")) continue;
    const freshRows = Array.from(
      tbody.querySelectorAll<HTMLTableRowElement>(":scope > tr:not([hidden])"),
    ).filter((row) => {
      if (seen.has(row)) return false;
      seen.add(row);
      return !row.contains(focusedElement);
    });
    if (freshRows.length > 0) {
      gsap.from(freshRows.slice(0, 18), {
        y: 5,
        opacity: 0.55,
        duration: 0.22,
        stagger: 0.014,
        ease: "power2.out",
        overwrite: "auto",
        clearProps: "transform,opacity",
      });
    }
  }

  // 5. MUI X Charts SVG marks (bars, lines, dots, pie arcs)
  const chartSvgs = Array.from(
    root.querySelectorAll<SVGSVGElement>(".MuiChartsSurface-root svg, svg.MuiChartsSurface-root"),
  );
  for (const svg of chartSvgs) {
    animateChartSvg(svg, seen);
  }
}

const PRIMARY_CONTENT_SELECTOR =
  ".metric-strip, .summary-band, .overview-leads, .explore-table, .flood-queue-table, .brief-glance-grid, .flood-glance-grid, .sim-workspace, .bf-workspace, .bf-detail, .hearing-workspace, .about-details, .compare-workspace, .data-table-card, .methods-registry-card, .nb-table, .nb-discovery-table, .nb-case";

/**
 * Observes mounted workspace pages, components, tables, and charts inside `containerRef`
 * and applies GSAP entrance choreography for the initial view mount while respecting `prefers-reduced-motion`.
 */
export function useWorkspaceMotion(
  containerRef: RefObject<HTMLElement | null>,
  { enabled, routeKey }: { enabled: boolean; routeKey: string },
): void {
  useEffect(() => {
    const root = containerRef.current;
    if (!enabled || !root) return;

    const seen = new WeakSet<Element>();
    let rafId: number | null = null;
    let settledTimer: number | null = null;
    let hasPrimaryContent = false;

    const mm = gsap.matchMedia();

    mm.add(
      {
        motion: "(prefers-reduced-motion: no-preference)",
        reduced: REDUCED_MOTION_QUERY,
      },
      (context) => {
        if (context.conditions?.reduced) return;

        const observer = new MutationObserver((records) => {
          if (records.some(({ addedNodes }) => Array.from(addedNodes).some((node) => node.nodeType === Node.ELEMENT_NODE))) {
            scheduleBatch();
          }
        });

        const scheduleBatch = () => {
          if (rafId !== null) return;
          rafId = window.requestAnimationFrame(() => {
            rafId = null;
            context.add(() => animateBatch(root, seen));
            if (!hasPrimaryContent && root.querySelector(PRIMARY_CONTENT_SELECTOR)) {
              hasPrimaryContent = true;
              settledTimer = window.setTimeout(() => {
                observer.disconnect();
                settledTimer = null;
              }, 220);
            }
          });
        };

        scheduleBatch();

        observer.observe(root, {
          childList: true,
          subtree: true,
        });

        return () => {
          observer.disconnect();
          if (rafId !== null) {
            window.cancelAnimationFrame(rafId);
            rafId = null;
          }
          if (settledTimer !== null) {
            window.clearTimeout(settledTimer);
            settledTimer = null;
          }
        };
      },
      root,
    );

    return () => {
      mm.revert();
    };
  }, [containerRef, enabled, routeKey]);
}
