import { useState } from 'react';
import useFetch from '../hooks/useFetch';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { today } from '../services/format';
import { Field, Modal } from './ui';

export default function EmployeeForm({ employee, onClose, onSaved }) {
  const toast = useToast();
  const departments = useFetch('/departments').data?.data || [];
  const shifts = useFetch('/shifts').data?.data || [];
  const [form, setForm] = useState({
    full_name: employee?.full_name || '',
    email: employee?.email || '',
    phone: employee?.phone || '',
    department_id: employee?.department_id || '',
    designation: employee?.designation || '',
    joining_date: employee?.joining_date || today(),
    shift_id: employee?.shift_id || '',
    status: employee?.status || 'active',
  });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const bind = (name) => ({
    className: 'input',
    value: form[name],
    required: true,
    onChange: (e) => setForm((f) => ({ ...f, [name]: e.target.value })),
  });

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const { data } = employee ? await api.put(`/employees/${employee.id}`, form) : await api.post('/employees', form);
      toast.success(data.message);
      onSaved();
      onClose();
    } catch (error) {
      setErrors(error.response?.data?.errors || {});
      toast.error(error.message);
      setBusy(false);
    }
  };

  return (
    <Modal title={employee ? `Edit ${employee.employee_code}` : 'Add employee'} onClose={onClose} wide>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" error={errors.full_name}><input {...bind('full_name')} maxLength={120} /></Field>
        <Field label="Email" error={errors.email}><input type="email" {...bind('email')} /></Field>
        <Field label="Phone" error={errors.phone}><input type="tel" pattern="\+?[0-9 \-]{7,20}" title="7 to 20 digits" {...bind('phone')} /></Field>
        <Field label="Designation" error={errors.designation}><input {...bind('designation')} maxLength={100} /></Field>
        <Field label="Department" error={errors.department_id}>
          <select {...bind('department_id')}>
            <option value="">Select department</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </Field>
        <Field label="Shift" error={errors.shift_id}>
          <select {...bind('shift_id')}>
            <option value="">Select shift</option>
            {shifts.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Field>
        <Field label="Joining date" error={errors.joining_date}><input type="date" {...bind('joining_date')} /></Field>
        <Field label="Employment status" error={errors.status}>
          <select {...bind('status')}><option value="active">Active</option><option value="inactive">Inactive</option></select>
        </Field>
        <p className="text-xs text-slate-400 sm:col-span-2">The Employee ID is generated automatically.</p>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save employee'}</button>
        </div>
      </form>
    </Modal>
  );
}
