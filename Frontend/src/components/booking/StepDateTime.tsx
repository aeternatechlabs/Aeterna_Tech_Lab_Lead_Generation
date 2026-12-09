import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Globe,
  Info,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { BookingFormData, STANDARD_TIME_SLOTS } from './bookingTypes';

interface StepDateTimeProps {
  formData: BookingFormData;
  updateFormData: (patch: Partial<BookingFormData>) => void;
  onNext: () => void;
  onBack: () => void;
}

export const StepDateTime: React.FC<StepDateTimeProps> = ({
  formData,
  updateFormData,
  onNext,
  onBack,
}) => {
  const { checkMemberAvailability, meetings } = useCrm();

  // Parse current selected date or default to tomorrow / valid upcoming weekday
  const initialDate = useMemo(() => {
    if (formData.date) return new Date(`${formData.date}T00:00:00`);
    const d = new Date();
    d.setDate(d.getDate() + 1);
    while (d.getDay() === 0 || d.getDay() === 6) {
      d.setDate(d.getDate() + 1);
    }
    return d;
  }, [formData.date]);

  const [currentMonth, setCurrentMonth] = useState<Date>(
    new Date(initialDate.getFullYear(), initialDate.getMonth(), 1)
  );
  const [dateSelectionError, setDateSelectionError] = useState<string | null>(null);

  // Today reference for past-date disabling
  const today = useMemo(() => {
    const t = new Date();
    t.setHours(0, 0, 0, 0);
    return t;
  }, []);

  // Format date helper: YYYY-MM-DD
  const formatDateStr = (date: Date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const selectedDateStr = formData.date || formatDateStr(initialDate);

  // Calendar month grid calculation
  const calendarDays = useMemo(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDayIndex = new Date(year, month, 1).getDay(); // 0 = Sunday
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const days: Array<{
      date: Date;
      dateStr: string;
      isCurrentMonth: boolean;
      isPast: boolean;
      isWeekend: boolean;
      isSelected: boolean;
    }> = [];

    // Preceding empty/overflow days
    for (let i = 0; i < firstDayIndex; i++) {
      const prevDate = new Date(year, month, 1 - (firstDayIndex - i));
      days.push({
        date: prevDate,
        dateStr: formatDateStr(prevDate),
        isCurrentMonth: false,
        isPast: prevDate < today,
        isWeekend: prevDate.getDay() === 0 || prevDate.getDay() === 6,
        isSelected: false,
      });
    }

    // Days in current month
    for (let d = 1; d <= daysInMonth; d++) {
      const dayDate = new Date(year, month, d);
      const dayStr = formatDateStr(dayDate);
      const isPast = dayDate < today;
      const isWeekend = dayDate.getDay() === 0 || dayDate.getDay() === 6;

      days.push({
        date: dayDate,
        dateStr: dayStr,
        isCurrentMonth: true,
        isPast,
        isWeekend,
        isSelected: dayStr === selectedDateStr,
      });
    }

    return days;
  }, [currentMonth, selectedDateStr, today]);

  // Compute availability for each standard time slot for selected date
  const slotAvailability = useMemo(() => {
    return STANDARD_TIME_SLOTS.map((slot) => {
      // 1. Check member availability in CRM context
      const memberAvail = checkMemberAvailability(
        formData.assignedMember,
        selectedDateStr,
        slot
      );

      // 2. Double check directly against active upcoming meetings
      const isBookedInMeetings = meetings.some(
        (m) =>
          m.date === selectedDateStr &&
          m.time === slot &&
          m.status === 'Upcoming' &&
          m.assignedMember === formData.assignedMember
      );

      const available = memberAvail.available && !isBookedInMeetings;
      const reason = !available
        ? memberAvail.reason || 'This slot is already reserved.'
        : undefined;

      return {
        slot,
        available,
        reason,
        isSelected: formData.time === slot,
      };
    });
  }, [checkMemberAvailability, formData.assignedMember, formData.time, meetings, selectedDateStr]);

  const availableSlotCount = slotAvailability.filter((s) => s.available).length;

  const handleSelectDate = (dayStr: string, isPast: boolean, isWeekend: boolean) => {
    if (isPast) {
      setDateSelectionError('Cannot schedule a meeting on a past date.');
      return;
    }
    if (isWeekend) {
      setDateSelectionError('Weekend consultations are unavailable. Please select Monday – Friday.');
      return;
    }
    setDateSelectionError(null);
    updateFormData({
      date: dayStr,
      // If currently selected time is not available on new date, reset time
      time: '',
    });
  };

  const handleSelectTime = (slot: string, available: boolean) => {
    if (!available) return;
    setDateSelectionError(null);
    updateFormData({ time: slot });
  };

  const handlePrevMonth = () => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1));
  };

  const monthYearLabel = currentMonth.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const selectedFormattedDate = useMemo(() => {
    if (!selectedDateStr) return '';
    const parts = selectedDateStr.split('-');
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return d.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }, [selectedDateStr]);

  const handleContinue = () => {
    if (!formData.date) {
      setDateSelectionError('Please choose a consultation date.');
      return;
    }
    if (!formData.time) {
      setDateSelectionError('Please choose an available time slot.');
      return;
    }
    setDateSelectionError(null);
    onNext();
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h3 className="font-display text-xl sm:text-2xl font-bold text-[#181A17]">
          Select Preferred Date &amp; Time
        </h3>
        <p className="text-sm text-[#52584D]">
          Your preferred meeting date and time will be sent to our team for approval. We will
          confirm your meeting after reviewing availability.
        </p>
      </div>

      {/* Scheduling Summary & Approval Notice */}
      <div className="p-3.5 rounded-2xl bg-[#E5ECD9] border border-[#7E9468]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-[#39462D]">
          <ShieldCheck className="w-4 h-4 text-[#6D805B] shrink-0" />
          <span className="font-medium">
            Preferred slot request with <strong>{formData.assignedMember}</strong> ·{' '}
            <span className="text-[#52584D]">Subject to admin confirmation</span>
          </span>
        </div>
        <div className="flex items-center gap-2 font-mono text-[#52584D]">
          <Globe className="w-3.5 h-3.5 text-[#E8412C]" />
          <span>Timezone: {formData.timezone || 'Asia/Kolkata (IST)'}</span>
        </div>
      </div>

      {/* Main Grid: Calendar on Left (Col 7) + Time Slots on Right (Col 5) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Interactive Month Calendar (Col 7) */}
        <div className="lg:col-span-7 bg-[#FCFBF8] border border-[#D8D2C2] rounded-2xl p-5 space-y-4 shadow-xs">
          {/* Calendar Header with Month Navigation */}
          <div className="flex items-center justify-between pb-3 border-b border-[#D8D2C2]">
            <div className="flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-[#E8412C]" />
              <span className="font-display font-bold text-base text-[#181A17]">
                {monthYearLabel}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Previous month"
                className="p-1.5 rounded-lg border border-[#D8D2C2] text-[#52584D] hover:text-[#181A17] hover:bg-[#F7F5EF] transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Next month"
                className="p-1.5 rounded-lg border border-[#D8D2C2] text-[#52584D] hover:text-[#181A17] hover:bg-[#F7F5EF] transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Days of Week Header */}
          <div className="grid grid-cols-7 text-center font-mono text-[11px] font-bold text-[#52584D] uppercase tracking-wider py-1">
            <span>Sun</span>
            <span>Mon</span>
            <span>Tue</span>
            <span>Wed</span>
            <span>Thu</span>
            <span>Fri</span>
            <span>Sat</span>
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {calendarDays.map((day, idx) => {
              const isSelectable = !day.isPast && !day.isWeekend && day.isCurrentMonth;
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={!isSelectable}
                  onClick={() => handleSelectDate(day.dateStr, day.isPast, day.isWeekend)}
                  className={`h-10 sm:h-11 rounded-xl text-xs font-semibold flex flex-col items-center justify-center transition-all relative ${
                    day.isSelected
                      ? 'bg-[#181A17] text-[#F7F5EF] font-bold shadow-xs'
                      : isSelectable
                      ? 'bg-[#F7F5EF] text-[#181A17] border border-[#D8D2C2]/60 hover:bg-[#E5ECD9] hover:border-[#9CAF88]'
                      : day.isCurrentMonth
                      ? 'text-[#52584D]/40 bg-transparent cursor-not-allowed'
                      : 'text-transparent bg-transparent cursor-not-allowed pointer-events-none'
                  }`}
                >
                  <span>{day.date.getDate()}</span>
                  {day.isSelected && (
                    <span className="w-1 h-1 rounded-full bg-[#E8412C] mt-0.5" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Calendar Legend */}
          <div className="pt-3 border-t border-[#D8D2C2] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#52584D]">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded bg-[#F7F5EF] border border-[#D8D2C2]" />
              <span>Available Weekday</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded bg-[#181A17]" />
              <span>Selected Date</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="text-[#52584D]/40 font-bold">---</span>
              <span>Weekends Closed</span>
            </span>
          </div>
        </div>

        {/* Time Slot Picker (Col 5) */}
        <div className="lg:col-span-5 bg-[#FCFBF8] border border-[#D8D2C2] rounded-2xl p-5 space-y-4 shadow-xs">
          <div className="pb-3 border-b border-[#D8D2C2] flex items-center justify-between">
            <div>
              <p className="text-[11px] font-mono uppercase font-bold text-[#E8412C]">
                Preferred Time Slots
              </p>
              <h4 className="font-display font-bold text-sm sm:text-base text-[#181A17]">
                {selectedFormattedDate}
              </h4>
            </div>
            <span className="text-xs font-mono font-semibold text-[#52584D] bg-[#F7F5EF] px-2 py-0.5 rounded border border-[#D8D2C2]">
              {availableSlotCount} open
            </span>
          </div>

          {/* Time Slot Buttons Grid */}
          <div className="space-y-2 max-h-[290px] overflow-y-auto pr-1">
            {availableSlotCount === 0 ? (
              <div className="p-8 text-center space-y-2 rounded-xl bg-[#F7F5EF] border border-[#D8D2C2]">
                <Clock className="w-6 h-6 mx-auto text-[#52584D]" />
                <p className="text-xs font-bold text-[#181A17]">No open slots on this date</p>
                <p className="text-[11px] text-[#52584D]">
                  All consultations for this date are booked or reserved. Please choose another date.
                </p>
              </div>
            ) : (
              slotAvailability.map((slotItem) => (
                <button
                  key={slotItem.slot}
                  type="button"
                  disabled={!slotItem.available}
                  onClick={() => handleSelectTime(slotItem.slot, slotItem.available)}
                  className={`w-full py-2.5 px-3.5 rounded-xl text-xs font-mono font-medium flex items-center justify-between border transition-all ${
                    slotItem.isSelected
                      ? 'bg-[#E8412C] text-[#F7F5EF] border-[#E8412C] font-bold shadow-xs'
                      : slotItem.available
                      ? 'bg-[#F7F5EF] text-[#181A17] border-[#D8D2C2] hover:bg-[#E5ECD9] hover:border-[#9CAF88]'
                      : 'bg-[#ECE7DA]/50 text-[#52584D]/40 border-transparent cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{slotItem.slot} IST</span>
                  </div>

                  {slotItem.isSelected ? (
                    <span className="text-[11px] font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Preferred
                    </span>
                  ) : slotItem.available ? (
                    <span className="text-[11px] text-[#6D805B] font-semibold">Open</span>
                  ) : (
                    <span className="text-[10px] text-[#52584D]/60 uppercase">Unavailable</span>
                  )}
                </button>
              ))
            )}
          </div>

          <div className="p-3 rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] space-y-1.5 text-[11px] text-[#52584D]">
            <div className="flex items-center justify-between font-mono text-[#181A17]">
              <span>Duration: {formData.durationMinutes} mins</span>
              <span className="text-[#E8412C] font-semibold">
                {formData.time ? `${formData.time} IST` : 'Pick a slot'}
              </span>
            </div>
            <div className="flex items-start gap-1.5">
              <Info className="w-3.5 h-3.5 text-[#9CAF88] shrink-0 mt-0.5" />
              <span>
                Specialist: <strong className="text-[#181A17]">{formData.assignedMember}</strong> ·
                Selected slot is subject to admin confirmation.
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Validation Error Alert */}
      {dateSelectionError && (
        <div className="p-3.5 rounded-xl bg-[#FDECE9] border border-[#E8412C]/40 text-xs text-[#E8412C] flex items-center gap-2 font-mono">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{dateSelectionError}</span>
        </div>
      )}

      {/* Navigation Buttons */}
      <div className="pt-2 flex items-center justify-between border-t border-[#D8D2C2]">
        <button
          type="button"
          onClick={onBack}
          className="px-5 py-2.5 rounded-xl font-semibold text-xs text-[#52584D] hover:text-[#181A17] bg-[#FCFBF8] border border-[#D8D2C2] hover:bg-[#F7F5EF] transition-colors"
        >
          ← Back to Purpose
        </button>

        <button
          type="button"
          onClick={handleContinue}
          className="px-6 py-3 rounded-xl font-semibold text-sm text-[#F7F5EF] bg-[#E8412C] hover:bg-[#C4301D] transition-colors shadow-xs"
        >
          Enter Contact Details →
        </button>
      </div>
    </div>
  );
};
