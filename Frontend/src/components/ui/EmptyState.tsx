import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6 border border-[#D8D2C2] rounded-2xl bg-[#FCFBF8]">
      <div className="w-11 h-11 rounded-xl bg-[#E5ECD9] text-[#39462D] border border-[#9CAF88]/50 flex items-center justify-center mb-3.5">
        <Icon className="w-5 h-5" aria-hidden="true" />
      </div>
      <h3 className="text-base font-bold text-[#181A17]">{title}</h3>
      <p className="text-sm text-[#52584D] max-w-sm mt-1 leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 px-4 py-2 text-sm font-semibold text-[#F7F5EF] bg-[#E8412C] rounded-lg hover:bg-[#C4301D] transition-colors whitespace-nowrap shrink-0"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
