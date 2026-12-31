import { useEffect, useState } from 'react';
import { Plus, Play, Trash2, Clock } from 'lucide-react';
import { PageHeader, Card, CardTitle, EmptyState } from '../components/ui.jsx';
import { api, formatDate, formatDateShort } from '../lib/api.jsx';

const CRON_EXAMPLES = ['0 6 * * *', '*/15 * * * *', '0 9 * * 1'];

export default function SchedulesPage() {
  const [schedules, setSchedules] = useState([]);
  const [agents, setAgents] = useState([]);
  const [form, setForm] = useState({ agentProfileId: '', name: '', cron: '0 6 * * *' });
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState(null);

  const load = () => {
    Promise.all([api('/schedules'), api('/agent-profiles')]).then(([s, a]) => { setSchedules(s); setAgents(a); }).catch((e) => setError(e.message));
  };
  useEffect(() => { load(); }, []);

  const create = async (e) => {
    e.preventDefault();
    try {
      await api('/schedules', { method: 'POST', body: form });
      setForm({ agentProfileId: '', name: '', cron: '0 6 * * *' });
      setShowForm(false);
      load();
    } catch (err) { setError(err.message); }
  };

  const toggle = async (s) => {
    await api(`/schedules/${s.id}`, { method: 'PATCH', body: { enabled: s.enabled ? 0 : 1 } });
    load();
  };

  const runNow = async (s) => {
    try {
      const r = await api(`/schedules/${s.id}/run`, { method: 'POST', body: {} });
      if (r.error) alert(r.error);
      load();
    } catch (err) { alert(err.message); }
  };

  const remove = async (id) => {
    if (!confirm('Delete this schedule?')) return;
    await api(`/schedules/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div>
      <PageHeader
        title="Schedules and Triggers"
        subtitle="Persistent schedules trigger agent runs at intervals. Events can also trigger agents."
        actions={<button className="btn-primary" onClick={() => setShowForm((v) => !v)}><Plus size={14} /> Add schedule</button>}
      />
      <div className="space-y-6 p-8">
        {error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

        <div className="grid gap-6 xl:grid-cols-2">
          <Card>
            <CardTitle title="Create schedule" description="Cron expressions use 5 fields: minute hour day month weekday.">
              {showForm ? (
                <form onSubmit={create} className="space-y-3">
                  <div><label className="label">Agent profile</label><select className="input" required value={form.agentProfileId} onChange={(e) => setForm({ ...form, agentProfileId: e.target.value })}><option value="">Select…</option>{agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
                  <div><label className="label">Name</label><input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
                  <div><label className="label">Cron</label><input className="input" required value={form.cron} onChange={(e) => setForm({ ...form, cron: e.target.value })} /></div>
                  <div className="flex flex-wrap gap-1">
                    {CRON_EXAMPLES.map((c) => <button key={c} type="button" className="btn-ghost text-xs" onClick={() => setForm({ ...form, cron: c })}>{c}</button>)}
                  </div>
                  <button type="submit" className="btn-primary">Save schedule</button>
                </form>
              ) : (
                <p className="text-sm text-slate-500">Click “Add schedule” to create a recurring agent run.</p>
              )}
            </CardTitle>
          </Card>

          <Card>
            <CardTitle title="Events" description="Ingest events and process them through an agent.">
              <div className="space-y-3">
                <button className="btn-secondary" onClick={async () => {
                  try {
                    const r = await api('/events', { method: 'POST', body: { type: 'manual.test', payload: {}, source: 'manual' } });
                    alert(`Event created: ${r.id}`);
                  } catch (e) { alert(e.message); }
                }}><Plus size={14} /> Create test event</button>
                <EventList />
              </div>
            </CardTitle>
          </Card>
        </div>

        <Card>
          <CardTitle title="Schedules" description={`${schedules.filter((s) => s.enabled).length} enabled`}>
            {schedules.length === 0 ? <EmptyState title="No schedules" /> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
                      <th className="pb-3 font-medium">Name</th>
                      <th className="pb-3 font-medium">Agent</th>
                      <th className="pb-3 font-medium">Cron</th>
                      <th className="pb-3 font-medium">Enabled</th>
                      <th className="pb-3 font-medium">Last run</th>
                      <th className="pb-3 font-medium">Next run</th>
                      <th className="pb-3 font-medium"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {schedules.map((s) => (
                      <tr key={s.id} className="border-t border-slate-100">
                        <td className="py-3 font-medium text-slate-900">{s.name}</td>
                        <td className="py-3 text-slate-600">{agents.find((a) => a.id === s.agentProfileId)?.name || '—'}</td>
                        <td className="py-3 font-mono text-xs text-slate-600">{s.cron}</td>
                        <td className="py-3">
                          <button onClick={() => toggle(s)} className={`badge ${s.enabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                            <Clock size={12} /> {s.enabled ? 'enabled' : 'disabled'}
                          </button>
                        </td>
                        <td className="py-3 text-slate-500">{formatDateShort(s.lastRunAt)}</td>
                        <td className="py-3 text-slate-500">{formatDateShort(s.nextRunAt)}</td>
                        <td className="py-3 text-right">
                          <button className="btn-ghost" onClick={() => runNow(s)}><Play size={14} /></button>
                          <button className="btn-ghost text-rose-600" onClick={() => remove(s.id)}><Trash2 size={14} /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardTitle>
        </Card>
      </div>
    </div>
  );
}

function EventList() {
  const [events, setEvents] = useState([]);
  useEffect(() => { api('/events').then(setEvents).catch(() => {}); }, []);
  if (events.length === 0) return <div className="text-sm text-slate-500">No events yet.</div>;
  return (
    <div className="space-y-2">
      {events.slice(0, 10).map((e) => (
        <div key={e.id} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm">
          <div>
            <div className="font-medium text-slate-900">{e.type}</div>
            <div className="text-xs text-slate-500">{formatDate(e.createdAt)} · processed: {e.processed ? 'yes' : 'no'}</div>
          </div>
          <button className="btn-ghost text-xs" onClick={async () => {
            const r = await api(`/events/${e.id}/process`, { method: 'POST', body: {} });
            alert(r.ok ? 'Event processed.' : r.error);
          }}>Process</button>
        </div>
      ))}
    </div>
  );
}