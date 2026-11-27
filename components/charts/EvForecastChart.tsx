"use client";

import { useEffect, useLayoutEffect, useRef, useState, useMemo, useCallback, memo } from "react";
import * as d3 from "d3";
import type { EvRow } from "@/lib/data";
import { EV_DISPLAY_NAMES, fmtEvSales, COUNTRY_COLORS, dn, TOP_5_MARKETS } from "@/lib/data";
import { tooltipStyle, useContainerSize, toggleSelection, drawHorizontalGridLines, drawForecastBoundary, drawCrosshair, drawTickDot, useEvForecastBoundary, FORECAST_DASH, useRankedLeader, previewHeight, leftAlignYAxisLabels, drawLeaderCallout, DEFAULT_COUNTRY_COLOR } from "@/lib/ui-utils";
import RegionPicker from "@/components/ui/RegionPicker";
import PreviewTooltip from "@/components/ui/PreviewTooltip";
import RankedLegend from "@/components/ui/RankedLegend";
import type { PinnedPanelData } from "@/components/ui/PinnedPanel";

interface Props {
  data: EvRow[];
  preview?: boolean;
  onYearChange?: (year: number | null) => void;
  onSelectionChange?: (regions: string[]) => void;
  /** Reports the pinned detail-panel data so a non-preview parent can render it in its own side panel. */
  onPinnedChange?: (data: PinnedPanelData | null) => void;
}

interface PinnedState {
  year: number;
  entries: { region: string; value: number; color: string }[];
}

function toPanelEntries(entries: { region: string; value: number; color: string }[]) {
  return entries.map(({ region, value, color }) => ({
    key: region,
    label: dn(region),
    value: `${fmtEvSales(value)} vehicles`,
    color,
  }));
}


function EvForecastChart({ data, preview = false, onYearChange, onSelectionChange, onPinnedChange }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const onYearChangeRef = useRef(onYearChange);
  useEffect(() => { onYearChangeRef.current = onYearChange; }, [onYearChange]);
  const lastEmittedYearRef = useRef<number | null>(null);
  const onSelectionChangeRef = useRef(onSelectionChange);
  useEffect(() => { onSelectionChangeRef.current = onSelectionChange; }, [onSelectionChange]);
  const { width: containerWidth, height: containerHeight } = useContainerSize(containerRef);
  const [pinned, setPinned] = useState<PinnedState | null>(null);
  const [previewTooltip, setPreviewTooltip] = useState<PinnedState | null>(null);
  const [previewTooltipPos, setPreviewTooltipPos] = useState<{ x: number; y: number } | null>(null);

  const allRegions = useMemo(
    () => Array.from(new Set(data.map((d) => d.region_country)))
      .sort((a, b) => (EV_DISPLAY_NAMES[a] ?? a).localeCompare(EV_DISPLAY_NAMES[b] ?? b)),
    [data]
  );

  const colorMap = useMemo(
    () => Object.fromEntries(allRegions.map((r) => [r, COUNTRY_COLORS[r] ?? DEFAULT_COUNTRY_COLOR])),
    [allRegions]
  );

  const defaultRegions = useMemo(() => {
    const top5 = TOP_5_MARKETS.filter((r) => allRegions.includes(r));
    return top5.length > 0 ? top5 : allRegions.slice(0, 5);
  }, [allRegions]);

  const forecastBoundary = useEvForecastBoundary(data);

  // 5-year intervals; EV chart spans ~2010–2035 (25 years)
  const tickYears = useMemo(
    () => Array.from(new Set(data.map((d) => d.year))).filter((yr) => yr % 5 === 0).sort((a, b) => a - b),
    [data]
  );

  const [selected, setSelected] = useState<string[]>(() => defaultRegions);

  const regionData = useMemo(
    () => selected.map((r) => ({
      region: r,
      values: data.filter((d) => d.region_country === r).sort((a, b) => a.year - b.year),
    })),
    [data, selected]
  );

  const maxYear = useMemo(() => d3.extent(data, (d) => d.year)[1] ?? 2035, [data]);

  // Lines/dots/legend/tooltip are colored by rank at maxYear (the chart's final, projected
  // year), not fixed per-country identity — matches the mock's right-edge visual ordering,
  // which is why the RankedLegend caption below names maxYear explicitly rather than implying
  // this is "who leads today". RegionPicker's picker-list swatches intentionally keep the
  // separate, stable per-country `colorMap` below (browsing all ~54 regions by a changing rank
  // color would be confusing there), so this only touches the chart's own drawn output.
  // useCallback keeps these stable across renders - useRankedLeader memoizes its result on
  // these functions' identity, and that result feeds the draw effect's deps below, so fresh
  // arrow functions here would retrigger a full redraw on every render (e.g. every pointermove
  // while hovering the chart in preview mode).
  const regionValueFn = useCallback(
    (r: (typeof regionData)[number]) => r.values.find((v) => v.year === maxYear)?.ev_sales ?? -Infinity,
    [maxYear]
  );
  const regionMapFn = useCallback(
    (r: (typeof regionData)[number], value: number) => ({ region: r.region, value }),
    []
  );
  const regionKeyFn = useCallback((r: { region: string }) => r.region, []);
  // Past RANK_COLORS' 10 entries, fall back to the stable per-region palette instead of
  // collapsing every remaining region into one gray — the default top-5 selection never
  // hits this, but RegionPicker lets a user manually select more than 10 of the ~54
  // regions, and unlike EvShareChart's labeled bars this chart has no other way to tell
  // overflow lines apart.
  const regionOverflowColorFn = useCallback((r: { region: string }) => colorMap[r.region] ?? DEFAULT_COUNTRY_COLOR, [colorMap]);

  const { ranked: rankedRegions, rankColorMap, leaderPoint } = useRankedLeader(
    regionData,
    regionValueFn,
    regionMapFn,
    regionKeyFn,
    false,
    regionOverflowColorFn
  );

  // Names the same leader the chart highlights (rank-1 at maxYear, the projected final year),
  // so a screen reader never announces a different "leader" than the one drawn bold/navy on
  // screen.
  const ariaLabel = useMemo(() => {
    if (!selected.length || !data.length) return "EV sales forecast, no regions selected.";
    const [minYear] = d3.extent(data, (d) => d.year);
    const regionNames = selected.map(dn).join(", ");
    if (!leaderPoint) return `EV sales forecast for ${regionNames}. Data from ${minYear ?? 2010}, projected to ${maxYear}.`;
    return `EV sales forecast for ${regionNames}. ${dn(leaderPoint.region)} leads with ${fmtEvSales(leaderPoint.value)} vehicles in ${maxYear}. Data from ${minYear ?? 2010}.`;
  }, [data, selected, leaderPoint, maxYear]);

  const pinnedPanelData = useMemo<PinnedPanelData | null>(() => pinned ? {
    year: pinned.year,
    isForecast: pinned.year >= forecastBoundary,
    entries: toPanelEntries(pinned.entries),
  } : null, [pinned, forecastBoundary]);

  // useLayoutEffect, not useEffect: this fires synchronously after DOM mutation but
  // before the browser paints, so a parent side panel commits its new values in the
  // same paint as the chart — useEffect would let the panel paint one frame behind.
  useLayoutEffect(() => {
    onPinnedChange?.(pinnedPanelData);
  }, [pinnedPanelData, onPinnedChange]);

  useEffect(() => {
    if (!defaultRegions.length) return;
    setSelected(defaultRegions);
    onSelectionChangeRef.current?.(defaultRegions);
  }, [defaultRegions]);
  useEffect(() => {
    setPinned(null);
    lastEmittedYearRef.current = null;
    setPreviewTooltip(null);
    setPreviewTooltipPos(null);
  }, [selected, containerWidth, data]);

  useEffect(() => {
    if (!svgRef.current || !containerRef.current || containerWidth === 0 || !regionData.length) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();

    const totalW = containerWidth;
    // right margin wide enough to fit the longest leader-callout value ("World" can reach
    // double-digit millions, e.g. "13.6M") without the ellipsis truncation dropping the unit
    const margin = { top: 16, right: containerWidth < 380 ? 46 : 64, bottom: 32, left: containerWidth < 380 ? 42 : 56 };
    const totalH = preview ? previewHeight(totalW) : (containerWidth < 480 ? 260 : 340);
    const width = totalW - margin.left - margin.right;
    const height = totalH - margin.top - margin.bottom;

    svg.attr("width", totalW).attr("height", totalH);
    const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

    const [minYear = 2010] = d3.extent(data, (d) => d.year);
    const x = d3.scaleLinear()
      .domain([minYear, maxYear])
      .range([0, width]);

    const y = d3.scaleLinear()
      .domain([0, d3.max(regionData.flatMap((r) => r.values), (d) => d.ev_sales) ?? 1])
      .nice()
      .range([height, 0]);

    drawHorizontalGridLines(g, y, width, 5);

    if (isFinite(forecastBoundary)) {
      drawForecastBoundary(g, x, forecastBoundary, height);
    }

    const line = d3.line<EvRow>()
      .x((d) => x(d.year))
      .y((d) => y(d.ev_sales))
      .curve(d3.curveMonotoneX);

    const leaderRegion = leaderPoint?.region;
    const lastTickYear = tickYears[tickYears.length - 1];

    regionData.forEach(({ region, values }) => {
      const color = rankColorMap[region];
      const strokeWidth = region === leaderRegion ? 2.25 : 1.75;
      const actual: EvRow[] = [];
      const forecast: EvRow[] = [];
      for (const d of values) {
        if (d.year <= forecastBoundary) actual.push(d);
        if (d.year >= forecastBoundary) forecast.push(d);
      }
      if (actual.length >= 2)
        g.append("path").datum(actual)
          .attr("fill", "none").attr("stroke", color).attr("stroke-width", strokeWidth).attr("d", line);
      if (forecast.length >= 2)
        g.append("path").datum(forecast)
          .attr("fill", "none").attr("stroke", color)
          .attr("stroke-width", strokeWidth).attr("stroke-dasharray", FORECAST_DASH).attr("d", line);
    });

    regionData.forEach(({ region, values }) => {
      const color = rankColorMap[region];
      const byYr = new Map(values.map((d) => [d.year, d]));
      tickYears.forEach((yr) => {
        const row = byYr.get(yr);
        if (!row) return;
        drawTickDot(g, x(yr), y(row.ev_sales), color, { large: yr === lastTickYear });
      });
    });

    // Leading-value callout: the leader's value pinned beside its final point, matching the mock.
    if (leaderPoint) {
      drawLeaderCallout(g, x(maxYear) + 8, y(leaderPoint.value), rankColorMap[leaderPoint.region], fmtEvSales(leaderPoint.value), margin.right - 12);
    }

    g.append("g").attr("class", "chart-axis").attr("transform", `translate(0,${height})`)
      .call(d3.axisBottom(x).tickFormat(d3.format("d")).ticks(containerWidth < 380 ? 4 : 6));

    const yAxis = g.append("g").attr("class", "chart-axis")
      .call(d3.axisLeft(y).tickFormat((v) => fmtEvSales(+v)).ticks(5));
    leftAlignYAxisLabels(yAxis, margin.left);

    const crosshair = drawCrosshair(g, height);

    let lastPinnedYear: number | null = null;
    const yearEntryMap = new Map<number, { region: string; value: number; color: string }[]>();
    for (const { region, values } of regionData) {
      const color = rankColorMap[region];
      for (const row of values) {
        const bucket = yearEntryMap.get(row.year);
        if (bucket) bucket.push({ region, value: row.ev_sales, color });
        else yearEntryMap.set(row.year, [{ region, value: row.ev_sales, color }]);
      }
    }
    for (const bucket of yearEntryMap.values()) {
      bucket.sort((a, b) => b.value - a.value);
    }

    g.append("rect")
      .attr("width", width).attr("height", height)
      .attr("fill", "none").attr("pointer-events", "all")
      .on("pointermove", function (event) {
        const [mx] = d3.pointer(event);
        const rawYear = x.invert(mx);
        const [xMin, xMax] = x.domain();
        const year = Math.round(Math.max(xMin, Math.min(xMax, rawYear)));
        const px = x(year);

        crosshair.style("visibility", "visible").attr("x1", px).attr("x2", px);

        const entries = yearEntryMap.get(year) ?? [];

        if (!entries.length) {
          crosshair.style("visibility", "hidden");
          if (preview) { setPreviewTooltip(null); setPreviewTooltipPos(null); }
          // Non-preview: keep pinned frozen at last valid year — do not reset
          return;
        }

        if (preview) {
          const [cmx, cmy] = d3.pointer(event, containerRef.current);
          setPreviewTooltip({ year, entries });
          setPreviewTooltipPos({ x: cmx, y: cmy });
        } else {
          if (year !== lastPinnedYear) {
            lastPinnedYear = year;
            setPinned({ year, entries });
          }
          if (lastEmittedYearRef.current !== year) {
            lastEmittedYearRef.current = year;
            onYearChangeRef.current?.(year);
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
  }, [regionData, data, preview, rankColorMap, leaderPoint, maxYear, tickYears, forecastBoundary, containerWidth]);

  return (
    <div className="flex flex-col gap-4">
      {!preview && (
        <div className="flex flex-col gap-2">
          <RegionPicker
            options={allRegions}
            selected={selected}
            onToggle={(r) => {
              const next = toggleSelection(selected, r);
              setSelected(next);
              onSelectionChangeRef.current?.(next);
            }}
            onSelectGroup={(regions) => {
              const next = regions.length > 0 ? regions : defaultRegions.length > 0 ? defaultRegions : allRegions.slice(0, 5);
              setSelected(next);
              onSelectionChangeRef.current?.(next);
            }}
            colorMap={colorMap}
            displayNames={EV_DISPLAY_NAMES}
          />
        </div>
      )}

      <div ref={containerRef} className="w-full relative" style={{ touchAction: "pan-y" }}>
        <svg ref={svgRef} className="w-full" style={{ overflow: "visible" }} role="img" aria-label={ariaLabel} />
        {preview && previewTooltip && previewTooltipPos && (
          <PreviewTooltip
            year={previewTooltip.year}
            isForecast={previewTooltip.year >= forecastBoundary}
            entries={toPanelEntries(previewTooltip.entries)}
            style={tooltipStyle(previewTooltipPos.x, previewTooltipPos.y, containerWidth, containerHeight, 150, 240)}
          />
        )}
      </div>

      <RankedLegend
        caption={`Ranked by ${maxYear} totals`}
        entries={rankedRegions.map(({ region, value }) => ({
          key: region,
          label: dn(region),
          value: isFinite(value) ? fmtEvSales(value) : "—",
          color: rankColorMap[region],
        }))}
      />

    </div>
  );
}

export default memo(EvForecastChart);
