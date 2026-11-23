import { useState, useEffect, useRef, useMemo, type RefObject } from "react";
import type { CSSProperties } from "react";
import type { Selection } from "d3";
import type { EvRow, OilRow } from "@/lib/data";

export const HEADER_HEIGHT_PX = 96;

// Safe-area-aware left/right gutter, shared wherever a layout needs the same
// inset-respecting side padding as PAGE_CONTAINER_CLASS without its max-width constraint
// (e.g. the full-bleed header bar).
export const SAFE_AREA_PL = "pl-[max(20px,env(safe-area-inset-left,0px))]";
export const SAFE_AREA_PR = "pr-[max(20px,env(safe-area-inset-right,0px))]";
export const SAFE_AREA_RIGHT_INSET_CLASS = "right-[max(20px,env(safe-area-inset-right,0px))]";

// Centered 860px column with safe-area-aware side padding, shared by the home page
// sections and the footer.
export const PAGE_CONTAINER_CLASS = `max-w-[860px] mx-auto ${SAFE_AREA_PL} ${SAFE_AREA_PR}`;

// Shared border/divide-color tokens for a "continuous stat bar" row of bare StatCards
// (see StatCard's `variant="bare"` doc comment). Callers add their own grid-cols and
// divide-x/y direction classes, which differ per chart's column count and responsive
// stacking, on top of this.
export const STAT_BAR_CLASS = "border-t border-neutral-900 border-b border-neutral-300 divide-neutral-300";

// CHART_TEXT/GRID_STROKE intentionally match --color-muted/--color-grid in globals.css.
// Kept as separate literals, not var(...), because SVG fill/stroke attributes can't read
// CSS custom properties — update both together if either token changes.
export const CHART_TEXT = "#5B5B5B";
export const GRID_STROKE = "#DCDCDC";
export const FORECAST_DASH = "5 4";
export const INK = "#141414";

// Position-based palette (navy, gold, muted-teal, then a gray ramp) used wherever a chart
// colors series by rank/value order rather than by fixed country identity. Clamped at the
// last entry for selections larger than the ramp — those overflow entries share one gray,
// still distinguishable by label/position, same graceful-degradation tradeoff used everywhere
// this ramp applies. The gray ramp's steps shrink toward the floor (front-loaded spacing):
// higher, more-likely-to-matter ranks stay clearly distinct from their neighbors, while the
// least important ranks near the floor are allowed to compress. The floor itself is kept at a
// visible mid-gray rather than fading to near-white, since several charts default to selecting
// more entries than the ramp has colors for and a near-white line/fill on white is invisible.
// RANK_COLORS[0]/[1] intentionally match --color-navy-600/--color-gold-500 in globals.css.
// Kept as separate literals, not var(...), because SVG fill attributes can't read CSS custom
// properties — update both together if either brand color changes.
export const RANK_COLORS = ["#0B5EA8", "#F2A71B", "#4A7A94", "#5F656B", "#787E84", "#8C9298", "#9EA4AA", "#ABB1B7", "#B2B8BE", "#B7BDC3"];
export const colorForRank = (rank: number): string => RANK_COLORS[Math.max(0, Math.min(rank - 1, RANK_COLORS.length - 1))];

// Shared fallback swatch for a country/region with no entry in a color map.
export const DEFAULT_COUNTRY_COLOR = "#A3A3A3";

// Picks the rank-1 (leader) entry off an already-ranked array, guarded against -Infinity
// (no row at the chart's latest year) so an item with no real data can't still land "rank 1"
// purely by sort position and get bolded/highlighted as the leader.
export function leaderFromRanked<T extends { value: number }>(ranked: T[]): T | undefined {
  return isFinite(ranked[0]?.value ?? -Infinity) ? ranked[0] : undefined;
}

// Builds a rank (1st, 2nd, ...) -> color lookup from an array already sorted by rank.
// overflowColorFn lets a caller fall back to a stable per-item color (e.g. a fixed
// country palette) past RANK_COLORS' last entry, instead of every overflow item sharing
// one gray — important when the chart draws each item as its own line/shape with no
// other way to tell them apart (unlike e.g. a labeled bar chart, where the shared-gray
// default below is fine). Omit it to keep the plain clamp-to-last-gray behavior.
export function buildRankColorMap<T>(
  ranked: T[],
  keyFn: (item: T) => string,
  overflowColorFn?: (item: T) => string
): Record<string, string> {
  return Object.fromEntries(ranked.map((item, i) => {
    const rank = i + 1;
    const color = rank > RANK_COLORS.length && overflowColorFn ? overflowColorFn(item) : colorForRank(rank);
    return [keyFn(item), color];
  }));
}

// Shared wiring for the two forecast charts' "color/highlight by current rank" behavior:
// rank the items by latest-year value, build the rank -> color lookup, and pick out the
// leader. mapFn reshapes {item, value} into each chart's own row shape (EvRow's region vs
// OilRow's country), since that shape — and the rest of the chart (aria-label wording, tick
// extraction, drawLeaderCallout call) — stays chart-specific. overflowColorFn is forwarded
// to buildRankColorMap as-is; see its doc comment above.
export function useRankedLeader<T, R extends { value: number }>(
  items: T[],
  valueFn: (item: T) => number,
  mapFn: (item: T, value: number) => R,
  keyFn: (item: R) => string,
  useAbs = false,
  overflowColorFn?: (item: R) => string
): { ranked: R[]; rankColorMap: Record<string, string>; leaderPoint: R | undefined } {
  const ranked = useMemo(
    () => rankByLatestValue(items, valueFn, useAbs).map(({ item, value }) => mapFn(item, value)),
    [items, valueFn, mapFn, useAbs]
  );
  const rankColorMap = useMemo(
    () => buildRankColorMap(ranked, keyFn, overflowColorFn),
    [ranked, keyFn, overflowColorFn]
  );
  // Rank-1 (the leader) draws thicker. valueFn ranks at whichever year it looks up (both
  // callers use the chart's final/projected year, matching the mock's right-edge visual
  // ordering) — this is NOT necessarily "who leads today"; callers that show this ranking
  // alongside a different current-year stat should label the year explicitly so the two
  // can't read as contradicting each other.
  const leaderPoint = useMemo(() => leaderFromRanked(ranked), [ranked]);
  return { ranked, rankColorMap, leaderPoint };
}

// Ranks items by a value looked up at the chart's latest year (e.g. to find the current
// leader). useAbs compares by magnitude, for series that can be negative (net importers) -
// Math.abs() only applies to finite values, since abs(-Infinity) is +Infinity and would sort
// a missing-data item to the top instead of the bottom.
export function rankByLatestValue<T>(
  items: T[],
  valueFn: (item: T) => number,
  useAbs = false
): { item: T; value: number }[] {
  return items
    .map((item) => ({ item, value: valueFn(item) }))
    .sort((a, b) => {
      const av = useAbs ? (Number.isFinite(a.value) ? Math.abs(a.value) : -Infinity) : a.value;
      const bv = useAbs ? (Number.isFinite(b.value) ? Math.abs(b.value) : -Infinity) : b.value;
      // Two missing-data items are both -Infinity, and -Infinity - (-Infinity) is NaN,
      // an invalid sort comparator result - treat them as equal instead.
      if (!Number.isFinite(av) && !Number.isFinite(bv)) return 0;
      return bv - av;
    });
}

// Counts client-side pushState/replaceState calls since module init. Resets to 0 on every
// hard page reload (the module re-initialises). Stays > 0 through any client-side navigation.
// useHashScroll reads this inside the scroll effect to distinguish a hard load from a
// Next.js Link navigation — the performance navigation API can't make this distinction
// because it reflects the original hard-load type for the entire browser session.
// pushState dispatches "cer-nav" to re-trigger the scroll effect.
// replaceState only increments _clientNavs (for reload detection) — NOT "cer-nav", because
// Next.js calls replaceState multiple times for state management during navigation, and each
// dispatch would re-run the scroll effect and cancel the verify timer before it fires.
let _clientNavs = 0;
if (typeof window !== "undefined") {
  type PatchableNavFn = typeof history.pushState & { __cerPatched?: boolean };
  if (!(history.pushState as PatchableNavFn).__cerPatched) {
    const _orig = history.pushState.bind(history);
    history.pushState = Object.assign(
      function (...args: Parameters<typeof history.pushState>) {
        _clientNavs++; window.dispatchEvent(new CustomEvent("cer-nav")); return _orig(...args);
      },
      { __cerPatched: true as const }
    );
  }
  if (!(history.replaceState as PatchableNavFn).__cerPatched) {
    const _orig = history.replaceState.bind(history);
    history.replaceState = Object.assign(
      function (...args: Parameters<typeof history.replaceState>) {
        _clientNavs++; return _orig(...args);
      },
      { __cerPatched: true as const }
    );
  }
}

export function tooltipStyle(
  x: number,
  y: number,
  containerWidth: number,
  containerHeight: number,
  clampN: number,
  tipWidth = 220
): CSSProperties {
  // Right-of-cursor when near left edge; left-of-cursor (anchored from right) when near right edge
  return {
    left:  x < containerWidth * 0.6 ? Math.min(x + 14, Math.max(0, containerWidth - tipWidth)) : undefined,
    right: x >= containerWidth * 0.6 ? Math.min(Math.max(0, containerWidth - x + 14), Math.max(0, containerWidth - tipWidth)) : undefined,
    top:   Math.max(4, Math.min(y - 10, containerHeight - clampN)),
  };
}

export function toggleSelection<T>(prev: T[], item: T, min = 1): T[] {
  return prev.includes(item)
    ? prev.length > min ? prev.filter((x) => x !== item) : prev
    : [...prev, item];
}

type HGridScale = ((v: number) => number) & { ticks: (count: number) => number[] };

// Parent element typed as `any` to accept both SVG and HTML parent contexts without invariance errors
type GSelection = Selection<SVGGElement, unknown, any, unknown>; // eslint-disable-line @typescript-eslint/no-explicit-any

export function drawHorizontalGridLines(
  g: GSelection,
  yScale: HGridScale,
  width: number,
  tickCount = 5
): void {
  const gridSel = g.selectAll<SVGLineElement, number>(".grid-h").data(yScale.ticks(tickCount));
  gridSel.exit().remove();
  gridSel.enter().append("line").attr("class", "grid-h").merge(gridSel)
    .attr("x1", 0).attr("x2", width)
    .attr("y1", (d) => yScale(d)).attr("y2", (d) => yScale(d))
    .attr("stroke", GRID_STROKE)
    .attr("stroke-dasharray", (d) => d === 0 ? null : "3 3")
    .attr("opacity", 0.7);
}

export function drawForecastBoundary(
  g: GSelection,
  x: (v: number) => number,
  boundary: number,
  height: number
): void {
  g.append("line")
    .attr("class", "chart-forecast-boundary")
    .attr("x1", x(boundary)).attr("x2", x(boundary))
    .attr("y1", 0).attr("y2", height)
    .attr("stroke", GRID_STROKE).attr("stroke-dasharray", "2 4").attr("stroke-width", 1);
  // Sits above the plot (negative y, in the margin) rather than inside the data area —
  // a data line (always drawn within [0, height]) can never run through it. A fixed
  // positive y here used to collide with a leading series riding near the domain max
  // right at the boundary year, since scaleLinear().nice() only pads the domain a
  // little above the real max.
  g.append("text")
    .attr("class", "chart-forecast-boundary")
    .attr("x", x(boundary) + 4).attr("y", -4)
    .attr("font-size", "10.5px")
    .attr("fill", CHART_TEXT)
    .text("Forecast →");
}

// fn is held in a ref to capture it at mount time — the effect runs only once so
// the ref value never changes. Callers must pass stable (module-level) functions.
// Passing an inline arrow function will not trigger re-fetches and produces a dev warning.
export function useDataFetch<T>(fn: () => Promise<T>, initial: T): { data: T; error: string | null; } {
  if (process.env.NODE_ENV !== "production" && !fn.name) {
    console.warn("useDataFetch: fn should be a named, stable (module-level) function — inline arrows use a stale closure captured at mount");
  }
  const [data, setData] = useState<T>(initial);
  const [error, setError] = useState<string | null>(null);
  const fnRef = useRef(fn);
  useEffect(() => {
    let mounted = true;
    setError(null);
    fnRef.current().then((result) => {
      if (mounted) setData(result);
    }).catch((err) => {
      if (mounted) {
        if (process.env.NODE_ENV === "development") console.error(err);
        setError(err instanceof Error ? (err.message || String(err)) : String(err));
      }
    });
    return () => { mounted = false; };
  }, []);
  return { data, error };
}

// Preview height matches the mock's own fixed 800x220 chart aspect ratio (0.275), with a
// floor so it stays usable at phone widths where a literal ratio match would be too short.
export function previewHeight(totalW: number): number {
  return Math.max(240, Math.round(totalW * (220 / 800)));
}

// Left-align tick labels flush with the margin's own edge (matching the mock), rather than
// D3's default of right-aligning them against the plot line, which leaves the margin's
// left portion empty and makes the axis read as indented relative to the figure title above.
export function leftAlignYAxisLabels(
  yAxis: GSelection,
  marginLeft: number
): void {
  yAxis.selectAll("text").attr("text-anchor", "start").attr("x", -marginLeft + 2);
}

// Leading-value callout: pinned beside the leader's final point, matching the mock.
// maxWidth truncates with an ellipsis so a long country name can't overflow its margin.
export function drawLeaderCallout(
  g: GSelection,
  x: number,
  y: number,
  color: string,
  text: string,
  maxWidth?: number
): void {
  const label = g.append("text")
    .attr("x", x)
    .attr("y", y)
    .attr("font-size", "10.5px")
    .attr("font-weight", "700")
    .attr("fill", color)
    .text(text);

  if (maxWidth === undefined) return;
  const node = label.node();
  if (!node || node.getComputedTextLength() <= maxWidth) return;

  // Binary search the longest fitting prefix instead of trimming one character at a
  // time — getComputedTextLength() forces a layout flush, so this cuts that from O(n)
  // calls down to O(log n) for long names.
  let lo = 1, hi = text.length - 1, best = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    label.text(`${text.slice(0, mid)}…`);
    if (node.getComputedTextLength() <= maxWidth) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  // best stays 0 if even a single character + ellipsis can't fit maxWidth — drop the label
  // rather than render text we never confirmed fits.
  if (best > 0) label.text(`${text.slice(0, best)}…`);
  else label.remove();
}

export function drawCrosshair(
  g: GSelection,
  height: number
): Selection<SVGLineElement, unknown, any, unknown> { // eslint-disable-line @typescript-eslint/no-explicit-any
  return g.append("line")
    .attr("class", "chart-crosshair")
    .attr("y1", 0).attr("y2", height)
    .attr("stroke", INK)
    .attr("stroke-width", 1).attr("stroke-dasharray", "2 3").attr("opacity", 0.45)
    .style("visibility", "hidden").style("pointer-events", "none");
}

export function drawTickDot(
  g: GSelection,
  cx: number,
  cy: number,
  color: string,
  options?: { extraClass?: string; opacity?: number; large?: boolean }
): void {
  const { extraClass, opacity, large } = options ?? {};
  const dot = g.append("circle")
    .attr("class", extraClass ? `tick-dot ${extraClass}` : "tick-dot")
    .attr("cx", cx).attr("cy", cy).attr("r", large ? 3.5 : 2.25)
    .attr("fill", color)
    .style("pointer-events", "none");
  if (opacity !== undefined) dot.attr("opacity", opacity);
}

// Returns Infinity for an empty array — callers guard with isFinite() before use
function minForecastYear(years: number[]): number {
  return years.reduce((m, y) => Math.min(m, y), Infinity);
}

export function useEvForecastBoundary(data: EvRow[]): number {
  return useMemo(() => minForecastYear(data.filter((d) => d.type === "Forecast").map((d) => d.year)), [data]);
}

export function useOilForecastBoundary(data: OilRow[]): number {
  return useMemo(() => minForecastYear(data.filter((d) => d.Type === "Forecast").map((d) => d.Year)), [data]);
}

export function useContainerSize(ref: RefObject<Element | null>): { width: number; height: number } {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    if (!ref.current) return;
    let tid: ReturnType<typeof setTimeout>;
    let mounted = true;
    const obs = new ResizeObserver((entries) => {
      clearTimeout(tid);
      if (!entries[0]) return;
      tid = setTimeout(() => {
        if (mounted) {
          const { width, height } = entries[0].contentRect;
          setSize({ width: Math.floor(width), height: Math.floor(height) });
        }
      }, 150);
    });
    obs.observe(ref.current);
    // Capture initial size synchronously so charts don't start with width=0 on first render
    const { width, height } = ref.current.getBoundingClientRect();
    if (width > 0) setSize({ width: Math.floor(width), height: Math.floor(height) });
    return () => { mounted = false; clearTimeout(tid); obs.disconnect(); };
  }, []);
  return size;
}

// Scrolls to the URL hash once the chart is drawn after data loads.
// `isChartDrawn` receives the hash string and returns true when the target
// SVG content exists. `ready` should flip true when the minimum required
// data has loaded.
export function useHashScroll(
  isChartDrawn: (hash: string) => boolean,
  ready: boolean,
  headerHeightPx = HEADER_HEIGHT_PX
): void {
  const scrolledForNavRef = useRef(-1);
  const isChartDrawnRef = useRef(isChartDrawn);
  isChartDrawnRef.current = isChartDrawn;

  // Bridges the module-level _clientNavs counter into React state so the scroll effect
  // re-runs on each navigation. "cer-nav" is dispatched by the pushState/replaceState patch
  // above. "popstate" covers browser back/forward navigation. Without navCount, if the
  // component is reused by the Next.js router cache with ready=true already, the scroll
  // effect never re-runs on subsequent navigations.
  const [navCount, setNavCount] = useState(0);
  useEffect(() => {
    const onNav = () => setTimeout(() => setNavCount((c) => c + 1), 0);
    window.addEventListener("cer-nav", onNav);
    return () => { window.removeEventListener("cer-nav", onNav); };
  }, []);

  useEffect(() => {
    if (scrolledForNavRef.current === navCount || !ready) return;
    // Normalize: Next.js sometimes produces compound hashes on same-page navigation,
    // e.g. #ev-sales-by-country#ev-sales-projections (oldHash#newHash) or
    // #ev-sales-by-country#ev-sales-by-country (same link twice). Always take the last
    // fragment — it is the intended destination regardless of which case we're in.
    const rawHash = window.location.hash;
    const hash = rawHash ? '#' + (rawHash.slice(1).split('#').pop() ?? '') : '';
    // _clientNavs is read here (inside the effect) rather than at render time because
    // Next.js App Router calls pushState during the commit phase — after render but
    // before effects. On the first visit, navCount=0 (the "cer-nav" event fired before
    // the listener was registered), so _clientNavs is the reliable reload-check signal.
    if (!(_clientNavs > 0)) {
      // Hard page load — on reload, return to top rather than jumping to the hash anchor.
      const navEntry = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      if (navEntry?.type === "reload") {
        scrolledForNavRef.current = navCount;
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
    }
    if (!hash) { scrolledForNavRef.current = navCount; return; }
    scrolledForNavRef.current = navCount;

    let verifyTid: ReturnType<typeof setTimeout> | undefined;
    let onScrollListener: (() => void) | undefined;
    const doScroll = () => {
      const el = document.getElementById(hash.slice(1));
      if (!el) return;
      const targetScrollY = window.scrollY + el.getBoundingClientRect().top - headerHeightPx;
      const targetPathname = window.location.pathname;
      let corrected = false;
      const scrollToTarget = () => { window.scrollTo({ top: targetScrollY, behavior: "instant" }); };
      scrollToTarget();
      onScrollListener = () => {
        const drift = window.scrollY - targetScrollY;
        if (corrected) return;
        // Skip if navigated away — correcting scroll on a different page causes Next.js
        // to push a malformed URL (compound hash) for the return navigation.
        if (window.location.pathname !== targetPathname) return;
        if (Math.abs(drift) > 20) { corrected = true; scrollToTarget(); }
      };
      window.addEventListener("scroll", onScrollListener, { passive: true });
      verifyTid = setTimeout(() => {
        window.removeEventListener("scroll", onScrollListener!);
        onScrollListener = undefined;
      }, 1500);
    };

    // Delay doScroll by 200ms after isChartDrawn is first satisfied. useContainerSize
    // captures width synchronously (getBoundingClientRect, border-box) then ResizeObserver
    // fires 150ms later with contentRect (content-box). These differ on padded containers,
    // triggering a redraw at T+150ms. On cached second visits charts draw fast (~50ms),
    // so without the delay doScroll fires before the ResizeObserver settles and the
    // resulting height change shifts the target after the scroll. 200ms > 150ms debounce.
    let drawTid: ReturnType<typeof setTimeout> | undefined;
    let intervalId: ReturnType<typeof setInterval> | undefined;
    let safeTid: ReturnType<typeof setTimeout> | undefined;

    const scheduleScroll = () => { drawTid = setTimeout(doScroll, 200); };

    if (isChartDrawnRef.current(hash)) {
      // Cached visit: charts already drawn, so Next.js's router scroll restoration
      // (~T=250ms) would override an immediate scroll. Wait 300ms first so doScroll
      // fires at T≈500ms — safely after the restoration settles.
      drawTid = setTimeout(scheduleScroll, 300);
    } else {
      intervalId = setInterval(() => {
        if (isChartDrawnRef.current(hash)) {
          clearInterval(intervalId);
          clearTimeout(safeTid);
          scheduleScroll();
        }
      }, 50);
      safeTid = setTimeout(() => { clearInterval(intervalId); clearTimeout(drawTid); doScroll(); }, 2000);
    }

    return () => {
      clearInterval(intervalId); clearTimeout(safeTid); clearTimeout(drawTid); clearTimeout(verifyTid);
      if (onScrollListener) { window.removeEventListener("scroll", onScrollListener); onScrollListener = undefined; }
    };
  }, [ready, navCount, headerHeightPx]);
}
