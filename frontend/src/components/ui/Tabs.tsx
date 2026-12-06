import * as Primitive from "@radix-ui/react-tabs";

export const Tabs = Primitive.Root;
export const TabsPanel = Primitive.Content;

export function TabsList(props: React.ComponentProps<typeof Primitive.List>) {
  return <Primitive.List className="ui-tabs-list" {...props} />;
}

export function TabsTab(props: React.ComponentProps<typeof Primitive.Trigger>) {
  return <Primitive.Trigger className="ui-tabs-tab" {...props} />;
}
