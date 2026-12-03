"use client";

/**
 * Explains the shaded confidence-interval band — the one piece of chart encoding nothing
 * else communicates. Historical-vs-forecast is already shown via the in-chart "Forecast →"
 * boundary marker.
 */
export default function ChartLegend() {
  return (
    // The x-axis's last tick label (e.g. "2030") is centered on the plot's right edge, which
    // is inset from the container by OilForecastChart's own margin.right (92px at desktop
    // widths, reserved for the "China"-style leader callout past the last data point) minus
    // about half the tick label's own text width — pr-20 (80px) approximates that net inset.
    <div className="flex justify-end pr-20 text-xs text-muted">
      <ul role="list" className="flex items-center gap-4 list-none m-0 p-0">
        <li className="flex items-center gap-1.5">
          <span className="block w-4 h-2.5 rounded-sm bg-current opacity-20" aria-hidden="true" />
          95% CI
        </li>
      </ul>
    </div>
  );
}
