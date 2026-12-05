"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import * as d3 from "d3";
import type { OilPriceRow } from "@/lib/data";
import { useContainerSize, useReportValue, drawHorizontalGridLines, drawCrosshair, drawTickDot, drawLeaderCallout, drawHoverDot, FORECAST_DASH, pointerToYear, SINGLE_SERIES_LINE_COLOR, leftAlignYAxisLabels } from "@/lib/ui-utils";
import BenchmarkToggle, { benchmarkLabel, type Benchmark } from "@/components/ui/BenchmarkToggle";

type NomKey = "brent_nominal" | "wti_nominal";
type RealKey = "brent_real" | "wti_real";

export interface OilPriceStats {
  benchmark: Benchmark;
  peak: number;
  peakYear: number;
  avgReal: number;
}

export interface OilPricePinned {
  year: number;
  benchmark: Benchmark;
  nominal: number | null;
  real: number | null;
}

interface Props {
  oilPrices: OilPriceRow[];
  onStatsChange?: (stats: OilPriceStats | null) => void;
  onPinnedChange?: (pinned: OilPricePinned | null) => void;
}

const LINE_COLOR = SINGLE_SERIES_LINE_COLOR;

function HistoricalOilPricesChart({ oilPrices: rawOilPrices, onStatsChange, onPinnedChange }: Props) {
  // Brent's series starts later than WTI's (1987 vs 1986 in the raw FRED data). Trimming both
  // benchmarks to Brent's start keeps the x-axis, and the WTI/Brent average-price stats, synced
  // to the same year range regardless of which benchmark is active — a deliberate design choice,
  // not a workaround for missing data. See .claude/DECISIONS.md.
  const oilPrices = useMemo(() => {
    const firstBrentYear = rawOilPrices.find((d) => d.brent_nominal !== null)?.year;
    return firstBrentYear !== undefined ? rawOilPrices.filter((d) => d.year >= firstBrentYear) : rawOilPrices;
  }, [rawOilPrices]);

  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const { width: containerWidth } = useContainerSize(containerRef);

  const [benchmark, setBenchmark] = useState<Benchmark>("brent");
  const [hoveredYear, setHoveredYear] = useState<number | null>(null);

  const nomKey: NomKey = benchmark === "brent" ? "brent_nominal" : "wti_nominal";
  const realKey: RealKey = benchmark === "brent" ? "brent_real" : "wti_real";

  // Lets the base-chart effect below read the active benchmark at event time without
  // depending on it, so toggling Brent/WTI only reruns the smaller benchmark-series effect
  // instead of rebuilding axes, gridlines, the crosshair and the pointer listeners.
  const benchmarkRef = useRef<Benchmark>(benchmark);
  const hoverDotRef = useRef<d3.Selection<SVGCircleElement, unknown, null, undefined> | null>(null);
  useEffect(() => {
    benchmarkRef.current = benchmark;
    // The hover dot's y-position is benchmark-dependent but it's created in the base-chart
    // effect, which doesn't rerun on a toggle — without this, toggling benchmark while
    // hovering (without moving the pointer again) would leave the dot sitting at the old
    // benchmark's value instead of the new line. It reappears correctly on the next pointermove.
    hoverDotRef.current?.style("visibility", "hidden");
  }, [benchmark]);

  const gRef = useRef<d3.Selection<SVGGElement, unknown, null, undefined> | null>(null);
  const xRef = useRef<d3.ScaleLinear<number, number> | null>(null);
  const yRef = useRef<d3.ScaleLinear<number, number> | null>(null);
  const marginRef = useRef<{ top: number; right: number; bottom: number; left: number } | null>(null);

  const stats = useMemo((): OilPriceStats | null => {
    const nomRows = oilPrices.filter((d) => d[nomKey] !== null);
    if (!nomRows.length) return null;
    const peakRow = nomRows.reduce((a, b) => (b[nomKey] as number) > (a[nomKey] as number) ? b : a);
    const realVals = oilPrices.map((d) => d[realKey]).filter((v): v is number => v !== null);
    if (!realVals.length) return null;
    const avgReal = realVals.reduce((s, v) => s + v, 0) / realVals.length;
    return { benchmark, peak: peakRow[nomKey] as number, peakYear: peakRow.year, avgReal };
  }, [oilPrices, benchmark, nomKey, realKey]);

  useReportValue(stats, onStatsChange);

  const pinned = useMemo((): OilPricePinned | null => {
    if (hoveredYear === null) return null;
    const row = oilPrices.find((d) => d.year === hoveredYear);
    if (!row) return null;
    return { year: hoveredYear, benchmark, nominal: row[nomKey], real: row[realKey] };
  }, [hoveredYear, oilPrices, benchmark, nomKey, realKey]);

  useReportValue(pinned, onPinnedChange);

  useEffect(() => {
    setHoveredYear(null);
  }, [oilPrices, containerWidth, benchmark]);

  const ariaLabel = useMemo(() => {
    if (!oilPrices.length) return "Historical crude oil prices. No data available.";
    const [minYear, maxYear] = d3.extent(oilPrices, (d) => d.year);
    return `Historical ${benchmarkLabel(benchmark)} crude oil prices from ${minYear} to ${maxYear}, nominal and adjusted for inflation.`;
  }, [oilPrices, benchmark]);

  // Base chart: axes, gridlines, crosshair and the pointer listeners. Depends only on
  // [oilPrices, containerWidth] so toggling Brent/WTI (handled by the benchmark-series
  // effect below) never rebuilds the axes or re-attaches the pointer listeners.
  useEffect(() => {
    if (!svgRef.current || !containerRef.current || containerWidth === 0 || !oilPrices.length) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();

    const [minYear, maxYear] = d3.extent(oilPrices, (d) => d.year) as [number, number];
    const margin = { top: 16, right: containerWidth < 380 ? 44 : 60, bottom: 32, left: containerWidth < 380 ? 38 : 52 };
    const totalW = containerWidth;
    const totalH = containerWidth < 480 ? 220 : 280;
    const width = totalW - margin.left - margin.right;
    const height = totalH - margin.top - margin.bottom;

    svg.attr("width", totalW).attr("height", totalH);
    const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

    const x = d3.scaleLinear().domain([minYear, maxYear]).range([0, width]);

    // Fixed domain across both benchmarks' nominal/real columns so toggling Brent/WTI
    // swaps which line is visible without rescaling the axis.
    const allVals = oilPrices.flatMap((d) => [d.brent_nominal, d.brent_real, d.wti_nominal, d.wti_real]).filter((v): v is number => v !== null);
    const y = d3.scaleLinear().domain([0, d3.max(allVals) ?? 100]).nice().range([height, 0]);

    drawHorizontalGridLines(g, y, width, 4);

    // Populated by the benchmark-series effect below, which re-runs on every Brent/WTI
    // toggle without touching anything else drawn here.
    g.append("g").attr("class", "benchmark-series");

    g.append("g").attr("class", "chart-axis").attr("transform", `translate(0,${height})`)
      .call(d3.axisBottom(x).tickFormat(d3.format("d")).ticks(containerWidth < 420 ? 4 : 6));
    const yAxis = g.append("g").attr("class", "chart-axis")
      .call(d3.axisLeft(y).ticks(4).tickFormat((d) => `$${+d}`));
    leftAlignYAxisLabels(yAxis, margin.left);

    const crosshair = drawCrosshair(g, height);
    const hoverDot = drawHoverDot(g, LINE_COLOR);
    hoverDotRef.current = hoverDot;

    const byYear = new Map(oilPrices.map((d) => [d.year, d]));

    g.append("rect")
      .attr("width", width).attr("height", height)
      .attr("fill", "transparent").style("pointer-events", "all")
      .on("pointermove", function (event) {
        const yr = pointerToYear(event, x);
        crosshair.style("visibility", "visible").attr("x1", x(yr)).attr("x2", x(yr));
        const row = byYear.get(yr);
        const activeNomKey: NomKey = benchmarkRef.current === "brent" ? "brent_nominal" : "wti_nominal";
        const nomVal = row ? row[activeNomKey] : null;
        if (nomVal !== null && nomVal !== undefined) {
          hoverDot.style("visibility", "visible").attr("cx", x(yr)).attr("cy", y(nomVal));
        } else {
          hoverDot.style("visibility", "hidden");
        }
        setHoveredYear(yr);
      })
      .on("pointerleave", function () {
        crosshair.style("visibility", "hidden");
        hoverDot.style("visibility", "hidden");
        // Intentional: pinned panel stays frozen at the last hovered year, do not reset hoveredYear here
      });

    gRef.current = g;
    xRef.current = x;
    yRef.current = y;
    marginRef.current = margin;
  }, [oilPrices, containerWidth]);

  // Benchmark-specific series: the nominal/real lines, tick dots and end-of-line callout.
  // Re-runs on every Brent/WTI toggle, but only rebuilds this small subtree rather than the
  // axes, gridlines, crosshair or pointer listeners set up by the base-chart effect above.
  useEffect(() => {
    const g = gRef.current;
    const x = xRef.current;
    const y = yRef.current;
    const margin = marginRef.current;
    if (!g || !x || !y || !margin || !oilPrices.length) return;

    const series = g.select<SVGGElement>(".benchmark-series");
    series.selectAll("*").remove();

    const nomLine = d3.line<OilPriceRow>().defined((d) => d[nomKey] !== null).x((d) => x(d.year)).y((d) => y(d[nomKey] as number)).curve(d3.curveMonotoneX);
    const realLine = d3.line<OilPriceRow>().defined((d) => d[realKey] !== null).x((d) => x(d.year)).y((d) => y(d[realKey] as number)).curve(d3.curveMonotoneX);

    series.append("path").datum(oilPrices).attr("fill", "none").attr("stroke", LINE_COLOR)
      .attr("stroke-width", 1.5).attr("stroke-dasharray", FORECAST_DASH).attr("opacity", 0.4).attr("d", realLine);
    series.append("path").datum(oilPrices).attr("fill", "none").attr("stroke", LINE_COLOR)
      .attr("stroke-width", 2.25).attr("d", nomLine);

    const byYear = new Map(oilPrices.map((d) => [d.year, d]));
    oilPrices.map((d) => d.year).filter((yr) => yr % 5 === 0).forEach((yr) => {
      const row = byYear.get(yr);
      if (!row || row[nomKey] === null) return;
      drawTickDot(series, x(yr), y(row[nomKey] as number), LINE_COLOR);
    });

    const lastRow = oilPrices[oilPrices.length - 1];
    if (lastRow[nomKey] !== null) {
      drawLeaderCallout(series, x(lastRow.year) + 8, y(lastRow[nomKey] as number), LINE_COLOR, `$${(lastRow[nomKey] as number).toFixed(2)}`, margin.right - 12);
    }
  }, [oilPrices, benchmark, nomKey, realKey, containerWidth]);

  return (
    <div className="flex flex-col gap-4">
      <div className="max-w-[220px]">
        <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-muted block mb-1.5">Price Benchmark</span>
        <BenchmarkToggle value={benchmark} onChange={setBenchmark} />
      </div>

      <div ref={containerRef} className="w-full" style={{ touchAction: "pan-y" }}>
        <svg ref={svgRef} className="w-full" style={{ overflow: "visible" }} role="img" aria-label={ariaLabel} />
      </div>

      <div className="flex gap-5 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span className="block w-3.5 h-0.5 bg-navy-600" aria-hidden="true" />Nominal</span>
        <span className="flex items-center gap-1.5"><span className="block w-3.5 h-0.5 bg-navy-600 opacity-40" aria-hidden="true" />Adjusted (2025 dollars)</span>
      </div>
    </div>
  );
}

export default memo(HistoricalOilPricesChart);
