import { useEffect, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import useFetch from '../hooks/useFetch';
import api, { tokenStore } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ConfirmDialog, EmptyState, ErrorState, Field, PageHeader, Spinner, Tabs } from '../components/ui';

const TABS = [['profile', 'Admin profile'], ['password', 'Change password'], ['company', 'Company'], ['attendance', 'Attendance rules'], ['departments', 'Departments']];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Small form helper: fields = [name, label, inputProps] */
function SettingsForm({ initial, fields, onSubmit, submitLabel = 'Save changes', resetOnSave, children }) {
  const toast = useToast();
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      toast.success(await onSubmit(form));
      if (resetOnSave) setForm(initial);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="card max-w-xl space-y-4">
      {fields.map(([name, label, props]) => (
        <Field key={name} label={label}>
          <input className="input" value={form[name] ?? ''} onChange={(e) => setForm({ ...form, [name]: e.target.value })} {...props} />
        </Field>
      ))}
      {children?.(form, setForm)}
      <button className="btn-primary" disabled={busy}>{submitLabel}</button>
    </form>
  );
}

function Departments() {
  const toast = useToast();
  const [name, setName] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const { data, loading, error, reload } = useFetch('/departments');

  const run = async (request) => {
    try {
      const response = await request();
      toast.success(response.data.message);
      reload();
      return true;
    } catch (err) {
      toast.error(err.message);
      return false;
    }
  };
  const reset = () => { setName(''); setEditingId(null); };
  const submit = async (event) => {
    event.preventDefault();
    const ok = await run(() => (editingId ? api.put(`/departments/${editingId}`, { name }) : api.post('/departments', { name })));
    if (ok) reset();
  };

  return (
    <div className="card max-w-xl">
      <form onSubmit={submit} className="mb-4 flex gap-2">
        <input className="input" required maxLength={80} placeholder="Department name" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn-primary whitespace-nowrap">{editingId ? 'Update' : 'Add'}</button>
        {editingId && <button type="button" className="btn-secondary" onClick={reset}>Cancel</button>}
      </form>
      {error ? <ErrorState message={error} onRetry={reload} /> : loading && !data ? <Spinner /> : !data.data.length ? <EmptyState title="No departments" /> : (
        <ul className="divide-y divide-slate-100">
          {data.data.map((d) => (
            <li key={d.id} className="flex items-center gap-2 py-2 text-sm">
              <span className="flex-1 font-medium">{d.name}</span>
              <span className="text-slate-400">{d.employee_count} employee(s)</span>
              <button className="btn-icon" title="Edit" onClick={() => { setEditingId(d.id); setName(d.name); }}><Pencil className="h-4 w-4" /></button>
              <button className="btn-icon hover:!text-red-600" title="Delete" onClick={() => setDeleting(d)}><Trash2 className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      )}
      {deleting && <ConfirmDialog title="Delete department?" message={`Delete ${deleting.name}? Departments with employees cannot be deleted.`} onClose={() => setDeleting(null)} onConfirm={() => run(() => api.delete(`/departments/${deleting.id}`))} />}
    </div>
  );
}

export default function Settings() {
  const { user, setUser } = useAuth();
  const [tab, setTab] = useState('profile');
  const { data, loading, error, reload } = useFetch('/settings');

  // Refetch when switching tabs so forms show the saved values
  useEffect(() => { reload(); }, [tab, reload]);

  const put = async (url, body) => (await api.put(url, body)).data;

  const content = () => {
    if (tab === 'departments') return <Departments />;
    if (tab === 'profile') {
      return (
        <SettingsForm key="profile" initial={{ name: user.name, email: user.email }}
          fields={[['name', 'Name', { required: true }], ['email', 'Email', { type: 'email', required: true }]]}
          onSubmit={async (form) => {
            const result = await put('/auth/profile', form);
            setUser(result.user);
            return result.message;
          }} />
      );
    }
    if (tab === 'password') {
      const secret = { type: 'password', required: true, maxLength: 72 };
      return (
        <SettingsForm key="password" resetOnSave submitLabel="Change password"
          initial={{ current_password: '', new_password: '', confirm: '' }}
          fields={[
            ['current_password', 'Current password', secret],
            ['new_password', 'New password (at least 8 characters)', { ...secret, minLength: 8 }],
            ['confirm', 'Confirm new password', secret],
          ]}
          onSubmit={async (form) => {
            if (form.new_password !== form.confirm) throw new Error('New passwords do not match');
            const result = await put('/auth/password', form);
            tokenStore.set(result.token);
            return result.message;
          }} />
      );
    }
    if (error) return <ErrorState message={error} onRetry={reload} />;
    if (loading || !data) return <Spinner />;
    if (tab === 'company') {
      return (
        <SettingsForm key="company" initial={data.data}
          fields={[
            ['company_name', 'Company name', { required: true }], ['company_email', 'Email', { type: 'email' }],
            ['company_phone', 'Phone', { type: 'tel' }], ['company_address', 'Address', { maxLength: 255 }],
          ]}
          onSubmit={async (form) => (await put('/settings/company', form)).message} />
      );
    }
    return (
      <SettingsForm key="attendance" initial={data.data}
        fields={[
          ['grace_minutes', 'Late grace period (minutes)', { type: 'number', min: 0, max: 180, required: true }],
          ['half_day_hours', 'Minimum hours for a full day', { type: 'number', min: 1, max: 12, step: 0.25, required: true }],
        ]}
        onSubmit={async (form) => (await put('/settings/attendance', form)).message}>
        {(form, setForm) => {
          const selected = form.weekly_off_days ? form.weekly_off_days.split(',') : [];
          const toggle = (day) => setForm({ ...form, weekly_off_days: (selected.includes(day) ? selected.filter((d) => d !== day) : [...selected, day]).sort().join(',') });
          return (
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-slate-600">Weekly off days</legend>
              <div className="flex flex-wrap gap-3">
                {WEEKDAYS.map((label, i) => (
                  <label key={label} className="flex items-center gap-1 text-sm">
                    <input type="checkbox" checked={selected.includes(String(i))} onChange={() => toggle(String(i))} /> {label}
                  </label>
                ))}
              </div>
              <p className="mt-3 text-xs text-slate-400">Changes apply to attendance saved from now on.</p>
            </fieldset>
          );
        }}
      </SettingsForm>
    );
  };

  return (
    <>
      <PageHeader title="Settings" subtitle="Account, company and attendance configuration" />
      <Tabs tabs={TABS} active={tab} onChange={setTab} />
      {content()}
    </>
  );
}
