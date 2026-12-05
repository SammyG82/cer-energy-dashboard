import * as d3 from "d3";
import { pickAxisUnit } from "@/lib/ui-utils";

export const TOP_5_MARKETS = ["China", "USA", "Germany", "France", "United Kingdom"];

// d3.csv returns "" for empty cells; trim() catches whitespace-only values
function parseCI(value: string | undefined): number | null {
  if (value === undefined || value === "" || value.trim() === "") return null;
  const n = +value;
  return Number.isFinite(n) ? n : null;
}

export interface EvRow {
  region_country: string;
  year: number;
  ev_sales: number;
  type: "Actual" | "Forecast";
}

export interface OilRow {
  Country: string;
  Year: number;
  Type: "Historical" | "Forecast";
  value: number;
  ciLow: number | null;
  ciHigh: number | null;
}

function normalizeEvRow(d: { region_country?: unknown; year?: unknown; ev_sales?: unknown; type?: unknown }): EvRow | null {
  const type = String(d.type ?? "");
  if (type !== "Actual" && type !== "Forecast") return null;
  if (d.ev_sales == null || d.ev_sales === "") return null;
  const evSales = +d.ev_sales;
  if (!Number.isFinite(evSales)) return null;
  const year = +(d.year ?? NaN);
  if (!Number.isFinite(year) || year <= 1900) return null;
  const region_country = String(d.region_country ?? "").trim();
  if (!region_country) return null;
  return { region_country, year, ev_sales: evSales, type };
}

function assertOilType(t: string | undefined): OilRow["Type"] | null {
  const v = t ?? "";
  return v === "Historical" || v === "Forecast" ? v : null;
}

function normalizeOilCountry(c: string | undefined): string {
  return (c ?? "").trim();
}

export interface GdpMeta {
  region: string;
  gdp: number;
}

export interface PresetItem {
  label: string;
  description: string;
  detail: string;
  regions: string[] | null;
}

export const EV_DISPLAY_NAMES: Record<string, string> = {
  "Korea": "South Korea",
  "Viet Nam": "Vietnam",
  "World": "Global Total",
  "United Kingdom": "UK",
  "EU27": "EU",
};

export const dn = (r: string): string => EV_DISPLAY_NAMES[r] ?? r;

// Raw region keys only — do not call AGGREGATES.has(dn(r))
export const AGGREGATES = new Set(["World", "EU27"]);

// Muted from the original bright/saturated palette (proportional HSL scaling toward a shared
// target, alpha≈0.55 — not clamping; see .claude/DECISIONS.md). Hue preserved per entry so the
// original collision-avoidance choices below carry through approximately, though muting brings
// some pairs closer together than in the original palette. Israel is a fixed neutral gray (its
// original hex was achromatic, no hue to preserve).
export const COUNTRY_COLORS: Record<string, string> = {
  // EV + shared countries — EV palette is canonical
  China: "#c7672a", USA: "#3564cc", Germany: "#733ece", India: "#25a87f",
  // "United Kingdom" and "UK" are intentionally duplicated — IEA data uses "United Kingdom", display uses "UK"
  Japan: "#2897b2", "United Kingdom": "#c13976", UK: "#c13976", France: "#bc8c27",
  Norway: "#30aa5d", Netherlands: "#c23939", Korea: "#873bcc", Australia: "#2688bb",
  Sweden: "#2e9c57", Canada: "#b36529", Spain: "#b53268", Brazil: "#2aa59a",
  Italy: "#d2712e", World: "#56739d", EU27: "#224faa",
  // European EV markets not in the canonical shared list
  Belgium: "#4a41ba", Denmark: "#247cac", Finland: "#b62f50", Austria: "#6636b1",
  Switzerland: "#286d96", "Czech Republic": "#99522a", Poland: "#a74b2d",
  Ireland: "#228a6f", Portugal: "#344f9f",
  // Asian / Oceania / other EV markets
  Thailand: "#af3abd", "Viet Nam": "#76ab2a", Malaysia: "#9c305c",
  "New Zealand": "#965e2c", Israel: "#767676", Turkiye: "#4e50d2",
  // Lower-ranked EV markets — visible when top countries are excluded
  Bulgaria: "#7b5bda", Chile: "#3ba5d4", Colombia: "#d4a733",
  "Costa Rica": "#85bb31", Croatia: "#d23f58", Cyprus: "#d6823d",
  Estonia: "#4ec7d7", Greece: "#3d76d3", Hungary: "#c33655",
  Iceland: "#5d9add", Latvia: "#9f2d50", Lithuania: "#94ca3c",
  Luxembourg: "#9047d5", Romania: "#443da8", Seychelles: "#3cbeae",
  Slovakia: "#3d6fb7", Slovenia: "#2b8d87", "South Africa": "#46c675",
  Uzbekistan: "#4dceb9",
  // New in the 2026 IEA refresh — previously missing, fell back to DEFAULT_COUNTRY_COLOR
  Cambodia: "#ad8f2e", Jordan: "#3f8f5e", "Lao PDR": "#7a4fae", Nepal: "#c2585f",
  Philippines: "#1f7a9e", "United Arab Emirates": "#8a6d3f", Uruguay: "#5f9e8f",
  // Oil-only — no EV conflict
  UAE: "#355abf", Kuwait: "#c17b2a", Iran: "#9a482c", Qatar: "#2a9990",
  Nigeria: "#2f8f53", Algeria: "#a4592a", Angola: "#b8542b", Indonesia: "#6a9b2a",
  Libya: "#34598b", Venezuela: "#9a3333", Kazakhstan: "#ac7527",
  // Oil-only — color changed to avoid collision with EV canonical colors
  Mexico: "#cc912e",       // was France
  Singapore: "#29aabf",    // was Australia
  "Saudi Arabia": "#9f682a", // was Canada
  Russia: "#a63232",       // was Netherlands
  Iraq: "#9931a1",         // was Spain
};

type EvSalesUnit = "M" | "k" | "raw";

function formatEvSalesValue(v: number, unit: EvSalesUnit): string {
  if (unit === "M") return `${(v / 1_000_000).toFixed(1)}M`;
  if (unit === "k") return `${Math.round(v / 1_000)}k`;
  return `${Math.round(v)}`;
}

export function fmtEvSales(v: number): string {
  const unit: EvSalesUnit = v >= 1_000_000 ? "M" : v >= 1_000 ? "k" : "raw";
  return formatEvSalesValue(v, unit);
}

// For a shared chart axis: picks one unit from the axis's own domain max rather than each
// tick's own value — ticks like 200k/400k/600k/800k would otherwise flip to "1.0M" right
// at the last tick whenever the domain straddles the 1,000/1,000,000 boundary.
export function fmtEvSalesAxis(v: number, domainMax: number): string {
  if (v === 0) return "0";
  const unit = pickAxisUnit<EvSalesUnit>(domainMax, [[1_000_000, "M"], [1_000, "k"], [0, "raw"]]);
  // "k" keeps one decimal place here (unlike the single-value fmtEvSales) because rounding to a
  // whole k collapses neighbouring ticks onto the same label whenever d3's "nice" step is under
  // 1,000 (e.g. domain [0, 1800] gives ticks 500/1000, which would both round to "1k").
  if (unit === "k") return `${(v / 1_000).toFixed(1)}k`;
  return formatEvSalesValue(v, unit);
}

export async function fetchEvSales(): Promise<EvRow[]> {
  const raw = await d3.csv("/data/ev_sales.csv");
  return raw.map(normalizeEvRow).filter((r): r is EvRow => r !== null);
}

export async function fetchEvData(): Promise<EvRow[]> {
  const raw = await d3.json<unknown[]>("/data/ev_data.json");
  if (!Array.isArray(raw)) throw new Error("Invalid EV data");
  return raw
    .filter((item): item is Parameters<typeof normalizeEvRow>[0] => item !== null && typeof item === "object" && !Array.isArray(item))
    .map(normalizeEvRow)
    .filter((r): r is EvRow => r !== null);
}

// IEA missing-data entries arrive as 0.0 (not NaN) for net trade and exports — set
// filterZeroHistorical=true for those datasets to avoid misleading chart drops.
function createOilFetcher(
  filename: string,
  valKey: string,
  ciLowKey: string,
  ciHighKey: string,
  filterZeroHistorical = false
): () => Promise<OilRow[]> {
  return async function fetchOilData() {
    const raw = await d3.csv(`/data/${filename}`);
    return raw
      .flatMap((d) => {
        const Type = assertOilType(d.Type);
        if (!Type) return [];
        const rawVal = d[valKey];
        if (rawVal === undefined || rawVal === "") return [];
        const value = +rawVal;
        if (!Number.isFinite(value)) return [];
        const Year = +(d.Year ?? 0);
        if (!Number.isFinite(Year) || Year <= 1900) return [];
        return [{
          Country: normalizeOilCountry(d.Country),
          Year,
          Type,
          value,
          ciLow: parseCI(d[ciLowKey]),
          ciHigh: parseCI(d[ciHighKey]),
        }];
      })
      .filter((row) =>
        row.Country !== "" &&
        !(filterZeroHistorical && row.value === 0 && row.Type === "Historical")
      );
  };
}

export const fetchOilForecast = createOilFetcher(
  "oil_forecast.csv", "Oil Imports (KBD)", "CI Low (KBD)", "CI High (KBD)"
);
export const fetchNetTrade = createOilFetcher(
  "net_trade_forecast.csv", "Net_Trade", "Net_CI_Low", "Net_CI_High", true
);
export const fetchOilExports = createOilFetcher(
  "exports.csv", "Value", "Lower_CI", "Upper_CI", true
);

export async function fetchGdpMeta(): Promise<GdpMeta[]> {
  const raw = await d3.json<unknown[]>("/data/gdp_country_meta.json");
  if (!Array.isArray(raw)) throw new Error("Invalid GDP metadata");
  return raw.map((item, idx) => {
    if (item === null || typeof item !== "object") {
      throw new Error(`Invalid GDP metadata at row ${idx}`);
    }
    const obj = item as Record<string, unknown>;
    if (typeof obj.region !== "string" || !obj.region.trim()) throw new Error(`Invalid GDP metadata at row ${idx}: missing region`);
    if (!Number.isFinite(obj.gdp)) throw new Error(`Invalid GDP metadata at row ${idx}: invalid gdp`);
    return {
      region: obj.region as string,
      gdp:    obj.gdp    as number,
    };
  });
}

export interface OilPriceRow {
  year: number;
  brent_nominal: number | null;
  wti_nominal: number | null;
  brent_real: number | null;
  wti_real: number | null;
}

const isNullableNum = (v: unknown): v is number | null => v === null || (typeof v === "number" && Number.isFinite(v));

export async function fetchOilPrices(): Promise<OilPriceRow[]> {
  const raw = await d3.json<unknown[]>("/data/oil_prices.json");
  if (!Array.isArray(raw)) throw new Error("Invalid oil price data");
  return raw.map((item, idx) => {
    if (item === null || typeof item !== "object") throw new Error(`Invalid oil price data at row ${idx}`);
    const r = item as Record<string, unknown>;
    if (
      typeof r.year !== "number" || !Number.isFinite(r.year) || r.year <= 1900 ||
      !isNullableNum(r.brent_nominal) ||
      !isNullableNum(r.wti_nominal) ||
      !isNullableNum(r.brent_real) ||
      !isNullableNum(r.wti_real)
    ) {
      throw new Error(`Invalid oil price data at row ${idx}`);
    }
    return {
      year:          r.year          as number,
      brent_nominal: r.brent_nominal as (number | null),
      wti_nominal:   r.wti_nominal   as (number | null),
      brent_real:    r.brent_real    as (number | null),
      wti_real:      r.wti_real      as (number | null),
    };
  // Charts index this by position (first/last row = earliest/latest year) rather than
  // re-deriving min/max each time, so the fetch guarantees ascending order once here
  // instead of leaving every caller to trust the source file's row order.
  }).sort((a, b) => a.year - b.year);
}
