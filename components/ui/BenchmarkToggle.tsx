import { TOGGLE_BUTTON_ACTIVE_CLASS, TOGGLE_BUTTON_INACTIVE_CLASS } from "@/lib/ui-utils";

export type Benchmark = "brent" | "wti";

export function benchmarkLabel(b: Benchmark): string {
  return b === "brent" ? "Brent" : "WTI";
}

interface Props {
  value: Benchmark;
  onChange: (value: Benchmark) => void;
  label?: string;
}

/**
 * Shared Brent/WTI pill toggle. Uses a plain aria-label rather than a hardcoded
 * aria-labelledby id, since this component renders more than once on the same page
 * (EV Oil Savings and Historical Oil Prices each have their own instance).
 */
export default function BenchmarkToggle({ value, onChange, label = "Price Benchmark" }: Props) {
  return (
    <div role="group" aria-label={label} className="flex gap-2">
      {(["brent", "wti"] as const).map((b) => (
        <button
          key={b}
          type="button"
          onClick={() => onChange(b)}
          aria-pressed={value === b}
          className={`flex-1 text-sm font-semibold py-2 rounded-lg border transition-colors focus:outline-none focus:ring-2 focus:ring-slate-500 ${
            value === b ? TOGGLE_BUTTON_ACTIVE_CLASS : TOGGLE_BUTTON_INACTIVE_CLASS
          }`}
        >
          {benchmarkLabel(b)}
        </button>
      ))}
    </div>
  );
}
