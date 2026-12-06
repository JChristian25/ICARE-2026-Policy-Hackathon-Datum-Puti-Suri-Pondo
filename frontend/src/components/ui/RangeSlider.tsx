import { useState, type ComponentProps, type CSSProperties } from "react";
import { cn } from "../../lib/utils";

interface RangeSliderProps extends Omit<ComponentProps<"input">, "type"> {
  min: number;
  max: number;
  value: number;
}

export function RangeSlider({
  min,
  max,
  value,
  className,
  style,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  onBlur,
  ...props
}: RangeSliderProps) {
  const [dragging, setDragging] = useState(false);
  const span = max - min;
  const pct = span > 0 ? Math.min(100, Math.max(0, ((value - min) / span) * 100)) : 0;

  return (
    <input
      type="range"
      min={min}
      max={max}
      value={value}
      data-dragging={dragging ? "true" : undefined}
      className={cn("ui-range-slider", className)}
      style={{ ...style, "--range-pct": `${pct}%` } as CSSProperties}
      onPointerDown={(e) => {
        setDragging(true);
        onPointerDown?.(e);
      }}
      onPointerUp={(e) => {
        setDragging(false);
        onPointerUp?.(e);
      }}
      onPointerCancel={(e) => {
        setDragging(false);
        onPointerCancel?.(e);
      }}
      onBlur={(e) => {
        setDragging(false);
        onBlur?.(e);
      }}
      {...props}
    />
  );
}
