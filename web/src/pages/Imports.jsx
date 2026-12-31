import { useEffect, useState } from 'react';
import { Plus, Search, Container } from 'lucide-react';
import { PageHeader, Card, CardTitle, EmptyState } from '../components/ui.jsx';
import { StatusBadge, api, formatDate, money, formatDateShort } from '../lib/api.jsx';

const STATUSES = ['draft', 'in_transit', 'customs_hold', 'cleared', 'delivered', 'issue'];

export default function Imports() {
  const [imports, setImports] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ reference: '', origin: '', destination: '', goodsDescription: '', declaredValue: '', incoterm: 'FOB' });

  const load = () => {
    setLoading(true);
    api('/imports').then(setImports).finally(() => setLoading(false));
  };

  useEffect(() => {
    api('/suppliers').then(setSuppliers).catch(() => {});
    load();
  }, []);

  const filtered = imports.filter((i) => {
    const matchSearch = !search || i.reference.toLowerCase().includes(search.toLowerCase()) || i.goodsDescription.toLowerCase().includes(search.toLowerCase());
    const matchStatus = !status || i.status === status;
    return matchSearch && matchStatus;
  });

  const createImport = async (e) => {
    e.preventDefault();
    try {
      await api('/imports', {
        method: 'POST',
        body: {
          reference: form.reference,
          origin: form.origin,
          destination: form.destination,
          goodsDescription: form.goodsDescription,
          declaredValueCents: Math.round((Number(form.declaredValue) || 0) * 100),
          incoterm: form.incoterm,
          status: 'draft',
          currency: 'USD',
          weightKg: 0,
        },
      });
      setShowForm(false);
      setForm({ reference: '', origin: '', destination: '', goodsDescription: '', declaredValue: '', incoterm: 'FOB' });
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const setStatusFor = async (id, newStatus) => {
    await api(`/imports/${id}`, { method: 'PATCH', body: { status: newStatus } });
    load();
  };

  return (
    <div>
      <PageHeader
        title="Imports"
        subtitle="Active import transactions and their operational state."
        actions={
          <button className="btn-primary" onClick={() => setShowForm((v) => !v)}>
            <Plus size={14} /> New import
          </button>
        }
      />

      <div className="space-y-6 p-8">
        {showForm && (
          <Card>
            <CardTitle title="Create import">
              <form onSubmit={createImport} className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label">Reference</label>
                  <input className="input" required value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} placeholder="MSH-2026-007" />
                </div>
                <div>
                  <label className="label">Incoterm</label>
                  <select className="input" value={form.incoterm} onChange={(e) => setForm({ ...form, incoterm: e.target.value })}>
                    <option>FOB</option><option>CIF</option><option>DDP</option><option>EXW</option>
                  </select>
                </div>
                <div>
                  <label className="label">Origin</label>
                  <input className="input" required value={form.origin} onChange={(e) => setForm({ ...form, origin: e.target.value })} placeholder="Helsinki, FI" />
                </div>
                <div>
                  <label className="label">Destination</label>
                  <input className="input" required value={form.destination} onChange={(e) => setForm({ ...form, destination: e.target.value })} placeholder="Los Angeles, US" />
                </div>
                <div className="sm:col-span-2">
                  <label className="label">Goods description</label>
                  <input className="input" required value={form.goodsDescription} onChange={(e) => setForm({ ...form, goodsDescription: e.target.value })} placeholder="What is being shipped?" />
                </div>
                <div>
                  <label className="label">Declared value (USD)</label>
                  <input className="input" type="number" min="0" step="0.01" value={form.declaredValue} onChange={(e) => setForm({ ...form, declaredValue: e.target.value })} placeholder="0.00" />
                </div>
                <div className="flex items-end gap-2">
                  <button type="submit" className="btn-primary">Create import</button>
                  <button type="button" className="btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
                </div>
              </form>
            </CardTitle>
          </Card>
        )}

        <Card>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-48">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input className="input pl-9" placeholder="Search by reference or goods…" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <select className="input w-44" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All statuses</option>
              {STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
            </select>
          </div>

          {loading ? (
            <div className="py-8 text-center text-sm text-slate-500">Loading…</div>
          ) : filtered.length === 0 ? (
            <EmptyState title="No imports found" description="Create a new import or adjust your filters." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
                    <th className="pb-3 font-medium">Reference</th>
                    <th className="pb-3 font-medium">Supplier</th>
                    <th className="pb-3 font-medium">Goods</th>
                    <th className="pb-3 font-medium">Value</th>
                    <th className="pb-3 font-medium">Status</th>
                    <th className="pb-3 font-medium">Issue</th>
                    <th className="pb-3 font-medium">Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((i) => (
                    <tr key={i.id} className="border-t border-slate-100">
                      <td className="py-3 font-medium text-slate-900">{i.reference}</td>
                      <td className="py-3 text-slate-600">{i.supplier?.name || '—'}</td>
                      <td className="max-w-xs truncate py-3 text-slate-600" title={i.goodsDescription}>{i.goodsDescription}</td>
                      <td className="py-3 text-slate-600">{money(i.declaredValueCents, i.currency)}</td>
                      <td className="py-3"><StatusBadge status={i.status} /></td>
                      <td className="max-w-xs truncate py-3 text-slate-500" title={i.issue || ''}>{i.issue || '—'}</td>
                      <td className="py-3 text-slate-500">{formatDateShort(i.updatedAt)}</td>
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