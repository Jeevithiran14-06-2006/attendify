import { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, CreditCard, Fingerprint, Upload } from 'lucide-react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { enrollWebAuthnFingerprint, extractFaceDescriptor, isWebAuthnAvailable } from '../utils/biometricClient';
import { Badge, Field, Modal } from './ui';

const ID_TYPES = ['Employee Badge', 'Aadhaar', 'Passport', 'Driving License', 'PAN'];

export default function BiometricEnrollModal({ employee, onClose, onSaved }) {
  const toast = useToast();
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const [form, setForm] = useState({
    id_proof_type: employee.id_proof_type || 'Employee Badge',
    id_proof_number: employee.id_proof_number || `ID-${employee.employee_code}`,
    badge_uid: employee.badge_uid || `RFID-${String(employee.id || employee.employee_id).padStart(4, '0')}`,
    fingerprint_token: employee.employee_code || '',
  });
  const [webauthnId, setWebauthnId] = useState(employee.webauthn_credential_id || '');
  const [faceDescriptor, setFaceDescriptor] = useState(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [busy, setBusy] = useState(false);

  const empId = employee.employee_id || employee.id;

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => () => stopCamera(), []);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 480, height: 360 } });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      }, 40);
    } catch {
      toast.error('Camera unavailable or permission denied. You can upload a face photo instead.');
    }
  };

  const captureFromCamera = () => {
    if (!videoRef.current) return;
    const vec = extractFaceDescriptor(videoRef.current);
    setFaceDescriptor(vec);
    stopCamera();
    toast.success('Face signature captured (256-dim vector)');
  };

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      setFaceDescriptor(extractFaceDescriptor(img));
      URL.revokeObjectURL(url);
      toast.success('Face signature extracted from photo');
    };
    img.src = url;
  };

  const enrollWebAuthn = async () => {
    try {
      const credId = await enrollWebAuthnFingerprint({
        id: empId,
        employee_code: employee.employee_code,
        email: employee.email,
        full_name: employee.full_name,
      });
      setWebauthnId(credId);
      toast.success('Hardware WebAuthn / Fingerprint credential captured');
    } catch (err) {
      toast.error(err.message || 'WebAuthn enrollment canceled');
    }
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        id_proof_type: form.id_proof_type,
        id_proof_number: form.id_proof_number,
        badge_uid: form.badge_uid,
        fingerprint_token: form.fingerprint_token,
      };
      if (webauthnId) payload.webauthn_credential_id = webauthnId;
      if (faceDescriptor) payload.face_descriptor = faceDescriptor;

      await api.put(`/biometric/enrollments/${empId}`, payload);
      toast.success(`Biometric credentials saved for ${employee.full_name}`);
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`Enroll Biometrics · ${employee.full_name}`} onClose={onClose} wide>
      <form onSubmit={save} className="space-y-5">
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-blue-50/70 p-3 text-xs text-slate-600">
          <span className="font-semibold text-navy-900">{employee.employee_code}</span>
          <Badge value={employee.has_id_proof ? 'present' : 'inactive'}>ID Proof: {employee.has_id_proof ? 'Enrolled' : 'Pending'}</Badge>
          <Badge value={employee.has_fingerprint || webauthnId ? 'present' : 'inactive'}>Fingerprint: {employee.has_fingerprint || webauthnId ? 'Enrolled' : 'Pending'}</Badge>
          <Badge value={employee.has_face || faceDescriptor ? 'present' : 'inactive'}>Face: {faceDescriptor ? 'Captured (unsaved)' : employee.has_face ? 'Enrolled' : 'Pending'}</Badge>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="ID Proof Type">
            <select className="input" value={form.id_proof_type} onChange={(e) => setForm({ ...form, id_proof_type: e.target.value })}>
              {ID_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
          <Field label="ID Proof Number">
            <input className="input" value={form.id_proof_number} onChange={(e) => setForm({ ...form, id_proof_number: e.target.value })} placeholder="e.g. ID-EMP0001-0017" />
          </Field>
          <Field label="RFID / Badge UID">
            <input className="input" value={form.badge_uid} onChange={(e) => setForm({ ...form, badge_uid: e.target.value })} placeholder="e.g. RFID-0001" />
          </Field>
        </div>

        <div className="rounded-2xl border border-slate-200 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold text-slate-800">
              <Fingerprint className="h-4 w-4 text-blue-600" /> Fingerprint / Hardware Sensor
            </div>
            {isWebAuthnAvailable() && (
              <button type="button" className="btn-secondary !py-1.5 text-xs" onClick={enrollWebAuthn}>
                <Fingerprint className="h-3.5 w-3.5" /> Capture Windows Hello / USB Sensor
              </button>
            )}
          </div>
          <Field label="Hardware Sensor Template Token (for ZKTeco / Simulator)">
            <input className="input font-mono text-xs" value={form.fingerprint_token} onChange={(e) => setForm({ ...form, fingerprint_token: e.target.value })} placeholder="e.g. EMP0001" />
          </Field>
          {webauthnId && <p className="mt-2 flex items-center gap-1.5 text-xs text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" /> WebAuthn sensor credential linked</p>}
        </div>

        <div className="rounded-2xl border border-slate-200 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold text-slate-800">
              <Camera className="h-4 w-4 text-blue-600" /> Face Recognition Enrollment
            </div>
            <div className="flex flex-wrap gap-2">
              {!cameraActive ? (
                <button type="button" className="btn-secondary !py-1.5 text-xs" onClick={startCamera}>
                  <Camera className="h-3.5 w-3.5" /> Open Webcam
                </button>
              ) : (
                <button type="button" className="btn-primary !py-1.5 text-xs" onClick={captureFromCamera}>
                  Capture Face Frame
                </button>
              )}
              <label className="btn-secondary cursor-pointer !py-1.5 text-xs">
                <Upload className="h-3.5 w-3.5" /> Upload Photo
                <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
              </label>
            </div>
          </div>
          {cameraActive && (
            <div className="relative overflow-hidden rounded-xl bg-slate-900">
              <video ref={videoRef} autoPlay playsInline muted className="mx-auto max-h-56 w-full object-cover" />
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="h-36 w-36 rounded-full border-2 border-dashed border-blue-400/90" />
              </div>
            </div>
          )}
          {faceDescriptor && (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" /> 256-dimensional facial geometry signature ready to save.
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={busy}>
            <CreditCard className="h-4 w-4" /> {busy ? 'Saving…' : 'Save Biometric Profile'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
