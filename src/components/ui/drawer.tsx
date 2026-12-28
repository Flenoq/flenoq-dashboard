import { Drawer as DrawerPrimitive } from "vaul";
import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";

export function Drawer(props: ComponentProps<typeof DrawerPrimitive.Root>) {
  return <DrawerPrimitive.Root {...props} />;
}
export function DrawerContent({ className, children, ...props }: ComponentProps<typeof DrawerPrimitive.Content>) {
  return <DrawerPrimitive.Portal>
    <DrawerPrimitive.Overlay className="drawer-overlay" />
    <DrawerPrimitive.Content className={cn("drawer-content", className)} {...props}>{children}</DrawerPrimitive.Content>
  </DrawerPrimitive.Portal>;
}
export const DrawerTitle = DrawerPrimitive.Title;
export const DrawerDescription = DrawerPrimitive.Description;
export const DrawerClose = DrawerPrimitive.Close;
