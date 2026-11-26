import type { ReactNode } from "react";

interface Props {
  /** Heading level to preserve each page's own outline (h2 for a page section, h3 for a figure inside one). */
  level: 2 | 3;
  title: ReactNode;
  subtitle: string;
  /** Wrap long titles at sensible points instead of mid-phrase. */
  balance?: boolean;
}

/** Title + subtitle block shared by HomeClient's Figure and EvForecastClient's Section. */
export default function ChartHeading({ level, title, subtitle, balance }: Props) {
  const titleClassName = `${balance ? "text-balance " : ""}text-[19px] font-bold mb-1 text-neutral-900`;
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <>
      <Heading className={titleClassName}>{title}</Heading>
      <p className="text-[13.5px] text-muted mb-[18px]">{subtitle}</p>
    </>
  );
}
