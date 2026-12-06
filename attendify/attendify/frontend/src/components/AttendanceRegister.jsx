import { useEffect, useState } from 'react';
import { CheckCheck, Save, Trash2 } from 'lucide-react';
import useFetch from '../hooks/useFetch';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { STATUS_LABELS, today } from '../services/format';
import { Badge, ConfirmDialog, EmptyState, ErrorState, Spinner } from './ui';

const toRow = (r) => ({
  ...r,
  // Approved leave is pre-selected, but still has to be saved
  status: r.status || (r.on_approved_leave ? 'leave' : ''),
  check_in: r.check_in?.slice(0, 5) || '',
  check_out: r.check_out?.slice(0, 5) || '',
  notes: r.notes || '',
  dirty: !r.id && Boolean(r.on_approved_leave),
});

export default function AttendanceRegister() {
  const toast = useToast();
  const [date, setDate] = useState(today());
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [rows, setRows] = useState([]);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const departments = useFetch('/departments').data?.data || [];
  const { data, loading, error, reload } = useFetch('/attendance', { date });

  useEffect(() => { setRows(data?.data.map(toRow) || []); }, [data]);

  const ready = data?.date === date && !loading;
  const unsaved = rows.filter((r) => r.dirty && r.status).length;
  const visible = rows.filter((r) =>
    (!department || String(r.department_id) === department)
    && `${r.full_name} ${r.employee_code}`.toLowerCase().includes(search.toLowerCase()));
  const count = (status) => rows.filter((r) => r.status === status).length;
  const offDay = data?.weekly_off_days.split(',').includes(String(new Date(`${date}T00:00:00`).getDay()));

  // Warn before closing the tab with unsaved changes
  useEffect(() => {
    if (!unsaved) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);

  const change = (id, patch) => setRows((list) => list.map((r) => {
    if (r.employee_id !== id) return r;
    const next = { ...r, ...patch, dirty: true };
    if (patch.status === 'absent' || patch.status === 'leave') Object.assign(next, { check_in: '', check_out: '' });
    return next;
  }));

  // Applies to the rows currently shown; leaves people already on leave alone
  const markAllPresent = () => {
    const ids = new Set(visible.filter((r) => r.status !== 'leave').map((r) => r.employee_id));
    setRows((list) => list.map((r) => (ids.has(r.employee_id)
      ? { ...r, status: 'present', check_in: r.check_in || r.start_time.slice(0, 5), dirty: true }
      : r)));
  };

  const changeDate = (value) => {
    if (!value || value > today()) return;
    if (unsaved && !window.confirm('Discard unsaved attendance changes?')) return;
    setDate(value);
  };

  const save = async () => {
    setSaving(true);
    try {
      const records = rows.filter((r) => r.dirty && r.status).map(({ employee_id, status, check_in, check_out, notes }) =>
        ({ employee_id, status, check_in, check_out, notes }));
      const response = await api.put('/attendance/register', { date, records });
      toast.success(response.data.message);
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    try {
      await api.delete(`/attendance/${deleting.id}`);
      toast.success('Record deleted');
      // Update only this row so other unsaved edits survive
      setRows((list) => list.map((r) => (r.employee_id === deleting.employee_id
        ? { ...r, id: null, status: '', check_in: '', check_out: '', notes: '', is_late: false, dirty: false }
        : r)));
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2">
        <Badge value="present">Present: {count('present')}</Badge>
        <Badge value="absent">Absent: {count('absent')}</Badge>
        <Badge value="half_day">Half Day: {count('half_day')}</Badge>
        <Badge value="leave">Leave: {count('leave')}</Badge>
        <Badge value="late">Late (saved): {rows.filter((r) => r.is_late).length}</Badge>
        <Badge value="inactive">Not marked: {count('')}</Badge>
      </div>

      <div className="card !p-0">
        <div className="grid gap-3 p-4 md:grid-cols-5">
          <input type="date" className="input" value={date} max={today()} onChange={(e) => changeDate(e.target.value)} aria-label="Attendance date" />
          <input className="input" placeholder="Search employee" value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className="input" value={department} onChange={(e) => setDepartment(e.target.value)} aria-label="Department">
            <option value="">All departments</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <button className="btn-secondary" onClick={markAllPresent} disabled={!ready || !visible.length}><CheckCheck className="h-4 w-4" /> Mark all present</button>
          <button className="btn-primary" onClick={save} disabled={!ready || !unsaved || saving}><Save className="h-4 w-4" /> {saving ? 'Saving…' : `Save attendance (${unsaved})`}</button>
        </div>
        {offDay && <p className="mx-4 mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-700">This date is a configured weekly off. Only mark employees who worked.</p>}

        {error ? <ErrorState message={error} onRetry={reload} />
          : !ready ? <Spinner />
          : !visible.length ? <EmptyState title="No employees to show" />
          : (
            <div className="table-wrap">
              <table className="table min-w-[1000px]">
                <thead><tr><th>Employee</th><th>Mark</th><th>Check in</th><th>Check out</th><th>Notes</th><th>Saved status</th><th /></tr></thead>
                <tbody>
                  {visible.map((r) => {
                    const noTimes = !r.status || r.status === 'absent' || r.status === 'leave';
                    const saved = data.data.find((s) => s.employee_id === r.employee_id);
                    return (
                      <tr key={r.employee_id} className={r.dirty ? '!bg-blue-50/60' : ''}>
                        <td><p className="font-semibold text-slate-800">{r.full_name}</p><p className="text-xs text-slate-500">{r.employee_code} · {r.shift_name} {r.start_time.slice(0, 5)}</p></td>
                        <td>
                          <div className="flex gap-1">
                            {Object.entries(STATUS_LABELS).map(([value, label]) => (
                              <button key={value} onClick={() => change(r.employee_id, { status: value })} aria-pressed={r.status === value}
                                className={`whitespace-nowrap rounded-md border px-2 py-1 text-xs font-semibold transition ${r.status === value ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-200 hover:border-blue-400'}`}>
                                {label}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td><input type="time" className="input !w-32" disabled={noTimes} value={r.check_in} onChange={(e) => change(r.employee_id, { check_in: e.target.value })} aria-label={`Check in for ${r.full_name}`} /></td>
                        <td><input type="time" className="input !w-32" disabled={noTimes} value={r.check_out} onChange={(e) => change(r.employee_id, { check_out: e.target.value })} aria-label={`Check out for ${r.full_name}`} /></td>
                        <td><input className="input !w-36" maxLength={255} disabled={!r.status} value={r.notes} onChange={(e) => change(r.employee_id, { notes: e.target.value })} aria-label={`Notes for ${r.full_name}`} /></td>
                        <td className="whitespace-nowrap">{r.id ? <><Badge value={saved?.status || r.status} /> {Boolean(r.is_late) && <Badge value="late" />}</> : <Badge />}</td>
                        <td>{r.id && <button className="btn-icon hover:!text-red-600" onClick={() => setDeleting(r)} title="Delete record"><Trash2 className="h-4 w-4" /></button>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
      </div>

      {deleting && <ConfirmDialog title="Delete attendance record?" message={`Remove the record for ${deleting.full_name} on ${date}.`} onClose={() => setDeleting(null)} onConfirm={remove} />}
    </>
  );
}
