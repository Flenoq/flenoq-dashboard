import type { InputHTMLAttributes } from "react";
import { cn } from "../../lib/utils";
export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn("h-9 w-full rounded-lg border border-[var(--border)] bg-white px-3 text-sm text-[var(--navy)] placeholder:text-[#6b8090] focus-visible:outline-2 focus-visible:outline-[var(--teal)]", className)} {...props} />;
}
