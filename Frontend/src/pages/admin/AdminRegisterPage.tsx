import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, KeyRound, ShieldCheck, UserCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCrm } from '../../context/CrmContext';
import { BrandMark } from '../../components/ui/BrandMark';
import { useToast } from '../../components/ui/ToastContext';
import { AdminUser } from '../../types/crm';

export function AdminRegisterPage() {
  const { adminUser, registerWithInvite } = useAuth();
  const { markInvitationUsed, submitRegistrationRequest } = useCrm();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'invite' | 'approval'>('invite');

  // Invite flow
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Approval request flow
  const [reqName, setReqName] = useState('');
  const [reqEmail, setReqEmail] = useState('');
  const [reqRole, setReqRole] = useState<AdminUser['role']>('Operations Manager');
  const [reqReason, setReqReason] = useState('');
  const [reqSubmitted, setReqSubmitted] = useState(false);

  if (adminUser) {
    return <Navigate to="/admin" replace />;
  }

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    const res = await registerWithInvite({
      name,
      email,
      password,
      inviteCode,
    });
    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Invitation validation failed.');
      return;
    }
    markInvitationUsed(inviteCode, {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      role: res.assignedRole || 'Research Lead',
    });
    addToast({
      title: 'Administrator account activated',
      description: `Account created (${res.assignedRole}). Please sign in.`,
      variant: 'success',
    });
    navigate('/admin/login');
  };

  const handleApprovalRequest = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!reqName.trim() || !reqEmail.trim() || !reqReason.trim()) {
      setErrorMsg('Please complete all approval request fields.');
      return;
    }
    submitRegistrationRequest({
      name: reqName.trim(),
      email: reqEmail.trim().toLowerCase(),
      requestedRole: reqRole,
      reason: reqReason.trim(),
    });
    setReqSubmitted(true);
    addToast({
      title: 'Access approval request submitted',
      description: 'Visible under Settings → Admin Accounts for Principal Admin approval.',
      variant: 'info',
    });
  };

  return (
    <div className="min-h-dvh w-full bg-[#F7F5EF] text-[#181A17] flex flex-col lg:flex-row">
      {/* Left Brand Panel */}
      <div className="lg:w-5/12 bg-[#181A17] text-[#F7F5EF] p-8 sm:p-12 lg:p-14 flex flex-col justify-between gap-10">
        <div className="flex items-center justify-between gap-4">
          <BrandMark tone="light" />
          <Link
            to="/admin/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9CAF88] hover:text-[#F7F5EF] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Admin Sign In</span>
          </Link>
        </div>

        <div className="space-y-5 max-w-md">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#39462D] text-[#9CAF88] text-xs font-semibold">
            <ShieldCheck className="w-4 h-4 text-[#E8412C]" aria-hidden="true" />
            <span>Controlled Admin Onboarding</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
            Invitation &amp; Approval-Based Registration
          </h1>
          <p className="text-sm sm:text-base text-[#F7F5EF]/80 leading-relaxed">
            Unrestricted public sign-ups are disabled. Register with an administrator invitation
            code or submit an approval request for Principal Admin review.
          </p>
        </div>

        <div className="rounded-2xl bg-[#272B24] border border-[#9CAF88]/25 p-5 text-xs text-[#F7F5EF]/85 space-y-1.5">
          <p className="font-bold text-[#9CAF88]">Demo Invitation Code</p>
          <p>
            Active sample code: <code className="font-mono text-[#E8412C]">AET-INV-2026</code>
          </p>
        </div>
      </div>

      {/* Right Card */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-14 bg-[#E5ECD9]/60">
        <div className="w-full max-w-md rounded-3xl bg-[#FCFBF8] border border-[#D8D2C2] overflow-hidden shadow-sm">
          <div className="px-7 py-6 bg-[#9CAF88] border-b border-[#7E9468]/40 text-[#181A17]">
            <h2 className="font-display text-2xl font-bold">Admin Access</h2>
            <div className="mt-3 grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#181A17]/10">
              <button
                type="button"
                onClick={() => {
                  setMode('invite');
                  setErrorMsg(null);
                }}
                className={`py-2 text-xs font-bold rounded-lg transition-colors ${
                  mode === 'invite'
                    ? 'bg-[#181A17] text-[#F7F5EF]'
                    : 'text-[#181A17] hover:bg-[#FCFBF8]/60'
                }`}
              >
                Use Invite Code
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('approval');
                  setErrorMsg(null);
                }}
                className={`py-2 text-xs font-bold rounded-lg transition-colors ${
                  mode === 'approval'
                    ? 'bg-[#181A17] text-[#F7F5EF]'
                    : 'text-[#181A17] hover:bg-[#FCFBF8]/60'
                }`}
              >
                Request Approval
              </button>
            </div>
          </div>

          <div className="p-7">
            {errorMsg && (
              <div
                role="alert"
                className="mb-4 rounded-xl bg-[#FDECE9] border border-[#E8412C] p-3.5 flex items-start gap-2.5 text-xs text-[#181A17]"
              >
                <AlertCircle className="w-4 h-4 text-[#E8412C] shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {mode === 'invite' ? (
              <form onSubmit={handleInviteSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-[#181A17] mb-1.5">
                    Invitation Code
                  </label>
                  <input
                    type="text"
                    required
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    placeholder="AET-INV-2026"
                    className="w-full px-4 py-2.5 text-sm font-mono rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#181A17] mb-1.5">Full Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Priya Iyer"
                    className="w-full px-4 py-2.5 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#181A17] mb-1.5">Work Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="priya@aeternatechlabs.com"
                    className="w-full px-4 py-2.5 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#181A17] mb-1.5">
                    Password (min 8 characters)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a secure password"
                    className="w-full px-4 py-2.5 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-bold text-[#F7F5EF] bg-[#E8412C] hover:bg-[#C4301D] transition-colors"
                >
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                  <span>Activate Admin Account</span>
                </button>
              </form>
            ) : reqSubmitted ? (
              <div className="space-y-4">
                <div className="rounded-xl bg-[#E5ECD9] border border-[#7E9468] p-4 flex items-start gap-3 text-sm text-[#181A17]">
                  <CheckCircle2 className="w-5 h-5 text-[#39462D] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Approval Request Queued</p>
                    <p className="text-xs text-[#39462D] mt-1">
                      A Principal Admin can approve your request in Settings → Admin Accounts.
                    </p>
                  </div>
                </div>
                <Link
                  to="/admin/login"
                  className="block w-full text-center px-4 py-3 rounded-xl text-sm font-bold bg-[#181A17] text-[#F7F5EF]"
                >
                  Return to Admin Sign In
                </Link>
              </div>
            ) : (
              <form onSubmit={handleApprovalRequest} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-[#181A17] mb-1.5">Full Name</label>
                  <input
                    type="text"
                    required
                    value={reqName}
                    onChange={(e) => setReqName(e.target.value)}
                    placeholder="Your name"
                    className="w-full px-4 py-2.5 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#181A17] mb-1.5">Work Email</label>
                  <input
                    type="email"
                    required
                    value={reqEmail}
                    onChange={(e) => setReqEmail(e.target.value)}
                    placeholder="name@aeternatechlabs.com"
                    className="w-full px-4 py-2.5 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#181A17] mb-1.5">
                    Requested Role
                  </label>
                  <select
                    value={reqRole}
                    onChange={(e) => setReqRole(e.target.value as AdminUser['role'])}
                    className="w-full px-4 py-2.5 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
                  >
                    <option value="Research Lead">Research Lead</option>
                    <option value="Operations Manager">Operations Manager</option>
                    <option value="Principal Admin">Principal Admin</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#181A17] mb-1.5">
                    Reason for Access
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={reqReason}
                    onChange={(e) => setReqReason(e.target.value)}
                    placeholder="Briefly describe your team role..."
                    className="w-full px-4 py-2.5 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-bold text-[#F7F5EF] bg-[#E8412C] hover:bg-[#C4301D] transition-colors"
                >
                  <UserCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Submit Approval Request</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
