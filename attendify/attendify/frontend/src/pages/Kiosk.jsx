import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Fingerprint } from 'lucide-react';
import useFetch from '../hooks/useFetch';
import BiometricScanner from '../components/BiometricScanner';
import { ErrorState, Spinner } from '../components/ui';

export default function Kiosk() {
  const [clock, setClock] = useState(() => new Date());
  const { data, loading, error, reload } = useFetch('/biometric/overview');

  useEffect(() => {
    const id = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !data) return <Spinner label="Starting biometric kiosk" />;

  return (
    <div className="min-h-screen bg-[#f5f8fd] p-4 sm:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-navy-900 to-navy-800 px-6 py-4 text-white shadow-lg">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-blue-500 p-2"><Fingerprint className="h-6 w-6 text-white" /></div>
            <div>
              <h1 className="text-lg font-bold">Attendify Smart Biometric Kiosk</h1>
              <p className="text-xs text-blue-200">Touchless Face Recognition · Fingerprint Sensor · ID Proof Verification</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="font-mono text-xl font-bold">{clock.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</p>
              <p className="text-xs text-blue-200">{clock.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })}</p>
            </div>
            <Link to="/biometrics" className="btn-secondary !border-white/20 !bg-white/10 !text-white hover:!bg-white/20">
              <ArrowLeft className="h-4 w-4" /> Admin Hub
            </Link>
          </div>
        </header>

        <BiometricScanner devices={data.devices} enrollments={data.enrollments} onVerified={reload} />
      </div>
    </div>
  );
}
