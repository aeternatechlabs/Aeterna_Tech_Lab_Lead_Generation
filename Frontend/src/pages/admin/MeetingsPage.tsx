import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building,
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  Globe,
  Info,
  Mail,
  MessageSquare,
  Phone,
  Search,
  Sparkles,
  User,
  UserCheck,
  Video,
  XCircle,
} from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { MeetingRequest } from '../../types/crm';
import { STANDARD_TIME_SLOTS } from '../../components/booking/bookingTypes';
import { MeetingStatusBadge } from '../../components/ui/MeetingStatusBadge';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { useToast } from '../../components/ui/ToastContext';

type MeetingsTab = 'pending' | 'upcoming' | 'completed' | 'rejected';

export function MeetingsPage() {
  const {
    meetingRequests,
    approveMeetingRequest,
    rejectMeetingRequest,
    suggestMeetingRequestTime,
    completeMeetingRequest,
    calcomConnected,
    syncCalcomNow,
  } = useCrm();
  const { addToast } = useToast();
  const [syncingCalcom, setSyncingCalcom] = useState(false);
  const autoSyncedRef = useRef(false);

  useEffect(() => {
    if (!calcomConnected || autoSyncedRef.current) return;
    autoSyncedRef.current = true;
    void syncCalcomNow();
  }, [calcomConnected, syncCalcomNow]);

  const [activeTab, setActiveTab] = useState<MeetingsTab>('pending');
  const [searchQuery, setSearchQuery] = useState('');

  // Active modals
  const [detailTarget, setDetailTarget] = useState<MeetingRequest | null>(null);
  const [approveTarget, setApproveTarget] = useState<MeetingRequest | null>(null);
  const [rejectTarget, setRejectTarget] = useState<MeetingRequest | null>(null);
  const [suggestTarget, setSuggestTarget] = useState<MeetingRequest | null>(null);
  const [completeTarget, setCompleteTarget] = useState<MeetingRequest | null>(null);

  // Approve dialog editable confirmed slot
  const [confirmDate, setConfirmDate] = useState('');
  const [confirmTime, setConfirmTime] = useState('');

  // Reject modal form state
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  // Suggest Another Time modal form state
  const [altDate, setAltDate] = useState('');
  const [altTime, setAltTime] = useState('');
  const [altMessage, setAltMessage] = useState('');
  const [suggestError, setSuggestError] = useState<string | null>(null);

  // Tab buckets
  const pendingRequests = useMemo(
    () =>
      meetingRequests.filter(
        (r) => r.status === 'Pending' || r.status === 'Reschedule Suggested'
      ),
    [meetingRequests]
  );

  const upcomingMeetings = useMemo(
    () => meetingRequests.filter((r) => r.status === 'Approved'),
    [meetingRequests]
  );

  const completedMeetings = useMemo(
    () => meetingRequests.filter((r) => r.status === 'Completed'),
    [meetingRequests]
  );

  const rejectedRequests = useMemo(
    () => meetingRequests.filter((r) => r.status === 'Rejected'),
    [meetingRequests]
  );

  const currentTabItems = useMemo(() => {
    const bucket =
      activeTab === 'pending'
        ? pendingRequests
        : activeTab === 'upcoming'
        ? upcomingMeetings
        : activeTab === 'completed'
        ? completedMeetings
        : rejectedRequests;

    const q = searchQuery.trim().toLowerCase();
    if (!q) return bucket;

    return bucket.filter(
      (item) =>
        item.id.toLowerCase().includes(q) ||
        item.visitorName.toLowerCase().includes(q) ||
        item.companyName.toLowerCase().includes(q) ||
        item.purpose.toLowerCase().includes(q) ||
        item.assignedSpecialist.toLowerCase().includes(q)
    );
  }, [
    activeTab,
    pendingRequests,
    upcomingMeetings,
    completedMeetings,
    rejectedRequests,
    searchQuery,
  ]);

  // Open handlers
  const openApproveModal = (req: MeetingRequest) => {
    setApproveTarget(req);
    setConfirmDate(req.suggestedDate || req.preferredDate);
    setConfirmTime(req.suggestedTime || req.preferredTime);
  };

  const openRejectModal = (req: MeetingRequest) => {
    setRejectTarget(req);
    setRejectReason('');
    setRejectError(null);
  };

  const openSuggestModal = (req: MeetingRequest) => {
    setSuggestTarget(req);
    setAltDate(req.suggestedDate || req.preferredDate);
    setAltTime(req.suggestedTime || req.preferredTime);
    setAltMessage(req.suggestedMessage || '');
    setSuggestError(null);
  };

  // Action submitters
  const handleConfirmApprove = (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveTarget) return;
    approveMeetingRequest(approveTarget.id, confirmDate, confirmTime);
    addToast({
      title: 'Meeting Request Approved',
      description: `${approveTarget.visitorName} (${approveTarget.id}) moved to Upcoming Meetings. Google Calendar integration will be connected later.`,
      variant: 'success',
    });
    if (detailTarget?.id === approveTarget.id) {
      setDetailTarget(null);
    }
    setApproveTarget(null);
  };

  const handleConfirmReject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      setRejectError('Please provide a reason for rejecting this request.');
      return;
    }
    rejectMeetingRequest(rejectTarget.id, rejectReason.trim());
    addToast({
      title: 'Meeting Request Rejected',
      description: `${rejectTarget.id} moved to Rejected Requests.`,
      variant: 'info',
    });
    if (detailTarget?.id === rejectTarget.id) {
      setDetailTarget(null);
    }
    setRejectTarget(null);
  };

  const handleConfirmSuggest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!suggestTarget) return;
    if (!altDate || !altTime) {
      setSuggestError('Please select both an alternative date and time.');
      return;
    }
    suggestMeetingRequestTime(
      suggestTarget.id,
      altDate,
      altTime,
      altMessage.trim() || undefined
    );
    addToast({
      title: 'Alternative Time Suggested',
      description: `Updated ${suggestTarget.id} with suggested slot (${altDate} at ${altTime}).`,
      variant: 'info',
    });
    if (detailTarget?.id === suggestTarget.id) {
      setDetailTarget(null);
    }
    setSuggestTarget(null);
  };

  const handleConfirmComplete = () => {
    if (!completeTarget) return;
    completeMeetingRequest(completeTarget.id);
    addToast({
      title: 'Meeting Marked Completed',
      description: `${completeTarget.id} with ${completeTarget.visitorName} moved to Completed Meetings.`,
      variant: 'success',
    });
    if (detailTarget?.id === completeTarget.id) {
      setDetailTarget(null);
    }
    setCompleteTarget(null);
  };

  const tabs: Array<{ key: MeetingsTab; label: string; count: number }> = [
    { key: 'pending', label: 'Pending', count: pendingRequests.length },
    { key: 'upcoming', label: 'Upcoming', count: upcomingMeetings.length },
    { key: 'completed', label: 'Completed', count: completedMeetings.length },
    { key: 'rejected', label: 'Rejected', count: rejectedRequests.length },
  ];

  const inputClass =
    'w-full min-h-[40px] px-3.5 py-2 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2] text-sm text-[#181A17] focus:outline-none focus:border-[#E8412C]';

  const handleSyncCalcom = async () => {
    setSyncingCalcom(true);
    const result = await syncCalcomNow();
    setSyncingCalcom(false);
    if (!result) {
      addToast({
        title: 'Cal.com Sync Unavailable',
        description: 'Check CAL.COM_API_KEY configuration in the backend.',
        variant: 'info',
      });
      return;
    }
    addToast({
      title: 'Cal.com Synced',
      description: `Imported ${result.imported}, updated ${result.updated}, pushed ${result.pushed} bookings.`,
      variant: 'success',
    });
  };

  const getJoinUrl = (req: MeetingRequest): string | null => {
    if (req.calcomMeetingUrl && req.calcomMeetingUrl.startsWith('http')) {
      return req.calcomMeetingUrl;
    }
    if (req.calcomBookingUid) {
      return `https://app.cal.com/booking/${req.calcomBookingUid}`;
    }
    return null;
  };

  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#181A17]">Meetings</h2>
          <p className="text-sm text-[#52584D] mt-1">
            Approve, reschedule, or complete incoming consultation requests.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
              calcomConnected
                ? 'bg-[#EAF3EE] text-[#1F5C3F] border-[#B6D9C5]'
                : 'bg-[#F7F5EF] text-[#52584D] border-[#D8D2C2]'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                calcomConnected ? 'bg-[#1F5C3F]' : 'bg-[#8A8F85]'
              }`}
            />
            {calcomConnected ? 'Cal.com Connected' : 'Cal.com Not Connected'}
          </span>
          <button
            type="button"
            onClick={handleSyncCalcom}
            disabled={syncingCalcom || !calcomConnected}
            className="min-h-[40px] px-3.5 py-2 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] text-xs font-semibold text-[#181A17] hover:bg-[#F7F5EF] disabled:opacity-50"
          >
            {syncingCalcom ? 'Syncing...' : 'Sync Cal.com'}
          </button>
        </div>
      </div>

      {/* Tabs + Search Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Meeting status tabs"
          className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#EBE6D8] w-fit"
        >
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-medium transition-colors ${
                activeTab === tab.key
                  ? 'bg-[#FCFBF8] text-[#181A17] font-semibold'
                  : 'text-[#52584D] hover:text-[#181A17]'
              }`}
            >
              <span>{tab.label}</span>
              <span className="px-1.5 py-0.5 rounded bg-[#F7F5EF] text-xs font-mono text-[#52584D] tabular-nums">
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-[#52584D] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, company, or ID..."
            className="w-full min-h-[40px] pl-9 pr-3.5 py-2 rounded-lg bg-[#FCFBF8] border border-[#D8D2C2] text-sm text-[#181A17] placeholder:text-[#52584D]/70 focus:outline-none focus:border-[#E8412C]"
          />
        </div>
      </div>

      {/* Content Area */}
      {currentTabItems.length === 0 ? (
        <div className="rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2]">
          {activeTab === 'pending' && (
            <EmptyState
              icon={Clock}
              title="No pending meeting requests"
              description={
                searchQuery
                  ? 'No pending requests match your current search filter.'
                  : 'All incoming public consultation requests have been reviewed.'
              }
              actionLabel={searchQuery ? 'Clear Search' : undefined}
              onAction={searchQuery ? () => setSearchQuery('') : undefined}
            />
          )}
          {activeTab === 'upcoming' && (
            <EmptyState
              icon={CalendarIcon}
              title="No upcoming approved meetings"
              description={
                searchQuery
                  ? 'No upcoming meetings match your current search filter.'
                  : 'Approve a consultation request from Pending Requests to schedule it here.'
              }
              actionLabel={searchQuery ? 'Clear Search' : 'View Pending Requests'}
              onAction={
                searchQuery
                  ? () => setSearchQuery('')
                  : () => setActiveTab('pending')
              }
            />
          )}
          {activeTab === 'completed' && (
            <EmptyState
              icon={CheckCircle2}
              title="No completed meetings yet"
              description={
                searchQuery
                  ? 'No completed meetings match your current search filter.'
                  : 'Completed consultation records will appear here after sessions conclude.'
              }
              actionLabel={searchQuery ? 'Clear Search' : undefined}
              onAction={searchQuery ? () => setSearchQuery('') : undefined}
            />
          )}
          {activeTab === 'rejected' && (
            <EmptyState
              icon={XCircle}
              title="No rejected requests"
              description={
                searchQuery
                  ? 'No rejected requests match your current search filter.'
                  : 'Declined meeting requests and their reasons are logged here for audit.'
              }
              actionLabel={searchQuery ? 'Clear Search' : undefined}
              onAction={searchQuery ? () => setSearchQuery('') : undefined}
            />
          )}
        </div>
      ) : (
        <div className="rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2] overflow-hidden">
          <div className="overflow-x-auto">
            {activeTab === 'pending' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#D8D2C2] bg-[#F7F5EF] text-[11px] font-mono uppercase text-[#52584D]">
                    <th className="py-3 px-4">Request ID</th>
                    <th className="py-3 px-4">Visitor Name</th>
                    <th className="py-3 px-4">Company</th>
                    <th className="py-3 px-4">Meeting Purpose</th>
                    <th className="py-3 px-4">Preferred Date</th>
                    <th className="py-3 px-4">Preferred Time</th>
                    <th className="py-3 px-4">Assigned Specialist</th>
                    <th className="py-3 px-4">Submitted Date</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8D2C2] text-xs">
                  {currentTabItems.map((req) => (
                    <tr
                      key={req.id}
                      onClick={() => setDetailTarget(req)}
                      className="hover:bg-[#F7F5EF]/70 cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-4 font-mono font-bold text-[#181A17] whitespace-nowrap">
                        {req.id}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#181A17]">{req.visitorName}</p>
                        <p className="text-[11px] text-[#52584D]">{req.visitorEmail}</p>
                      </td>
                      <td className="py-3.5 px-4 text-[#52584D]">
                        {req.companyName || 'Independent'}
                      </td>
                      <td className="py-3.5 px-4 font-medium text-[#181A17]">{req.purpose}</td>
                      <td className="py-3.5 px-4 font-mono text-[#181A17] whitespace-nowrap">
                        {req.preferredDate}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[#E8412C] font-semibold whitespace-nowrap">
                        {req.preferredTime}
                      </td>
                      <td className="py-3.5 px-4 text-[#181A17] whitespace-nowrap">
                        {req.assignedSpecialist}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[#52584D] whitespace-nowrap">
                        {req.submittedDate}
                      </td>
                      <td className="py-3.5 px-4">
                        <MeetingStatusBadge status={req.status} />
                      </td>
                      <td
                        className="py-3.5 px-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailTarget(req)}
                            title="View Details"
                            className="p-1.5 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] hover:bg-[#EBE6D8] transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openApproveModal(req)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100 font-semibold transition-colors whitespace-nowrap"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => openSuggestModal(req)}
                            className="px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 hover:bg-sky-100 font-semibold transition-colors whitespace-nowrap"
                          >
                            Suggest Time
                          </button>
                          <button
                            type="button"
                            onClick={() => openRejectModal(req)}
                            className="px-2.5 py-1 rounded-lg bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 font-semibold transition-colors whitespace-nowrap"
                          >
                            Reject
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === 'upcoming' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#D8D2C2] bg-[#F7F5EF] text-[11px] font-mono uppercase text-[#52584D]">
                    <th className="py-3 px-4">Meeting ID</th>
                    <th className="py-3 px-4">Visitor Name</th>
                    <th className="py-3 px-4">Purpose</th>
                    <th className="py-3 px-4">Confirmed Date</th>
                    <th className="py-3 px-4">Confirmed Time</th>
                    <th className="py-3 px-4">Assigned Specialist</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8D2C2] text-xs">
                  {currentTabItems.map((req) => (
                    <tr
                      key={req.id}
                      onClick={() => setDetailTarget(req)}
                      className="hover:bg-[#F7F5EF]/70 cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-4 font-mono font-bold text-[#181A17] whitespace-nowrap">
                        {req.id}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#181A17]">{req.visitorName}</p>
                        <p className="text-[11px] text-[#52584D]">
                          {req.companyName || 'Independent'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-[#181A17]">{req.purpose}</td>
                      <td className="py-3.5 px-4 font-mono text-[#181A17] whitespace-nowrap">
                        {req.confirmedDate || req.preferredDate}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[#E8412C] font-semibold whitespace-nowrap">
                        {req.confirmedTime || req.preferredTime}
                      </td>
                      <td className="py-3.5 px-4 text-[#181A17] whitespace-nowrap">
                        {req.assignedSpecialist}
                      </td>
                      <td className="py-3.5 px-4">
                        <MeetingStatusBadge status={req.status} />
                      </td>
                      <td
                        className="py-3.5 px-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {(() => {
                            const joinUrl = getJoinUrl(req);
                            return (
                              <a
                                href={joinUrl || 'https://meet.google.com/new'}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={
                                  joinUrl
                                    ? 'Join scheduled meeting'
                                    : 'Start Google Meet (no Cal.com link attached yet)'
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D] font-semibold transition-colors whitespace-nowrap"
                              >
                                <Video className="w-3.5 h-3.5" />
                                <span>Join</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            );
                          })()}
                          <button
                            type="button"
                            onClick={() => setDetailTarget(req)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] hover:bg-[#EBE6D8] font-semibold transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View Details</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setCompleteTarget(req)}
                            className="px-2.5 py-1 rounded-lg bg-[#E5ECD9] border border-[#7E9468]/40 text-[#39462D] hover:bg-[#9CAF88]/40 font-semibold transition-colors whitespace-nowrap"
                          >
                            Mark Completed
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === 'completed' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#D8D2C2] bg-[#F7F5EF] text-[11px] font-mono uppercase text-[#52584D]">
                    <th className="py-3 px-4">Meeting ID</th>
                    <th className="py-3 px-4">Visitor Name</th>
                    <th className="py-3 px-4">Company</th>
                    <th className="py-3 px-4">Purpose</th>
                    <th className="py-3 px-4">Session Date</th>
                    <th className="py-3 px-4">Session Time</th>
                    <th className="py-3 px-4">Assigned Specialist</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8D2C2] text-xs">
                  {currentTabItems.map((req) => (
                    <tr
                      key={req.id}
                      onClick={() => setDetailTarget(req)}
                      className="hover:bg-[#F7F5EF]/70 cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-4 font-mono font-bold text-[#181A17] whitespace-nowrap">
                        {req.id}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-[#181A17]">
                        {req.visitorName}
                      </td>
                      <td className="py-3.5 px-4 text-[#52584D]">
                        {req.companyName || 'Independent'}
                      </td>
                      <td className="py-3.5 px-4 text-[#181A17]">{req.purpose}</td>
                      <td className="py-3.5 px-4 font-mono text-[#52584D] whitespace-nowrap">
                        {req.confirmedDate || req.preferredDate}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[#52584D] whitespace-nowrap">
                        {req.confirmedTime || req.preferredTime}
                      </td>
                      <td className="py-3.5 px-4 text-[#181A17] whitespace-nowrap">
                        {req.assignedSpecialist}
                      </td>
                      <td className="py-3.5 px-4">
                        <MeetingStatusBadge status={req.status} />
                      </td>
                      <td
                        className="py-3.5 px-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setDetailTarget(req)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] hover:bg-[#EBE6D8] font-semibold transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View Details</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === 'rejected' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#D8D2C2] bg-[#F7F5EF] text-[11px] font-mono uppercase text-[#52584D]">
                    <th className="py-3 px-4">Request ID</th>
                    <th className="py-3 px-4">Visitor Name</th>
                    <th className="py-3 px-4">Company</th>
                    <th className="py-3 px-4">Purpose</th>
                    <th className="py-3 px-4">Requested Date</th>
                    <th className="py-3 px-4">Rejection Reason</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8D2C2] text-xs">
                  {currentTabItems.map((req) => (
                    <tr
                      key={req.id}
                      onClick={() => setDetailTarget(req)}
                      className="hover:bg-[#F7F5EF]/70 cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-4 font-mono font-bold text-[#181A17] whitespace-nowrap">
                        {req.id}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-[#181A17]">
                        {req.visitorName}
                      </td>
                      <td className="py-3.5 px-4 text-[#52584D]">
                        {req.companyName || 'Independent'}
                      </td>
                      <td className="py-3.5 px-4 text-[#181A17]">{req.purpose}</td>
                      <td className="py-3.5 px-4 font-mono text-[#52584D] whitespace-nowrap">
                        {req.preferredDate} · {req.preferredTime}
                      </td>
                      <td className="py-3.5 px-4 text-[#52584D] max-w-xs truncate">
                        {req.rejectionReason || 'Declined by admin'}
                      </td>
                      <td className="py-3.5 px-4">
                        <MeetingStatusBadge status={req.status} />
                      </td>
                      <td
                        className="py-3.5 px-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setDetailTarget(req)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] hover:bg-[#EBE6D8] font-semibold transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View Details</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Request Details Modal */}
      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget ? `Meeting Request · ${detailTarget.id}` : 'Request Details'}
        subtitle={
          detailTarget
            ? `Submitted on ${detailTarget.submittedDate} · ${detailTarget.purpose}`
            : undefined
        }
        maxWidthClass="max-w-2xl"
      >
        {detailTarget && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#D8D2C2]">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#9CAF88]" />
                <span className="text-xs font-semibold text-[#181A17]">
                  Specialist: {detailTarget.assignedSpecialist}
                </span>
              </div>
              <MeetingStatusBadge status={detailTarget.status} />
            </div>

            {/* Visitor & Contact Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] flex items-center gap-2.5">
                <User className="w-4 h-4 text-[#52584D] shrink-0" />
                <div>
                  <span className="text-[10px] font-mono uppercase text-[#52584D] block">
                    Visitor Name
                  </span>
                  <span className="font-bold text-[#181A17]">{detailTarget.visitorName}</span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] flex items-center gap-2.5">
                <Building className="w-4 h-4 text-[#52584D] shrink-0" />
                <div>
                  <span className="text-[10px] font-mono uppercase text-[#52584D] block">
                    Company
                  </span>
                  <span className="font-bold text-[#181A17]">
                    {detailTarget.companyName || 'Independent / Not specified'}
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-[#52584D] shrink-0" />
                <div className="min-w-0">
                  <span className="text-[10px] font-mono uppercase text-[#52584D] block">
                    Email
                  </span>
                  <span className="font-semibold text-[#181A17] truncate block">
                    {detailTarget.visitorEmail}
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-[#52584D] shrink-0" />
                <div>
                  <span className="text-[10px] font-mono uppercase text-[#52584D] block">
                    Phone
                  </span>
                  <span className="font-semibold text-[#181A17]">{detailTarget.visitorPhone}</span>
                </div>
              </div>
            </div>

            {/* Schedule & Session Parameters */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#F7F5EF] border border-[#D8D2C2]">
                <span className="text-[10px] font-mono uppercase text-[#52584D] block">
                  Preferred Date &amp; Time
                </span>
                <p className="font-mono font-bold text-[#181A17] mt-0.5">
                  {detailTarget.preferredDate}
                </p>
                <p className="font-mono font-semibold text-[#E8412C]">
                  {detailTarget.preferredTime}
                </p>
              </div>

              <div className="p-3 rounded-xl bg-[#F7F5EF] border border-[#D8D2C2]">
                <span className="text-[10px] font-mono uppercase text-[#52584D] block">
                  Duration
                </span>
                <p className="font-bold text-[#181A17] mt-0.5">
                  {detailTarget.durationMinutes} minutes
                </p>
                <p className="text-[11px] text-[#52584D]">{detailTarget.purpose}</p>
              </div>

              <div className="p-3 rounded-xl bg-[#F7F5EF] border border-[#D8D2C2]">
                <span className="text-[10px] font-mono uppercase text-[#52584D] flex items-center gap-1">
                  <Globe className="w-3 h-3" />
                  <span>Timezone</span>
                </span>
                <p className="font-mono text-[#181A17] mt-0.5">{detailTarget.timezone}</p>
              </div>
            </div>

            {/* Visitor Notes */}
            {detailTarget.notes && (
              <div className="p-3.5 rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] space-y-1 text-xs">
                <span className="text-[10px] font-mono uppercase font-bold text-[#52584D] flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Visitor Notes</span>
                </span>
                <p className="text-[#181A17] leading-relaxed">{detailTarget.notes}</p>
              </div>
            )}

            {/* Status-Specific Blocks */}
            {detailTarget.status === 'Reschedule Suggested' && detailTarget.suggestedDate && (
              <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 space-y-1 text-xs text-sky-900">
                <div className="flex items-center gap-1.5 font-bold">
                  <Sparkles className="w-4 h-4 text-sky-600" />
                  <span>Suggested Alternative Time</span>
                </div>
                <p className="font-mono font-semibold">
                  {detailTarget.suggestedDate} at {detailTarget.suggestedTime}
                </p>
                {detailTarget.suggestedMessage && (
                  <p className="text-sky-800 pt-1">{detailTarget.suggestedMessage}</p>
                )}
              </div>
            )}

            {(detailTarget.status === 'Approved' || detailTarget.status === 'Completed') && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1 text-xs text-emerald-900">
                <div className="flex items-center gap-1.5 font-bold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Confirmed Schedule</span>
                </div>
                <p className="font-mono font-semibold">
                  {detailTarget.confirmedDate || detailTarget.preferredDate} at{' '}
                  {detailTarget.confirmedTime || detailTarget.preferredTime}
                </p>
                <p className="text-[11px] text-emerald-800 pt-0.5">
                  Google Calendar integration will be connected later to generate live calendar
                  events and meeting links.
                </p>
              </div>
            )}

            {detailTarget.status === 'Rejected' && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 space-y-1 text-xs text-red-900">
                <div className="flex items-center gap-1.5 font-bold">
                  <XCircle className="w-4 h-4 text-red-600" />
                  <span>Rejection Reason</span>
                </div>
                <p>{detailTarget.rejectionReason || 'No reason specified.'}</p>
              </div>
            )}

            {/* Modal Footer Actions */}
            <div className="pt-3 border-t border-[#D8D2C2] flex flex-wrap items-center justify-end gap-2">
              {(detailTarget.status === 'Pending' ||
                detailTarget.status === 'Reschedule Suggested') && (
                <>
                  <button
                    type="button"
                    onClick={() => openRejectModal(detailTarget)}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 transition-colors"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => openSuggestModal(detailTarget)}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-sky-50 border border-sky-200 text-sky-700 hover:bg-sky-100 transition-colors"
                  >
                    Suggest Another Time
                  </button>
                  <button
                    type="button"
                    onClick={() => openApproveModal(detailTarget)}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D] transition-colors"
                  >
                    Approve Request
                  </button>
                </>
              )}

              {detailTarget.status === 'Approved' && (
                <>
                  {getJoinUrl(detailTarget) && (
                    <a
                      href={getJoinUrl(detailTarget)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D] transition-colors"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>Join Meeting</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setCompleteTarget(detailTarget)}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-[#181A17] text-[#F7F5EF] hover:bg-[#E8412C] transition-colors"
                  >
                    Mark Completed
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#EBE6D8] text-[#181A17] hover:bg-[#D8D2C2] transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Approve Confirmation Dialog / Modal */}
      <Modal
        open={Boolean(approveTarget)}
        onClose={() => setApproveTarget(null)}
        title="Approve Meeting Request"
        subtitle={
          approveTarget
            ? `Review confirmed schedule for ${approveTarget.visitorName} (${approveTarget.id})`
            : undefined
        }
      >
        {approveTarget && (
          <form onSubmit={handleConfirmApprove} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-xs space-y-1">
              <p className="font-semibold text-[#181A17]">
                {approveTarget.purpose} · {approveTarget.durationMinutes} mins
              </p>
              <p className="text-[#52584D]">
                Requested Slot: {approveTarget.preferredDate} at {approveTarget.preferredTime} ·
                Specialist: {approveTarget.assignedSpecialist}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#181A17] mb-1">
                  Confirmed Date
                </label>
                <input
                  type="date"
                  required
                  value={confirmDate}
                  onChange={(e) => setConfirmDate(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#181A17] mb-1">
                  Confirmed Time (IST)
                </label>
                <select
                  value={confirmTime}
                  onChange={(e) => setConfirmTime(e.target.value)}
                  className={inputClass}
                >
                  {STANDARD_TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot} IST
                    </option>
                  ))}
                  {!STANDARD_TIME_SLOTS.includes(confirmTime) && confirmTime && (
                    <option value={confirmTime}>{confirmTime} IST</option>
                  )}
                </select>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#E5ECD9] border border-[#7E9468]/40 flex items-start gap-2 text-xs text-[#39462D]">
              <Info className="w-4 h-4 text-[#6D805B] shrink-0 mt-0.5" />
              <span>
                Approving updates the status to <strong>Approved</strong> and moves this session to{' '}
                <strong>Upcoming Meetings</strong>. Google Calendar integration will be connected
                later.
              </span>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setApproveTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#EBE6D8] text-[#181A17] hover:bg-[#D8D2C2] transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl text-xs font-bold bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D] transition-colors"
              >
                Confirm Approval
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Reject Request Modal */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject Meeting Request"
        subtitle={
          rejectTarget
            ? `Provide a reason for declining ${rejectTarget.visitorName} (${rejectTarget.id})`
            : undefined
        }
      >
        {rejectTarget && (
          <form onSubmit={handleConfirmReject} className="space-y-4">
            <div className="p-3 rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-xs text-[#52584D]">
              Requested: <strong className="text-[#181A17]">{rejectTarget.purpose}</strong> on{' '}
              <span className="font-mono">{rejectTarget.preferredDate}</span> at{' '}
              <span className="font-mono">{rejectTarget.preferredTime}</span>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Rejection Reason <span className="text-[#E8412C]">*</span>
              </label>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => {
                  setRejectReason(e.target.value);
                  if (rejectError) setRejectError(null);
                }}
                placeholder="e.g., Outside service scope, incomplete requirements, or specialist unavailable during requested period..."
                className={inputClass}
              />
              {rejectError && (
                <p className="text-[11px] font-medium text-[#E8412C] mt-1">{rejectError}</p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#EBE6D8] text-[#181A17] hover:bg-[#D8D2C2] transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl text-xs font-bold bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D] transition-colors"
              >
                Reject Request
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Suggest Another Time Modal */}
      <Modal
        open={Boolean(suggestTarget)}
        onClose={() => setSuggestTarget(null)}
        title="Suggest Another Time"
        subtitle={
          suggestTarget
            ? `Propose an alternative slot for ${suggestTarget.visitorName} (${suggestTarget.id})`
            : undefined
        }
      >
        {suggestTarget && (
          <form onSubmit={handleConfirmSuggest} className="space-y-4">
            <div className="p-3 rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-xs text-[#52584D]">
              Original Preferred Slot:{' '}
              <strong className="font-mono text-[#181A17]">
                {suggestTarget.preferredDate} · {suggestTarget.preferredTime}
              </strong>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#181A17] mb-1">
                  Alternative Date <span className="text-[#E8412C]">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={altDate}
                  onChange={(e) => {
                    setAltDate(e.target.value);
                    if (suggestError) setSuggestError(null);
                  }}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#181A17] mb-1">
                  Alternative Time (IST) <span className="text-[#E8412C]">*</span>
                </label>
                <select
                  value={altTime}
                  onChange={(e) => {
                    setAltTime(e.target.value);
                    if (suggestError) setSuggestError(null);
                  }}
                  className={inputClass}
                >
                  {STANDARD_TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot} IST
                    </option>
                  ))}
                  {!STANDARD_TIME_SLOTS.includes(altTime) && altTime && (
                    <option value={altTime}>{altTime} IST</option>
                  )}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Message to Visitor (optional)
              </label>
              <textarea
                rows={3}
                value={altMessage}
                onChange={(e) => setAltMessage(e.target.value)}
                placeholder="Let the visitor know why another time works better for the assigned specialist..."
                className={inputClass}
              />
            </div>

            {suggestError && (
              <p className="text-[11px] font-medium text-[#E8412C]">{suggestError}</p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSuggestTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#EBE6D8] text-[#181A17] hover:bg-[#D8D2C2] transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl text-xs font-bold bg-[#181A17] text-[#F7F5EF] hover:bg-[#E8412C] transition-colors"
              >
                Save Suggested Time
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Mark Completed Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(completeTarget)}
        onClose={() => setCompleteTarget(null)}
        onConfirm={handleConfirmComplete}
        title="Mark Meeting as Completed?"
        description={
          completeTarget
            ? `Move "${completeTarget.purpose}" with ${completeTarget.visitorName} (${completeTarget.id}) to Completed Meetings?`
            : ''
        }
        confirmLabel="Mark Completed"
      />
    </div>
  );
}
