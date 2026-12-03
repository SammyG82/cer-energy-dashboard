"use client";

import { memo, useEffect, useRef, useState, useMemo, useCallback, useId } from "react";
import * as d3 from "d3";
import type { OilRow } from "@/lib/data";
import { COUNTRY_COLORS } from "@/lib/data";
import RegionPicker, { PresetItem } from "@/components/ui/RegionPicker";
import { tooltipStyle, useContainerSize, useReportValue, toggleSelection, drawHorizontalGridLines, drawForecastBoundary, drawCrosshair, drawTickDot, useOilForecastBoundary, FORECAST_DASH, useRankedLeader, useRankedLegendEntries, previewHeight, leftAlignYAxisLabels, drawLeaderCallout, DEFAULT_COUNTRY_COLOR, pointerToYear, pickAxisUnit, toPanelEntries } from "@/lib/ui-utils";
import ChartLegend from "@/components/ui/ChartLegend";
import PreviewTooltip from "@/components/ui/PreviewTooltip";
import { type PinnedPanelData } from "@/components/ui/PinnedPanel";
import RankedLegend from "@/components/ui/RankedLegend";
import { OIL_IMPORT_PRESETS } from "@/lib/oil-presets";

const OIL_DISPLAY: Record<string, string> = { Korea: "South Korea" };
const dnOil = (c: string) => OIL_DISPLAY[c] ?? c;

// Net Trade values can be negative (a net importer) - shown as a plain signed number,
// matching the mock, rather than Math.abs() plus a verbal "(net importer)" annotation,
// which reads as noisy/redundant once several same-signed countries are listed together
// (e.g. every row in a "Top 5 Net Importers" selection repeating the same words).
export function fmtKbd(value: number): string {
  const rounded = Math.round(value);
  return `${rounded < 0 ? "-" : ""}${Math.abs(rounded).toLocaleString()} KBD`;
}

const toOilPanelEntries = (entries: { country: string; value: number; color: string }[]) =>
  toPanelEntries(entries, (e) => e.country, dnOil, fmtKbd);

export interface OilExplorerStats {
  datasetLabel: "Oil Imports (KBD)" | "Net Trade (KBD)" | "Oil Exports (KBD)";
  isForecast: boolean;
  year: number;
  total: number;
  leaderName: string | null;
  leaderSharePct: number | null;
  netDeficit: number;
  netSurplus: number;
  netImporterName: string | null;
  netExporterName: string | null;
  /** The largest net importer's/exporter's own share of that side's deficit/surplus total,
   * same role as leaderSharePct above but computed independently for each side, since a
   * mixed selection (e.g. "Europe") shows both sides rather than just the dominant one. */
  netImporterSharePct: number | null;
  netExporterSharePct: number | null;
  /** Each side's own base year, same independent-per-side reasoning as the share fields
   * above — a mixed selection's importer and exporter rows can legitimately land on
   * different years if one side's data has a gap the other doesn't, so each row must show
   * its own year rather than a single shared one. */
  netImporterYear: number;
  netExporterYear: number;
}

interface Props {
  data: OilRow[];
  preview?: boolean;
  datasetLabel?: "Oil Imports (KBD)" | "Net Trade (KBD)" | "Oil Exports (KBD)";
  chartPresets?: PresetItem[];
  statYear?: number;
  onStatsChange?: (stats: OilExplorerStats) => void;
  onPinnedChange?: (pinned: PinnedPanelData | null) => void;
}

interface Pinned {
  year: number;
  isForecast: boolean;
  entries: { country: string; value: number; color: string }[];
}

const PREVIEW_COUNTRIES = ["China", "India", "USA", "Japan", "Korea"];

function OilForecastChart({ data, preview = false, datasetLabel = "Oil Imports (KBD)", chartPresets, statYear, onStatsChange, onPinnedChange }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const clipId = `oil-ci-clip-${useId().replace(/:/g, "-")}`;
  const { width: containerWidth, height: containerHeight } = useContainerSize(containerRef);
  const [pinned, setPinned] = useState<Pinned | null>(null);
  const [previewTooltip, setPreviewTooltip] = useState<Pinned | null>(null);
  const [previewTooltipPos, setPreviewTooltipPos] = useState<{ x: number; y: number } | null>(null);

  const allCountries = useMemo(
    () => Array.from(new Set(data.map((d) => d.Country)))
      .sort((a, b) => (OIL_DISPLAY[a] ?? a).localeCompare(OIL_DISPLAY[b] ?? b)),
    [data]
  );

  const forecastBoundary = useOilForecastBoundary(data);

  // Defaults to the first preset's countries (e.g. "Top 5 Importers"), matching
  // EvForecastChart's TOP_5_MARKETS default and the mock's default-active first tab —
  // NOT every country in the dataset, which is too busy a legend/chart to land on.
  const defaultCountries = useMemo(() => {
    if (preview) return allCountries.filter((c) => PREVIEW_COUNTRIES.includes(c));
    const firstPresetRegions = (chartPresets ?? OIL_IMPORT_PRESETS)[0]?.regions;
    const filtered = firstPresetRegions?.filter((c) => allCountries.includes(c)) ?? [];
    return filtered.length > 0 ? filtered : allCountries;
  }, [allCountries, preview, chartPresets]);

  const [selected, setSelected] = useState<string[]>(() => defaultCountries);

  const selectedSet = useMemo(() => new Set(selected), [selected]);

  useEffect(() => {
    setSelected(defaultCountries);
  }, [defaultCountries]);

  useEffect(() => {
    setPinned(null);
    setPreviewTooltip(null);
    setPreviewTooltipPos(null);
  }, [data, selectedSet, containerWidth]);

  const statDisplayYear = useMemo(() => {
    const histYear = isFinite(forecastBoundary)
      ? forecastBoundary - 1
      : data.reduce((max, d) => d.Type === "Historical" && d.Year > max ? d.Year : max, 0);
    return statYear ?? histYear;
  }, [data, forecastBoundary, statYear]);

  const { latestTotal, leader } = useMemo(() => {
    const latest = data.filter((d) => d.Year === statDisplayYear && selectedSet.has(d.Country));
    const total = latest.reduce((s, d) => s + (Number.isFinite(d.value) ? d.value : 0), 0);
    const top = latest.length > 0 ? latest.reduce((a, b) => b.value > a.value ? b : a) : undefined;
    return { latestTotal: total, leader: top };
  }, [data, selectedSet, statDisplayYear]);

  const { netLargestImporter, netLargestExporter, netImporterBaseYear, netExporterBaseYear, staticNetDeficit, staticNetSurplus } = useMemo(() => {
    const historical = data.filter((d) => d.Type === "Historical" && selectedSet.has(d.Country) && d.Year <= statDisplayYear);
    const importerRows = historical.filter((d) => d.value < 0);
    const exporterRows = historical.filter((d) => d.value > 0);
    const maxImporterYear = importerRows.length > 0 ? importerRows.reduce((m, d) => d.Year > m ? d.Year : m, 0) : statDisplayYear;
    const maxExporterYear = exporterRows.length > 0 ? exporterRows.reduce((m, d) => d.Year > m ? d.Year : m, 0) : statDisplayYear;
    // Importers have negative values; ascending sort puts the most-negative (largest net importer) first
    const topImporter = importerRows.filter((d) => d.Year === maxImporterYear).sort((a, b) => a.value - b.value)[0] ?? null;
    const topExporter = exporterRows.filter((d) => d.Year === maxExporterYear).sort((a, b) => b.value - a.value)[0] ?? null;
    const deficit = Math.abs(importerRows.filter((d) => d.Year === maxImporterYear).reduce((s, d) => s + d.value, 0));
    const surplus = exporterRows.filter((d) => d.Year === maxExporterYear).reduce((s, d) => s + d.value, 0);
    return { netLargestImporter: topImporter, netLargestExporter: topExporter, netImporterBaseYear: maxImporterYear, netExporterBaseYear: maxExporterYear, staticNetDeficit: deficit, staticNetSurplus: surplus };
  }, [data, selectedSet, statDisplayYear]);

  // 10-year intervals: oil chart spans ~1971–2030 (60 years); 5-year would be too dense
  const tickYears = useMemo(
    () => Array.from(new Set(data.map((d) => d.Year))).filter((yr) => yr % 10 === 0).sort((a, b) => a - b),
    [data]
  );

  const maxYear = useMemo(() => d3.extent(data, (d) => d.Year)[1] ?? 2030, [data]);

  // Lines/dots/legend/tooltip are colored by rank at maxYear (the chart's final, projected
  // year), not fixed per-country identity and not the StatCard's `statDisplayYear` (the latest
  // historical year) above — matches the mock's right-edge visual ordering, which is why the
  // RankedLegend caption below names maxYear explicitly, so this projected ranking can't be
  // mistaken for the StatCard's current-year "Largest Importer/Exporter". Absolute value since
  // net-trade can be negative (importers). RegionPicker's picker-list swatches intentionally
  // keep the separate, stable `COUNTRY_COLORS` below (browsing all countries by a changing rank
  // color would be confusing there).
  const countryItems = useMemo(() => allCountries.filter((c) => selectedSet.has(c)), [allCountries, selectedSet]);

  // Indexed once per [data, maxYear] change rather than scanning the whole dataset per
  // country inside countryValueFn below.
  const maxYearValueByCountry = useMemo(
    () => new Map(data.filter((d) => d.Year === maxYear).map((d) => [d.Country, d.value])),
    [data, maxYear]
  );
  // useCallback keeps these stable across renders - useRankedLeader memoizes its result on
  // these functions' identity, and that result feeds the draw effect's deps below, so fresh
  // arrow functions here would retrigger a full redraw on every render (e.g. every pointermove
  // while hovering the chart in preview mode).
  const countryValueFn = useCallback(
    (country: string) => maxYearValueByCountry.get(country) ?? -Infinity,
    [maxYearValueByCountry]
  );
  const countryMapFn = useCallback((country: string, value: number) => ({ country, value }), []);
  const countryKeyFn = useCallback((r: { country: string }) => r.country, []);
  // Past RANK_COLORS' 10 entries, fall back to the stable per-country palette instead of
  // collapsing every remaining country into one gray — Net Trade and Exports each select
  // 20 countries by default, twice the ramp's length, and unlike EvShareChart's labeled
  // bars this chart has no other way to tell overflow lines apart.
  const countryOverflowColorFn = useCallback((r: { country: string }) => COUNTRY_COLORS[r.country] ?? DEFAULT_COUNTRY_COLOR, []);

  const { ranked: rankedCountries, rankColorMap, leaderPoint } = useRankedLeader(
    countryItems,
    countryValueFn,
    countryMapFn,
    countryKeyFn,
    true,
    countryOverflowColorFn
  );

  const legendEntries = useRankedLegendEntries(rankedCountries, rankColorMap, countryKeyFn, dnOil, fmtKbd);

  // Names the same leader the chart highlights (rank-1 at maxYear, the projected final year —
  // not the StatCard's current-year leader above), so a screen reader never announces a
  // different "leader" than the one drawn bold/navy on screen.
  const ariaLabel = useMemo(() => {
    if (!selected.length || !data.length) return `${datasetLabel}, no countries selected.`;
    const regionNames = selected.map(dnOil).join(", ");
    const maxDataYear = data.reduce((m, d) => d.Year > m ? d.Year : m, 0);
    if (!leaderPoint) return `${datasetLabel} for ${regionNames}. Forecast with 95% confidence intervals through ${maxDataYear}.`;
    // Net Trade values can be negative (a net importer). Unlike the visible legend/tooltip,
    // this line is read once per chart, so spelling out importer/exporter here carries no
    // row-by-row redundancy, it just resolves the sign for a screen reader.
    const netTradeNote = datasetLabel === "Net Trade (KBD)" ? (leaderPoint.value < 0 ? " (net importer)" : " (net exporter)") : "";
    return `${datasetLabel} for ${regionNames}. ${dnOil(leaderPoint.country)} leads at ${fmtKbd(leaderPoint.value)}${netTradeNote} in ${maxYear}. Forecast with 95% confidence intervals through ${maxDataYear}.`;
  }, [datasetLabel, selected, leaderPoint, maxYear, data]);

  const toggle = (c: string) => setSelected((prev) => toggleSelection(prev, c));

  const displayIsForecast = pinned?.isForecast ?? (isFinite(forecastBoundary) && statDisplayYear >= forecastBoundary);
  const displayYear = pinned ? pinned.year : statDisplayYear;
  const displayTotal = pinned ? pinned.entries.reduce((s, e) => s + e.value, 0) : latestTotal;
  const displayLeader = pinned ? (pinned.entries[0]?.country ?? null) : (leader?.Country ?? null); // entries are sorted descending by pointermove
  const netPinnedLast = pinned?.entries.at(-1) ?? null;
  const netPinnedFirst = pinned?.entries.at(0) ?? null;
  const displayNetImporter = pinned
    ? (netPinnedLast && netPinnedLast.value < 0 ? netPinnedLast.country : null)
    : (netLargestImporter?.Country ?? null);
  const displayNetExporterName = pinned
    ? (netPinnedFirst && netPinnedFirst.value > 0 ? netPinnedFirst.country : null)
    : (netLargestExporter?.Country ?? null);
  const displayNetDeficit = pinned
    ? Math.abs(pinned.entries.filter((e) => e.value < 0).reduce((s, e) => s + e.value, 0))
    : staticNetDeficit;
  const displayNetSurplus = pinned
    ? pinned.entries.filter((e) => e.value > 0).reduce((s, e) => s + e.value, 0)
    : staticNetSurplus;
  const netImporterDisplayYear = pinned ? pinned.year : netImporterBaseYear;
  const netExporterDisplayYear = pinned ? pinned.year : netExporterBaseYear;

  const displayLeaderValue = pinned ? (pinned.entries[0]?.value ?? null) : (leader?.value ?? null);
  const leaderSharePct = (displayLeaderValue !== null && displayTotal > 0) ? (displayLeaderValue / displayTotal) * 100 : null;

  // Computed independently per side so a mixed selection can show both the importer and
  // exporter leader's own share, not just the dominant one's.
  const netImporterLeaderValue = Math.abs(pinned
    ? (netPinnedLast && netPinnedLast.value < 0 ? netPinnedLast.value : 0)
    : (netLargestImporter?.value ?? 0));
  const netExporterLeaderValue = pinned
    ? (netPinnedFirst && netPinnedFirst.value > 0 ? netPinnedFirst.value : 0)
    : (netLargestExporter?.value ?? 0);
  const netImporterSharePct = displayNetDeficit > 0 ? (netImporterLeaderValue / displayNetDeficit) * 100 : null;
  const netExporterSharePct = displayNetSurplus > 0 ? (netExporterLeaderValue / displayNetSurplus) * 100 : null;

  // Memoized (rather than a plain object literal) so its reference only changes when one of
  // these primitives actually changes - useReportValue below compares by reference, and a
  // fresh object every render would re-trigger the parent's setState, and its re-render, forever.
  const currentStats: OilExplorerStats = useMemo(() => ({
    datasetLabel,
    isForecast: displayIsForecast,
    year: displayYear,
    total: displayTotal,
    leaderName: displayLeader ? dnOil(displayLeader) : null,
    leaderSharePct,
    netDeficit: displayNetDeficit,
    netSurplus: displayNetSurplus,
    netImporterName: displayNetImporter ? dnOil(displayNetImporter) : null,
    netExporterName: displayNetExporterName ? dnOil(displayNetExporterName) : null,
    netImporterSharePct,
    netExporterSharePct,
    netImporterYear: netImporterDisplayYear,
    netExporterYear: netExporterDisplayYear,
  }), [datasetLabel, displayIsForecast, displayYear, displayTotal, displayLeader, leaderSharePct, displayNetDeficit, displayNetSurplus, displayNetImporter, displayNetExporterName, netImporterSharePct, netExporterSharePct, netImporterDisplayYear, netExporterDisplayYear]);

  const pinnedPanelData = useMemo((): PinnedPanelData | null => pinned ? {
    year: pinned.year,
    isForecast: pinned.isForecast,
    entries: toOilPanelEntries(pinned.entries),
  } : null, [pinned]);

  useReportValue(currentStats, onStatsChange);
  useReportValue(pinnedPanelData, onPinnedChange);

  useEffect(() => {
    if (!svgRef.current || !containerRef.current || containerWidth === 0) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();

    const activeCountries = countryItems;
    const activeData = data.filter((d) => selectedSet.has(d.Country));
    if (activeCountries.length === 0 || activeData.length === 0) return;

    const totalW = containerWidth;
    // Right margin is sized to fit the longest leader-callout country name ("Saudi Arabia",
    // "South Korea") at desktop widths; on narrow mobile widths there isn't room for the full
    // name, so drawLeaderCallout's own ellipsis truncation (lib/ui-utils.ts) takes over there.
    const margin = { top: 16, right: containerWidth < 380 ? 54 : 92, bottom: 32, left: containerWidth < 380 ? 44 : 60 };
    const totalH = preview ? previewHeight(totalW) : (containerWidth < 480 ? 280 : 360);
    const width = totalW - margin.left - margin.right;
    const height = totalH - margin.top - margin.bottom;

    svg.attr("width", totalW).attr("height", totalH);
    const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

    const [minYear = 1971] = d3.extent(data, (d) => d.Year);
    const x = d3.scaleLinear()
      .domain([minYear, maxYear])
      .range([0, width]);

    const CI_RATIO = 1.5; // cap CI bands at 1.5× the absolute point estimate to prevent visual blowout
    const capCIHigh = (val: number, ci: number) => Math.min(ci, val + Math.abs(val) * CI_RATIO);
    const capCILow  = (val: number, ci: number) => Math.max(ci, val - Math.abs(val) * CI_RATIO);

    const yMax = Math.max(0, d3.max(activeData, (d) => {
      const hi = d.ciHigh !== null ? capCIHigh(d.value, d.ciHigh) : d.value;
      return Math.max(d.value, hi) * 1.05;
    }) ?? 1);
    const yScaleMin = Math.min(0, d3.min(activeData, (d) => {
      const lo = d.ciLow !== null ? capCILow(d.value, d.ciLow) : d.value;
      return Math.min(d.value, lo) * 1.05;
    }) ?? 0);
    const y = d3.scaleLinear().domain([yScaleMin, yMax]).nice().range([height, 0]);

    g.append("defs").append("clipPath").attr("id", clipId)
      .append("rect").attr("width", width).attr("height", height);

    drawHorizontalGridLines(g, y, width, 5);

    if (isFinite(forecastBoundary)) drawForecastBoundary(g, x, forecastBoundary, height);

    const countryRows = new Map(
      activeCountries.map((c) => [c, activeData.filter((d) => d.Country === c).sort((a, b) => a.Year - b.Year)])
    );

    // Keyed lookup reused by both the tick-dot loop and the pointermove handler below.
    const dataIndex = new Map(activeData.map((d) => [`${d.Country}|${d.Year}`, d]));

    const leaderCountry = leaderPoint?.country;
    const lastTickYear = tickYears[tickYears.length - 1];

    activeCountries.forEach((country) => {
      const rows = countryRows.get(country) ?? [];
      const color = rankColorMap[country] ?? DEFAULT_COUNTRY_COLOR;
      const strokeWidth = country === leaderCountry ? 2.25 : 1.5;

      const history: OilRow[] = [];
      const forecast: OilRow[] = [];
      for (const d of rows) {
        if (d.Year <= forecastBoundary) history.push(d);
        if (d.Year >= forecastBoundary) forecast.push(d);
      }

      const forecastWithCI = forecast.filter((d) => d.ciLow !== null && d.ciHigh !== null);
      if (forecastWithCI.length > 1) {
        const area = d3.area<OilRow>()
          .x((d) => x(d.Year))
          .y0((d) => y(capCILow(d.value, d.ciLow!)))
          .y1((d) => y(capCIHigh(d.value, d.ciHigh!)))
          .curve(d3.curveMonotoneX);
        g.append("path").datum(forecastWithCI)
          .attr("fill", color).attr("opacity", 0.1)
          .attr("clip-path", `url(#${clipId})`)
          .attr("d", area);
      }

      const line = d3.line<OilRow>()
        .x((d) => x(d.Year)).y((d) => y(d.value)).curve(d3.curveMonotoneX);

      if (history.length >= 2)
        g.append("path").datum(history).attr("fill", "none").attr("stroke", color)
          .attr("stroke-width", strokeWidth).attr("clip-path", `url(#${clipId})`).attr("d", line);

      if (forecast.length >= 2)
        g.append("path").datum(forecast).attr("fill", "none").attr("stroke", color)
          .attr("stroke-width", strokeWidth).attr("stroke-dasharray", FORECAST_DASH).attr("clip-path", `url(#${clipId})`).attr("d", line);
    });

    activeCountries.forEach((country) => {
      const color = rankColorMap[country] ?? DEFAULT_COUNTRY_COLOR;
      tickYears.forEach((yr) => {
        const row = dataIndex.get(`${country}|${yr}`);
        if (!row) return;
        drawTickDot(g, x(yr), y(row.value), color, { large: yr === lastTickYear });
      });
    });

    // Leading-value callout: the leader's name pinned beside its final point, matching the mock.
    if (leaderPoint) {
      drawLeaderCallout(g, x(maxYear) + 8, y(leaderPoint.value), rankColorMap[leaderPoint.country], dnOil(leaderPoint.country), margin.right - 12);
    }

    g.append("g").attr("class", "chart-axis").attr("transform", `translate(0,${height})`)
      .call(d3.axisBottom(x).tickFormat(d3.format("d")).ticks(containerWidth < 380 ? 4 : 6));

    // One unit for the whole axis, decided from the domain's own extent rather than each
    // tick's value — d3's "nice" ticks can straddle the 1,000 KBD boundary (e.g. a small
    // custom selection giving ticks 0, 500, 1000, 1500, 2000, 2500, 3000), and formatting
    // each independently would show "500" next to "2k" used twice over for 1500 and 2000.
    const axisMagnitude = Math.max(Math.abs(y.domain()[0]), Math.abs(y.domain()[1]));
    const axisUnit = pickAxisUnit<"k" | "raw">(axisMagnitude, [[1000, "k"], [0, "raw"]]);
    const yAxis = g.append("g").attr("class", "chart-axis")
      .call(d3.axisLeft(y).tickFormat((v) => {
        const n = +v;
        if (n === 0) return "0";
        // One decimal place in "k" so neighbouring ticks under 1,000 apart (a common "nice"
        // step here, e.g. 500/1000/1500) don't round to the same label.
        return axisUnit === "k" ? `${(n / 1000).toFixed(1)}k` : `${Math.round(n)}`;
      }).ticks(5));
    leftAlignYAxisLabels(yAxis, margin.left);

    const crosshair = drawCrosshair(g, height);
    const hoverDotsG = g.append("g").attr("class", "chart-hover-dots");

    let lastPinnedYear: number | null = null;
    g.append("rect")
      .attr("width", width).attr("height", height)
      .attr("fill", "transparent").style("pointer-events", "all")
      .on("pointermove", function (event) {
        const year = pointerToYear(event, x);
        crosshair.style("visibility", "visible").attr("x1", x(year)).attr("x2", x(year));
        const isForecast = year >= forecastBoundary;
        const entries = activeCountries
          .flatMap((country) => {
            const row = dataIndex.get(`${country}|${year}`);
            if (!row) return [];
            return [{ country, value: row.value, color: rankColorMap[country] ?? DEFAULT_COUNTRY_COLOR }];
          })
          .sort((a, b) => b.value - a.value);
        if (!entries.length) {
          crosshair.style("visibility", "hidden");
          hoverDotsG.selectAll("*").remove();
          return;
        }
        const dots = hoverDotsG.selectAll<SVGCircleElement, typeof entries[number]>("circle").data(entries, (d) => d.country);
        dots.exit().remove();
        dots.enter().append("circle")
          .attr("r", 3.5).attr("stroke", "#fff").attr("stroke-width", 1.2)
          .merge(dots)
          .attr("cx", x(year)).attr("cy", (d) => y(d.value)).attr("fill", (d) => d.color);
        if (preview) {
          if (!containerRef.current) return;
          const [cmx, cmy] = d3.pointer(event, containerRef.current);
          setPreviewTooltip({ year, isForecast, entries });
          setPreviewTooltipPos({ x: cmx, y: cmy });
        } else {
          if (year !== lastPinnedYear) {
            lastPinnedYear = year;
            setPinned({ year, isForecast, entries });
          }
        }
      })
      .on("pointerleave", function () {
        crosshair.style("visibility", "hidden");
        hoverDotsG.selectAll("*").remove();
        if (preview) {
          setPreviewTooltip(null);
          setPreviewTooltipPos(null);
        }
      });
  }, [data, countryItems, selectedSet, preview, rankColorMap, leaderPoint, maxYear, tickYears, forecastBoundary, containerWidth, clipId]);

  return (
    <div className="flex flex-col gap-4">
      {!preview && (
        <RegionPicker
          options={allCountries}
          selected={selected}
          onToggle={toggle}
          onSelectGroup={(regions) => setSelected(regions.length > 0 ? regions : allCountries)}
          colorMap={COUNTRY_COLORS}
          displayNames={OIL_DISPLAY}
          presets={chartPresets ?? OIL_IMPORT_PRESETS}
        />
      )}

      <ChartLegend />

      <div ref={containerRef} className="w-full relative" style={{ touchAction: "pan-y" }}>
        <svg ref={svgRef} className="w-full" style={{ overflow: "visible" }} role="img" aria-label={ariaLabel} />
        {preview && previewTooltip && previewTooltipPos && (
          <PreviewTooltip
            year={previewTooltip.year}
            isForecast={previewTooltip.isForecast}
            entries={toOilPanelEntries(previewTooltip.entries)}
            footer="KBD = thousands of barrels/day"
            style={tooltipStyle(previewTooltipPos.x, previewTooltipPos.y, containerWidth, containerHeight, 150, 240)}
          />
        )}
      </div>

      <RankedLegend
        caption={`Ranked by ${maxYear}`}
        entries={legendEntries}
      />

    </div>
  );
}

export default memo(OilForecastChart);
