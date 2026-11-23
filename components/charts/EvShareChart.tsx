"use client";

import { useEffect, useRef, useState, useMemo } from "react";
import * as d3 from "d3";
import type { EvRow } from "@/lib/data";
import { fmtEvSales, dn, AGGREGATES } from "@/lib/data";
import { tooltipStyle, useContainerSize, useEvForecastBoundary, CHART_TEXT, GRID_STROKE, RANK_COLORS, colorForRank, INK, STAT_BAR_CLASS } from "@/lib/ui-utils";
import ForecastBadge from "@/components/ui/ForecastBadge";
import StatCard from "@/components/ui/StatCard";
import RankedLegend from "@/components/ui/RankedLegend";
import { ForecastStatusRow } from "@/components/ui/PreviewTooltip";

interface Props {
  data: EvRow[];
  preview?: boolean;
}

interface Tooltip {
  country: string;
  sales: number;
  sharePct: number;
  rank: number;
}

const BAR_OPACITY = 1;

export default function EvShareChart({ data, preview = false }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const { width: containerWidth, height: containerHeight } = useContainerSize(containerRef);
  const [tooltip, setTooltip] = useState<Tooltip | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const prevSvgParamsRef = useRef<{ containerWidth: number; preview: boolean; data: EvRow[]; excluded: Set<string> } | null>(null);
  const focusIndexAfterRedrawRef = useRef<number | null>(null);
  const suppressNextFocusTooltipRef = useRef(false);

  const topN = preview ? 10 : 20;

  const years = useMemo(
    () => Array.from(new Set(data.map((d) => d.year))).sort((a, b) => a - b),
    [data]
  );
  const [year, setYear] = useState(() => years[years.length - 1] ?? 0);

  useEffect(() => {
    if (years.length) setYear(years[years.length - 1]);
  }, [years]);

  useEffect(() => {
    setTooltip(null);
    setTooltipPos(null);
  }, [year, data, containerWidth, excluded]);

  useEffect(() => {
    setExcluded(new Set());
  }, [data]);

  // AGGREGATES (EU27, World, Rest of the world, Central and South America) are excluded here —
  // this chart only ever shows individual countries, not regional aggregates.
  const filtered = useMemo(
    () => data
      .filter((d) => d.year === year && !AGGREGATES.has(d.region_country))
      .sort((a, b) => b.ev_sales - a.ev_sales)
      .filter((d) => !excluded.has(d.region_country))
      .slice(0, topN),
    [data, year, topN, excluded]
  );

  const total = useMemo(() => d3.sum(filtered, (d) => d.ev_sales), [filtered]);

  const displayNameMap = useMemo(
    () => new Map(filtered.map((d) => [d.region_country, dn(d.region_country)])),
    [filtered]
  );

  const forecastBoundary = useEvForecastBoundary(data);

  useEffect(() => {
    if (!svgRef.current || !containerRef.current || !filtered.length || containerWidth === 0) return;

    const prev = prevSvgParamsRef.current;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const animate = !reducedMotion && (!prev || prev.containerWidth !== containerWidth || prev.preview !== preview || prev.data !== data || prev.excluded !== excluded);
    prevSvgParamsRef.current = { containerWidth, preview, data, excluded };

    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();

    const totalW = containerWidth;
    const isNarrow = containerWidth < 420;
    const margin = { top: 8, right: isNarrow ? 46 : 52, bottom: 8, left: isNarrow ? 117 : (preview ? 127 : 137) };
    const axisFontSize = "10.5px";
    const barH = 28;
    const gap = 4;
    const height = filtered.length * (barH + gap);
    const width = totalW - margin.left - margin.right;

    svg.attr("width", totalW).attr("height", height + margin.top + margin.bottom);
    const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

    const x = d3.scaleLinear().domain([0, d3.max(filtered, (d) => d.ev_sales) ?? 1]).range([0, width]);
    const y = d3.scaleBand()
      .domain(filtered.map((d) => displayNameMap.get(d.region_country) ?? dn(d.region_country)))
      .range([0, height])
      .padding(0.15);

    g.selectAll(".chart-grid-line")
      .data(x.ticks(4))
      .enter()
      .append("line")
      .attr("class", "chart-grid-line")
      .attr("x1", (d) => x(d)).attr("x2", (d) => x(d))
      .attr("y1", 0).attr("y2", height)
      .attr("stroke", GRID_STROKE).attr("stroke-dasharray", "3").attr("opacity", 0.6);

    const rankMap = new Map(filtered.map((r, i) => [r.region_country, i + 1]));
    const rankByDisplay = new Map(filtered.map((d) => [displayNameMap.get(d.region_country) ?? dn(d.region_country), rankMap.get(d.region_country) ?? null]));

    g.selectAll(".rank-label")
      .data(filtered)
      .enter()
      .append("text")
      .attr("class", "rank-label")
      .attr("x", -margin.left + 6)
      .attr("y", (d) => (y(displayNameMap.get(d.region_country) ?? dn(d.region_country)) ?? 0) + y.bandwidth() / 2)
      .attr("dy", "0.35em")
      .attr("font-size", axisFontSize)
      .attr("font-variant-numeric", "tabular-nums")
      .attr("fill", CHART_TEXT)
      .attr("pointer-events", "none")
      .text((d) => {
        const r = rankMap.get(d.region_country);
        return r ? String(r).padStart(2, "0") : "";
      });

    const barsSel = g.selectAll<SVGRectElement, EvRow>(".bar")
      .data(filtered)
      .enter()
      .append("rect")
      .attr("class", "bar")
      .attr("x", 0)
      .attr("y", (d) => y(displayNameMap.get(d.region_country) ?? dn(d.region_country)) ?? 0)
      .attr("height", y.bandwidth())
      .attr("rx", 2)
      .attr("fill", (d) => colorForRank(rankMap.get(d.region_country) ?? RANK_COLORS.length))
      .attr("fill-opacity", BAR_OPACITY)
      .attr("width", 0);

    const resetBarOpacities = (opacity: number) => {
      barsSel.attr("fill-opacity", opacity).attr("stroke", "none").attr("stroke-width", 0);
    };

    let activeBar: string | null = null;
    barsSel
      .attr("cursor", "pointer")
      .on("pointermove", function (event, d) {
        if (activeBar !== d.region_country) {
          activeBar = d.region_country;
          resetBarOpacities(0.3);
          d3.select(this)
            .attr("fill-opacity", 1.0)
            .attr("stroke", INK)
            .attr("stroke-width", 1.5);
          const rank = rankMap.get(d.region_country) ?? 0;
          setTooltip({ country: dn(d.region_country), sales: d.ev_sales, sharePct: total > 0 ? (d.ev_sales / total) * 100 : 0, rank });
        }
        const [mx, my] = d3.pointer(event, containerRef.current);
        setTooltipPos({ x: mx, y: my });
      })
      .on("pointerleave", function () {
        activeBar = null;
        resetBarOpacities(BAR_OPACITY);
        setTooltip(null);
        setTooltipPos(null);
      })
      .on("click", (_event, d) => {
        setTooltip(null);
        setTooltipPos(null);
        setExcluded((prev) => new Set([...prev, d.region_country]));
      });

    barsSel
      .attr("tabindex", "0")
      .attr("role", "button")
      .attr("aria-label", (d) => `${dn(d.region_country)}: ${fmtEvSales(d.ev_sales)} vehicles — click to hide`)
      .on("keydown", function (event, d) {
        const e = event as KeyboardEvent;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          focusIndexAfterRedrawRef.current = filtered.findIndex((r) => r.region_country === d.region_country);
          setTooltip(null);
          setTooltipPos(null);
          setExcluded((prev) => new Set([...prev, d.region_country]));
        }
      })
      .on("focus", function (_, d) {
        d3.select(this).style("outline", `2px solid ${CHART_TEXT}`).style("outline-offset", "2px");
        if (suppressNextFocusTooltipRef.current) { suppressNextFocusTooltipRef.current = false; return; }
        const rect = (this as SVGRectElement).getBoundingClientRect();
        const containerRect = containerRef.current?.getBoundingClientRect();
        if (containerRect) {
          const rank = rankMap.get(d.region_country) ?? 0;
          setTooltip({ country: dn(d.region_country), sales: d.ev_sales, sharePct: total > 0 ? (d.ev_sales / total) * 100 : 0, rank });
          setTooltipPos({ x: rect.right - containerRect.left + 8, y: rect.top - containerRect.top + rect.height / 2 });
        }
      })
      .on("blur", function () {
        d3.select(this).style("outline", null).style("outline-offset", null);
        setTooltip(null);
        setTooltipPos(null);
      });

    barsSel
      .attr("width", animate ? 0 : (d) => x(d.ev_sales))
      .transition().duration(animate ? 600 : 0).ease(d3.easeCubicOut)
      .attr("width", (d) => x(d.ev_sales));

    g.selectAll(".bar-label")
      .data(filtered)
      .enter()
      .append("text")
      .attr("class", "bar-label")
      .attr("x", animate ? 0 : (d) => x(d.ev_sales) + 5)
      .attr("y", (d) => (y(displayNameMap.get(d.region_country) ?? dn(d.region_country)) ?? 0) + y.bandwidth() / 2)
      .attr("dy", "0.35em")
      .attr("font-size", axisFontSize)
      .attr("font-weight", (d) => rankMap.get(d.region_country) === 1 ? "700" : "400")
      .attr("fill", (d) => rankMap.get(d.region_country) === 1 ? colorForRank(1) : CHART_TEXT)
      .attr("opacity", animate ? 0 : 1)
      .attr("pointer-events", "none")
      .text((d) => fmtEvSales(d.ev_sales))
      .transition().duration(animate ? 600 : 0).ease(d3.easeCubicOut)
      .attr("x", (d) => x(d.ev_sales) + 5)
      .attr("opacity", 1);

    g.append("g")
      .attr("class", "chart-axis")
      .call(d3.axisLeft(y).tickSize(0))
      .call((ax) => ax.select(".domain").remove())
      .selectAll<SVGTextElement, string>("text")
      .attr("dx", -6)
      .style("font-size", axisFontSize)
      .style("font-weight", (countryDisplay) => {
        const r = rankByDisplay.get(countryDisplay);
        return r !== null && r !== undefined && r <= 2 ? "700" : "400";
      })
      .attr("cursor", "pointer")
      .attr("tabindex", "0")
      .attr("role", "button")
      .attr("aria-label", (countryDisplay) => `Hide ${countryDisplay}`)
      .on("click", (_event, countryDisplay) => {
        const row = filtered.find((d) => dn(d.region_country) === countryDisplay);
        if (row) {
          setTooltip(null);
          setTooltipPos(null);
          setExcluded((prev) => new Set([...prev, row.region_country]));
        }
      })
      .on("keydown", function (event, countryDisplay) {
        const e = event as KeyboardEvent;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          const row = filtered.find((d) => dn(d.region_country) === countryDisplay);
          if (row) {
            focusIndexAfterRedrawRef.current = filtered.findIndex((d) => d.region_country === row.region_country);
            setTooltip(null);
            setTooltipPos(null);
            setExcluded((prev) => new Set([...prev, row.region_country]));
          }
        }
      })
      .on("focus", function () { d3.select(this).style("outline", `2px solid ${CHART_TEXT}`).style("outline-offset", "2px"); })
      .on("blur", function () { d3.select(this).style("outline", null).style("outline-offset", null); });

    if (focusIndexAfterRedrawRef.current !== null) {
      const idx = Math.min(focusIndexAfterRedrawRef.current, filtered.length - 1);
      focusIndexAfterRedrawRef.current = null;
      if (idx >= 0 && svgRef.current) {
        const bar = svgRef.current.querySelectorAll<SVGRectElement>(".bar")[idx] as SVGRectElement | undefined;
        if (bar) { suppressNextFocusTooltipRef.current = true; bar.focus(); }
      }
    }
  }, [filtered, preview, containerWidth, total, excluded]);

  const leader = filtered[0];

  const ariaLabel = useMemo(() => {
    if (!leader) return "EV sales rankings, no data available.";
    const projected = year >= forecastBoundary ? "Projected " : "";
    return `${projected}EV sales rankings for ${year}. ${dn(leader.region_country)} leads with ${fmtEvSales(leader.ev_sales)} vehicles. Top ${topN} countries combined, ${fmtEvSales(total)}.`;
  }, [year, forecastBoundary, leader, topN, total]);

  const isProjected = year >= forecastBoundary;
  const excludedLabel = excluded.size > 0 ? ` (excl. ${excluded.size})` : "";

  const yearSlider = years.length > 0 ? (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center gap-2.5">
        <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-muted">Year</span>
        <span className="ml-auto text-sm tabular-nums font-bold w-10 text-right text-navy-600">{year}</span>
        <ForecastBadge isForecast={isProjected} swatch="none" />
      </div>
      <input
        type="range"
        min={years[0]}
        max={years[years.length - 1]}
        step="1"
        value={year}
        onChange={(e) => setYear(Number(e.target.value))}
        className="w-full focus:outline-none focus:ring-2 focus:ring-slate-500"
        aria-label="Select year"
      />
    </div>
  ) : null;

  return (
    <div className="flex flex-col gap-4">
      {yearSlider}

      <div className={`grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 divide-x-0 sm:divide-x ${STAT_BAR_CLASS}`}>
        <StatCard variant="bare" size="xl" label={`${isProjected ? "Projected " : ""}Total Sales of Top ${topN}${excludedLabel}`} value={fmtEvSales(total)} />
        <StatCard variant="bare" size="xl" label={`${isProjected ? "Projected " : ""}Leader${excludedLabel}`} value={leader ? dn(leader.region_country) : "—"} />
        <StatCard variant="bare" size="xl" label={`${isProjected ? "Projected " : ""}Leader Share of Top ${topN}${excludedLabel}`} value={leader && total ? ((leader.ev_sales / total) * 100).toFixed(0) + "%" : "—"} />
      </div>

      {excluded.size > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-muted">
            {excluded.size} {excluded.size === 1 ? "country" : "countries"} hidden, click a bar or name to hide, or
          </span>
          <button
            type="button"
            aria-label="Reset all hidden countries"
            onClick={() => setExcluded(new Set())}
            className="text-xs font-medium px-2 py-0.5 rounded focus:outline-none focus:ring-2 focus:ring-slate-500 bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
          >
            Reset
          </button>
        </div>
      )}

      <div ref={containerRef} className="w-full relative" style={{ touchAction: "manipulation" }}>
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 border border-neutral-300 text-muted">
            <span className="text-sm">All countries hidden.</span>
            <button
              type="button"
              aria-label="Reset all hidden countries"
              onClick={() => setExcluded(new Set())}
              className="text-xs font-medium px-3 py-1 rounded focus:outline-none focus:ring-2 focus:ring-slate-500 bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
            >
              Reset
            </button>
          </div>
        ) : (
          <svg ref={svgRef} className="w-full" role="img" aria-label={ariaLabel} />
        )}
        {tooltip && tooltipPos && (
          <div
            aria-hidden="true"
            className="absolute px-2.5 py-2 min-w-[138px] pointer-events-none border bg-white border-neutral-300 text-xs leading-normal"
            style={tooltipStyle(tooltipPos.x, tooltipPos.y, containerWidth, containerHeight, 110)}
          >
            <div className="font-bold mb-1 text-neutral-900">{tooltip.country}</div>
            <ForecastStatusRow isForecast={isProjected} />
            <div className="flex items-center gap-1.5 text-muted">
              Rank <b className="ml-auto text-neutral-900 font-bold pl-2.5 tabular-nums">#{tooltip.rank}</b>
            </div>
            <div className="flex items-center gap-1.5 text-muted">
              Sales <b className="ml-auto text-neutral-900 font-bold pl-2.5 tabular-nums">{fmtEvSales(tooltip.sales)} vehicles</b>
            </div>
            <div className="text-[11px] text-muted mt-1.5 pt-1.5 border-t border-neutral-200">
              {tooltip.sharePct.toFixed(1)}% of top {topN} combined
            </div>
          </div>
        )}
      </div>

      {filtered.length > 0 && (
        <RankedLegend entries={[
          { key: "1", label: "#1 (leader)", color: colorForRank(1) },
          ...(filtered.length >= 2 ? [{ key: "2", label: "#2", color: colorForRank(2) }] : []),
          ...(filtered.length >= 3 ? [{ key: "3", label: "#3", color: colorForRank(3) }] : []),
          ...(filtered.length >= 4 ? [{ key: "4+", label: `#4–${Math.min(RANK_COLORS.length, topN, filtered.length)} (shading fades by rank)`, color: colorForRank(4), colorEnd: colorForRank(Math.min(RANK_COLORS.length, topN, filtered.length)) }] : []),
          // Shading stops fading past RANK_COLORS' last entry, so anything beyond that rank
          // shares one shade with rank RANK_COLORS.length rather than fading further.
          ...(Math.min(topN, filtered.length) > RANK_COLORS.length ? [{
            key: "overflow",
            label: Math.min(topN, filtered.length) === RANK_COLORS.length + 1
              ? `#${RANK_COLORS.length + 1} (same shade)`
              : `#${RANK_COLORS.length + 1}–${Math.min(topN, filtered.length)} (same shade)`,
            color: colorForRank(RANK_COLORS.length + 1),
          }] : []),
        ]} />
      )}
    </div>
  );
}
