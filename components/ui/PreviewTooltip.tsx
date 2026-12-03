import type { CSSProperties } from "react";
import ColorDot from "@/components/ui/ColorDot";

export interface PreviewTooltipEntry {
  key: string;
  label: string;
  value: string;
  color: string;
}

interface Props {
  year: number;
  isForecast: boolean;
  entries: PreviewTooltipEntry[];
  footer?: string;
  style?: CSSProperties;
}

export function ForecastStatusRow({ isForecast }: { isForecast: boolean }) {
  return (
    <p className="text-[11px] text-muted mb-1.5 pb-1.5 border-b border-neutral-200">
      {isForecast ? "Forecast" : "Historical"}
    </p>
  );
}

export default function PreviewTooltip({ year, isForecast, entries, footer, style }: Props) {
  return (
    <div
      aria-hidden="true"
      className="absolute px-2.5 py-2 min-w-[176px] pointer-events-none border bg-white border-neutral-300 text-[11px] leading-normal"
      style={style}
    >
      <p className="text-xs font-bold tabular-nums text-neutral-900 mb-1">{year}</p>
      <ForecastStatusRow isForecast={isForecast} />
      {entries.map(({ key, label, value, color }) => (
        <div key={key} className="flex items-center gap-1.5 py-[1.5px]">
          <ColorDot color={color} className="w-2 h-2" />
          <span className="text-muted">{label}</span>
          <span className="ml-auto text-neutral-900 font-bold pl-2.5 tabular-nums">
            {value}
          </span>
        </div>
      ))}
      {footer && (
        <p className="text-muted mt-1.5 pt-1.5 border-t border-neutral-200">{footer}</p>
      )}
    </div>
  );
}
