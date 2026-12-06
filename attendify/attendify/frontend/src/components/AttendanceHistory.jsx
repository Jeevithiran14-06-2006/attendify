import { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import useFetch from '../hooks/useFetch';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { STATUS_LABELS, daysAgo, formatDate, formatTime, today } from '../services/format';
import { Badge, ConfirmDialog, EmptyState, ErrorState, Field, Modal, Pagination, Spinner } from './ui';

const PAGE_SIZE = 12;

function EditRecord({ record, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({
    status: record.status,
    check_in: record.check_in?.slice(0, 5) || '',
    check_out: record.check_out?.slice(0, 5) || '',
    notes: record.notes || '',
  });
  const bind = (name) => ({ className: 'input', value: form[name], onChange: (e) => setForm({ ...form, [name]: e.target.value }) });
  const noTimes = form.status === 'absent' || form.status === 'leave';

  const submit = async (event) => {
    event.preventDefault();
    try {
      await api.put(`/attendance/${record.id}`, form);
      toast.success('Attendance updated');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <Modal title={`${record.full_name} · ${formatDate(record.attendance_date)}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Status"><select {...bind('status')}>{Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Check in"><input type="time" disabled={noTimes} {...bind('check_in')} /></Field>
          <Field label="Check out"><input type="time" disabled={noTimes} {...bind('check_out')} /></Field>
        </div>
        <Field label="Notes"><input maxLength={255} {...bind('notes')} /></Field>
        <button className="btn-primary w-full">Save changes</button>
      </form>
    </Modal>
  );
}

export default function AttendanceHistory({ initialEmployee = '' }) {
  const toast = useToast();
  const [filters, setFilters] = useState({ from: daysAgo(29), to: today(), employee_id: initialEmployee, status: '' });
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const employees = useFetch('/employees', { all: true }).data?.data || [];
  const { data, loading, error, reload } = useFetch('/reports', filters);

  const bind = (name) => ({
    className: 'input',
    value: filters[name],
    onChange: (e) => { setFilters({ ...filters, [name]: e.target.value }); setPage(1); },
    'aria-label': name,
  });
  const records = data?.records || [];
  const pages = Math.max(Math.ceil(records.length / PAGE_SIZE), 1);
  const current = Math.min(page, pages);

  const remove = async () => {
    try {
      await api.delete(`/attendance/${deleting.id}`);
      toast.success('Record deleted');
      reload();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="card !p-0">
      <div className="grid gap-3 p-4 sm:grid-cols-4">
        <input type="date" {...bind('from')} />
        <input type="date" {...bind('to')} />
        <select {...bind('employee_id')}>
          <option value="">All employees</option>
          {employees.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
        </select>
        <select {...bind('status')}>
          <option value="">All statuses</option>
          {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>
      {error ? <ErrorState message={error} onRetry={reload} />
        : loading && !data ? <Spinner />
        : !records.length ? <EmptyState title="No records in this range" />
        : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Date</th><th>Employee</th><th>Status</th><th>Check in</th><th>Check out</th><th>Actions</th></tr></thead>
                <tbody>
                  {records.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE).map((r) => (
                    <tr key={r.id}>
                      <td>{formatDate(r.attendance_date)}</td>
                      <td>{r.full_name}<span className="block text-xs text-slate-500">{r.employee_code}</span></td>
                      <td><Badge value={r.status} /> {Boolean(r.is_late) && <Badge value="late" />}</td>
                      <td>{formatTime(r.check_in)}</td>
                      <td>{formatTime(r.check_out)}</td>
                      <td className="whitespace-nowrap">
                        <button className="btn-icon" onClick={() => setEditing(r)} title="Edit"><Pencil className="h-4 w-4" /></button>
                        <button className="btn-icon hover:!text-red-600" onClick={() => setDeleting(r)} title="Delete"><Trash2 className="h-4 w-4" /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={current} pages={pages} total={records.length} onChange={setPage} />
          </>
        )}
      {editing && <EditRecord record={editing} onClose={() => setEditing(null)} onSaved={reload} />}
      {deleting && <ConfirmDialog title="Delete attendance record?" message={`Remove the record for ${deleting.full_name} on ${formatDate(deleting.attendance_date)}.`} onClose={() => setDeleting(null)} onConfirm={remove} />}
    </div>
  );
}
