import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Send,
  Sparkles,
  Video,
} from 'lucide-react';
import { CONTACT_PLACEHOLDERS, PUBLIC_SERVICES } from '../../data/mockData';
import { AGENCY_MEDIA } from '../../assets/mediaConfig';
import { SafeImage } from '../../components/ui/SafeImage';
import { useCrm } from '../../context/CrmContext';
import { useToast } from '../../components/ui/ToastContext';
import { BookingFunnel } from '../../components/booking/BookingFunnel';
import { MeetingPurpose } from '../../components/booking/bookingTypes';

const SERVICE_OPTIONS = PUBLIC_SERVICES.map((s) => s.name);

export function ReachUsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { submitPublicEnquiry } = useCrm();
  const { addToast } = useToast();

  // Mode switcher: 'enquiry' vs 'schedule'
  const initialMode =
    searchParams.get('mode') === 'schedule' ||
    searchParams.get('tab') === 'schedule' ||
    searchParams.get('action') === 'meeting'
      ? 'schedule'
      : 'enquiry';

  const [activeMode, setActiveMode] = useState<'enquiry' | 'schedule'>(initialMode);

  const queryService = searchParams.get('service') ?? '';
  const initialService = SERVICE_OPTIONS.includes(queryService)
    ? queryService
    : SERVICE_OPTIONS[0];

  // Map service parameter to default meeting purpose if applicable
  const defaultMeetingPurpose: MeetingPurpose =
    queryService === 'Mobile App Development'
      ? 'Mobile App Development'
      : queryService === 'E-Commerce Development'
      ? 'E-Commerce Development'
      : queryService === 'CMS Development'
      ? 'CMS Development'
      : queryService === 'Web Design' || queryService === 'Responsive Web Design'
      ? 'Website Development'
      : 'General Business Consultation';

  // Enquiry form state (strictly preserved)
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [service, setService] = useState(initialService);
  const [budget, setBudget] = useState('');
  const [message, setMessage] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const param = searchParams.get('service') ?? '';
    if (SERVICE_OPTIONS.includes(param)) {
      setService(param);
    }
    const modeParam = searchParams.get('mode') ?? searchParams.get('tab') ?? '';
    if (modeParam === 'schedule' || modeParam === 'meeting') {
      setActiveMode('schedule');
    }
  }, [searchParams]);

  const handleModeChange = (mode: 'enquiry' | 'schedule') => {
    setActiveMode(mode);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (mode === 'schedule') {
        next.set('mode', 'schedule');
      } else {
        next.delete('mode');
        next.delete('tab');
        next.delete('action');
      }
      return next;
    });
  };

  const handleEnquirySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!fullName.trim() || !email.trim() || !phone.trim() || !service || !message.trim()) {
      setErrorMsg('Please complete all required fields before submitting.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg('Please provide a valid email address.');
      return;
    }

    setSubmitting(true);
    window.setTimeout(() => {
      submitPublicEnquiry({
        name: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        serviceInterestedIn: service,
        budget: budget.trim() || undefined,
        message: message.trim(),
      });
      setSubmitting(false);
      setSuccessMsg(
        `Thank you, ${fullName.trim()}. Your enquiry for ${service} has been saved and is now visible in the Admin Dashboard.`
      );
      addToast({
        title: 'Project enquiry sent',
        description: `Logged under ${service} in Admin Dashboard.`,
        variant: 'success',
      });
      setFullName('');
      setEmail('');
      setPhone('');
      setBudget('');
      setMessage('');
    }, 550);
  };

  return (
    <div className="w-full overflow-x-hidden">
      {/* Hero Section */}
      <section className="w-full bg-[#E5ECD9] border-b border-[#9CAF88]/50">
        <div className="w-full px-5 sm:px-8 lg:px-14 py-16 sm:py-20">
          <div className="max-w-4xl space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FCFBF8] border border-[#7E9468]/50 text-xs font-mono font-semibold text-[#39462D]">
              <span className="w-2 h-2 rounded-full bg-[#E8412C]" />
              <span>Direct Client Engagement</span>
              <span className="text-[#9CAF88]">·</span>
              <span>24-Hour Response SLA</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-[#181A17] text-balance">
              Let&apos;s Talk About Your Next Project
            </h1>
            <p className="text-base sm:text-lg text-[#272B24] leading-relaxed max-w-2xl">
              Choose how you would like to connect with Aeterna Tech Labs: send us your written project
              requirements or schedule a live video consultation directly on our calendar.
            </p>

            {/* Quick Mode Switcher Hero CTA Pills */}
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => handleModeChange('enquiry')}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all shadow-xs ${
                  activeMode === 'enquiry'
                    ? 'bg-[#181A17] text-[#F7F5EF]'
                    : 'bg-[#FCFBF8] text-[#181A17] border border-[#9CAF88] hover:bg-[#F7F5EF]'
                }`}
              >
                <FileText className="w-4 h-4 text-[#9CAF88]" />
                <span>Send a Project Enquiry</span>
              </button>

              <button
                type="button"
                onClick={() => handleModeChange('schedule')}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all shadow-xs ${
                  activeMode === 'schedule'
                    ? 'bg-[#E8412C] text-[#F7F5EF]'
                    : 'bg-[#FCFBF8] text-[#181A17] border border-[#9CAF88] hover:bg-[#F7F5EF]'
                }`}
              >
                <CalendarIcon className="w-4 h-4 text-[#E8412C]" />
                <span>Schedule a Meeting</span>
                <span className="ml-1 px-1.5 py-0.5 text-[10px] font-mono uppercase font-bold rounded bg-[#E5ECD9] text-[#39462D]">
                  Live
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content: Contact Information + Dynamic Right Pane */}
      <section className="w-full bg-[#F7F5EF]">
        <div className="w-full px-5 sm:px-8 lg:px-14 py-16 sm:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            {/* Left: Configurable Contact Details & Studio Photo (Preserved) */}
            <div className="lg:col-span-5 space-y-6">
              <div className="rounded-3xl bg-[#9CAF88] border border-[#7E9468] p-6 sm:p-7 space-y-5 text-[#181A17]">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#181A17]/75">
                    Configurable Placeholders
                  </p>
                  <h2 className="font-display text-2xl font-bold mt-1">Contact Information</h2>
                </div>

                <div className="space-y-4">
                  <div className="rounded-2xl bg-[#FCFBF8] p-4 flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-[#E8412C] text-[#F7F5EF] flex items-center justify-center shrink-0">
                      <Mail className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#52584D]">Email Address</p>
                      <p className="text-sm font-bold text-[#181A17] break-all mt-0.5">
                        {CONTACT_PLACEHOLDERS.email}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#FCFBF8] p-4 flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-[#181A17] text-[#9CAF88] flex items-center justify-center shrink-0">
                      <Phone className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#52584D]">Phone Number</p>
                      <p className="text-sm font-bold text-[#181A17] mt-0.5">
                        {CONTACT_PLACEHOLDERS.phone}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#FCFBF8] p-4 flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-[#E5ECD9] text-[#39462D] flex items-center justify-center shrink-0">
                      <MapPin className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#52584D]">Office Address</p>
                      <p className="text-sm font-bold text-[#181A17] mt-0.5">
                        {CONTACT_PLACEHOLDERS.address}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#FCFBF8] p-4 flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-[#FDECE9] text-[#E8412C] flex items-center justify-center shrink-0">
                      <Clock className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#52584D]">Working Hours</p>
                      <p className="text-sm font-bold text-[#181A17] mt-0.5">
                        {CONTACT_PLACEHOLDERS.hours}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Consultation Guarantee Callout */}
              <div className="rounded-3xl bg-[#FCFBF8] border border-[#D8D2C2] p-6 space-y-3">
                <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase text-[#E8412C]">
                  <Video className="w-4 h-4" />
                  <span>Reviewed Consultation Scheduling</span>
                </div>
                <h3 className="font-display font-bold text-base text-[#181A17]">
                  Senior Architect Discovery Sessions
                </h3>
                <p className="text-xs text-[#52584D] leading-relaxed">
                  Every requested consultation is reviewed by our team to confirm specialist
                  availability. We examine technical specifications, architecture feasibility, and
                  milestone estimates in detail.
                </p>
              </div>

              <div className="rounded-3xl bg-[#FCFBF8] border border-[#D8D2C2] p-3">
                <SafeImage
                  src={AGENCY_MEDIA.contactOffice.src}
                  alt={AGENCY_MEDIA.contactOffice.alt}
                  containerClassName="w-full aspect-[4/3] rounded-2xl"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            {/* Right: Dedicated Funnel Switcher + Content (Col 7) */}
            <div className="lg:col-span-7 space-y-6">
              {/* Prominent Mode Switcher Segmented Control */}
              <div className="p-1.5 rounded-2xl bg-[#E5ECD9] border border-[#9CAF88]/60 flex items-center gap-1 shadow-xs">
                <button
                  type="button"
                  onClick={() => handleModeChange('enquiry')}
                  className={`flex-1 py-3 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-2 ${
                    activeMode === 'enquiry'
                      ? 'bg-[#181A17] text-[#F7F5EF] shadow-xs'
                      : 'text-[#181A17] hover:bg-[#FCFBF8]/60'
                  }`}
                >
                  <FileText className={`w-4 h-4 ${activeMode === 'enquiry' ? 'text-[#9CAF88]' : ''}`} />
                  <span>Send a Project Enquiry</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleModeChange('schedule')}
                  className={`flex-1 py-3 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-2 ${
                    activeMode === 'schedule'
                      ? 'bg-[#E8412C] text-[#F7F5EF] shadow-xs'
                      : 'text-[#181A17] hover:bg-[#FCFBF8]/60'
                  }`}
                >
                  <CalendarIcon className="w-4 h-4" />
                  <span>Schedule a Meeting</span>
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.5 rounded uppercase font-bold ${
                      activeMode === 'schedule' ? 'bg-white/20 text-white' : 'bg-[#E8412C] text-white'
                    }`}
                  >
                    4-Step
                  </span>
                </button>
              </div>

              {/* Mode 1: Four-Step Booking Funnel */}
              {activeMode === 'schedule' && (
                <BookingFunnel
                  onSwitchToEnquiry={() => handleModeChange('enquiry')}
                  defaultPurpose={defaultMeetingPurpose}
                />
              )}

              {/* Mode 2: Project Enquiry Form (Preserved with Full Functionality) */}
              {activeMode === 'enquiry' && (
                <div className="rounded-3xl bg-[#FCFBF8] border border-[#D8D2C2] overflow-hidden shadow-xs">
                  <div className="px-6 sm:px-8 py-6 bg-[#181A17] text-[#F7F5EF] flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold text-[#9CAF88]">Project Enquiry Form</p>
                      <h2 className="font-display text-2xl font-bold mt-0.5 text-[#F7F5EF]">
                        Tell Us About Your Requirements
                      </h2>
                    </div>
                    <span className="text-xs font-mono font-semibold text-[#E8412C] bg-[#F7F5EF] px-3 py-1 rounded-lg">
                      Required *
                    </span>
                  </div>

                  {/* Switch to scheduler prompt callout inside enquiry form */}
                  <div className="px-6 sm:px-8 py-3.5 bg-[#E5ECD9] border-b border-[#7E9468]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-[#39462D]">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#E8412C] shrink-0" />
                      <span>Prefer to discuss via a live video call?</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleModeChange('schedule')}
                      className="inline-flex items-center gap-1 font-bold text-[#E8412C] hover:underline self-start sm:self-auto"
                    >
                      <span>Switch to Schedule a Meeting →</span>
                    </button>
                  </div>

                  <form onSubmit={handleEnquirySubmit} className="p-6 sm:p-8 space-y-5">
                    {errorMsg && (
                      <div
                        role="alert"
                        className="rounded-xl bg-[#FDECE9] border border-[#E8412C] p-4 flex items-start gap-3 text-sm text-[#181A17]"
                      >
                        <AlertCircle className="w-5 h-5 text-[#E8412C] shrink-0 mt-0.5" />
                        <span>{errorMsg}</span>
                      </div>
                    )}

                    {successMsg && (
                      <div
                        role="status"
                        className="rounded-xl bg-[#E5ECD9] border border-[#7E9468] p-4 flex items-start gap-3 text-sm text-[#181A17]"
                      >
                        <CheckCircle2 className="w-5 h-5 text-[#39462D] shrink-0 mt-0.5" />
                        <span>{successMsg}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <div>
                        <label className="block text-xs font-bold text-[#181A17] mb-1.5">
                          Full Name <span className="text-[#E8412C]">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Your full name"
                          className="w-full px-4 py-3 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#181A17] mb-1.5">
                          Email Address <span className="text-[#E8412C]">*</span>
                        </label>
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="name@company.com"
                          className="w-full px-4 py-3 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <div>
                        <label className="block text-xs font-bold text-[#181A17] mb-1.5">
                          Phone Number <span className="text-[#E8412C]">*</span>
                        </label>
                        <input
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+91 98000 00000"
                          className="w-full px-4 py-3 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#181A17] mb-1.5">
                          Service Interested In <span className="text-[#E8412C]">*</span>
                        </label>
                        <select
                          required
                          value={service}
                          onChange={(e) => setService(e.target.value)}
                          className="w-full px-4 py-3 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
                        >
                          {SERVICE_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#181A17] mb-1.5">
                        Project Budget{' '}
                        <span className="text-[#52584D] font-normal">(Optional)</span>
                      </label>
                      <input
                        type="text"
                        value={budget}
                        onChange={(e) => setBudget(e.target.value)}
                        placeholder="e.g. ₹3,00,000 – ₹6,00,000 or $5,000 – $12,000"
                        className="w-full px-4 py-3 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#181A17] mb-1.5">
                        Message <span className="text-[#E8412C]">*</span>
                      </label>
                      <textarea
                        rows={5}
                        required
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Describe your business goals, target users, key features, or desired timeline..."
                        className="w-full px-4 py-3 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
                      />
                    </div>

                    <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <p className="text-xs text-[#52584D]">
                        Submitted enquiries immediately appear in the Admin Dashboard.
                      </p>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl text-sm font-bold text-[#F7F5EF] bg-[#E8412C] hover:bg-[#C4301D] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 shadow-xs"
                      >
                        {submitting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                            <span>Sending Enquiry...</span>
                          </>
                        ) : (
                          <>
                            <Send className="w-4 h-4" aria-hidden="true" />
                            <span>Send Enquiry</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export default ReachUsPage;
