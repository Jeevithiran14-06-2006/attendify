import { useState } from 'react';
import { Download, Printer } from 'lucide-react';
import useFetch from '../hooks/useFetch';
import { Badge, EmptyState, ErrorState, PageHeader, Spinner, StatCard, Tabs } from '../components/ui';
import { STATUS_LABELS, daysAgo, downloadCsv, formatDate, formatTime, today } from '../services/format';

const PERIODS = [['daily', 'Daily', 0], ['weekly', 'Weekly', 6], ['monthly', 'Monthly', null], ['custom', 'Custom range', null]];
const VIEWS = [['records', 'Detailed records'], ['by_employee', 'Employee-wise'], ['by_department', 'Department-wise'], ['by_date', 'Date-wise']];
const COUNT_COLUMNS = [['present', 'Present'], ['absent', 'Absent'], ['late', 'Late'], ['half_day', 'Half Day'], ['leave', 'Leave'], ['percentage', 'Attendance %']];

// One definition drives both the on-screen table and the CSV export
const COLUMNS = {
  records: [
    ['attendance_date', 'Date', formatDate], ['employee_code', 'Employee ID'], ['full_name', 'Name'], ['department_name', 'Department'],
    ['status', 'Status', (v) => STATUS_LABELS[v]], ['is_late', 'Late', (v) => (v ? 'Yes' : 'No')],
    ['check_in', 'Check in', formatTime], ['check_out', 'Check out', formatTime],
  ],
  by_employee: [['employee_code', 'Employee ID'], ['full_name', 'Name'], ['department_name', 'Department'], ...COUNT_COLUMNS],
  by_department: [['department_name', 'Department'], ...COUNT_COLUMNS],
  by_date: [['date', 'Date', formatDate], ...COUNT_COLUMNS],
};

const monthStart = () => `${today().slice(0, 7)}-01`;

export default function Reports() {
  const [period, setPeriod] = useState('monthly');
  const [view, setView] = useState('records');
  const [filters, setFilters] = useState({ from: monthStart(), to: today(), employee_id: '', department_id: '' });
  const departments = useFetch('/departments').data?.data || [];
  const employees = useFetch('/employees', { all: true }).data?.data || [];
  const { data, loading, error, reload } = useFetch('/reports', filters);
  const company = useFetch('/settings').data?.data;

  const choosePeriod = (key) => {
    setPeriod(key);
    if (key === 'daily') setFilters((f) => ({ ...f, from: today(), to: today() }));
    if (key === 'weekly') setFilters((f) => ({ ...f, from: daysAgo(6), to: today() }));
    if (key === 'monthly') setFilters((f) => ({ ...f, from: monthStart(), to: today() }));
  };
  const setFilter = (name) => (e) => {
    setFilters({ ...filters, [name]: e.target.value });
    if (name === 'from' || name === 'to') setPeriod('custom');
  };

  const columns = COLUMNS[view];
  const rows = data?.[view] || [];
  const cell = (row, [key, , format]) => (format ? format(row[key]) : row[key]);
  const exportCsv = () => downloadCsv(`attendify-${view}-${filters.from}-to-${filters.to}.csv`,
    columns.map((c) => c[1]), rows.map((row) => columns.map((c) => cell(row, c))));

  return (
    <>
      {company && (
        <div className="mb-3 hidden text-sm print:block">
          <p className="text-lg font-bold">{company.company_name}</p>
          <p>{[company.company_address, company.company_email, company.company_phone].filter(Boolean).join(' · ')}</p>
        </div>
      )}
      <PageHeader title="Reports & analytics" subtitle={`${formatDate(filters.from)} to ${formatDate(filters.to)}`}>
        <button className="btn-secondary" onClick={exportCsv} disabled={!rows.length || loading}><Download className="h-4 w-4" /> Export CSV</button>
        <button className="btn-primary" onClick={() => window.print()} disabled={!rows.length || loading}><Printer className="h-4 w-4" /> Print</button>
      </PageHeader>

      <Tabs tabs={PERIODS.map(([k, l]) => [k, l])} active={period} onChange={choosePeriod} />
      <div className="no-print card mb-4 grid gap-3 sm:grid-cols-4">
        <input type="date" className="input" value={filters.from} onChange={setFilter('from')} aria-label="From date" />
        <input type="date" className="input" value={filters.to} onChange={setFilter('to')} aria-label="To date" />
        <select className="input" value={filters.department_id} onChange={setFilter('department_id')} aria-label="Department">
          <option value="">All departments</option>
          {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <select className="input" value={filters.employee_id} onChange={setFilter('employee_id')} aria-label="Employee">
          <option value="">All employees</option>
          {employees.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
        </select>
      </div>

      {error ? <ErrorState message={error} onRetry={reload} />
        : loading || !data ? <Spinner label="Building report" />
        : (
          <>
            <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
              {COUNT_COLUMNS.map(([key, label]) => <StatCard key={key} label={label} value={key === 'percentage' ? `${data.summary[key]}%` : data.summary[key]} />)}
            </div>
            <p className="mb-4 text-xs text-slate-500">Attendance % = (Present + 0.5 × Half Day) ÷ (Present + Absent + Half Day) × 100. Leave and unmarked days are excluded. Late days are also counted as attended.</p>
            <Tabs tabs={VIEWS} active={view} onChange={setView} />
            <div className="card !p-0">
              {!rows.length ? <EmptyState title="No attendance in this range" /> : (
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr>{columns.map((c) => <th key={c[0]}>{c[1]}</th>)}</tr></thead>
                    <tbody>
                      {rows.map((row, i) => (
                        <tr key={row.id || i}>
                          {columns.map((c) => (
                            <td key={c[0]}>
                              {c[0] === 'status' ? <Badge value={row.status} /> : c[0] === 'percentage' ? `${row.percentage}%` : cell(row, c)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
    </>
  );
}
