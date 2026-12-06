import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Fingerprint, Flame, Pencil, ShieldCheck } from 'lucide-react';
import useFetch from '../hooks/useFetch';
import EmployeeForm from '../components/EmployeeForm';
import BiometricEnrollModal from '../components/BiometricEnrollModal';
import { Badge, EmptyState, ErrorState, PageHeader, Spinner, StatCard } from '../components/ui';
import { formatDate, formatTime } from '../services/format';

export default function EmployeeProfile() {
  const { id } = useParams();
  const [editing, setEditing] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const { data, loading, error, reload } = useFetch(`/employees/${id}`);
  const bio = useFetch(`/biometric/employee/${id}`);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !data) return <Spinner />;
  const e = data.data;
  const bioData = bio.data?.data;

  const details = [
    ['Employee ID', e.employee_code], ['Email', e.email], ['Phone', e.phone], ['Department', e.department_name],
    ['Joining date', formatDate(e.joining_date)], ['Shift', `${e.shift_name} (${formatTime(e.start_time)}–${formatTime(e.end_time)})`],
  ];

  const refreshAll = () => {
    reload();
    bio.reload();
  };

  return (
    <>
      <PageHeader title={e.full_name} subtitle={e.designation}>
        <Link to="/employees" className="btn-secondary"><ArrowLeft className="h-4 w-4" /> Back</Link>
        <Link to={`/attendance?tab=history&employee=${e.id}`} className="btn-secondary"><CalendarDays className="h-4 w-4" /> Full history</Link>
        <button className="btn-secondary" onClick={() => setEnrolling(true)}><Fingerprint className="h-4 w-4" /> Biometrics</button>
        <button className="btn-primary" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" /> Edit</button>
      </PageHeader>

      <div className="card grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {details.map(([label, value]) => (
          <div key={label}><p className="text-xs uppercase text-slate-400">{label}</p><p className="break-words font-medium text-slate-800">{value}</p></div>
        ))}
        <div><p className="text-xs uppercase text-slate-400">Status</p><Badge value={e.status} /></div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <StatCard label="Attendance" value={`${e.summary.percentage}%`} />
        <StatCard label="Present" value={e.summary.present} />
        <StatCard label="Absent" value={e.summary.absent} />
        <StatCard label="Late" value={e.summary.late} />
        <StatCard label="Half Day" value={e.summary.half_day} />
        <StatCard label="Leave" value={e.summary.leave} />
      </div>

      {bioData && (
        <div className="card mt-4 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="flex items-center gap-2 font-semibold text-navy-900">
              <ShieldCheck className="h-5 w-5 text-blue-600" /> Biometric Credentials & Reliability
            </h2>
            <div className="flex flex-wrap gap-2">
              <Badge value={bioData.enrollment?.has_id_proof ? 'present' : 'inactive'}>
                ID Proof: {bioData.enrollment?.badge_uid || bioData.enrollment?.id_proof_number || 'Not enrolled'}
              </Badge>
              <Badge value={bioData.enrollment?.has_fingerprint ? 'present' : 'inactive'}>
                Fingerprint: {bioData.enrollment?.has_fingerprint ? 'Enrolled' : 'Pending'}
              </Badge>
              <Badge value={bioData.enrollment?.has_face ? 'present' : 'inactive'}>
                Face: {bioData.enrollment?.has_face ? 'Enrolled' : 'Pending'}
              </Badge>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <div className="text-right">
              <p className="text-xs uppercase text-slate-400">On-Time Streak</p>
              <p className="flex items-center justify-end gap-1 font-bold text-amber-600">
                <Flame className="h-4 w-4" /> {bioData.reliability.streak} day{bioData.reliability.streak === 1 ? '' : 's'}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs uppercase text-slate-400">Reliability Score</p>
              <p className="font-bold text-navy-900">{bioData.reliability.reliability_score} / 100</p>
            </div>
          </div>
        </div>
      )}

      <div className="card mt-4 !p-0">
        <h2 className="p-4 font-semibold text-slate-900">Latest attendance</h2>
        {!e.recent.length ? <EmptyState title="No attendance recorded" /> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Date</th><th>Status</th><th>Check in</th><th>Check out</th></tr></thead>
              <tbody>
                {e.recent.map((r) => (
                  <tr key={r.id}>
                    <td>{formatDate(r.attendance_date)}</td>
                    <td><Badge value={r.status} /> {Boolean(r.is_late) && <Badge value="late" />}</td>
                    <td>{formatTime(r.check_in)}</td>
                    <td>{formatTime(r.check_out)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && <EmployeeForm employee={e} onClose={() => setEditing(false)} onSaved={refreshAll} />}
      {enrolling && (
        <BiometricEnrollModal
          employee={{ ...e, ...(bioData?.enrollment || {}) }}
          onClose={() => setEnrolling(false)}
          onSaved={refreshAll}
        />
      )}
    </>
  );
}
