"use client";

import Link from "next/link";
import { PAGE_CONTAINER_CLASS } from "@/lib/ui-utils";
import { OIL_TRADE_DATABASE_NAME } from "@/lib/site";

const footerLinkClasses = "text-xs text-muted underline decoration-muted/35 hover:text-navy-600 hover:decoration-navy-600/40 underline-offset-[2px] transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 rounded focus:ring-slate-500 focus:ring-offset-white";

export default function Footer() {
  return (
    <footer className="border-t transition-colors duration-300 bg-white border-neutral-200">
      <div className={`${PAGE_CONTAINER_CLASS} pt-7 pb-10 flex flex-col items-start gap-3`}>
        <div>
          <p className="text-[13px] font-bold text-neutral-900 mb-1.5">CER Energy Dashboard</p>
          <p className="text-xs text-muted">
            ©{" "}
            <a href="https://cer.ucsd.edu/" target="_blank" rel="noopener noreferrer" className={footerLinkClasses}>
              UCSD Center for Energy Research
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </p>
        </div>
        <p className="text-xs text-muted max-w-[62ch] mt-1">
          <span className="font-bold text-neutral-900">Data sources.</span>{" "}International Energy Agency (IEA) {OIL_TRADE_DATABASE_NAME} (1971–2023) and Global EV Outlook 2026; crude oil prices from the US Energy Information Administration (EIA) via FRED (Federal Reserve Economic Data), inflation-adjusted using International Monetary Fund (IMF) consumer price data; World Bank GDP (2025).
        </p>
        <nav className="flex flex-col gap-0.5 mt-0.5" aria-label="Footer links">
          <Link href="/about/" className={footerLinkClasses}>
            About this project and its methodology
          </Link>
          <a href="mailto:cer@ucsd.edu" className={footerLinkClasses}>
            cer@ucsd.edu
          </a>
        </nav>
      </div>
    </footer>
  );
}
