import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { BrandMark } from '../../components/ui/BrandMark';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/ToastContext';
import { apiRequest } from '../../services/apiClient';

export function AdminLoginPage() {
  const { adminUser, login } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [resetSending, setResetSending] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  if (adminUser) {
    return <Navigate to="/admin" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    const res = await login(email, password);
    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Authentication failed.');
      return;
    }
    addToast({
      title: 'Signed in to Admin Dashboard',
      description: 'Authenticated session started.',
      variant: 'success',
    });
    navigate('/admin');
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = resetEmail.trim().toLowerCase();
    if (!cleaned || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      setResetError('Please enter a valid email address.');
      return;
    }
    setResetError(null);
    setResetSending(true);
    try {
      await apiRequest('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: cleaned }),
      });
      setResetSent(true);
      addToast({
        title: 'Reset email requested',
        description: `Check ${cleaned} for your password reset link.`,
        variant: 'success',
      });
    } catch (err) {
      setResetError(
        err instanceof Error
          ? err.message
          : 'Failed to send password reset email. Please try again.',
      );
    } finally {
      setResetSending(false);
    }
  };

  return (
    <div className="min-h-dvh w-full bg-[#F7F5EF] text-[#181A17] flex flex-col lg:flex-row">
      {/* Left Brand Column */}
      <div className="lg:w-5/12 bg-[#181A17] text-[#F7F5EF] p-8 sm:p-12 lg:p-14 flex flex-col justify-between gap-10">
        <div className="flex items-center justify-between gap-4">
          <BrandMark tone="light" />
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9CAF88] hover:text-[#F7F5EF] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Public Site</span>
          </Link>
        </div>

        <div className="space-y-5 max-w-md">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#39462D] text-[#9CAF88] text-xs font-semibold">
            <ShieldCheck className="w-4 h-4 text-[#E8412C]" aria-hidden="true" />
            <span>Private Administrator Workspace</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance">
            Aeterna Tech Labs CRM &amp; Delivery Console
          </h1>
          <p className="text-sm sm:text-base text-[#F7F5EF]/80 leading-relaxed">
            Manage organisation discovery, research verification, Google Calendar scheduling,
            prospect calls, outreach emails, and Aeterna One CRM transfers from one unified shell.
          </p>
        </div>

        <div className="rounded-2xl bg-[#272B24] border border-[#9CAF88]/25 p-5 space-y-2 text-xs text-[#F7F5EF]/80">
          <p className="font-bold text-[#9CAF88]">Access &amp; Demonstration Notice</p>
          <p className="leading-relaxed">
            Admin accounts require invitation or Principal Admin approval. Public visitors cannot
            self-register without authorization.
          </p>
        </div>
      </div>

      {/* Right Login Card */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-14 bg-[#E5ECD9]/60">
        <div className="w-full max-w-md rounded-3xl bg-[#FCFBF8] border border-[#D8D2C2] shadow-sm overflow-hidden">
          <div className="px-7 py-6 bg-[#9CAF88] border-b border-[#7E9468]/40 text-[#181A17]">
            <h2 className="font-display text-2xl font-bold">Admin Sign In</h2>
            <p className="text-xs text-[#181A17]/80 mt-1">
              Authorised personnel only — enter your administrator credentials.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="p-7 space-y-5">
            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl bg-[#FDECE9] border border-[#E8412C] p-3.5 flex items-start gap-2.5 text-xs text-[#181A17]"
              >
                <AlertCircle className="w-4 h-4 text-[#E8412C] shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1.5">
                Administrator Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@aeternatechlabs.com"
                className="w-full px-4 py-3 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-[#181A17]">Password</label>
                <button
                  type="button"
                  onClick={() => {
                    setResetEmail(email);
                    setResetSent(false);
                    setResetError(null);
                    setForgotOpen(true);
                  }}
                  className="text-xs font-semibold text-[#E8412C] hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full px-4 py-3 pr-11 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((p) => !p)}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#52584D] hover:text-[#181A17] p-1"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl text-sm font-bold text-[#F7F5EF] bg-[#E8412C] hover:bg-[#C4301D] transition-colors disabled:opacity-60"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
              <span>{submitting ? 'Signing In...' : 'Sign In to Dashboard'}</span>
            </button>

            <div className="pt-4 border-t border-[#D8D2C2] flex items-center justify-between text-xs text-[#52584D]">
              <span>Have an invitation code?</span>
              <Link to="/admin/register" className="font-bold text-[#181A17] hover:text-[#E8412C]">
                Invite / Request Access
              </Link>
            </div>
          </form>
        </div>
      </div>

      {/* Forgot Password Modal */}
      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Reset Administrator Password"
        subtitle="We will send a one-time recovery link to your registered email via Resend"
        maxWidthClass="max-w-md"
      >
        {resetSent ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-[#E5ECD9] border border-[#7E9468] p-4 flex items-start gap-3 text-sm text-[#181A17]">
              <CheckCircle2 className="w-5 h-5 text-[#39462D] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Password Reset Link Sent</p>
                <p className="text-xs text-[#39462D] mt-1">
                  If an active administrator account exists for{' '}
                  <span className="font-mono font-semibold">{resetEmail}</span>, a reset link
                  (valid for 15 minutes) has been sent. Please check your inbox and spam folder.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setForgotOpen(false)}
              className="w-full px-4 py-2.5 rounded-xl text-sm font-bold text-[#F7F5EF] bg-[#181A17] hover:bg-[#39462D]"
            >
              Return to Sign In
            </button>
          </div>
        ) : (
          <form onSubmit={handleForgotSubmit} className="space-y-4">
            {resetError && (
              <div
                role="alert"
                className="rounded-xl bg-[#FDECE9] border border-[#E8412C] p-3 flex items-start gap-2 text-xs text-[#181A17]"
              >
                <AlertCircle className="w-4 h-4 text-[#E8412C] shrink-0 mt-0.5" />
                <span>{resetError}</span>
              </div>
            )}
            <p className="text-xs text-[#52584D] leading-relaxed">
              Enter your registered administrator email address to receive a password reset link.
            </p>
            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1.5">
                Administrator Email
              </label>
              <input
                type="email"
                required
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="admin@aeternatechlabs.com"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-[#D8D2C2] bg-[#FCFBF8]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={resetSending}
                className="px-4 py-2 text-xs font-bold rounded-lg bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D] disabled:opacity-60"
              >
                {resetSending ? 'Sending...' : 'Send Reset Link'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
