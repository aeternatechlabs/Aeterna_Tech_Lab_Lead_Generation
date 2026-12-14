import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Mail, Plus, RefreshCw, Send, Trash2 } from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { EMAIL_TEMPLATES } from '../../data/mockData';
import { EmailFolder } from '../../types/crm';
import { StatusIndicator } from '../../components/ui/StatusIndicator';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/ToastContext';

export function EmailsPage() {
  const { emails, settings, sendEmail, retryEmail, deleteEmail } = useCrm();
  const { addToast } = useToast();

  const [folder, setFolder] = useState<'all' | EmailFolder>('all');
  const [composeOpen, setComposeOpen] = useState(false);

  const [to, setTo] = useState('');
  const [contactName, setContactName] = useState('');
  const [orgName, setOrgName] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [searchParams] = useSearchParams();

  useEffect(() => {
    const compose = searchParams.get('compose');
    const qTo = searchParams.get('to');
    const qOrg = searchParams.get('orgName');
    const qContact = searchParams.get('contactName');
    const qSubject = searchParams.get('subject');
    if (compose === '1' || qTo || qOrg) {
      if (qTo) setTo(qTo);
      if (qOrg) setOrgName(qOrg);
      if (qContact) setContactName(qContact);
      if (qSubject) {
        setSubject(qSubject);
      } else if (qOrg) {
        setSubject(`Partnership Inquiry — ${qOrg}`);
      }
      setComposeOpen(true);
    }
  }, [searchParams]);

  const filtered = useMemo(() => {
    if (folder === 'all') return emails;
    if (folder === 'sent') {
      return emails.filter(
        (e) =>
          e.folder === 'sent' ||
          e.deliveryStatus === 'Sent' ||
          e.deliveryStatus === 'Delivered'
      );
    }
    if (folder === 'follow-ups') {
      return emails.filter(
        (e) => e.folder === 'follow-ups' || Boolean(e.followUpDate)
      );
    }
    return emails.filter((e) => e.folder === folder);
  }, [emails, folder]);

  const applyTemplate = (tplId: string) => {
    setTemplateId(tplId);
    const tpl = EMAIL_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    const cName = contactName.trim() || 'there';
    const oName = orgName.trim() || 'your team';
    setSubject(tpl.subject.replace('{{organisation_name}}', oName));
    setBody(
      tpl.body
        .replace(/\{\{contact_name\}\}/g, cName)
        .replace(/\{\{organisation_name\}\}/g, oName)
    );
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!to.trim() || !subject.trim() || !body.trim()) return;
    const res = await sendEmail({
      from: settings.emailSenderAddress,
      to: to.trim(),
      contactName: contactName.trim() || to.trim(),
      organisationName: orgName.trim() || 'External Prospect',
      subject: subject.trim(),
      body: body.trim(),
      folder: followUpDate ? 'follow-ups' : 'sent',
      followUpDate: followUpDate || undefined,
      templateUsed: templateId || undefined,
    });

    if (res.ok) {
      addToast({
        title: 'Email Sent via Resend',
        description: `Delivered to ${to.trim()}.`,
        variant: 'success',
      });
    } else {
      addToast({
        title: 'Email Delivery Failed',
        description: res.error || 'Add RESEND_API_KEY in Backend/.env to send real emails.',
        variant: 'error',
      });
    }
    setComposeOpen(false);
    setTo('');
    setContactName('');
    setOrgName('');
    setSubject('');
    setBody('');
    setFollowUpDate('');
    setTemplateId('');
  };

  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#181A17]">Emails</h2>
          <p className="text-sm text-[#52584D] mt-1">
            Send outreach emails, track follow-ups, and retry failed deliveries.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <StatusIndicator status={settings.emailConnected ? 'Connected' : 'Not Connected'} />
          <button
            type="button"
            onClick={() => setComposeOpen(true)}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D] transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Compose email</span>
          </button>
        </div>
      </div>

      {!settings.emailConnected && (
        <div className="rounded-xl bg-[#FDECE9] border border-[#E8412C]/40 p-4 flex items-start gap-3 text-sm text-[#181A17]">
          <AlertCircle className="w-4 h-4 text-[#C4301D] shrink-0 mt-0.5" />
          <p>
            <strong>Email provider disconnected:</strong> Enable email in Settings before sending.
          </p>
        </div>
      )}

      {/* Folder Tabs */}
      <div
        role="tablist"
        aria-label="Email folders"
        className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#EBE6D8] w-fit"
      >
        {(
          [
            { key: 'all', label: 'All' },
            { key: 'sent', label: 'Sent' },
            { key: 'follow-ups', label: 'Follow-ups' },
            { key: 'inbox', label: 'Inbox' },
            { key: 'failed', label: 'Failed' },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={folder === t.key}
            onClick={() => setFolder(t.key)}
            className={`min-h-[36px] px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
              folder === t.key
                ? 'bg-[#FCFBF8] text-[#181A17] font-semibold'
                : 'text-[#52584D] hover:text-[#181A17]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Email Records Table */}
      <div className="rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[820px]">
            <thead>
              <tr className="bg-[#E5ECD9] border-b border-[#D8D2C2] text-[11px] font-bold uppercase tracking-wider text-[#39462D]">
                <th className="py-3.5 px-4">Recipient</th>
                <th className="py-3.5 px-4">Organisation</th>
                <th className="py-3.5 px-4">Subject</th>
                <th className="py-3.5 px-4">Date</th>
                <th className="py-3.5 px-4">Delivery Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8D2C2] text-sm">
              {filtered.map((eml) => (
                <tr key={eml.id} className="hover:bg-[#F7F5EF]">
                  <td className="py-3.5 px-4">
                    <p className="font-bold text-[#181A17]">{eml.contactName}</p>
                    <p className="font-mono text-xs text-[#52584D]">{eml.to}</p>
                  </td>
                  <td className="py-3.5 px-4 text-xs font-semibold text-[#181A17]">
                    {eml.organisationName}
                  </td>
                  <td className="py-3.5 px-4 text-xs">
                    <p className="font-bold text-[#181A17]">{eml.subject}</p>
                    <p className="text-[#52584D] line-clamp-1">{eml.body}</p>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-[#52584D] tabular-nums">
                    {eml.dateTime}
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusIndicator status={eml.deliveryStatus} />
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex items-center justify-end gap-2">
                      {eml.deliveryStatus === 'Failed' ? (
                        <button
                          type="button"
                          onClick={() => retryEmail(eml.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#E8412C] text-[#F7F5EF]"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Retry</span>
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-[#52584D]">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#7E9468]" />
                          <span>Logged</span>
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await deleteEmail(eml.id);
                          addToast({
                            title: ok ? 'Email deleted' : 'Delete failed',
                            description: ok
                              ? 'Removed email record from Emails.'
                              : 'Could not delete email record.',
                            variant: ok ? 'success' : 'error',
                          });
                        }}
                        title="Delete email"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[#D8D2C2] bg-[#FCFBF8] text-[#C4301D] hover:bg-[#FDECE9]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Compose Email Modal */}
      <Modal
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        title="Compose Email"
        subtitle={`Sender: ${settings.emailSenderAddress} (${settings.emailProvider})`}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSend} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#181A17] mb-1">
              Email Template (Optional)
            </label>
            <select
              value={templateId}
              onChange={(e) => applyTemplate(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
            >
              <option value="">Custom Email (No Template)</option>
              {EMAIL_TEMPLATES.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Recipient Email *
              </label>
              <input
                type="email"
                required
                value={to}
                onChange={(e) => setTo(e.target.value)}
                placeholder="contact@organisation.in"
                className="w-full px-3.5 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">Contact Name</label>
              <input
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Recipient Name"
                className="w-full px-3.5 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">Organisation</label>
              <input
                type="text"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="Organisation Name"
                className="w-full px-3.5 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Follow-up Date (Optional)
              </label>
              <input
                type="date"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#181A17] mb-1">Subject *</label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Email subject line"
              className="w-full px-3.5 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#181A17] mb-1">Message *</label>
            <textarea
              rows={5}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write your message..."
              className="w-full px-3.5 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setComposeOpen(false)}
              className="px-4 py-2 text-xs font-semibold rounded-lg border border-[#D8D2C2] bg-[#FCFBF8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-[#E8412C] text-[#F7F5EF]"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send Email</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
