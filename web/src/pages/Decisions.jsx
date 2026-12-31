import { useEffect, useState } from 'react';
import { Check, X, Clock } from 'lucide-react';
import { PageHeader, Card, CardTitle, EmptyState } from '../components/ui.jsx';
import { api, formatDate, formatDateShort } from '../lib/api.jsx';

export default function Decisions() {
  const [approvals, setApprovals] = useState([]);
  const [imports, setImports] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    Promise.all([api('/approvals'), api('/imports')]).then(([a, i]) => { setApprovals(a); setImports(i); }).finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  const decide = async (id, status) => {
    await api(`/approvals/${id}/decide`, { method: 'POST', body: { status, decidedBy: 'user' } });
    load();
  };

  const importName = (id) => imports.find((i) => i.id === id)?.reference || '—';

  return (
    <div>
      <PageHeader
        title="Decisions and approvals"
        subtitle="Human-in-the-loop approvals required before actions proceed."
        actions={<span className="badge bg-amber-100 text-amber-800"><Clock size={12} /> {approvals.filter((a) => a.status === 'pending').length} pending</span>}
      />
      <div className="space-y-6 p-8">
        <Card>
          <CardTitle title="Approval queue" description="Each approval requires a decision with a reason.">
            {loading ? <div className="py-8 text-center text-sm text-slate-500">Loading…</div> : approvals.length === 0 ? (
              <EmptyState title="No approvals" description="New approvals appear here when agents require a decision." />
            ) : (
              <div className="space-y-4">
                {approvals.map((a) => (
                  <div key={a.id} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">{a.title}</span>
                          <span className={`badge ${a.status === 'pending' ? 'bg-amber-100 text-amber-800' : a.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                            {a.status}
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-slate-600">{a.reason}</p>
                        <div className="mt-1 text-xs text-slate-500">
                          Import: {importName(a.importId)} · Created {formatDateShort(a.createdAt)}
                          {a.decidedAt && ` · Decided ${formatDateShort(a.decidedAt)} by ${a.decidedBy || 'unknown'}`}
                        </div>
                      </div>
                      {a.status === 'pending' && (
                        <div className="flex gap-2">
                          <button className="btn-primary" onClick={() => decide(a.id, 'approved')}><Check size={14} /> Approve</button>
                          <button className="btn-danger" onClick={() => decide(a.id, 'rejected')}><X size={14} /> Reject</button>
                        </div>
                      )}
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