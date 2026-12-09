import React from 'react';
import { MeetingRequestStatus } from '../../types/crm';

interface MeetingStatusBadgeProps {
  status: MeetingRequestStatus;
}

const STATUS_STYLE_MAP: Record<
  MeetingRequestStatus,
  { badgeClass: string; dotClass: string }
> = {
  Pending: {
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  Approved: {
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  Rejected: {
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    dotClass: 'bg-red-500',
  },
  'Reschedule Suggested': {
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    dotClass: 'bg-sky-500',
  },
  Completed: {
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    dotClass: 'bg-slate-400',
  },
};

export const MeetingStatusBadge: React.FC<MeetingStatusBadgeProps> = ({ status }) => {
  const styles = STATUS_STYLE_MAP[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-medium whitespace-nowrap ${styles.badgeClass}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${styles.dotClass}`} />
      <span>{status}</span>
    </span>
  );
};
