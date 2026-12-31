import { useEffect, useState } from 'react';
import { Plus, Play, Upload, RefreshCw, FileText, X, GitCompare, RotateCcw, Copy } from 'lucide-react';
import { PageHeader, Card, CardTitle, EmptyState, ErrorBanner } from '../components/ui.jsx';
import { api, formatDate, formatDateShort, cx } from '../lib/api.jsx';

const EMPTY_VERSION = {
  systemInstructions: '',
  developerInstructions: '',
  userTemplate: '',
  fewShotExamples: [],
  outputFormat: '',
  constraints: '',
  acceptanceCriteria: '',
  status: 'draft',
  note: '',
};

export default function PromptStudio() {
  const [prompts, setPrompts] = useState([]);
  const [selected, setSelected] = useState(null);
  const [versions, setVersions] = useState([]);
  const [activeVersion, setActiveVersion] = useState(null);
  const [editForm, setEditForm] = useState(EMPTY_VERSION);
  const [isEditing, setIsEditing] = useState(false);
  const [testTask, setTestTask] = useState('');
  const [testFiles, setTestFiles] = useState([]);
  const [running, setRunning] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [error, setError] = useState(null);
  const [showNewPrompt, setShowNewPrompt] = useState(false);
  const [newPromptName, setNewPromptName] = useState('');

  const loadPrompts = () => api('/prompts').then(setPrompts).catch((e) => setError(e.message));
  useEffect(() => { loadPrompts(); }, []);

  const selectPrompt = async (id) => {
    setError(null);
    const p = await api(`/prompts/${id}`);
    setSelected(p);
    setVersions(p.versions || []);
    const published = p.versions.find((v) => v.status === 'published') || p.versions[0];
    if (published) {
      setActiveVersion(published);
      setEditForm({ ...EMPTY_VERSION, ...published, fewShotExamples: published.fewShotExamples ? JSON.parse(published.fewShotExamples || '[]') : [] });
    } else {
      setActiveVersion(null);
      setEditForm(EMPTY_VERSION);
    }
  };

  const createPrompt = async (e) => {
    e.preventDefault();
    if (!newPromptName.trim()) return;
    try {
      const p = await api('/prompts', { method: 'POST', body: { name: newPromptName } });
      setShowNewPrompt(false);
      setNewPromptName('');
      await loadPrompts();
      await selectPrompt(p.id);
    } catch (err) { setError(err.message); }
  };

  const saveVersion = async () => {
    if (!activeVersion) return;
    try {
      const updated = await api(`/prompt-versions/${activeVersion.id}`, {
        method: 'PATCH',
        body: { ...editForm, fewShotExamples: JSON.stringify(editForm.fewShotExamples) },
      });
      setActiveVersion(updated);
      const p = await api(`/prompts/${selected.id}`);
      setVersions(p.versions);
      await loadPrompts();
      setIsEditing(false);
    } catch (err) { setError(err.message); }
  };

  const createVersion = async () => {
    if (!selected) return;
    try {
      const v = await api(`/prompts/${selected.id}/versions`, { method: 'POST', body: { ...editForm, fewShotExamples: editForm.fewShotExamples } });
      const p = await api(`/prompts/${selected.id}`);
      setSelected(p);
      setVersions(p.versions);
      setActiveVersion(v);
      setEditForm({ ...EMPTY_VERSION, ...v, fewShotExamples: v.fewShotExamples ? JSON.parse(v.fewShotExamples || '[]') : [] });
      setIsEditing(false);
    } catch (err) { setError(err.message); }
  };

  const publish = async (version) => {
    try {
      await api(`/prompt-versions/${version.id}/publish`, { method: 'POST', body: {} });
      const p = await api(`/prompts/${selected.id}`);
      setSelected(p);
      setVersions(p.versions);
      const pub = p.versions.find((v) => v.id === version.id);
      if (pub) setActiveVersion(pub);
      await loadPrompts();
    } catch (err) { setError(err.message); }
  };

  const duplicate = async (version) => {
    try {
      await api(`/prompt-versions/${version.id}/duplicate`, { method: 'POST', body: {} });
      const p = await api(`/prompts/${selected.id}`);
      setSelected(p);
      setVersions(p.versions);
    } catch (err) { setError(err.message); }
  };

  const rollback = async (version) => {
    try {
      await api(`/prompt-versions/${version.id}/rollback`, { method: 'POST', body: {} });
      const p = await api(`/prompts/${selected.id}`);
      setSelected(p);
      setVersions(p.versions);
    } catch (err) { setError(err.message); }
  };

  const runTest = async () => {
    if (!selected) return;
    setRunning(true);
    setError(null);
    setTestResult(null);
    try {
      // Use the selected/active version with the profile's model by creating a temporary agent-less execution.
      // We call the test endpoint via the agent profile that uses this prompt, if any.
      const profile = (await api('/agent-profiles')).find((p) => p.promptId === selected.id);
      if (!profile) {
        setTestResult({ output: 'No agent profile is assigned to this prompt. Assign it in Agent Profiles to test execution.', status: 'failed' });
        return;
      }
      const result = await api(`/agent-profiles/${profile.id}/run`, {
        method: 'POST',
        body: { input: { reference: testTask, task: testTask } },
      });
      setTestResult(result);
    } catch (err) {
      setTestResult({ output: err.message, status: 'failed' });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Prompt Studio"
        subtitle="Create, version, publish and test prompts. Published versions are never overwritten."
        actions={
          <>
            <button className="btn-primary" onClick={() => setShowNewPrompt((v) => !v)}><Plus size={14} /> New prompt</button>
            <button className="btn-secondary" onClick={() => { if (activeVersion) setIsEditing((v) => !v); }}>
              {isEditing ? 'Cancel edit' : 'Edit draft'}
            </button>
          </>
        }
      />

      <div className="space-y-6 p-8">
        {error && <ErrorBanner message={error} />}

        {showNewPrompt && (
          <Card>
            <form onSubmit={createPrompt} className="flex gap-2">
              <input className="input" placeholder="Prompt name" value={newPromptName} onChange={(e) => setNewPromptName(e.target.value)} autoFocus />
              <button type="submit" className="btn-primary">Create</button>
              <button type="button" className="btn-secondary" onClick={() => setShowNewPrompt(false)}>Cancel</button>
            </form>
          </Card>
        )}

        <div className="grid gap-6 xl:grid-cols-[280px_1fr]">
          {/* Prompt list */}
          <Card>
            <CardTitle title="Prompts">
              {prompts.length === 0 ? <EmptyState title="No prompts" /> : (
                <div className="space-y-1">
                  {prompts.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => selectPrompt(p.id)}
                      className={cx('w-full rounded-lg px-3 py-2 text-left text-sm transition-colors', selected?.id === p.id ? 'bg-brand-50 font-medium text-brand-700' : 'hover:bg-slate-50')}
                    >
                      <div className="truncate">{p.name}</div>
                      <div className="text-xs text-slate-500">{p.versions?.length || 0} versions</div>
                    </button>
                  ))}
                </div>
              )}
            </CardTitle>
          </Card>

          {/* Editor */}
          <div className="space-y-6">
            {!selected ? (
              <Card><EmptyState title="Select a prompt" description="Choose a prompt from the list to view its versions." /></Card>
            ) : (
              <>
                <Card>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">{selected.name}</h2>
                      {selected.description && <p className="text-sm text-slate-500">{selected.description}</p>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button className="btn-secondary" onClick={() => duplicate(activeVersion)}><Copy size={14} /> Duplicate</button>
                      <button className="btn-secondary" onClick={() => rollback(activeVersion)}><RotateCcw size={14} /> Rollback</button>
                    </div>
                  </div>
                </Card>

                <Card>
                  <CardTitle title="Versions" description="Published versions are immutable; new versions are created for changes.">
                    <div className="flex flex-wrap gap-2">
                      {versions.map((v) => (
                        <button
                          key={v.id}
                          onClick={() => { setActiveVersion(v); setEditForm({ ...EMPTY_VERSION, ...v, fewShotExamples: v.fewShotExamples ? JSON.parse(v.fewShotExamples || '[]') : [] }); setIsEditing(false); }}
                          className={cx('rounded-lg border px-3 py-2 text-left text-sm', activeVersion?.id === v.id ? 'border-brand-500 bg-brand-50' : 'border-slate-200 hover:bg-slate-50')}
                        >
                          <div className="font-medium text-slate-900">v{v.version}</div>
                          <div className="text-xs text-slate-500">{v.status}{v.note ? ` · ${v.note}` : ''}</div>
                        </button>
                      ))}
                    </div>
                    {activeVersion && (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <span className="badge bg-slate-100 text-slate-700">{activeVersion.status}</span>
                        <span className="text-xs text-slate-500">Created {formatDate(activeVersion.createdAt)}</span>
                        {activeVersion.status !== 'published' && (
                          <button className="btn-secondary ml-2" onClick={() => publish(activeVersion)}><Upload size={14} /> Publish</button>
                        )}
                      </div>
                    )}
                  </CardTitle>
                </Card>

                <Card>
                  <CardTitle title={isEditing ? 'Edit version' : `Version ${activeVersion?.version || '—'}`} description="Changes apply when you save; publishing makes them active for agents.">
                    <div className="space-y-4">
                      <div>
                        <label className="label">System instructions</label>
                        <textarea className="input" rows={4} value={editForm.systemInstructions} onChange={(e) => setEditForm({ ...editForm, systemInstructions: e.target.value })} disabled={!isEditing} />
                      </div>
                      <div>
                        <label className="label">Developer instructions</label>
                        <textarea className="input" rows={3} value={editForm.developerInstructions} onChange={(e) => setEditForm({ ...editForm, developerInstructions: e.target.value })} disabled={!isEditing} />
                      </div>
                      <div>
                        <label className="label">User task template</label>
                        <textarea className="input" rows={3} value={editForm.userTemplate} onChange={(e) => setEditForm({ ...editForm, userTemplate: e.target.value })} disabled={!isEditing} placeholder="Use {{input}} and {{documents}} placeholders." />
                      </div>
                      <div>
                        <label className="label">Few-shot examples (JSON array)</label>
                        <input className="input" value={JSON.stringify(editForm.fewShotExamples)} onChange={(e) => { try { setEditForm({ ...editForm, fewShotExamples: JSON.parse(e.target.value || '[]') }); } catch {} }} disabled={!isEditing} />
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label className="label">Output format</label>
                          <textarea className="input" rows={2} value={editForm.outputFormat} onChange={(e) => setEditForm({ ...editForm, outputFormat: e.target.value })} disabled={!isEditing} />
                        </div>
                        <div>
                          <label className="label">Constraints</label>
                          <textarea className="input" rows={2} value={editForm.constraints} onChange={(e) => setEditForm({ ...editForm, constraints: e.target.value })} disabled={!isEditing} />
                        </div>
                      </div>
                      <div>
                        <label className="label">Acceptance criteria</label>
                        <textarea className="input" rows={2} value={editForm.acceptanceCriteria} onChange={(e) => setEditForm({ ...editForm, acceptanceCriteria: e.target.value })} disabled={!isEditing} />
                      </div>
                      <div className="flex gap-2">
                        {isEditing && <button className="btn-primary" onClick={saveVersion}>Save version</button>}
                        <button className="btn-secondary" onClick={createVersion}>+ New version from current</button>
                      </div>
                    </div>
                  </CardTitle>
                </Card>

                <Card>
                  <CardTitle title="Test prompt" description="Run the prompt against a task and optional documents.">
                    <div className="space-y-3">
                      <div>
                        <label className="label">Task / input</label>
                        <textarea className="input" rows={3} value={testTask} onChange={(e) => setTestTask(e.target.value)} placeholder="Describe the task or reference…" />
                      </div>
                      <div>
                        <label className="label">Test run result</label>
                        {running ? <div className="text-sm text-slate-500">Running…</div> : testResult ? (
                          <pre className="max-h-80 overflow-auto rounded-lg bg-slate-950 p-4 text-xs text-emerald-200 whitespace-pre-wrap">{testResult.output || '(empty output)'}</pre>
                        ) : <div className="text-sm text-slate-400">No test run yet.</div>}
                      </div>
                      <button className="btn-primary" onClick={runTest} disabled={running || !activeVersion}><Play size={14} /> {running ? 'Running…' : 'Run test'}</button>
                    </div>
                  </CardTitle>
                </Card>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}