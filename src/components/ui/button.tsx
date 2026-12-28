import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";

const variants = cva("inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--teal)] disabled:pointer-events-none disabled:opacity-50", {
  variants: {
    variant: {
      default: "bg-[var(--teal)] text-white hover:bg-[var(--teal-hover)]",
      outline: "border border-[var(--border)] bg-white text-[var(--navy)] hover:bg-[var(--mist)]",
      ghost: "text-[#2b4458] hover:bg-[var(--secondary)] hover:text-[var(--navy)]",
    },
    size: { default: "h-9 px-3.5", sm: "h-8 px-3", icon: "h-9 w-9", "icon-sm": "h-7 w-7" },
  },
  defaultVariants: { variant: "default", size: "default" },
});
type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof variants> & { asChild?: boolean };
export function Button({ className, variant, size, asChild, ...props }: Props) {
  const Component = asChild ? Slot : "button";
  return <Component className={cn(variants({ variant, size }), className)} {...props} />;
}
