import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Info,
  Loader2,
  MapPin,
  Upload,
} from 'lucide-react';
import { AGENCY_MEDIA } from '../../assets/mediaConfig';
import { SafeImage } from '../../components/ui/SafeImage';
import { Modal } from '../../components/ui/Modal';
import { useCrm } from '../../context/CrmContext';
import { useToast } from '../../components/ui/ToastContext';
import { careerApi, type CareerPosition } from '../../services/careerApi';

const ALLOWED_EXTENSIONS = ['.pdf', '.doc', '.docx'];
const MAX_RESUME_BYTES = 5 * 1024 * 1024; // 5MB

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read resume file.'));
    reader.readAsDataURL(file);
  });
}

export function CareerPage() {
  const { submitJobApplication } = useCrm();
  const { addToast } = useToast();
  const formRef = useRef<HTMLDivElement | null>(null);

  const [positions, setPositions] = useState<CareerPosition[]>([]);
  const [loadingPositions, setLoadingPositions] = useState(true);
  const [positionsError, setPositionsError] = useState<string | null>(null);

  const [selectedJob, setSelectedJob] = useState<CareerPosition | null>(null);
  const [detailJob, setDetailJob] = useState<CareerPosition | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [positionId, setPositionId] = useState('');
  const [coverNote, setCoverNote] = useState('');
  const [resumeFile, setResumeFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedSuccess, setSubmittedSuccess] = useState<string | null>(null);

  const loadPositions = async () => {
    setLoadingPositions(true);
    setPositionsError(null);
    try {
      const res = await careerApi.listPublic();
      setPositions(res.positions);
      if (res.positions.length > 0) {
        setSelectedJob((prev) =>
          prev && res.positions.some((p) => p.id === prev.id)
            ? res.positions.find((p) => p.id === prev.id) || res.positions[0]
            : res.positions[0]
        );
        setPositionId((prev) =>
          prev && res.positions.some((p) => p.id === prev)
            ? prev
            : res.positions[0].id
        );
      } else {
        setSelectedJob(null);
        setPositionId('');
      }
    } catch (err) {
      setPositionsError(
        err instanceof Error ? err.message : 'Unable to load open positions right now.'
      );
    } finally {
      setLoadingPositions(false);
    }
  };

  useEffect(() => {
    void loadPositions();
  }, []);

  const handleApplySelect = (job: CareerPosition) => {
    setSelectedJob(job);
    setPositionId(job.id);
    setSubmittedSuccess(null);
    setErrorMsg(null);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handlePositionChange = (nextId: string) => {
    setPositionId(nextId);
    const found = positions.find((p) => p.id === nextId) || null;
    setSelectedJob(found);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setResumeFile(null);
      return;
    }
    const lower = file.name.toLowerCase();
    const validExt = ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
    if (!validExt) {
      setErrorMsg('Please upload a PDF, DOC, or DOCX resume file.');
      e.target.value = '';
      setResumeFile(null);
      return;
    }
    if (file.size > MAX_RESUME_BYTES) {
      setErrorMsg('Resume file exceeds the 5 MB maximum upload size.');
      e.target.value = '';
      setResumeFile(null);
      return;
    }
    setResumeFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmittedSuccess(null);

    const activeJob = positions.find((p) => p.id === positionId) || selectedJob;
    if (!activeJob) {
      setErrorMsg('Please select an open position to apply.');
      return;
    }

    if (!name.trim() || !email.trim() || !phone.trim()) {
      setErrorMsg('Please fill in all required applicant details.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (!resumeFile) {
      setErrorMsg('Please attach your resume (PDF, DOC, or DOCX under 5 MB).');
      return;
    }

    setSubmitting(true);
    try {
      const storageRef = `s3://aeterna-resumes/${Date.now()}-${resumeFile.name.replace(/\s+/g, '_')}`;
      const resumeSizeKb = Math.max(1, Math.round(resumeFile.size / 1024));
      const resumeDataBase64 = await readFileAsBase64(resumeFile);

      await careerApi.applyToPosition(activeJob.id, {
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        resumeFileName: resumeFile.name,
        resumeFileSizeKb: resumeSizeKb,
        resumeMimeType: resumeFile.type || undefined,
        resumeDataBase64,
        storageReference: storageRef,
        coverNote: coverNote.trim(),
      });

      submitJobApplication({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        position: activeJob.title,
        resumeFileName: resumeFile.name,
        resumeFileSizeKb: resumeSizeKb,
        storageReference: storageRef,
        coverNote: coverNote.trim(),
      });

      setSubmittedSuccess(
        `Application received for ${activeJob.title}. Resume metadata & storage reference (${resumeFile.name}) recorded.`
      );
      addToast({
        title: 'Application submitted',
        description: `Your application for ${activeJob.title} has been received.`,
        variant: 'success',
      });
      setName('');
      setEmail('');
      setPhone('');
      setCoverNote('');
      setResumeFile(null);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to submit application right now.';
      setErrorMsg(message);
      addToast({
        title: 'Application failed',
        description: message,
        variant: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full overflow-x-hidden">
      {/* Hero */}
      <section className="w-full bg-[#9CAF88] border-b border-[#7E9468]">
        <div className="w-full px-5 sm:px-8 lg:px-14 py-16 sm:py-22">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-4">
              <p className="text-sm font-bold text-[#181A17] underline decoration-[#E8412C] decoration-2 underline-offset-4">
                Careers at Aeterna Tech Labs
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-[#181A17] text-balance">
                Build Your Future With Aeterna Tech Labs
              </h1>
              <p className="text-base sm:text-lg text-[#181A17]/85 leading-relaxed max-w-2xl">
                Join a team that believes in creativity, technology, collaboration, and building
                meaningful digital experiences.
              </p>
            </div>
            <div className="lg:col-span-5">
              <div className="rounded-3xl bg-[#FCFBF8] p-3 border border-[#181A17]/15">
                <SafeImage
                  src={AGENCY_MEDIA.careerTeam.src}
                  alt={AGENCY_MEDIA.careerTeam.alt}
                  loading="eager"
                  containerClassName="w-full aspect-[4/3] rounded-2xl"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Open Positions + Application Form */}
      <section className="w-full bg-[#F7F5EF]">
        <div className="w-full px-5 sm:px-8 lg:px-14 py-16 sm:py-20 space-y-12">
          {/* Notice */}
          <div className="rounded-2xl bg-[#E5ECD9] border border-[#9CAF88] p-4 sm:p-5 flex items-start gap-3">
            <Info className="w-5 h-5 text-[#39462D] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-sm text-[#181A17]">
              <span className="font-bold">Open Roles &amp; Applications:</span> Browse current
              published openings at Aeterna Tech Labs below. Resume uploads validate file type and
              size in-browser and persist your application directly to our hiring team.
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            {/* Open Roles List */}
            <div className="lg:col-span-7 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#181A17]">
                  Open Positions
                </h2>
                <span className="text-xs font-mono font-semibold text-[#52584D] tabular-nums">
                  {positions.length} {positions.length === 1 ? 'Role' : 'Roles'}
                </span>
              </div>

              {loadingPositions ? (
                <div className="rounded-2xl border border-[#D8D2C2] bg-[#FCFBF8] p-8 flex items-center justify-center gap-3 text-sm text-[#52584D]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#E8412C]" aria-hidden="true" />
                  <span>Loading open positions...</span>
                </div>
              ) : positionsError ? (
                <div
                  role="alert"
                  className="rounded-2xl border border-[#E8412C] bg-[#FDECE9] p-6 space-y-3"
                >
                  <div className="flex items-start gap-2.5 text-sm text-[#181A17]">
                    <AlertCircle className="w-5 h-5 text-[#E8412C] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Unable to load job positions</p>
                      <p className="text-xs text-[#52584D] mt-1">{positionsError}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadPositions()}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-[#181A17] text-[#F7F5EF] hover:bg-[#E8412C] transition-colors"
                  >
                    Try Again
                  </button>
                </div>
              ) : positions.length === 0 ? (
                <div className="rounded-2xl border border-[#D8D2C2] bg-[#FCFBF8] p-8 text-center space-y-2">
                  <Briefcase className="w-7 h-7 text-[#9CAF88] mx-auto" aria-hidden="true" />
                  <h3 className="font-display text-lg font-bold text-[#181A17]">
                    No Open Positions Right Now
                  </h3>
                  <p className="text-sm text-[#52584D] max-w-md mx-auto">
                    We do not have any published openings at the moment. Please check back soon for
                    upcoming opportunities at Aeterna Tech Labs.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {positions.map((job) => {
                    const isSelected = selectedJob?.id === job.id;
                    return (
                      <article
                        key={job.id}
                        className={`rounded-2xl border p-6 transition-all ${
                          isSelected
                            ? 'bg-[#FCFBF8] border-[#E8412C] shadow-sm'
                            : 'bg-[#FCFBF8] border-[#D8D2C2] hover:border-[#9CAF88]'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#39462D]">
                              <span>{job.department}</span>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 text-[#E8412C]" aria-hidden="true" />
                                {job.employmentType}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5 text-[#7E9468]" aria-hidden="true" />
                                {job.location} ({job.workMode})
                              </span>
                              {job.experience && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{job.experience}</span>
                                </>
                              )}
                            </div>

                            <h3 className="font-display text-xl font-bold text-[#181A17]">
                              {job.title}
                            </h3>

                            <p className="text-sm text-[#52584D] leading-relaxed">
                              {job.shortDescription}
                            </p>

                            {(job.salaryRange || job.applicationDeadline || job.vacancies > 1) && (
                              <div className="flex flex-wrap items-center gap-3 text-xs text-[#52584D] pt-1">
                                {job.vacancies > 1 && (
                                  <span className="font-semibold text-[#39462D]">
                                    {job.vacancies} Vacancies
                                  </span>
                                )}
                                {job.salaryRange && <span>Compensation: {job.salaryRange}</span>}
                                {job.applicationDeadline && (
                                  <span className="inline-flex items-center gap-1">
                                    <Calendar className="w-3.5 h-3.5 text-[#E8412C]" />
                                    Apply by {job.applicationDeadline.slice(0, 10)}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="flex sm:flex-col items-stretch sm:items-end gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleApplySelect(job)}
                              className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                                isSelected
                                  ? 'bg-[#E8412C] text-[#F7F5EF]'
                                  : 'bg-[#181A17] text-[#F7F5EF] hover:bg-[#E8412C]'
                              }`}
                            >
                              Apply Now
                            </button>
                            <button
                              type="button"
                              onClick={() => setDetailJob(job)}
                              className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#D8D2C2] bg-[#F7F5EF] text-[#181A17] hover:bg-[#EBE6D8] transition-colors whitespace-nowrap shrink-0"
                            >
                              View Details
                            </button>
                          </div>
                        </div>

                        {job.requirements.length > 0 && (
                          <div className="mt-4 pt-4 border-t border-[#D8D2C2]">
                            <p className="text-xs font-bold text-[#39462D] mb-2">Key Requirements</p>
                            <ul className="space-y-1.5">
                              {job.requirements.map((req, idx) => (
                                <li
                                  key={`${job.id}-req-${idx}`}
                                  className="flex items-start gap-2 text-xs sm:text-sm text-[#52584D]"
                                >
                                  <CheckCircle2
                                    className="w-4 h-4 text-[#7E9468] shrink-0 mt-0.5"
                                    aria-hidden="true"
                                  />
                                  <span>{req}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Application Form */}
            <div
              ref={formRef}
              className="lg:col-span-5 rounded-3xl bg-[#FCFBF8] border border-[#D8D2C2] overflow-hidden lg:sticky lg:top-24"
            >
              <div className="px-6 py-5 bg-[#181A17] text-[#F7F5EF] flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#9CAF88]">Candidate Application</p>
                  <h2 className="font-display text-xl font-bold mt-0.5">Apply to Join Our Team</h2>
                </div>
                <div className="w-10 h-10 rounded-xl bg-[#E8412C] text-[#F7F5EF] flex items-center justify-center shrink-0">
                  <Briefcase className="w-5 h-5" aria-hidden="true" />
                </div>
              </div>

              <form onSubmit={handleSubmit} className="p-6 space-y-4">
                {errorMsg && (
                  <div
                    role="alert"
                    className="rounded-xl bg-[#FDECE9] border border-[#E8412C] p-3.5 flex items-start gap-2.5 text-xs text-[#181A17]"
                  >
                    <AlertCircle className="w-4 h-4 text-[#E8412C] shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {submittedSuccess && (
                  <div
                    role="status"
                    className="rounded-xl bg-[#E5ECD9] border border-[#7E9468] p-3.5 flex items-start gap-2.5 text-xs text-[#181A17]"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#39462D] shrink-0 mt-0.5" />
                    <span>{submittedSuccess}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-[#181A17] mb-1.5">
                    Full Name <span className="text-[#E8412C]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#181A17] mb-1.5">
                      Email Address <span className="text-[#E8412C]">*</span>
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
                    />
                  </div>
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
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#181A17] mb-1.5">
                    Position Applying For <span className="text-[#E8412C]">*</span>
                  </label>
                  <select
                    required
                    value={positionId}
                    disabled={positions.length === 0}
                    onChange={(e) => handlePositionChange(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C] disabled:opacity-60"
                  >
                    {positions.length === 0 ? (
                      <option value="">No open positions available</option>
                    ) : (
                      positions.map((job) => (
                        <option key={job.id} value={job.id}>
                          {job.title}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#181A17] mb-1.5">
                    Resume Upload (PDF, DOC, DOCX · Max 5 MB){' '}
                    <span className="text-[#E8412C]">*</span>
                  </label>
                  <label className="flex flex-col items-center justify-center gap-2 p-4 rounded-xl border-2 border-dashed border-[#9CAF88] bg-[#E5ECD9]/45 hover:bg-[#E5ECD9] transition-colors cursor-pointer text-center">
                    <Upload className="w-5 h-5 text-[#39462D]" aria-hidden="true" />
                    <span className="text-xs font-semibold text-[#181A17]">
                      {resumeFile
                        ? `${resumeFile.name} (${Math.max(1, Math.round(resumeFile.size / 1024))} KB)`
                        : 'Select resume file to upload'}
                    </span>
                    <span className="text-[11px] text-[#52584D]">
                      Stored via file-storage provider; URL reference persisted in MongoDB
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx"
                      onChange={handleFileChange}
                      className="sr-only"
                    />
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#181A17] mb-1.5">
                    Additional Message
                  </label>
                  <textarea
                    rows={3}
                    value={coverNote}
                    onChange={(e) => setCoverNote(e.target.value)}
                    placeholder="Share portfolio links or a quick introduction..."
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || positions.length === 0}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl text-sm font-bold text-[#F7F5EF] bg-[#E8412C] hover:bg-[#C4301D] disabled:opacity-60 transition-colors"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Submitting Application...</span>
                    </>
                  ) : (
                    <>
                      <FileText className="w-4 h-4" aria-hidden="true" />
                      <span>Submit Application</span>
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        </div>
      </section>

      {/* Job Details Modal (matching existing Career design) */}
      <Modal
        open={Boolean(detailJob)}
        onClose={() => setDetailJob(null)}
        title={detailJob?.title || 'Position Details'}
        maxWidthClass="max-w-2xl"
      >
        {detailJob && (
          <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1 text-sm text-[#52584D]">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#39462D]">
              <span>{detailJob.department}</span>
              <span aria-hidden="true">·</span>
              <span>{detailJob.employmentType}</span>
              <span aria-hidden="true">·</span>
              <span>
                {detailJob.location} ({detailJob.workMode})
              </span>
              {detailJob.experience && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{detailJob.experience}</span>
                </>
              )}
              {detailJob.salaryRange && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{detailJob.salaryRange}</span>
                </>
              )}
            </div>

            <p className="text-[#181A17] leading-relaxed">
              {detailJob.description || detailJob.shortDescription}
            </p>

            {detailJob.responsibilities.length > 0 && (
              <div>
                <h4 className="text-xs font-bold text-[#39462D] mb-2">Responsibilities</h4>
                <ul className="space-y-1.5">
                  {detailJob.responsibilities.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-xs sm:text-sm">
                      <CheckCircle2 className="w-4 h-4 text-[#7E9468] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {detailJob.requirements.length > 0 && (
              <div>
                <h4 className="text-xs font-bold text-[#39462D] mb-2">
                  Required Skills &amp; Qualifications
                </h4>
                <ul className="space-y-1.5">
                  {detailJob.requirements.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-xs sm:text-sm">
                      <CheckCircle2 className="w-4 h-4 text-[#7E9468] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {(detailJob.applicationInstructions ||
              detailJob.applicationDeadline ||
              detailJob.applicationUrl) && (
              <div className="rounded-xl bg-[#E5ECD9]/60 border border-[#9CAF88] p-4 space-y-2 text-xs text-[#181A17]">
                {detailJob.applicationDeadline && (
                  <p>
                    <span className="font-bold">Application Deadline:</span>{' '}
                    {detailJob.applicationDeadline.slice(0, 10)}
                  </p>
                )}
                {detailJob.applicationInstructions && (
                  <p>
                    <span className="font-bold">Application Instructions:</span>{' '}
                    {detailJob.applicationInstructions}
                  </p>
                )}
                {detailJob.applicationUrl && (
                  <p>
                    <a
                      href={detailJob.applicationUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-bold text-[#E8412C] hover:underline"
                    >
                      <span>External Application Link</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </p>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#D8D2C2]">
              <button
                type="button"
                onClick={() => setDetailJob(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#D8D2C2] bg-[#FCFBF8] text-[#181A17] hover:bg-[#EBE6D8]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = detailJob;
                  setDetailJob(null);
                  handleApplySelect(target);
                }}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D]"
              >
                Apply Now
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
