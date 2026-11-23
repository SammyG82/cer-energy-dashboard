import ColorDot from "@/components/ui/ColorDot";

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

export default function RankedLegend({ entries, caption }: Props) {
  return (
    <div className="mt-[14px]">
      {caption && <p className="text-xs text-muted mb-2">{caption}</p>}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-5 text-[12.5px]">
        {entries.map(({ key, label, value, color, colorEnd }) => (
          <span key={key} className="flex items-center gap-1.5 text-muted whitespace-nowrap">
            <ColorDot color={color} colorEnd={colorEnd} className="w-[9px] h-[9px]" />
            {label}{value && <> <b className="text-neutral-900 font-bold tabular-nums">{value}</b></>}
          </span>
        ))}
      </div>
    </div>
  );
}
