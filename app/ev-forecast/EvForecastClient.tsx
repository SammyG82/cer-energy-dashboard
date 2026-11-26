"use client";

import { useState, useMemo, type ReactNode } from "react";
import dynamic from "next/dynamic";
import StatCard from "@/components/ui/StatCard";
import { fetchEvData, fetchEvSales, fmtEvSales, dn, AGGREGATES, TOP_5_MARKETS } from "@/lib/data";
import type { EvRow } from "@/lib/data";
import ErrorMessage from "@/components/ui/ErrorMessage";
import LoadingPlaceholder from "@/components/ui/LoadingPlaceholder";
import ErrorBoundary from "@/components/ui/ErrorBoundary";
import PinnedPanel, { PinnedPanelShell, PinnedPanelHeader, type PinnedPanelData } from "@/components/ui/PinnedPanel";
import RankingsStatCells, { type RankingsStats } from "@/components/ui/RankingsStatCells";
import type { Pinned as TrendPinned, TrendStats } from "@/components/charts/EvTrendChart";
import { useDataFetch, useEvForecastBoundary, useHashScroll, STAT_BAR_CLASS } from "@/lib/ui-utils";
import ChartLoader from "@/components/ui/ChartLoader";
import SourceNote from "@/components/ui/SourceNote";
import ChartHeading from "@/components/ui/ChartHeading";

const yoyColorClass = (yoy: number) => (yoy >= 0 ? "text-green-700" : "text-red-600");
const STAT_PANEL_CLASS = `flex flex-col divide-y ${STAT_BAR_CLASS}`;

const EvForecastChart = dynamic(() => import("@/components/charts/EvForecastChart"), { ssr: false, loading: ChartLoader });
const EvShareChart    = dynamic(() => import("@/components/charts/EvShareChart"),    { ssr: false, loading: ChartLoader });
const EvTrendChart    = dynamic(() => import("@/components/charts/EvTrendChart"),    { ssr: false, loading: ChartLoader });

function EvForecastHeader() {
  return (
    <div className="max-w-[1060px] mx-auto px-4 sm:px-8">
      <div className="pt-[34px] pb-7 mb-9 border-b border-neutral-900">
        <h1 className="text-[clamp(1.9rem,1.3rem+2.2vw,2.7rem)] font-bold tracking-[-0.01em] text-neutral-900">EV Forecast</h1>
        <p className="mt-2.5 max-w-[62ch] text-base leading-[1.6] text-muted">
          Historical battery electric vehicle (BEV) sales from 2010 across 50+ countries.
          The Rankings and Trend charts use the International Energy Agency&apos;s (IEA)
          Stated Policies Scenario (STEPS) projections through 2035, while the Projections
          chart uses CER&apos;s own independent S-curve model. BEV adoption is accelerating
          worldwide, and this page tracks which countries are leading that shift and how
          fast it&apos;s expected to continue.
        </p>
      </div>
    </div>
  );
}

interface SectionProps {
  id: string;
  title: string;
  subtitle: string;
  source: string;
  statPanel: ReactNode;
  children: ReactNode;
}

function Section({ id, title, subtitle, source, statPanel, children }: SectionProps) {
  return (
    <section id={id} className="scroll-mt-24 pt-11 first:pt-2">
      <ChartHeading level={2} title={title} subtitle={subtitle} />
      <ErrorBoundary>
        <div className="grid grid-cols-1 min-[860px]:grid-cols-[1fr_280px] gap-7 min-[860px]:gap-10">
          {children}
          <div>{statPanel}</div>
        </div>
      </ErrorBoundary>
      <SourceNote>{source}</SourceNote>
    </section>
  );
}

export default function EvForecastClient() {
  const { data, error } = useDataFetch<EvRow[]>(fetchEvData, []);
  const { data: salesData, error: salesError } = useDataFetch<EvRow[]>(fetchEvSales, []);
  const [hoveredYear, setHoveredYear] = useState<number | null>(null);
  const [selectedRegions, setSelectedRegions] = useState<string[]>(TOP_5_MARKETS);
  const [rankingsStats, setRankingsStats] = useState<RankingsStats | null>(null);
  const [trendStats, setTrendStats] = useState<TrendStats | null>(null);
  const [projectionsPinned, setProjectionsPinned] = useState<PinnedPanelData | null>(null);
  const [trendPinned, setTrendPinned] = useState<TrendPinned | null>(null);

  useHashScroll(
    (hash) => {
      const byCountry   = !!document.getElementById("ev-sales-by-country")?.querySelector("svg > g");
      const projections = !!document.getElementById("ev-sales-projections")?.querySelector("svg > g");
      if (hash === "#ev-sales-over-time") return byCountry && projections && !!document.getElementById("ev-sales-over-time")?.querySelector("svg > g");
      if (hash === "#ev-sales-projections") return byCountry && projections;
      return byCountry;
    },
    (data.length > 0 || !!error) && (salesData.length > 0 || !!salesError)
  );

  const worldRows = useMemo(() => data.filter((d) => d.region_country === "World"), [data]);
  const forecastBoundary = useEvForecastBoundary(data);

  const effectiveYear = useMemo(() => {
    if (hoveredYear !== null) return hoveredYear;
    const maxActual = worldRows.filter((d) => d.type === "Actual").reduce((max, d) => Math.max(max, d.year), 0);
    return maxActual || (isFinite(forecastBoundary) ? forecastBoundary - 1 : 2024);
  }, [hoveredYear, worldRows, forecastBoundary]);

  const isProjected = effectiveYear >= forecastBoundary;
  const projectedPrefix = isProjected ? "Projected " : "";

  const globalSales = useMemo(() => worldRows.find((d) => d.year === effectiveYear)?.ev_sales ?? null, [worldRows, effectiveYear]);
  const prevSales = useMemo(() => worldRows.find((d) => d.year === effectiveYear - 1)?.ev_sales ?? null, [worldRows, effectiveYear]);
  const yoyGrowth = useMemo(() => (globalSales !== null && prevSales !== null && prevSales > 0) ? ((globalSales - prevSales) / prevSales) * 100 : null, [globalSales, prevSales]);
  const marketLeader = useMemo(() => {
    return data
      .filter((d) => d.year === effectiveYear && !AGGREGATES.has(d.region_country) && selectedRegions.includes(d.region_country))
      .sort((a, b) => b.ev_sales - a.ev_sales)[0]?.region_country ?? null;
  }, [data, effectiveYear, selectedRegions]);

  return (
    <div className="transition-colors duration-300 bg-white">
      <EvForecastHeader />
      <div className="max-w-[1060px] mx-auto px-4 sm:px-8 pb-16">

        <Section
          id="ev-sales-by-country"
          title="EV Sales Rankings (Top 20 Countries)"
          subtitle="Ranking reflects annual new EV registrations by country. Drag the slider to see how the top 20 reorders and rescales by year. Hover any bar for exact values."
          source="International Energy Agency (IEA) Global EV Outlook 2025 for recorded sales. The forecast uses IEA's Stated Policies Scenario (STEPS) projections."
          statPanel={
            <div className={STAT_PANEL_CLASS}>
              <RankingsStatCells stats={rankingsStats} />
            </div>
          }
        >
          {salesData.length > 0 ? (
            <EvShareChart data={salesData} hideStatsRow onStatsChange={setRankingsStats} />
          ) : salesError ? (
            <ErrorMessage message={salesError} />
          ) : (
            <LoadingPlaceholder text="Loading data…" />
          )}
        </Section>

        <Section
          id="ev-sales-projections"
          title="EV Sales Projections"
          subtitle="Compare projected EV growth paths across markets. Hover to see values for any year."
          source="IEA Global EV Outlook 2025 for recorded sales. The forecast is CER's own logistic S-curve fit to historical battery electric vehicle (BEV) sales, constrained to 1.2–10× the observed peak."
          statPanel={
            <div className="flex flex-col gap-5">
              <div className={STAT_PANEL_CLASS}>
                <StatCard variant="bare" size="xl"
                  label={`${projectedPrefix}Market Leader (${effectiveYear})`}
                  value={marketLeader !== null ? dn(marketLeader) : "—"} />
                <StatCard variant="bare" size="xl"
                  label={`${projectedPrefix}Global EV Sales (${effectiveYear})`}
                  value={globalSales !== null ? fmtEvSales(globalSales) : "—"} />
                <StatCard variant="bare" size="xl"
                  label={`${projectedPrefix}YoY Growth (${effectiveYear - 1}→${effectiveYear})`}
                  value={yoyGrowth !== null ? (
                    <span className={yoyColorClass(yoyGrowth)}>
                      {yoyGrowth >= 0 ? "+" : ""}{yoyGrowth.toFixed(1)}%
                    </span>
                  ) : "—"} />
              </div>
              <PinnedPanel data={projectionsPinned} emptyText="Tap or hover the chart to explore values by year" />
            </div>
          }
        >
          {data.length > 0 ? (
            <EvForecastChart data={data} onYearChange={setHoveredYear} onSelectionChange={setSelectedRegions} onPinnedChange={setProjectionsPinned} />
          ) : error ? (
            <ErrorMessage message={error} />
          ) : (
            <LoadingPlaceholder text="Loading data…" />
          )}
        </Section>

        <Section
          id="ev-sales-over-time"
          title="EV Sales Over Time"
          subtitle="Pick a country to see its EV sales history and projected growth through 2035."
          source="IEA Global EV Outlook 2025 for recorded sales. The forecast uses IEA's Stated Policies Scenario (STEPS) projections."
          statPanel={
            <div className="flex flex-col gap-5">
              <div className={STAT_PANEL_CLASS}>
                <StatCard variant="bare" size="xl"
                  label={`${trendStats?.latest?.year ?? "—"} Sales`}
                  value={trendStats?.latest ? fmtEvSales(trendStats.latest.ev_sales) : "—"} />
                <StatCard variant="bare" size="xl" label="Compound Annual Growth Rate (CAGR)"
                  value={trendStats?.cagr ? `${trendStats.cagr}%` : "—"} />
                <StatCard variant="bare" size="xl" label="2030 Forecast"
                  value={trendStats?.forecast2030 ? fmtEvSales(trendStats.forecast2030.ev_sales) : "—"} />
                <StatCard variant="bare" size="xl" label="Historical Peak Year"
                  value={trendStats?.peak ? String(trendStats.peak.year) : "—"} />
              </div>
              <PinnedPanelShell emptyText="Tap or hover the chart to explore sales by year">
                {trendPinned && (
                  <>
                    <PinnedPanelHeader year={trendPinned.year} isForecast={trendPinned.isForecast} />
                    <div className="px-4 py-3 flex flex-col gap-1">
                      <p className="text-xl font-bold text-navy-700">
                        {fmtEvSales(trendPinned.sales)} <span className="text-sm font-normal text-muted">electric vehicles sold</span>
                      </p>
                      {trendPinned.yoy !== null && (
                        <p className={`text-sm font-semibold ${yoyColorClass(trendPinned.yoy)}`}>
                          {trendPinned.yoy >= 0 ? "↑" : "↓"} {Math.abs(trendPinned.yoy).toFixed(1)}% vs previous year
                        </p>
                      )}
                    </div>
                  </>
                )}
              </PinnedPanelShell>
            </div>
          }
        >
          {salesData.length > 0 ? (
            <EvTrendChart data={salesData} onStatsChange={setTrendStats} onPinnedChange={setTrendPinned} />
          ) : salesError ? (
            <ErrorMessage message={salesError} />
          ) : (
            <LoadingPlaceholder text="Loading data…" />
          )}
        </Section>

      </div>
    </div>
  );
}
