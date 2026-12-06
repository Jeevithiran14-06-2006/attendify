import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { BarChart3, CalendarCheck, Clock, Fingerprint, LayoutDashboard, LogOut, Menu, ScanFace, Settings, Users, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const LINKS = [
  ['/', 'Dashboard', LayoutDashboard],
  ['/employees', 'Employees', Users],
  ['/attendance', 'Attendance', CalendarCheck],
  ['/biometrics', 'Biometrics & Kiosk', ScanFace],
  ['/shifts', 'Shifts', Clock],
  ['/reports', 'Reports', BarChart3],
  ['/settings', 'Settings', Settings],
];

export default function DashboardLayout() {
  const [open, setOpen] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const signOut = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen lg:pl-64 print:pl-0">
      {open && <div className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden" onClick={() => setOpen(false)} />}

      <aside className={`no-print fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-gradient-to-b from-navy-900 to-navy-800 text-blue-100 transition-transform lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center gap-3 px-6 py-6">
          <div className="rounded-xl bg-gradient-to-br from-blue-400 to-blue-600 p-2 text-white shadow-lg"><Fingerprint className="h-5 w-5" /></div>
          <span className="text-lg font-bold text-white">Attendify</span>
          <button className="ml-auto lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>
        </div>
        <nav className="flex-1 space-y-1.5 overflow-y-auto px-4">
          {LINKS.map(([to, label, Icon]) => (
            <NavLink key={to} to={to} end={to === '/'} onClick={() => setOpen(false)}
              className={({ isActive }) => `flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition ${isActive ? 'bg-white text-blue-700 shadow-lg' : 'hover:bg-white/10 hover:text-white'}`}>
              <Icon className="h-5 w-5" /> {label}
            </NavLink>
          ))}
        </nav>
        <button onClick={signOut} className="m-4 flex items-center gap-3 rounded-xl border border-white/10 px-4 py-3 text-sm font-medium transition hover:bg-white/10 hover:text-white">
          <LogOut className="h-5 w-5" /> Log out
        </button>
      </aside>

      <header className="no-print sticky top-0 z-20 flex items-center gap-3 border-b border-blue-100 bg-white/80 px-4 py-3.5 backdrop-blur-md sm:px-8">
        <button className="btn-icon lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
        <span className="text-sm text-slate-500">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
        <NavLink to="/settings" className="ml-auto flex items-center gap-2 text-sm font-semibold text-slate-700">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 text-blue-700">{user.name[0].toUpperCase()}</span>
          <span className="hidden sm:inline">{user.name}</span>
        </NavLink>
      </header>

      <main className="mx-auto max-w-7xl p-4 sm:p-8 print:p-0">
        <Outlet />
      </main>
    </div>
  );
}
