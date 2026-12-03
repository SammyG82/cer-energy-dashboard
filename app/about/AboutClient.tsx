"use client";

import SectionHeading from "@/components/ui/SectionHeading";
import DataSourceCard from "@/components/ui/DataSourceCard";
import PageHero from "@/components/ui/PageHero";
import { PAGE_CONTAINER_CLASS } from "@/lib/ui-utils";
import { OIL_TRADE_DATABASE_NAME } from "@/lib/site";

const methodologyTopics = [
  {
    title: "EV adoption forecasts",
    body: "Sales figures come from the International Energy Agency's (IEA) Global EV Outlook and are limited to battery electric vehicles (BEVs). The Limitations section below explains why plug-in hybrids are left out. Every forecast on this site uses the same method, a logistic S-curve that the UCSD Center for Energy Research (CER) fits to each country's historical sales and caps between 1.2 and 10 times its observed peak. That includes the EV Forecast page's charts and the EV Impact page's EV Oil Savings calculator.",
  },
  {
    title: "Oil savings calculation",
    body: "The EV Oil Savings calculator on the EV Impact page assumes each EV displaces 1,300 gallons of gasoline a year. That figure converts to barrels of oil, then multiplies by that year's Brent or WTI (West Texas Intermediate) price to estimate a dollar value. Dividing the result by the selected country's gross domestic product (GDP) gives the percentage shown for GDP savings.",
  },
  {
    title: "Oil trade forecasts",
    body: "Historical oil import, export, and net trade volumes come from the IEA. Forecasts through 2030 use a log-ARIMA model (an autoregressive integrated moving average model fit on a logarithmic scale), fit separately for each country with its parameters chosen automatically. Each forecast includes a 95% confidence interval, shown as a shaded band. A wider band means the model is less certain about that country's trajectory.",
  },
];

const dataSources = [
  {
    title: "IEA Global EV Outlook",
    description: "Battery electric vehicle (BEV) sales by country and region, the basis for every EV chart and forecast on this site.",
    metaRows: [
      { label: "Coverage", value: "2010–2024 recorded, extended through 2035" },
      { label: "Unit", value: "Vehicles sold" },
      { label: "Countries", value: "56, including 3 regional aggregates" },
      { label: "License", value: "IEA Terms of Use" },
    ],
    files: ["ev_sales.csv", "ev_data.json"],
  },
  {
    title: "Historical Oil Prices",
    description: "Annual Brent and WTI crude prices, nominal and adjusted for inflation to 2024 dollars, used by the Historical Oil Prices chart and the EV Oil Savings calculator on the EV Impact page.",
    metaRows: [
      { label: "Coverage", value: "1986–2026, annual" },
      { label: "Unit", value: "USD per barrel" },
      { label: "Source", value: "US Energy Information Administration (EIA), via FRED (Federal Reserve Economic Data)" },
      { label: "License", value: "Public domain" },
    ],
    files: ["oil_prices.json"],
  },
  {
    title: "World Bank GDP",
    description: "Gross Domestic Product by country, used to turn estimated oil savings into a percentage of each country's economy. Only the 13 countries with GDP data can be selected in the EV Oil Savings calculator, fewer than the EV sales data alone covers.",
    metaRows: [
      { label: "Coverage", value: "2023, nominal" },
      { label: "Unit", value: "USD billions" },
      { label: "Countries", value: "13" },
      { label: "License", value: "Open" },
    ],
    files: ["gdp_country_meta.json"],
  },
  {
    title: `IEA ${OIL_TRADE_DATABASE_NAME}`,
    description: "Oil import, export, and net trade volumes by country, used by the Oil Trade Explorer on the EV Impact page.",
    metaRows: [
      { label: "Coverage", value: "1971–2023 recorded, forecast through 2030" },
      { label: "Unit", value: "Thousand barrels per day (kb/d)" },
      { label: "Countries", value: "10 for imports, 20 for exports and net trade" },
      { label: "License", value: "IEA Terms of Use" },
    ],
    files: ["oil_forecast.csv", "net_trade_forecast.csv", "exports.csv"],
  },
];

const limitations = [
  { label: "BEV only", body: "Sales figures count battery electric vehicles only, so they read lower than other published EV adoption figures that include plug-in hybrids too. A plug-in hybrid still burns gasoline part of the time, which is why counting it as a full EV would overstate how much oil adoption actually displaces." },
  { label: "Not causal", body: "Oil demand comes from industry, heating, and shipping as well as passenger cars, and this analysis looks only at light-vehicle transport fuel displacement. It cannot establish that EV adoption caused any change in oil imports, and does not control for GDP growth, fuel-economy gains, or broader shifts in a country's energy mix." },
  { label: "Capped uncertainty", body: "The shaded confidence band drawn on each chart is capped at ±150% of the point forecast, so one volatile country doesn't flatten the scale for everyone else. The point values and confidence interval columns in the downloadable files above keep their full range, which runs much wider for a volatile country like China or Iraq." },
  { label: "No EV confidence interval", body: "Unlike the oil forecasts, the EV S-curve model draws a single projected line with no confidence interval around it." },
  { label: "Data gaps", body: "Uzbekistan has too few recorded data points for a reliable EV sales forecast, so only its historical sales are shown. Kazakhstan and Russia have no real net trade or export figure recorded before 1990, and the chart leaves those years blank rather than showing a misleading drop to zero." },
  { label: "Static snapshot", body: "Every dataset here was captured at a fixed point in time and does not update automatically. Figures reflect each source's most recent available year, which can lag behind the current calendar year." },
];

export default function AboutClient() {
  return (
    <div className="transition-colors duration-300 bg-white">
      <PageHero title="About" containerClassName={PAGE_CONTAINER_CLASS}>
        What this dashboard shows, where the numbers come from, and what they don&apos;t prove. The oil savings and gross domestic product (GDP) figures on this site are estimates, built from public datasets and the forecasting methods explained below.
      </PageHero>

      <div className={`${PAGE_CONTAINER_CLASS} pb-16`}>

        <section id="methodology" aria-labelledby="methodology-heading" className="scroll-mt-24 pt-11 first:pt-2">
          <SectionHeading id="methodology-heading">How the Forecasts Are Built</SectionHeading>

          <p className="text-base leading-[1.68] text-body max-w-[66ch]">
            Every chart on this site reads its own data file directly. There is no single merged dataset behind the dashboard. Each page pulls whichever sources it needs when it loads.
          </p>

          {methodologyTopics.map(({ title, body }) => (
            <div key={title}>
              <h3 className="mt-7 mb-1.5 text-[16.5px] font-bold text-neutral-900">{title}</h3>
              <p className="text-[14.5px] leading-[1.6] text-body max-w-[66ch]">{body}</p>
            </div>
          ))}
        </section>

        <section id="data-sources" aria-labelledby="data-sources-heading" className="scroll-mt-24 pt-11 first:pt-2">
          <SectionHeading id="data-sources-heading">Data Sources</SectionHeading>
          <p className="text-base leading-[1.68] text-body max-w-[66ch]">
            Four public datasets feed every chart on this site. Each source&apos;s own license applies to its data.
          </p>
          <div className="grid grid-cols-1 min-[700px]:grid-cols-2 gap-4 mt-5">
            {dataSources.map((card) => (
              <DataSourceCard key={card.title} {...card} />
            ))}
          </div>
        </section>

        <section id="limitations" aria-labelledby="limitations-heading" className="scroll-mt-24 pt-11 first:pt-2">
          <SectionHeading id="limitations-heading">Limitations</SectionHeading>
          <p className="text-base leading-[1.68] text-body max-w-[66ch]">
            Each limitation below names a specific issue.
          </p>
          <ul className="mt-5 flex flex-col gap-3 max-w-[66ch] list-none">
            {limitations.map(({ label, body }) => (
              <li key={label} className="flex gap-3 items-start">
                <span aria-hidden="true" className="block w-[7px] h-[7px] mt-[7px] rounded-full bg-navy-600 shrink-0" />
                <span className="flex-1 min-w-0 text-sm leading-[1.6] text-neutral-700">
                  <span className="font-bold text-neutral-900">{label}.</span> {body}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section id="citation" aria-labelledby="citation-heading" className="scroll-mt-24 pt-11 first:pt-2">
          <SectionHeading id="citation-heading">Citation and Reuse</SectionHeading>
          <p className="text-base leading-[1.68] text-body max-w-[66ch]">
            All data on this site comes from the public sources listed above, and each source&apos;s own license applies. If you reference figures from this dashboard directly, please cite it as follows.
          </p>
          <div className="mt-5 border border-neutral-300 bg-neutral-50 p-[16px_18px] max-w-[640px]">
            <p className="italic text-[13px] leading-[1.65] text-neutral-700">
              UCSD Center for Energy Research, CER Energy Dashboard. Built on data from the International Energy Agency, the US Energy Information Administration, the International Monetary Fund, and the World Bank.
            </p>
          </div>
        </section>

      </div>
    </div>
  );
}
