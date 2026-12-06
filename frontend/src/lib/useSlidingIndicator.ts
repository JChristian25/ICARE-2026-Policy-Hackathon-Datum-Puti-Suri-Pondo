import { useLayoutEffect, useRef, type RefObject } from "react";
import gsap from "gsap";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

export interface SlidingIndicatorOptions {
  duration?: number;
  ease?: string;
  observeAttributes?: boolean;
  bottomBar?: boolean;
  barHeight?: number;
}

function measureRelativeTo(
  el: HTMLElement,
  container: HTMLElement,
): { x: number; y: number; width: number; height: number } {
  let x = 0;
  let y = 0;
  let cur: HTMLElement | null = el;

  while (cur && cur !== container) {
    x += cur.offsetLeft;
    y += cur.offsetTop;
    const parent = cur.offsetParent as HTMLElement | null;
    if (!parent || !container.contains(parent)) break;
    if (parent !== container) {
      x += parent.clientLeft;
      y += parent.clientTop;
    }
    cur = parent;
  }

  return {
    x,
    y,
    width: el.offsetWidth,
    height: el.offsetHeight,
  };
}

/**
 * Animates a background pill or bottom underline between active items inside `containerRef`
 * using GSAP transforms/dimensions, snapping cleanly on first paint, resizes, and reduced motion.
 */
export function useSlidingIndicator(
  containerRef: RefObject<HTMLElement | null>,
  activeSelector: string,
  deps: readonly unknown[],
  options: SlidingIndicatorOptions = {},
): RefObject<HTMLSpanElement | null> {
  const indicatorRef = useRef<HTMLSpanElement | null>(null);
  const initializedRef = useRef(false);
  const lastKeyRef = useRef<string | null>(null);

  const duration = options.duration ?? 0.22;
  const ease = options.ease ?? "power3.out";
  const observeAttributes = options.observeAttributes ?? false;
  const bottomBar = options.bottomBar ?? false;
  const barHeight = options.barHeight ?? 2;

  useLayoutEffect(() => {
    const container = containerRef.current;
    const indicator = indicatorRef.current;
    if (!container || !indicator) return;

    const sync = (animate: boolean) => {
      const active = container.querySelector<HTMLElement>(activeSelector);
      if (!active || active.offsetWidth === 0 || active.offsetHeight === 0) {
        gsap.killTweensOf(indicator);
        gsap.set(indicator, { autoAlpha: 0 });
        initializedRef.current = false;
        lastKeyRef.current = null;
        return;
      }

      const box = measureRelativeTo(active, container);
      const targetX = box.x;
      const targetY = bottomBar ? box.y + box.height - barHeight : box.y;
      const targetW = box.width;
      const targetH = bottomBar ? barHeight : box.height;
      const geometryKey = `${targetX}:${targetY}:${targetW}:${targetH}`;

      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia(REDUCED_MOTION_QUERY).matches;

      if (!initializedRef.current || !animate || reduced) {
        gsap.killTweensOf(indicator);
        gsap.set(indicator, {
          x: targetX,
          y: targetY,
          width: targetW,
          height: targetH,
          autoAlpha: 1,
        });
        initializedRef.current = true;
        lastKeyRef.current = geometryKey;
        return;
      }

      if (lastKeyRef.current === geometryKey) return;
      lastKeyRef.current = geometryKey;

      gsap.to(indicator, {
        x: targetX,
        y: targetY,
        width: targetW,
        height: targetH,
        autoAlpha: 1,
        duration,
        ease,
        overwrite: "auto",
      });
    };

    sync(true);

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => sync(false))
        : null;
    resizeObserver?.observe(container);

    const mutationObserver =
      observeAttributes && typeof MutationObserver !== "undefined"
        ? new MutationObserver(() => sync(true))
        : null;
    mutationObserver?.observe(container, {
      subtree: true,
      attributes: true,
      attributeFilter: ["data-state", "aria-selected", "aria-pressed", "aria-current"],
    });

    return () => {
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
      gsap.killTweensOf(indicator);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSelector, bottomBar, barHeight, duration, ease, observeAttributes, ...deps]);

  return indicatorRef;
}
