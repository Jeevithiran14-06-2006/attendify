import { useSearchParams } from 'react-router-dom';
import AttendanceRegister from '../components/AttendanceRegister';
import AttendanceHistory from '../components/AttendanceHistory';
import LeaveRequests from '../components/LeaveRequests';
import { PageHeader, Tabs } from '../components/ui';

const TABS = [['register', 'Daily register'], ['history', 'History'], ['leave', 'Leave requests']];

export default function Attendance() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'register';
  return (
    <>
      <PageHeader title="Attendance register" subtitle="Mark, review and correct attendance" />
      <Tabs tabs={TABS} active={tab} onChange={(key) => setParams({ tab: key })} />
      {tab === 'register' && <AttendanceRegister />}
      {tab === 'history' && <AttendanceHistory initialEmployee={params.get('employee') || ''} />}
      {tab === 'leave' && <LeaveRequests />}
    </>
  );
}
