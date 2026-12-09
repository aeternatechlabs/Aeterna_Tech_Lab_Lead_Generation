import { useState } from 'react';
import { AllOrganisationsTab } from '../../components/admin/organisations/AllOrganisationsTab';
import { DiscoverOrganisationsTab } from '../../components/admin/organisations/DiscoverOrganisationsTab';
import { IntelligenceHub } from '../../components/admin/intelligence/IntelligenceHub';

type LeadsTabKey = 'all' | 'discover' | 'reports';

export function OrganisationsPage() {
  const [activeTab, setActiveTab] = useState<LeadsTabKey>('all');
  const [showSavedCrmOrgs, setShowSavedCrmOrgs] = useState(false);

  const tabs: { key: LeadsTabKey; label: string }[] = [
    { key: 'all', label: 'All Leads' },
    { key: 'discover', label: 'Find New Leads' },
    { key: 'reports', label: 'Reports' },
  ];

  return (
    <div className="space-y-6 w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#181A17]">Leads</h2>
          <p className="text-sm text-[#52584D] mt-1">
            Search Indian businesses, check their websites, and find public contacts.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Leads views"
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#EBE6D8] w-fit"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.key)}
                className={`min-h-[40px] px-4 py-2 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#FCFBF8] text-[#181A17] font-semibold shadow-xs'
                    : 'text-[#52584D] hover:text-[#181A17]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {activeTab === 'all' && (
        <div className="space-y-4">
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => setShowSavedCrmOrgs((v) => !v)}
              className="text-xs font-semibold text-[#39462D] hover:underline"
            >
              {showSavedCrmOrgs ? 'Back to live leads directory' : 'View saved CRM organisations'}
            </button>
          </div>
          {showSavedCrmOrgs ? <AllOrganisationsTab /> : <IntelligenceHub mode="leads" />}
        </div>
      )}

      {activeTab === 'discover' && (
        <DiscoverOrganisationsTab
          onNavigateTab={(tab) => setActiveTab(tab === 'all' ? 'all' : 'reports')}
        />
      )}

      {activeTab === 'reports' && <IntelligenceHub mode="reports" />}
    </div>
  );
}
