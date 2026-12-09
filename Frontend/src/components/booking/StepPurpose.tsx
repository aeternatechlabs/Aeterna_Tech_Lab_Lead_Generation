import React from 'react';
import {
  Briefcase,
  CheckCircle2,
  Clock,
  FileCode,
  Layout,
  ShoppingCart,
  Smartphone,
  UserCheck,
} from 'lucide-react';
import {
  BookingFormData,
  MeetingPurpose,
  PURPOSE_OPTIONS,
} from './bookingTypes';

interface StepPurposeProps {
  formData: BookingFormData;
  updateFormData: (patch: Partial<BookingFormData>) => void;
  onNext: () => void;
}

export const StepPurpose: React.FC<StepPurposeProps> = ({
  formData,
  updateFormData,
  onNext,
}) => {
  const getIcon = (iconName: string) => {
    switch (iconName) {
      case 'Layout':
        return <Layout className="w-5 h-5" />;
      case 'Smartphone':
        return <Smartphone className="w-5 h-5" />;
      case 'ShoppingCart':
        return <ShoppingCart className="w-5 h-5" />;
      case 'FileCode':
        return <FileCode className="w-5 h-5" />;
      case 'Briefcase':
      default:
        return <Briefcase className="w-5 h-5" />;
    }
  };

  const handleSelectPurpose = (purpose: MeetingPurpose, recommendedMember: string) => {
    updateFormData({
      purpose,
      assignedMember: recommendedMember,
    });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h3 className="font-display text-xl sm:text-2xl font-bold text-[#181A17]">
          What would you like to discuss?
        </h3>
        <p className="text-sm text-[#52584D]">
          Select the focus area of your project. We will connect you directly with the relevant
          engineering lead or solution architect.
        </p>
      </div>

      {/* Purpose Options Grid */}
      <div className="grid grid-cols-1 gap-3.5">
        {PURPOSE_OPTIONS.map((opt) => {
          const isSelected = formData.purpose === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleSelectPurpose(opt.id, opt.recommendedMember)}
              className={`w-full text-left p-4 sm:p-5 rounded-2xl border transition-all flex items-start gap-4 ${
                isSelected
                  ? 'bg-[#E5ECD9] border-[#7E9468] shadow-xs'
                  : 'bg-[#FCFBF8] border-[#D8D2C2] hover:bg-[#F7F5EF] hover:border-[#9CAF88]'
              }`}
            >
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                  isSelected
                    ? 'bg-[#E8412C] text-[#F7F5EF]'
                    : 'bg-[#F7F5EF] text-[#181A17] border border-[#D8D2C2]'
                }`}
              >
                {getIcon(opt.iconName)}
              </div>

              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display font-bold text-base text-[#181A17]">
                    {opt.title}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#52584D] bg-[#FCFBF8]/80 px-2 py-0.5 rounded border border-[#D8D2C2]">
                    <UserCheck className="w-3 h-3 text-[#9CAF88]" />
                    <span>Lead: {opt.recommendedMember}</span>
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[#52584D] leading-relaxed">
                  {opt.subtitle}
                </p>
              </div>

              <div className="shrink-0 pt-0.5">
                <div
                  className={`w-5 h-5 rounded-full border flex items-center justify-center transition-colors ${
                    isSelected
                      ? 'bg-[#E8412C] border-[#E8412C] text-white'
                      : 'border-[#D8D2C2] bg-white'
                  }`}
                >
                  {isSelected && <CheckCircle2 className="w-4 h-4 fill-current text-white" />}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Duration Selector */}
      <div className="p-4 rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Clock className="w-4 h-4 text-[#E8412C]" />
          <div>
            <p className="text-xs font-bold text-[#181A17]">Consultation Duration</p>
            <p className="text-[11px] text-[#52584D]">Video call with live screen sharing</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {[30, 45, 60].map((mins) => (
            <button
              key={mins}
              type="button"
              onClick={() => updateFormData({ durationMinutes: mins })}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border transition-all ${
                formData.durationMinutes === mins
                  ? 'bg-[#181A17] text-[#F7F5EF] border-[#181A17]'
                  : 'bg-[#F7F5EF] text-[#52584D] border-[#D8D2C2] hover:bg-[#ECE7DA]'
              }`}
            >
              {mins} mins
            </button>
          ))}
        </div>
      </div>

      {/* Footer Navigation */}
      <div className="pt-2 flex justify-end">
        <button
          type="button"
          onClick={onNext}
          className="px-6 py-3 rounded-xl font-semibold text-sm text-[#F7F5EF] bg-[#E8412C] hover:bg-[#C4301D] transition-colors shadow-xs"
        >
          Select Date & Time →
        </button>
      </div>
    </div>
  );
};
