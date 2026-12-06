import { useState } from 'react';
import { Clock, Pencil, Plus, Trash2, Users } from 'lucide-react';
import useFetch from '../hooks/useFetch';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { formatTime } from '../services/format';
import { ConfirmDialog, EmptyState, ErrorState, Field, Modal, PageHeader, Spinner } from '../components/ui';

function ShiftForm({ shift, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({
    name: shift.name || '',
    start_time: shift.start_time?.slice(0, 5) || '09:00',
    end_time: shift.end_time?.slice(0, 5) || '18:00',
  });
  const bind = (name) => ({ className: 'input', required: true, value: form[name], onChange: (e) => setForm({ ...form, [name]: e.target.value }) });

  const submit = async (event) => {
    event.preventDefault();
    try {
      const { data } = shift.id ? await api.put(`/shifts/${shift.id}`, form) : await api.post('/shifts', form);
      toast.success(data.message);
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <Modal title={shift.id ? 'Edit shift' : 'Create custom shift'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Shift name"><input maxLength={80} {...bind('name')} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start time"><input type="time" {...bind('start_time')} /></Field>
          <Field label="End time"><input type="time" {...bind('end_time')} /></Field>
        </div>
        <button className="btn-primary w-full">Save shift</button>
      </form>
    </Modal>
  );
}

function AssignForm({ shift, onClose, onSaved }) {
  const toast = useToast();
  const { data, loading } = useFetch('/employees', { all: true, status: 'active' });
  const [selected, setSelected] = useState([]);
  const candidates = data?.data.filter((e) => e.shift_id !== shift.id) || [];
  const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const submit = async () => {
    try {
      const response = await api.put(`/shifts/${shift.id}/employees`, { employee_ids: selected });
      toast.success(response.data.message);
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <Modal title={`Assign to ${shift.name}`} onClose={onClose}>
      {loading ? <Spinner /> : !candidates.length ? <EmptyState title="Everyone is already on this shift" /> : (
        <div className="max-h-72 overflow-y-auto">
          {candidates.map((e) => (
            <label key={e.id} className="flex cursor-pointer items-center gap-3 rounded-lg p-2 text-sm hover:bg-slate-50">
              <input type="checkbox" checked={selected.includes(e.id)} onChange={() => toggle(e.id)} />
              <span className="flex-1">{e.full_name}</span>
              <span className="text-xs text-slate-400">{e.shift_name}</span>
            </label>
          ))}
        </div>
      )}
      <button className="btn-primary mt-4 w-full" disabled={!selected.length} onClick={submit}>Assign {selected.length || ''} employee(s)</button>
    </Modal>
  );
}

export default function Shifts() {
  const toast = useToast();
  const [editing, setEditing] = useState(null);
  const [assigning, setAssigning] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const { data, loading, error, reload } = useFetch('/shifts');

  const remove = async () => {
    try {
      await api.delete(`/shifts/${deleting.id}`);
      toast.success('Shift deleted');
      reload();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <>
      <PageHeader title="Shift management" subtitle="Define working hours and assign employees">
        <button className="btn-primary" onClick={() => setEditing({})}><Plus className="h-4 w-4" /> New shift</button>
      </PageHeader>

      {error ? <ErrorState message={error} onRetry={reload} />
        : loading && !data ? <Spinner />
        : !data.data.length ? <EmptyState title="No shifts yet" />
        : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {data.data.map((s) => (
              <div key={s.id} className="card transition hover:shadow-md">
                <div className="flex items-start justify-between">
                  <div className="rounded-xl bg-blue-50 p-3 text-blue-600"><Clock className="h-5 w-5" /></div>
                  <div>
                    <button className="btn-icon" title="Edit" onClick={() => setEditing(s)}><Pencil className="h-4 w-4" /></button>
                    <button className="btn-icon hover:!text-red-600" title="Delete" onClick={() => setDeleting(s)}><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
                <h2 className="mt-3 font-semibold text-slate-900">{s.name}</h2>
                <p className="text-xl font-bold text-blue-700">{formatTime(s.start_time)} – {formatTime(s.end_time)}</p>
                <p className="my-3 text-sm text-slate-500">{s.employee_count} employee(s) assigned</p>
                <button className="btn-secondary w-full" onClick={() => setAssigning(s)}><Users className="h-4 w-4" /> Assign employees</button>
              </div>
            ))}
          </div>
        )}

      {editing && <ShiftForm shift={editing} onClose={() => setEditing(null)} onSaved={reload} />}
      {assigning && <AssignForm shift={assigning} onClose={() => setAssigning(null)} onSaved={reload} />}
      {deleting && <ConfirmDialog title="Delete shift?" message={`Delete ${deleting.name}? Shifts with assigned employees cannot be deleted.`} onClose={() => setDeleting(null)} onConfirm={remove} />}
    </>
  );
}
