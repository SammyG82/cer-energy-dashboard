"use client";

import { useEffect, useLayoutEffect, useRef, useState, useMemo, memo } from "react";
import * as d3 from "d3";
import type { EvRow } from "@/lib/data";
import { fmtEvSales, dn, AGGREGATES } from "@/lib/data";
import { useContainerSize, drawHorizontalGridLines, drawForecastBoundary, drawCrosshair, drawTickDot, useEvForecastBoundary, FORECAST_DASH } from "@/lib/ui-utils";
import Select from "@/components/ui/Select";

const EV_TREND_COLOR = "#0d9488";

interface Props {
  data: EvRow[];
  onStatsChange?: (stats: TrendStats) => void;
  /** Reports the pinned detail-panel data so a parent can render it in its own side panel. */
  onPinnedChange?: (pinned: Pinned | null) => void;
}

export interface TrendStats {
  latest: EvRow | null;
  peak: EvRow | null;
  cagr: string | null;
  first: EvRow | null;
  forecast2030: EvRow | null;
}

export interface Pinned {
  year: number;
  sales: number;
  yoy: number | null;
  isForecast: boolean;
}

const FORECAST_TARGET_YEAR = 2030;

function EvTrendChart({ data, onStatsChange, onPinnedChange }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const { width: containerWidth } = useContainerSize(containerRef);
  const [pinned, setPinned] = useState<Pinned | null>(null);

  const countries = useMemo(
    () => Array.from(new Set(data.map((d) => d.region_country))).filter((c) => !AGGREGATES.has(c)).sort((a, b) => dn(a).localeCompare(dn(b))),
    [data]
  );

  const [country, setCountry] = useState(() => countries[0] ?? "");

  useEffect(() => {
    if (countries.length && !countries.includes(country)) setCountry(countries[0]);
  }, [countries, country]);

  useEffect(() => { setPinned(null); }, [country, data, containerWidth]);

  const countryData = useMemo(
    () => data.filter((d) => d.region_country === country).sort((a, b) => a.year - b.year),
    [data, country]
  );

  const forecastBoundary = useEvForecastBoundary(data);

  useEffect(() => {
    if (!svgRef.current || !containerRef.current || !countryData.length || containerWidth === 0) return;

    const history = countryData.filter((d) => d.year <= forecastBoundary);
    const forecast = countryData.filter((d) => d.year >= forecastBoundary);

    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();

    const totalW = containerWidth;
    const margin = { top: 16, right: 24, bottom: 32, left: containerWidth < 380 ? 44 : 60 };
    const totalH = containerWidth < 480 ? 240 : 300;
    const width = totalW - margin.left - margin.right;
    const height = totalH - margin.top - margin.bottom;

    svg.attr("width", totalW).attr("height", totalH);
    const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

    const [minYear = 2010, maxYear = 2035] = d3.extent(countryData, (d) => d.year);
    const x = d3.scaleLinear()
      .domain([minYear, maxYear])
      .range([0, width]);

    const y = d3.scaleLinear()
      .domain([0, (d3.max(countryData, (d) => d.ev_sales) ?? 1) * 1.1])
      .nice()
      .range([height, 0]);

    drawHorizontalGridLines(g, y, width, 5);

    if (forecast.length > 0) {
      drawForecastBoundary(g, x, forecastBoundary, height);
    }

    const line = d3.line<EvRow>()
      .x((d) => x(d.year))
      .y((d) => y(d.ev_sales))
      .curve(d3.curveMonotoneX);

    const area = d3.area<EvRow>()
      .x((d) => x(d.year))
      .y0(height)
      .y1((d) => y(d.ev_sales))
      .curve(d3.curveMonotoneX);

    if (history.length >= 1) {
      g.append("path").datum(history)
        .attr("fill", EV_TREND_COLOR).attr("opacity", 0.08)
        .attr("d", area);

      g.append("path").datum(history)
        .attr("fill", "none").attr("stroke", EV_TREND_COLOR)
        .attr("stroke-width", 2).attr("d", line);
    }

    if (forecast.length >= 1) {
      g.append("path").datum(forecast)
        .attr("fill", "none").attr("stroke", EV_TREND_COLOR)
        .attr("stroke-width", 2).attr("stroke-dasharray", FORECAST_DASH)
        .attr("d", line);
    }

    const byYear = new Map(countryData.map((d) => [d.year, d]));
    const tickYears = Array.from(new Set(countryData.map((d) => d.year))).filter((yr) => yr % 5 === 0);
    tickYears.forEach((yr) => {
      const row = byYear.get(yr);
      if (!row) return;
      drawTickDot(g, x(yr), y(row.ev_sales), EV_TREND_COLOR);
    });

    g.append("g").attr("class", "chart-axis").attr("transform", `translate(0,${height})`)
      .call(d3.axisBottom(x).tickFormat(d3.format("d")).ticks(containerWidth < 380 ? 4 : 6));

    g.append("g").attr("class", "chart-axis")
      .call(d3.axisLeft(y).tickFormat((v) => fmtEvSales(+v)).ticks(5));

    const crosshair = drawCrosshair(g, height);

    let lastPinnedYear: number | null = null;
    g.append("rect")
      .attr("width", width).attr("height", height)
      .attr("fill", "transparent").style("pointer-events", "all")
      .on("pointermove", function (event) {
        const [mx] = d3.pointer(event);
        const [xMin, xMax] = x.domain();
        const year = Math.round(Math.max(xMin, Math.min(xMax, x.invert(mx))));
        const currentRow = byYear.get(year);
        if (!currentRow) { crosshair.style("visibility", "hidden"); return; }
        crosshair.style("visibility", "visible").attr("x1", x(year)).attr("x2", x(year));
        const prevRow = byYear.get(year - 1);
        const sales = currentRow.ev_sales;
        const yoy = prevRow && prevRow.ev_sales > 0
          ? ((sales - prevRow.ev_sales) / prevRow.ev_sales) * 100
          : null;
        if (year !== lastPinnedYear) {
          lastPinnedYear = year;
          setPinned({ year, sales, yoy, isForecast: year >= forecastBoundary });
        }
      })
      .on("pointerleave", function () {
        crosshair.style("visibility", "hidden");
        // Intentional: pinned panel stays frozen at the last hovered year — do not call setPinned(null) here
      });
  }, [countryData, forecastBoundary, containerWidth]);

  const historicalRows = useMemo(() => countryData.filter((d) => d.type === "Actual" && d.year <= forecastBoundary), [countryData, forecastBoundary]);

  const { peak, latest, cagr, first, forecast2030 } = useMemo(() => {
    const peak = historicalRows.length > 0
      ? historicalRows.reduce((best, d) => d.ev_sales > best.ev_sales ? d : best, historicalRows[0])
      : null;
    const latest = historicalRows[historicalRows.length - 1] ?? null;
    const first = historicalRows.find((d) => d.ev_sales > 0) ?? null;
    const cagrRaw = first && latest && latest.year > first.year
      ? (Math.pow(latest.ev_sales / first.ev_sales, 1 / (latest.year - first.year)) - 1) * 100
      : null;
    const cagr = cagrRaw !== null ? (Object.is(cagrRaw, -0) ? "0.0" : cagrRaw.toFixed(1)) : null;
    const candidates2030 = countryData.filter((d) => d.year === FORECAST_TARGET_YEAR);
    const forecast2030 = candidates2030.find((d) => d.type === "Forecast") ?? null;
    return { peak, latest, cagr, first, forecast2030 };
  }, [historicalRows, countryData]);

  const ariaLabel = useMemo(() => {
    if (!latest) return `${dn(country)} EV sales trend: no data available.`;
    const parts: string[] = [`${dn(country)} EV sales trend: ${fmtEvSales(latest.ev_sales)} vehicles in ${latest.year}`];
    if (cagr) parts.push(`${cagr}% annual growth since first sale`);
    if (peak) parts.push(`peak year ${peak.year}`);
    if (forecast2030) parts.push(`2030 forecast: ${fmtEvSales(forecast2030.ev_sales)}`);
    return parts.join(", ") + ".";
  }, [country, latest, cagr, peak, forecast2030]);

  // useLayoutEffect, not useEffect: this fires synchronously after DOM mutation but
  // before the browser paints, so a parent side panel commits its new values in the
  // same paint as the chart — useEffect would let the panel paint one frame behind.
  // Deps list the object's primitive fields, not the object literal itself, so this
  // doesn't refire every render from a fresh object identity. See EvShareChart's
  // equivalent effect for why this isn't pulled into a shared hook with onPinnedChange below.
  useLayoutEffect(() => {
    onStatsChange?.({ latest, peak, cagr, first, forecast2030 });
  }, [latest?.year, latest?.ev_sales, peak?.year, peak?.ev_sales, cagr, first?.year, first?.ev_sales, forecast2030?.ev_sales, onStatsChange]);

  // Same useLayoutEffect-not-useEffect reasoning as above; this one just forwards the
  // already-stable `pinned` state value, unlike the object literal above.
  useLayoutEffect(() => {
    onPinnedChange?.(pinned);
  }, [pinned, onPinnedChange]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3 flex-wrap">
        <label htmlFor="trend-country-select" className="text-[11px] font-bold uppercase tracking-[0.06em] text-muted">Country</label>
        <Select id="trend-country-select" value={country} onChange={setCountry} options={countries} displayName={dn} />
      </div>

      <div ref={containerRef} className="w-full" style={{ touchAction: "pan-y" }}>
        <svg ref={svgRef} className="w-full" role="img" aria-label={ariaLabel} />
      </div>

    </div>
  );
}

export default memo(EvTrendChart);
