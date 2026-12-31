import { useEffect, useState } from 'react';
import { Plus, Trash2, Power } from 'lucide-react';
import { PageHeader, Card, CardTitle, EmptyState } from '../components/ui.jsx';
import { api, formatDateShort } from '../lib/api.jsx';

export default function ToolsPage() {
  const [tools, setTools] = useState([]);
  const [form, setForm] = useState({ name: '', description: '', category: 'utility', inputSchema: '{}' });
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState(null);

  const load = () => api('/tools').then(setTools).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const create = async (e) => {
    e.preventDefault();
    try {
      await api('/tools', { method: 'POST', body: form });
      setForm({ name: '', description: '', category: 'utility', inputSchema: '{}' });
      setShowForm(false);
      load();
    } catch (err) { setError(err.message); }
  };

  const toggle = async (t) => {
    await api(`/tools/${t.id}`, { method: 'PATCH', body: { enabled: t.enabled ? 0 : 1 } });
    load();
  };

  const remove = async (id) => {
    if (!confirm('Delete this tool?')) return;
    await api(`/tools/${id}`, { method: 'DELETE' });
    load();
  };

  let parsedTools = [];
  try { parsedTools = tools; } catch {}

  return (
    <div>
      <PageHeader
        title="Tools and Capabilities"
        subtitle="Register tools the agent runtime may call during execution."
        actions={<button className="btn-primary" onClick={() => setShowForm((v) => !v)}><Plus size={14} /> Add tool</button>}
      />
      <div className="space-y-6 p-8">
        {error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

        {showForm && (
          <Card>
            <CardTitle title="New tool">
              <form onSubmit={create} className="grid gap-3 sm:grid-cols-2">
                <div><label className="label">Name</label><input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="search_imports" /></div>
                <div><label className="label">Category</label><input className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></div>
                <div className="sm:col-span-2"><label className="label">Description</label><input className="input" required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
                <div className="sm:col-span-2"><label className="label">Input schema (JSON)</label><textarea className="input" rows={3} value={form.inputSchema} onChange={(e) => setForm({ ...form, inputSchema: e.target.value })} /></div>
                <div className="flex gap-2 sm:col-span-2">
                  <button type="submit" className="btn-primary">Save tool</button>
                  <button type="button" className="btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
                </div>
              </form>
            </CardTitle>
          </Card>
        )}

        <Card>
          {tools.length === 0 ? <EmptyState title="No tools" description="Register a tool to extend agent capabilities." /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
                    <th className="pb-3 font-medium">Name</th>
                    <th className="pb-3 font-medium">Description</th>
                    <th className="pb-3 font-medium">Category</th>
                    <th className="pb-3 font-medium">Enabled</th>
                    <th className="pb-3 font-medium"></th>
                  </tr>
                </thead>
                <tbody>
                  {tools.map((t) => (
                    <tr key={t.id} className="border-t border-slate-100">
                      <td className="py-3 font-medium text-slate-900">{t.name}</td>
                      <td className="max-w-xs truncate py-3 text-slate-600" title={t.description}>{t.description}</td>
                      <td className="py-3 text-slate-600">{t.category}</td>
                      <td className="py-3">
                        <button onClick={() => toggle(t)} className={`badge ${t.enabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                          <Power size={12} /> {t.enabled ? 'on' : 'off'}
                        </button>
                      </td>
                      <td className="py-3 text-right"><button className="btn-ghost text-rose-600" onClick={() => remove(t.id)}><Trash2 size={14} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}