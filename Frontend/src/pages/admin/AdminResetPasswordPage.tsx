import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
} from 'lucide-react';
import { BrandMark } from '../../components/ui/BrandMark';
import { apiRequest } from '../../services/apiClient';
import { useToast } from '../../components/ui/ToastContext';

export function AdminResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { addToast } = useToast();

  const token = searchParams.get('token') || '';
  const email = searchParams.get('email') || '';

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const linkMissing = !token.trim() || !email.trim();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (newPassword.length < 8) {
      setErrorMsg('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          token: token.trim(),
          newPassword,
        }),
      });
      setDone(true);
      addToast({
        title: 'Password updated',
        description: 'You can now sign in with your new password.',
        variant: 'success',
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'This reset link is invalid or has expired.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh w-full bg-[#F7F5EF] text-[#181A17] flex flex-col lg:flex-row">
      {/* Left Brand Column */}
      <div className="lg:w-5/12 bg-[#181A17] text-[#F7F5EF] p-8 sm:p-12 lg:p-14 flex flex-col justify-between gap-10">
        <div className="flex items-center justify-between gap-4">
          <BrandMark tone="light" />
          <Link
            to="/admin/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9CAF88] hover:text-[#F7F5EF] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Sign In</span>
          </Link>
        </div>

        <div className="space-y-5 max-w-md">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#39462D] text-[#9CAF88] text-xs font-semibold">
            <ShieldCheck className="w-4 h-4 text-[#E8412C]" aria-hidden="true" />
            <span>Administrator Account Recovery</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance">
            Set a New Admin Password
          </h1>
          <p className="text-sm sm:text-base text-[#F7F5EF]/80 leading-relaxed">
            Use this one-time recovery link to securely replace your administrator password. Links
            expire automatically after 15 minutes.
          </p>
        </div>

        <div className="rounded-2xl bg-[#272B24] border border-[#9CAF88]/25 p-5 space-y-2 text-xs text-[#F7F5EF]/80">
          <p className="font-bold text-[#9CAF88]">Security Note</p>
          <p className="leading-relaxed">
            Choose a strong password of at least 8 characters. Once saved, this reset link cannot
            be reused.
          </p>
        </div>
      </div>

      {/* Right Reset Card */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-14 bg-[#E5ECD9]/60">
        <div className="w-full max-w-md rounded-3xl bg-[#FCFBF8] border border-[#D8D2C2] shadow-sm overflow-hidden">
          <div className="px-7 py-6 bg-[#9CAF88] border-b border-[#7E9468]/40 text-[#181A17]">
            <h2 className="font-display text-2xl font-bold">Reset Password</h2>
            <p className="text-xs text-[#181A17]/80 mt-1">
              {email ? `Recovering account: ${email}` : 'Enter your new administrator password.'}
            </p>
          </div>

          <div className="p-7">
            {done ? (
              <div className="space-y-5">
                <div className="rounded-xl bg-[#E5ECD9] border border-[#7E9468] p-4 flex items-start gap-3 text-sm text-[#181A17]">
                  <CheckCircle2 className="w-5 h-5 text-[#39462D] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Password Reset Successful</p>
                    <p className="text-xs text-[#39462D] mt-1">
                      Your administrator password has been updated. You can now sign in.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/admin/login')}
                  className="w-full px-5 py-3.5 rounded-xl text-sm font-bold text-[#F7F5EF] bg-[#181A17] hover:bg-[#39462D] transition-colors"
                >
                  Go to Admin Sign In
                </button>
              </div>
            ) : linkMissing ? (
              <div className="space-y-5">
                <div
                  role="alert"
                  className="rounded-xl bg-[#FDECE9] border border-[#E8412C] p-4 flex items-start gap-2.5 text-xs text-[#181A17]"
                >
                  <AlertCircle className="w-4 h-4 text-[#E8412C] shrink-0 mt-0.5" />
                  <span>
                    This reset link is missing required details. Please request a fresh password
                    reset email from the Sign In page.
                  </span>
                </div>
                <Link
                  to="/admin/login"
                  className="w-full inline-flex items-center justify-center px-5 py-3.5 rounded-xl text-sm font-bold text-[#F7F5EF] bg-[#181A17] hover:bg-[#39462D] transition-colors"
                >
                  Return to Sign In
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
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
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showNew ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 8 characters"
                      className="w-full px-4 py-3 pr-11 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNew((p) => !p)}
                      aria-label={showNew ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#52584D] hover:text-[#181A17] p-1"
                    >
                      {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#181A17] mb-1.5">
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirm ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="w-full px-4 py-3 pr-11 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((p) => !p)}
                      aria-label={showConfirm ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#52584D] hover:text-[#181A17] p-1"
                    >
                      {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl text-sm font-bold text-[#F7F5EF] bg-[#E8412C] hover:bg-[#C4301D] transition-colors disabled:opacity-60"
                >
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                  <span>{submitting ? 'Updating Password...' : 'Save New Password'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
