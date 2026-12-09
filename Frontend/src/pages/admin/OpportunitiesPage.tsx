import { useCallback, useEffect, useState } from 'react';
import { BriefcaseBusiness, CheckCircle2, FileUp, Plus, RefreshCw, Save, Search, ShieldCheck, XCircle } from 'lucide-react';
import { opportunityApi, type CapabilitySettings, type OpportunityDto } from '../../services/opportunityApi';

type Tab = 'opportunities' | 'pipeline' | 'capabilities' | 'connectors';
const inputClass = 'w-full min-h-10 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] px-3 py-2 text-sm text-[#181A17]';
const buttonClass = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#181A17] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';
const blankForm = { title: '', description: '', opportunityType: 'marketplace_project', sourceUrl: '', clientName: '', category: 'Web Development', technologies: '', requiredSkills: '', scope: '', budgetMin: '', budgetMax: '', permissionEvidence: '' };

export function OpportunitiesPage() {
  const [tab, setTab] = useState<Tab>('opportunities');
  const [items, setItems] = useState<OpportunityDto[]>([]);
  const [dashboard, setDashboard] = useState<{ total: number; pending: number; qualified: number; rejected: number; pipeline: Record<string, number> } | null>(null);
  const [settings, setSettings] = useState<CapabilitySettings | null>(null);
  const [connectors, setConnectors] = useState<Array<{ code: string; name: string; status: string; credentialPresent: boolean; credentialsVerified: boolean; permissionVerified: boolean; explicitlyEnabled: boolean; canCollect: boolean; credentialEnv: string }>>([]);
  const [form, setForm] = useState(blankForm);
  const [search, setSearch] = useState('');
  const [reviewFilter, setReviewFilter] = useState('');
  const [csvText, setCsvText] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true); setError('');
    try {
      const [list, summary] = await Promise.all([opportunityApi.list({ q: search, reviewStatus: reviewFilter, page: 1, pageSize: 50 }), opportunityApi.dashboard()]);
      setItems(list.items); setDashboard(summary);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load opportunities.'); }
    finally { setBusy(false); }
  }, [search, reviewFilter]);

  const loadSettings = useCallback(async () => {
    try { const result = await opportunityApi.capabilities(); setSettings(result.settings); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not load capabilities.'); }
  }, []);

  const loadConnectors = useCallback(async () => {
    try { const result = await opportunityApi.connectors(); setConnectors(result.connectors); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not load connector readiness.'); }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (tab === 'capabilities') void loadSettings(); if (tab === 'connectors') void loadConnectors(); }, [tab, loadSettings, loadConnectors]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const result = await opportunityApi.create({ title: form.title, description: form.description, opportunityType: form.opportunityType, source: form.sourceUrl ? 'project_url' : 'admin_manual', sourceUrl: form.sourceUrl || undefined, clientName: form.clientName || undefined, category: form.category, technologies: form.technologies.split(',').map(v => v.trim()).filter(Boolean), requiredSkills: form.requiredSkills.split(',').map(v => v.trim()).filter(Boolean), scope: form.scope, budget: { min: form.budgetMin ? Number(form.budgetMin) : undefined, max: form.budgetMax ? Number(form.budgetMax) : undefined, currency: 'INR', period: 'unknown' }, permissionConfirmed: true, permissionEvidence: form.permissionEvidence });
      setNotice(result.duplicate ? 'This opportunity already exists; the existing record was retained.' : 'Opportunity saved and automatically scored.'); setForm(blankForm); await load();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save opportunity.'); }
    finally { setBusy(false); }
  };

  const verifyConnectorPermission = async (connector: (typeof connectors)[number]) => {
    if (connector.permissionVerified) { await updateConnector(connector.code, { permissionVerified: false }); return; }
    const evidence = window.prompt(`Record the provider permission evidence for ${connector.name} (approval URL, contract, or authorization reference):`);
    if (!evidence?.trim()) return;
    await updateConnector(connector.code, { permissionVerified: true, permissionEvidence: evidence.trim() });
  };

  const review = async (item: OpportunityDto, status: 'qualified' | 'rejected') => {
    const note = window.prompt(`Review note for ${item.title}`, '') ?? null; if (note === null) return;
    try { await opportunityApi.review(item._id, status, note); setNotice(`Opportunity ${status}.`); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Review failed.'); }
  };

  const updateStage = async (item: OpportunityDto, salesStage: string) => {
    try { await opportunityApi.pipeline(item._id, { salesStage }); setNotice('Sales pipeline updated.'); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Pipeline update failed.'); }
  };

  const importCsv = async () => {
    setBusy(true); setError(''); setNotice('');
    try { const result = await opportunityApi.importCsv(csvText); setNotice(`CSV import: ${result.created} created, ${result.duplicates} duplicates, ${result.failed} failed.`); if (result.errors.length) setError(result.errors.slice(0, 8).join('\n')); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'CSV import failed.'); }
    finally { setBusy(false); }
  };

  const saveCapabilities = async () => {
    if (!settings) return; setBusy(true); setError(''); setNotice('');
    try { const result = await opportunityApi.saveCapabilities(settings); setSettings(result.settings); setNotice(`Capabilities saved. ${result.rescored} existing opportunities rescored.`); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not save capabilities.'); }
    finally { setBusy(false); }
  };

  const updateCapability = (index: number, field: 'name' | 'technologies' | 'keywords', value: string) => setSettings(current => current ? ({ ...current, capabilities: current.capabilities.map((cap, i) => i === index ? { ...cap, [field]: field === 'name' ? value : value.split(',').map(v => v.trim()).filter(Boolean) } : cap) }) : current);

  const updateConnector = async (code: string, payload: Record<string, unknown>) => {
    try { await opportunityApi.updateConnector(code, payload); await loadConnectors(); setNotice('Connector readiness updated.'); }
    catch (err) { setError(err instanceof Error ? err.message : 'Connector update failed.'); }
  };

  const tabs: Array<{ key: Tab; label: string }> = [{ key: 'opportunities', label: 'Discover & Review' }, { key: 'pipeline', label: 'Sales Pipeline' }, { key: 'capabilities', label: 'Aeterna Capabilities' }, { key: 'connectors', label: 'Source Readiness' }];

  return <div className="w-full space-y-6 text-[#181A17]">
    <div className="flex flex-wrap items-start justify-between gap-4"><div><div className="flex items-center gap-2"><BriefcaseBusiness className="h-6 w-6"/><h2 className="font-display text-2xl font-bold">Project Opportunities</h2></div><p className="mt-1 text-sm text-[#52584D]">Find, qualify and manage software projects that match Aeterna's capabilities.</p></div><button className={buttonClass} onClick={() => { setTab('opportunities'); document.getElementById('opportunity-form')?.scrollIntoView({ behavior: 'smooth' }); }}><Plus className="h-4 w-4"/> Add opportunity</button></div>
    <div className="rounded-xl border border-[#D8D2C2] bg-[#FCFBF8] p-4"><div className="flex flex-wrap items-center gap-2 text-sm"><ShieldCheck className="h-4 w-4 text-[#526B3C]"/><strong>Manual discovery is active.</strong><span className="text-[#52584D]">External API integrations are pending; no marketplace scraping or fake live results are used.</span></div></div>
    {dashboard && <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[{ label: 'All opportunities', value: dashboard.total }, { label: 'Awaiting review', value: dashboard.pending }, { label: 'Qualified', value: dashboard.qualified }, { label: 'Rejected', value: dashboard.rejected }].map(card => <div key={card.label} className="rounded-xl border border-[#D8D2C2] bg-[#FCFBF8] p-4"><p className="text-xs text-[#52584D]">{card.label}</p><p className="mt-1 text-2xl font-bold tabular-nums">{card.value}</p></div>)}</div>}
    <div className="flex gap-1 overflow-x-auto rounded-lg bg-[#EBE6D8] p-1">{tabs.map(item => <button key={item.key} onClick={() => setTab(item.key)} className={`min-h-10 whitespace-nowrap rounded-md px-3 text-sm font-semibold ${tab === item.key ? 'bg-[#FCFBF8] text-[#181A17]' : 'text-[#52584D]'}`}>{item.label}</button>)}</div>
    {notice && <div role="status" className="rounded-lg border border-[#9CAF88] bg-[#E5ECD9] p-3 text-sm text-[#39462D]">{notice}</div>}{error && <div role="alert" className="whitespace-pre-line rounded-lg border border-[#E8412C]/40 bg-[#FDECE9] p-3 text-sm text-[#9C2D20]">{error}</div>}

    {tab === 'opportunities' && <div className="space-y-5">
      <section id="opportunity-form" className="rounded-xl border border-[#D8D2C2] bg-[#FCFBF8] p-5"><div className="mb-4 flex items-center gap-2"><Plus className="h-4 w-4"/><h3 className="font-semibold">Manually submit an opportunity</h3></div>
        <form onSubmit={submit} className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <input className={inputClass} placeholder="Project title *" required value={form.title} onChange={e => setForm({ ...form, title: e.target.value })}/>
          <select className={inputClass} value={form.opportunityType} onChange={e => setForm({ ...form, opportunityType: e.target.value })}><option value="marketplace_project">Marketplace project</option><option value="business_prospect">Business prospect</option></select>
          <input className={inputClass} placeholder="Category * (e.g. Web Development)" required value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}/>
          <input className={inputClass} placeholder="Client / business name" value={form.clientName} onChange={e => setForm({ ...form, clientName: e.target.value })}/>
          <input className={`${inputClass} md:col-span-2`} type="url" placeholder="Original project URL (optional)" value={form.sourceUrl} onChange={e => setForm({ ...form, sourceUrl: e.target.value })}/>
          <textarea className={`${inputClass} min-h-28 md:col-span-2`} placeholder="Project description *" required value={form.description} onChange={e => setForm({ ...form, description: e.target.value })}/>
          <input className={inputClass} placeholder="Technologies (comma separated)" value={form.technologies} onChange={e => setForm({ ...form, technologies: e.target.value })}/>
          <input className={inputClass} placeholder="Required skills (comma separated)" value={form.requiredSkills} onChange={e => setForm({ ...form, requiredSkills: e.target.value })}/>
          <textarea className={`${inputClass} min-h-20 md:col-span-2`} placeholder="Scope / deliverables" value={form.scope} onChange={e => setForm({ ...form, scope: e.target.value })}/>
          <input className={inputClass} type="number" min="0" placeholder="Minimum budget (INR)" value={form.budgetMin} onChange={e => setForm({ ...form, budgetMin: e.target.value })}/><input className={inputClass} type="number" min="0" placeholder="Maximum budget (INR)" value={form.budgetMax} onChange={e => setForm({ ...form, budgetMax: e.target.value })}/>
          <input className={`${inputClass} md:col-span-2`} placeholder="Permission evidence (e.g. public source / client supplied / licensed CSV) *" required value={form.permissionEvidence} onChange={e => setForm({ ...form, permissionEvidence: e.target.value })}/>
          <p className="text-xs text-[#52584D] md:col-span-2">By submitting, confirm that Aeterna is authorized to record and use the supplied details. URLs are stored as references; this form does not scrape them.</p>
          <div className="md:col-span-2"><button className={buttonClass} disabled={busy}><Plus className="h-4 w-4"/> Save and score opportunity</button></div>
        </form>
      </section>
      <section className="rounded-xl border border-[#D8D2C2] bg-[#FCFBF8] p-5"><div className="mb-3 flex items-center gap-2"><FileUp className="h-4 w-4"/><h3 className="font-semibold">Authorized CSV import</h3></div><p className="mb-2 text-xs text-[#52584D]">CSV headers: title, description, category, opportunityType, sourceName, sourceUrl, clientName, technologies, requiredSkills, scope, budgetMin, budgetMax, currency, budgetPeriod, permissionConfirmed, permissionEvidence, location. Only import data Aeterna is authorized to use.</p><textarea className={`${inputClass} min-h-28 font-mono text-xs`} placeholder={'title,description,category,permissionConfirmed,permissionEvidence\nExample project,Build a React dashboard,Web Development,true,Client-provided brief'} value={csvText} onChange={e => setCsvText(e.target.value)}/><button className={`${buttonClass} mt-3`} disabled={busy || !csvText.trim()} onClick={() => void importCsv()}><FileUp className="h-4 w-4"/> Import CSV</button></section>
      <div className="flex flex-wrap items-center gap-2"><div className="relative min-w-48 flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-[#777]"/><input className={`${inputClass} pl-9`} placeholder="Search title, skills, client..." value={search} onChange={e => setSearch(e.target.value)}/></div><select className="min-h-10 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] px-3 text-sm" value={reviewFilter} onChange={e => setReviewFilter(e.target.value)}><option value="">All review statuses</option><option value="pending">Pending</option><option value="qualified">Qualified</option><option value="rejected">Rejected</option></select><button className="min-h-10 rounded-lg border border-[#D8D2C2] px-3 text-sm" onClick={() => void load()}><RefreshCw className="inline h-4 w-4"/> Refresh</button></div>
      <div className="space-y-3">{items.map(item => <OpportunityCard key={item._id} item={item} onReview={review} onStage={updateStage}/ >)}{!items.length && <div className="rounded-xl border border-dashed border-[#D8D2C2] p-8 text-center text-sm text-[#52584D]">{busy ? 'Loading opportunities...' : 'No opportunities yet. Add a manual submission or import an authorized CSV.'}</div>}</div>
    </div>}

    {tab === 'pipeline' && <section className="space-y-3">{(['new', 'contacted', 'meeting', 'proposal', 'won', 'lost'] as const).map(stage => <div key={stage} className="rounded-xl border border-[#D8D2C2] bg-[#FCFBF8] p-4"><div className="mb-2 flex items-center justify-between"><h3 className="font-semibold capitalize">{stage}</h3><span className="text-xs text-[#52584D]">{dashboard?.pipeline?.[stage] || 0} opportunities</span></div>{items.filter(item => item.salesStage === stage).map(item => <div key={item._id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E2D6] py-2 text-sm"><span className="font-medium">{item.title}</span><select className="min-h-9 rounded-md border border-[#D8D2C2] bg-white px-2 text-xs" value={item.salesStage} onChange={e => void updateStage(item, e.target.value)}>{['new', 'contacted', 'meeting', 'proposal', 'won', 'lost'].map(value => <option key={value} value={value}>{value}</option>)}</select></div>)}</div>)}</section>}

    {tab === 'capabilities' && <section className="space-y-4 rounded-xl border border-[#D8D2C2] bg-[#FCFBF8] p-5"><div><h3 className="font-semibold">Aeterna technology capability profile</h3><p className="text-xs text-[#52584D]">Changes are saved to MongoDB and automatically recalculate opportunity rankings.</p></div>{settings ? <><label className="block text-xs font-semibold">Company name<input className={`${inputClass} mt-1`} value={settings.companyName} onChange={e => setSettings({ ...settings, companyName: e.target.value })}/></label>{settings.capabilities.map((cap, index) => <div key={`${cap.name}-${index}`} className="space-y-2 rounded-lg border border-[#E5DFD2] p-3"><label className="block text-xs font-semibold">Capability name<input className={`${inputClass} mt-1`} value={cap.name} onChange={e => updateCapability(index, 'name', e.target.value)}/></label><label className="block text-xs font-semibold">Technologies (comma separated)<input className={`${inputClass} mt-1`} value={cap.technologies.join(', ')} onChange={e => updateCapability(index, 'technologies', e.target.value)}/></label><label className="block text-xs font-semibold">Keywords (comma separated)<input className={`${inputClass} mt-1`} value={cap.keywords.join(', ')} onChange={e => updateCapability(index, 'keywords', e.target.value)}/></label></div>)}<button className={buttonClass} disabled={busy} onClick={() => void saveCapabilities()}><Save className="h-4 w-4"/> Save profile and rescore</button></> : <p className="text-sm text-[#52584D]">Loading capability profile...</p>}</section>}

    {tab === 'connectors' && <section className="space-y-3"><div className="rounded-xl border border-[#D8D2C2] bg-[#FCFBF8] p-4 text-sm"><strong>External collection is not active.</strong><p className="mt-1 text-xs text-[#52584D]">An API key alone does not authorize a connector. Integration, credentials, documented provider permissions and explicit admin enablement are independently required.</p></div>{connectors.map(connector => <div key={connector.code} className="rounded-xl border border-[#D8D2C2] bg-[#FCFBF8] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold">{connector.name}</h3><p className="text-xs text-[#52584D]">Required environment variable: {connector.credentialEnv}</p></div><span className="rounded-md bg-[#EBE6D8] px-2 py-1 text-xs font-semibold">{connector.status}</span></div><div className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-3"><span>Credential present: {connector.credentialPresent ? 'Yes' : 'No'}</span><span>Credentials verified: {connector.credentialsVerified ? 'Yes' : 'No'}</span><span>Permission verified: {connector.permissionVerified ? 'Yes' : 'No'}</span></div><div className="mt-3 flex flex-wrap gap-2"><button className="min-h-9 rounded-lg border border-[#D8D2C2] px-3 text-xs" onClick={() => void updateConnector(connector.code, { credentialsVerified: !connector.credentialsVerified })} disabled={!connector.credentialPresent}> {connector.credentialsVerified ? 'Unverify credentials' : 'Verify credentials'}</button><button className="min-h-9 rounded-lg border border-[#D8D2C2] px-3 text-xs" onClick={() => void verifyConnectorPermission(connector)}>{connector.permissionVerified ? 'Revoke permission verification' : 'Verify provider permission'}</button><button className="min-h-9 rounded-lg border border-[#D8D2C2] px-3 text-xs" onClick={() => void updateConnector(connector.code, { explicitlyEnabled: !connector.explicitlyEnabled })} disabled={!connector.credentialsVerified || !connector.permissionVerified || !connector.credentialPresent}>{connector.explicitlyEnabled ? 'Disable connector' : 'Enable connector'}</button></div></div>)}</section>}
  </div>;
}

function OpportunityCard({ item, onReview, onStage }: { item: OpportunityDto; onReview: (item: OpportunityDto, status: 'qualified' | 'rejected') => void; onStage: (item: OpportunityDto, stage: string) => void }) {
  return <article className="rounded-xl border border-[#D8D2C2] bg-[#FCFBF8] p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{item.title}</h3>{item.isTestData && <span className="rounded bg-[#EBE6D8] px-2 py-0.5 text-[10px] font-bold">TEST DATA</span>}<span className="rounded bg-[#E5ECD9] px-2 py-0.5 text-[10px] font-semibold capitalize">{item.reviewStatus}</span></div><p className="mt-1 text-xs text-[#52584D]">{item.category} · {item.clientName || 'Client not specified'} · {item.source}</p><p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm text-[#3F443A]">{item.description}</p>{item.technologies?.length > 0 && <p className="mt-2 text-xs text-[#52584D]">Skills: {item.technologies.join(', ')}</p>}{item.sourceUrl && <a className="mt-2 inline-block break-all text-xs text-[#39462D] underline" href={item.sourceUrl} target="_blank" rel="noreferrer">Open original source reference</a>}</div><div className="min-w-20 text-right"><p className="text-2xl font-bold tabular-nums">{item.relevanceScore}</p><p className="text-[10px] text-[#52584D]">/ 100 match</p></div></div><details className="mt-3"><summary className="cursor-pointer text-xs font-semibold text-[#39462D]">Why this score?</summary><div className="mt-2 space-y-2">{item.scoreBreakdown?.map(factor => <div key={factor.factor} className="text-xs"><div className="flex justify-between"><span>{factor.factor}</span><strong>{factor.points}/{factor.maxPoints}</strong></div><p className="text-[#52584D]">{factor.reason}</p></div>)}</div></details><div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E8E2D6] pt-3"><span className="text-xs text-[#52584D]">Sales stage</span><select className="min-h-9 rounded-md border border-[#D8D2C2] bg-white px-2 text-xs" value={item.salesStage} onChange={e => onStage(item, e.target.value)}>{['new', 'contacted', 'meeting', 'proposal', 'won', 'lost'].map(stage => <option key={stage} value={stage}>{stage}</option>)}</select>{item.reviewStatus === 'pending' && <><button className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[#E5ECD9] px-3 text-xs font-semibold text-[#39462D]" onClick={() => onReview(item, 'qualified')}><CheckCircle2 className="h-3.5 w-3.5"/> Qualify</button><button className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#D8D2C2] px-3 text-xs font-semibold text-[#9C2D20]" onClick={() => onReview(item, 'rejected')}><XCircle className="h-3.5 w-3.5"/> Reject</button></>}</div></article>;
}