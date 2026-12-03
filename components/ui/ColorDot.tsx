interface Props {
  color: string;
  /** When set, renders a two-stop gradient from color to colorEnd instead of a flat fill,
   * for legend entries that stand in for a range of shades rather than a single one. */
  colorEnd?: string;
  className?: string;
}

export default function ColorDot({ color, colorEnd, className = "w-2.5 h-2.5" }: Props) {
  const background = colorEnd ? `linear-gradient(135deg, ${color}, ${colorEnd})` : color;
  return <span aria-hidden="true" className={`${className} rounded-full shrink-0`} style={{ background }} />;
}
