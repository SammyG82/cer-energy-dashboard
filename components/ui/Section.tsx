import type { ReactNode } from "react";
import ChartHeading from "@/components/ui/ChartHeading";
import ErrorBoundary from "@/components/ui/ErrorBoundary";
import SourceNote from "@/components/ui/SourceNote";

export interface SectionProps {
  id: string;
  title: string;
  subtitle: string;
  source: string;
  statPanel: ReactNode;
  children: ReactNode;
}

export default function Section({ id, title, subtitle, source, statPanel, children }: SectionProps) {
  return (
    <section id={id} className="scroll-mt-24 pt-11 first:pt-2">
      <ChartHeading level={2} title={title} subtitle={subtitle} />
      <ErrorBoundary>
        <div className="grid grid-cols-1 min-[860px]:grid-cols-[1fr_280px] gap-7 min-[860px]:gap-10">
          {children}
          <div>{statPanel}</div>
        </div>
      </ErrorBoundary>
      <SourceNote>{source}</SourceNote>
    </section>
  );
}
