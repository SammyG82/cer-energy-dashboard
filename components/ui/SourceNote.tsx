import type { ReactNode } from "react";

export default function SourceNote({ children }: { children: ReactNode }) {
  return (
    <p className="text-[12.5px] text-muted leading-[1.55] mt-[14px] pt-3 border-t border-neutral-200">
      <span className="font-bold text-neutral-900">Source.</span>{" "}{children}
    </p>
  );
}
