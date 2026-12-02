interface MetaRow {
  label: string;
  value: string;
}

interface Props {
  title: string;
  description: string;
  metaRows: MetaRow[];
  files: string[];
}

export default function DataSourceCard({ title, description, metaRows, files }: Props) {
  return (
    <div className="border border-neutral-300 p-[18px_20px] flex flex-col gap-[10px]">
      <h3 className="text-[15px] font-bold text-neutral-900">{title}</h3>
      <p className="text-[13.5px] leading-[1.55] text-neutral-700">{description}</p>
      <div className="flex flex-col gap-1 mt-0.5">
        {metaRows.map(({ label, value }) => (
          <div key={label} className="grid grid-cols-[84px_1fr] max-[480px]:grid-cols-[72px_1fr] gap-2 text-[12.5px]">
            <span className="font-bold uppercase tracking-[0.04em] text-muted text-[10.5px]">{label}</span>
            <span className="text-neutral-700 min-w-0">{value}</span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 mt-1 pt-3 border-t border-neutral-200">
        {files.map((f) => (
          <a
            key={f}
            href={`/data/${f}`}
            download
            aria-label={`Download ${f}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-[5px] rounded-md border border-neutral-300 text-navy-700 transition-colors hover:border-navy-600 hover:bg-neutral-50 focus:outline-none focus:ring-2 focus:ring-slate-500"
          >
            {f}
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 1v6M2 7l3 2 3-2" />
            </svg>
          </a>
        ))}
      </div>
    </div>
  );
}
