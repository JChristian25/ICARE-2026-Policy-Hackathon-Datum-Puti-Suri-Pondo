import { useRef, type ComponentProps } from "react";
import * as Primitive from "@radix-ui/react-tabs";
import { cn } from "../../lib/utils";
import { useSlidingIndicator } from "../../lib/useSlidingIndicator";

export const Tabs = Primitive.Root;
export const TabsPanel = Primitive.Content;

export function TabsList({
  className,
  children,
  ref,
  ...props
}: ComponentProps<typeof Primitive.List>) {
  const localRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useSlidingIndicator(
    localRef,
    '[data-state="active"]',
    [],
    { observeAttributes: true, duration: 0.22 },
  );

  const setRefs = (node: HTMLDivElement | null) => {
    localRef.current = node;
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
  };

  return (
    <Primitive.List
      ref={setRefs}
      className={cn("ui-tabs-list has-sliding-indicator", className)}
      {...props}
    >
      <span
        ref={indicatorRef}
        className="sliding-indicator tabs-indicator"
        aria-hidden="true"
        role="presentation"
      />
      {children}
    </Primitive.List>
  );
}

export function TabsTab(props: ComponentProps<typeof Primitive.Trigger>) {
  return <Primitive.Trigger className="ui-tabs-tab" {...props} />;
}
