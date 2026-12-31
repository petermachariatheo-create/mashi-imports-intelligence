import { useEffect, useState } from 'react';
import { Shield } from 'lucide-react';
import { PageHeader, Card, CardTitle, EmptyState } from '../components/ui.jsx';
import { api, formatDate } from '../lib/api.jsx';

export default function AuditExplorer() {
  const [events, setEvents] = useState([]);
  const [filter, setFilter] = useState('');
  const [entityType, setEntityType] = useState('');

  const load = () => {
    const qs = new URLSearchParams();
    if (filter) qs.set('action', filter);
    if (entityType) qs.set('entityType', entityType);
    api(`/audit?${qs.toString()}`).then(setEvents).catch(() => {});
  };

  useEffect(() => { load(); }, [filter, entityType]);

  return (
    <div>
      <PageHeader
        title="Audit Explorer"
        subtitle="Every configuration change and agent lifecycle event is recorded for audit."
        actions={<button className="btn-secondary" onClick={load}>Refresh</button>}
      />
      <div className="space-y-6 p-8">
        <Card>
          <div className="flex flex-wrap items-center gap-3">
            <input className="input w-64" placeholder="Filter by action…" value={filter} onChange={(e) => setFilter(e.target.value)} />
            <select className="input w-56" value={entityType} onChange={(e) => setEntityType(e.target.value)}>
              <option value="">All entity types</option>
              <option value="prompt">prompt</option>
              <option value="prompt_version">prompt_version</option>
              <option value="agent_profile">agent_profile</option>
              <option value="model_provider">model_provider</option>
              <option value="model_config">model_config</option>
              <option value="context_profile">context_profile</option>
              <option value="file">file</option>
              <option value="execution">execution</option>
              <option value="evaluation">evaluation</option>
              <option value="schedule">schedule</option>
              <option value="event">event</option>
              <option value="settings">settings</option>
              <option value="supplier">supplier</option>
              <option value="import">import</option>
              <option value="approval">approval</option>
              <option value="tool">tool</option>
              <option value="experiment">experiment</option>
            </select>
          </div>
        </Card>

        <Card>
          <CardTitle title="Audit log" description="Timestamped, actor-attributed audit trail.">
            {events.length === 0 ? <EmptyState title="No audit events" description="Actions will appear here as you change configuration and run agents." /> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
                      <th className="pb-3 font-medium">When</th>
                      <th className="pb-3 font-medium">Actor</th>
                      <th className="pb-3 font-medium">Action</th>
                      <th className="pb-3 font-medium">Entity</th>
                      <th className="pb-3 font-medium">Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {events.map((e) => (
                      <tr key={e.id} className="border-t border-slate-100 align-top">
                        <td className="whitespace-nowrap py-2.5 text-slate-500">{formatDate(e.createdAt)}</td>
                        <td className="py-2.5 text-slate-600">{e.actor}</td>
                        <td className="py-2.5 font-medium text-slate-900">{e.action}</td>
                        <td className="py-2.5 text-slate-600">{e.entityType} {e.entityId ? `#${e.entityId}` : ''}</td>
                        <td className="max-w-md py-2.5 text-xs text-slate-500">
                          {e.details ? JSON.stringify(e.details).slice(0, 400) : '—'}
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