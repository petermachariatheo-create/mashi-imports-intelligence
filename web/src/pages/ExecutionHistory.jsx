import { useEffect, useState } from 'react';
import { Play, RefreshCw, FileText, AlertTriangle } from 'lucide-react';
import { PageHeader, Card, CardTitle, EmptyState, ErrorBanner } from '../components/ui.jsx';
import { api, formatDate, StatusBadge } from '../lib/api.jsx';

export default function ExecutionHistory() {
  const [executions, setExecutions] = useState([]);
  const [agents, setAgents] = useState([]);
  const [selected, setSelected] = useState(null);
  const [status, setStatus] = useState('');
  const [agentFilter, setAgentFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = () => {
    const qs = new URLSearchParams();
    if (status) qs.set('status', status);
    if (agentFilter) qs.set('agentProfileId', agentFilter);
    setLoading(true);
    api(`/executions?${qs.toString()}`).then(setExecutions).catch((e) => setError(e.message)).finally(() => setLoading(false));
  };
  useEffect(() => {
    api('/agent-profiles').then(setAgents).catch(() => {});
    load();
  }, []);

  const open = async (id) => {
    try {
      const e = await api(`/executions/${id}`);
      setSelected(e);
    } catch (err) { setError(err.message); }
  };

  return (
    <div>
      <PageHeader
        title="Execution History"
        subtitle="Every agent execution with its exact prompt, model, context and output."
        actions={<button className="btn-secondary" onClick={load}><RefreshCw size={14} /> Refresh</button>}
      />
      <div className="space-y-6 p-8">
        {error && <ErrorBanner message={error} />}

        <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
          <Card>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <select className="input w-44" value={status} onChange={(e) => { setStatus(e.target.value); load(); }}>
                <option value="">All statuses</option>
                <option value="queued">queued</option>
                <option value="running">running</option>
                <option value="succeeded">succeeded</option>
                <option value="failed">failed</option>
              </select>
              <select className="input w-56" value={agentFilter} onChange={(e) => { setAgentFilter(e.target.value); load(); }}>
                <option value="">All agents</option>
                {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>

            {loading ? <div className="py-8 text-center text-sm text-slate-500">Loading…</div> : executions.length === 0 ? (
              <EmptyState title="No executions" description="Run an agent or trigger a schedule to create executions." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
                      <th className="pb-3 font-medium">#</th>
                      <th className="pb-3 font-medium">Agent</th>
                      <th className="pb-3 font-medium">Model</th>
                      <th className="pb-3 font-medium">Status</th>
                      <th className="pb-3 font-medium">Tokens (est.)</th>
                      <th className="pb-3 font-medium">Latency</th>
                      <th className="pb-3 font-medium">Created</th>
                      <th className="pb-3 font-medium"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {executions.map((e) => {
                      const agent = agents.find((a) => a.id === e.agentProfileId);
                      return (
                        <tr key={e.id} className="border-t border-slate-100">
                          <td className="py-3 font-medium text-slate-900">{e.id}</td>
                          <td className="py-3 text-slate-600">{agent?.name || '—'}</td>
                          <td className="py-3 text-slate-600">{e.model || '—'}</td>
                          <td className="py-3"><StatusBadge status={e.status} /></td>
                          <td className="py-3 text-slate-600">{e.tokenEstimate ?? '—'}</td>
                          <td className="py-3 text-slate-600">{e.latencyMs ? `${e.latencyMs} ms` : '—'}</td>
                          <td className="py-3 text-slate-500">{formatDate(e.createdAt)}</td>
                          <td className="py-3 text-right">
                            <button className="btn-secondary" onClick={() => open(e.id)}><FileText size={14} /> Open</button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <div>
            {selected ? (
              <Card>
                <CardTitle title={`Execution #${selected.id}`} description={`Status: ${selected.status}`}>
                  <div className="space-y-2 text-sm">
                    <div><b>Prompt version:</b> {selected.promptVersionId || '—'}</div>
                    <div><b>Model config:</b> {selected.modelConfigId || '—'}</div>
                    <div><b>Provider:</b> {selected.providerId || '—'}</div>
                    <div><b>Model:</b> {selected.model || '—'}</div>
                    <div><b>Context files:</b> {selected.contextFileIds?.length ? selected.contextFileIds.length : 'none'}</div>
                    <div><b>Created:</b> {formatDate(selected.createdAt)}</div>
                    {selected.completedAt && <div><b>Completed:</b> {formatDate(selected.completedAt)}</div>}
                    {selected.errorMessage && <div className="rounded-lg bg-rose-50 p-2 text-rose-700"><AlertTriangle size={14} className="inline" /> {selected.errorMessage}</div>}
                  </div>

                  <div className="mt-4">
                    <div className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-400">Input summary</div>
                    <pre className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs text-slate-700">{JSON.stringify(selected.inputSummary, null, 2).slice(0, 2000)}</pre>
                  </div>

                  <div className="mt-4">
                    <div className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-400">Output</div>
                    <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-950 p-3 text-xs text-emerald-200">{selected.outputText || '(no output)'}</pre>
                  </div>

                  <div className="mt-4">
                    <div className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-400">Events</div>
                    <div className="space-y-1 text-xs">
                      {(selected.events || []).map((ev) => (
                        <div key={ev.id} className="rounded border border-slate-100 px-2 py-1">
                          <span className={ev.level === 'error' ? 'text-rose-600' : 'text-slate-500'}>{ev.level}</span> {ev.message}
                        </div>
                      ))}
                      {(selected.events || []).length === 0 && <div className="text-slate-400">No events.</div>}
                    </div>
                  </div>
                </CardTitle>
              </Card>
            ) : (
              <Card><EmptyState title="Select an execution" description="Open an execution to inspect its full record." /></Card>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}