import { FORECAST_DASH } from "@/lib/ui-utils";

interface Props {
  isForecast: boolean;
  /** "line" (default): solid/dashed swatch echoing a line chart's own forecast encoding.
   * "none": no swatch, for charts with no line to echo (e.g. a bar chart), where the
   * label stands on color alone. */
  swatch?: "line" | "none";
}

// The "line" swatch echoes the chart's own line encoding (solid = recorded, dashed =
// forecast) rather than a generic status dot, so the label reads as a legend key, not a control.
export default function ForecastBadge({ isForecast, swatch = "line" }: Props) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] whitespace-nowrap ${
      isForecast ? "text-gold-700" : "text-muted"
    }`}>
      {swatch === "line" && (
        <svg aria-hidden="true" width="14" height="2" className="shrink-0">
          <line x1="0" y1="1" x2="14" y2="1" stroke="currentColor" strokeWidth="1.5" strokeDasharray={isForecast ? FORECAST_DASH : undefined} />
        </svg>
      )}
      {isForecast ? "Forecast" : "Historical"}
    </span>
  );
}
