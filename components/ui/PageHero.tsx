import type { ReactNode } from "react";
import { PAGE_HERO_CONTAINER_CLASS } from "@/lib/ui-utils";

interface Props {
  title: string;
  children: ReactNode;
  containerClassName?: string;
}

export default function PageHero({ title, children, containerClassName = PAGE_HERO_CONTAINER_CLASS }: Props) {
  return (
    <div className={containerClassName}>
      <div className="pt-[34px] pb-7 mb-9 border-b border-neutral-900">
        <h1 className="text-[clamp(1.9rem,1.3rem+2.2vw,2.7rem)] font-bold tracking-[-0.01em] text-neutral-900">{title}</h1>
        <p className="mt-2.5 max-w-[62ch] text-base leading-[1.6] text-muted">{children}</p>
      </div>
    </div>
  );
}
