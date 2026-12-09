import React from 'react';
import {
  Calendar as CalendarIcon,
  Clock,
  FileCheck2,
  PlusCircle,
  UserCheck,
} from 'lucide-react';
import { BookingFormData } from './bookingTypes';

interface BookingSuccessProps {
  formData: BookingFormData;
  meetingId: string;
  onReset: () => void;
  onSwitchToEnquiry: () => void;
}

export const BookingSuccess: React.FC<BookingSuccessProps> = ({
  formData,
  meetingId,
  onReset,
  onSwitchToEnquiry,
}) => {
  const [year, month, day] = formData.date.split('-').map(Number);
  const startDate = new Date(year, month - 1, day);

  const formattedDate = startDate.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="py-6 sm:py-8 space-y-6 animate-fade-in">
      {/* Request Received Header */}
      <div className="text-center space-y-3">
        <div className="w-16 h-16 rounded-full bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center mx-auto shadow-xs">
          <FileCheck2 className="w-8 h-8 text-amber-600" />
        </div>
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-xs font-mono font-bold text-amber-800">
            <Clock className="w-3.5 h-3.5" />
            <span>Status: Pending Approval</span>
          </div>
          <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#181A17]">
            Meeting Request Received!
          </h3>
          <p className="text-xs sm:text-sm text-[#52584D] max-w-lg mx-auto leading-relaxed">
            Thank you for contacting Aeterna Tech Labs. Your preferred meeting date and time have
            been submitted. Our team will review your request and confirm the meeting shortly.
          </p>
        </div>
      </div>

      {/* Submitted Request Summary Card */}
      <div className="rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2] p-5 sm:p-6 space-y-4 max-w-xl mx-auto shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#D8D2C2]">
          <div>
            <span className="text-[10px] font-mono uppercase font-bold text-[#52584D] block">
              Demo Request ID
            </span>
            <span className="font-mono font-bold text-sm text-[#181A17]">{meetingId}</span>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800">
            Pending Approval
          </span>
        </div>

        <div className="flex items-center justify-between text-sm">
          <div>
            <span className="text-[10px] font-mono uppercase font-bold text-[#52584D] block">
              Meeting Purpose
            </span>
            <span className="font-bold text-[#181A17]">{formData.purpose}</span>
          </div>
          <span className="text-xs font-mono text-[#E8412C] font-semibold">
            Duration: {formData.durationMinutes} mins
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="space-y-1 p-3 rounded-xl bg-[#F7F5EF]">
            <span className="text-[10px] font-mono uppercase font-bold text-[#52584D] block">
              Preferred Date &amp; Time
            </span>
            <p className="font-bold text-[#181A17]">{formattedDate}</p>
            <p className="text-xs font-mono text-[#E8412C]">{formData.time} IST</p>
          </div>

          <div className="space-y-1 p-3 rounded-xl bg-[#F7F5EF]">
            <span className="text-[10px] font-mono uppercase font-bold text-[#52584D] flex items-center gap-1">
              <UserCheck className="w-3.5 h-3.5 text-[#9CAF88]" />
              <span>Assigned Specialist</span>
            </span>
            <p className="font-bold text-[#181A17]">{formData.assignedMember}</p>
            <p className="text-[11px] text-[#52584D]">Solutions &amp; Engineering Lead</p>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-xs text-[#52584D] leading-relaxed">
          Once our team reviews specialist availability, we will follow up with your final
          consultation confirmation and joining details.
        </div>
      </div>

      {/* Action Footer */}
      <div className="pt-4 flex flex-wrap items-center justify-center gap-3 border-t border-[#D8D2C2]">
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-[#52584D] hover:text-[#181A17] bg-[#FCFBF8] border border-[#D8D2C2] hover:bg-[#F7F5EF] transition-colors"
        >
          <PlusCircle className="w-3.5 h-3.5" />
          <span>Submit Another Request</span>
        </button>

        <button
          type="button"
          onClick={onSwitchToEnquiry}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-[#181A17] bg-[#F7F5EF] hover:bg-[#ECE7DA] border border-[#D8D2C2] transition-colors"
        >
          <CalendarIcon className="w-3.5 h-3.5 text-[#9CAF88]" />
          <span>Send Project Enquiry Instead</span>
        </button>
      </div>
    </div>
  );
};
