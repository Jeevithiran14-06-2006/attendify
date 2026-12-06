import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity, AlertTriangle, Award, Camera, CheckCircle2, Copy, Cpu,
  Fingerprint, Flame, Maximize2, Plus, Radio, Search, ShieldAlert, Trash2, Wifi,
} from 'lucide-react';
import useFetch from '../hooks/useFetch';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import BiometricScanner from '../components/BiometricScanner';
import BiometricEnrollModal from '../components/BiometricEnrollModal';
import {
  Badge, ConfirmDialog, EmptyState, ErrorState, Field, Modal, PageHeader, Spinner, StatCard, Tabs,
} from '../components/ui';

const TABS = [
  ['kiosk', 'Live Kiosk & Simulator'],
  ['devices', 'Hardware Terminals'],
  ['enrollments', 'Biometric Enrollments'],
  ['logs', 'Live Feed & Anomalies'],
  ['leaderboard', 'Reliability Leaderboard'],
];

const DEVICE_TYPES = [
  ['webauthn_kiosk', 'Browser / WebAuthn Face + Fingerprint Kiosk'],
  ['zkteco_push', 'ZKTeco / eSSL ADMS Push Terminal'],
  ['hikvision_isapi', 'Hikvision / MinMoe Face Terminal'],
  ['rest_webhook', 'Custom REST Hardware Bridge'],
];

function RegisterDeviceModal({ onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({
    device_code: '',
    name: '',
    location: '',
    device_type: 'zkteco_push',
    capabilities: 'face,fingerprint,id_proof',
  });
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/biometric/devices', form);
      toast.success('Hardware terminal registered');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Connect Biometric Hardware Terminal" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Device Code"><input className="input font-mono" required value={form.device_code} onChange={(e) => setForm({ ...form, device_code: e.target.value })} placeholder="e.g. BIO-FLOOR2-04" /></Field>
        <Field label="Terminal Name"><input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Floor 2 SpeedFace" /></Field>
        <Field label="Physical Location"><input className="input" required value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="e.g. Engineering Wing Entrance" /></Field>
        <Field label="Hardware Protocol">
          <select className="input" value={form.device_type} onChange={(e) => setForm({ ...form, device_type: e.target.value })}>
            {DEVICE_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="Capabilities"><input className="input" value={form.capabilities} onChange={(e) => setForm({ ...form, capabilities: e.target.value })} /></Field>
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Registering…' : 'Register Terminal'}</button>
      </form>
    </Modal>
  );
}

function WebhookGuideModal({ device, onClose }) {
  const toast = useToast();
  const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
  const samplePayload = JSON.stringify({
    device_code: device.device_code,
    method: 'fingerprint',
    identifier: 'EMP0001',
    reported_confidence: 99.1,
    liveness_passed: true,
  }, null, 2);

  const copy = (text, label) => {
    navigator.clipboard?.writeText(text);
    toast.success(`${label} copied`);
  };

  return (
    <Modal title={`Hardware Integration · ${device.device_code}`} onClose={onClose} wide>
      <div className="space-y-4 text-sm">
        <div className="rounded-xl bg-blue-50/70 p-3">
          <p className="text-xs font-semibold uppercase text-slate-500">Terminal API Key (x-device-key)</p>
          <div className="mt-1 flex items-center justify-between gap-2">
            <code className="break-all font-mono text-xs text-navy-900">{device.api_key}</code>
            <button type="button" className="btn-secondary !px-2.5 !py-1 text-xs" onClick={() => copy(device.api_key, 'API Key')}>
              <Copy className="h-3.5 w-3.5" /> Copy
            </button>
          </div>
        </div>

        <div>
          <p className="mb-1 text-xs font-semibold uppercase text-slate-500">Push Endpoint</p>
          <code className="block rounded-xl bg-slate-900 p-3 font-mono text-xs text-emerald-300">
            POST {baseUrl}/biometric/hardware/punch
          </code>
        </div>

        <div>
          <p className="mb-1 text-xs font-semibold uppercase text-slate-500">Sample Hardware JSON Body</p>
          <pre className="overflow-x-auto rounded-xl bg-slate-900 p-3 font-mono text-xs text-blue-100">{samplePayload}</pre>
        </div>
      </div>
    </Modal>
  );
}

export default function Biometrics() {
  const toast = useToast();
  const [tab, setTab] = useState('kiosk');
  const [search, setSearch] = useState('');
  const [addingDevice, setAddingDevice] = useState(false);
  const [guideDevice, setGuideDevice] = useState(null);
  const [deletingDevice, setDeletingDevice] = useState(null);
  const [enrolling, setEnrolling] = useState(null);
  const [simId, setSimId] = useState('');
  const [simBusy, setSimBusy] = useState(false);

  const { data, loading, error, reload } = useFetch('/biometric/overview');

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !data) return <Spinner label="Loading biometric hub" />;

  const { stats, devices, enrollments, logs, leaderboard } = data;
  const visibleEnrollments = enrollments.filter((e) =>
    `${e.full_name} ${e.employee_code} ${e.department_name}`.toLowerCase().includes(search.toLowerCase()));

  const toggleStatus = async (device, status) => {
    try {
      await api.patch(`/biometric/devices/${device.id}`, { status });
      toast.success(`${device.device_code} marked ${status}`);
      reload();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const deleteDevice = async () => {
    try {
      await api.delete(`/biometric/devices/${deletingDevice.id}`);
      toast.success('Terminal deleted');
      reload();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const simulateHardwareWebhook = async () => {
    const dev = devices.find((d) => d.status === 'online') || devices[0];
    if (!dev) return toast.error('Register a device first');
    setSimBusy(true);
    try {
      const { data: res } = await api.post(
        '/biometric/hardware/punch',
        {
          device_code: dev.device_code,
          method: 'fingerprint',
          identifier: simId,
          reported_confidence: 99.2,
          bypass_cooldown: true,
        },
        { headers: { 'x-device-key': dev.api_key } },
      );
      toast.success(`Hardware push (${dev.device_code}): ${res.message}`);
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSimBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Biometric Hardware & AI Hub" subtitle="Face recognition, fingerprint sensors, ID proof terminals & anomaly radar">
        <Link to="/kiosk" className="btn-secondary"><Maximize2 className="h-4 w-4" /> Launch Full-Screen Kiosk</Link>
        <button className="btn-primary" onClick={() => setAddingDevice(true)}><Plus className="h-4 w-4" /> Connect Terminal</button>
      </PageHeader>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Online Terminals" value={`${stats.online_devices}/${stats.total_devices}`} icon={Cpu} hint="Hardware & kiosks active" />
        <StatCard label="Enrolled Faces" value={stats.enrolled_face} icon={Camera} tone="bg-indigo-50 text-indigo-600" hint={`of ${stats.total_employees} employees`} />
        <StatCard label="Fingerprint / IDs" value={`${stats.enrolled_fingerprint} / ${stats.enrolled_id_proof}`} icon={Fingerprint} tone="bg-emerald-50 text-emerald-600" hint="Templates & badges active" />
        <StatCard label="Flagged Anomalies" value={stats.anomalies_count} icon={ShieldAlert} tone="bg-amber-50 text-amber-600" hint="Anti-passback & spoofs" />
      </div>

      <Tabs tabs={TABS} active={tab} onChange={setTab} />

      {tab === 'kiosk' && (
        <div className="space-y-4">
          <BiometricScanner devices={devices} enrollments={enrollments} onVerified={reload} />
          <div className="card flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold text-navy-900">
                <Radio className="h-4 w-4 text-blue-600" /> Hardware Terminal Push Simulator
              </h3>
              <p className="text-xs text-slate-500">Test real `POST /api/biometric/hardware/punch` webhook authentication using `x-device-key`</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input className="input !w-44 font-mono text-xs" value={simId} onChange={(e) => setSimId(e.target.value)} placeholder="Employee code" aria-label="Simulate employee code" />
              <button className="btn-secondary" onClick={simulateHardwareWebhook} disabled={simBusy || !simId.trim() || !devices.length}>
                <Wifi className="h-4 w-4 text-emerald-600" /> {simBusy ? 'Sending…' : 'Simulate Hardware Push'}
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'devices' && (
        <div className="card !p-0">
          {!devices.length ? <EmptyState title="No biometric terminals connected" /> : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Code</th><th>Terminal</th><th>Protocol</th><th>Capabilities</th><th>Punches Today</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {devices.map((d) => (
                    <tr key={d.id}>
                      <td className="font-mono text-xs font-semibold text-navy-900">{d.device_code}</td>
                      <td><p className="font-semibold text-slate-800">{d.name}</p><p className="text-xs text-slate-500">{d.location}</p></td>
                      <td className="font-mono text-xs">{d.device_type}</td>
                      <td><div className="flex flex-wrap gap-1">{d.capabilities.split(',').map((c) => <Badge key={c}>{c.trim()}</Badge>)}</div></td>
                      <td><span className="font-semibold text-slate-800">{d.punches_today}</span> <span className="text-xs text-slate-400">({d.total_punches} total)</span></td>
                      <td>
                        <select
                          className="input !w-32 !py-1 text-xs"
                          value={d.status}
                          onChange={(e) => toggleStatus(d, e.target.value)}
                          aria-label={`Status for ${d.device_code}`}
                        >
                          <option value="online">online</option>
                          <option value="offline">offline</option>
                          <option value="maintenance">maintenance</option>
                        </select>
                      </td>
                      <td className="whitespace-nowrap">
                        <button className="btn-secondary !px-2.5 !py-1 text-xs" onClick={() => setGuideDevice(d)}>API Key & Guide</button>
                        <button className="btn-icon ml-1 hover:!text-red-600" onClick={() => setDeletingDevice(d)} title="Delete terminal"><Trash2 className="h-4 w-4" /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'enrollments' && (
        <div className="card !p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="relative w-full max-w-sm">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input className="input pl-9" placeholder="Search employee, code or department" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </div>
          {!visibleEnrollments.length ? (
            <EmptyState title="No employees to enroll yet" hint="Add employees first, then enroll their ID proof, fingerprint, or face." />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Employee</th><th>Department</th><th>ID Proof / Badge</th><th>Fingerprint</th><th>Face</th><th>Action</th></tr></thead>
                <tbody>
                  {visibleEnrollments.map((e) => (
                    <tr key={e.employee_id}>
                      <td><p className="font-semibold text-slate-800">{e.full_name}</p><p className="font-mono text-xs text-slate-500">{e.employee_code}</p></td>
                      <td>{e.department_name}</td>
                      <td>
                        {e.has_id_proof ? (
                          <div>
                            <Badge value="present">{e.id_proof_type || 'ID'}</Badge>
                            <p className="mt-0.5 font-mono text-xs text-slate-500">{e.badge_uid || e.id_proof_number}</p>
                          </div>
                        ) : <Badge value="inactive">Not enrolled</Badge>}
                      </td>
                      <td>{e.has_fingerprint ? <Badge value="present">Enrolled</Badge> : <Badge value="inactive">Pending</Badge>}</td>
                      <td>{e.has_face ? <Badge value="present">Enrolled</Badge> : <Badge value="inactive">Pending</Badge>}</td>
                      <td>
                        <button className="btn-secondary !py-1.5 text-xs" onClick={() => setEnrolling(e)}>
                          Enroll / Update
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'logs' && (
        <div className="card !p-0">
          {!logs.length ? <EmptyState title="No biometric scan logs yet" hint="Run a verification in the Live Kiosk tab." /> : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Time</th><th>Employee</th><th>Terminal</th><th>Method</th><th>Event</th><th>Confidence</th><th>Security / Anomaly</th></tr></thead>
                <tbody>
                  {logs.map((l) => (
                    <tr key={l.id} className={l.anomaly_flag ? '!bg-amber-50/50' : ''}>
                      <td className="whitespace-nowrap text-xs text-slate-500">{String(l.scanned_at).replace('T', ' ').slice(0, 19)}</td>
                      <td>
                        {l.full_name ? (
                          <><p className="font-semibold text-slate-800">{l.full_name}</p><p className="font-mono text-xs text-slate-500">{l.employee_code}</p></>
                        ) : <span className="text-xs italic text-slate-400">Unidentified ({l.raw_identifier})</span>}
                      </td>
                      <td className="text-xs">{l.device_code || '—'}<span className="block text-slate-400">{l.device_location}</span></td>
                      <td><Badge>{l.verification_method.replace('_', ' ')}</Badge></td>
                      <td>
                        <Badge value={l.event_type === 'check_in' || l.event_type === 'check_out' ? 'present' : l.event_type === 'duplicate_blocked' ? 'pending' : 'absent'}>
                          {l.event_type.replace('_', ' ')}
                        </Badge>
                      </td>
                      <td className="font-mono text-xs">{Number(l.confidence_score).toFixed(1)}%</td>
                      <td className="text-xs">
                        {l.anomaly_flag ? (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                            <AlertTriangle className="h-3.5 w-3.5" /> {l.anomaly_reason}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Verified clean
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'leaderboard' && (
        <div className="card !p-0">
          <div className="flex items-center justify-between border-b border-blue-100 px-5 py-4">
            <div>
              <h3 className="flex items-center gap-2 font-bold text-navy-900">
                <Award className="h-5 w-5 text-amber-500" /> Attendance Consistency & Reliability Leaderboard
              </h3>
              <p className="text-xs text-slate-500">Weighted score combining 60-day attendance rate (65%) and on-time punctuality (35%)</p>
            </div>
            <Activity className="h-5 w-5 text-blue-600" />
          </div>
          {!leaderboard.length ? (
            <EmptyState title="No reliability scores yet" hint="Scores appear once you add employees and record attendance." />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Rank</th><th>Employee</th><th>Department</th><th>On-Time Streak</th><th>Punctuality</th><th>Attendance</th><th>Reliability Score</th></tr></thead>
                <tbody>
                  {leaderboard.map((row, idx) => (
                    <tr key={row.id}>
                      <td className="font-bold text-navy-900">#{idx + 1}</td>
                      <td>
                        <Link to={`/employees/${row.id}`} className="font-semibold text-blue-700 hover:underline">{row.full_name}</Link>
                        <span className="block font-mono text-xs text-slate-500">{row.employee_code}</span>
                      </td>
                      <td>{row.department_name}</td>
                      <td>
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-600">
                          <Flame className="h-4 w-4" /> {row.streak} day{row.streak === 1 ? '' : 's'}
                        </span>
                      </td>
                      <td>{row.punctuality_rate}%</td>
                      <td>{row.attendance_rate}%</td>
                      <td>
                        <Badge value={row.reliability_score >= 90 ? 'present' : row.reliability_score >= 75 ? 'pending' : 'absent'}>
                          {row.reliability_score} / 100
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {addingDevice && <RegisterDeviceModal onClose={() => setAddingDevice(false)} onSaved={reload} />}
      {guideDevice && <WebhookGuideModal device={guideDevice} onClose={() => setGuideDevice(null)} />}
      {enrolling && <BiometricEnrollModal employee={enrolling} onClose={() => setEnrolling(null)} onSaved={reload} />}
      {deletingDevice && (
        <ConfirmDialog
          title="Delete biometric terminal?"
          message={`Remove terminal ${deletingDevice.device_code} (${deletingDevice.name})? Existing attendance records are kept.`}
          onClose={() => setDeletingDevice(null)}
          onConfirm={deleteDevice}
        />
      )}
    </>
  );
}
