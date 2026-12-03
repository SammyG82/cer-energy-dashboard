"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as d3 from "d3";
import type { EvRow, GdpMeta, OilPriceRow } from "@/lib/data";
import { dn, AGGREGATES } from "@/lib/data";
import {
  useContainerSize, useDebouncedValue, useReportValue, drawHorizontalGridLines, drawForecastBoundary, drawCrosshair, drawTickDot,
  drawLeaderCallout, useEvForecastBoundary, FORECAST_DASH, pointerToYear, SINGLE_SERIES_LINE_COLOR, pickAxisUnit,
  leftAlignYAxisLabels,
} from "@/lib/ui-utils";
import Select from "@/components/ui/Select";
import BenchmarkToggle, { benchmarkLabel, type Benchmark } from "@/components/ui/BenchmarkToggle";
import ErrorMessage from "@/components/ui/ErrorMessage";

export interface OilSavingsPoint {
  year: number;
  isProjected: boolean;
  country: string;
  sales: number;
  oilDisplaced: number;
  costSavings: number;
  gdpPercent: number;
  /** True when costSavings/gdpPercent rest on a guessed fallback price, not real EIA data. */
  priceUnavailable: boolean;
}

interface Props {
  evData: EvRow[];
  gdpMeta: GdpMeta[];
  oilPrices: OilPriceRow[];
  oilPricesError?: string | null;
  onStatsChange?: (stats: OilSavingsPoint) => void;
  onPinnedChange?: (pinned: OilSavingsPoint | null) => void;
}

const GALLONS_PER_EV = 1300;
const GALLONS_PER_BARREL = 42;
const FALLBACK_PRICE = 75;
const LINE_COLOR = SINGLE_SERIES_LINE_COLOR;

// evIndex keys rows as `region|year|type` so a lookup for a given (country, year) is O(1)
// instead of scanning the full evData array — this runs once per plotted year on every
// render of the chart's draw effect, including every tick of the adoption/price sliders.
function compute(evRegion: string, year: number, adoption: number, meta: GdpMeta, evIndex: Map<string, EvRow>, oilPrice: number, forecastBoundary: number) {
  const preferredType = year >= forecastBoundary ? "Forecast" : "Actual";
  const otherType = preferredType === "Forecast" ? "Actual" : "Forecast";
  const row = evIndex.get(`${evRegion}|${year}|${preferredType}`) ?? evIndex.get(`${evRegion}|${year}|${otherType}`);
  const sales = (row?.ev_sales ?? 0) * adoption;
  const oilDisplaced = (sales * GALLONS_PER_EV) / (GALLONS_PER_BARREL * 1_000_000);
  const costSavings = (oilDisplaced * oilPrice) / 1_000;
  const gdpPercent = meta.gdp > 0 ? (costSavings / meta.gdp) * 100 : 0;
  return { sales, oilDisplaced, costSavings, gdpPercent };
}

export function fmtOilDisplaced(v: number): string {
  if (v === 0) return "0";
  if (v >= 1) return `${v.toFixed(0)}M`;
  if (v >= 0.1) return `${v.toFixed(1)}M`;
  return `${(v * 1000).toFixed(0)}k`;
}

// Switches to millions below $1B, same magnitude-adaptive idea as fmtOilDisplaced above —
// a smaller country's savings can be a fraction of a billion for most of the chart's range,
// and rounding those to whole billions collapses every tick to "$0B". Drops the ".0" for a
// round number (axis ticks are usually round) but keeps one decimal otherwise (e.g. a
// single highlighted stat like "$19.4B").
function formatCostValue(v: number, unit: "B" | "M"): string {
  if (v === 0) return "$0";
  if (unit === "M") return `$${Math.round(v * 1000)}M`;
  const rounded = Math.round(v * 10) / 10;
  return Number.isInteger(rounded) ? `$${rounded.toFixed(0)}B` : `$${rounded.toFixed(1)}B`;
}

export function fmtCostSavings(v: number): string {
  return formatCostValue(v, Math.abs(v) < 1 ? "M" : "B");
}

// A single missing year within range (a data gap) falls back to the nearest year on record
// rather than always the latest, so a gap near the start of the series doesn't silently
// borrow the most recent decade's price.
function findOilPriceRow(yr: number, oilPrices: OilPriceRow[]): OilPriceRow | undefined {
  if (!oilPrices.length) return undefined;
  return oilPrices.find((r) => r.year === yr)
    ?? oilPrices.reduce((closest, r) => Math.abs(r.year - yr) < Math.abs(closest.year - yr) ? r : closest);
}

// Historical years use that year's own real benchmark price; years beyond the latest real
// data use the custom-price slider instead. ?? FALLBACK_PRICE applies per-row so a missing
// row, or a row whose benchmark field is null, degrades gracefully instead of throwing.
function lookupOilPrice(yr: number, oilPrices: OilPriceRow[], benchmark: Benchmark, latestDataYear: number, customPriceValue: number): number {
  if (yr > latestDataYear) return customPriceValue;
  const row = findOilPriceRow(yr, oilPrices);
  if (!row) return FALLBACK_PRICE;
  return (benchmark === "brent" ? row.brent_nominal : row.wti_nominal) ?? FALLBACK_PRICE;
}

function EvOilSavingsChart({ evData, gdpMeta, oilPrices, oilPricesError, onStatsChange, onPinnedChange }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const { width: containerWidth } = useContainerSize(containerRef);
  const priceInitialisedRef = useRef(false);

  const forecastBoundary = useEvForecastBoundary(evData);
  const evIndex = useMemo(() => {
    const map = new Map<string, EvRow>();
    for (const d of evData) map.set(`${d.region_country}|${d.year}|${d.type}`, d);
    return map;
  }, [evData]);

  const gdpRegionSet = useMemo(() => new Set(gdpMeta.map((m) => m.region)), [gdpMeta]);
  const countryOptions = useMemo(
    () => Array.from(new Set(evData.map((d) => d.region_country)))
      .filter((c) => !AGGREGATES.has(c) && gdpRegionSet.has(c))
      .sort((a, b) => dn(a).localeCompare(dn(b))),
    [evData, gdpRegionSet]
  );

  const [country, setCountry] = useState(() => countryOptions[0] ?? "");
  useEffect(() => {
    if (countryOptions.length && !countryOptions.includes(country)) setCountry(countryOptions[0]);
  }, [countryOptions, country]);

  // Scoped to the selected country's own rows, not the global union across all countries —
  // some countries have a shorter history than others (e.g. Australia starts in 2011, not
  // 2010), and a global year domain would plot/hover years that country has no data for.
  const years = useMemo(
    () => Array.from(new Set(evData.filter((d) => d.region_country === country).map((d) => d.year))).sort((a, b) => a - b),
    [evData, country]
  );

  const defaultYear = useMemo(() => {
    if (!years.length) return 0;
    const lastHist = isFinite(forecastBoundary) ? forecastBoundary - 1 : null;
    return lastHist !== null && years.includes(lastHist) ? lastHist : years[years.length - 1];
  }, [years, forecastBoundary]);

  const [adoption, setAdoption] = useState(1.0);
  const [benchmark, setBenchmark] = useState<Benchmark>("brent");
  const [customBrentPrice, setCustomBrentPrice] = useState<number>(FALLBACK_PRICE);
  const [customWtiPrice, setCustomWtiPrice] = useState<number>(FALLBACK_PRICE);
  const [hoveredYear, setHoveredYear] = useState<number | null>(null);

  useEffect(() => {
    if (priceInitialisedRef.current || !oilPrices.length) return;
    priceInitialisedRef.current = true;
    const lastRow = oilPrices[oilPrices.length - 1];
    setCustomBrentPrice(Math.max(40, Math.min(150, lastRow.brent_nominal ?? FALLBACK_PRICE)));
    setCustomWtiPrice(Math.max(40, Math.min(150, lastRow.wti_nominal ?? FALLBACK_PRICE)));
  }, [oilPrices]);

  const customPrice = benchmark === "brent" ? customBrentPrice : customWtiPrice;
  const setCustomPrice = benchmark === "brent" ? setCustomBrentPrice : setCustomWtiPrice;

  const meta = useMemo(() => gdpMeta.find((m) => m.region === country), [gdpMeta, country]);

  const effectiveYear = hoveredYear ?? defaultYear;
  const isProjected = effectiveYear >= forecastBoundary;
  const latestDataYear = useMemo(() => oilPrices.length ? oilPrices[oilPrices.length - 1].year : Infinity, [oilPrices]);
  // Whether the currently displayed year is past the real oil-price data, i.e. the custom
  // price slider actually applies to it.
  const beyondData = effectiveYear > latestDataYear;
  // True when the displayed year's own costSavings/gdpPercent rest on the guessed
  // FALLBACK_PRICE rather than a real benchmark value — either there's no matching row at
  // all, or the row exists but that benchmark's field is null for this year. Years beyond
  // the real data are excluded, the custom-price slider intentionally applies there.
  const priceUnavailable = useMemo(() => {
    if (beyondData) return false;
    const row = findOilPriceRow(effectiveYear, oilPrices);
    if (!row) return true;
    return (benchmark === "brent" ? row.brent_nominal : row.wti_nominal) === null;
  }, [beyondData, effectiveYear, oilPrices, benchmark]);

  const priceForYear = useCallback(
    (yr: number) => lookupOilPrice(yr, oilPrices, benchmark, latestDataYear, customPrice),
    [oilPrices, benchmark, customPrice, latestDataYear]
  );

  // Debounced copy of the adoption slider, used only by the draw effect below, so dragging
  // it doesn't trigger a full D3 teardown/rebuild on every tick. The price slider redraws
  // live instead, it only ever moves a cheap ~25-point line, so there's nothing to debounce.
  const adoptionDraw = useDebouncedValue(adoption, 120);

  const currentPoint = useMemo((): OilSavingsPoint => {
    if (!meta) return { year: effectiveYear, isProjected, country, sales: 0, oilDisplaced: 0, costSavings: 0, gdpPercent: 0, priceUnavailable };
    const price = priceForYear(effectiveYear);
    const { sales, oilDisplaced, costSavings, gdpPercent } = compute(meta.region, effectiveYear, adoption, meta, evIndex, price, forecastBoundary);
    return { year: effectiveYear, isProjected, country, sales, oilDisplaced, costSavings, gdpPercent, priceUnavailable };
  }, [meta, effectiveYear, isProjected, country, adoption, evIndex, forecastBoundary, priceForYear, priceUnavailable]);

  useReportValue(currentPoint, onStatsChange);
  useReportValue(hoveredYear !== null ? currentPoint : null, onPinnedChange);

  useEffect(() => {
    setHoveredYear(null);
  }, [evData, containerWidth, country, adoption, benchmark, customPrice]);

  const ariaLabel = useMemo(() => {
    if (!meta) return `${dn(country)} EV oil savings. No data available.`;
    if (currentPoint.priceUnavailable) return `${dn(country)} EV oil savings for ${currentPoint.year}. Oil price data unavailable.`;
    return `${dn(country)} EV oil savings. ${fmtCostSavings(currentPoint.costSavings)} saved in ${currentPoint.year}, ${currentPoint.gdpPercent.toFixed(3)}% of GDP.`;
  }, [country, meta, currentPoint]);

  useEffect(() => {
    if (!svgRef.current || !containerRef.current || containerWidth === 0 || !meta || !years.length) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();

    const [minYear, maxYear] = d3.extent(years) as [number, number];
    const totalW = containerWidth;
    // Right margin fits the end-of-line "$XX.XB" callout (shorter than OilForecastChart's
    // country-name callout, so a smaller guessed constant than its 92px).
    const margin = { top: 16, right: containerWidth < 380 ? 50 : 70, bottom: 32, left: containerWidth < 380 ? 44 : 60 };
    const totalH = containerWidth < 480 ? 240 : 300;
    const width = totalW - margin.left - margin.right;
    const height = totalH - margin.top - margin.bottom;

    svg.attr("width", totalW).attr("height", totalH);
    const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

    const x = d3.scaleLinear().domain([minYear, maxYear]).range([0, width]);

    const series = years.map((yr) => {
      const price = priceForYear(yr);
      const { costSavings } = compute(meta.region, yr, adoptionDraw, meta, evIndex, price, forecastBoundary);
      return { year: yr, cost: costSavings };
    });

    const y = d3.scaleLinear()
      .domain([0, (d3.max(series, (d) => d.cost) ?? 1) * 1.1])
      .nice()
      .range([height, 0]);

    drawHorizontalGridLines(g, y, width, 5);

    const history = series.filter((d) => d.year <= forecastBoundary);
    const forecast = series.filter((d) => d.year >= forecastBoundary);

    if (forecast.length > 0 && isFinite(forecastBoundary)) drawForecastBoundary(g, x, forecastBoundary, height);

    const line = d3.line<{ year: number; cost: number }>()
      .x((d) => x(d.year)).y((d) => y(d.cost)).curve(d3.curveMonotoneX);

    if (history.length >= 1) {
      g.append("path").datum(history).attr("fill", "none").attr("stroke", LINE_COLOR)
        .attr("stroke-width", 2).attr("d", line);
    }
    if (forecast.length >= 1) {
      g.append("path").datum(forecast).attr("fill", "none").attr("stroke", LINE_COLOR)
        .attr("stroke-width", 2).attr("stroke-dasharray", FORECAST_DASH).attr("d", line);
    }

    const byYear = new Map(series.map((d) => [d.year, d]));
    years.filter((yr) => yr % 5 === 0).forEach((yr) => {
      const row = byYear.get(yr);
      if (!row) return;
      drawTickDot(g, x(yr), y(row.cost), LINE_COLOR);
    });

    const lastPoint = byYear.get(maxYear);
    if (lastPoint) {
      drawLeaderCallout(g, x(maxYear) + 8, y(lastPoint.cost), LINE_COLOR, fmtCostSavings(lastPoint.cost), margin.right - 12);
    }

    g.append("g").attr("class", "chart-axis").attr("transform", `translate(0,${height})`)
      .call(d3.axisBottom(x).tickFormat(d3.format("d")).ticks(containerWidth < 380 ? 4 : 6));
    // One unit for the whole axis, decided from the domain's upper bound rather than
    // per-tick — d3's "nice" ticks can straddle the $1B boundary (e.g. 0, 0.3, 0.6, 0.9,
    // 1.2), and formatting each tick independently would mix "$300M" with "$1.2B" on the
    // same axis.
    const axisUnit = pickAxisUnit<"B" | "M">(y.domain()[1], [[1, "B"], [0, "M"]]);
    const yAxis = g.append("g").attr("class", "chart-axis")
      .call(d3.axisLeft(y).tickFormat((v) => formatCostValue(+v, axisUnit)).ticks(5));
    leftAlignYAxisLabels(yAxis, margin.left);

    const crosshair = drawCrosshair(g, height);

    g.append("rect")
      .attr("width", width).attr("height", height)
      .attr("fill", "transparent").style("pointer-events", "all")
      .on("pointermove", function (event) {
        const yr = pointerToYear(event, x);
        crosshair.style("visibility", "visible").attr("x1", x(yr)).attr("x2", x(yr));
        setHoveredYear(yr);
      })
      .on("pointerleave", function () {
        crosshair.style("visibility", "hidden");
        // Intentional: stats/panel stay frozen at the last hovered year, do not reset hoveredYear here
      });
  }, [years, meta, adoptionDraw, evIndex, forecastBoundary, priceForYear, containerWidth]);

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 min-[540px]:grid-cols-2 gap-x-6 gap-y-5">
        <div>
          <label htmlFor="oil-savings-country" className="text-[11px] font-bold uppercase tracking-[0.06em] text-muted block mb-1.5">Country</label>
          <Select id="oil-savings-country" value={country} onChange={setCountry} options={countryOptions} displayName={dn} fullWidth />
        </div>

        <div>
          <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-muted block mb-1.5">Price Benchmark</span>
          <BenchmarkToggle value={benchmark} onChange={setBenchmark} />
        </div>

        <div>
          <div className="flex justify-between items-baseline mb-1">
            <label htmlFor="oil-savings-adoption" className="text-[11px] font-bold uppercase tracking-[0.06em] text-muted">EV Adoption Rate</label>
            <span className="text-sm font-bold text-navy-700">{adoption.toFixed(1)}x</span>
          </div>
          <input id="oil-savings-adoption" type="range" min={0.5} max={3} step={0.1} value={adoption}
            aria-label="EV adoption rate multiplier"
            onChange={(e) => setAdoption(parseFloat(e.target.value))}
            className="w-full focus:outline-none focus:ring-2 focus:ring-slate-500" />
          <p className="text-xs mt-1 text-neutral-400">0.5x is half the projected rate, 3x is triple the projected rate</p>
        </div>

        {/* Intentional: always enabled, never greyed out, even while hovering historical years.
            The value only feeds lookupOilPrice for years beyond latestDataYear; the helper text below explains that. */}
        <div>
          <div className="flex justify-between items-baseline mb-1">
            <label htmlFor="oil-savings-price" className="text-[11px] font-bold uppercase tracking-[0.06em] text-muted">
              {benchmarkLabel(benchmark)} Price Assumption
            </label>
            <span className="text-sm font-bold text-navy-700">
              ${customPrice.toFixed(0)}/bbl
            </span>
          </div>
          <input id="oil-savings-price" type="range" min={40} max={150} step={1} value={customPrice}
            className="w-full focus:outline-none focus:ring-2 focus:ring-slate-500"
            aria-label={`Custom ${benchmarkLabel(benchmark)} oil price assumption`}
            onChange={(e) => setCustomPrice(Math.max(40, Math.min(150, parseFloat(e.target.value))))} />
          <p className="text-xs mt-1 text-neutral-400">
            {isFinite(latestDataYear)
              ? `Only applies to forecast years (after ${latestDataYear})`
              : oilPricesError
                ? "Unavailable, oil price data failed to load"
                : "Unlocks once oil price data finishes loading"}
          </p>
        </div>
      </div>

      {oilPricesError && <ErrorMessage message={oilPricesError} />}

      <div ref={containerRef} className="w-full" style={{ touchAction: "pan-y" }}>
        <svg ref={svgRef} className="w-full" style={{ overflow: "visible" }} role="img" aria-label={ariaLabel} />
      </div>
    </div>
  );
}

export default memo(EvOilSavingsChart);
