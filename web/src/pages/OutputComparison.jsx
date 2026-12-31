import { useEffect, useState } from 'react';
import { GitCompare } from 'lucide-react';
import { PageHeader, Card, CardTitle, EmptyState } from '../components/ui.jsx';
import { api, formatDate, formatDateShort } from '../lib/api.jsx';

export default function OutputComparison() {
  const [executions, setExecutions] = useState([]);
  const [left, setLeft] = useState('');
  const [right, setRight] = useState('');

  const load = () => api('/executions?limit=100').then(setExecutions).catch(() => {});
  useEffect(() => { load(); }, []);

  const get = (id) => executions.find((e) => String(e.id) === String(id));

  const diffs = () => {
    const a = get(left), b = get(right);
    if (!a || !b) return null;
    return {
      a, b,
      sameLength: a.outputText?.length === b.outputText?.length,
    };
  };

  const d = diffs();

  return (
    <div>
      <PageHeader
        title="Output Comparison"
        subtitle="Side-by-side view of two agent outputs with token-level explanation context."
        actions={<button className="btn-secondary" onClick={load}>Refresh</button>}
      />
      <div className="space-y-6 p-8">
        <Card>
          <CardTitle title="Select executions" description="Compare outputs from different runs to see how inputs shift model output.">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label">Baseline (left)</label>
                <select className="input" value={left} onChange={(e) => setLeft(e.target.value)}>
                  <option value="">Select execution…</option>
                  {executions.map((e) => <option key={e.id} value={e.id}>#{e.id} · {e.model || '—'} · {e.status}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Comparison (right)</label>
                <select className="input" value={right} onChange={(e) => setRight(e.target.value)}>
                  <option value="">Select execution…</option>
                  {executions.map((e) => <option key={e.id} value={e.id}>#{e.id} · {e.model || '—'} · {e.status}</option>)}
                </select>
              </div>
            </div>
          </CardTitle>
        </Card>

        {d && d.a && d.b && (
          <>
            <Card>
              <CardTitle title="Summary">
                <div className="grid gap-3 sm:grid-cols-3 text-sm">
                  <div><div className="text-slate-500">Baseline #</div><div className="font-medium text-slate-900">{d.a.id} · {formatDateShort(d.a.createdAt)}</div></div>
                  <div><div className="text-slate-500">Comparison #</div><div className="font-medium text-slate-900">{d.b.id} · {formatDateShort(d.b.createdAt)}</div></div>
                  <div><div className="text-slate-500">Output length</div><div className="font-medium text-slate-900">{d.a.outputText?.length ?? 0} vs {d.b.outputText?.length ?? 0} chars</div></div>
                </div>
              </CardTitle>
            </Card>

            <div className="grid gap-6 xl:grid-cols-2">
              <OutputPane title={`Execution #${d.a.id}`} exec={d.a} />
              <OutputPane title={`Execution #${d.b.id}`} exec={d.b} />
            </div>
          </>
        )}

        {(!d || !d.a || !d.b) && (
          <Card><EmptyState title="Select two executions" description="Choose executions from the dropdowns to compare outputs." /></Card>
        )}
      </div>
    </div>
  );
}

function OutputPane({ title, exec }) {
  return (
    <Card>
      <CardTitle title={title} description={`${exec.model || '—'} · ${exec.status} · ${exec.tokenEstimate ?? '—'} est. tokens`}>
        <pre className="max-h-[480px] overflow-auto whitespace-pre-wrap rounded-lg bg-slate-950 p-4 text-xs text-emerald-200">
          {exec.outputText || '(no output)'}
        </pre>
      </CardTitle>
    </Card>
  );
}