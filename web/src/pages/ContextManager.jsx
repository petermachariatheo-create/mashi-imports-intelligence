import { useEffect, useState } from 'react';
import { Plus, Minus, FileText, Search } from 'lucide-react';
import { PageHeader, Card, CardTitle, EmptyState } from '../components/ui.jsx';
import { api, formatDateShort } from '../lib/api.jsx';

export default function ContextManager() {
  const [profiles, setProfiles] = useState([]);
  const [files, setFiles] = useState([]);
  const [selected, setSelected] = useState(null);
  const [activeTab, setActiveTab] = useState('edit');
  const [form, setForm] = useState({});
  const [fileSearch, setFileSearch] = useState('');
  const [newProfileName, setNewProfileName] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [error, setError] = useState(null);

  const load = () => {
    Promise.all([api('/context-profiles'), api('/files')]).then(([p, f]) => {
      setProfiles(p);
      setFiles(f);
      if (selected) {
        const updated = p.find((x) => x.id === selected.id);
        if (updated) setSelected(updated);
      }
    }).catch((e) => setError(e.message));
  };
  useEffect(() => { load(); }, []);

  const selectProfile = (p) => { setSelected(p); setForm({ ...p, examples: p.examples ? JSON.parse(p.examples || '[]') : [] }); setIsEditing(false); };

  const createProfile = async (e) => {
    e.preventDefault();
    if (!newProfileName.trim()) return;
    try {
      const p = await api('/context-profiles', { method: 'POST', body: { name: newProfileName, businessInstructions: '', operationalRules: '', documentDefinitions: '', evaluationCriteria: '' } });
      setShowNew(false);
      setNewProfileName('');
      await load();
      const fresh = (await api('/context-profiles')).find((x) => x.id === p.id);
      if (fresh) selectProfile(fresh);
    } catch (err) { setError(err.message); }
  };

  const save = async () => {
    if (!selected) return;
    try {
      const updated = await api(`/context-profiles/${selected.id}`, { method: 'PATCH', body: { ...form, examples: form.examples } });
      setSelected(updated);
      await load();
      setIsEditing(false);
    } catch (err) { setError(err.message); }
  };

  const attachFile = async (fileId) => {
    if (!selected) return;
    try {
      await api(`/context-profiles/${selected.id}/files`, { method: 'POST', body: { fileId } });
      await load();
    } catch (err) { setError(err.message); }
  };

  const detachFile = async (fileId) => {
    if (!selected) return;
    try {
      await api(`/context-profiles/${selected.id}/files/${fileId}`, { method: 'DELETE' });
      await load();
    } catch (err) { setError(err.message); }
  };

  const filteredFiles = files.filter((f) => {
    if (selected?.files?.some((x) => x.id === f.id)) return false;
    return !fileSearch || f.name.toLowerCase().includes(fileSearch.toLowerCase()) || f.tags?.join(',').toLowerCase().includes(fileSearch.toLowerCase());
  });

  const compare = () => {
    // Simple comparison: show current form vs saved values side by side.
    return true;
  };

  return (
    <div>
      <PageHeader
        title="Context Manager"
        subtitle="Reusable context profiles: business rules, reference files, and evaluation criteria."
        actions={<button className="btn-primary" onClick={() => setShowNew((v) => !v)}><Plus size={14} /> New profile</button>}
      />
      <div className="space-y-6 p-8">
        {error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

        {showNew && (
          <Card>
            <form onSubmit={createProfile} className="flex gap-2">
              <input className="input" placeholder="Profile name" value={newProfileName} onChange={(e) => setNewProfileName(e.target.value)} autoFocus />
              <button type="submit" className="btn-primary">Create</button>
              <button type="button" className="btn-secondary" onClick={() => setShowNew(false)}>Cancel</button>
            </form>
          </Card>
        )}

        <div className="grid gap-6 xl:grid-cols-[300px_1fr]">
          <Card>
            <CardTitle title="Context profiles">
              {profiles.length === 0 ? <EmptyState title="No profiles" /> : (
                <div className="space-y-1">
                  {profiles.map((p) => (
                    <button key={p.id} onClick={() => selectProfile(p)} className={`w-full rounded-lg px-3 py-2 text-left text-sm ${selected?.id === p.id ? 'bg-brand-50 font-medium text-brand-700' : 'hover:bg-slate-50'}`}>
                      <div className="truncate">{p.name}</div>
                      <div className="text-xs text-slate-500">{p.files?.length || 0} files · {p.status}</div>
                    </button>
                  ))}
                </div>
              )}
            </CardTitle>
          </Card>

          <div className="space-y-6">
            {!selected ? (
              <Card><EmptyState title="Select a context profile" description="Profiles hold reusable instructions and reference files." /></Card>
            ) : (
              <>
                <Card>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">{selected.name}</h2>
                      <p className="text-sm text-slate-500">{selected.description || 'No description'}</p>
                    </div>
                    <div className="flex gap-2">
                      <button className="btn-secondary" onClick={() => setIsEditing((v) => !v)}>{isEditing ? 'Cancel' : 'Edit profile'}</button>
                      {isEditing && <button className="btn-primary" onClick={save}>Save changes</button>}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500">
                    <span>Status: <b>{selected.status}</b></span>
                    <span>Updated: {formatDateShort(selected.updatedAt)}</span>
                  </div>
                </Card>

                <Card>
                  <div className="flex gap-2 border-b border-slate-200 pb-3">
                    {['edit', 'files', 'compare'].map((tab) => (
                      <button key={tab} onClick={() => setActiveTab(tab)} className={`rounded-t-lg px-3 py-2 text-sm font-medium ${activeTab === tab ? 'border-b-2 border-brand-600 text-brand-700' : 'text-slate-500'}`}>
                        {tab === 'edit' ? 'Instructions' : tab === 'files' ? 'Reference files' : 'Compare'}
                      </button>
                    ))}
                  </div>

                  {activeTab === 'edit' && (
                    <div className="mt-4 space-y-4">
                      <div><label className="label">Business instructions</label><textarea className="input" rows={4} value={form.businessInstructions || ''} onChange={(e) => setForm({ ...form, businessInstructions: e.target.value })} disabled={!isEditing} /></div>
                      <div><label className="label">Operational rules</label><textarea className="input" rows={4} value={form.operationalRules || ''} onChange={(e) => setForm({ ...form, operationalRules: e.target.value })} disabled={!isEditing} /></div>
                      <div><label className="label">Document definitions</label><textarea className="input" rows={3} value={form.documentDefinitions || ''} onChange={(e) => setForm({ ...form, documentDefinitions: e.target.value })} disabled={!isEditing} /></div>
                      <div><label className="label">Evaluation criteria</label><textarea className="input" rows={3} value={form.evaluationCriteria || ''} onChange={(e) => setForm({ ...form, evaluationCriteria: e.target.value })} disabled={!isEditing} /></div>
                    </div>
                  )}

                  {activeTab === 'files' && (
                    <div className="mt-4">
                      <div className="mb-3 flex gap-2">
                        <div className="relative flex-1">
                          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input className="input pl-9" placeholder="Filter available files…" value={fileSearch} onChange={(e) => setFileSearch(e.target.value)} />
                        </div>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {selected.files?.map((f) => (
                          <div key={f.id} className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 p-3">
                            <div className="flex items-start gap-2">
                              <FileText size={16} className="mt-0.5 text-slate-400" />
                              <div>
                                <div className="text-sm font-medium text-slate-900">{f.name}</div>
                                <div className="text-xs text-slate-500">{f.classification} · v{f.version}</div>
                              </div>
                            </div>
                            <button className="btn-ghost text-rose-600" onClick={() => detachFile(f.id)}><Minus size={14} /></button>
                          </div>
                        ))}
                        {(!selected.files || selected.files.length === 0) && <div className="text-sm text-slate-500">No files attached yet.</div>}
                      </div>
                      <div className="mt-4">
                        <div className="mb-2 text-sm font-medium text-slate-700">Attach a file</div>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {filteredFiles.slice(0, 30).map((f) => (
                            <button key={f.id} onClick={() => attachFile(f.id)} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-left text-sm hover:border-brand-300">
                              <FileText size={14} className="text-slate-400" />
                              <span className="truncate text-slate-700">{f.name}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {activeTab === 'compare' && (
                    <div className="mt-4">
                      <p className="text-sm text-slate-600">Compare the current profile configuration with the saved values.</p>
                      <div className="mt-3 grid gap-4 sm:grid-cols-2">
                        <div>
                          <div className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-400">Saved</div>
                          <pre className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                            Business: {selected.businessInstructions?.slice(0, 300) || '—'}Rules: {selected.operationalRules?.slice(0, 300) || '—'}
                          </pre>
                        </div>
                        <div>
                          <div className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-400">Editing</div>
                          <pre className="whitespace-pre-wrap rounded-lg bg-brand-50 p-3 text-xs text-slate-700">
                            Business: {form.businessInstructions?.slice(0, 300) || '—'}Rules: {form.operationalRules?.slice(0, 300) || '—'}
                          </pre>
                        </div>
                      </div>
                    </div>
                  )}
                </Card>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}