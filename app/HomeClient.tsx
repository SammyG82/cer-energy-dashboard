"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { fetchEvSales, fetchEvData, fetchOilForecast } from "@/lib/data";
import { useDataFetch, PAGE_CONTAINER_CLASS, SAFE_AREA_PR, SAFE_AREA_RIGHT_INSET_CLASS } from "@/lib/ui-utils";
import type { OilRow, EvRow } from "@/lib/data";
import ErrorMessage from "@/components/ui/ErrorMessage";
import LoadingPlaceholder from "@/components/ui/LoadingPlaceholder";
import ErrorBoundary from "@/components/ui/ErrorBoundary";
import ChartLoader from "@/components/ui/ChartLoader";

const EvShareChart    = dynamic(() => import("@/components/charts/EvShareChart"),    { ssr: false, loading: ChartLoader });
const EvForecastChart = dynamic(() => import("@/components/charts/EvForecastChart"), { ssr: false, loading: ChartLoader });
const OilForecastChart = dynamic(() => import("@/components/charts/OilForecastChart"), { ssr: false, loading: ChartLoader });

interface FigureProps {
  number: number;
  title: string;
  subtitle: string;
  minHeightClassName: string;
  source: string;
  href: string;
  linkText: string;
  paddingClassName?: string;
  children: ReactNode;
}

function SectionHeading({ id, children }: { id: string; children: ReactNode }) {
  return (
    <div className="pt-11 pb-4 mb-3 border-b border-neutral-900">
      <h2 id={id} className="text-balance text-[clamp(1.4rem,1.1rem+1vw,1.8rem)] font-bold text-neutral-900">
        {children}
      </h2>
    </div>
  );
}

function Figure({ number, title, subtitle, minHeightClassName, source, href, linkText, paddingClassName = "py-10", children }: FigureProps) {
  return (
    <article className={paddingClassName}>
      <p className="text-xs font-bold tracking-wide text-muted mb-1.5">FIGURE {number}</p>
      <h3 className="text-balance text-[19px] font-bold text-neutral-900 mb-1">{title}</h3>
      <p className="text-[13.5px] text-muted mb-[18px]">{subtitle}</p>
      <div className={minHeightClassName}><ErrorBoundary>{children}</ErrorBoundary></div>
      <p className="text-[12.5px] text-muted leading-[1.55] mt-[14px] pt-3 border-t border-neutral-200">
        <span className="font-bold text-neutral-900">Source.</span>{" "}{source}
      </p>
      <Link href={href} scroll={false} className="block mt-2.5 text-[13.5px] text-navy-600 underline decoration-navy-600/40 hover:decoration-navy-600 underline-offset-[3px] focus:outline-none focus:ring-2 focus:ring-slate-500 rounded">
        {linkText} <span aria-hidden="true">→</span>
      </Link>
    </article>
  );
}

const pillars = [
  {
    title: "EV growth",
    body: "Track EV adoption across 50+ countries from 2010 to 2035, using IEA historical sales alongside IEA's Stated Policies Scenario (STEPS) projections and CER's own forecast model.",
  },
  {
    title: "Oil import pressure",
    body: "Analyze how rising EV adoption correlates with declining oil import volumes in oil-importing countries.",
  },
  {
    title: "Infrastructure dividend",
    body: "Estimate cost savings from displaced oil barrels and model how those savings could fund clean energy grid infrastructure.",
  },
];

export default function HomeClient() {
  const { data: evSales,  error: evSalesError }  = useDataFetch<EvRow[]>(fetchEvSales, []);
  const { data: evData,   error: evDataError }   = useDataFetch<EvRow[]>(fetchEvData, []);
  const { data: oilData,  error: oilDataError }  = useDataFetch<OilRow[]>(fetchOilForecast, []);

  return (
    <div className="transition-colors duration-300 bg-white">
      {/* Hero — full-viewport, pulled under fixed header */}
      <section id="site-hero" aria-labelledby="hero-heading" className="relative overflow-hidden min-h-[max(100svh,460px)] -mt-18">
        <img
          src="/images/hero-bg.webp"
          alt=""
          aria-hidden="true"
          width={1920}
          height={1080}
          loading="eager"
          className="absolute inset-0 w-full h-full object-cover"
          style={{ objectPosition: "50% 72%", filter: "saturate(.78) brightness(.93) contrast(1.02)" }}
          onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
        />
        {/* Gradient overlay — fades fully to white by the bottom of the hero */}
        <div className="absolute inset-0 bg-linear-to-b from-transparent from-30% via-white/45 via-70% to-white transition-opacity duration-300" />
        {/* Hero copy — sits ~26% from the top, not vertically centered */}
        <div className={`relative h-full flex flex-col items-start justify-start pt-[26vh] [@media(max-height:620px)]:pt-[20vh] pl-[max(56px,9vw,env(safe-area-inset-left,0px))] ${SAFE_AREA_PR} min-h-[max(100svh,460px)] text-white`}>
          <p className="text-[13px] font-semibold uppercase tracking-[0.06em] text-gold-500 mb-2.5 [text-shadow:0_1px_10px_rgba(0,0,0,.35)]">
            UCSD Center for Energy Research (CER)
          </p>
          <h1 id="hero-heading" className="text-balance text-[clamp(1.9rem,1.1rem+3.4vw,3.4rem)] leading-[1.1] font-bold mb-2.5 max-w-[19ch] [text-shadow:0_2px_18px_rgba(0,0,0,.3)]">
            Does EV adoption reduce oil dependency?
          </h1>
          <p className="text-[clamp(1rem,.9rem+.3vw,1.15rem)] leading-[1.45] max-w-[56ch] text-white/92 [text-shadow:0_1px_12px_rgba(0,0,0,.3)]">
            A regional study of EV adoption and oil dependency in oil-importing countries.
          </p>
        </div>
        {/* Scroll cue */}
        <div className={`absolute ${SAFE_AREA_RIGHT_INSET_CLASS} bottom-7 flex flex-col items-center gap-1.5 text-white/75 text-[10.5px] uppercase tracking-[0.08em]`}>
          Scroll
          <ChevronDown className="w-[13px] h-[13px]" aria-hidden="true" />
        </div>
      </section>

      {/* Lede */}
      <section aria-label="Introduction">
        <div className={`${PAGE_CONTAINER_CLASS} pt-[60px] pb-2 flex flex-col gap-[14px]`}>
          <p className="text-base leading-[1.68] text-body">
            Rising electric vehicle adoption is often credited with cutting oil demand, but the scale of that effect is rarely quantified at the country level. Electric vehicles now account for more than 20% of new car sales worldwide. This dashboard tracks EV sales across more than 50 countries and oil import volumes across the top importers. It models how the resulting savings, priced against real oil and gross domestic product (GDP) data, could fund clean energy infrastructure.
          </p>
          <p className="text-base leading-[1.68] text-body">
            Oil demand is shaped by industry, heating, and shipping as well as cars, so this analysis cannot prove EVs alone caused any decline it finds. It isolates light-vehicle transport fuel displacement specifically.
          </p>
        </div>
      </section>

      {/* Explore the data */}
      <section aria-labelledby="explore-heading">
        <div className={PAGE_CONTAINER_CLASS}>
          <SectionHeading id="explore-heading">Explore the data</SectionHeading>

          {/* Figure 1 gets the reduced 26px top padding the mock defines for a figure that
              immediately follows a section-head, instead of the figure's usual 40px */}
          <Figure
            number={1}
            title="EV Sales Rankings (Top 10 Countries)"
            subtitle="Drag the slider to see how the top 10 reorders and rescales by year. Hover a bar for exact values."
            minHeightClassName="min-h-64 sm:min-h-125"
            source="International Energy Agency (IEA) Global EV Outlook 2025. Ranking reflects annual new EV registrations by country. Color marks rank, so it moves with whoever holds that position each year."
            href="/ev-forecast/#ev-sales-by-country"
            linkText="Open the full ranking explorer"
            paddingClassName="pt-[26px] pb-10"
          >
            {evSales.length > 0 ? (
              <EvShareChart data={evSales} preview />
            ) : evSalesError ? (
              <ErrorMessage message={evSalesError} />
            ) : (
              <LoadingPlaceholder text="Loading data…" />
            )}
          </Figure>

          <Figure
            number={2}
            title="EV Sales Projections (Top 5 Markets)"
            subtitle="Projected growth paths through 2035, CER's logistic S-curve forecast."
            minHeightClassName="min-h-60"
            source="IEA Global EV Outlook 2025 for recorded sales. The forecast is CER's own logistic S-curve fit to historical battery electric vehicle (BEV) sales."
            href="/ev-forecast/#ev-sales-projections"
            linkText="Open the full forecast explorer"
          >
            {evData.length > 0 ? (
              <EvForecastChart data={evData} preview />
            ) : evDataError ? (
              <ErrorMessage message={evDataError} />
            ) : (
              <LoadingPlaceholder text="Loading data…" />
            )}
          </Figure>

          <Figure
            number={3}
            title="Oil Explorer (Top 5 Importers)"
            subtitle="Recorded trade volumes through 2023, with modeled forecasts to 2030."
            minHeightClassName="min-h-60"
            source="IEA Oil Information Database. Forecast via log-ARIMA (an autoregressive integrated moving average model), grid-searched over (p,d,q); dashed from 2023 on. The full explorer shows each country's 95% confidence band alongside its forecast."
            href="/ev-gdp-impact/#oil-import-forecasts"
            linkText="Open the full oil explorer"
          >
            {oilData.length > 0 ? (
              <OilForecastChart data={oilData} preview />
            ) : oilDataError ? (
              <ErrorMessage message={oilDataError} />
            ) : (
              <LoadingPlaceholder text="Loading data…" />
            )}
          </Figure>
        </div>
      </section>

      {/* Project goals */}
      <section aria-labelledby="project-goals-heading">
        <div className={PAGE_CONTAINER_CLASS}>
          <SectionHeading id="project-goals-heading">Project goals</SectionHeading>
          <div className="pb-12">
            {pillars.map(({ title, body }, i) => (
              <div key={title} className="flex items-start gap-3 min-[541px]:gap-[18px] py-[26px] border-b border-neutral-200 last:border-0">
                <span className="shrink-0 w-[26px] min-[541px]:w-[34px] text-[14px] font-bold text-navy-600 pt-0.5" aria-hidden="true">
                  {i + 1}
                </span>
                <div className="flex-1 min-w-0">
                  <h3 className="text-balance text-[16.5px] font-bold text-neutral-900 mb-1.5">{title}</h3>
                  <p className="text-[14.5px] leading-[1.6] text-body max-w-[62ch]">{body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
