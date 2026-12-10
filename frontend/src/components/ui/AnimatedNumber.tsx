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
  duration = 0.32,
}: AnimatedNumberProps) {
  const rootRef = useRef<HTMLSpanElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const next = value != null && Number.isFinite(value) ? value : null;
  const formatted = next == null ? (fallback ?? formatter(value as number)) : formatter(next);
  const initialText = useRef(formatted);
  const formatterRef = useRef(formatter);
  formatterRef.current = formatter;
  const displayed = useRef(next);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const text = textRef.current;
    if (!root || !text) return;

    const motion = window.matchMedia(REDUCED_MOTION_QUERY);
    const previous = displayed.current;
    const showFinal = () => {
      displayed.current = next;
      if (text.textContent !== formatted) text.textContent = formatted;
      root.dataset.widthText = formatted;
    };

    if (previous == null || next == null || previous === next || motion.matches || duration <= 0) {
      showFinal();
      return;
    }

    const previousText = text.textContent ?? "";
    root.dataset.widthText = previousText.length > formatted.length ? previousText : formatted;
    const proxy = { value: previous };
    const tween = gsap.to(proxy, {
      value: next,
      duration,
      ease: "power2.out",
      onUpdate: () => {
        displayed.current = proxy.value;
        const frame = formatterRef.current(proxy.value);
        if (text.textContent !== frame) text.textContent = frame;
      },
      onComplete: showFinal,
    });

    const updateMotion = () => {
      if (motion.matches) {
        tween.kill();
        showFinal();
      }
    };
    motion.addEventListener("change", updateMotion);
    return () => {
      motion.removeEventListener("change", updateMotion);
      tween.kill();
    };
  }, [next, formatted, duration]);

  return (
    <span ref={rootRef} className={cn("animated-num", className)} data-width-text={initialText.current}>
      <span ref={textRef}>{initialText.current}</span>
    </span>
  );
}
