import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Fingerprint, Flame, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Field } from '../components/ui';

export default function Login() {
  const { user, firebaseEnabled, login, register, loginWithGoogle, resetPassword } = useAuth();
  const [mode, setMode] = useState('login'); // login | register
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const destination = useLocation().state?.from?.pathname || '/';

  if (user) return <Navigate to={destination} replace />;

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (mode === 'register') await register(form);
      else await login(form);
      navigate(destination, { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await loginWithGoogle();
      navigate(destination, { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const handleReset = async () => {
    if (!form.email) return setError('Enter your email above to receive a Firebase password reset link.');
    setError('');
    setNotice('');
    try {
      await resetPassword(form.email);
      setNotice(`Password reset email sent to ${form.email}`);
    } catch (err) {
      setError(err.message);
    }
  };

  const bind = (name) => ({ value: form[name], onChange: (e) => setForm({ ...form, [name]: e.target.value }), required: true });

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-gradient-to-br from-navy-900 via-blue-800 to-blue-500 p-12 text-white lg:flex">
        <div className="flex items-center gap-3 text-xl font-bold"><Fingerprint className="text-blue-200" /> Attendify</div>
        <div>
          <h1 className="text-5xl font-bold leading-tight tracking-tight">Smart attendance for modern teams.</h1>
          <p className="mt-5 max-w-md text-lg text-blue-100">Employees, biometric hardware, shifts, daily registers and analytics in one place.</p>
        </div>
        <p className="text-sm text-blue-200">Employee Attendance Management System</p>
      </section>

      <section className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="card w-full max-w-md space-y-5 !rounded-3xl !p-9">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">
                {mode === 'register' ? 'Create admin account' : 'Admin sign in'}
              </h2>
              <p className="text-sm text-slate-500">
                {firebaseEnabled ? 'Secured by Firebase Authentication' : 'Use your administrator email and password.'}
              </p>
            </div>
            {firebaseEnabled && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                <Flame className="h-3.5 w-3.5" /> Firebase
              </span>
            )}
          </div>

          {error && <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}
          {notice && <div role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</div>}

          {mode === 'register' && (
            <Field label="Full Name"><input className="input" placeholder="Admin Name" {...bind('name')} /></Field>
          )}
          <Field label="Email"><input type="email" className="input" autoComplete="username" {...bind('email')} /></Field>
          <Field label="Password">
            <div className="relative">
              <input type={showPassword ? 'text' : 'password'} className="input pr-10" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} {...bind('password')} />
              <button type="button" className="absolute right-3 top-2.5 text-slate-400" onClick={() => setShowPassword(!showPassword)} aria-label="Show or hide password">
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </Field>

          {firebaseEnabled && mode === 'login' && (
            <div className="flex justify-end">
              <button type="button" onClick={handleReset} className="text-xs font-semibold text-blue-600 hover:underline">
                Forgot password?
              </button>
            </div>
          )}

          <button className="btn-primary w-full" disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === 'register' ? 'Create account with Firebase' : 'Sign in'}
          </button>

          {firebaseEnabled && (
            <>
              <div className="relative flex items-center justify-center text-xs uppercase text-slate-400">
                <span className="h-px w-full bg-slate-200" />
                <span className="bg-white px-2">or</span>
                <span className="h-px w-full bg-slate-200" />
              </div>
              <button type="button" onClick={handleGoogle} disabled={busy} className="btn-secondary w-full">
                Continue with Google
              </button>
              <p className="text-center text-xs text-slate-500">
                {mode === 'login' ? (
                  <>New admin? <button type="button" onClick={() => { setMode('register'); setError(''); }} className="font-semibold text-blue-600 hover:underline">Create Firebase account</button></>
                ) : (
                  <>Already have an account? <button type="button" onClick={() => { setMode('login'); setError(''); }} className="font-semibold text-blue-600 hover:underline">Sign in</button></>
                )}
              </p>
            </>
          )}
        </form>
      </section>
    </div>
  );
}
