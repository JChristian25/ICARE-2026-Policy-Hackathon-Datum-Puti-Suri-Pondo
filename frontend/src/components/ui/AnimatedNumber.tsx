import { useLayoutEffect, useRef } from "react";
import gsap from "gsap";
import { cn } from "../../lib/utils";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

interface AnimatedNumberProps {
  value: number | null | undefined;
  formatter: (n: number) => string;
  fallback?: string;
  className?: string;
  duration?: number;
}

export function AnimatedNumber({
  value,
  formatter,
  fallback,
  className,
  duration = 0.24,
}: AnimatedNumberProps) {
  const spanRef = useRef<HTMLSpanElement>(null);
  const formatterRef = useRef(formatter);
  formatterRef.current = formatter;

  const initializedRef = useRef(false);
  const lastPropRef = useRef<number | null | undefined>(undefined);
  const displayedRef = useRef<number | null>(null);
  const tweenRef = useRef<gsap.core.Tween | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    const el = spanRef.current;
    if (!el) return;

    const nextFinite =
      value != null && Number.isFinite(Number(value)) ? Number(value) : null;
    const formatCurrent = (n: number | null) =>
      n === null ? (fallback ?? formatterRef.current(value as number)) : formatterRef.current(n);

    if (!initializedRef.current) {
      el.textContent = formatCurrent(nextFinite);
      displayedRef.current = nextFinite;
      lastPropRef.current = value;
      initializedRef.current = true;
      return;
    }

    if (Object.is(lastPropRef.current, value)) {
      return;
    }
    lastPropRef.current = value;

    const triggerFlash = () => {
      el.classList.remove("is-flash");
      void el.offsetWidth;
      el.classList.add("is-flash");
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
      flashTimerRef.current = window.setTimeout(() => {
        el.classList.remove("is-flash");
        flashTimerRef.current = null;
      }, 340);
    };

    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia(REDUCED_MOTION_QUERY).matches;
    const prevFinite = displayedRef.current;

    if (
      prevFinite === null ||
      nextFinite === null ||
      prevFinite === nextFinite ||
      reduced
    ) {
      tweenRef.current?.kill();
      tweenRef.current = null;
      el.textContent = formatCurrent(nextFinite);
      displayedRef.current = nextFinite;
      if (nextFinite !== null && prevFinite !== nextFinite) {
        triggerFlash();
      }
      return;
    }

    tweenRef.current?.kill();
    const proxy = { v: prevFinite };
    triggerFlash();

    tweenRef.current = gsap.to(proxy, {
      v: nextFinite,
      duration,
      ease: "power2.out",
      overwrite: "auto",
      onUpdate: () => {
        displayedRef.current = proxy.v;
        if (spanRef.current) {
          spanRef.current.textContent = formatterRef.current(proxy.v);
        }
      },
      onComplete: () => {
        displayedRef.current = nextFinite;
        tweenRef.current = null;
        if (spanRef.current) {
          spanRef.current.textContent = formatterRef.current(nextFinite);
        }
      },
    });
  }, [value, fallback, duration]);

  useLayoutEffect(() => {
    return () => {
      tweenRef.current?.kill();
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  return <span ref={spanRef} className={cn("animated-num", className)} />;
}
