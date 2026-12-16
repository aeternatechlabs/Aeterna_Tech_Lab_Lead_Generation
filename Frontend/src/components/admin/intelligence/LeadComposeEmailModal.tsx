import React, { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { Modal } from '../../ui/Modal';
import { useCrm } from '../../../context/CrmContext';
import { useToast } from '../../ui/ToastContext';
import { EMAIL_TEMPLATES } from '../../../data/mockData';

export const DEFAULT_LEAD_EMAIL_BODY = `Hello,

Welcome to Aeterna Tech Labs!

We are a technology and digital solutions company helping businesses grow, innovate, and streamline their operations through modern technology.

Our Services Include:
• Website & Web Application Development
• Custom Software Development
• AI & Machine Learning Solutions
• Mobile Application Development
• Digital Marketing & SEO
• UI/UX Design
• Cloud Solutions & Automation
• IT Consulting & Digital Transformation

Our goal is to deliver innovative, reliable, and scalable solutions that help businesses achieve their digital goals.

Let's Connect!

Have a project in mind or looking for a reliable technology partner? We'd love to hear from you.

Reach Us:
🌐 Website: https://www.aeternatechlabs.com/
📧 Email: info@aeternatechlabs.com
📞 Contact: +91 9620177700
🔗 Reach Us: https://www.aeternatechlabs.com/reach-us

Aeterna Tech Labs
Innovating Today, Empowering Tomorrow.`;

export interface LeadComposeTarget {
  to?: string;
  contactName?: string;
  orgName: string;
  subject?: string;
  bannerRegion?: 'auto' | 'india' | 'international';
}

interface LeadComposeEmailModalProps {
  target: LeadComposeTarget | null;
  onClose: () => void;
}

export function LeadComposeEmailModal({
  target,
  onClose,
}: LeadComposeEmailModalProps) {
  const { settings, sendEmail } = useCrm();
  const { addToast } = useToast();

  const [to, setTo] = useState('');
  const [contactName, setContactName] = useState('');
  const [orgName, setOrgName] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState(DEFAULT_LEAD_EMAIL_BODY);
  const [templateId, setTemplateId] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [bannerRegion, setBannerRegion] = useState<'auto' | 'india' | 'international'>('auto');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!target) return;
    setTo(target.to || '');
    setContactName(target.contactName || '');
    setOrgName(target.orgName || '');
    setSubject(target.subject || `Partnership Inquiry — ${target.orgName}`);
    setBody(DEFAULT_LEAD_EMAIL_BODY);
    setTemplateId('');
    setFollowUpDate('');
    setBannerRegion(target.bannerRegion || 'auto');
  }, [target]);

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
        .replace(/\{\{city\}\}/g, '')
        .replace(/\{\{state\}\}/g, ''),
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!to.trim() || !subject.trim() || !body.trim()) {
      addToast({
        title: 'Missing fields',
        description: 'Recipient email, subject, and message body are required.',
        variant: 'error',
      });
      return;
    }

    setSending(true);
    try {
      const result = await sendEmail({
        from: settings.emailSenderAddress,
        to: to.trim(),
        contactName: contactName.trim() || to.trim(),
        organisationName: orgName.trim() || 'Lead Outreach',
        subject: subject.trim(),
        body: body.trim(),
        followUpDate: followUpDate || undefined,
        includeBanner: true,
        bannerRegion,
      });
      if (!result.ok) {
        addToast({
          title: 'Failed to send email',
          description: result.error || 'Please check Resend configuration and try again.',
          variant: 'error',
        });
        return;
      }
      addToast({
        title: 'Email sent',
        description: `Sent to ${to.trim()} and logged in Emails → Sent.`,
        variant: 'success',
      });
      onClose();
    } catch (err) {
      addToast({
        title: 'Failed to send email',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title="Compose Email"
      subtitle={`Sender: ${settings.emailSenderAddress} (${settings.emailProvider})`}
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
          <div>
            <label className="block text-xs font-bold text-[#181A17] mb-1">
              Banner Edition
            </label>
            <select
              value={bannerRegion}
              onChange={(e) =>
                setBannerRegion(e.target.value as 'auto' | 'india' | 'international')
              }
              className="w-full px-3 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
            >
              <option value="auto">Auto-detect (by recipient)</option>
              <option value="india">India Edition Banner</option>
              <option value="international">International Edition Banner</option>
            </select>
          </div>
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
              placeholder="name@company.com"
              className="w-full px-3 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#181A17] mb-1">
              Contact Name
            </label>
            <input
              type="text"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="Contact person"
              className="w-full px-3 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-[#181A17] mb-1">
              Organisation
            </label>
            <input
              type="text"
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              placeholder="Company name"
              className="w-full px-3 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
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
              className="w-full px-3 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#181A17] mb-1">
            Subject *
          </label>
          <input
            type="text"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Email subject"
            className="w-full px-3 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-[#181A17] mb-1">
            Message *
          </label>
          <textarea
            rows={10}
            required
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write your email message..."
            className="w-full px-3 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold rounded-xl border border-[#D8D2C2] bg-[#FCFBF8] text-[#181A17]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={sending}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-[#39462D] text-[#F7F5EF] hover:bg-[#2c3723] disabled:opacity-60"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{sending ? 'Sending...' : 'Send Email'}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
