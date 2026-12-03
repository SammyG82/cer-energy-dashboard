"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { fetchEvData, fetchGdpMeta, fetchOilPrices, fetchOilForecast, fetchNetTrade, fetchOilExports, fmtEvSales, dn } from "@/lib/data";
import type { EvRow, GdpMeta, OilPriceRow, OilRow } from "@/lib/data";
import type { PresetItem } from "@/components/ui/RegionPicker";
import { OIL_IMPORT_PRESETS } from "@/lib/oil-presets";
import { OIL_TRADE_DATABASE_NAME } from "@/lib/site";
import ErrorMessage from "@/components/ui/ErrorMessage";
import LoadingPlaceholder from "@/components/ui/LoadingPlaceholder";
import StatCard from "@/components/ui/StatCard";
import PageHero from "@/components/ui/PageHero";
import Section from "@/components/ui/Section";
import PinnedPanel, { PinnedPanelShell, PinnedPanelHeader, type PinnedPanelData } from "@/components/ui/PinnedPanel";
import OilExplorerStatCells from "@/components/ui/OilExplorerStatCells";
import { useDataFetch, useHashScroll, useOilForecastBoundary, STAT_PANEL_CLASS, PAGE_HERO_CONTAINER_CLASS, SINGLE_SERIES_LINE_COLOR, TOGGLE_BUTTON_ACTIVE_CLASS, TOGGLE_BUTTON_INACTIVE_CLASS } from "@/lib/ui-utils";
import ChartLoader from "@/components/ui/ChartLoader";
import { fmtOilDisplaced, fmtCostSavings, type OilSavingsPoint } from "@/components/charts/EvOilSavingsChart";
import { benchmarkLabel } from "@/components/ui/BenchmarkToggle";
import type { OilPriceStats, OilPricePinned } from "@/components/charts/HistoricalOilPricesChart";
import type { OilExplorerStats } from "@/components/charts/OilForecastChart";

const EvOilSavingsChart        = dynamic(() => import("@/components/charts/EvOilSavingsChart"),        { ssr: false, loading: ChartLoader });
const HistoricalOilPricesChart = dynamic(() => import("@/components/charts/HistoricalOilPricesChart"), { ssr: false, loading: ChartLoader });
const OilForecastChart         = dynamic(() => import("@/components/charts/OilForecastChart"),         { ssr: false, loading: ChartLoader });

function EvImpactHeader() {
  return (
    <PageHero title="EV Impact">
      EV savings scenarios by country, crude oil prices back to 1986, and oil trade
      forecasts through 2030. Sales and prices come from the International Energy
      Agency (IEA) and the US Energy Information Administration (EIA), oil trade
      forecasts use a statistical time-series model, and savings are compared against
      World Bank GDP (Gross Domestic Product) data. This page models how electric
      vehicle adoption could reduce oil import spending, and what those savings could
      mean for a country&apos;s economy.
    </PageHero>
  );
}

type Dataset = "imports" | "net_trade" | "exports";

const DATASET_PRESETS: Record<Dataset, PresetItem[]> = {
  imports: OIL_IMPORT_PRESETS,
  net_trade: [
    {
      label: "Top 5 Net Importers",
      description: "Countries that import far more oil than they export",
      detail: "China, India, Japan, South Korea, and Germany are the five biggest net oil importers in 2023. These are the countries where EV adoption could most significantly reduce oil dependency.",
      regions: ["China", "India", "Japan", "Korea", "Germany"],
    },
    {
      label: "Top 5 Net Exporters",
      description: "Countries that export far more oil than they import",
      detail: "Saudi Arabia, Russia, Canada, Iraq, and UAE are the five biggest net oil exporters in 2023. Their net trade values are positive, since they produce and export more than they consume domestically.",
      regions: ["Saudi Arabia", "Russia", "Canada", "Iraq", "UAE"],
    },
    {
      label: "Asia Pacific",
      description: "Major Asian oil importers and re-export hubs",
      detail: "China, India, Japan, South Korea, and Singapore are the five major Asia-Pacific countries in the dataset. All are net importers except Singapore, which is a re-export hub.",
      regions: ["China", "India", "Japan", "Korea", "Singapore"],
    },
    {
      label: "Europe",
      description: "European countries in the net trade dataset",
      detail: "France, Germany, Norway, and Spain. Norway stands out as a major net exporter (North Sea oil), while France, Germany, and Spain are all significant net importers.",
      regions: ["France", "Germany", "Norway", "Spain"],
    },
    {
      label: "All Countries",
      description: "All 20 countries in the net trade dataset",
      detail: "All 20 countries tracked across net trade, including both net importers with negative values and net exporters with positive values.",
      regions: null,
    },
  ],
  exports: [
    {
      label: "Top 5 Exporters",
      description: "The five largest oil exporters by 2023 volume",
      detail: "USA, Saudi Arabia, Russia, Canada, and UAE were the five largest oil exporters in 2023.",
      regions: ["USA", "Saudi Arabia", "Russia", "Canada", "UAE"],
    },
    {
      label: "Middle East",
      description: "Major Middle Eastern oil exporters",
      detail: "Saudi Arabia, UAE, Iraq, Kuwait, Qatar, and Iran are the six major Middle Eastern oil exporters in the dataset.",
      regions: ["Saudi Arabia", "UAE", "Iraq", "Kuwait", "Qatar", "Iran"],
    },
    {
      label: "Americas",
      description: "Western Hemisphere oil exporters",
      detail: "USA, Canada, Mexico, and Brazil are the four major oil exporters in the Western Hemisphere tracked in the dataset.",
      regions: ["USA", "Canada", "Mexico", "Brazil"],
    },
    {
      label: "All Countries",
      description: "All 20 countries in the exports dataset",
      detail: "All 20 major oil exporting nations in the IEA dataset, including OPEC members, major non-OPEC producers, and regional re-export hubs.",
      regions: null,
    },
  ],
};

const DATASETS: { id: Dataset; label: string; description: string; chartLabel: "Oil Imports (KBD)" | "Net Trade (KBD)" | "Oil Exports (KBD)" }[] = [
  { id: "imports",   label: "Imports",   description: "Total oil import volumes (KBD)",                                chartLabel: "Oil Imports (KBD)" },
  { id: "net_trade", label: "Net Trade", description: "Exports minus imports, in thousands of barrels per day. A positive number means the country exports more oil than it imports.", chartLabel: "Net Trade (KBD)"   },
  { id: "exports",   label: "Exports",   description: "Total oil export volumes (KBD)",                                chartLabel: "Oil Exports (KBD)" },
];

export default function EvGdpImpactClient() {
  const { data: evData,      error: evDataError }    = useDataFetch<EvRow[]>(fetchEvData, []);
  const { data: gdpMeta,     error: gdpMetaError }   = useDataFetch<GdpMeta[]>(fetchGdpMeta, []);
  const { data: oilPrices,   error: oilPricesError } = useDataFetch<OilPriceRow[]>(fetchOilPrices, []);
  const { data: imports,     error: importsError }   = useDataFetch<OilRow[]>(fetchOilForecast, []);
  const { data: netTrade,    error: netTradeError }  = useDataFetch<OilRow[]>(fetchNetTrade, []);
  const { data: exportsData, error: exportsError }   = useDataFetch<OilRow[]>(fetchOilExports, []);
  const [dataset, setDataset] = useState<Dataset>("imports");
  const [oilSavingsStats, setOilSavingsStats] = useState<OilSavingsPoint | null>(null);
  const [oilSavingsPinned, setOilSavingsPinned] = useState<OilSavingsPoint | null>(null);
  const [oilPriceStats, setOilPriceStats] = useState<OilPriceStats | null>(null);
  const [oilPricePinned, setOilPricePinned] = useState<OilPricePinned | null>(null);
  const [oilExplorerStats, setOilExplorerStats] = useState<OilExplorerStats | null>(null);
  const [oilExplorerPinned, setOilExplorerPinned] = useState<PinnedPanelData | null>(null);

  useHashScroll(
    (hash) => {
      const gdpDrawn = !!document.getElementById("ev-gdp-section")?.querySelector("svg > g");
      const historicalDrawn = !!document.getElementById("historical-oil-prices")?.querySelector("svg > g");
      if (hash === "#historical-oil-prices") return gdpDrawn && historicalDrawn;
      if (hash === "#oil-import-forecasts") return gdpDrawn && historicalDrawn && !!document.getElementById("oil-import-forecasts")?.querySelector("svg > g");
      return gdpDrawn;
    },
    (evData.length > 0 || !!evDataError) && (gdpMeta.length > 0 || !!gdpMetaError) && (oilPrices.length > 0 || !!oilPricesError) && (imports.length > 0 || !!importsError) && (netTrade.length > 0 || !!netTradeError) && (exportsData.length > 0 || !!exportsError)
  );

  const evReady    = evData.length > 0 && gdpMeta.length > 0;
  const anyEvError = evDataError || gdpMetaError;

  const active      = { imports, net_trade: netTrade, exports: exportsData }[dataset];
  const activeMeta  = DATASETS.find((d) => d.id === dataset) ?? DATASETS[0];
  const activeError = { imports: importsError, net_trade: netTradeError, exports: exportsError }[dataset];

  const oilForecastBoundary = useOilForecastBoundary(imports);
  const sharedStatYear = isFinite(oilForecastBoundary) ? oilForecastBoundary - 1 : 2023;

  const oilSavingsPrefix = oilSavingsStats?.isProjected ? "Projected " : "";

  return (
    <div className="transition-colors duration-300 bg-white">
      <EvImpactHeader />
      <div className={`${PAGE_HERO_CONTAINER_CLASS} pb-16`}>

        <Section
          id="ev-gdp-section"
          title="EV Oil Savings"
          subtitle="Pick a country and an adoption scenario, then hover to see displaced oil in barrels (bbl), cost savings, and the share of GDP those savings represent for any year. Prices use the Brent or WTI (West Texas Intermediate) crude benchmark."
          source="IEA Global EV Outlook 2025 for recorded sales. The forecast is CER's own logistic S-curve model, assuming 1,300 gallons displaced per EV each year, priced against EIA crude benchmarks and World Bank GDP, 2023."
          statPanel={
            <div className="flex flex-col gap-5">
              <div className={STAT_PANEL_CLASS}>
                <StatCard variant="bare" size="xl"
                  label={`${oilSavingsPrefix}EV Sales (${oilSavingsStats?.year ?? "—"})`}
                  value={oilSavingsStats ? fmtEvSales(oilSavingsStats.sales) : "—"} />
                <StatCard variant="bare" size="xl"
                  label={`${oilSavingsPrefix}Oil Saved (${oilSavingsStats?.year ?? "—"})`}
                  value={oilSavingsStats ? `${fmtOilDisplaced(oilSavingsStats.oilDisplaced)} bbl` : "—"} />
                <StatCard variant="bare" size="xl"
                  label={`${oilSavingsPrefix}Annual Cost Saved (${oilSavingsStats?.year ?? "—"})`}
                  value={oilSavingsStats && !oilSavingsStats.priceUnavailable ? fmtCostSavings(oilSavingsStats.costSavings) : "—"} />
                <StatCard variant="bare" size="xl"
                  label={`${oilSavingsPrefix}GDP Savings (${oilSavingsStats?.year ?? "—"})`}
                  value={oilSavingsStats && !oilSavingsStats.priceUnavailable ? `${oilSavingsStats.gdpPercent.toFixed(3)}%` : "—"} />
              </div>
              <PinnedPanelShell emptyText="Tap or hover the chart to explore values by year">
                {oilSavingsPinned && (
                  <>
                    <PinnedPanelHeader year={oilSavingsPinned.year} isForecast={oilSavingsPinned.isProjected} />
                    <div className="px-4 py-3 flex flex-col gap-1">
                      {oilSavingsPinned.priceUnavailable ? (
                        <p className="text-sm text-neutral-400">Oil price data unavailable for this year</p>
                      ) : (
                        <>
                          <p className="text-xl font-bold text-navy-700">
                            {fmtCostSavings(oilSavingsPinned.costSavings)} <span className="text-sm font-normal text-muted">saved that year</span>
                          </p>
                          <p className="text-sm font-semibold text-neutral-700">
                            {oilSavingsPinned.gdpPercent.toFixed(3)}% of {dn(oilSavingsPinned.country)}&apos;s GDP
                          </p>
                        </>
                      )}
                    </div>
                  </>
                )}
              </PinnedPanelShell>
            </div>
          }
        >
          {evReady ? (
            <EvOilSavingsChart evData={evData} gdpMeta={gdpMeta} oilPrices={oilPrices} oilPricesError={oilPricesError} onStatsChange={setOilSavingsStats} onPinnedChange={setOilSavingsPinned} />
          ) : anyEvError ? (
            <>
              {evDataError  && <ErrorMessage message={evDataError} />}
              {gdpMetaError && <ErrorMessage message={gdpMetaError} />}
            </>
          ) : (
            <LoadingPlaceholder text="Loading data…" />
          )}
        </Section>

        <Section
          id="historical-oil-prices"
          title="Historical Oil Prices"
          subtitle="Brent and WTI (West Texas Intermediate) crude prices since 1986, shown nominal and adjusted for inflation to 2024 dollars. Hover to see prices for any year."
          source="Brent and WTI spot prices from the EIA, retrieved via FRED (Federal Reserve Economic Data) and averaged to annual figures. Dashed lines restate each year in 2024 dollars using International Monetary Fund (IMF) consumer price data, 1986 to 2026."
          statPanel={
            <div className="flex flex-col gap-5">
              <div className={STAT_PANEL_CLASS}>
                <StatCard variant="bare" size="xl"
                  label={`${oilPriceStats ? benchmarkLabel(oilPriceStats.benchmark) : "Brent"} Annual Peak (${oilPriceStats?.peakYear ?? "—"})`}
                  value={oilPriceStats ? `$${oilPriceStats.peak.toFixed(2)}/bbl` : "—"} />
                <StatCard variant="bare" size="xl"
                  label={`${oilPriceStats ? benchmarkLabel(oilPriceStats.benchmark) : "Brent"} Average Price (2024 Dollars)`}
                  value={oilPriceStats ? `$${oilPriceStats.avgReal.toFixed(2)}/bbl` : "—"} />
              </div>
              <PinnedPanel
                emptyText="Tap or hover the chart to see prices by year"
                data={oilPricePinned ? {
                  year: oilPricePinned.year,
                  isForecast: false,
                  entries: [
                    {
                      key: "nominal",
                      label: `${benchmarkLabel(oilPricePinned.benchmark)} nominal`,
                      value: oilPricePinned.nominal != null ? `$${oilPricePinned.nominal.toFixed(2)}` : "—",
                      color: SINGLE_SERIES_LINE_COLOR,
                    },
                    {
                      key: "real",
                      label: `${benchmarkLabel(oilPricePinned.benchmark)} adjusted (2024 dollars)`,
                      value: oilPricePinned.real != null ? `$${oilPricePinned.real.toFixed(2)}` : "—",
                      color: SINGLE_SERIES_LINE_COLOR,
                      dotClassName: "w-2.5 h-2.5 opacity-40",
                    },
                  ],
                } : null}
              />
            </div>
          }
        >
          {oilPrices.length > 0 ? (
            <HistoricalOilPricesChart oilPrices={oilPrices} onStatsChange={setOilPriceStats} onPinnedChange={setOilPricePinned} />
          ) : oilPricesError ? (
            <ErrorMessage message={oilPricesError} />
          ) : (
            <LoadingPlaceholder text="Loading data…" />
          )}
        </Section>

        <Section
          id="oil-import-forecasts"
          title="Oil Trade Explorer"
          subtitle="Compare oil imports, exports, and net trade by country, with modeled forecasts through 2030. Switch datasets or country groups above. Hover for exact values."
          source={`IEA ${OIL_TRADE_DATABASE_NAME}. The forecast uses log-ARIMA (an autoregressive integrated moving average model) fitted per country, grid-searched over (p,d,q), with a 95% confidence interval shown as the shaded band around each forecast line.`}
          statPanel={
            <div className="flex flex-col gap-5">
              <div className={STAT_PANEL_CLASS}>
                <OilExplorerStatCells stats={oilExplorerStats} />
              </div>
              <PinnedPanel
                emptyText="Tap or hover the chart to explore oil volumes by year"
                footer="KBD = thousands of barrels per day"
                data={oilExplorerPinned}
              />
            </div>
          }
        >
          <div>
            <div className="flex flex-col gap-2 mb-6">
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-muted">Dataset</p>
              <div className="flex gap-2 flex-wrap" role="group" aria-label="Dataset">
                {DATASETS.map((d) => (
                  <button
                    type="button"
                    key={d.id}
                    onClick={() => setDataset(d.id)}
                    aria-pressed={dataset === d.id}
                    className={`text-sm font-semibold px-4 py-2.5 rounded-lg border transition-colors focus:outline-none focus:ring-2 focus:ring-slate-500 ${
                      dataset === d.id ? TOGGLE_BUTTON_ACTIVE_CLASS : TOGGLE_BUTTON_INACTIVE_CLASS
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-neutral-400">{activeMeta.description}</p>
            </div>

            {active.length > 0 ? (
              <OilForecastChart key={dataset} data={active} datasetLabel={activeMeta.chartLabel} chartPresets={DATASET_PRESETS[dataset]} statYear={sharedStatYear} onStatsChange={setOilExplorerStats} onPinnedChange={setOilExplorerPinned} />
            ) : activeError ? (
              <ErrorMessage message={activeError} />
            ) : (
              <LoadingPlaceholder text="Loading data…" />
            )}
          </div>
        </Section>

      </div>
    </div>
  );
}
