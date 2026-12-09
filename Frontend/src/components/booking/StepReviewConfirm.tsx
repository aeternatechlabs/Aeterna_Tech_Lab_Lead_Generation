import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building,
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
  Globe,
  Info,
  Loader2,
  Mail,
  MessageSquare,
  Phone,
  ShieldCheck,
  User,
  UserCheck,
} from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { useToast } from '../ui/ToastContext';
import { BookingFormData } from './bookingTypes';

interface StepReviewConfirmProps {
  formData: BookingFormData;
  onBack: () => void;
  onSuccess: (meetingId: string) => void;
}

export const StepReviewConfirm: React.FC<StepReviewConfirmProps> = ({
  formData,
  onBack,
  onSuccess,
}) => {
  const { submitMeetingRequest, checkMemberAvailability, meetings } = useCrm();
  const { addToast } = useToast();

  const [submitting, setSubmitting] = useState(false);
  const [conflictError, setConflictError] = useState<string | null>(null);

  const formattedDate = useMemo(() => {
    if (!formData.date) return '';
    const parts = formData.date.split('-');
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return d.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }, [formData.date]);

  const handleSubmitRequest = async () => {
    setConflictError(null);
    setSubmitting(true);

    const availCheck = checkMemberAvailability(
      formData.assignedMember,
      formData.date,
      formData.time
    );

    const alreadyTaken = meetings.some(
      (m) =>
        m.date === formData.date &&
        m.time === formData.time &&
        m.status === 'Upcoming' &&
        m.assignedMember === formData.assignedMember
    );

    if (!availCheck.available || alreadyTaken) {
      setSubmitting(false);
      setConflictError(
        availCheck.reason ||
          `The slot at ${formData.time} on ${formData.date} is already reserved. Please choose another preferred time.`
      );
      addToast({
        title: 'Slot Unavailable',
        description: 'The selected preferred time slot is no longer available.',
        variant: 'error',
      });
      return;
    }

    try {
      const requestId = await submitMeetingRequest({
        visitorName: formData.fullName,
        visitorEmail: formData.email,
        visitorPhone: formData.phone,
        companyName: formData.companyName || '',
        purpose: formData.purpose,
        preferredDate: formData.date,
        preferredTime: formData.time,
        durationMinutes: formData.durationMinutes,
        timezone: formData.timezone,
        assignedSpecialist: formData.assignedMember,
        notes: formData.notes,
      });

      setSubmitting(false);
      addToast({
        title: 'Meeting Request Submitted',
        description: `Request ${requestId} logged for admin review.`,
        variant: 'success',
      });
      onSuccess(requestId);
    } catch (err) {
      setSubmitting(false);
      const message =
        err instanceof Error
          ? err.message
          : 'Could not submit meeting request. Please try again.';
      setConflictError(message);
      addToast({
        title: 'Submission Failed',
        description: message,
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h3 className="font-display text-xl sm:text-2xl font-bold text-[#181A17]">
          Review &amp; Submit Meeting Request
        </h3>
        <p className="text-sm text-[#52584D]">
          Your preferred meeting date and time will be sent to our team for approval. We will
          confirm your meeting after reviewing availability.
        </p>
      </div>

      {/* Summary Review Card */}
      <div className="rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2] overflow-hidden shadow-xs">
        {/* Top Header Strip */}
        <div className="p-4 sm:p-5 bg-[#181A17] text-[#F7F5EF] flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <span className="text-[11px] font-mono uppercase font-bold text-[#9CAF88]">
              Consultation Purpose
            </span>
            <h4 className="font-display font-bold text-lg text-[#F7F5EF]">
              {formData.purpose}
            </h4>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/30 text-xs font-mono text-amber-200">
            <Clock className="w-3.5 h-3.5 text-amber-300" />
            <span>Pending Admin Review</span>
          </span>
        </div>

        {/* Schedule & Host Details Grid */}
        <div className="p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-5 border-b border-[#D8D2C2]">
            <div className="p-3.5 rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] space-y-1">
              <span className="text-[11px] font-mono uppercase font-bold text-[#52584D] flex items-center gap-1.5">
                <CalendarIcon className="w-3.5 h-3.5 text-[#E8412C]" />
                <span>Preferred Date &amp; Time</span>
              </span>
              <p className="text-sm font-bold text-[#181A17]">{formattedDate}</p>
              <p className="text-xs font-mono text-[#E8412C] font-semibold">
                {formData.time} IST · {formData.durationMinutes} mins
              </p>
              <p className="text-[10px] font-mono text-[#52584D] flex items-center gap-1 pt-0.5">
                <Globe className="w-3 h-3 text-[#9CAF88]" />
                <span>{formData.timezone}</span>
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] space-y-1">
              <span className="text-[11px] font-mono uppercase font-bold text-[#52584D] flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-[#9CAF88]" />
                <span>Assigned Specialist</span>
              </span>
              <p className="text-sm font-bold text-[#181A17]">{formData.assignedMember}</p>
              <p className="text-xs text-[#52584D]">Lead Solutions &amp; Technical Architecture</p>
              <p className="text-[10px] font-mono text-amber-700 flex items-center gap-1 pt-0.5">
                <Info className="w-3 h-3 text-amber-600" />
                <span>Subject to team availability review</span>
              </p>
            </div>
          </div>

          {/* Visitor Details Grid */}
          <div className="space-y-2">
            <span className="text-xs font-mono uppercase font-bold text-[#52584D]">
              Attendee Information:
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-[#F7F5EF]">
                <User className="w-4 h-4 text-[#52584D] shrink-0" />
                <div>
                  <span className="text-[10px] text-[#52584D] block">Name</span>
                  <span className="font-semibold text-[#181A17]">{formData.fullName}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-[#F7F5EF]">
                <Mail className="w-4 h-4 text-[#52584D] shrink-0" />
                <div className="min-w-0">
                  <span className="text-[10px] text-[#52584D] block">Email</span>
                  <span className="font-semibold text-[#181A17] truncate block">
                    {formData.email}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-[#F7F5EF]">
                <Phone className="w-4 h-4 text-[#52584D] shrink-0" />
                <div>
                  <span className="text-[10px] text-[#52584D] block">Phone</span>
                  <span className="font-semibold text-[#181A17]">{formData.phone}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-[#F7F5EF]">
                <Building className="w-4 h-4 text-[#52584D] shrink-0" />
                <div>
                  <span className="text-[10px] text-[#52584D] block">Company</span>
                  <span className="font-semibold text-[#181A17]">
                    {formData.companyName || 'Not specified'}
                  </span>
                </div>
              </div>
            </div>

            {formData.notes && (
              <div className="p-3 rounded-lg bg-[#F7F5EF] space-y-0.5 text-xs">
                <span className="text-[10px] font-mono text-[#52584D] flex items-center gap-1">
                  <MessageSquare className="w-3 h-3" />
                  <span>Notes:</span>
                </span>
                <p className="text-[#181A17] italic">{formData.notes}</p>
              </div>
            )}
          </div>
        </div>

        {/* Approval Workflow Note */}
        <div className="p-3.5 bg-amber-50 border-t border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
          <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <span>
            Your meeting will remain unconfirmed until our team reviews and approves your request.
          </span>
        </div>
      </div>

      {/* Conflict Error Banner */}
      {conflictError && (
        <div className="p-4 rounded-xl bg-[#FDECE9] border border-[#E8412C] text-xs text-[#E8412C] flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <span className="font-bold">Slot Unavailable:</span>
            <p>{conflictError}</p>
          </div>
        </div>
      )}

      {/* Navigation Buttons */}
      <div className="pt-2 flex items-center justify-between border-t border-[#D8D2C2]">
        <button
          type="button"
          onClick={onBack}
          disabled={submitting}
          className="px-5 py-2.5 rounded-xl font-semibold text-xs text-[#52584D] hover:text-[#181A17] bg-[#FCFBF8] border border-[#D8D2C2] hover:bg-[#F7F5EF] transition-colors disabled:opacity-50"
        >
          ← Edit Details
        </button>

        <button
          type="button"
          onClick={handleSubmitRequest}
          disabled={submitting}
          className="inline-flex items-center gap-2 px-7 py-3 rounded-xl font-bold text-sm text-[#F7F5EF] bg-[#E8412C] hover:bg-[#C4301D] transition-colors shadow-xs disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Submitting Request...</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4" />
              <span>Submit Meeting Request</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
