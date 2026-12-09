import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  Calendar,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  Loader2,
  Mail,
  MapPin,
  Plus,
  Search,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import {
  careerApi,
  type CareerApplicationRecord,
  type CareerPosition,
  type CareerPositionInput,
  type EmploymentType,
  type JobPositionStatus,
  type WorkMode,
} from '../../services/careerApi';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/ToastContext';
import { useAuth } from '../../context/AuthContext';

const EMPLOYMENT_TYPES: EmploymentType[] = [
  'Full-time',
  'Part-time',
  'Internship',
  'Contract',
];
const WORK_MODES: WorkMode[] = ['On-site', 'Remote', 'Hybrid'];
const STATUS_OPTIONS: JobPositionStatus[] = ['Draft', 'Published', 'Closed'];

interface FormState {
  title: string;
  department: string;
  employmentType: EmploymentType;
  location: string;
  workMode: WorkMode;
  vacancies: string;
  experience: string;
  salaryRange: string;
  shortDescription: string;
  description: string;
  responsibilitiesText: string;
  requirementsText: string;
  applicationInstructions: string;
  applicationUrl: string;
  applicationDeadline: string;
  status: JobPositionStatus;
}

const EMPTY_FORM: FormState = {
  title: '',
  department: 'Engineering',
  employmentType: 'Full-time',
  location: '',
  workMode: 'Hybrid',
  vacancies: '1',
  experience: '',
  salaryRange: '',
  shortDescription: '',
  description: '',
  responsibilitiesText: '',
  requirementsText: '',
  applicationInstructions: '',
  applicationUrl: '',
  applicationDeadline: '',
  status: 'Draft',
};

function statusBadgeClass(status: JobPositionStatus): string {
  if (status === 'Published') {
    return 'bg-[#E5ECD9] text-[#39462D] border-[#9CAF88]';
  }
  if (status === 'Closed') {
    return 'bg-[#FDECE9] text-[#B82D1B] border-[#E8412C]/40';
  }
  return 'bg-[#F7F5EF] text-[#52584D] border-[#D8D2C2]';
}

export function CareersAdminPage() {
  const { addToast } = useToast();
  const { adminUser } = useAuth();
  const isAuthorizedAdmin = Boolean(adminUser);

  const [activeTab, setActiveTab] = useState<'positions' | 'applications'>('positions');
  const [positions, setPositions] = useState<CareerPosition[]>([]);
  const [applications, setApplications] = useState<CareerApplicationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<CareerPosition | null>(null);
  const [busyStatusId, setBusyStatusId] = useState<string | null>(null);

  const [deleteAppTarget, setDeleteAppTarget] =
    useState<CareerApplicationRecord | null>(null);
  const [emailAppTarget, setEmailAppTarget] =
    useState<CareerApplicationRecord | null>(null);
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);
  const [loadingResumeId, setLoadingResumeId] = useState<string | null>(null);
  const [inlineResumes, setInlineResumes] = useState<
    Record<string, { blobUrl: string; mimeType: string; open: boolean }>
  >({});
  const [resumePreview, setResumePreview] = useState<{
    app: CareerApplicationRecord;
    blobUrl: string;
    mimeType: string;
  } | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [posRes, appRes] = await Promise.all([
        careerApi.listAdmin(),
        careerApi.listApplicationsAdmin(),
      ]);
      setPositions(posRes.positions);
      setApplications(appRes.applications);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load career positions.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const departments = useMemo(() => {
    const set = new Set(positions.map((p) => p.department).filter(Boolean));
    return Array.from(set).sort();
  }, [positions]);

  const filteredPositions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return positions.filter((p) => {
      if (departmentFilter !== 'all' && p.department !== departmentFilter) {
        return false;
      }
      if (statusFilter !== 'all' && p.status !== statusFilter) {
        return false;
      }
      if (
        q &&
        !p.title.toLowerCase().includes(q) &&
        !p.department.toLowerCase().includes(q) &&
        !p.location.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [positions, searchQuery, departmentFilter, statusFilter]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (pos: CareerPosition) => {
    setEditingId(pos.id);
    setForm({
      title: pos.title,
      department: pos.department,
      employmentType: pos.employmentType,
      location: pos.location,
      workMode: pos.workMode,
      vacancies: String(pos.vacancies || 1),
      experience: pos.experience || '',
      salaryRange: pos.salaryRange || '',
      shortDescription: pos.shortDescription,
      description: pos.description || '',
      responsibilitiesText: (pos.responsibilities || []).join('\n'),
      requirementsText: (pos.requirements || []).join('\n'),
      applicationInstructions: pos.applicationInstructions || '',
      applicationUrl: pos.applicationUrl || '',
      applicationDeadline: pos.applicationDeadline
        ? pos.applicationDeadline.slice(0, 10)
        : '',
      status: pos.status,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (
    e: React.FormEvent,
    overrideStatus?: JobPositionStatus
  ) => {
    e.preventDefault();
    setFormError(null);

    const vacanciesNum = Number(form.vacancies);
    if (!form.title.trim() || !form.department.trim() || !form.location.trim()) {
      setFormError('Title, department, and location are required.');
      return;
    }
    if (!form.shortDescription.trim()) {
      setFormError('Short description is required.');
      return;
    }
    if (!Number.isInteger(vacanciesNum) || vacanciesNum < 1) {
      setFormError('Vacancies must be a whole number of at least 1.');
      return;
    }
    if (
      form.applicationUrl.trim() &&
      !/^https?:\/\/\S+$/i.test(form.applicationUrl.trim())
    ) {
      setFormError('Application link must start with http:// or https://.');
      return;
    }

    const payload: CareerPositionInput = {
      title: form.title.trim(),
      department: form.department.trim(),
      employmentType: form.employmentType,
      location: form.location.trim(),
      workMode: form.workMode,
      vacancies: vacanciesNum,
      experience: form.experience.trim(),
      salaryRange: form.salaryRange.trim(),
      shortDescription: form.shortDescription.trim(),
      description: form.description.trim(),
      responsibilities: form.responsibilitiesText
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean),
      requirements: form.requirementsText
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean),
      applicationInstructions: form.applicationInstructions.trim(),
      applicationUrl: form.applicationUrl.trim(),
      applicationDeadline: form.applicationDeadline.trim() || null,
      status: overrideStatus || form.status,
    };

    setSaving(true);
    try {
      if (editingId) {
        const res = await careerApi.updateAdmin(editingId, payload);
        setPositions((prev) =>
          prev.map((item) => (item.id === editingId ? res.position : item))
        );
        addToast({
          title: 'Position updated',
          description: `${res.position.title} saved (${res.position.status}).`,
          variant: 'success',
        });
      } else {
        const res = await careerApi.createAdmin(payload);
        setPositions((prev) => [res.position, ...prev]);
        addToast({
          title: 'Position created',
          description: `${res.position.title} added as ${res.position.status}.`,
          variant: 'success',
        });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to save position.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (
    pos: CareerPosition,
    nextStatus: JobPositionStatus
  ) => {
    setBusyStatusId(pos.id);
    try {
      const res = await careerApi.updateStatusAdmin(pos.id, nextStatus);
      setPositions((prev) =>
        prev.map((item) => (item.id === pos.id ? res.position : item))
      );
      addToast({
        title: `Status updated to ${nextStatus}`,
        description:
          nextStatus === 'Published'
            ? `${pos.title} is now live on the public Career page.`
            : `${pos.title} is now ${nextStatus.toLowerCase()}.`,
        variant: 'success',
      });
    } catch (err) {
      addToast({
        title: 'Status update failed',
        description:
          err instanceof Error ? err.message : 'Could not update position status.',
        variant: 'error',
      });
    } finally {
      setBusyStatusId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    try {
      const res = await careerApi.deleteAdmin(target.id);
      setPositions((prev) => prev.filter((item) => item.id !== target.id));
      addToast({
        title: 'Position deleted',
        description:
          res.preservedApplications > 0
            ? `${target.title} removed. ${res.preservedApplications} applicant record(s) preserved.`
            : `${target.title} removed from Career listings.`,
        variant: 'success',
      });
    } catch (err) {
      addToast({
        title: 'Delete failed',
        description:
          err instanceof Error ? err.message : 'Unable to delete position.',
        variant: 'error',
      });
    }
  };

  const handleToggleInlineResume = async (app: CareerApplicationRecord) => {
    const existing = inlineResumes[app.id];
    if (existing) {
      setInlineResumes((prev) => ({
        ...prev,
        [app.id]: { ...existing, open: !existing.open },
      }));
      return;
    }
    setLoadingResumeId(app.id);
    try {
      const { blob, mimeType } = await careerApi.fetchApplicationResumeBlob(app.id);
      const blobUrl = URL.createObjectURL(blob);
      setInlineResumes((prev) => ({
        ...prev,
        [app.id]: { blobUrl, mimeType, open: true },
      }));
    } catch (err) {
      addToast({
        title: 'Resume unavailable',
        description:
          err instanceof Error
            ? err.message
            : 'Unable to load resume file for this application.',
        variant: 'error',
      });
    } finally {
      setLoadingResumeId(null);
    }
  };

  const handleViewResume = async (app: CareerApplicationRecord) => {
    setLoadingResumeId(app.id);
    try {
      const { blob, mimeType } = await careerApi.fetchApplicationResumeBlob(app.id);
      const blobUrl = URL.createObjectURL(blob);
      setResumePreview((prev) => {
        if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
        return { app, blobUrl, mimeType };
      });
    } catch (err) {
      addToast({
        title: 'Resume unavailable',
        description:
          err instanceof Error
            ? err.message
            : 'Unable to load resume file for this application.',
        variant: 'error',
      });
    } finally {
      setLoadingResumeId(null);
    }
  };

  const closeResumePreview = () => {
    setResumePreview((prev) => {
      if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return null;
    });
  };

  const openEmailApplicantModal = (app: CareerApplicationRecord) => {
    setEmailAppTarget(app);
    setEmailSubject(`Regarding your application for ${app.positionTitle}`);
    setEmailBody(
      `Hi ${app.name},\n\nThank you for applying for the ${app.positionTitle} position at Aeterna Tech Labs.\n\nBest regards,\nAeterna Tech Labs Hiring Team`
    );
  };

  const handleSendApplicantEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailAppTarget) return;
    setSendingEmail(true);
    try {
      await careerApi.emailApplicationAdmin(emailAppTarget.id, {
        subject: emailSubject.trim(),
        body: emailBody.trim(),
      });
      addToast({
        title: 'Email sent',
        description: `Sent email to ${emailAppTarget.email}.`,
        variant: 'success',
      });
      setEmailAppTarget(null);
    } catch (err) {
      addToast({
        title: 'Email failed',
        description:
          err instanceof Error ? err.message : 'Unable to send email.',
        variant: 'error',
      });
    } finally {
      setSendingEmail(false);
    }
  };

  const confirmDeleteApplication = async () => {
    if (!deleteAppTarget) return;
    const target = deleteAppTarget;
    try {
      await careerApi.deleteApplicationAdmin(target.id);
      setApplications((prev) => prev.filter((item) => item.id !== target.id));
      setPositions((prev) =>
        prev.map((pos) =>
          pos.id === target.jobPositionId
            ? { ...pos, applicantCount: Math.max(0, (pos.applicantCount ?? 1) - 1) }
            : pos
        )
      );
      addToast({
        title: 'Application deleted',
        description: `Removed application from ${target.name}.`,
        variant: 'success',
      });
    } catch (err) {
      addToast({
        title: 'Delete failed',
        description:
          err instanceof Error ? err.message : 'Unable to delete application.',
        variant: 'error',
      });
    }
  };

  const counts = useMemo(() => {
    return {
      total: positions.length,
      published: positions.filter((p) => p.status === 'Published').length,
      draft: positions.filter((p) => p.status === 'Draft').length,
      closed: positions.filter((p) => p.status === 'Closed').length,
    };
  }, [positions]);

  if (!isAuthorizedAdmin) {
    return (
      <div className="rounded-2xl bg-[#FDECE9] border border-[#E8412C] p-6 text-sm text-[#181A17]">
        Administrator permissions are required to manage career positions.
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#181A17]">
            Career Management
          </h2>
          <p className="text-sm text-[#52584D] mt-1">
            Manage job openings displayed on the public Career page.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#E8412C] hover:bg-[#C4301D] text-[#F7F5EF] text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add New Position</span>
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2] p-4">
          <p className="text-xs font-semibold text-[#52584D]">Total Roles</p>
          <p className="font-display text-2xl font-bold text-[#181A17] mt-1 tabular-nums">
            {counts.total}
          </p>
        </div>
        <div className="rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2] p-4">
          <p className="text-xs font-semibold text-[#39462D]">Published (Live)</p>
          <p className="font-display text-2xl font-bold text-[#181A17] mt-1 tabular-nums">
            {counts.published}
          </p>
        </div>
        <div className="rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2] p-4">
          <p className="text-xs font-semibold text-[#52584D]">Drafts</p>
          <p className="font-display text-2xl font-bold text-[#181A17] mt-1 tabular-nums">
            {counts.draft}
          </p>
        </div>
        <div className="rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2] p-4">
          <p className="text-xs font-semibold text-[#52584D]">Applications</p>
          <p className="font-display text-2xl font-bold text-[#181A17] mt-1 tabular-nums">
            {applications.length}
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-[#D8D2C2] pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('positions')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            activeTab === 'positions'
              ? 'bg-[#181A17] text-[#F7F5EF]'
              : 'text-[#52584D] hover:bg-[#EBE6D8]'
          }`}
        >
          Job Positions ({positions.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('applications')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            activeTab === 'applications'
              ? 'bg-[#181A17] text-[#F7F5EF]'
              : 'text-[#52584D] hover:bg-[#EBE6D8]'
          }`}
        >
          Applicant Records ({applications.length})
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl bg-[#FDECE9] border border-[#E8412C] p-4 flex items-center justify-between gap-3 text-sm text-[#181A17]"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-[#E8412C] shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="px-3 py-1.5 rounded-lg bg-[#181A17] text-[#F7F5EF] text-xs font-semibold"
          >
            Retry
          </button>
        </div>
      )}

      {activeTab === 'positions' && (
        <div className="space-y-4">
          {/* Search & Filters */}
          <div className="rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2] p-4 flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-[#52584D] absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by job title, department, or location..."
                className="w-full pl-10 pr-3.5 py-2 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
              />
            </div>

            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              aria-label="Filter by department"
              className="px-3.5 py-2 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
            >
              <option value="all">All Departments</option>
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="px-3.5 py-2 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
            >
              <option value="all">All Statuses</option>
              {STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2] p-10 flex items-center justify-center gap-3 text-sm text-[#52584D]">
              <Loader2 className="w-4 h-4 animate-spin text-[#E8412C]" />
              <span>Loading career positions...</span>
            </div>
          ) : filteredPositions.length === 0 ? (
            <div className="rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2] p-10 text-center space-y-3">
              <Briefcase className="w-8 h-8 text-[#9CAF88] mx-auto" />
              <h3 className="font-display text-lg font-bold text-[#181A17]">
                No job positions found
              </h3>
              <p className="text-sm text-[#52584D] max-w-md mx-auto">
                {positions.length === 0
                  ? 'Add your first open role to publish it dynamically on the Career page.'
                  : 'Try adjusting your search or status filter.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredPositions.map((pos) => (
                <div
                  key={pos.id}
                  className="rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${statusBadgeClass(
                          pos.status
                        )}`}
                      >
                        {pos.status}
                      </span>
                      <span className="text-xs font-semibold text-[#39462D]">
                        {pos.department}
                      </span>
                      <span className="text-xs text-[#52584D]">· {pos.employmentType}</span>
                      <span className="text-xs text-[#52584D]">· {pos.workMode}</span>
                    </div>

                    <h3 className="font-display text-lg font-bold text-[#181A17]">
                      {pos.title}
                    </h3>

                    <p className="text-sm text-[#52584D] line-clamp-2">
                      {pos.shortDescription}
                    </p>

                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#52584D]">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#7E9468]" />
                        {pos.location}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-[#7E9468]" />
                        {pos.vacancies} {pos.vacancies === 1 ? 'vacancy' : 'vacancies'}
                      </span>
                      {pos.applicationDeadline && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-[#E8412C]" />
                          Deadline: {pos.applicationDeadline.slice(0, 10)}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 font-semibold text-[#181A17]">
                        <FileText className="w-3.5 h-3.5 text-[#39462D]" />
                        {pos.applicantCount ?? 0} applicants
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyStatusId === pos.id}
                      onClick={() =>
                        void handleStatusChange(
                          pos,
                          pos.status === 'Published' ? 'Draft' : 'Published'
                        )
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                        pos.status === 'Published'
                          ? 'bg-[#FCFBF8] border-[#D8D2C2] text-[#181A17] hover:bg-[#EBE6D8]'
                          : 'bg-[#E5ECD9] border-[#9CAF88] text-[#39462D] hover:bg-[#9CAF88] hover:text-[#181A17]'
                      }`}
                    >
                      <span>{pos.status === 'Published' ? 'Unpublish' : 'Publish'}</span>
                    </button>

                    {pos.status !== 'Closed' && (
                      <button
                        type="button"
                        disabled={busyStatusId === pos.id}
                        onClick={() => void handleStatusChange(pos, 'Closed')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#F7F5EF] border border-[#D8D2C2] text-[#52584D] hover:bg-[#EBE6D8] transition-colors"
                      >
                        <span>Close</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openEditModal(pos)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] hover:bg-[#EBE6D8] transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(pos)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#FDECE9] border border-[#E8412C]/30 text-[#B82D1B] hover:bg-[#E8412C] hover:text-[#F7F5EF] transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'applications' && (
        <div className="space-y-3">
          {applications.length === 0 ? (
            <div className="rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2] p-10 text-center space-y-2">
              <FileText className="w-8 h-8 text-[#9CAF88] mx-auto" />
              <h3 className="font-display text-lg font-bold text-[#181A17]">
                No applications received yet
              </h3>
              <p className="text-sm text-[#52584D]">
                Applications submitted on the public Career page appear here and remain preserved even if a role is deleted.
              </p>
            </div>
          ) : (
            applications.map((app) => {
              const inline = inlineResumes[app.id];
              return (
                <div
                  key={app.id}
                  className="rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2] p-5 space-y-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="px-2.5 py-0.5 rounded-full font-semibold bg-[#E5ECD9] text-[#39462D] border border-[#9CAF88]">
                          {app.positionTitle}
                        </span>
                        {app.department && (
                          <span className="text-[#52584D]">{app.department}</span>
                        )}
                        <span className="text-[#52584D]">
                          · Submitted {app.submittedAt ? app.submittedAt.slice(0, 10) : '—'}
                        </span>
                      </div>

                      <h3 className="font-display text-lg font-bold text-[#181A17]">
                        {app.name}
                      </h3>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-[#52584D]">
                        <span>{app.email}</span>
                        <span>·</span>
                        <span>{app.phone}</span>
                      </div>

                      {app.coverNote && (
                        <p className="text-sm text-[#52584D] pt-1">{app.coverNote}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEmailApplicantModal(app)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#E5ECD9] border border-[#9CAF88] text-[#39462D] hover:bg-[#9CAF88] hover:text-[#181A17] transition-colors"
                      >
                        <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Email</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteAppTarget(app)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#FDECE9] border border-[#E8412C]/30 text-[#B82D1B] hover:bg-[#E8412C] hover:text-[#F7F5EF] transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>

                  {/* Direct Resume Bar on Application */}
                  <div className="rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs">
                        <FileText className="w-4 h-4 text-[#39462D] shrink-0" />
                        {app.hasResumeFile ? (
                          <button
                            type="button"
                            disabled={loadingResumeId === app.id}
                            onClick={() => void handleToggleInlineResume(app)}
                            className="font-semibold text-[#181A17] hover:text-[#E8412C] underline decoration-[#9CAF88] underline-offset-2 transition-colors text-left"
                          >
                            {app.resumeFileName}
                          </button>
                        ) : (
                          <span className="font-semibold text-[#181A17]">
                            {app.resumeFileName}
                          </span>
                        )}
                        <span className="text-[#52584D]">
                          ({app.resumeFileSizeKb} KB)
                        </span>
                      </div>

                      {app.hasResumeFile ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={loadingResumeId === app.id}
                            onClick={() => void handleToggleInlineResume(app)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#181A17] text-[#F7F5EF] hover:bg-[#E8412C] transition-colors disabled:opacity-50"
                          >
                            {loadingResumeId === app.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            <span>
                              {inline?.open ? 'Hide Resume' : 'Show Resume'}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={loadingResumeId === app.id}
                            onClick={() => void handleViewResume(app)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FCFBF8] border border-[#D8D2C2] text-[#181A17] hover:bg-[#EBE6D8] transition-colors disabled:opacity-50"
                          >
                            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Full View</span>
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-[#52584D]">
                          Metadata only (submit a fresh application on /career to attach file)
                        </span>
                      )}
                    </div>

                    {inline?.open && (
                      <div className="space-y-2 pt-2 border-t border-[#D8D2C2]">
                        {inline.mimeType.includes('pdf') ? (
                          <iframe
                            src={inline.blobUrl}
                            title={`Resume for ${app.name}`}
                            className="w-full h-[460px] rounded-xl border border-[#D8D2C2] bg-[#FCFBF8]"
                          />
                        ) : (
                          <p className="text-xs text-[#52584D]">
                            In-browser preview is supported for PDF files. Use Download Resume below to open this document.
                          </p>
                        )}
                        <div className="flex justify-end">
                          <a
                            href={inline.blobUrl}
                            download={app.resumeFileName}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D]"
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Download {app.resumeFileName}</span>
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Add / Edit Position Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Job Position' : 'Add New Job Position'}
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleSave} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
          {formError && (
            <div
              role="alert"
              className="rounded-xl bg-[#FDECE9] border border-[#E8412C] p-3 flex items-center gap-2 text-xs text-[#181A17]"
            >
              <AlertCircle className="w-4 h-4 text-[#E8412C] shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Job Title <span className="text-[#E8412C]">*</span>
              </label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="e.g. Senior Full-Stack Engineer"
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Department <span className="text-[#E8412C]">*</span>
              </label>
              <input
                type="text"
                required
                value={form.department}
                onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                placeholder="e.g. Engineering, Product & Design"
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Employment Type
              </label>
              <select
                value={form.employmentType}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    employmentType: e.target.value as EmploymentType,
                  }))
                }
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17]"
              >
                {EMPLOYMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Work Mode
              </label>
              <select
                value={form.workMode}
                onChange={(e) =>
                  setForm((f) => ({ ...f, workMode: e.target.value as WorkMode }))
                }
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17]"
              >
                {WORK_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    status: e.target.value as JobPositionStatus,
                  }))
                }
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17]"
              >
                {STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Job Location <span className="text-[#E8412C]">*</span>
              </label>
              <input
                type="text"
                required
                value={form.location}
                onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                placeholder="e.g. Pune / Remote"
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Vacancies
              </label>
              <input
                type="number"
                min={1}
                required
                value={form.vacancies}
                onChange={(e) => setForm((f) => ({ ...f, vacancies: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Experience
              </label>
              <input
                type="text"
                value={form.experience}
                onChange={(e) => setForm((f) => ({ ...f, experience: e.target.value }))}
                placeholder="e.g. 2-4 years"
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Salary Range (Optional)
              </label>
              <input
                type="text"
                value={form.salaryRange}
                onChange={(e) => setForm((f) => ({ ...f, salaryRange: e.target.value }))}
                placeholder="e.g. ₹8L – ₹14L / year"
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Application Deadline
              </label>
              <input
                type="date"
                value={form.applicationDeadline}
                onChange={(e) =>
                  setForm((f) => ({ ...f, applicationDeadline: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#181A17] mb-1">
              Short Description <span className="text-[#E8412C]">*</span>
            </label>
            <textarea
              rows={2}
              required
              value={form.shortDescription}
              onChange={(e) =>
                setForm((f) => ({ ...f, shortDescription: e.target.value }))
              }
              placeholder="Concise summary displayed on the Career card..."
              className="w-full px-3 py-2 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#181A17] mb-1">
              Full Job Description
            </label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Detailed overview of the role and team..."
              className="w-full px-3 py-2 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Responsibilities (one per line)
              </label>
              <textarea
                rows={4}
                value={form.responsibilitiesText}
                onChange={(e) =>
                  setForm((f) => ({ ...f, responsibilitiesText: e.target.value }))
                }
                placeholder="Build scalable APIs&#10;Collaborate with product designers"
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Required Skills &amp; Qualifications (one per line)
              </label>
              <textarea
                rows={4}
                value={form.requirementsText}
                onChange={(e) =>
                  setForm((f) => ({ ...f, requirementsText: e.target.value }))
                }
                placeholder="Proficiency in React & TypeScript&#10;Experience with Node.js and MongoDB"
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Application Instructions
              </label>
              <input
                type="text"
                value={form.applicationInstructions}
                onChange={(e) =>
                  setForm((f) => ({ ...f, applicationInstructions: e.target.value }))
                }
                placeholder="e.g. Include GitHub or portfolio link"
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                External Application Link (Optional)
              </label>
              <div className="relative">
                <input
                  type="url"
                  value={form.applicationUrl}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, applicationUrl: e.target.value }))
                  }
                  placeholder="https://..."
                  className="w-full px-3 py-2 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17]"
                />
                <ExternalLink className="w-3.5 h-3.5 text-[#52584D] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-4 border-t border-[#D8D2C2]">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-[#181A17] bg-[#FCFBF8] border border-[#D8D2C2] rounded-xl hover:bg-[#EBE6D8]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={(e) => void handleSave(e, 'Draft')}
              className="px-4 py-2 text-sm font-semibold rounded-xl text-[#181A17] bg-[#F7F5EF] border border-[#D8D2C2] hover:bg-[#EBE6D8] disabled:opacity-60"
            >
              Save as Draft
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={(e) => void handleSave(e, 'Published')}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold rounded-xl text-[#F7F5EF] bg-[#E8412C] hover:bg-[#C4301D] disabled:opacity-60"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{editingId ? 'Save & Publish' : 'Publish'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
        title="Delete Job Position"
        description={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.title}"? It will be removed from the public Career page immediately, while existing applicant records remain safely preserved.`
            : ''
        }
        confirmLabel="Delete Position"
        destructive
      />

      <ConfirmDialog
        open={Boolean(deleteAppTarget)}
        onClose={() => setDeleteAppTarget(null)}
        onConfirm={() => void confirmDeleteApplication()}
        title="Delete Job Application"
        description={
          deleteAppTarget
            ? `Are you sure you want to permanently delete the application from "${deleteAppTarget.name}" for "${deleteAppTarget.positionTitle}"?`
            : ''
        }
        confirmLabel="Delete Application"
        destructive
      />

      {/* Resume Viewer Modal */}
      <Modal
        open={Boolean(resumePreview)}
        onClose={closeResumePreview}
        title={
          resumePreview
            ? `Resume — ${resumePreview.app.name} (${resumePreview.app.resumeFileName})`
            : 'Resume Preview'
        }
        maxWidthClass="max-w-4xl"
      >
        {resumePreview && (
          <div className="space-y-4">
            {resumePreview.mimeType.includes('pdf') ? (
              <iframe
                src={resumePreview.blobUrl}
                title={`Resume for ${resumePreview.app.name}`}
                className="w-full h-[65vh] rounded-xl border border-[#D8D2C2] bg-[#F7F5EF]"
              />
            ) : (
              <div className="rounded-xl border border-[#D8D2C2] bg-[#F7F5EF] p-6 text-center space-y-2">
                <FileText className="w-8 h-8 text-[#39462D] mx-auto" />
                <p className="text-sm font-semibold text-[#181A17]">
                  {resumePreview.app.resumeFileName}
                </p>
                <p className="text-xs text-[#52584D]">
                  In-browser preview is available for PDF files. Click Download Resume below to open this document.
                </p>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#D8D2C2]">
              <button
                type="button"
                onClick={closeResumePreview}
                className="px-4 py-2 text-sm font-medium text-[#181A17] bg-[#FCFBF8] border border-[#D8D2C2] rounded-xl hover:bg-[#EBE6D8]"
              >
                Close
              </button>
              <a
                href={resumePreview.blobUrl}
                download={resumePreview.app.resumeFileName}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D]"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Download Resume</span>
              </a>
            </div>
          </div>
        )}
      </Modal>

      {/* Email Applicant Modal */}
      <Modal
        open={Boolean(emailAppTarget)}
        onClose={() => setEmailAppTarget(null)}
        title={
          emailAppTarget ? `Email ${emailAppTarget.name}` : 'Email Applicant'
        }
        maxWidthClass="max-w-xl"
      >
        {emailAppTarget && (
          <form onSubmit={handleSendApplicantEmail} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Recipient
              </label>
              <input
                type="text"
                readOnly
                value={emailAppTarget.email}
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#EBE6D8]/60 border border-[#D8D2C2] text-[#52584D]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Subject <span className="text-[#E8412C]">*</span>
              </label>
              <input
                type="text"
                required
                value={emailSubject}
                onChange={(e) => setEmailSubject(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Message <span className="text-[#E8412C]">*</span>
              </label>
              <textarea
                rows={6}
                required
                value={emailBody}
                onChange={(e) => setEmailBody(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
              />
            </div>
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#D8D2C2]">
              <button
                type="button"
                onClick={() => setEmailAppTarget(null)}
                className="px-4 py-2 text-sm font-medium text-[#181A17] bg-[#FCFBF8] border border-[#D8D2C2] rounded-xl hover:bg-[#EBE6D8]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sendingEmail}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold rounded-xl text-[#F7F5EF] bg-[#E8412C] hover:bg-[#C4301D] disabled:opacity-60"
              >
                {sendingEmail ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Sending...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Send Email</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
