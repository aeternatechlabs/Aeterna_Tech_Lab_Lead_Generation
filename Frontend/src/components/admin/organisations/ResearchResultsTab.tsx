import { ArrowUpRight, CheckCircle2, Info, Plus } from 'lucide-react';
import { useCrm } from '../../../context/CrmContext';
import { StatusIndicator } from '../../ui/StatusIndicator';
import { useToast } from '../../ui/ToastContext';

export function ResearchResultsTab() {
  const { researchResults, verifyResearchResult, promoteResearchToOrganisation } = useCrm();
  const { addToast } = useToast();

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#FDECE9] border border-[#E8412C]/35 p-4 flex items-start gap-3 text-xs text-[#181A17]">
        <Info className="w-4 h-4 text-[#E8412C] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <span className="font-bold">Fact vs. AI Assumption Distinction:</span> Records labelled{' '}
          <strong>Verified Fact</strong> cite primary registry entries. Records labelled{' '}
          <strong>AI Suggestion</strong> represent automated hypotheses requiring researcher review
          before CRM promotion.
        </p>
      </div>

      <div className="rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[980px]">
            <thead>
              <tr className="bg-[#E5ECD9] border-b border-[#D8D2C2] text-[11px] font-bold uppercase tracking-wider text-[#39462D]">
                <th className="py-3.5 px-4">Organisation &amp; Website</th>
                <th className="py-3.5 px-4">Source URL</th>
                <th className="py-3.5 px-4">Research Summary &amp; Evidence</th>
                <th className="py-3.5 px-4">Date</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Confidence</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8D2C2] text-sm">
              {researchResults.map((res) => (
                <tr key={res.id} className="hover:bg-[#F7F5EF]">
                  <td className="py-3.5 px-4">
                    <p className="font-bold text-[#181A17]">{res.organisationName}</p>
                    <a
                      href={res.website}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-[#52584D] hover:text-[#E8412C]"
                    >
                      <span>{res.website.replace(/^https?:\/\//, '')}</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </a>
                  </td>
                  <td className="py-3.5 px-4 text-xs">
                    <p className="font-mono font-bold text-[#39462D]">{res.sourceName}</p>
                    <a
                      href={res.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#52584D] hover:underline truncate max-w-[150px] block"
                    >
                      {res.sourceUrl}
                    </a>
                  </td>
                  <td className="py-3.5 px-4 max-w-sm space-y-1">
                    <p className="text-xs text-[#181A17] leading-relaxed">{res.summary}</p>
                    <p className="text-[11px] font-mono text-[#52584D]">{res.evidenceInfo}</p>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-[#52584D] tabular-nums">
                    {res.collectionDate}
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusIndicator status={res.verificationStatus} />
                  </td>
                  <td className="py-3.5 px-4 text-xs font-mono font-semibold text-[#181A17] tabular-nums">
                    {res.confidence}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center justify-end gap-2">
                      {res.verificationStatus !== 'Verified Fact' && (
                        <button
                          type="button"
                          onClick={() => {
                            verifyResearchResult(res.id);
                            addToast({
                              title: 'Evidence verified',
                              description: `${res.organisationName} marked as Verified Fact.`,
                              variant: 'success',
                            });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#E5ECD9] text-[#181A17] hover:bg-[#9CAF88]"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Verify</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={res.promoted}
                        onClick={() => {
                          promoteResearchToOrganisation(res.id);
                          addToast({
                            title: 'Promoted to All Organisations',
                            description: `${res.organisationName} is now in the CRM pipeline.`,
                            variant: 'success',
                          });
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold ${
                          res.promoted
                            ? 'bg-[#EBE6D8] text-[#52584D] cursor-default'
                            : 'bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D]'
                        }`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{res.promoted ? 'Saved' : 'Save Org'}</span>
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
