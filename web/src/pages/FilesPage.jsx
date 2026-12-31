import { useEffect, useState, useRef } from 'react';
import { Plus, Search, Upload, Download, Eye, Trash2, Folder, FileText, X } from 'lucide-react';
import { PageHeader, Card, CardTitle, EmptyState, ErrorBanner } from '../components/ui.jsx';
import { api, formatDate, formatDateShort, cx } from '../lib/api.jsx';

const CLASSIFICATIONS = ['reference', 'transaction_input', 'generated_output', 'audit_log'];

export default function FilesPage() {
  const [files, setFiles] = useState([]);
  const [folders, setFolders] = useState([]);
  const [search, setSearch] = useState('');
  const [classification, setClassification] = useState('');
  const [selected, setSelected] = useState(null);
  const [preview, setPreview] = useState(null);
  const [showUpload, setShowUpload] = useState(false);
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadClass, setUploadClass] = useState('reference');
  const [newFolder, setNewFolder] = useState('');
  const [error, setError] = useState(null);
  const fileInput = useRef(null);

  const load = () => {
    Promise.all([api('/files'), api('/folders')]).then(([f, fd]) => { setFiles(f); setFolders(fd); }).catch((e) => setError(e.message));
  };
  useEffect(() => { load(); }, []);

  const filtered = files.filter((f) => {
    const matchSearch = !search || f.name.toLowerCase().includes(search.toLowerCase());
    const matchClass = !classification || f.classification === classification;
    return matchSearch && matchClass;
  });

  const upload = async (e) => {
    e.preventDefault();
    if (!uploadFile) return;
    const fd = new FormData();
    fd.append('file', uploadFile);
    fd.append('classification', uploadClass);
    try {
      await api('/files/upload', { method: 'POST', body: fd });
      setShowUpload(false);
      setUploadFile(null);
      setUploadClass('reference');
      load();
    } catch (err) { setError(err.message); }
  };

  const openPreview = async (id) => {
    try {
      setPreview(await api(`/files/${id}/preview`));
      setSelected(id);
    } catch (err) { setError(err.message); }
  };

  const download = (id, name) => {
    window.open(`/api/files/${id}/download`, '_blank');
  };

  const remove = async (id) => {
    if (!confirm('Delete this file?')) return;
    await api(`/files/${id}`, { method: 'DELETE' });
    setPreview(null);
    setSelected(null);
    load();
  };

  const createFolder = async (e) => {
    e.preventDefault();
    if (!newFolder.trim()) return;
    try {
      await api('/folders', { method: 'POST', body: { name: newFolder } });
      setNewFolder('');
      load();
    } catch (err) { setError(err.message); }
  };

  const updateTags = async (file, tags) => {
    await api(`/files/${file.id}`, { method: 'PATCH', body: { tags } });
    load();
  };

  return (
    <div>
      <PageHeader
        title="Files and Storage"
        subtitle="Upload, manage and version documents. Files are never auto-exposed to agents; explicit selection is required."
        actions={<button className="btn-primary" onClick={() => setShowUpload((v) => !v)}><Upload size={14} /> Upload file</button>}
      />
      <div className="space-y-6 p-8">
        {error && <ErrorBanner message={error} />}

        {showUpload && (
          <Card>
            <CardTitle title="Upload a file">
              <form onSubmit={upload} className="flex flex-wrap items-end gap-3">
                <div><label className="label">File</label><input type="file" className="input" onChange={(e) => setUploadFile(e.target.files?.[0] || null)} required /></div>
                <div><label className="label">Classification</label><select className="input" value={uploadClass} onChange={(e) => setUploadClass(e.target.value)}>{CLASSIFICATIONS.map((c) => <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>)}</select></div>
                <button type="submit" className="btn-primary" disabled={!uploadFile}><Upload size={14} /> Upload</button>
                <button type="button" className="btn-secondary" onClick={() => setShowUpload(false)}>Cancel</button>
              </form>
            </CardTitle>
          </Card>
        )}

        <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
          <Card>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-48">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input className="input pl-9" placeholder="Search files…" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <select className="input w-52" value={classification} onChange={(e) => setClassification(e.target.value)}>
                <option value="">All classifications</option>
                {CLASSIFICATIONS.map((c) => <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>)}
              </select>
            </div>

            {files.length === 0 ? <EmptyState title="No files" description="Upload a document to get started." /> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
                      <th className="pb-3 font-medium">Name</th>
                      <th className="pb-3 font-medium">Classification</th>
                      <th className="pb-3 font-medium">Version</th>
                      <th className="pb-3 font-medium">Size</th>
                      <th className="pb-3 font-medium">Updated</th>
                      <th className="pb-3 font-medium"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((f) => (
                      <tr key={f.id} className="border-t border-slate-100">
                        <td className="py-3">
                          <div className="flex items-center gap-2">
                            <FileText size={14} className="text-slate-400" />
                            <span className="font-medium text-slate-900">{f.name}</span>
                          </div>
                        </td>
                        <td className="py-3"><span className="badge bg-slate-100 text-slate-700">{f.classification.replace(/_/g, ' ')}</span></td>
                        <td className="py-3 text-slate-600">v{f.version}</td>
                        <td className="py-3 text-slate-600">{formatBytes(f.sizeBytes)}</td>
                        <td className="py-3 text-slate-500">{formatDateShort(f.updatedAt)}</td>
                        <td className="py-3 text-right">
                          <div className="flex justify-end gap-1">
                            <button className="btn-ghost" onClick={() => openPreview(f.id)} title="Preview"><Eye size={14} /></button>
                            <button className="btn-ghost" onClick={() => download(f.id, f.originalName)} title="Download"><Download size={14} /></button>
                            <button className="btn-ghost text-rose-600" onClick={() => remove(f.id)} title="Delete"><Trash2 size={14} /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <div>
            <Card>
              <CardTitle title="Preview" description="Extracted text (truncated).">
                {preview ? (
                  <div className="space-y-2">
                    <div className="text-sm font-medium text-slate-900">{preview.name}</div>
                    <div className="text-xs text-slate-500">{preview.mimeType} {preview.truncated ? '· truncated' : ''}</div>
                    <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs text-slate-700">{preview.text || '(no text)'}</pre>
                  </div>
                ) : <EmptyState title="No file selected" description="Select a file to preview its contents." />}
              </CardTitle>
            </Card>

            <Card className="mt-4">
              <CardTitle title="Folders">
                <form onSubmit={createFolder} className="flex gap-2">
                  <input className="input" placeholder="New folder name" value={newFolder} onChange={(e) => setNewFolder(e.target.value)} />
                  <button type="submit" className="btn-secondary"><Plus size={14} /></button>
                </form>
                <div className="mt-3 space-y-1">
                  {folders.map((fd) => (
                    <div key={fd.id} className="flex items-center gap-2 text-sm text-slate-700">
                      <Folder size={14} className="text-slate-400" /> {fd.name}
                    </div>
                  ))}
                  {folders.length === 0 && <div className="text-sm text-slate-400">No folders yet.</div>}
                </div>
              </CardTitle>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

function formatBytes(n) {
  if (n == null) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1048576).toFixed(1)} MB`;
}