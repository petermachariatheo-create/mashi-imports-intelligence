import { useEffect, useState } from 'react';
import { FlaskConical, Plus } from 'lucide-react';
import { PageHeader, Card, CardTitle, EmptyState } from '../components/ui.jsx';
import { api, formatDate, formatDateShort } from '../lib/api.jsx';

export default function ExperimentReports() {
  const [experiments, setExperiments] = useState([]);
  const [executions, setExecutions] = useState([]);
  const [form, setForm] = useState({ name: '', description: '', basePromptVersionId: '', variantConfig: '{}' });
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState(null);

  const load = () => {
    Promise.all([api('/experiments'), api('/executions?limit=100')]).then(([e, x]) => { setExperiments(e); setExecutions(x); }).catch((x) => setError(x.message));
  };
  useEffect(() => { load(); }, []);

  const create = async (e) => {
    e.preventDefault();
    try {
      await api('/experiments', { method: 'POST', body: { ...form, variantConfig: JSON.parse(form.variantConfig || '{}') } });
      setForm({ name: '', description: '', basePromptVersionId: '', variantConfig: '{}' });
      setShowForm(false);
      load();
    } catch (err) { setError(err.message); }
  };

  const executionsFor = (id) => executions.filter((x) => String(x.id).startsWith(`exp-${id}`));

  return (
    <div>
      <PageHeader
        title="Experiment Reports"
        subtitle="Compare prompt variants and observe effects on outputs."
        actions={<button className="btn-primary" onClick={() => setShowForm((v) => !v)}><Plus size={14} /> New experiment</button>}
      />
      <div className="space-y-6 p-8">
        {error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

        {showForm && (
          <Card>
            <CardTitle title="New experiment">
              <form onSubmit={create} className="grid gap-3 sm:grid-cols-2">
                <div><label className="label">Name</label><input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
                <div><label className="label">Base prompt version</label><input className="input" value={form.basePromptVersionId} onChange={(e) => setForm({ ...form, basePromptVersionId: e.target.value })} placeholder="version id" /></div>
                <div className="sm:col-span-2"><label className="label">Description</label><input className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
                <div className="sm:col-span-2"><label className="label">Variant config (JSON)</label><textarea className="input" rows={2} value={form.variantConfig} onChange={(e) => setForm({ ...form, variantConfig: e.target.value })} /></div>
                <div className="flex gap-2 sm:col-span-2">
                  <button type="submit" className="btn-primary">Save experiment</button>
                  <button type="button" className="btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
                </div>
              </form>
            </CardTitle>
          </Card>
        )}

        <Card>
          <CardTitle title="Experiments" description={`${experiments.length} total`}>
            {experiments.length === 0 ? <EmptyState title="No experiments" description="Create an experiment to compare prompt variants." /> : (
              <div className="space-y-3">
                {experiments.map((ex) => (
                  <div key={ex.id} className="rounded-lg border border-slate-200 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-medium text-slate-900">{ex.name}</div>
                        <div className="text-xs text-slate-500">{ex.description || '—'} · created {formatDateShort(ex.createdAt)}</div>
                      </div>
                      <span className="badge bg-slate-100 text-slate-700">{ex.status}</span>
                    </div>
                    <div className="mt-2 text-xs text-slate-600">
                      Base prompt version: {ex.basePromptVersionId || '—'} · Variant: {ex.variantConfig}
                    </div>
                    <div className="mt-2 rounded-lg bg-slate-50 p-3 text-xs">
                      <div className="mb-1 font-medium text-slate-700">Execution summary</div>
                      <ExecutionsTable executions={executions.slice(0, 20)} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardTitle>
        </Card>
      </div>
    </div>
  );
}

function ExecutionsTable({ executions }) {
  if (executions.length === 0) return <div className="text-slate-400">No executions linked yet.</div>;
  return (
    <table className="w-full">
      <thead>
        <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
          <th className="pb-1 font-medium">#</th>
          <th className="pb-1 font-medium">Status</th>
          <th className="pb-1 font-medium">Latency</th>
        </tr>
      </thead>
      <tbody>
        {executions.map((e) => (
          <tr key={e.id} className="border-t border-slate-100">
            <td className="py-1">#{e.id}</td>
            <td className="py-1">{e.status}</td>
            <td className="py-1">{e.latencyMs ?? '—'} ms</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}