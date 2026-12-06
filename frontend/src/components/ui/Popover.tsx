import * as Primitive from "@radix-ui/react-popover";

export const Popover = Primitive.Root;
export const PopoverTrigger = Primitive.Trigger;
export const PopoverClose = Primitive.Close;

export function PopoverContent(props: React.ComponentProps<typeof Primitive.Content>) {
  return (
    <Primitive.Portal>
      <Primitive.Content align="end" sideOffset={8} collisionPadding={12} className="ui-popover brief-no-print" {...props} />
    </Primitive.Portal>
  );
}
