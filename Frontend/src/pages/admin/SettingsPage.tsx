import React, { useState } from 'react';
import {
  Calendar,
  Check,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCrm } from '../../context/CrmContext';
import { AdminUser, BrandToneKey, IntegrationSettings } from '../../types/crm';
import { StatusIndicator } from '../../components/ui/StatusIndicator';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/ToastContext';
import { apiRequest } from '../../services/apiClient';
import { IntelligenceHub } from '../../components/admin/intelligence/IntelligenceHub';

type SettingsSection = 'profile' | 'security' | 'integrations' | 'team' | 'sources';

export function SettingsPage() {
  const { adminUser, updateProfile } = useAuth();
  const {
    admins,
    invitations,
    registrationRequests,
    teamCalendars,
    settings,
    createInvitation,
    revokeInvitation,
    reviewRegistrationRequest,
    updateAdminRole,
    toggleAdminAccess,
    toggleTeamCalendarConnection,
    addTeamCalendarMember,
    removeTeamCalendarMember,
    calcomConnected,
    syncCalcomNow,
    sendEmail,
    updateSettings,
  } = useCrm();
  const { addToast } = useToast();

  const [section, setSection] = useState<SettingsSection>('profile');

  // Admin Profile & Password
  const [profileName, setProfileName] = useState(adminUser?.name || '');
  const [profileEmail, setProfileEmail] = useState(adminUser?.email || '');
  const [avatarTone, setAvatarTone] = useState<BrandToneKey>('coral');
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);

  // Invite Admin & Confirmations
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<AdminUser['role']>('Research Lead');
  const [revokeTargetId, setRevokeTargetId] = useState<string | null>(null);

  // Integrations actions
  const [newCalName, setNewCalName] = useState('');
  const [newCalEmail, setNewCalEmail] = useState('');
  const [syncingCal, setSyncingCal] = useState(false);
  const [sendingTestMail, setSendingTestMail] = useState(false);
  const [testingCrm, setTestingCrm] = useState(false);

  const navItems: Array<{ key: SettingsSection; label: string; icon: typeof User }> = [
    { key: 'profile', label: 'Profile', icon: User },
    { key: 'security', label: 'Security', icon: KeyRound },
    { key: 'integrations', label: 'Integrations', icon: Link2 },
    { key: 'team', label: 'Team & Admins', icon: Users },
    { key: 'sources', label: 'Data Sources', icon: Database },
  ];

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name: profileName.trim(),
          email: profileEmail.trim(),
        }),
      });
      updateProfile(profileName.trim(), profileEmail.trim());
      addToast({
        title: 'Profile saved',
        description: 'Your name and email have been updated.',
        variant: 'success',
      });
    } catch (err) {
      addToast({
        title: 'Could not save profile',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  const handlePasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPw || newPw.length < 8) {
      addToast({
        title: 'Check password length',
        description: 'Enter your current password and a new password of at least 8 characters.',
        variant: 'error',
      });
      return;
    }
    try {
      await apiRequest('/api/auth/password', {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword: currentPw, newPassword: newPw }),
      });
      setCurrentPw('');
      setNewPw('');
      addToast({
        title: 'Password updated',
        description: 'Use your new password next time you sign in.',
        variant: 'success',
      });
    } catch (err) {
      addToast({
        title: 'Could not update password',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    const inv = await createInvitation(inviteEmail, inviteRole);
    if (inv.apiError) {
      addToast({
        title: 'Failed to send invite',
        description: inv.apiError,
        variant: 'error',
      });
      return;
    }
    setInviteEmail('');
    if (inv.emailSent) {
      addToast({
        title: 'Invitation emailed',
        description: `Sent invite code ${inv.code} to ${inv.email}.`,
        variant: 'success',
      });
    } else {
      addToast({
        title: 'Invite created (email not sent)',
        description: inv.emailError || `Code ${inv.code} generated for ${inv.email}.`,
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-6 w-full">
      <div>
        <h2 className="font-display text-2xl font-bold text-[#181A17]">Settings</h2>
        <p className="text-sm text-[#52584D] mt-1">
          Manage your account, integrations, team access, and data sources.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Sub-menu */}
        <nav
          aria-label="Settings sections"
          className="lg:col-span-3 rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] p-2 flex lg:flex-col gap-1 overflow-x-auto"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setSection(item.key)}
                className={`min-h-[44px] lg:min-h-[40px] flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#E5ECD9] text-[#39462D] font-semibold'
                    : 'text-[#52584D] hover:bg-[#F7F5EF] hover:text-[#181A17]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Section Content */}
        <div className="lg:col-span-9 space-y-6">
          {section === 'profile' && (
            <section className="rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] p-6 space-y-5 w-full">
              <div className="flex items-center justify-between border-b border-[#D8D2C2] pb-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-[#181A17]">Your profile</h3>
                  <p className="text-xs text-[#52584D]">Update your display name and email</p>
                </div>
                <div
                  className={`w-10 h-10 rounded-lg flex items-center justify-center font-bold text-sm ${
                    avatarTone === 'coral'
                      ? 'bg-[#E8412C] text-[#F7F5EF]'
                      : avatarTone === 'sage'
                      ? 'bg-[#9CAF88] text-[#181A17]'
                      : 'bg-[#181A17] text-[#F7F5EF]'
                  }`}
                >
                  {(profileName || 'A').charAt(0)}
                </div>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#181A17] mb-1">
                    Full name
                  </label>
                  <input
                    type="text"
                    required
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    className="w-full min-h-[40px] px-3.5 py-2 text-sm rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#181A17] mb-1">
                    Email address
                  </label>
                  <input
                    type="email"
                    required
                    value={profileEmail}
                    onChange={(e) => setProfileEmail(e.target.value)}
                    className="w-full min-h-[40px] px-3.5 py-2 text-sm rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
                  />
                </div>
                <div>
                  <span className="block text-xs font-semibold text-[#181A17] mb-1.5">
                    Avatar colour
                  </span>
                  <div className="flex gap-2">
                    {(['coral', 'sage', 'charcoal'] as BrandToneKey[]).map((tone) => (
                      <button
                        key={tone}
                        type="button"
                        onClick={() => setAvatarTone(tone)}
                        className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                          avatarTone === tone
                            ? 'border-[#39462D] bg-[#E5ECD9] text-[#39462D] font-semibold'
                            : 'border-[#D8D2C2] bg-[#F7F5EF] text-[#52584D]'
                        }`}
                      >
                        {tone.charAt(0).toUpperCase() + tone.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 py-2 rounded-lg text-sm font-semibold bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D]"
                >
                  Save profile
                </button>
              </form>
            </section>
          )}

          {section === 'security' && (
            <section className="rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] p-6 space-y-5 w-full">
              <div className="border-b border-[#D8D2C2] pb-3">
                <h3 className="font-display text-lg font-bold text-[#181A17]">Change password</h3>
                <p className="text-xs text-[#52584D]">
                  Use at least 8 characters with letters and numbers
                </p>
              </div>
              <form onSubmit={handlePasswordUpdate} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#181A17] mb-1">
                    Current password
                  </label>
                  <div className="relative">
                    <input
                      type={showCurrentPw ? 'text' : 'password'}
                      value={currentPw}
                      onChange={(e) => setCurrentPw(e.target.value)}
                      placeholder="Enter current password"
                      className="w-full min-h-[40px] pl-3.5 pr-10 py-2 text-sm rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPw((v) => !v)}
                      aria-label={showCurrentPw ? 'Hide current password' : 'Show current password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#52584D] hover:text-[#181A17]"
                    >
                      {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#181A17] mb-1">
                    New password
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPw ? 'text' : 'password'}
                      value={newPw}
                      onChange={(e) => setNewPw(e.target.value)}
                      placeholder="At least 8 characters"
                      className="w-full min-h-[40px] pl-3.5 pr-10 py-2 text-sm rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPw((v) => !v)}
                      aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#52584D] hover:text-[#181A17]"
                    >
                      {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 py-2 rounded-lg text-sm font-semibold bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D]"
                >
                  Update password
                </button>
              </form>
            </section>
          )}

          {section === 'integrations' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Calendars */}
              <section className="rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[#D8D2C2] pb-3">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#39462D]" aria-hidden="true" />
                    <h3 className="font-display text-base font-bold text-[#181A17]">
                      Team calendars
                    </h3>
                  </div>
                  <StatusIndicator
                    status={calcomConnected ? 'Connected' : 'Not Connected'}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 text-xs text-[#52584D]">
                  <span>
                    {calcomConnected
                      ? 'Cal.com scheduling API is active'
                      : 'Cal.com API key not configured'}
                  </span>
                  <button
                    type="button"
                    disabled={syncingCal}
                    onClick={async () => {
                      setSyncingCal(true);
                      try {
                        const res = await syncCalcomNow();
                        addToast({
                          title: res ? 'Cal.com synced' : 'Sync finished',
                          description: res
                            ? `Imported ${res.imported}, updated ${res.updated}, pushed ${res.pushed} meetings.`
                            : 'Check Cal.com configuration.',
                          variant: res ? 'success' : 'info',
                        });
                      } finally {
                        setSyncingCal(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8D2C2] bg-[#F7F5EF] font-semibold text-[#181A17] hover:bg-[#EBE6D8] disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncingCal ? 'animate-spin' : ''}`} />
                    <span>{syncingCal ? 'Syncing...' : 'Sync Cal.com'}</span>
                  </button>
                </div>

                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {teamCalendars.length === 0 ? (
                    <p className="text-xs text-[#52584D] py-2">
                      No team calendar members added yet. Add one below.
                    </p>
                  ) : (
                    teamCalendars.map((m) => (
                      <div
                        key={m.id}
                        className="p-3 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2] flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#181A17] truncate">{m.name}</p>
                          <p className="text-[#52584D] truncate">{m.email}</p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleTeamCalendarConnection(m.id)}
                            className={`min-h-[32px] px-2.5 py-1 rounded-lg font-semibold ${
                              m.connected
                                ? 'bg-[#E5ECD9] text-[#39462D]'
                                : 'border border-[#D8D2C2] bg-[#FCFBF8] text-[#181A17]'
                            }`}
                          >
                            {m.connected ? 'Connected' : 'Connect'}
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${m.name}`}
                            onClick={() => removeTeamCalendarMember(m.id)}
                            className="p-1.5 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] text-[#52584D] hover:text-[#C4301D]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newCalName.trim() || !newCalEmail.trim()) return;
                    addTeamCalendarMember(newCalName, newCalEmail);
                    setNewCalName('');
                    setNewCalEmail('');
                    addToast({ title: 'Calendar member added', variant: 'success' });
                  }}
                  className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#D8D2C2]"
                >
                  <input
                    type="text"
                    required
                    value={newCalName}
                    onChange={(e) => setNewCalName(e.target.value)}
                    placeholder="Member name"
                    className="flex-1 min-w-[110px] px-2.5 py-1.5 text-xs rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
                  />
                  <input
                    type="email"
                    required
                    value={newCalEmail}
                    onChange={(e) => setNewCalEmail(e.target.value)}
                    placeholder="Email"
                    className="flex-1 min-w-[140px] px-2.5 py-1.5 text-xs rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#39462D] text-[#F7F5EF] text-xs font-semibold hover:bg-[#2c3723]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </form>
              </section>

              {/* Email */}
              <section className="rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[#D8D2C2] pb-3">
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-[#39462D]" aria-hidden="true" />
                    <h3 className="font-display text-base font-bold text-[#181A17]">
                      Email delivery
                    </h3>
                  </div>
                  <StatusIndicator status={settings.emailConnected ? 'Connected' : 'Not Connected'} />
                </div>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#181A17] mb-1">
                      Provider
                    </label>
                    <select
                      value={settings.emailProvider}
                      onChange={(e) =>
                        updateSettings({
                          emailProvider: e.target.value as IntegrationSettings['emailProvider'],
                        })
                      }
                      className="w-full min-h-[40px] px-3 py-2 text-sm rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
                    >
                      <option value="Resend">Resend (Active)</option>
                      <option value="Postmark" disabled>Postmark (Not configured)</option>
                      <option value="Amazon SES" disabled>Amazon SES (Not configured)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#181A17] mb-1">
                      Sender address
                    </label>
                    <input
                      type="email"
                      value={settings.emailSenderAddress}
                      onChange={(e) => updateSettings({ emailSenderAddress: e.target.value })}
                      className="w-full min-h-[40px] px-3 py-2 text-sm rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateSettings({ emailConnected: !settings.emailConnected })}
                      className="min-h-[40px] px-4 py-2 rounded-lg border border-[#D8D2C2] bg-[#F7F5EF] text-xs font-semibold text-[#181A17]"
                    >
                      {settings.emailConnected ? 'Disconnect email' : 'Enable email'}
                    </button>
                    <button
                      type="button"
                      disabled={sendingTestMail || !settings.emailConnected}
                      onClick={async () => {
                        const targetEmail = adminUser?.email;
                        if (!targetEmail) return;
                        setSendingTestMail(true);
                        try {
                          const res = await sendEmail({
                            from: settings.emailSenderAddress,
                            to: targetEmail,
                            contactName: adminUser?.name || 'Admin',
                            organisationName: 'Aeterna Settings Test',
                            subject: 'Aeterna CRM — Resend Test Email',
                            body: 'This is a test email from Settings → Integrations confirming Resend delivery is working.',
                          });
                          addToast({
                            title: res.ok ? 'Test email sent' : 'Test email failed',
                            description: res.ok
                              ? `Sent to ${targetEmail} via Resend.`
                              : res.error || 'Check RESEND_API_KEY.',
                            variant: res.ok ? 'success' : 'error',
                          });
                        } finally {
                          setSendingTestMail(false);
                        }
                      }}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#39462D] text-[#F7F5EF] text-xs font-semibold hover:bg-[#2c3723] disabled:opacity-60"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{sendingTestMail ? 'Sending...' : 'Send Test Email'}</span>
                    </button>
                  </div>
                </div>
              </section>

              {/* Calling */}
              <section className="rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[#D8D2C2] pb-3">
                  <div className="flex items-center gap-2">
                    <Phone className="w-4 h-4 text-[#39462D]" aria-hidden="true" />
                    <h3 className="font-display text-base font-bold text-[#181A17]">
                      Phone calling
                    </h3>
                  </div>
                  <StatusIndicator
                    status={settings.callingConnected ? 'Connected' : 'Not Connected'}
                  />
                </div>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#181A17] mb-1">
                      Telephony provider
                    </label>
                    <select
                      value={settings.callingProvider}
                      onChange={(e) =>
                        updateSettings({
                          callingProvider: e.target.value as IntegrationSettings['callingProvider'],
                        })
                      }
                      className="w-full min-h-[40px] px-3 py-2 text-sm rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
                    >
                      <option value="Twilio">Twilio</option>
                      <option value="Exotel">Exotel</option>
                      <option value="Plivo">Plivo</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#181A17] mb-1">
                      Caller ID
                    </label>
                    <input
                      type="text"
                      value={settings.callingNumber}
                      onChange={(e) => updateSettings({ callingNumber: e.target.value })}
                      className="w-full min-h-[40px] px-3 py-2 text-sm font-mono rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => updateSettings({ callingConnected: !settings.callingConnected })}
                    className="min-h-[40px] px-4 py-2 rounded-lg border border-[#D8D2C2] bg-[#F7F5EF] text-xs font-semibold text-[#181A17]"
                  >
                    {settings.callingConnected ? 'Disconnect calling' : 'Enable calling'}
                  </button>
                </div>
              </section>

              {/* External CRM */}
              <section className="rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[#D8D2C2] pb-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#39462D]" aria-hidden="true" />
                    <h3 className="font-display text-base font-bold text-[#181A17]">
                      Aeterna One CRM
                    </h3>
                  </div>
                  <StatusIndicator
                    status={settings.crmApiConnected ? 'Connected' : 'Not Connected'}
                  />
                </div>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#181A17] mb-1">
                      API endpoint
                    </label>
                    <input
                      type="url"
                      value={settings.crmApiEndpoint}
                      onChange={(e) => updateSettings({ crmApiEndpoint: e.target.value })}
                      className="w-full min-h-[40px] px-3 py-2 text-xs font-mono rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateSettings({ crmApiConnected: !settings.crmApiConnected })}
                      className="min-h-[40px] px-4 py-2 rounded-lg border border-[#D8D2C2] bg-[#F7F5EF] text-xs font-semibold text-[#181A17]"
                    >
                      {settings.crmApiConnected ? 'Disconnect CRM' : 'Connect CRM'}
                    </button>
                    <button
                      type="button"
                      disabled={testingCrm}
                      onClick={async () => {
                        setTestingCrm(true);
                        try {
                          const endpoint = settings.crmApiEndpoint.replace(/\/$/, '') || '/api/crm';
                          await apiRequest(`${endpoint}/settings`);
                          updateSettings({ crmApiConnected: true });
                          addToast({
                            title: 'CRM API verified',
                            description: `${endpoint}/settings responded 200 OK.`,
                            variant: 'success',
                          });
                        } catch (err) {
                          addToast({
                            title: 'CRM API check failed',
                            description: err instanceof Error ? err.message : 'Unable to reach CRM endpoint.',
                            variant: 'error',
                          });
                        } finally {
                          setTestingCrm(false);
                        }
                      }}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#39462D] text-[#F7F5EF] text-xs font-semibold hover:bg-[#2c3723] disabled:opacity-60"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{testingCrm ? 'Testing...' : 'Test Connection'}</span>
                    </button>
                  </div>
                </div>
              </section>
            </div>
          )}

          {section === 'team' && (
            <section className="rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] p-6 space-y-6">
              <div>
                <h3 className="font-display text-lg font-bold text-[#181A17]">
                  Team &amp; admin access
                </h3>
                <p className="text-xs text-[#52584D] mt-0.5">
                  Invite teammates, review requests, and manage roles.
                </p>
              </div>

              <form
                onSubmit={handleInviteSubmit}
                className="rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
              >
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-[#181A17] mb-1">
                    Invite email
                  </label>
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="teammate@aeternatechlabs.com"
                    className="w-full min-h-[40px] px-3.5 py-2 text-sm rounded-lg bg-[#FCFBF8] border border-[#D8D2C2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#181A17] mb-1">Role</label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as AdminUser['role'])}
                    className="min-h-[40px] px-3 py-2 text-sm rounded-lg bg-[#FCFBF8] border border-[#D8D2C2]"
                  >
                    <option value="Research Lead">Research Lead</option>
                    <option value="Operations Manager">Operations Manager</option>
                    <option value="Principal Admin">Principal Admin</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D] whitespace-nowrap"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Send invite</span>
                </button>
              </form>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-[#52584D]">
                    Active admins ({admins.length})
                  </p>
                  <div className="divide-y divide-[#D8D2C2] rounded-xl border border-[#D8D2C2] bg-[#F7F5EF]">
                    {admins.map((adm) => (
                      <div key={adm.id} className="p-3.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#181A17] truncate">
                            {adm.name}
                          </p>
                          <p className="text-xs text-[#52584D] truncate">{adm.email}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            aria-label={`Role for ${adm.name}`}
                            value={adm.role}
                            onChange={(e) =>
                              updateAdminRole(adm.id, e.target.value as AdminUser['role'])
                            }
                            className="min-h-[36px] px-2.5 py-1 text-xs font-medium rounded-lg bg-[#FCFBF8] border border-[#D8D2C2]"
                          >
                            <option value="Principal Admin">Principal Admin</option>
                            <option value="Research Lead">Research Lead</option>
                            <option value="Operations Manager">Operations Manager</option>
                          </select>
                          {adminUser?.email !== adm.email && (
                            <button
                              type="button"
                              onClick={async () => {
                                const nextActive = adm.status !== 'Active';
                                const ok = await toggleAdminAccess(adm.id, nextActive);
                                addToast({
                                  title: ok
                                    ? nextActive
                                      ? 'Access restored'
                                      : 'Access revoked'
                                    : 'Action failed',
                                  description: ok
                                    ? `${adm.name} is now ${nextActive ? 'active' : 'deactivated'}.`
                                    : 'Super Admin permission required.',
                                  variant: ok ? 'success' : 'error',
                                });
                              }}
                              className={`min-h-[36px] px-2.5 py-1 text-xs font-semibold rounded-lg border ${
                                adm.status === 'Active'
                                  ? 'border-[#E8412C]/40 text-[#C4301D] bg-[#FCFBF8] hover:bg-[#FDECE9]'
                                  : 'border-[#7E9468]/40 text-[#39462D] bg-[#E5ECD9]'
                              }`}
                            >
                              {adm.status === 'Active' ? 'Revoke' : 'Restore'}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-[#52584D]">
                    Pending requests &amp; invites
                  </p>
                  <div className="space-y-2">
                    {registrationRequests.map((req) => (
                      <div
                        key={req.id}
                        className="p-3.5 rounded-xl border border-[#D8D2C2] bg-[#F7F5EF] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#181A17] truncate">
                            {req.name}
                          </p>
                          <p className="text-xs text-[#52584D] truncate">
                            {req.email} · {req.requestedRole}
                          </p>
                        </div>
                        {req.status === 'Pending' ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => reviewRegistrationRequest(req.id, 'Approved')}
                              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#E5ECD9] text-[#39462D]"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => reviewRegistrationRequest(req.id, 'Rejected')}
                              className="min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium border border-[#D8D2C2] bg-[#FCFBF8] text-[#C4301D]"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <StatusIndicator status={req.status} />
                        )}
                      </div>
                    ))}

                    {invitations.slice(0, 5).map((inv) => (
                      <div
                        key={inv.id}
                        className="p-3 rounded-xl border border-[#D8D2C2] bg-[#FCFBF8] flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#181A17] truncate">{inv.email}</p>
                          <p className="font-mono text-[#52584D]">
                            {inv.code} · {inv.status}
                          </p>
                        </div>
                        {inv.status === 'Active' && (
                          <button
                            type="button"
                            onClick={() => setRevokeTargetId(inv.id)}
                            className="min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold text-[#C4301D] hover:bg-[#FDECE9]"
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}

          {section === 'sources' && <IntelligenceHub mode="admin" />}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(revokeTargetId)}
        title="Revoke invitation?"
        description="This invite code will stop working immediately."
        confirmLabel="Revoke invite"
        destructive
        onConfirm={() => {
          if (revokeTargetId) revokeInvitation(revokeTargetId);
          setRevokeTargetId(null);
        }}
        onClose={() => setRevokeTargetId(null)}
      />
    </div>
  );
}
