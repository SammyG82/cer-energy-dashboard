"use client";

/**
 * Explains the shaded confidence-interval band — the one piece of chart encoding nothing
 * else communicates. Historical-vs-forecast is already shown via the in-chart "Forecast →"
 * boundary marker.
 */
export default function ChartLegend() {
  return (
    <div className="flex justify-end text-xs text-muted">
      <ul role="list" className="flex items-center gap-4 list-none m-0 p-0">
        <li className="flex items-center gap-1.5">
          <span className="block w-4 h-2.5 rounded-sm bg-current opacity-20" aria-hidden="true" />
          95% CI
        </li>
      </ul>
    </div>
  );
}
