import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

interface Props extends HTMLAttributes<HTMLDivElement> {
  tom?: "branco" | "ambar" | "verde" | "rose" | "violet" | "escuro";
}

const TONS: Record<string, string> = {
  branco: "bg-white",
  ambar: "bg-amber-100",
  verde: "bg-emerald-100",
  rose: "bg-rose-100",
  violet: "bg-violet-100",
  escuro: "bg-zinc-950 text-white",
};

export function UiPanel({ tom = "branco", className, ...props }: Props) {
  return <div className={cn("nb-panel min-w-0 rounded-2xl", TONS[tom], className)} {...props} />;
}
