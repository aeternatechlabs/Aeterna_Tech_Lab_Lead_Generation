import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Inbox } from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { StatusIndicator } from '../../components/ui/StatusIndicator';
import { EmptyState } from '../../components/ui/EmptyState';
import { PublicEnquiry } from '../../types/crm';

export function AdminDashboardPage() {
  const {
    enquiries,
    meetings,
    calls,
    emails,
    activity,
    updateEnquiryStatus,
    monthlyPipelineChart,
  } = useCrm();

  const [showAllEnquiries, setShowAllEnquiries] = useState(false);

  const openEnquiries = enquiries.filter((e) => e.status !== 'Contacted');
  const newEnquiriesCount = enquiries.filter((e) => e.status === 'New').length;
  const upcomingMeetings = meetings.filter((m) => m.status === 'Upcoming');
  const followUpCount =
    calls.filter((c) => Boolean(c.followUpReminder)).length +
    emails.filter((e) => e.folder === 'follow-ups').length;
  const emailsSentCount = emails.filter(
    (e) => e.folder === 'sent' || e.deliveryStatus === 'Delivered' || e.deliveryStatus === 'Sent'
  ).length;

  const kpis = [
    {
      label: 'Open enquiries',
      value: openEnquiries.length,
      note: `${newEnquiriesCount} new to review`,
      to: '#enquiries-section',
    },
    {
      label: 'Upcoming meetings',
      value: upcomingMeetings.length,
      note: `${meetings.filter((m) => m.calendarSyncStatus === 'Synced').length} calendar synced`,
      to: '/admin/meetings',
    },
    {
      label: 'Leads to follow up',
      value: followUpCount,
      note: 'From calls and emails',
      to: '/admin/calls',
    },
    {
      label: 'Calls & emails logged',
      value: calls.length + emailsSentCount,
      note: `${calls.length} calls, ${emailsSentCount} emails`,
      to: '/admin/emails',
    },
  ];

  const maxChartVal = Math.max(
    1,
    ...monthlyPipelineChart.map((m) => Math.max(m.enquiries, m.opportunities))
  );
  const latestMonth = monthlyPipelineChart[monthlyPipelineChart.length - 1];
  const prevMonth = monthlyPipelineChart[monthlyPipelineChart.length - 2];

  let chartHeadline = 'Monthly enquiries overview';
  if (latestMonth && prevMonth) {
    if (prevMonth.enquiries > 0) {
      const enqDelta = Math.round(
        ((latestMonth.enquiries - prevMonth.enquiries) / prevMonth.enquiries) * 100
      );
      if (enqDelta > 0) {
        chartHeadline = `Enquiries are up ${enqDelta}% vs last month`;
      } else if (enqDelta < 0) {
        chartHeadline = `Enquiries are down ${Math.abs(enqDelta)}% vs last month`;
      } else {
        chartHeadline = `Enquiries are steady (${latestMonth.enquiries} this month)`;
      }
    } else if (latestMonth.enquiries > 0) {
      chartHeadline = `${latestMonth.enquiries} new ${
        latestMonth.enquiries === 1 ? 'enquiry' : 'enquiries'
      } this month`;
    } else {
      chartHeadline = 'No enquiries recorded this month';
    }
  }

  const visibleEnquiries = showAllEnquiries ? enquiries : enquiries.slice(0, 5);
  const visibleActivity = activity.slice(0, 5);

  return (
    <div className="space-y-6 w-full">
      {/* Page Header: 1 title + 1 short line + 1 primary coral CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#181A17]">Home</h2>
          <p className="text-sm text-[#52584D] mt-1">
            Review today&apos;s enquiries, upcoming meetings, and pending follow-ups.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            to="/admin/careers"
            className="min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#FCFBF8] border border-[#D8D2C2] text-[#181A17] hover:bg-[#EBE6D8] transition-colors shrink-0"
          >
            <span>Manage Careers</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
          <Link
            to="/admin/organisations"
            className="min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D] transition-colors shrink-0"
          >
            <span>Open leads</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* 4 Core KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const isAnchor = kpi.to.startsWith('#');
          const CardTag = isAnchor ? 'a' : Link;
          const cardProps = isAnchor ? { href: kpi.to } : { to: kpi.to };
          return (
            <CardTag
              key={kpi.label}
              {...(cardProps as any)}
              className="rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] p-5 flex flex-col justify-between gap-2 hover:border-[#9CAF88] transition-colors"
            >
              <span className="text-sm font-medium text-[#52584D]">{kpi.label}</span>
              <p className="font-display text-3xl font-bold text-[#181A17] tabular-nums">
                {kpi.value}
              </p>
              <span className="text-xs text-[#52584D]">{kpi.note}</span>
            </CardTag>
          );
        })}
      </div>

      {/* Main Content: Enquiries + Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Enquiries needing attention */}
        <section
          id="enquiries-section"
          className="lg:col-span-7 rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-bold text-[#181A17]">
                Enquiries needing attention
              </h3>
              <p className="text-xs text-[#52584D] mt-0.5">
                Update status once you have contacted the prospect.
              </p>
            </div>
            {enquiries.length > 5 && (
              <button
                type="button"
                onClick={() => setShowAllEnquiries((v) => !v)}
                className="text-xs font-semibold text-[#39462D] hover:underline"
              >
                {showAllEnquiries ? 'Show fewer' : `View all (${enquiries.length})`}
              </button>
            )}
          </div>

          {visibleEnquiries.length === 0 ? (
            <EmptyState
              icon={Inbox}
              title="No enquiries right now"
              description="New enquiries from your website contact form will appear here."
            />
          ) : (
            <div className="divide-y divide-[#D8D2C2]">
              {visibleEnquiries.map((enq) => (
                <div
                  key={enq.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-[#181A17]">{enq.name}</span>
                      <StatusIndicator status={enq.status} />
                    </div>
                    <p className="text-xs text-[#52584D] truncate">
                      {enq.serviceInterestedIn} · {enq.email} · {enq.phone}
                    </p>
                  </div>

                  <select
                    aria-label={`Status for ${enq.name}`}
                    value={enq.status}
                    onChange={(e) =>
                      updateEnquiryStatus(enq.id, e.target.value as PublicEnquiry['status'])
                    }
                    className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2] text-xs font-medium text-[#181A17] shrink-0"
                  >
                    <option value="New">New</option>
                    <option value="In Review">In Review</option>
                    <option value="Contacted">Contacted</option>
                  </select>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Chart + Recent Activity */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] p-6 space-y-4">
            <div>
              <h3 className="font-display text-lg font-bold text-[#181A17]">
                {chartHeadline}
              </h3>
              <p className="text-xs text-[#52584D] mt-0.5">
                Monthly enquiries (coral) vs opportunities (sage)
              </p>
            </div>

            <div className="w-full overflow-x-auto">
              <svg
                viewBox="0 0 420 180"
                className="w-full h-44"
                role="img"
                aria-label="Monthly enquiries and opportunities bar chart"
              >
                {[0, 1, 2, 3].map((line) => {
                  const y = 148 - line * 40;
                  return (
                    <g key={line}>
                      <line
                        x1="32"
                        y1={y}
                        x2="408"
                        y2={y}
                        stroke="#D8D2C2"
                        strokeDasharray="3 3"
                      />
                      <text
                        x="26"
                        y={y + 4}
                        textAnchor="end"
                        fontSize="11"
                        fill="#52584D"
                      >
                        {Math.round((maxChartVal / 3) * line)}
                      </text>
                    </g>
                  );
                })}

                {monthlyPipelineChart.map((row, idx) => {
                  const groupX = 48 + idx * 60;
                  const hEnq = (row.enquiries / maxChartVal) * 120;
                  const hOpp = (row.opportunities / maxChartVal) * 120;
                  return (
                    <g key={row.month}>
                      <rect
                        x={groupX}
                        y={148 - hEnq}
                        width="16"
                        height={Math.max(0, hEnq)}
                        rx="4"
                        fill="#E8412C"
                      >
                        <title>{`${row.month}: ${row.enquiries} enquiries`}</title>
                      </rect>
                      <rect
                        x={groupX + 20}
                        y={148 - hOpp}
                        width="16"
                        height={Math.max(0, hOpp)}
                        rx="4"
                        fill="#9CAF88"
                      >
                        <title>{`${row.month}: ${row.opportunities} opportunities`}</title>
                      </rect>
                      <text
                        x={groupX + 18}
                        y="168"
                        textAnchor="middle"
                        fontSize="11"
                        fill="#52584D"
                      >
                        {row.month}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </section>

          <section className="rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] p-6 space-y-3">
            <h3 className="font-display text-lg font-bold text-[#181A17]">Recent activity</h3>
            {visibleActivity.length === 0 ? (
              <p className="text-sm text-[#52584D]">No recent activity recorded.</p>
            ) : (
              <ul className="divide-y divide-[#D8D2C2]">
                {visibleActivity.map((item) => (
                  <li key={item.id} className="py-2.5 text-sm">
                    <p className="text-[#181A17]">{item.description}</p>
                    <p className="text-xs text-[#52584D] mt-0.5">
                      {item.actor} · {item.timestamp}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
