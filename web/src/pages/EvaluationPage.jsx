import { useEffect, useState } from 'react';
import { FlaskConical, Star } from 'lucide-react';
import { PageHeader, Card, CardTitle, EmptyState } from '../components/ui.jsx';
import { api, formatDate, formatDateShort } from '../lib/api.jsx';

export default function EvaluationPage() {
  const [executions, setExecutions] = useState([]);
  const [evaluations, setEvaluations] = useState([]);
  const [executionId, setExecutionId] = useState('');
  const [scores, setScores] = useState({ accuracy: 4, completeness: 3, compliance: 4, actionability: 3 });
  const [notes, setNotes] = useState('');
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(null);

  const load = () => {
    Promise.all([api('/executions?limit=100'), api('/evaluations')]).then(([e, ev]) => { setExecutions(e); setEvaluations(ev); }).catch((x) => setError(x.message));
  };
  useEffect(() => { load(); }, []);

  const create = async (e) => {
    e.preventDefault();
    try {
      await api('/evaluations', { method: 'POST', body: { executionId: Number(executionId), scores, notes } });
      setSaved({ executionId: Number(executionId), scores, notes });
      setNotes('');
      load();
    } catch (err) { setError(err.message); }
  };

  const evalFor = (id) => evaluations.find((ev) => ev.executionId === Number(id));

  return (
    <div>
      <PageHeader
        title="Evaluation"
        subtitle="Score agent outputs against acceptance criteria and record results."
        actions={<button className="btn-secondary" onClick={load}>Refresh</button>}
      />
      <div className="space-y-6 p-8">
        {error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

        <div className="grid gap-6 xl:grid-cols-2">
          <Card>
            <CardTitle title="Create evaluation" description="Score 1–5 per criterion. Overall is the average.">
              <form onSubmit={create} className="space-y-3">
                <div><label className="label">Execution</label>
                  <select className="input" required value={executionId} onChange={(e) => setExecutionId(e.target.value)}>
                    <option value="">Select execution…</option>
                    {executions.map((x) => <option key={x.id} value={x.id}>#{x.id} · {x.model || '—'} · {x.status}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {Object.keys(scores).map((k) => (
                    <div key={k}><label className="label capitalize">{k}</label>
                      <select className="input" value={scores[k]} onChange={(e) => setScores({ ...scores, [k]: Number(e.target.value) })}>
                        {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </div>
                  ))}
                </div>
                <div><label className="label">Notes</label><textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
                <button type="submit" className="btn-primary">Save evaluation</button>
              </form>
            </CardTitle>
          </Card>

          <Card>
            <CardTitle title="Recent evaluations">
              {evaluations.length === 0 ? <EmptyState title="No evaluations" description="Evaluate an execution to score its output." /> : (
                <div className="space-y-3">
                  {evaluations.map((ev) => {
                    const ex = executions.find((x) => x.id === ev.executionId);
                    return (
                      <div key={ev.id} className="rounded-lg border border-slate-200 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-medium text-slate-900">Execution #{ev.executionId} {ex ? `· ${ex.model || ''}` : ''}</div>
                            <div className="text-xs text-slate-500">{formatDate(ev.createdAt)}</div>
                          </div>
                          <div className="flex items-center gap-1 text-amber-600">
                            <Star size={14} fill="currentColor" />
                            <span className="font-medium">{ev.overallScore?.toFixed(2) ?? '—'}</span>
                          </div>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1 text-xs text-slate-600">
                          {Object.entries(ev.scores || {}).map(([k, v]) => <span key={k} className="badge bg-slate-100 text-slate-700 capitalize">{k}: {v}</span>)}
                        </div>
                        {ev.notes && <p className="mt-2 text-sm text-slate-600">{ev.notes}</p>}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardTitle>
          </Card>
        </div>
      </div>
    </div>
  );
}