export async function api(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    headers: options.body && !(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {},
    ...options,
    body: options.body && !(options.body instanceof FormData) ? JSON.stringify(options.body) : options.body,
  });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try { const j = await res.json(); if (j.error) msg = j.error; } catch {}
    throw new Error(msg);
  }
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) return res.json();
  return res.text();
}

export const STATUS_STYLES = {
  draft: 'bg-slate-100 text-slate-700',
  in_transit: 'bg-blue-100 text-blue-700',
  customs_hold: 'bg-amber-100 text-amber-800',
  cleared: 'bg-emerald-100 text-emerald-700',
  delivered: 'bg-emerald-100 text-emerald-700',
  issue: 'bg-rose-100 text-rose-700',
  queued: 'bg-slate-100 text-slate-700',
  running: 'bg-blue-100 text-blue-700',
  succeeded: 'bg-emerald-100 text-emerald-700',
  failed: 'bg-rose-100 text-rose-700',
  pending: 'bg-amber-100 text-amber-800',
  approved: 'bg-emerald-100 text-emerald-700',
  rejected: 'bg-rose-100 text-rose-700',
  published: 'bg-brand-100 text-brand-700',
  draft_v: 'bg-slate-100 text-slate-700',
  archived: 'bg-slate-100 text-slate-500',
  active: 'bg-emerald-100 text-emerald-700',
  inactive: 'bg-slate-100 text-slate-500',
  generated_output: 'bg-violet-100 text-violet-700',
  transaction_input: 'bg-blue-100 text-blue-700',
  reference: 'bg-slate-100 text-slate-700',
  audit_log: 'bg-amber-100 text-amber-800',
};

export function StatusBadge({ status }) {
  return <span className={`badge ${STATUS_STYLES[status] || 'bg-slate-100 text-slate-700'}`}>{status?.replace(/_/g, ' ')}</span>;
}

export function formatDate(iso) {
  if (!iso) return '—';
  try { return new Date(iso).toLocaleString(); } catch { return iso; }
}

export function formatDateShort(iso) {
  if (!iso) return '—';
  try { return new Date(iso).toLocaleDateString(); } catch { return iso; }
}

export function money(cents, currency = 'USD') {
  if (cents == null) return '—';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(cents / 100);
}

export function cx(...args) {
  return args.filter(Boolean).join(' ');
}