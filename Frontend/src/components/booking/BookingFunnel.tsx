import React, { useState } from 'react';
import {
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  ShieldCheck,
  User,
} from 'lucide-react';
import { BookingFormData, MeetingPurpose } from './bookingTypes';
import { StepPurpose } from './StepPurpose';
import { StepDateTime } from './StepDateTime';
import { StepContactDetails } from './StepContactDetails';
import { StepReviewConfirm } from './StepReviewConfirm';
import { BookingSuccess } from './BookingSuccess';

interface BookingFunnelProps {
  onSwitchToEnquiry: () => void;
  defaultPurpose?: MeetingPurpose;
}

export const BookingFunnel: React.FC<BookingFunnelProps> = ({
  onSwitchToEnquiry,
  defaultPurpose = 'Website Development',
}) => {
  const detectedTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';

  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [createdMeetingId, setCreatedMeetingId] = useState<string>('');

  const [formData, setFormData] = useState<BookingFormData>({
    purpose: defaultPurpose,
    date: '',
    time: '',
    durationMinutes: 45,
    timezone: `${detectedTimezone} (Local)`,
    assignedMember: 'Ananya Sharma',
    fullName: '',
    email: '',
    phone: '',
    companyName: '',
    notes: '',
  });

  const updateFormData = (patch: Partial<BookingFormData>) => {
    setFormData((prev) => ({ ...prev, ...patch }));
  };

  const stepsMeta = [
    { num: 1, label: 'Purpose', icon: FileText },
    { num: 2, label: 'Preferred Time', icon: CalendarIcon },
    { num: 3, label: 'Contact', icon: User },
    { num: 4, label: 'Review & Submit', icon: CheckCircle2 },
  ];

  const handleReset = () => {
    setCurrentStep(1);
    setCreatedMeetingId('');
    setFormData({
      purpose: defaultPurpose,
      date: '',
      time: '',
      durationMinutes: 45,
      timezone: `${detectedTimezone} (Local)`,
      assignedMember: 'Ananya Sharma',
      fullName: '',
      email: '',
      phone: '',
      companyName: '',
      notes: '',
    });
  };

  return (
    <div className="w-full bg-[#FCFBF8] border border-[#D8D2C2] rounded-3xl overflow-hidden shadow-xs">
      {/* Top Header Strip */}
      <div className="px-6 sm:px-8 py-6 bg-[#181A17] text-[#F7F5EF] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#E8412C]" />
            <p className="text-xs font-mono font-semibold text-[#9CAF88] uppercase tracking-wider">
              Consultation Request Desk
            </p>
          </div>
          <h2 className="font-display text-2xl font-bold mt-1 text-[#F7F5EF]">
            Request an Engineering Consultation
          </h2>
        </div>

        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#272B24] border border-[#9CAF88]/30 text-xs font-mono text-[#9CAF88]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#E8412C]" />
            <span>Team-Reviewed Scheduling</span>
          </span>
        </div>
      </div>

      {/* Four-Step Progress Stepper (Only shown during steps 1-4) */}
      {currentStep <= 4 && (
        <div className="px-6 sm:px-8 py-4 bg-[#F7F5EF] border-b border-[#D8D2C2]">
          <div className="grid grid-cols-4 gap-2 sm:gap-4">
            {stepsMeta.map((s) => {
              const isPassed = currentStep > s.num;
              const isCurrent = currentStep === s.num;
              const Icon = s.icon;
              return (
                <div key={s.num} className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-xs font-mono font-bold transition-colors ${
                        isPassed
                          ? 'bg-[#9CAF88] text-[#181A17]'
                          : isCurrent
                          ? 'bg-[#E8412C] text-[#F7F5EF] shadow-xs'
                          : 'bg-[#ECE7DA] text-[#52584D]'
                      }`}
                    >
                      {isPassed ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : s.num}
                    </div>
                    <span
                      className={`hidden sm:inline text-xs font-bold font-display ${
                        isCurrent
                          ? 'text-[#181A17]'
                          : isPassed
                          ? 'text-[#52584D]'
                          : 'text-[#52584D]/60'
                      }`}
                    >
                      {s.label}
                    </span>
                  </div>
                  {/* Subtle bar indicator */}
                  <div className="h-1 w-full rounded-full bg-[#D8D2C2]/50 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        isPassed
                          ? 'bg-[#9CAF88] w-full'
                          : isCurrent
                          ? 'bg-[#E8412C] w-full'
                          : 'w-0'
                      }`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Step Content */}
      <div className="p-6 sm:p-8">
        {currentStep === 1 && (
          <StepPurpose
            formData={formData}
            updateFormData={updateFormData}
            onNext={() => setCurrentStep(2)}
          />
        )}

        {currentStep === 2 && (
          <StepDateTime
            formData={formData}
            updateFormData={updateFormData}
            onNext={() => setCurrentStep(3)}
            onBack={() => setCurrentStep(1)}
          />
        )}

        {currentStep === 3 && (
          <StepContactDetails
            formData={formData}
            updateFormData={updateFormData}
            onNext={() => setCurrentStep(4)}
            onBack={() => setCurrentStep(2)}
          />
        )}

        {currentStep === 4 && (
          <StepReviewConfirm
            formData={formData}
            onBack={() => setCurrentStep(3)}
            onSuccess={(id) => {
              setCreatedMeetingId(id);
              setCurrentStep(5);
            }}
          />
        )}

        {currentStep === 5 && (
          <BookingSuccess
            formData={formData}
            meetingId={createdMeetingId}
            onReset={handleReset}
            onSwitchToEnquiry={onSwitchToEnquiry}
          />
        )}
      </div>
    </div>
  );
};
