import { useEffect, useState } from 'react';
import { Plus, Star } from 'lucide-react';
import { PageHeader, Card, CardTitle, EmptyState } from '../components/ui.jsx';
import { api, formatDateShort, money } from '../lib/api.jsx';

export default function Suppliers() {
  const [suppliers, setSuppliers] = useState([]);
  const [form, setForm] = useState({ name: '', country: '', rating: '', leadTimeDays: '', notes: '' });
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = () => api('/suppliers').then(setSuppliers).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const create = async (e) => {
    e.preventDefault();
    try {
      await api('/suppliers', {
        method: 'POST',
        body: {
          name: form.name,
          country: form.country,
          rating: Number(form.rating) || 0,
          leadTimeDays: Number(form.leadTimeDays) || 0,
          notes: form.notes,
        },
      });
      setShowForm(false);
      setForm({ name: '', country: '', rating: '', leadTimeDays: '', notes: '' });
      load();
    } catch (err) { alert(err.message); }
  };

  const remove = async (id) => {
    if (!confirm('Delete this supplier?')) return;
    await api(`/suppliers/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div>
      <PageHeader
        title="Suppliers"
        subtitle="Supplier records with ratings and lead times."
        actions={<button className="btn-primary" onClick={() => setShowForm((v) => !v)}><Plus size={14} /> Add supplier</button>}
      />
      <div className="space-y-6 p-8">
        {showForm && (
          <Card>
            <CardTitle title="New supplier">
              <form onSubmit={create} className="grid gap-4 sm:grid-cols-2">
                <div><label className="label">Name</label><input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
                <div><label className="label">Country</label><input className="input" required value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} /></div>
                <div><label className="label">Rating (0–5)</label><input className="input" type="number" min="0" max="5" step="0.1" value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })} /></div>
                <div><label className="label">Lead time (days)</label><input className="input" type="number" min="0" value={form.leadTimeDays} onChange={(e) => setForm({ ...form, leadTimeDays: e.target.value })} /></div>
                <div className="sm:col-span-2"><label className="label">Notes</label><textarea className="input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
                <div className="flex gap-2 sm:col-span-2">
                  <button type="submit" className="btn-primary">Save supplier</button>
                  <button type="button" className="btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
                </div>
              </form>
            </CardTitle>
          </Card>
        )}

        <Card>
          {loading ? <div className="py-8 text-center text-sm text-slate-500">Loading…</div> : suppliers.length === 0 ? (
            <EmptyState title="No suppliers" description="Add a supplier to get started." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
                    <th className="pb-3 font-medium">Name</th>
                    <th className="pb-3 font-medium">Country</th>
                    <th className="pb-3 font-medium">Rating</th>
                    <th className="pb-3 font-medium">Lead time</th>
                    <th className="pb-3 font-medium">Notes</th>
                    <th className="pb-3 font-medium"></th>
                  </tr>
                </thead>
                <tbody>
                  {suppliers.map((s) => (
                    <tr key={s.id} className="border-t border-slate-100">
                      <td className="py-3 font-medium text-slate-900">{s.name}</td>
                      <td className="py-3 text-slate-600">{s.country}</td>
                      <td className="py-3">
                        <span className="flex items-center gap-1 text-amber-600">
                          <Star size={13} fill="currentColor" /> {s.rating?.toFixed(1)}
                        </span>
                      </td>
                      <td className="py-3 text-slate-600">{s.leadTimeDays} days</td>
                      <td className="max-w-xs truncate py-3 text-slate-500" title={s.notes || ''}>{s.notes || '—'}</td>
                      <td className="py-3 text-right">
                        <button className="btn-ghost text-rose-600" onClick={() => remove(s.id)}>Delete</button>
                      </td>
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