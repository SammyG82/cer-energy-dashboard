"use client";

import { useState, useMemo, useEffect, useRef, useId } from "react";
import { TOP_5_MARKETS } from "@/lib/data";
import type { PresetItem } from "@/lib/data";
import { DEFAULT_COUNTRY_COLOR } from "@/lib/ui-utils";
import ColorDot from "@/components/ui/ColorDot";

const EUROPE = [
  "Austria", "Belgium", "Bulgaria", "Croatia", "Cyprus", "Czech Republic",
  "Denmark", "Estonia", "Finland", "France", "Germany", "Greece", "Hungary",
  "Iceland", "Ireland", "Italy", "Latvia", "Lithuania", "Luxembourg",
  "Netherlands", "Norway", "Poland", "Portugal", "Romania", "Slovakia",
  "Slovenia", "Spain", "Sweden", "Switzerland", "Turkiye", "United Kingdom",
];

export type { PresetItem } from "@/lib/data";

// Visually compact (not a 44px box) so the tab row stays a tab row, but the actual tap
// target is widened with an invisible ::before overlay so it still clears the 44px mobile
// touch target minimum. Shared by every button in the row (presets, "Custom…", "Why these
// groups?") so they read as one consistent tab bar — sizing up just one would break that.
// The overlay extends 10px above and below each button, so any row/wrap gap it sits across
// needs at least 20px of clearance or the invisible targets of adjacent rows overlap and
// steal each other's taps — hence the gap-5 (20px) spacing around and within the tab rows below.
const TAB_BUTTON_BASE = "relative text-sm font-medium pb-1 border-b-2 transition-colors focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-1 before:absolute before:inset-x-0 before:-inset-y-2.5 before:content-['']";

function tabButtonClass(active: boolean, variant: "navy" | "neutral" = "neutral") {
  if (variant === "navy") {
    return `${TAB_BUTTON_BASE} ${
      active
        ? "text-navy-700 border-navy-600"
        : "text-neutral-500 border-transparent hover:text-navy-600"
    }`;
  }
  return `${TAB_BUTTON_BASE} ${
    active
      ? "text-neutral-700 border-neutral-700"
      : "text-neutral-400 border-transparent hover:text-navy-600"
  }`;
}

const PRESETS: PresetItem[] = [
  {
    label: "Top 5 Markets",
    description: "The five largest EV markets by total sales volume",
    detail: "China, USA, Germany, France, and the United Kingdom were the five largest EV markets in 2023 by total vehicles sold. China alone accounts for over half of all global EV sales.",
    regions: TOP_5_MARKETS,
  },
  {
    label: "EV Pioneers",
    description: "Countries with the highest EV share of new car sales",
    detail: "Norway, Iceland, Sweden, Denmark, Finland, and the Netherlands have some of the world's highest EV shares of new car sales. Norway leads at roughly 90%. These countries show what a near-fully transitioned market looks like.",
    regions: ["Norway", "Iceland", "Sweden", "Denmark", "Finland", "Netherlands"],
  },
  {
    label: "Emerging Markets",
    description: "Fast-growing EV adoption in developing economies",
    detail: "India, Indonesia, Thailand, Brazil, and Viet Nam are large developing economies where EV adoption is growing rapidly from a low base. It's the fastest-moving part of the global transition.",
    regions: ["India", "Indonesia", "Thailand", "Brazil", "Viet Nam"],
  },
  {
    label: "Europe",
    description: "All European countries in the dataset",
    detail: "All 31 European countries in the IEA dataset. Norway stands out despite its small population of about 5 million. Nearly 90% of new cars sold there are electric, the highest share in the world.",
    regions: EUROPE,
  },
  {
    label: "All Regions",
    description: "Every country and region in the dataset",
    detail: "All 56 countries and regional aggregates in the IEA dataset. Useful for a broad overview, though the chart will be busy.",
    regions: null,
  },
];

interface Props {
  options: string[];
  selected: string[];
  onToggle: (region: string) => void;
  onSelectGroup: (regions: string[]) => void;
  colorMap: Record<string, string>;
  /** Must be a stable module-level constant — inline object literals cause unnecessary recomputation. */
  displayNames?: Record<string, string>;
  presets?: PresetItem[];
}

export default function RegionPicker({ options, selected, onToggle, onSelectGroup, colorMap, displayNames = {}, presets = PRESETS }: Props) {
  const uid = useId();
  const dn = (r: string) => displayNames[r] ?? r;
  const [showCustom, setShowCustom] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [query, setQuery] = useState("");
  const customBtnRef = useRef<HTMLButtonElement>(null);
  const infoBtnRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (showCustom) searchInputRef.current?.focus();
  }, [showCustom]);

  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const activePreset = useMemo(
    () => presets.find((p) => {
        const regions = (p.regions ?? options).filter((r) => options.includes(r));
        return (
          regions.length > 0 &&
          regions.length === selected.length &&
          regions.every((r) => selectedSet.has(r))
        );
      }),
    [presets, options, selected, selectedSet]
  );

  const base = useMemo(() => {
    if (!query.trim()) return options;
    const q = query.toLowerCase();
    return options.filter(
      (r) => r.toLowerCase().includes(q) || dn(r).toLowerCase().includes(q)
    );
  }, [options, query, displayNames]);

  const filtered = useMemo(() => {
    if (query.trim()) return base;
    return [...base].sort((a, b) => (selectedSet.has(b) ? 1 : 0) - (selectedSet.has(a) ? 1 : 0));
  }, [base, query, selectedSet]);

  useEffect(() => {
    setQuery("");
  }, [options]);

  useEffect(() => { if (!showCustom) setQuery(""); }, [showCustom]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-baseline gap-x-5 gap-y-5">
        {presets.map((preset) => {
          const isActive = activePreset?.label === preset.label;
          return (
            <button
              type="button"
              key={preset.label}
              title={preset.description}
              aria-label={preset.label}
              aria-pressed={isActive}
              onClick={() => {
                const regions = (preset.regions ?? options).filter((r) => options.includes(r));
                if (regions.length === 0) return;
                onSelectGroup(regions);
                setShowCustom(false);
              }}
              className={tabButtonClass(isActive, "navy")}
            >
              {preset.label}
            </button>
          );
        })}

        <button
          type="button"
          ref={customBtnRef}
          onClick={() => setShowCustom((v) => !v)}
          aria-label="Select custom regions"
          aria-expanded={showCustom}
          aria-controls={`${uid}-custom`}
          className={tabButtonClass(showCustom)}
        >
          Custom…
        </button>
      </div>

      <div>
        <button
          type="button"
          ref={infoBtnRef}
          onClick={() => setShowInfo((v) => !v)}
          onKeyDown={(e) => { if (e.key === "Escape" && showInfo) { e.preventDefault(); setShowInfo(false); infoBtnRef.current?.focus(); } }}
          aria-label="Why these groups?"
          aria-expanded={showInfo}
          aria-controls={`${uid}-info`}
          className={tabButtonClass(showInfo)}
        >
          Why these groups?
        </button>
      </div>

      {showInfo && (
        <div id={`${uid}-info`} role="region" aria-label="Why these groups?" onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); setShowInfo(false); infoBtnRef.current?.focus(); } }} className="flex flex-col gap-3 border-t border-b border-neutral-200 py-4">
          {presets.map(({ label, detail }) => (
            <p key={label} className="text-sm leading-relaxed text-neutral-600">
              <b className="text-neutral-900">{label}.</b> {detail}
            </p>
          ))}
        </div>
      )}

      {showCustom && (
        <div id={`${uid}-custom`} className="flex flex-col gap-2">
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); setShowCustom(false); customBtnRef.current?.focus(); } }}
            placeholder="Search regions…"
            aria-label="Search countries and regions"
            className="w-full pl-3 pr-3 py-2.5 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 bg-white border-neutral-200 text-neutral-700 placeholder-neutral-400"
          />

          <div
            ref={listRef}
            className="border rounded-lg overflow-y-auto pb-1.5 border-neutral-200 bg-white"
            style={{ maxHeight: "clamp(150px, 40vh, 250px)" }}
            onKeyDown={(e) => {
              if (e.key === "Escape") { e.preventDefault(); setShowCustom(false); customBtnRef.current?.focus(); return; }
              if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") return;
              e.preventDefault();
              const checks = Array.from(listRef.current?.querySelectorAll<HTMLInputElement>("input[type=checkbox]") ?? []);
              if (checks.length === 0) return;
              const idx = checks.indexOf(document.activeElement as HTMLInputElement);
              let next: HTMLInputElement | undefined;
              if (e.key === "ArrowDown") next = checks[idx + 1] ?? checks[0];
              else if (e.key === "ArrowUp") next = checks[idx - 1] ?? checks[checks.length - 1];
              else if (e.key === "Home") next = checks[0];
              else next = checks[checks.length - 1];
              next?.focus();
              next?.closest("label")?.scrollIntoView({ block: "nearest" });
            }}
          >
            {filtered.length === 0 ? (
              <p role="status" className="text-xs px-3 py-2 text-neutral-400">No regions match.</p>
            ) : (
              filtered.map((region) => (
                <label
                  key={region}
                  className="flex items-center gap-2.5 px-3 py-1.5 min-h-11 cursor-pointer select-none rounded focus-within:ring-2 focus-within:ring-offset-1 hover:bg-neutral-50 focus-within:ring-slate-500 focus-within:ring-offset-white"
                >
                  <input
                    type="checkbox"
                    checked={selectedSet.has(region)}
                    onChange={() => onToggle(region)}
                    className="w-3.5 h-3.5 shrink-0 focus:outline-none rounded"
                  />
                  <span className="text-sm flex-1 text-neutral-700">{dn(region)}</span>
                  <ColorDot color={colorMap[region] ?? DEFAULT_COUNTRY_COLOR} />
                </label>
              ))
            )}
          </div>
        </div>
      )}

      {/* Always in the DOM so the live region is registered before the first announcement */}
      <p
        aria-live="polite"
        aria-atomic="true"
        className={`text-xs ${!showCustom ? "sr-only" : ""} text-neutral-400`}
      >
        {showCustom ? `${selected.length} of ${options.length} selected` : ""}
      </p>
    </div>
  );
}
