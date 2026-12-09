import React, { useMemo, useState } from 'react';
import {
  Clock,
  Info,
  Mic,
  MicOff,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  PhoneOutgoing,
  Save,
} from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { CallLog } from '../../types/crm';
import { StatusIndicator } from '../../components/ui/StatusIndicator';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/ToastContext';

const DIAL_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];

export function CallsPage() {
  const { calls, settings, addCallLog, updateCallNotes } = useCrm();
  const { addToast } = useToast();

  const [tab, setTab] = useState<'all' | 'incoming' | 'outgoing' | 'follow-ups'>('all');
  const [dialNumber, setDialNumber] = useState('+91 98204 11234');
  const [contactName, setContactName] = useState('Siddharth Verma');
  const [orgName, setOrgName] = useState('Meridian Diagnostics Store');
  const [callState, setCallState] = useState<'idle' | 'active'>('idle');
  const [muted, setMuted] = useState(false);

  const [editingCall, setEditingCall] = useState<CallLog | null>(null);
  const [editNotes, setEditNotes] = useState('');
  const [editReminder, setEditReminder] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);

  const filteredCalls = useMemo(() => {
    if (tab === 'incoming') return calls.filter((c) => c.direction === 'Incoming');
    if (tab === 'outgoing') return calls.filter((c) => c.direction === 'Outgoing');
    if (tab === 'follow-ups') return calls.filter((c) => Boolean(c.followUpReminder));
    return calls;
  }, [calls, tab]);

  const handleStartCall = () => {
    if (!dialNumber.trim()) return;
    setCallState('active');
    addToast({
      title: settings.callingConnected
        ? 'Initiating call via configured SIP provider'
        : 'Dial Pad UI Demonstration Active',
      description: settings.callingConnected
        ? `Calling ${dialNumber}`
        : 'Telephony provider disconnected in Settings — running frontend UI simulation.',
      variant: 'info',
    });
  };

  const handleEndAndLogCall = () => {
    setCallState('idle');
    setMuted(false);
    addCallLog({
      contactName: contactName.trim() || 'Prospect Contact',
      organisationName: orgName.trim() || 'Organisation',
      phoneNumber: dialNumber.trim(),
      direction: 'Outgoing',
      duration: '03m 24s',
      status: 'Completed',
      dateTime: new Date().toISOString().slice(0, 16).replace('T', ' '),
      notes: 'Logged from custom Aeterna calling console (Frontend demonstration).',
      followUpReminder: null,
    });
    addToast({
      title: 'Call logged',
      description: `Added call record for ${dialNumber}.`,
      variant: 'success',
    });
  };

  const handleSaveNotes = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCall) return;
    updateCallNotes(editingCall.id, editNotes, editReminder.trim() || null);
    addToast({
      title: 'Call notes updated',
      description: 'Notes & follow-up reminder saved.',
      variant: 'success',
    });
    setEditingCall(null);
  };

  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#181A17]">Calls</h2>
          <p className="text-sm text-[#52584D] mt-1">
            Start or log calls and set follow-up reminders.
          </p>
        </div>

        <div className="relative flex items-center gap-2">
          <StatusIndicator
            status={settings.callingConnected ? 'Connected' : 'Not Connected'}
          />
          <button
            type="button"
            onClick={() => setHelpOpen((v) => !v)}
            aria-label="Calling setup info"
            className="min-w-[36px] min-h-[36px] px-2.5 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] text-xs font-semibold text-[#52584D] hover:text-[#181A17]"
          >
            ?
          </button>
          {helpOpen && (
            <div className="absolute right-0 top-11 w-72 p-3 rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] shadow-lg text-xs text-[#52584D] z-30">
              Live PSTN/SIP calls require {settings.callingProvider} to be enabled in Settings.
              Until then, the dial pad logs calls locally as a demo.
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Dial Pad & Call Control UI */}
        <section className="lg:col-span-4 rounded-2xl bg-[#181A17] text-[#F7F5EF] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#9CAF88]">Dial Pad Console</h3>
            <span className="text-[11px] font-mono text-[#F7F5EF]/70">
              {callState === 'active' ? 'In Call (Demo)' : 'Ready'}
            </span>
          </div>

          <div className="space-y-2.5">
            <input
              type="text"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="Contact Name"
              className="w-full px-3.5 py-2 text-xs rounded-xl bg-[#272B24] border border-[#9CAF88]/25 text-[#F7F5EF]"
            />
            <input
              type="text"
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              placeholder="Organisation"
              className="w-full px-3.5 py-2 text-xs rounded-xl bg-[#272B24] border border-[#9CAF88]/25 text-[#F7F5EF]"
            />
            <input
              type="tel"
              value={dialNumber}
              onChange={(e) => setDialNumber(e.target.value)}
              placeholder="+91 ..."
              className="w-full px-3.5 py-2.5 text-base font-mono font-bold text-center rounded-xl bg-[#272B24] border border-[#9CAF88]/40 text-[#F7F5EF]"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            {DIAL_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setDialNumber((prev) => prev + key)}
                className="py-2.5 rounded-xl bg-[#272B24] hover:bg-[#39462D] font-mono text-sm font-bold text-[#F7F5EF] transition-colors"
              >
                {key}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 pt-1">
            {callState === 'idle' ? (
              <button
                type="button"
                onClick={handleStartCall}
                className="flex-1 inline-flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-bold bg-[#9CAF88] text-[#181A17] hover:bg-[#E5ECD9] transition-colors"
              >
                <PhoneCall className="w-4 h-4" />
                <span>Start Demo Call</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  className="px-4 py-3 rounded-xl bg-[#272B24] text-[#9CAF88]"
                  aria-label={muted ? 'Unmute' : 'Mute'}
                >
                  {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={handleEndAndLogCall}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-bold bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D]"
                >
                  <PhoneOff className="w-4 h-4" />
                  <span>End &amp; Log Call</span>
                </button>
              </>
            )}
          </div>
        </section>

        {/* Call History Table */}
        <section className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#EBE6D8] w-fit">
            {(
              [
                { key: 'all', label: 'Call History' },
                { key: 'incoming', label: 'Incoming Calls' },
                { key: 'outgoing', label: 'Outgoing Calls' },
                { key: 'follow-ups', label: 'Follow-up Reminders' },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  tab === t.key ? 'bg-[#181A17] text-[#F7F5EF]' : 'text-[#181A17]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead>
                  <tr className="bg-[#E5ECD9] border-b border-[#D8D2C2] text-[11px] font-bold uppercase tracking-wider text-[#39462D]">
                    <th className="py-3.5 px-4">Contact &amp; Organisation</th>
                    <th className="py-3.5 px-4">Phone</th>
                    <th className="py-3.5 px-4">Type &amp; Duration</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4">Follow-up</th>
                    <th className="py-3.5 px-4 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8D2C2] text-sm">
                  {filteredCalls.map((call) => (
                    <tr key={call.id} className="hover:bg-[#F7F5EF]">
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-[#181A17]">{call.contactName}</p>
                        <p className="text-xs text-[#52584D]">{call.organisationName}</p>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#181A17] tabular-nums">
                        {call.phoneNumber}
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <div className="inline-flex items-center gap-1 font-semibold text-[#181A17]">
                          {call.direction === 'Incoming' ? (
                            <PhoneIncoming className="w-3.5 h-3.5 text-[#7E9468]" />
                          ) : (
                            <PhoneOutgoing className="w-3.5 h-3.5 text-[#E8412C]" />
                          )}
                          <span>{call.direction}</span>
                        </div>
                        <p className="font-mono text-[#52584D] tabular-nums">
                          {call.duration} · {call.dateTime}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusIndicator status={call.status} />
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#39462D] tabular-nums">
                        {call.followUpReminder ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#E8412C]">
                            <Clock className="w-3 h-3" />
                            {call.followUpReminder}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCall(call);
                            setEditNotes(call.notes);
                            setEditReminder(call.followUpReminder || '');
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#E5ECD9] text-[#181A17] hover:bg-[#9CAF88]"
                        >
                          Notes
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>

      {/* Call Notes & Follow-up Modal */}
      <Modal
        open={Boolean(editingCall)}
        onClose={() => setEditingCall(null)}
        title={`Call Notes — ${editingCall?.contactName ?? ''}`}
        subtitle={`${editingCall?.organisationName ?? ''} · ${editingCall?.phoneNumber ?? ''}`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveNotes} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#181A17] mb-1">Call Notes</label>
            <textarea
              rows={4}
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#181A17] mb-1">
              Follow-up Reminder Date
            </label>
            <input
              type="date"
              value={editReminder}
              onChange={(e) => setEditReminder(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setEditingCall(null)}
              className="px-4 py-2 text-xs font-semibold rounded-lg border border-[#D8D2C2] bg-[#FCFBF8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-[#E8412C] text-[#F7F5EF]"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Notes</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
