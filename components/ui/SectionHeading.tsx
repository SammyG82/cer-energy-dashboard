import type { ReactNode } from "react";

interface Props {
  id: string;
  children: ReactNode;
}

// Top padding (pt-11, or pt-2 on whichever section is first-child of its parent — e.g.
// About's methodology section, right below its PageHero with no other content between
// them) lives on the caller's <section> className, matching Section.tsx's convention —
// not here, so first-child position decides it via CSS instead of a prop callers must
// remember to pass correctly.
export default function SectionHeading({ id, children }: Props) {
  return (
    <div className="pb-4 mb-3 border-b border-neutral-900">
      <h2 id={id} className="text-balance text-[clamp(1.4rem,1.1rem+1vw,1.8rem)] font-bold text-neutral-900">
        {children}
      </h2>
    </div>
  );
}
