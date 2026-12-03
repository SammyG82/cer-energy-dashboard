import { useLayoutEffect, useRef, useState } from "react";
import ColorDot from "@/components/ui/ColorDot";
import { useContainerSize } from "@/lib/ui-utils";

interface Entry {
  key: string;
  label: string;
  value?: string;
  color: string;
  /** Second color for a range entry, so the swatch fades like the shades it stands in for. */
  colorEnd?: string;
}

interface Props {
  entries: Entry[];
  /** e.g. "Ranked by 2030" — shown above entries carrying a year-specific value, so this
   * list can't be mistaken for a different "current" stat shown elsewhere on the page. */
  caption?: string;
}

// Collapses the legend into a "+n more" chip once it would wrap past this many lines —
// measured by actual rendered layout (label length and container width both affect how
// many entries fit per line), not a fixed item count, so narrow containers and long
// country names collapse sooner and wide ones fit more before truncating. Also roughly
// where rank-based coloring (RANK_COLORS, 10 entries) gives way to a separate per-country
// palette, so a fully-expanded legend past that point stops reading as "color = rank" anyway.
const MAX_LINES = 2;

export default function RankedLegend({ entries, caption }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { width } = useContainerSize(containerRef);
  const [visibleCount, setVisibleCount] = useState(entries.length);

  // Width/entries changed (resize, new selection, dataset switch) — start from "show
  // everything" and let the measurement pass below shrink it back down if it overflows.
  useLayoutEffect(() => {
    setVisibleCount(entries.length);
  }, [entries, width]);

  // Shrinks visibleCount one step at a time until the rendered rows (entries + the "+n
  // more" chip, when present) fit within MAX_LINES. Each shrink changes what's in the DOM,
  // which re-triggers this same effect to re-measure — converges in a few passes since
  // useLayoutEffect's own re-render happens before the browser paints.
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container || visibleCount === 0) return;
    const children = Array.from(container.children) as HTMLElement[];
    if (!children.length) return;

    const tops = children.map((el) => el.offsetTop);
    const rowTops = Array.from(new Set(tops));
    const lastAllowedTop = rowTops[MAX_LINES - 1];

    // Everything already fits within the allowed rows — nothing to collapse.
    if (lastAllowedTop === undefined || tops[tops.length - 1] <= lastAllowedTop) return;

    const hasMoreChip = visibleCount < entries.length;
    const entryTops = hasMoreChip ? tops.slice(0, -1) : tops;
    let cutoff = entryTops.filter((t) => t <= lastAllowedTop).length;
    // The "+n more" chip is the overflowing element here (it's rendered last) — drop one
    // more real entry so the chip itself has room to land within the allowed rows.
    if (hasMoreChip) cutoff = Math.max(0, cutoff - 1);

    if (cutoff !== visibleCount) setVisibleCount(cutoff);
  }, [entries, visibleCount, width]);

  const visible = entries.slice(0, visibleCount);
  const hiddenCount = entries.length - visible.length;
  return (
    <div>
      {caption && <p className="text-xs text-muted mb-2">{caption}</p>}
      <div ref={containerRef} className="flex flex-wrap items-center gap-x-5 gap-y-5 text-[12.5px]">
        {visible.map(({ key, label, value, color, colorEnd }) => (
          <span key={key} className="flex items-center gap-1.5 text-muted whitespace-nowrap">
            <ColorDot color={color} colorEnd={colorEnd} className="w-[9px] h-[9px]" />
            {label}{value && <> <b className="text-neutral-900 font-bold tabular-nums">{value}</b></>}
          </span>
        ))}
        {hiddenCount > 0 && (
          <span className="text-muted whitespace-nowrap">+{hiddenCount} more</span>
        )}
      </div>
    </div>
  );
}
