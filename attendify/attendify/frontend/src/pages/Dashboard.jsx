import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlarmClock, BarChart3, CalendarCheck, CalendarOff, Percent, UserCheck, UserPlus, UserX, Users } from 'lucide-react';
import useFetch from '../hooks/useFetch';
import { Badge, EmptyState, ErrorState, PageHeader, Spinner, StatCard } from '../components/ui';
import { formatDate } from '../services/format';

const COLORS = ['#1f4fe0', '#0ea5e9', '#8b5cf6', '#f59e0b', '#10b981', '#ef4444', '#64748b'];

const Chart = ({ title, children }) => (
  <div className="card">
    <h2 className="mb-4 font-semibold text-slate-900">{title}</h2>
    <div className="h-64"><ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer></div>
  </div>
);

export default function Dashboard() {
  const { data, loading, error, reload } = useFetch('/reports/dashboard');
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  const { stats, weekly, monthly, departments, recent } = data;
  const weekData = weekly.map((d) => ({ ...d, label: formatDate(d.date, { weekday: 'short', day: 'numeric' }) }));
  const monthData = monthly.map((m) => ({ ...m, label: formatDate(`${m.month}-01`, { month: 'short', year: '2-digit' }) }));
  const staffed = departments.filter((d) => d.employees > 0);

  return (
    <>
      <PageHeader title="Dashboard" subtitle={`Overview for ${formatDate(data.date)}`}>
        <Link to="/attendance" className="btn-primary"><CalendarCheck className="h-4 w-4" /> Mark attendance</Link>
        <Link to="/employees?new=1" className="btn-secondary"><UserPlus className="h-4 w-4" /> Add employee</Link>
        <Link to="/reports" className="btn-secondary"><BarChart3 className="h-4 w-4" /> Reports</Link>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Total Employees" value={stats.total_employees} icon={Users} hint="Active" />
        <StatCard label="Present Today" value={stats.present} icon={UserCheck} tone="bg-emerald-50 text-emerald-600" hint="Includes late arrivals" />
        <StatCard label="Absent Today" value={stats.absent} icon={UserX} tone="bg-red-50 text-red-600" />
        <StatCard label="Late Arrivals" value={stats.late} icon={AlarmClock} tone="bg-orange-50 text-orange-600" />
        <StatCard label="On Leave" value={stats.leave} icon={CalendarOff} tone="bg-violet-50 text-violet-600" />
        <StatCard label="Overall Attendance" value={`${stats.overall_percentage}%`} icon={Percent} hint="All recorded days, leave excluded" />
      </div>

      <div className="card mt-4">
        <div className="flex flex-wrap justify-between gap-2">
          <h2 className="font-semibold text-slate-900">Today's summary</h2>
          <span className="text-sm text-slate-500">{stats.today_percentage}% attendance among marked employees</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge value="present">Present: {stats.present}</Badge>
          <Badge value="half_day">Half Day: {stats.half_day}</Badge>
          <Badge value="absent">Absent: {stats.absent}</Badge>
          <Badge value="leave">Leave: {stats.leave}</Badge>
          <Badge value="late">Late: {stats.late}</Badge>
          <Badge value="inactive">Not marked: {stats.not_marked}</Badge>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Chart title="Weekly attendance (last 7 days)">
          <LineChart data={weekData}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e6edfb" />
            <XAxis dataKey="label" fontSize={12} /><YAxis allowDecimals={false} fontSize={12} width={30} />
            <Tooltip /><Legend />
            <Line type="monotone" dataKey="present" name="Present" stroke="#1f4fe0" strokeWidth={3} />
            <Line type="monotone" dataKey="absent" name="Absent" stroke="#ef4444" strokeWidth={2} />
          </LineChart>
        </Chart>
        <Chart title="Monthly attendance (last 6 months)">
          <BarChart data={monthData}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e6edfb" />
            <XAxis dataKey="label" fontSize={12} /><YAxis fontSize={12} width={30} />
            <Tooltip /><Legend />
            <Bar dataKey="present" name="Present" fill="#1f4fe0" radius={[4, 4, 0, 0]} />
            <Bar dataKey="half_day" name="Half Day" fill="#f59e0b" radius={[4, 4, 0, 0]} />
            <Bar dataKey="absent" name="Absent" fill="#ef4444" radius={[4, 4, 0, 0]} />
          </BarChart>
        </Chart>
        {staffed.length ? (
          <Chart title="Employees by department">
            <PieChart>
              <Pie data={staffed} dataKey="employees" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2}>
                {staffed.map((d, i) => <Cell key={d.name} fill={COLORS[i % COLORS.length]} />)}
              </Pie>
              <Tooltip /><Legend />
            </PieChart>
          </Chart>
        ) : <div className="card"><EmptyState title="No employees yet" /></div>}
        <div className="card">
          <h2 className="mb-3 font-semibold text-slate-900">Recent attendance activity</h2>
          {!recent.length && <EmptyState title="No activity yet" hint="Saved attendance appears here." />}
          <ul className="divide-y divide-slate-100">
            {recent.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <div>
                  <p className="font-medium text-slate-800">{r.full_name}</p>
                  <p className="text-xs text-slate-500">{r.department_name} · {formatDate(r.attendance_date)}</p>
                </div>
                <div className="flex gap-1">{Boolean(r.is_late) && <Badge value="late" />}<Badge value={r.status} /></div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}
