import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Container, AlertTriangle, Bot, Clock, Activity, CheckSquare, Lightbulb,
  XCircle, ArrowRight, Package,
} from 'lucide-react';
import { PageHeader, Card, CardTitle, Stat, EmptyState } from '../components/ui.jsx';
import { StatusBadge, api, formatDate, money, formatDateShort } from '../lib/api.jsx';

export default function CommandCentre() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    api('/dashboard')
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
    const t = setInterval(() => {
      api('/dashboard').then(setData).catch(() => {});
    }, 15000);
    return () => clearInterval(t);
  }, []);

  if (loading) return <div className="p-8 text-center text-sm text-slate-500">Loading command centre…</div>;
  if (error) return <div className="p-8"><div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div></div>;

  const { totals, byStatus, recentExecutions, pendingApprovals, issues } = data;

  return (
    <div>
      <PageHeader
        title="Command Centre"
        subtitle="Operational overview for MashiImports. Every metric is read from persisted application data or labelled demonstration data."
        actions={
          <Link to="/imports" className="btn-primary">
            View imports <ArrowRight size={14} />
          </Link>
        }
      />

      <div className="space-y-6 p-8">
        {/* Key metrics */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Active imports" value={totals.activeImports} hint="In transit, customs hold, or issues" icon={<Container size={18} />} />
          <Stat label="Pending approvals" value={totals.pendingApprovals} hint="Awaiting human decision" icon={<CheckSquare size={18} />} />
          <Stat label="Executions" value={totals.executions} hint="Agent runs recorded" icon={<Bot size={18} />} />
          <Stat
            label="Recent failures"
            value={totals.failedExecutions}
            hint="Agent runs that failed"
            icon={totals.failedExecutions > 0 ? <XCircle size={18} className="text-rose-500" /> : <Activity size={18} />}
          />
        </div>

        <div className="grid gap-6 xl:grid-cols-3">
          {/* Import status breakdown */}
          <Card>
            <CardTitle title="Import status" description="Current distribution of shipments">
              <div className="space-y-3">
                {Object.entries(byStatus).map(([status, count]) => (
                  <div key={status}>
                    <div className="mb-1 flex items-center justify-between text-sm">
                      <span className="capitalize text-slate-600">{status.replace(/_/g, ' ')}</span>
                      <span className="font-medium text-slate-900">{count}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-brand-500"
                        style={{ width: `${totals.imports ? (count / totals.imports) * 100 : 0}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </CardTitle>
          </Card>

          {/* Pending approvals */}
          <Card>
            <CardTitle title="Pending human approvals" description="Require a decision before proceeding">
              {pendingApprovals.length === 0 ? (
                <EmptyState title="No pending approvals" description="All approvals have been resolved." />
              ) : (
                <div className="space-y-3">
                  {pendingApprovals.map((a) => (
                    <Link key={a.id} to="/decisions" className="block rounded-lg border border-slate-200 p-3 hover:border-brand-300">
                      <div className="text-sm font-medium text-slate-900">{a.title}</div>
                      <div className="mt-0.5 line-clamp-2 text-xs text-slate-500">{a.reason}</div>
                      <div className="mt-1 text-xs text-slate-400">{formatDateShort(a.createdAt)}</div>
                    </Link>
                  ))}
                </div>
              )}
            </CardTitle>
          </Card>

          {/* Recent agent activity */}
          <Card>
            <CardTitle title="Recent agent activity" description="Latest executions across agent profiles">
              {recentExecutions.length === 0 ? (
                <EmptyState title="No executions yet" description="Run an agent to see activity here." />
              ) : (
                <div className="space-y-3">
                  {recentExecutions.slice(0, 6).map((e) => (
                    <Link key={e.id} to="/executions" className="flex items-start gap-3 rounded-lg p-2 hover:bg-slate-50">
                      <div className="mt-0.5"><StatusBadge status={e.status} /></div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-slate-900">
                          Execution #{e.id} {e.model ? `· ${e.model}` : ''}
                        </div>
                        <div className="text-xs text-slate-500">{formatDate(e.createdAt)}</div>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardTitle>
          </Card>
        </div>

        <div className="grid gap-6 xl:grid-cols-2">
          {/* Outstanding issues */}
          <Card>
            <CardTitle title="Outstanding operational issues" description="Imports needing attention" icon={<AlertTriangle size={18} />}>
              {issues.length === 0 ? (
                <EmptyState title="No issues" description="All shipments are tracking cleanly." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
                        <th className="pb-2 font-medium">Reference</th>
                        <th className="pb-2 font-medium">Status</th>
                        <th className="pb-2 font-medium">Issue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {issues.map((i) => (
                        <tr key={i.id} className="border-t border-slate-100">
                          <td className="py-2 font-medium text-slate-900">{i.reference}</td>
                          <td className="py-2"><StatusBadge status={i.status} /></td>
                          <td className="max-w-xs truncate py-2 text-slate-600">{i.issue}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardTitle>
          </Card>

          {/* Scheduled tasks & recommendations */}
          <Card>
            <CardTitle title="Scheduled tasks" description="Recurring agent runs" icon={<Clock size={18} />}>
              <Link to="/schedules" className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm hover:border-brand-300">
                <span className="text-slate-700">Schedules and triggers</span>
                <ArrowRight size={14} className="text-slate-400" />
              </Link>
            </CardTitle>
            <div className="mt-4">
              <CardTitle title="Latest recommendations" description="Prepared by agents" icon={<Lightbulb size={18} />}>
                <Link to="/executions" className="flex items-center justify-between rounded-lg border border-dashed border-slate-300 p-3 text-sm text-slate-500 hover:border-brand-300">
                  <span>Open execution history to review agent outputs and recommendations</span>
                  <ArrowRight size={14} />
                </Link>
              </CardTitle>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}