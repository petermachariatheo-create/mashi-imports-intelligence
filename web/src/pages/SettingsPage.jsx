import { useEffect, useState } from 'react';
import { PageHeader, Card, CardTitle, EmptyState } from '../components/ui.jsx';
import { api, formatDate } from '../lib/api.jsx';

export default function SettingsPage() {
  const [settings, setSettings] = useState({});
  const [form, setForm] = useState({});
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(null);

  const load = () => api('/settings').then((s) => { setSettings(s); setForm(s); }).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const update = async (e) => {
    e.preventDefault();
    try {
      await api('/settings', { method: 'PATCH', body: form });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      load();
    } catch (err) { setError(err.message); }
  };

  const set = (key, value) => setForm({ ...form, [key]: value });

  return (
    <div>
      <PageHeader
        title="Application Settings"
        subtitle="Application-wide configuration stored in SQLite."
        actions={<button className="btn-primary" onClick={update}>Save settings</button>}
      />
      <div className="space-y-6 p-8">
        {error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}
        {saved && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">Settings saved.</div>}

        <Card>
          <CardTitle title="General" description="App-level settings used by the runtime.">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Default export format</label>
                <select className="input" value={form.defaultExportFormat || 'markdown'} onChange={(e) => set('defaultExportFormat', e.target.value)}>
                  <option value="markdown">Markdown</option>
                  <option value="json">JSON</option>
                  <option value="text">Text</option>
                </select>
              </div>
              <div>
                <label className="label">Auto-approve low risk</label>
                <input type="checkbox" className="mt-2" checked={!!form.autoApproveLowRisk} onChange={(e) => set('autoApproveLowRisk', e.target.checked)} />
              </div>
            </div>
          </CardTitle>
        </Card>

        <Card>
          <CardTitle title="Current settings" description="Stored application settings.">
            {Object.keys(settings).length === 0 ? <EmptyState title="No settings yet" /> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
                      <th className="pb-3 font-medium">Key</th>
                      <th className="pb-3 font-medium">Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(settings).map(([k, v]) => (
                      <tr key={k} className="border-t border-slate-100">
                        <td className="py-2 font-mono text-xs text-slate-700">{k}</td>
                        <td className="py-2 text-xs text-slate-600">{JSON.stringify(v).slice(0, 200)}</td>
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