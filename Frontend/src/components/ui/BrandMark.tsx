export function BrandMark({
  compact = false,
  tone = 'dark',
}: {
  compact?: boolean;
  tone?: 'dark' | 'light';
}) {
  // tone="dark" is placed on light backgrounds (#F7F5EF, #9CAF88) -> dark charcoal text
  // tone="light" is placed on dark backgrounds (#181A17, #39462D) -> warm ivory text
  const isLightText = tone === 'light';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        width="30"
        height="30"
        viewBox="0 0 30 30"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1"
          y="1"
          width="28"
          height="28"
          rx="8"
          fill={isLightText ? '#9CAF88' : '#181A17'}
        />
        <path
          d="M9.2 21.5L15 8.5L20.8 21.5"
          stroke={isLightText ? '#181A17' : '#F7F5EF'}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M11.3 17H18.7"
          stroke={isLightText ? '#181A17' : '#9CAF88'}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="22.5" cy="7.5" r="2.7" fill="#E8412C" />
      </svg>
      {!compact && (
        <span
          className={`font-display text-[17px] font-bold tracking-tight whitespace-nowrap shrink-0 ${
            isLightText ? 'text-[#F7F5EF]' : 'text-[#181A17]'
          }`}
        >
          Aeterna Tech Labs
        </span>
      )}
    </span>
  );
}
