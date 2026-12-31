import { useEffect, useState } from 'react';
import { Plus, Play, Trash2, Bot } from 'lucide-react';
import { PageHeader, Card, CardTitle, EmptyState } from '../components/ui.jsx';
import { api, formatDate, formatDateShort } from '../lib/api.jsx';

export default function AgentProfiles() {
  const [profiles, setProfiles] = useState([]);
  const [prompts, setPrompts] = useState([]);
  const [configs, setConfigs] = useState([]);
  const [contextProfiles, setContextProfiles] = useState([]);
  const [tools, setTools] = useState([]);
  const [form, setForm] = useState({ name: '', purpose: '', responsibilities: '', promptId: '', modelConfigId: '', contextProfileId: '', toolIds: [] });
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState(null);
  const [runningId, setRunningId] = useState(null);
  const [runResult, setRunResult] = useState(null);

  const load = () => {
    Promise.all([api('/agent-profiles'), api('/prompts'), api('/model-configs'), api('/context-profiles'), api('/tools')])
      .then(([p, pr, mc, cp, tl]) => { setProfiles(p); setPrompts(pr); setConfigs(mc); setContextProfiles(cp); setTools(tl); })
      .catch((e) => setError(e.message));
  };
  useEffect(() => { load(); }, []);

  const create = async (e) => {
    e.preventDefault();
    try {
      await api('/agent-profiles', { method: 'POST', body: { ...form, toolIds: form.toolIds } });
      setForm({ name: '', purpose: '', responsibilities: '', promptId: '', modelConfigId: '', contextProfileId: '', toolIds: [] });
      setShowForm(false);
      load();
    } catch (err) { setError(err.message); }
  };

  const toggle = async (p) => {
    await api(`/agent-profiles/${p.id}`, { method: 'PATCH', body: { enabled: p.enabled ? 0 : 1 } });
    load();
  };

  const run = async (p) => {
    setRunningId(p.id);
    setRunResult(null);
    try {
      const r = await api(`/agent-profiles/${p.id}/run`, { method: 'POST', body: { input: { task: 'Review MSH-2026-002 documents and recommend next action.' } } });
      setRunResult(r);
    } catch (err) { setRunResult({ error: err.message }); }
    finally { setRunningId(null); }
  };

  const toggleTool = async (p, toolId) => {
    const next = p.toolIds.includes(Number(toolId)) ? p.toolIds.filter((id) => id !== Number(toolId)) : [...p.toolIds, Number(toolId)];
    await api(`/agent-profiles/${p.id}`, { method: 'PATCH', body: { toolIds: next } });
    load();
  };

  return (
    <div>
      <PageHeader
        title="Agent Profiles"
        subtitle="Define agent purpose, prompt, model, context and tools."
        actions={<button className="btn-primary" onClick={() => setShowForm((v) => !v)}><Plus size={14} /> New profile</button>}
      />
      <div className="space-y-6 p-8">
        {error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

        {showForm && (
          <Card>
            <CardTitle title="New agent profile">
              <form onSubmit={create} className="grid gap-3 sm:grid-cols-2">
                <div><label className="label">Name</label><input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
                <div><label className="label">Purpose</label><input className="input" required value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} /></div>
                <div className="sm:col-span-2"><label className="label">Responsibilities</label><textarea className="input" rows={2} value={form.responsibilities} onChange={(e) => setForm({ ...form, responsibilities: e.target.value })} /></div>
                <div><label className="label">Prompt</label><select className="input" value={form.promptId} onChange={(e) => setForm({ ...form, promptId: e.target.value })}><option value="">None…</option>{prompts.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
                <div><label className="label">Model config</label><select className="input" value={form.modelConfigId} onChange={(e) => setForm({ ...form, modelConfigId: e.target.value })}><option value="">None…</option>{configs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
                <div><label className="label">Context profile</label><select className="input" value={form.contextProfileId} onChange={(e) => setForm({ ...form, contextProfileId: e.target.value })}><option value="">None…</option>{contextProfiles.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
                <div className="sm:col-span-2">
                  <label className="label">Tools</label>
                  <div className="flex flex-wrap gap-2">
                    {tools.map((t) => (
                      <label key={t.id} className="flex items-center gap-1.5 text-sm text-slate-700">
                        <input type="checkbox" checked={form.toolIds.includes(t.id)} onChange={(e) => {
                          setForm({ ...form, toolIds: e.target.checked ? [...form.toolIds, t.id] : form.toolIds.filter((id) => id !== t.id) });
                        }} />
                        {t.name}
                      </label>
                    ))}
                  </div>
                </div>
                <div className="flex gap-2 sm:col-span-2">
                  <button type="submit" className="btn-primary">Save profile</button>
                  <button type="button" className="btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
                </div>
              </form>
            </CardTitle>
          </Card>
        )}

        <div className="grid gap-6 xl:grid-cols-2">
          {profiles.map((p) => (
            <Card key={p.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold text-slate-900">{p.name}</h2>
                    <span className={`badge ${p.enabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{p.enabled ? 'enabled' : 'disabled'}</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{p.purpose}</p>
                </div>
                <div className="flex gap-2">
                  <button className="btn-secondary" onClick={() => run(p)} disabled={runningId === p.id}>
                    <Play size={14} /> {runningId === p.id ? 'Running…' : 'Run'}
                  </button>
                  <button className={`btn-ghost ${p.enabled ? 'text-rose-600' : ''}`} onClick={() => toggle(p)}>{p.enabled ? 'Disable' : 'Enable'}</button>
                </div>
              </div>
              <div className="mt-3 grid gap-1 text-sm text-slate-600">
                <div><b>Prompt:</b> {p.prompt?.name || '—'} (v{p.promptVersionId || '—'})</div>
                <div><b>Model:</b> {p.modelConfig?.model || '—'}</div>
                <div><b>Context:</b> {p.contextProfile?.name || '—'}</div>
                <div><b>Tools:</b> {p.tools?.length ? p.tools.map((t) => t.name).join(', ') : 'none'}</div>
              </div>
              {runResult && runResult.id && (
                <div className="mt-3 rounded-lg bg-slate-950 p-3 text-xs text-emerald-200 whitespace-pre-wrap">
                  <div className="mb-1 text-emerald-400">Execution #{runResult.id} · {runResult.status}</div>
                  {runResult.output}
                </div>
              )}
              {runResult && runResult.error && (
                <div className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{runResult.error}</div>
              )}
            </Card>
          ))}
          {profiles.length === 0 && <Card><EmptyState title="No agent profiles" description="Create a profile to run agents." /></Card>}
        </div>
      </div>
    </div>
  );
}