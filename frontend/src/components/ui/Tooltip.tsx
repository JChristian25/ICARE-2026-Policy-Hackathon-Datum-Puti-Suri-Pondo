import { Slot } from "@radix-ui/react-slot";
import * as Primitive from "@radix-ui/react-tooltip";
import type { ComponentProps, ReactElement, ReactNode } from "react";

function TriggerSlot({ "data-state": _tooltipState, ...props }: ComponentProps<typeof Slot> & { "data-state"?: string }) {
  // Radix tabs and other controls use data-state for their own styling.
  return <Slot {...props} />;
}

export function TooltipProvider({ children }: { children: ReactNode }) {
  return (
    <Primitive.Provider delayDuration={150} skipDelayDuration={250}>
      {children}
    </Primitive.Provider>
  );
}

export function Tooltip({ children, content }: { children: ReactElement; content: ReactNode }) {
  return (
    <Primitive.Root>
      <Primitive.Trigger asChild>
        <TriggerSlot>{children}</TriggerSlot>
      </Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content className="ui-tooltip brief-no-print" sideOffset={6} collisionPadding={12}>
          {content}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
