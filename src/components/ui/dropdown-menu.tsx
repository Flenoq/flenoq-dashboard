import * as Menu from "@radix-ui/react-dropdown-menu";
import type { ReactNode } from "react";

export function DropdownMenu({ trigger, children, label }: { trigger: ReactNode; children: ReactNode; label: string }) {
  return <Menu.Root><Menu.Trigger asChild><button type="button" className="sidebar-dropdown-trigger" aria-label={label}>{trigger}</button></Menu.Trigger>
    <Menu.Portal><Menu.Content className="ui-dropdown-content" side="bottom" align="start" sideOffset={6} collisionPadding={10}>
      {children}
    </Menu.Content></Menu.Portal>
  </Menu.Root>;
}
export const DropdownItem = Menu.Item;
export const DropdownLabel = Menu.Label;
export const DropdownSeparator = Menu.Separator;
