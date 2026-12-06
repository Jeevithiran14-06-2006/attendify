import { useEffect, useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, Inbox, Loader2, X } from 'lucide-react';
import { STATUS_LABELS } from '../services/format';

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      <div className="no-print flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export const Spinner = ({ label = 'Loading' }) => (
  <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500" role="status">
    <Loader2 className="h-5 w-5 animate-spin text-blue-600" /> {label}…
  </div>
);

export const EmptyState = ({ title = 'Nothing here yet', hint }) => (
  <div className="py-14 text-center">
    <Inbox className="mx-auto h-10 w-10 text-slate-300" />
    <p className="mt-3 font-semibold text-slate-700">{title}</p>
    {hint && <p className="text-sm text-slate-500">{hint}</p>}
  </div>
);

export const ErrorState = ({ message, onRetry }) => (
  <div className="py-14 text-center">
    <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
    <p className="my-3 text-sm">{message}</p>
    {onRetry && <button className="btn-secondary" onClick={onRetry}>Try again</button>}
  </div>
);

const BADGES = {
  present: 'bg-emerald-50 text-emerald-700',
  active: 'bg-emerald-50 text-emerald-700',
  approved: 'bg-emerald-50 text-emerald-700',
  absent: 'bg-red-50 text-red-700',
  rejected: 'bg-red-50 text-red-700',
  half_day: 'bg-amber-50 text-amber-700',
  pending: 'bg-amber-50 text-amber-700',
  late: 'bg-orange-100 text-orange-700',
  leave: 'bg-violet-50 text-violet-700',
  inactive: 'bg-slate-100 text-slate-600',
};

export function Badge({ value, children }) {
  const label = children || STATUS_LABELS[value] || (value ? value[0].toUpperCase() + value.slice(1) : 'Not marked');
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${BADGES[value] || 'bg-slate-100 text-slate-500'}`}>{label}</span>;
}

export function Field({ label, error, children, className = '' }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-sm font-medium text-slate-600">{label}</span>
      {children}
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  );
}

export function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-900/40 p-4 backdrop-blur-sm">
      <div role="dialog" aria-modal="true" aria-label={title} className={`max-h-[90vh] w-full overflow-y-auto rounded-3xl bg-white p-7 shadow-2xl ${wide ? 'max-w-2xl' : 'max-w-md'}`}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">{title}</h2>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, message, confirmLabel = 'Delete', onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    setBusy(true);
    await onConfirm(); // callers report their own errors
    onClose();
  };
  return (
    <Modal title={title} onClose={onClose}>
      <p className="text-sm text-slate-600">{message}</p>
      <div className="mt-6 flex justify-end gap-2">
        <button className="btn-secondary" onClick={onClose}>Cancel</button>
        <button className="btn-danger" onClick={confirm} disabled={busy}>{confirmLabel}</button>
      </div>
    </Modal>
  );
}

export function Pagination({ page, pages, total, onChange }) {
  return (
    <div className="no-print flex items-center justify-between px-4 py-3 text-sm text-slate-500">
      <span>{total} record{total === 1 ? '' : 's'}</span>
      <div className="flex items-center gap-2">
        <button className="btn-secondary !px-2" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></button>
        <span>Page {page} of {pages}</span>
        <button className="btn-secondary !px-2" disabled={page >= pages} onClick={() => onChange(page + 1)} aria-label="Next page"><ChevronRight className="h-4 w-4" /></button>
      </div>
    </div>
  );
}

export function StatCard({ label, value, icon: Icon, tone = 'bg-blue-50 text-blue-600', hint }) {
  return (
    <div className="card flex items-center gap-4 transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-lg">
      {Icon && <div className={`rounded-2xl p-3.5 ${tone}`}><Icon className="h-6 w-6" /></div>}
      <div>
        <p className="text-sm text-slate-500">{label}</p>
        <p className="text-3xl font-bold tracking-tight text-navy-900">{value}</p>
        {hint && <p className="text-xs text-slate-400">{hint}</p>}
      </div>
    </div>
  );
}

export function Tabs({ tabs, active, onChange }) {
  return (
    <div className="no-print mb-5 flex flex-wrap gap-1 border-b border-slate-200">
      {tabs.map(([key, label]) => (
        <button key={key} onClick={() => onChange(key)} className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold transition ${active === key ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
          {label}
        </button>
      ))}
    </div>
  );
}
