import { useState } from 'react';
import { Compass, Download, FileSearch, Loader2, Search } from 'lucide-react';
import { useCrm } from '../../../context/CrmContext';
import { OrganisationType } from '../../../types/crm';
import { useToast } from '../../ui/ToastContext';

interface DiscoverResultRow {
  id: string;
  name: string;
  type: OrganisationType;
  industry: string;
  location: string;
  website: string;
  source: string;
  provenance: string;
  collectedAt: string;
  imported: boolean;
}

const SAMPLE_DISCOVERY_FEED: DiscoverResultRow[] = [
  {
    id: 'disc-01',
    name: 'Aravalli MedTech Innovations Pvt. Ltd.',
    type: 'Company',
    industry: 'Medical Devices',
    location: 'Bengaluru, Karnataka',
    website: 'https://aravallimedtech.example.in',
    source: 'MCA',
    provenance: 'MCA Master Dataset · CIN U33100KA2023PTC112041',
    collectedAt: '2026-11-28',
    imported: false,
  },
  {
    id: 'disc-02',
    name: 'Narmada Institute of Design & Computing',
    type: 'College',
    industry: 'Technical Education',
    location: 'Indore, Madhya Pradesh',
    website: 'https://nidc.example.edu.in',
    source: 'AICTE',
    provenance: 'AICTE Approved Institutional Directory 2026',
    collectedAt: '2026-11-27',
    imported: false,
  },
  {
    id: 'disc-03',
    name: 'VayuGrid Mobility Ventures',
    type: 'Startup',
    industry: 'EV Fleet Software',
    location: 'Pune, Maharashtra',
    website: 'https://vayugrid.example.com',
    source: 'Startup India',
    provenance: 'DPIIT Recognised Startup Registry Snapshot',
    collectedAt: '2026-11-26',
    imported: false,
  },
];

export function DiscoverOrganisationsTab({
  onNavigateTab,
}: {
  onNavigateTab: (tab: 'all' | 'discover' | 'sources' | 'research') => void;
}) {
  const { dataSources, addOrganisation, addResearchSampleDiscovery } = useCrm();
  const { addToast } = useToast();

  const [query, setQuery] = useState('');
  const [source, setSource] = useState('All Sources');
  const [orgType, setOrgType] = useState('All');
  const [industry, setIndustry] = useState('');
  const [location, setLocation] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<DiscoverResultRow[]>(SAMPLE_DISCOVERY_FEED);

  const handleDiscover = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    window.setTimeout(() => {
      setLoading(false);
      const chosenSource = source === 'All Sources' ? 'MCA' : source;
      const newRow: DiscoverResultRow = {
        id: `disc-${Date.now()}`,
        name: query.trim()
          ? `${query.trim()} Solutions (${chosenSource} Match)`
          : `Horizon Systems (${chosenSource} Discovery)`,
        type: (orgType === 'All' ? 'Company' : orgType) as OrganisationType,
        industry: industry.trim() || 'Digital Commerce & Software',
        location: location.trim() || 'Bengaluru, Karnataka',
        website: 'https://discovered-entity.example.in',
        source: chosenSource,
        provenance: `Permitted ${chosenSource} dataset query (Frontend Demo)`,
        collectedAt: new Date().toISOString().slice(0, 10),
        imported: false,
      };
      setResults((prev) => [newRow, ...prev]);
      addToast({
        title: 'Discovery preview complete',
        description: `Returned permitted dataset snapshot via ${chosenSource}.`,
        variant: 'info',
      });
    }, 550);
  };

  const handleImport = (row: DiscoverResultRow) => {
    addOrganisation({
      name: row.name,
      type: row.type,
      industry: row.industry,
      location: row.location,
      website: row.website,
      dataSource: row.source,
      verificationStatus: 'Pending Review',
      contactPerson: 'Research Contact Pending',
      contactEmail: 'pending@example.com',
      contactPhone: '—',
      notes: `Imported from Discover Organisations (${row.provenance}).`,
      researchEvidence: row.provenance,
    });
    setResults((prev) => prev.map((r) => (r.id === row.id ? { ...r, imported: true } : r)));
    addToast({
      title: 'Imported to Organisations',
      description: `${row.name} saved for verification.`,
      variant: 'success',
    });
  };

  const handleReviewResearch = (row: DiscoverResultRow) => {
    addResearchSampleDiscovery(row.source);
    addToast({
      title: 'Queued for Research Results',
      description: `Added ${row.source} sample evidence entry.`,
      variant: 'info',
    });
    onNavigateTab('research');
  };

  return (
    <div className="space-y-5">
      {/* Discovery Query Controls */}
      <form
        onSubmit={handleDiscover}
        className="rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2] p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#181A17]">
            <Compass className="w-4 h-4 text-[#E8412C]" />
            <span>Discover Organisations via Permitted Sources</span>
          </div>
          <span className="text-xs text-[#52584D]">
            Frontend demonstration using official datasets &amp; manual exports
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-[#52584D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Keywords, company name, or sector..."
              className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2]"
            />
          </div>

          <select
            aria-label="Data source selector"
            value={source}
            onChange={(e) => setSource(e.target.value)}
            className="px-3 py-2.5 text-xs font-semibold rounded-xl bg-[#F7F5EF] border border-[#D8D2C2]"
          >
            <option value="All Sources">All Sources</option>
            {dataSources.map((ds) => (
              <option key={ds.id} value={ds.name}>
                {ds.name} ({ds.status})
              </option>
            ))}
          </select>

          <select
            aria-label="Organisation type filter"
            value={orgType}
            onChange={(e) => setOrgType(e.target.value)}
            className="px-3 py-2.5 text-xs font-semibold rounded-xl bg-[#F7F5EF] border border-[#D8D2C2]"
          >
            <option value="All">All Org Types</option>
            <option value="Company">Company</option>
            <option value="Startup">Startup</option>
            <option value="College">College</option>
            <option value="University">University</option>
            <option value="Institution">Institution</option>
          </select>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D] disabled:opacity-60 transition-colors"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Discovering...</span>
              </>
            ) : (
              <>
                <Search className="w-4 h-4" />
                <span>Discover</span>
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
            placeholder="Filter by industry (optional)"
            className="px-3.5 py-2 text-xs rounded-xl bg-[#F7F5EF] border border-[#D8D2C2]"
          />
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Filter by city or state (optional)"
            className="px-3.5 py-2 text-xs rounded-xl bg-[#F7F5EF] border border-[#D8D2C2]"
          />
        </div>
      </form>

      {/* Discovery Results Table */}
      <div className="rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[840px]">
            <thead>
              <tr className="bg-[#E5ECD9] border-b border-[#D8D2C2] text-[11px] font-bold uppercase tracking-wider text-[#39462D]">
                <th className="py-3.5 px-4">Discovered Organisation</th>
                <th className="py-3.5 px-4">Type &amp; Industry</th>
                <th className="py-3.5 px-4">Location</th>
                <th className="py-3.5 px-4">Source Provenance</th>
                <th className="py-3.5 px-4">Collected</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8D2C2] text-sm">
              {results.map((row) => (
                <tr key={row.id} className="hover:bg-[#F7F5EF]">
                  <td className="py-3.5 px-4">
                    <p className="font-bold text-[#181A17]">{row.name}</p>
                    <p className="text-xs text-[#52584D]">{row.website}</p>
                  </td>
                  <td className="py-3.5 px-4 text-xs">
                    <p className="font-semibold text-[#181A17]">{row.type}</p>
                    <p className="text-[#52584D]">{row.industry}</p>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-[#52584D]">{row.location}</td>
                  <td className="py-3.5 px-4 text-xs">
                    <p className="font-mono font-bold text-[#39462D]">{row.source}</p>
                    <p className="text-[#52584D]">{row.provenance}</p>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-[#52584D] tabular-nums">
                    {row.collectedAt}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => handleReviewResearch(row)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] hover:bg-[#E5ECD9]"
                      >
                        <FileSearch className="w-3.5 h-3.5" />
                        <span>Review</span>
                      </button>
                      <button
                        type="button"
                        disabled={row.imported}
                        onClick={() => handleImport(row)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                          row.imported
                            ? 'bg-[#E5ECD9] text-[#39462D] cursor-default'
                            : 'bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D]'
                        }`}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{row.imported ? 'Imported' : 'Import'}</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
