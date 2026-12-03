import StatCard from "@/components/ui/StatCard";
import { fmtKbd, type OilExplorerStats } from "@/components/charts/OilForecastChart";

interface Props {
  stats: OilExplorerStats | null;
}

/** The stat cells rendered in EvGdpImpactClient's side panel (EV Impact page),
 * kept separate from OilForecastChart so the oil-explorer stats layout can evolve
 * without touching the chart component. */
export default function OilExplorerStatCells({ stats }: Props) {
  const prefix = stats?.isForecast ? "Projected " : "";

  if (stats?.datasetLabel === "Net Trade (KBD)") {
    // A selection can mix net importers and net exporters (e.g. the "Europe" preset, or
    // "All Countries"), not just one or the other. showImporter/showExporter decide which
    // side(s) get a row: a single-sided selection only shows its own side (unchanged from
    // before), and a mixed selection shows both, grouped by side (each side's total, leader,
    // and share together) so a number never sits more than one card away from the name and
    // share percentage it belongs to.
    const showImporter = stats.netDeficit > 0;
    const showExporter = stats.netSurplus > 0;
    if (!showImporter && !showExporter) {
      return <StatCard variant="bare" size="xl" label="Net Trade" value="Balanced, no net importers or exporters" />;
    }
    return (
      <>
        {showImporter && (
          <>
            <StatCard variant="bare" size="xl"
              label={`${prefix}Import Deficit (${stats.netImporterYear})`}
              value={stats.netDeficit > 0 ? fmtKbd(stats.netDeficit) : "—"} />
            <StatCard variant="bare" size="xl" label={`${prefix}Largest Net Importer`} value={stats.netImporterName ?? "—"} />
            <StatCard variant="bare" size="xl"
              label={`${prefix}Largest Net Importer Share`}
              value={stats.netImporterSharePct != null ? `${stats.netImporterSharePct.toFixed(0)}%` : "—"} />
          </>
        )}
        {showExporter && (
          <>
            <StatCard variant="bare" size="xl"
              label={`${prefix}Export Surplus (${stats.netExporterYear})`}
              value={stats.netSurplus > 0 ? fmtKbd(stats.netSurplus) : "—"} />
            <StatCard variant="bare" size="xl" label={`${prefix}Largest Net Exporter`} value={stats.netExporterName ?? "—"} />
            <StatCard variant="bare" size="xl"
              label={`${prefix}Largest Net Exporter Share`}
              value={stats.netExporterSharePct != null ? `${stats.netExporterSharePct.toFixed(0)}%` : "—"} />
          </>
        )}
      </>
    );
  }

  return (
    <>
      <StatCard variant="bare" size="xl" label={`${prefix}Leader`} value={stats?.leaderName ?? "—"} />
      <StatCard variant="bare" size="xl" label={`${prefix}Leader Share`}
        value={stats?.leaderSharePct != null ? `${stats.leaderSharePct.toFixed(0)}%` : "—"} />
      <StatCard variant="bare" size="xl"
        label={`${prefix}Total ${stats?.datasetLabel === "Oil Exports (KBD)" ? "Exports" : "Imports"} of Selected Countries${stats ? ` (${stats.year})` : ""}`}
        value={stats ? fmtKbd(stats.total) : "—"} />
    </>
  );
}
