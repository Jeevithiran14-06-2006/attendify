import { useState } from 'react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import useFetch from '../hooks/useFetch';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { formatDate, today } from '../services/format';
import { Badge, ConfirmDialog, EmptyState, ErrorState, Field, Modal, Spinner } from './ui';

function LeaveForm({ onClose, onSaved }) {
  const toast = useToast();
  const employees = useFetch('/employees', { all: true, status: 'active' }).data?.data || [];
  const [form, setForm] = useState({ employee_id: '', start_date: today(), end_date: today(), reason: '' });
  const bind = (name) => ({ className: 'input', required: true, value: form[name], onChange: (e) => setForm({ ...form, [name]: e.target.value }) });

  const submit = async (event) => {
    event.preventDefault();
    try {
      await api.post('/leaves', form);
      toast.success('Leave request added');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <Modal title="New leave request" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Employee">
          <select {...bind('employee_id')}>
            <option value="">Select employee</option>
            {employees.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From"><input type="date" {...bind('start_date')} /></Field>
          <Field label="To"><input type="date" min={form.start_date} {...bind('end_date')} /></Field>
        </div>
        <Field label="Reason"><input maxLength={255} {...bind('reason')} /></Field>
        <button className="btn-primary w-full">Submit request</button>
      </form>
    </Modal>
  );
}

export default function LeaveRequests() {
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const { data, loading, error, reload } = useFetch('/leaves');

  const act = async (request) => {
    try {
      const response = await request();
      toast.success(response.data.message);
      reload();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="card !p-0">
      <div className="flex justify-end p-4">
        <button className="btn-primary" onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> New request</button>
      </div>
      {error ? <ErrorState message={error} onRetry={reload} />
        : loading && !data ? <Spinner />
        : !data.data.length ? <EmptyState title="No leave requests" />
        : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Employee</th><th>From</th><th>To</th><th>Reason</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {data.data.map((l) => (
                  <tr key={l.id}>
                    <td>{l.full_name}<span className="block text-xs text-slate-500">{l.employee_code}</span></td>
                    <td>{formatDate(l.start_date)}</td>
                    <td>{formatDate(l.end_date)}</td>
                    <td>{l.reason}</td>
                    <td><Badge value={l.status} /></td>
                    <td className="whitespace-nowrap">
                      {l.status !== 'approved' && <button className="btn-icon" title="Approve" onClick={() => act(() => api.put(`/leaves/${l.id}/status`, { status: 'approved' }))}><Check className="h-4 w-4" /></button>}
                      {l.status !== 'rejected' && <button className="btn-icon" title="Reject" onClick={() => act(() => api.put(`/leaves/${l.id}/status`, { status: 'rejected' }))}><X className="h-4 w-4" /></button>}
                      <button className="btn-icon hover:!text-red-600" title="Delete" onClick={() => setDeleting(l)}><Trash2 className="h-4 w-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      {adding && <LeaveForm onClose={() => setAdding(false)} onSaved={reload} />}
      {deleting && <ConfirmDialog title="Delete leave request?" message="Leave attendance created by this request will also be removed." onClose={() => setDeleting(null)} onConfirm={() => act(() => api.delete(`/leaves/${deleting.id}`))} />}
    </div>
  );
}
