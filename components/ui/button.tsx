import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
const buttonVariants = cva("inline-flex items-center justify-center gap-2 rounded-lg px-4 min-h-12 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 disabled:opacity-50 disabled:pointer-events-none", {
  variants: { variant: { default: "bg-amber-500 text-slate-950 hover:bg-amber-400", outline: "border border-border bg-card hover:bg-muted text-foreground" } },
  defaultVariants: { variant: "default" }
});
export function Button({ className, variant, ...props }: ComponentProps<"button"> & VariantProps<typeof buttonVariants>) {
  return <button className={cn(buttonVariants({ variant }),className)} {...props}/>;
}
