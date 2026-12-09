import React, { useState } from 'react';
import { Compass, Info, Upload } from 'lucide-react';
import { useCrm } from '../../../context/CrmContext';
import { StatusIndicator } from '../../ui/StatusIndicator';
import { Modal } from '../../ui/Modal';
import { useToast } from '../../ui/ToastContext';

export function SourceDirectoryTab({
  onNavigateToDiscover,
}: {
  onNavigateToDiscover: () => void;
}) {
  const { dataSources, importCsvOrganisations } = useCrm();
  const { addToast } = useToast();

  const [csvModalSource, setCsvModalSource] = useState<string | null>(null);
  const [csvFileName, setCsvFileName] = useState<string>('');

  const phases = [
    { order: 1, title: 'Phase 1 — Initial Sources (MCA, UGC, AICTE)' },
    { order: 2, title: 'Phase 2 — Discovery Expansion (Startup India, GeM)' },
    { order: 3, title: 'Phase 3 — Corporate Intelligence (ZaubaCorp)' },
    { order: 4, title: 'Phase 4 — Platform Research (LinkedIn, Upwork, Freelancer.com)' },
  ];

  const handleCsvSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvModalSource) return;
    importCsvOrganisations(csvModalSource, [
      {
        name: `${csvModalSource} Imported Org — Astra Digital Systems`,
        type: csvModalSource === 'UGC' || csvModalSource === 'AICTE' ? 'College' : 'Company',
        industry: 'Technology & Digital Platforms',
        location: 'Bengaluru, Karnataka',
        website: 'https://astradigital.example.in',
      },
    ]);
    addToast({
      title: 'CSV/Excel import completed (Demo)',
      description: `Added permitted ${csvModalSource} records to All Organisations.`,
      variant: 'success',
    });
    setCsvModalSource(null);
    setCsvFileName('');
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#E5ECD9] border border-[#9CAF88] p-4 flex items-start gap-3 text-xs text-[#181A17]">
        <Info className="w-4 h-4 text-[#39462D] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <span className="font-bold">Authorised Data Policy:</span> Only official APIs, permitted
          open datasets, licensed feeds, and manual CSV/Excel imports are supported. Unauthorised
          scraping or access bypasses are strictly excluded.
        </p>
      </div>

      {phases.map((phase) => {
        const items = dataSources.filter((d) => d.phaseOrder === phase.order);
        return (
          <div key={phase.order} className="space-y-3">
            <h3 className="font-display text-base font-bold text-[#181A17]">{phase.title}</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {items.map((ds) => (
                <div
                  key={ds.id}
                  className="rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-base font-bold text-[#181A17]">{ds.name}</p>
                        <p className="text-[11px] font-semibold text-[#52584D]">{ds.category}</p>
                      </div>
                      <StatusIndicator status={ds.status} />
                    </div>

                    <p className="text-xs text-[#52584D] leading-relaxed">{ds.description}</p>
                    <p className="text-[11px] text-[#39462D] bg-[#F7F5EF] rounded-lg px-2.5 py-1.5 border border-[#D8D2C2]">
                      {ds.apiNote}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#D8D2C2] flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-[#52584D] tabular-nums">
                      {ds.lastSyncDate ? `Sync: ${ds.lastSyncDate}` : 'Not synced yet'}
                    </span>

                    <div className="flex items-center gap-2">
                      {ds.supportsCsvImport && (
                        <button
                          type="button"
                          onClick={() => setCsvModalSource(ds.name)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#E5ECD9] text-[#181A17] hover:bg-[#9CAF88]"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>CSV</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onNavigateToDiscover}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[#181A17] text-[#F7F5EF] hover:bg-[#E8412C] transition-colors"
                      >
                        <Compass className="w-3.5 h-3.5" />
                        <span>Discover</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}

      {/* CSV/Excel Import Modal */}
      <Modal
        open={Boolean(csvModalSource)}
        onClose={() => setCsvModalSource(null)}
        title={`Import Permitted CSV / Excel (${csvModalSource ?? ''})`}
        subtitle="Upload exported registry datasets into All Organisations"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCsvSubmit} className="space-y-4">
          <label className="flex flex-col items-center justify-center gap-2 p-6 rounded-xl border-2 border-dashed border-[#9CAF88] bg-[#E5ECD9]/45 cursor-pointer text-center">
            <Upload className="w-6 h-6 text-[#39462D]" />
            <span className="text-xs font-bold text-[#181A17]">
              {csvFileName || 'Choose .csv or .xlsx file (Demo supports instant sample import)'}
            </span>
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={(e) => setCsvFileName(e.target.files?.[0]?.name ?? '')}
              className="sr-only"
            />
          </label>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setCsvModalSource(null)}
              className="px-4 py-2 text-xs font-semibold rounded-lg border border-[#D8D2C2] bg-[#FCFBF8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-bold rounded-lg bg-[#E8412C] text-[#F7F5EF]"
            >
              Run Import
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
