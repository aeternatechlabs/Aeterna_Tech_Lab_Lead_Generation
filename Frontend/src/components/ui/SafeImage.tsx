import { useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  containerClassName?: string;
  loading?: 'eager' | 'lazy';
  fallbackLabel?: string;
}

export function SafeImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
  containerClassName = '',
  loading = 'lazy',
  fallbackLabel,
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-3 p-6 text-center bg-gradient-to-br from-[#E5ECD9] via-[#F7F5EF] to-[#FDECE9] text-[#181A17] border border-[#D8D2C2] ${containerClassName}`}
        role="img"
        aria-label={alt}
      >
        <div className="w-11 h-11 rounded-xl bg-[#9CAF88] text-[#181A17] flex items-center justify-center">
          <ImageIcon className="w-5 h-5" aria-hidden="true" />
        </div>
        <p className="text-xs font-medium text-[#52584D] max-w-[24ch]">
          {fallbackLabel || alt}
        </p>
      </div>
    );
  }

  return (
    <div className={`overflow-hidden ${containerClassName}`}>
      <img
        src={src}
        alt={alt}
        loading={loading}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={className}
      />
    </div>
  );
}
