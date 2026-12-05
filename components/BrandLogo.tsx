export function BrandLogo({ name, logoUrl, compact = false }: { name: string; logoUrl?: string; compact?: boolean }) {
  if (logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={logoUrl} alt={name} className={compact ? "h-9 w-auto" : "h-12 w-auto"} />;
  }

  const [main, ...rest] = name.split(/\s+(?=&|and\b|pizza\b)/i);
  return (
    <span className="flex items-center gap-2.5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.png" alt="" className={compact ? "h-10 w-auto" : "h-14 w-auto"} />
      <span className="flex flex-col leading-none">
        <span
          className={`font-extrabold uppercase tracking-tight text-brand-ink ${compact ? "text-base" : "text-xl"}`}
        >
          {main}
        </span>
        {rest.length > 0 && (
          <span className={`font-bold uppercase text-brand ${compact ? "text-[9px]" : "text-[11px]"} tracking-wide`}>
            {rest.join(" ")}
          </span>
        )}
      </span>
    </span>
  );
}
