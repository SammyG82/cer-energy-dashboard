"use client";

import { useEffect, useRef, useState, useMemo, useCallback, useId } from "react";
import * as d3 from "d3";
import type { OilRow } from "@/lib/data";
import { COUNTRY_COLORS } from "@/lib/data";
import RegionPicker, { PresetItem } from "@/components/ui/RegionPicker";
import { tooltipStyle, useContainerSize, toggleSelection, drawHorizontalGridLines, drawForecastBoundary, drawCrosshair, drawTickDot, useOilForecastBoundary, FORECAST_DASH, useRankedLeader, previewHeight, leftAlignYAxisLabels, drawLeaderCallout, DEFAULT_COUNTRY_COLOR, STAT_BAR_CLASS } from "@/lib/ui-utils";
import StatCard from "@/components/ui/StatCard";
import ChartLegend from "@/components/ui/ChartLegend";
import PreviewTooltip from "@/components/ui/PreviewTooltip";
import PinnedPanel from "@/components/ui/PinnedPanel";
import RankedLegend from "@/components/ui/RankedLegend";
import { OIL_IMPORT_PRESETS } from "@/lib/oil-presets";

const OIL_DISPLAY: Record<string, string> = { Korea: "South Korea" };
const dnOil = (c: string) => OIL_DISPLAY[c] ?? c;

// Net Trade values can be negative (a net importer), so a bare signed number reads as a typo
// or error. Spell out what the sign means instead; other datasets are never negative so this
// is a no-op for them.
function fmtKbd(value: number, datasetLabel: string): string {
  const rounded = Math.round(value);
  if (datasetLabel !== "Net Trade (KBD)" || rounded === 0) return `${Math.abs(rounded).toLocaleString()} KBD`;
  return `${Math.abs(rounded).toLocaleString()} KBD (${rounded < 0 ? "net importer" : "net exporter"})`;
}

interface Props {
  data: OilRow[];
  preview?: boolean;
  datasetLabel?: "Oil Imports (KBD)" | "Net Trade (KBD)" | "Oil Exports (KBD)";
  chartPresets?: PresetItem[];
  statYear?: number;
}

interface Pinned {
  year: number;
  isForecast: boolean;
  entries: { country: string; value: number; color: string }[];
}

const PREVIEW_COUNTRIES = ["China", "India", "USA", "Japan", "Korea"];

export default function OilForecastChart({ data, preview = false, datasetLabel = "Oil Imports (KBD)", chartPresets, statYear }: Props) {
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

  const [selected, setSelected] = useState<string[]>(
    () => preview ? allCountries.filter((c) => PREVIEW_COUNTRIES.includes(c)) : allCountries
  );

  const selectedSet = useMemo(() => new Set(selected), [selected]);

  useEffect(() => {
    setSelected(preview ? allCountries.filter((c) => PREVIEW_COUNTRIES.includes(c)) : allCountries);
  }, [allCountries, preview]);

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

  // Names the same leader the chart highlights (rank-1 at maxYear, the projected final year —
  // not the StatCard's current-year leader above), so a screen reader never announces a
  // different "leader" than the one drawn bold/navy on screen.
  const ariaLabel = useMemo(() => {
    if (!selected.length || !data.length) return `${datasetLabel}, no countries selected.`;
    const regionNames = selected.map(dnOil).join(", ");
    const maxDataYear = data.reduce((m, d) => d.Year > m ? d.Year : m, 0);
    if (!leaderPoint) return `${datasetLabel} for ${regionNames}. Forecast with 95% confidence intervals through ${maxDataYear}.`;
    return `${datasetLabel} for ${regionNames}. ${dnOil(leaderPoint.country)} leads at ${fmtKbd(leaderPoint.value, datasetLabel)} in ${maxYear}. Forecast with 95% confidence intervals through ${maxDataYear}.`;
  }, [datasetLabel, selected, leaderPoint, maxYear, data]);

  const toggle = (c: string) => setSelected((prev) => toggleSelection(prev, c));

  const displayYear = pinned ? pinned.year : statDisplayYear;
  const displayIsForecast = pinned?.isForecast ?? (isFinite(forecastBoundary) && statDisplayYear >= forecastBoundary);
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
  const hasImporters = displayNetDeficit > 0 && displayNetDeficit >= displayNetSurplus;
  const netDisplayYear = pinned ? pinned.year : (hasImporters ? netImporterBaseYear : netExporterBaseYear);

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

    const yAxis = g.append("g").attr("class", "chart-axis")
      .call(d3.axisLeft(y).tickFormat((v) => {
        const n = +v;
        if (n === 0) return "0";
        return n >= 1000 || n <= -1000 ? `${(n / 1000).toFixed(0)}k` : `${Math.round(n)}`;
      }).ticks(5));
    leftAlignYAxisLabels(yAxis, margin.left);

    const crosshair = drawCrosshair(g, height);

    let lastPinnedYear: number | null = null;
    g.append("rect")
      .attr("width", width).attr("height", height)
      .attr("fill", "transparent").style("pointer-events", "all")
      .on("pointermove", function (event) {
        const [mx] = d3.pointer(event);
        const [xMin, xMax] = x.domain();
        const year = Math.round(Math.max(xMin, Math.min(xMax, x.invert(mx))));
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
          return;
        }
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
        if (preview) {
          setPreviewTooltip(null);
          setPreviewTooltipPos(null);
        }
      });
  }, [data, countryItems, selectedSet, preview, rankColorMap, leaderPoint, maxYear, tickYears, forecastBoundary, containerWidth, clipId]);

  return (
    <div className="flex flex-col gap-4">
      {!preview && (
        <>
          <div className={`grid grid-cols-2 divide-x ${STAT_BAR_CLASS}`}>
            {datasetLabel === "Net Trade (KBD)" ? (
              <>
                <StatCard variant="bare" size="xl"
                  label={`${displayIsForecast ? "Projected " : ""}${netDisplayYear} ${hasImporters ? "Import Deficit" : "Export Surplus"}`}
                  value={hasImporters
                    ? (displayNetDeficit > 0 ? `${Math.round(displayNetDeficit).toLocaleString()} KBD` : "—")
                    : (displayNetSurplus > 0 ? `${Math.round(displayNetSurplus).toLocaleString()} KBD` : "—")} />
                <StatCard variant="bare" size="xl"
                  label={`${displayIsForecast ? "Projected " : ""}${hasImporters ? "Largest Net Importer" : "Largest Net Exporter"}`}
                  value={hasImporters ? (displayNetImporter ? dnOil(displayNetImporter) : "—") : (displayNetExporterName ? dnOil(displayNetExporterName) : "—")} />
              </>
            ) : (
              <>
                <StatCard variant="bare" size="xl" label={`${displayIsForecast ? "Projected " : ""}${displayYear} Total`} value={`${Math.round(displayTotal).toLocaleString()} KBD`} />
                <StatCard variant="bare" size="xl" label={`${displayIsForecast ? "Projected " : ""}${datasetLabel === "Oil Exports (KBD)" ? "Largest Exporter" : "Largest Importer"}`} value={displayLeader ? dnOil(displayLeader) : "—"} />
              </>
            )}
          </div>

          <RegionPicker
            options={allCountries}
            selected={selected}
            onToggle={toggle}
            onSelectGroup={(regions) => setSelected(regions.length > 0 ? regions : allCountries)}
            colorMap={COUNTRY_COLORS}
            displayNames={OIL_DISPLAY}
            presets={chartPresets ?? OIL_IMPORT_PRESETS}
          />
        </>
      )}

      <ChartLegend />

      <div ref={containerRef} className="w-full relative" style={{ touchAction: "pan-y" }}>
        <svg ref={svgRef} className="w-full" style={{ overflow: "visible" }} role="img" aria-label={ariaLabel} />
        {preview && previewTooltip && previewTooltipPos && (
          <PreviewTooltip
            year={previewTooltip.year}
            isForecast={previewTooltip.isForecast}
            entries={previewTooltip.entries.map(({ country, value, color }) => ({
              key: country,
              label: dnOil(country),
              value: fmtKbd(value, datasetLabel),
              color,
            }))}
            footer="KBD = thousands of barrels/day"
            style={tooltipStyle(previewTooltipPos.x, previewTooltipPos.y, containerWidth, containerHeight, 150, 240)}
          />
        )}
      </div>

      <RankedLegend
        caption={`Ranked by ${maxYear}`}
        entries={rankedCountries.map(({ country, value }) => ({
          key: country,
          label: dnOil(country),
          value: isFinite(value) ? fmtKbd(value, datasetLabel) : "—",
          color: rankColorMap[country],
        }))}
      />

      {!preview && (
        <PinnedPanel
          emptyText="Tap or hover the chart to explore oil volumes by year"
          headerNote="Thousands of barrels per day"
          footer="KBD = thousands of barrels per day"
          data={pinned ? {
            year: pinned.year,
            isForecast: pinned.isForecast,
            entries: pinned.entries.map(({ country, value, color }) => ({
              key: country,
              label: dnOil(country),
              value: fmtKbd(value, datasetLabel),
              color,
            })),
          } : null}
        />
      )}

    </div>
  );
}
