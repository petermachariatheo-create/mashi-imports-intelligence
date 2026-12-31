import { useEffect, useState } from 'react';
import { Plug, Check, X, Plus, Trash2 } from 'lucide-react';
import { PageHeader, Card, CardTitle, EmptyState, ErrorBanner } from '../components/ui.jsx';
import { api, formatDate, formatDateShort } from '../lib/api.jsx';

export default function ModelSettings() {
  const [providers, setProviders] = useState([]);
  const [configs, setConfigs] = useState([]);
  const [activeTab, setActiveTab] = useState('providers');
  const [testResult, setTestResult] = useState(null);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState(null);
  const [providerForm, setProviderForm] = useState({ name: '', baseUrl: 'https://openrouter.ai/api/v1', apiKey: '', defaultModel: '' });
  const [configForm, setConfigForm] = useState({ providerId: '', name: '', model: '', temperature: 0.2, maxOutputTokens: 2000, topP: 1, timeoutMs: 60000, retryCount: 2 });
  const [models, setModels] = useState([]);
  const [modelsLoading, setModelsLoading] = useState(false);

  const load = () => {
    Promise.all([api('/providers'), api('/model-configs')]).then(([p, c]) => { setProviders(p); setConfigs(c); }).catch((e) => setError(e.message));
  };
  useEffect(() => { load(); }, []);

  const createProvider = async (e) => {
    e.preventDefault();
    try {
      await api('/providers', { method: 'POST', body: providerForm });
      setProviderForm({ name: '', baseUrl: 'https://openrouter.ai/api/v1', apiKey: '', defaultModel: '' });
      await load();
    } catch (err) { setError(err.message); }
  };

  const testProvider = async (id) => {
    setTesting(true);
    setTestResult(null);
    try {
      const r = await api(`/providers/${id}/test`, { method: 'POST', body: {} });
      setTestResult(r);
    } catch (err) { setTestResult({ ok: false, error: err.message }); }
    finally { setTesting(false); }
  };

  const loadModels = async (providerId) => {
    setModelsLoading(true);
    try {
      const r = await api(`/providers/${providerId}/models`);
      setModels(r.models || []);
    } catch (err) { setModels([]); setError(err.message); }
    finally { setModelsLoading(false); }
  };

  const createConfig = async (e) => {
    e.preventDefault();
    try {
      await api('/model-configs', { method: 'POST', body: configForm });
      setConfigForm({ providerId: '', name: '', model: '', temperature: 0.2, maxOutputTokens: 2000, topP: 1, timeoutMs: 60000, retryCount: 2 });
      await load();
    } catch (err) { setError(err.message); }
  };

  const removeConfig = async (id) => {
    if (!confirm('Delete this model config?')) return;
    await api(`/model-configs/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div>
      <PageHeader
        title="Model and Provider Settings"
        subtitle="Configure OpenAI-compatible providers, models and parameters. API keys stay server-side."
        actions={<button className="btn-primary" onClick={() => setActiveTab('providers')}><Plus size={14} /> Add provider</button>}
      />
      <div className="space-y-6 p-8">
        {error && <ErrorBanner message={error} />}

        <div className="flex gap-2">
          <button onClick={() => setActiveTab('providers')} className={`rounded-lg px-3 py-2 text-sm font-medium ${activeTab === 'providers' ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 border border-slate-200'}`}>Providers</button>
          <button onClick={() => setActiveTab('configs')} className={`rounded-lg px-3 py-2 text-sm font-medium ${activeTab === 'configs' ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 border border-slate-200'}`}>Model configs</button>
        </div>

        {activeTab === 'providers' && (
          <div className="grid gap-6 xl:grid-cols-2">
            <Card>
              <CardTitle title="Providers" description="OpenAI-compatible endpoints with server-side API keys.">
                {providers.length === 0 ? <EmptyState title="No providers" /> : (
                  <div className="space-y-3">
                    {providers.map((p) => (
                      <div key={p.id} className="rounded-lg border border-slate-200 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-medium text-slate-900">{p.name}</div>
                            <div className="text-xs text-slate-500">{p.providerType} · {p.baseUrl}</div>
                            <div className="text-xs text-slate-500">Model: {p.defaultModel || '—'} · Key: {p.apiKey ? 'configured' : 'missing'}</div>
                          </div>
                          <div className="flex gap-2">
                            <button className="btn-secondary" onClick={() => testProvider(p.id)} disabled={testing}>
                              <Plug size={14} /> {testing ? 'Testing…' : 'Test connection'}
                            </button>
                          </div>
                        </div>
                        {testResult && testResult.id === undefined && false}
                      </div>
                    ))}
                    {testResult && (
                      <div className={`rounded-lg px-3 py-2 text-sm ${testResult.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                        {testResult.ok ? `Connected · ${testResult.modelCount} models available` : `Failed: ${testResult.error}`}
                      </div>
                    )}
                  </div>
                )}
              </CardTitle>
            </Card>

            <Card>
              <CardTitle title="Add provider">
                <form onSubmit={createProvider} className="space-y-3">
                  <div><label className="label">Provider name</label><input className="input" required value={providerForm.name} onChange={(e) => setProviderForm({ ...providerForm, name: e.target.value })} placeholder="OpenRouter" /></div>
                  <div><label className="label">Base URL</label><input className="input" required value={providerForm.baseUrl} onChange={(e) => setProviderForm({ ...providerForm, baseUrl: e.target.value })} /></div>
                  <div><label className="label">API key (server-side)</label><input className="input" type="password" value={providerForm.apiKey} onChange={(e) => setProviderForm({ ...providerForm, apiKey: e.target.value })} placeholder="sk-…" /></div>
                  <div><label className="label">Default model</label><input className="input" value={providerForm.defaultModel} onChange={(e) => setProviderForm({ ...providerForm, defaultModel: e.target.value })} placeholder="nvidia/nemotron-nano-12b-v2:free" /></div>
                  <button type="submit" className="btn-primary">Save provider</button>
                </form>
              </CardTitle>
            </Card>
          </div>
        )}

        {activeTab === 'configs' && (
          <div className="grid gap-6 xl:grid-cols-2">
            <Card>
              <CardTitle title="Model configurations" description="Parameters are recorded for every execution.">
                {configs.length === 0 ? <EmptyState title="No model configs" /> : (
                  <div className="space-y-3">
                    {configs.map((c) => (
                      <div key={c.id} className="rounded-lg border border-slate-200 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-medium text-slate-900">{c.name}</div>
                            <div className="text-xs text-slate-500">{c.model} · temp {c.temperature} · max {c.maxOutputTokens}</div>
                          </div>
                          <button className="btn-ghost text-rose-600" onClick={() => removeConfig(c.id)}><Trash2 size={14} /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardTitle>
            </Card>

            <Card>
              <CardTitle title="Add model config">
                <form onSubmit={createConfig} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div><label className="label">Provider</label><select className="input" required value={configForm.providerId} onChange={(e) => { setConfigForm({ ...configForm, providerId: e.target.value }); loadModels(e.target.value); }}><option value="">Select…</option>{providers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
                    <div><label className="label">Name</label><input className="input" required value={configForm.name} onChange={(e) => setConfigForm({ ...configForm, name: e.target.value })} /></div>
                  </div>
                  <div>
                    <label className="label">Model</label>
                    <input className="input" list="model-options" required value={configForm.model} onChange={(e) => setConfigForm({ ...configForm, model: e.target.value })} placeholder="model-id or choose below" />
                    {modelsLoading && <div className="mt-1 text-xs text-slate-500">Loading models…</div>}
                    {models.length > 0 && (
                      <datalist id="model-options">{models.map((m) => <option key={m} value={m} />)}</datalist>
                    )}
                    <button type="button" className="btn-ghost mt-1 text-xs" onClick={() => loadModels(configForm.providerId)}>Discover models from provider</button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div><label className="label">Temperature</label><input className="input" type="number" step="0.01" min="0" max="2" value={configForm.temperature} onChange={(e) => setConfigForm({ ...configForm, temperature: Number(e.target.value) })} /></div>
                    <div><label className="label">Max output tokens</label><input className="input" type="number" min="1" value={configForm.maxOutputTokens} onChange={(e) => setConfigForm({ ...configForm, maxOutputTokens: Number(e.target.value) })} /></div>
                    <div><label className="label">Top-p</label><input className="input" type="number" step="0.01" min="0" max="1" value={configForm.topP} onChange={(e) => setConfigForm({ ...configForm, topP: Number(e.target.value) })} /></div>
                    <div><label className="label">Timeout (ms)</label><input className="input" type="number" min="1000" value={configForm.timeoutMs} onChange={(e) => setConfigForm({ ...configForm, timeoutMs: Number(e.target.value) })} /></div>
                  </div>
                  <div><label className="label">Retry count</label><input className="input" type="number" min="0" value={configForm.retryCount} onChange={(e) => setConfigForm({ ...configForm, retryCount: Number(e.target.value) })} /></div>
                  <button type="submit" className="btn-primary">Save config</button>
                </form>
              </CardTitle>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}