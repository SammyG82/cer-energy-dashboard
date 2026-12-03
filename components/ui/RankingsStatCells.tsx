import StatCard from "@/components/ui/StatCard";
import { fmtEvSales, dn } from "@/lib/data";
import type { EvRow } from "@/lib/data";

export interface RankingsStats {
  total: number;
  leader: EvRow | undefined;
  topN: number;
  isProjected: boolean;
}

interface Props {
  stats: RankingsStats | null;
}

/** The "Leader / Leader Share / Total Sales" StatCards shared by EvShareChart's internal
 * row (Landing preview) and EvForecastClient's side panel (full page) — same content and
 * order in both places, so a future label/order change only has to happen once. */
export default function RankingsStatCells({ stats }: Props) {
  const prefix = stats?.isProjected ? "Projected " : "";
  return (
    <>
      <StatCard variant="bare" size="xl"
        label={`${prefix}Leader`}
        value={stats?.leader ? dn(stats.leader.region_country) : "—"} />
      <StatCard variant="bare" size="xl"
        label={`${prefix}Leader Share of Top ${stats?.topN ?? 20}`}
        value={stats?.leader && stats.total ? ((stats.leader.ev_sales / stats.total) * 100).toFixed(0) + "%" : "—"} />
      <StatCard variant="bare" size="xl"
        label={`${prefix}Total Sales of Top ${stats?.topN ?? 20}`}
        value={stats ? fmtEvSales(stats.total) : "—"} />
    </>
  );
}
