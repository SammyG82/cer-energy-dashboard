import type { ReactNode } from "react";

export interface StatCardProps {
  label: string;
  value: ReactNode;
  sub?: string;
  accent?: "blue" | "teal" | "amber";
  size?: "xl" | "2xl";
  /** "boxed" (default): self-contained bordered panel, used standalone. "bare": no own border —
   * for use inside a parent that supplies shared border-y + divide-x/y (a continuous stat bar). */
  variant?: "boxed" | "bare";
}

const accentMap = {
  blue:  "text-navy-700",
  teal:  "text-neutral-900",
  amber: "text-gold-700",
};

export default function StatCard({ label, value, sub, accent = "blue", size = "2xl", variant = "boxed" }: StatCardProps) {
  return (
    <div className={variant === "bare" ? "px-3.5 py-2.5" : "p-4 border bg-white border-neutral-300"}>
      <p className={`font-medium uppercase tracking-wider mb-1 text-muted ${size === "xl" ? "text-[10.5px]" : "text-xs"}`}>{label}</p>
      <p className={`${size === "xl" ? "text-[13px] sm:text-[15px]" : "text-xl sm:text-2xl"} leading-none font-bold tabular-nums break-words ${variant === "bare" ? "text-neutral-900" : accentMap[accent]}`}>{value}</p>
      {sub && <p className={`mt-1 ${size === "xl" ? "text-xs" : "text-sm"} text-neutral-600`}>{sub}</p>}
    </div>
  );
}
