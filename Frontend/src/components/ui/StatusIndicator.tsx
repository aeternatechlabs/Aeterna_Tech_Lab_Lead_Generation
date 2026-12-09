import {
  AlertCircle,
  CheckCircle2,
  Clock,
  MinusCircle,
  XCircle,
} from 'lucide-react';

interface StatusIndicatorProps {
  status: string;
}

export function StatusIndicator({ status }: StatusIndicatorProps) {
  const normalized = status.toLowerCase();

  if (
    normalized.includes('verified') ||
    normalized === 'connected' ||
    normalized === 'completed' ||
    normalized === 'synced' ||
    normalized === 'delivered' ||
    normalized === 'received' ||
    normalized === 'active' ||
    normalized === 'approved'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2E3C22] whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 text-[#5D7447] shrink-0" aria-hidden="true" />
        <span>{status}</span>
      </span>
    );
  }

  if (
    normalized.includes('pending') ||
    normalized.includes('manual') ||
    normalized.includes('upcoming') ||
    normalized.includes('scheduled') ||
    normalized.includes('follow-up') ||
    normalized === 'in review' ||
    normalized === 'new'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B9301E] whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 text-[#E8412C] shrink-0" aria-hidden="true" />
        <span>{status}</span>
      </span>
    );
  }

  if (
    normalized === 'failed' ||
    normalized === 'cancelled' ||
    normalized === 'missed' ||
    normalized === 'revoked' ||
    normalized === 'error'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C4301D] whitespace-nowrap">
        <XCircle className="w-3.5 h-3.5 text-[#E8412C] shrink-0" aria-hidden="true" />
        <span>{status}</span>
      </span>
    );
  }

  if (
    normalized === 'unverified' ||
    normalized === 'not connected' ||
    normalized === 'sample record'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52584D] whitespace-nowrap">
        <AlertCircle className="w-3.5 h-3.5 text-[#7E9468] shrink-0" aria-hidden="true" />
        <span>{status}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52584D] whitespace-nowrap">
      <MinusCircle className="w-3.5 h-3.5 text-[#9CAF88] shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}
