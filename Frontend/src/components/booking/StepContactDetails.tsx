import React, { useState } from 'react';
import {
  AlertCircle,
  Building,
  Mail,
  MessageSquare,
  Phone,
  User,
} from 'lucide-react';
import { BookingFormData } from './bookingTypes';

interface StepContactDetailsProps {
  formData: BookingFormData;
  updateFormData: (patch: Partial<BookingFormData>) => void;
  onNext: () => void;
  onBack: () => void;
}

export const StepContactDetails: React.FC<StepContactDetailsProps> = ({
  formData,
  updateFormData,
  onNext,
  onBack,
}) => {
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = () => {
    const errs: Record<string, string> = {};

    if (!formData.fullName.trim()) {
      errs.fullName = 'Please enter your full name.';
    }

    if (!formData.email.trim()) {
      errs.email = 'Please enter your email address.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      errs.email = 'Please provide a valid work email address.';
    }

    if (!formData.phone.trim()) {
      errs.phone = 'Please enter your contact phone number.';
    } else if (formData.phone.trim().length < 7) {
      errs.phone = 'Please provide a complete phone number with area code.';
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    onNext();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="space-y-1.5">
        <h3 className="font-display text-xl sm:text-2xl font-bold text-[#181A17]">
          Your Contact Information
        </h3>
        <p className="text-sm text-[#52584D]">
          Our team will use these details to review your request and follow up with confirmation.
        </p>
      </div>

      <div className="space-y-4">
        {/* Full Name */}
        <div>
          <label className="block text-xs font-bold text-[#181A17] mb-1.5 flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-[#52584D]" />
            <span>Full Name</span>
            <span className="text-[#E8412C]">*</span>
          </label>
          <input
            type="text"
            value={formData.fullName}
            onChange={(e) => {
              updateFormData({ fullName: e.target.value });
              if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: '' }));
            }}
            placeholder="e.g. Vikramaditya Sen"
            className={`w-full px-4 py-3 text-sm rounded-xl bg-[#FCFBF8] border text-[#181A17] focus:outline-none transition-colors ${
              errors.fullName
                ? 'border-[#E8412C] focus:border-[#E8412C]'
                : 'border-[#D8D2C2] focus:border-[#181A17]'
            }`}
          />
          {errors.fullName && (
            <p className="mt-1 text-xs text-[#E8412C] flex items-center gap-1 font-mono">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>{errors.fullName}</span>
            </p>
          )}
        </div>

        {/* Email & Phone Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-[#181A17] mb-1.5 flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-[#52584D]" />
              <span>Email Address</span>
              <span className="text-[#E8412C]">*</span>
            </label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) => {
                updateFormData({ email: e.target.value });
                if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
              }}
              placeholder="vikram@company.com"
              className={`w-full px-4 py-3 text-sm rounded-xl bg-[#FCFBF8] border text-[#181A17] focus:outline-none transition-colors ${
                errors.email
                  ? 'border-[#E8412C] focus:border-[#E8412C]'
                  : 'border-[#D8D2C2] focus:border-[#181A17]'
              }`}
            />
            {errors.email && (
              <p className="mt-1 text-xs text-[#E8412C] flex items-center gap-1 font-mono">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{errors.email}</span>
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-[#181A17] mb-1.5 flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-[#52584D]" />
              <span>Phone Number</span>
              <span className="text-[#E8412C]">*</span>
            </label>
            <input
              type="tel"
              value={formData.phone}
              onChange={(e) => {
                updateFormData({ phone: e.target.value });
                if (errors.phone) setErrors((prev) => ({ ...prev, phone: '' }));
              }}
              placeholder="+91 98000 00000"
              className={`w-full px-4 py-3 text-sm rounded-xl bg-[#FCFBF8] border text-[#181A17] focus:outline-none transition-colors ${
                errors.phone
                  ? 'border-[#E8412C] focus:border-[#E8412C]'
                  : 'border-[#D8D2C2] focus:border-[#181A17]'
              }`}
            />
            {errors.phone && (
              <p className="mt-1 text-xs text-[#E8412C] flex items-center gap-1 font-mono">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{errors.phone}</span>
              </p>
            )}
          </div>
        </div>

        {/* Company Name */}
        <div>
          <label className="block text-xs font-bold text-[#181A17] mb-1.5 flex items-center gap-1.5">
            <Building className="w-3.5 h-3.5 text-[#52584D]" />
            <span>Company or Organisation</span>
            <span className="text-xs font-normal text-[#52584D]">(Optional)</span>
          </label>
          <input
            type="text"
            value={formData.companyName}
            onChange={(e) => updateFormData({ companyName: e.target.value })}
            placeholder="e.g. Kaveri Systems Pvt Ltd"
            className="w-full px-4 py-3 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#181A17]"
          />
        </div>

        {/* Additional Notes */}
        <div>
          <label className="block text-xs font-bold text-[#181A17] mb-1.5 flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5 text-[#52584D]" />
            <span>Additional Notes & Objectives</span>
            <span className="text-xs font-normal text-[#52584D]">(Optional)</span>
          </label>
          <textarea
            rows={3}
            value={formData.notes}
            onChange={(e) => updateFormData({ notes: e.target.value })}
            placeholder="Share any specific topics, stack requirements, or questions you would like us to review ahead of the call..."
            className="w-full px-4 py-3 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#181A17]"
          />
        </div>
      </div>

      {/* Navigation */}
      <div className="pt-2 flex items-center justify-between border-t border-[#D8D2C2]">
        <button
          type="button"
          onClick={onBack}
          className="px-5 py-2.5 rounded-xl font-semibold text-xs text-[#52584D] hover:text-[#181A17] bg-[#FCFBF8] border border-[#D8D2C2] hover:bg-[#F7F5EF] transition-colors"
        >
          ← Back to Time Slot
        </button>

        <button
          type="submit"
          className="px-6 py-3 rounded-xl font-semibold text-sm text-[#F7F5EF] bg-[#E8412C] hover:bg-[#C4301D] transition-colors shadow-xs"
        >
          Review Booking →
        </button>
      </div>
    </form>
  );
};
