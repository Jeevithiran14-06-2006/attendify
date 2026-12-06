import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Eye, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import useFetch from '../hooks/useFetch';
import useDebounce from '../hooks/useDebounce';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import EmployeeForm from '../components/EmployeeForm';
import { Badge, ConfirmDialog, EmptyState, ErrorState, PageHeader, Pagination, Spinner } from '../components/ui';

export default function Employees() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState({ search: '', department_id: '', status: '' });
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null); // {} = new employee
  const [deleting, setDeleting] = useState(null);
  const search = useDebounce(filters.search);
  const departments = useFetch('/departments').data?.data || [];
  const { data, loading, error, reload } = useFetch('/employees', { ...filters, search, page, limit: 8 });

  useEffect(() => {
    if (searchParams.get('new')) {
      setEditing({});
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // Step back if a delete emptied the last page
  useEffect(() => {
    if (data && page > data.pagination.pages) setPage(data.pagination.pages);
  }, [data, page]);

  const setFilter = (name) => (e) => {
    setFilters({ ...filters, [name]: e.target.value });
    setPage(1);
  };

  const remove = async () => {
    try {
      await api.delete(`/employees/${deleting.id}`);
      toast.success('Employee deleted');
      reload();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <>
      <PageHeader title="Employees" subtitle="Manage your workforce">
        <button className="btn-primary" onClick={() => setEditing({})}><Plus className="h-4 w-4" /> Add employee</button>
      </PageHeader>

      <div className="card !p-0">
        <div className="grid gap-3 p-4 sm:grid-cols-3">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input className="input pl-9" placeholder="Search name, email or ID" value={filters.search} onChange={setFilter('search')} />
          </div>
          <select className="input" value={filters.department_id} onChange={setFilter('department_id')} aria-label="Department">
            <option value="">All departments</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <select className="input" value={filters.status} onChange={setFilter('status')} aria-label="Status">
            <option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option>
          </select>
        </div>

        {error ? <ErrorState message={error} onRetry={reload} />
          : loading && !data ? <Spinner />
          : !data.data.length ? <EmptyState title="No employees found" hint="Change the filters or add an employee." />
          : (
            <>
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>ID</th><th>Employee</th><th>Department</th><th>Designation</th><th>Shift</th><th>Status</th><th>Actions</th></tr></thead>
                  <tbody>
                    {data.data.map((e) => (
                      <tr key={e.id}>
                        <td className="font-mono text-xs">{e.employee_code}</td>
                        <td><p className="font-semibold text-slate-800">{e.full_name}</p><p className="text-xs text-slate-500">{e.email}</p></td>
                        <td>{e.department_name}</td>
                        <td>{e.designation}</td>
                        <td>{e.shift_name}</td>
                        <td><Badge value={e.status} /></td>
                        <td className="whitespace-nowrap">
                          <Link className="btn-icon inline-block" to={`/employees/${e.id}`} title="View"><Eye className="h-4 w-4" /></Link>
                          <button className="btn-icon" onClick={() => setEditing(e)} title="Edit"><Pencil className="h-4 w-4" /></button>
                          <button className="btn-icon hover:!text-red-600" onClick={() => setDeleting(e)} title="Delete"><Trash2 className="h-4 w-4" /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination {...data.pagination} page={page} onChange={setPage} />
            </>
          )}
      </div>

      {editing && <EmployeeForm employee={editing.id ? editing : null} onClose={() => setEditing(null)} onSaved={reload} />}
      {deleting && (
        <ConfirmDialog title="Delete employee?" onClose={() => setDeleting(null)} onConfirm={remove}
          message={`${deleting.full_name} and all of their attendance and leave records will be permanently deleted. To keep history, set the status to Inactive instead.`} />
      )}
    </>
  );
}
