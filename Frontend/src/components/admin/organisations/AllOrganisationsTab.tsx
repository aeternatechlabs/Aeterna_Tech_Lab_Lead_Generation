import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowUpRight,
  Briefcase,
  Building2,
  CheckCircle2,
  Edit3,
  Eye,
  Plus,
  Search,
  Send,
  Users,
} from 'lucide-react';
import { useCrm } from '../../../context/CrmContext';
import { Organisation, OrganisationOpportunity, OrganisationType, VerificationStatus } from '../../../types/crm';
import { StatusIndicator } from '../../ui/StatusIndicator';
import { Modal } from '../../ui/Modal';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { EmptyState } from '../../ui/EmptyState';
import { useToast } from '../../ui/ToastContext';
import { PUBLIC_SERVICES } from '../../../data/mockData';

const ORG_TYPES: OrganisationType[] = [
  'Company',
  'Startup',
  'College',
  'University',
  'Institution',
  'Research Lab',
];

export function AllOrganisationsTab() {
  const {
    organisations,
    addOrganisation,
    updateOrganisation,
    archiveOrganisation,
    addOpportunityToOrg,
    transferOpportunityToCrm,
  } = useCrm();
  const { addToast } = useToast();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [industryFilter, setIndustryFilter] = useState('All');
  const [locationFilter, setLocationFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('ActiveOnly');

  const [viewingId, setViewingId] = useState<string | null>(null);
  const [editingOrg, setEditingOrg] = useState<Organisation | null>(null);
  const [archivingOrg, setArchivingOrg] = useState<Organisation | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  // Add org form
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<OrganisationType>('Company');
  const [newIndustry, setNewIndustry] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [newWebsite, setNewWebsite] = useState('');
  const [newSource, setNewSource] = useState('MCA');
  const [newContact, setNewContact] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');

  // Add opportunity inside viewing modal
  const [oppTitle, setOppTitle] = useState('');
  const [oppService, setOppService] = useState(PUBLIC_SERVICES[0].name);
  const [oppValue, setOppValue] = useState('₹5,00,000');
  const [oppSummary, setOppSummary] = useState('');

  const viewingOrg = useMemo(
    () => organisations.find((o) => o.id === viewingId) ?? null,
    [organisations, viewingId]
  );

  const industries = useMemo(
    () => Array.from(new Set(organisations.map((o) => o.industry))),
    [organisations]
  );
  const locations = useMemo(
    () => Array.from(new Set(organisations.map((o) => o.location))),
    [organisations]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return organisations.filter((o) => {
      if (statusFilter === 'ActiveOnly' && o.verificationStatus === 'Archived') return false;
      if (
        statusFilter !== 'ActiveOnly' &&
        statusFilter !== 'All' &&
        o.verificationStatus !== statusFilter
      ) {
        return false;
      }
      if (typeFilter !== 'All' && o.type !== typeFilter) return false;
      if (industryFilter !== 'All' && o.industry !== industryFilter) return false;
      if (locationFilter !== 'All' && o.location !== locationFilter) return false;
      if (q) {
        const hay = `${o.name} ${o.industry} ${o.location} ${o.dataSource} ${o.contactPerson}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [organisations, search, typeFilter, industryFilter, locationFilter, statusFilter]);

  const handleAddOrg = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newIndustry.trim() || !newLocation.trim()) return;
    addOrganisation({
      name: newName.trim(),
      type: newType,
      industry: newIndustry.trim(),
      location: newLocation.trim(),
      website: newWebsite.trim() || 'https://example.com',
      dataSource: newSource,
      verificationStatus: 'Pending Review',
      contactPerson: newContact.trim() || 'Primary Contact',
      contactEmail: newEmail.trim() || 'contact@example.com',
      contactPhone: newPhone.trim() || '—',
      notes: 'Added manually from All Organisations.',
    });
    addToast({
      title: 'Organisation added',
      description: `${newName.trim()} saved to Organisations.`,
      variant: 'success',
    });
    setAddOpen(false);
    setNewName('');
    setNewIndustry('');
    setNewLocation('');
    setNewWebsite('');
    setNewContact('');
    setNewEmail('');
    setNewPhone('');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrg) return;
    updateOrganisation(editingOrg.id, editingOrg);
    addToast({
      title: 'Organisation updated',
      description: `${editingOrg.name} changes saved.`,
      variant: 'success',
    });
    setEditingOrg(null);
  };

  const handleAddOpportunity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewingOrg || !oppTitle.trim()) return;
    addOpportunityToOrg(viewingOrg.id, {
      title: oppTitle.trim(),
      service: oppService,
      estimatedValue: oppValue.trim() || '₹4,50,000',
      stage: 'Proposal Sent' as OrganisationOpportunity['stage'],
      proposalSummary: oppSummary.trim() || `${oppService} proposal scope.`,
    });
    addToast({
      title: 'Opportunity added',
      description: `Linked to ${viewingOrg.name}.`,
      variant: 'success',
    });
    setOppTitle('');
    setOppSummary('');
  };

  const handleTransferCrm = (orgId: string, oppId: string) => {
    const res = transferOpportunityToCrm(orgId, oppId);
    if (res.ok) {
      addToast({
        title: 'Transferred to Aeterna One CRM',
        description: 'Opportunity synced via configured CRM API.',
        variant: 'success',
      });
    } else {
      addToast({
        title: 'CRM Transfer Failed',
        description: res.error || 'Verify Aeterna One CRM configuration in Settings.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Search & Filters Bar */}
      <div className="rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2] p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-[#52584D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search organisations, industries, locations, or contacts..."
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
            />
          </div>

          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-[#F7F5EF] bg-[#E8412C] hover:bg-[#C4301D] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Organisation</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            aria-label="Filter by organisation type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17]"
          >
            <option value="All">All Types</option>
            {ORG_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by industry"
            value={industryFilter}
            onChange={(e) => setIndustryFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17]"
          >
            <option value="All">All Industries</option>
            {industries.map((ind) => (
              <option key={ind} value={ind}>
                {ind}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by location"
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17]"
          >
            <option value="All">All Locations</option>
            {locations.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by verification status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17]"
          >
            <option value="ActiveOnly">Active (Hide Archived)</option>
            <option value="All">All Statuses</option>
            <option value="Verified">Verified</option>
            <option value="Pending Review">Pending Review</option>
            <option value="Unverified">Unverified</option>
            <option value="Archived">Archived</option>
          </select>
        </div>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No organisations match your filters"
          description="Try clearing search keywords or switching verification status filters."
          actionLabel="Reset Filters"
          onAction={() => {
            setSearch('');
            setTypeFilter('All');
            setIndustryFilter('All');
            setLocationFilter('All');
            setStatusFilter('ActiveOnly');
          }}
        />
      ) : (
        <div className="rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[920px]">
              <thead>
                <tr className="bg-[#E5ECD9] border-b border-[#D8D2C2] text-[11px] font-bold uppercase tracking-wider text-[#39462D]">
                  <th className="py-3.5 px-4">Organisation Name</th>
                  <th className="py-3.5 px-4">Type</th>
                  <th className="py-3.5 px-4">Industry</th>
                  <th className="py-3.5 px-4">Location</th>
                  <th className="py-3.5 px-4">Website</th>
                  <th className="py-3.5 px-4">Source</th>
                  <th className="py-3.5 px-4">Verification</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8D2C2] text-sm">
                {filtered.map((org) => (
                  <tr key={org.id} className="hover:bg-[#F7F5EF] transition-colors">
                    <td className="py-3.5 px-4">
                      <p className="font-bold text-[#181A17]">{org.name}</p>
                      <p className="text-xs text-[#52584D]">
                        {org.contacts.length} contact(s) · {org.opportunities.length} opportunity(ies)
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-semibold text-[#39462D]">
                      {org.type}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#52584D]">{org.industry}</td>
                    <td className="py-3.5 px-4 text-xs text-[#52584D]">{org.location}</td>
                    <td className="py-3.5 px-4 text-xs">
                      <a
                        href={org.website}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-[#181A17] hover:text-[#E8412C]"
                      >
                        <span className="truncate max-w-[140px]">
                          {org.website.replace(/^https?:\/\//, '')}
                        </span>
                        <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                      </a>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono font-semibold text-[#181A17]">
                      {org.dataSource}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusIndicator status={org.verificationStatus} />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewingId(org.id)}
                          title="View Details, Contacts & Opportunities"
                          className="p-2 rounded-lg bg-[#E5ECD9] text-[#181A17] hover:bg-[#9CAF88] transition-colors"
                          aria-label={`View ${org.name}`}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingOrg({ ...org })}
                          title="Edit Organisation"
                          className="p-2 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] hover:bg-[#EBE6D8] transition-colors"
                          aria-label={`Edit ${org.name}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {org.verificationStatus !== 'Archived' && (
                          <button
                            type="button"
                            onClick={() => setArchivingOrg(org)}
                            title="Archive Organisation"
                            className="p-2 rounded-lg bg-[#FDECE9] text-[#E8412C] hover:bg-[#E8412C] hover:text-[#F7F5EF] transition-colors"
                            aria-label={`Archive ${org.name}`}
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Detailed Organisation View Modal (Overview + Contacts + Opportunities + Research Evidence + CRM Handover) */}
      <Modal
        open={Boolean(viewingOrg)}
        onClose={() => setViewingId(null)}
        title={viewingOrg?.name || 'Organisation Details'}
        subtitle={
          viewingOrg
            ? `${viewingOrg.type} · ${viewingOrg.industry} · ${viewingOrg.location}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
      >
        {viewingOrg && (
          <div className="space-y-6">
            {/* Evidence & Notes */}
            <div className="rounded-2xl bg-[#E5ECD9] border border-[#9CAF88] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#39462D]">
                  Research Evidence &amp; Provenance ({viewingOrg.dataSource})
                </span>
                <StatusIndicator status={viewingOrg.verificationStatus} />
              </div>
              <p className="text-xs text-[#181A17] leading-relaxed">{viewingOrg.researchEvidence}</p>
              <p className="text-xs text-[#52584D]">{viewingOrg.notes}</p>
            </div>

            {/* Related Contacts */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#181A17]">
                <Users className="w-4 h-4 text-[#E8412C]" />
                <span>Related Contacts ({viewingOrg.contacts.length})</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {viewingOrg.contacts.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] p-3.5 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#181A17]">{c.name}</span>
                      {c.primary && (
                        <span className="font-semibold text-[#E8412C]">Primary</span>
                      )}
                    </div>
                    <p className="text-[#52584D]">{c.role}</p>
                    <p className="font-mono text-[#181A17]">{c.email}</p>
                    <p className="font-mono text-[#52584D]">{c.phone}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Associated Opportunities & Proposals + Aeterna One CRM Handover */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-[#181A17]">
                  <Briefcase className="w-4 h-4 text-[#39462D]" />
                  <span>
                    Opportunities, Proposals &amp; CRM Handover ({viewingOrg.opportunities.length})
                  </span>
                </div>
              </div>

              <div className="space-y-3">
                {viewingOrg.opportunities.map((opp) => (
                  <div
                    key={opp.id}
                    className="rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-[#181A17]">{opp.title}</p>
                        <span className="text-xs font-mono font-bold text-[#E8412C] tabular-nums">
                          {opp.estimatedValue}
                        </span>
                      </div>
                      <p className="text-xs text-[#52584D]">
                        {opp.service} · Stage: <strong className="text-[#181A17]">{opp.stage}</strong>
                      </p>
                      <p className="text-xs text-[#52584D]">{opp.proposalSummary}</p>
                    </div>

                    {opp.crmTransferred ? (
                      <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#E5ECD9] text-[#39462D] text-xs font-bold shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Synced ({opp.crmReferenceId})</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleTransferCrm(viewingOrg.id, opp.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D] text-xs font-bold shrink-0 transition-colors"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Transfer to Aeterna One CRM</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Add Opportunity Form */}
              <form
                onSubmit={handleAddOpportunity}
                className="rounded-xl bg-[#EBE6D8]/60 border border-[#D8D2C2] p-4 space-y-3"
              >
                <p className="text-xs font-bold text-[#181A17]">Log New Opportunity / Proposal</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    required
                    value={oppTitle}
                    onChange={(e) => setOppTitle(e.target.value)}
                    placeholder="Opportunity title"
                    className="px-3 py-2 text-xs rounded-lg bg-[#FCFBF8] border border-[#D8D2C2]"
                  />
                  <select
                    value={oppService}
                    onChange={(e) => setOppService(e.target.value)}
                    className="px-3 py-2 text-xs rounded-lg bg-[#FCFBF8] border border-[#D8D2C2]"
                  >
                    {PUBLIC_SERVICES.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={oppValue}
                    onChange={(e) => setOppValue(e.target.value)}
                    placeholder="Est. value"
                    className="px-3 py-2 text-xs rounded-lg bg-[#FCFBF8] border border-[#D8D2C2]"
                  />
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={oppSummary}
                    onChange={(e) => setOppSummary(e.target.value)}
                    placeholder="Brief proposal summary..."
                    className="flex-1 px-3 py-2 text-xs rounded-lg bg-[#FCFBF8] border border-[#D8D2C2]"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg text-xs font-bold bg-[#181A17] text-[#F7F5EF] hover:bg-[#39462D] whitespace-nowrap"
                  >
                    Add Opportunity
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Organisation Modal */}
      <Modal
        open={Boolean(editingOrg)}
        onClose={() => setEditingOrg(null)}
        title="Edit Organisation"
        maxWidthClass="max-w-lg"
      >
        {editingOrg && (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">Name</label>
              <input
                type="text"
                required
                value={editingOrg.name}
                onChange={(e) => setEditingOrg({ ...editingOrg, name: e.target.value })}
                className="w-full px-3.5 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#181A17] mb-1">Type</label>
                <select
                  value={editingOrg.type}
                  onChange={(e) =>
                    setEditingOrg({ ...editingOrg, type: e.target.value as OrganisationType })
                  }
                  className="w-full px-3 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
                >
                  {ORG_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#181A17] mb-1">
                  Verification Status
                </label>
                <select
                  value={editingOrg.verificationStatus}
                  onChange={(e) =>
                    setEditingOrg({
                      ...editingOrg,
                      verificationStatus: e.target.value as VerificationStatus,
                    })
                  }
                  className="w-full px-3 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
                >
                  <option value="Verified">Verified</option>
                  <option value="Pending Review">Pending Review</option>
                  <option value="Unverified">Unverified</option>
                  <option value="Archived">Archived</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#181A17] mb-1">Industry</label>
                <input
                  type="text"
                  value={editingOrg.industry}
                  onChange={(e) => setEditingOrg({ ...editingOrg, industry: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#181A17] mb-1">Location</label>
                <input
                  type="text"
                  value={editingOrg.location}
                  onChange={(e) => setEditingOrg({ ...editingOrg, location: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">Notes</label>
              <textarea
                rows={3}
                value={editingOrg.notes}
                onChange={(e) => setEditingOrg({ ...editingOrg, notes: e.target.value })}
                className="w-full px-3.5 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingOrg(null)}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-[#D8D2C2] bg-[#FCFBF8]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold rounded-lg bg-[#E8412C] text-[#F7F5EF]"
              >
                Save Changes
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Add Organisation Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add New Organisation"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleAddOrg} className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-[#181A17] mb-1">
              Organisation Name *
            </label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">Type</label>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as OrganisationType)}
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
              >
                {ORG_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">Data Source</label>
              <input
                type="text"
                value={newSource}
                onChange={(e) => setNewSource(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">Industry *</label>
              <input
                type="text"
                required
                value={newIndustry}
                onChange={(e) => setNewIndustry(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">Location *</label>
              <input
                type="text"
                required
                value={newLocation}
                onChange={(e) => setNewLocation(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-[#181A17] mb-1">Website</label>
            <input
              type="url"
              value={newWebsite}
              onChange={(e) => setNewWebsite(e.target.value)}
              placeholder="https://example.in"
              className="w-full px-3.5 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
            />
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <input
              type="text"
              value={newContact}
              onChange={(e) => setNewContact(e.target.value)}
              placeholder="Contact Name"
              className="px-3 py-2 text-xs rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
            />
            <input
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="Contact Email"
              className="px-3 py-2 text-xs rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
            />
            <input
              type="tel"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="Phone"
              className="px-3 py-2 text-xs rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="px-4 py-2 text-xs font-semibold rounded-lg border border-[#D8D2C2] bg-[#FCFBF8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-bold rounded-lg bg-[#E8412C] text-[#F7F5EF]"
            >
              Save Organisation
            </button>
          </div>
        </form>
      </Modal>

      {/* Archive Confirm */}
      <ConfirmDialog
        open={Boolean(archivingOrg)}
        onClose={() => setArchivingOrg(null)}
        onConfirm={() => {
          if (archivingOrg) {
            archiveOrganisation(archivingOrg.id);
            addToast({
              title: 'Organisation archived',
              description: `${archivingOrg.name} moved to Archived status.`,
              variant: 'info',
            });
          }
        }}
        title="Archive Organisation"
        description={`Archive ${archivingOrg?.name ?? ''}? You can restore it anytime by switching the verification status filter to Archived.`}
        confirmLabel="Archive"
        destructive
      />
    </div>
  );
}
