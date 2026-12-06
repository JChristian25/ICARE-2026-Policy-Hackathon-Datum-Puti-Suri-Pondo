import { useRef, type ComponentProps } from "react";
import { cn } from "../../lib/utils";
import { useSlidingIndicator } from "../../lib/useSlidingIndicator";

interface SegmentedControlProps extends ComponentProps<"div"> {
  activeKey?: string | number | null;
}

export function SegmentedControl({
  activeKey,
  className,
  children,
  ...props
}: SegmentedControlProps) {
  const groupRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useSlidingIndicator(
    groupRef,
    'button[aria-pressed="true"]',
    [activeKey],
    { observeAttributes: true, duration: 0.2 },
  );

  return (
    <div
      ref={groupRef}
      className={cn("segmented-control has-sliding-indicator", className)}
      {...props}
    >
      <span
        ref={indicatorRef}
        className="sliding-indicator segmented-indicator"
        aria-hidden="true"
        role="presentation"
      />
      {children}
    </div>
  );
}
