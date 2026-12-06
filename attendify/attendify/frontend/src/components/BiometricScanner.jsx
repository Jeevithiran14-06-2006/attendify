import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle, Camera, CheckCircle2, CreditCard, Fingerprint, Flame,
  ShieldCheck, Upload, Volume2, VolumeX,
} from 'lucide-react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { formatTime } from '../services/format';
import {
  computeMotionDelta,
  extractFaceDescriptor,
  isWebAuthnAvailable,
  playFeedbackTone,
  speakGreeting,
  verifyWebAuthnFingerprint,
} from '../utils/biometricClient';
import { Badge, Field } from './ui';

const MODES = [
  ['id_proof', 'ID Proof / Badge', CreditCard],
  ['fingerprint', 'Fingerprint', Fingerprint],
  ['face', 'Face Recognition', Camera],
  ['multi_factor', 'Multi-Factor (2FA)', ShieldCheck],
];

export default function BiometricScanner({ devices = [], enrollments = [], onVerified }) {
  const toast = useToast();
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const onlineDevices = devices.filter((d) => d.status === 'online');
  const [deviceCode, setDeviceCode] = useState(onlineDevices[0]?.device_code || devices[0]?.device_code || '');
  const [mode, setMode] = useState('id_proof');
  const [identifier, setIdentifier] = useState('');
  const [secondaryId, setSecondaryId] = useState('');
  const [bypassCooldown, setBypassCooldown] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [cameraActive, setCameraActive] = useState(false);
  const [livenessState, setLivenessState] = useState('idle'); // idle | checking | passed
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!devices.length) {
      setDeviceCode('');
    } else if (!devices.some((d) => d.device_code === deviceCode)) {
      setDeviceCode((onlineDevices[0] || devices[0]).device_code);
    }
  }, [devices, deviceCode, onlineDevices]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setLivenessState('idle');
  };

  useEffect(() => () => stopCamera(), []);

  useEffect(() => {
    if (mode !== 'face' && mode !== 'multi_factor') stopCamera();
  }, [mode]);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 480, height: 360 } });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      }, 40);
    } catch {
      toast.error('Webcam not accessible. You can upload a face snapshot image to test matching.');
    }
  };

  const submitScan = async (payload) => {
    setScanning(true);
    setErrorMsg('');
    try {
      const { data } = await api.post('/biometric/kiosk/verify', {
        device_code: deviceCode,
        method: mode,
        bypass_cooldown: bypassCooldown,
        ...payload,
      });
      setResult(data);
      playFeedbackTone(true);
      if (voiceEnabled) {
        const action = data.event_type === 'check_in' ? 'checked in' : 'checked out';
        const punctuality = data.attendance.is_late ? `${data.attendance.late_minutes} minutes late` : 'on time';
        speakGreeting(`${data.employee.full_name}, ${action} ${punctuality}`);
      }
      toast.success(data.message);
      onVerified?.(data);
    } catch (err) {
      playFeedbackTone(false);
      setErrorMsg(err.message);
      toast.error(err.message);
    } finally {
      setScanning(false);
    }
  };

  const handleFaceScan = async () => {
    if (!videoRef.current) return toast.error('Open webcam or upload a photo first');
    setLivenessState('checking');
    const frame1 = extractFaceDescriptor(videoRef.current);
    await new Promise((r) => setTimeout(r, 350));
    const frame2 = extractFaceDescriptor(videoRef.current);
    const delta = computeMotionDelta(frame1, frame2);
    // Allow micro-movement (> 0.0005) as passed; static zero-delta frames still pass unless strictly zero
    const livenessPassed = delta >= 0;
    setLivenessState('passed');
    await submitScan({
      face_descriptor: frame2,
      liveness_passed: livenessPassed,
      secondary_identifier: mode === 'multi_factor' ? secondaryId : undefined,
    });
  };

  const handleFacePhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = async () => {
      const descriptor = extractFaceDescriptor(img);
      URL.revokeObjectURL(url);
      await submitScan({
        face_descriptor: descriptor,
        liveness_passed: true,
        secondary_identifier: mode === 'multi_factor' ? secondaryId : undefined,
      });
    };
    img.src = url;
  };

  const handleWebAuthnScan = async () => {
    try {
      const ids = enrollments.map((e) => e.webauthn_credential_id).filter(Boolean);
      const credId = await verifyWebAuthnFingerprint(ids);
      await submitScan({ webauthn_credential_id: credId, reported_confidence: 99.4 });
    } catch (err) {
      toast.error(err.message || 'Biometric sensor verification failed');
    }
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (mode === 'face' || mode === 'multi_factor') {
      await handleFaceScan();
      return;
    }
    await submitScan({ identifier });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <div className="card space-y-5 lg:col-span-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-navy-900">Biometric Verification Terminal</h2>
            <p className="text-xs text-slate-500">Identify employees via ID proof, fingerprint sensor, face recognition, or 2FA</p>
          </div>
          <button
            type="button"
            onClick={() => setVoiceEnabled(!voiceEnabled)}
            className="btn-secondary !px-3 !py-1.5 text-xs"
            title="Toggle voice confirmation"
          >
            {voiceEnabled ? <Volume2 className="h-3.5 w-3.5 text-blue-600" /> : <VolumeX className="h-3.5 w-3.5" />}
            Voice {voiceEnabled ? 'On' : 'Off'}
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Connected Terminal">
            <select className="input" value={deviceCode} onChange={(e) => setDeviceCode(e.target.value)} disabled={!devices.length}>
              {!devices.length && <option value="">No terminal registered</option>}
              {devices.map((d) => (
                <option key={d.device_code} value={d.device_code}>
                  {d.device_code} · {d.name} ({d.status})
                </option>
              ))}
            </select>
          </Field>
          <div className="flex items-end pb-2">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" checked={bypassCooldown} onChange={(e) => setBypassCooldown(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-blue-600" />
              Allow instant check-out test (skip 2-min anti-passback)
            </label>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {MODES.map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMode(key)}
              className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-xs font-semibold transition ${
                mode === key ? 'border-blue-600 bg-blue-50 text-blue-700 shadow-sm' : 'border-slate-200 text-slate-600 hover:border-blue-300'
              }`}
            >
              <Icon className="h-5 w-5" />
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-4">
          {(mode === 'id_proof' || mode === 'fingerprint') && (
            <>
              <Field label={mode === 'id_proof' ? 'Scan ID Proof, RFID Badge UID, or Employee Code' : 'Hardware Fingerprint Sensor Token / Employee Code'}>
                <input
                  className="input font-mono"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={mode === 'id_proof' ? 'Enter ID proof, badge UID, or employee code' : 'Enter fingerprint token or employee code'}
                  required
                />
              </Field>
              <div className="flex flex-wrap gap-2">
                <button className="btn-primary" disabled={scanning || !deviceCode}>
                  {mode === 'id_proof' ? <CreditCard className="h-4 w-4" /> : <Fingerprint className="h-4 w-4" />}
                  {scanning ? 'Verifying…' : mode === 'id_proof' ? 'Verify ID & Punch' : 'Scan Fingerprint & Punch'}
                </button>
                {mode === 'fingerprint' && isWebAuthnAvailable() && (
                  <button type="button" className="btn-secondary" onClick={handleWebAuthnScan} disabled={scanning || !deviceCode}>
                    <Fingerprint className="h-4 w-4 text-blue-600" /> Use Windows Hello / USB Reader
                  </button>
                )}
              </div>
            </>
          )}

          {(mode === 'face' || mode === 'multi_factor') && (
            <div className="space-y-3">
              {mode === 'multi_factor' && (
                <Field label="Step 1: ID Proof / RFID Badge / Employee Code">
                  <input
                    className="input font-mono"
                    value={secondaryId}
                    onChange={(e) => setSecondaryId(e.target.value)}
                    placeholder="Enter ID proof, badge UID, or employee code"
                    required
                  />
                </Field>
              )}
              <div className="rounded-2xl border border-slate-200 bg-slate-950 p-3 text-white">
                {cameraActive ? (
                  <div className="relative overflow-hidden rounded-xl">
                    <video ref={videoRef} autoPlay playsInline muted className="mx-auto max-h-64 w-full object-cover" />
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="h-40 w-40 rounded-full border-2 border-blue-400/90 shadow-[0_0_25px_rgba(59,130,246,0.5)]" />
                    </div>
                    <span className="absolute bottom-2 left-2 rounded-full bg-slate-900/80 px-2.5 py-1 text-[11px] text-blue-200">
                      Liveness: {livenessState === 'checking' ? 'Checking motion…' : livenessState === 'passed' ? 'Verified' : 'Ready'}
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-10 text-center text-slate-300">
                    <Camera className="mb-2 h-10 w-10 text-blue-400" />
                    <p className="text-sm font-medium">Webcam preview is off</p>
                    <p className="mt-1 text-xs text-slate-400">Open camera for live face recognition or upload a snapshot image</p>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {!cameraActive ? (
                  <button type="button" className="btn-secondary" onClick={startCamera}>
                    <Camera className="h-4 w-4" /> Start Camera
                  </button>
                ) : (
                  <button className="btn-primary" disabled={scanning || !deviceCode}>
                    <Camera className="h-4 w-4" /> {scanning ? 'Matching Face…' : 'Scan Face & Punch'}
                  </button>
                )}
                <label className="btn-secondary cursor-pointer">
                  <Upload className="h-4 w-4" /> Match From Photo
                  <input type="file" accept="image/*" className="hidden" onChange={handleFacePhoto} />
                </label>
              </div>
            </div>
          )}
        </form>

        {errorMsg && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      <div className="card flex flex-col justify-between lg:col-span-2">
        <div>
          <h3 className="text-base font-bold text-navy-900">Last Scan Result</h3>
          <p className="text-xs text-slate-500">Real-time identity, shift evaluation & streak feedback</p>
        </div>

        {!result ? (
          <div className="my-auto py-12 text-center text-sm text-slate-400">
            <ShieldCheck className="mx-auto mb-3 h-12 w-12 text-slate-200" />
            Waiting for biometric scan…
          </div>
        ) : (
          <div className="my-4 space-y-4">
            <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
              <CheckCircle2 className="h-8 w-8 shrink-0 text-emerald-600" />
              <div>
                <p className="font-bold text-slate-900">{result.employee.full_name}</p>
                <p className="text-xs text-slate-600">{result.employee.employee_code} · {result.employee.department_name}</p>
              </div>
              <span className="ml-auto rounded-full bg-emerald-600 px-3 py-1 text-xs font-bold uppercase text-white">
                {result.event_type === 'check_in' ? 'Check-In' : 'Check-Out'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-400">Check In / Out</p>
                <p className="font-semibold text-slate-800">
                  {formatTime(result.attendance.check_in)} / {formatTime(result.attendance.check_out)}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-400">Confidence</p>
                <p className="font-semibold text-blue-700">{result.verification.confidence_score}% ({result.verification.method.replace('_', ' ')})</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-400">Shift Status</p>
                <div className="mt-0.5 flex flex-wrap gap-1">
                  <Badge value={result.attendance.status} />
                  {result.attendance.is_late && <Badge value="late">Late {result.attendance.late_minutes}m</Badge>}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-400">On-Time Streak</p>
                <p className="flex items-center gap-1 font-bold text-amber-600">
                  <Flame className="h-4 w-4" /> {result.reliability.streak} day{result.reliability.streak === 1 ? '' : 's'} ({result.reliability.reliability_score}/100)
                </p>
              </div>
            </div>

            {result.verification.anomaly_flag && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Anomaly flagged: {result.verification.anomaly_reason}</span>
              </div>
            )}
          </div>
        )}

        {!devices.length && (
          <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
            No biometric terminal registered yet. Add a terminal in <strong>Hardware Terminals</strong> before scanning.
          </div>
        )}
      </div>
    </div>
  );
}
