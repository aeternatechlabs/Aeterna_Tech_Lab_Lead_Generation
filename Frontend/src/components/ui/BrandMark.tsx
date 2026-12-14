export function BrandMark({
  compact = false,
  tone = 'dark',
}: {
  compact?: boolean;
  tone?: 'dark' | 'light';
}) {
  const isLightText = tone === 'light';

  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap shrink-0">
      <img
        src="/aeterna-icon.png"
        alt="Aeterna Tech Labs"
        className={`shrink-0 object-contain ${compact ? 'h-9 w-9' : 'h-11 w-11'}`}
      />
      {!compact && (
        <span className="inline-flex flex-col items-center leading-none shrink-0">
          <span
            className={`font-display text-[19px] font-extrabold tracking-[0.16em] uppercase ${
              isLightText ? 'text-[#F7F5EF]' : 'text-[#181A17]'
            }`}
          >
            Aeterna
          </span>
          <span className="inline-flex items-center gap-1.5 mt-1 w-full justify-center">
            <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#D9A31E]" />
            <span
              className={`text-[9px] font-bold tracking-[0.26em] uppercase ${
                isLightText ? 'text-[#F7F5EF]/85' : 'text-[#181A17]/80'
              }`}
            >
              Tech Labs
            </span>
            <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#D9A31E]" />
          </span>
        </span>
      )}
    </span>
  );
}
