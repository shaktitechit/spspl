import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Database,
  Flame,
  Globe,
  KeyRound,
  LogOut,
  Menu,
  Moon,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: Cpu, end: true },
  { to: '/services', label: 'Services & Docker', icon: Server },
  { to: '/databases', label: 'Databases & Backups', icon: Database },
  { to: '/traffic', label: 'Network & Traffic', icon: Globe },
  { to: '/firewall', label: 'Firewall', icon: Flame },
  { to: '/apm', label: 'API APM & Errors', icon: Activity },
  { to: '/security', label: 'Security & Bans', icon: ShieldAlert },
  { to: '/alerts', label: 'Alerts & Incidents', icon: Bell },
  { to: '/audit', label: 'Audit & Users', icon: ShieldCheck, adminOnly: true },
];

export default function Layout({ range, setRange }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [dark, setDark] = useState(true);
  const [sseConnected, setSseConnected] = useState(false);
  const [liveTick, setLiveTick] = useState(null);
  const dropdownRef = useRef(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // SSE Live Connection
  useEffect(() => {
    const es = new EventSource('/api/stream');
    es.onopen = () => setSseConnected(true);
    es.onmessage = (e) => {
      try {
        setLiveTick(JSON.parse(e.data));
        setSseConnected(true);
      } catch {
        // ignore
      }
    };
    es.onerror = () => setSseConnected(false);
    return () => es.close();
  }, []);

  const currentNav = NAV_ITEMS.find((n) => (n.end ? location.pathname === n.to : location.pathname.startsWith(n.to)));

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="h-screen overflow-hidden flex bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div className="fixed inset-0 z-30 bg-black/60 lg:hidden" onClick={() => setMobileOpen(false)} />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 h-full shrink-0 flex flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 transition-all duration-200 ${
          collapsed ? 'w-16' : 'w-60'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="h-14 flex items-center justify-between px-3 border-b border-slate-200 dark:border-slate-800">
          {!collapsed && (
            <div className="flex items-center gap-2 font-semibold tracking-tight">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <span>spit Ops</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-400 font-mono">v2</span>
            </div>
          )}
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:inline-flex p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"
            title="Toggle sidebar"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
          <button onClick={() => setMobileOpen(false)} className="lg:hidden p-1.5 rounded text-slate-400">
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 p-2 space-y-1 overflow-y-auto">
          {NAV_ITEMS.filter((item) => !item.adminOnly || user?.role === 'admin').map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        {!collapsed && (
          <div className="p-3 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 space-y-1">
            <div className="font-medium text-slate-400">Host: spit (192.168.1.33)</div>
            <div>Ubuntu 26.04 · 20 vCPU · 14 GiB</div>
          </div>
        )}
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        {/* Top Header */}
        <header className="h-14 shrink-0 z-20 flex items-center justify-between gap-3 px-4 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm sm:text-base font-semibold truncate">{currentNav?.label || 'Dashboard'}</h1>
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium ${
                sseConnected ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${sseConnected ? 'bg-emerald-400' : 'bg-amber-400'}`} />
              {sseConnected ? 'Live' : 'Connecting'}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Time-range selector */}
            <select
              value={range}
              onChange={(e) => setRange(e.target.value)}
              className="px-2 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {['5m', '15m', '1h', '6h', '24h', '7d'].map((r) => (
                <option key={r} value={r}>
                  Last {r}
                </option>
              ))}
            </select>

            {/* Theme toggle */}
            <button
              onClick={() => setDark((d) => !d)}
              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Toggle theme"
            >
              {dark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
            </button>

            {/* User Dropdown */}
            <div className="relative" ref={dropdownRef}>
              <button
                onClick={() => setDropdownOpen((o) => !o)}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
              >
                <User className="w-3.5 h-3.5 text-indigo-400" />
                <span className="hidden sm:inline font-medium">{user?.username}</span>
                <span className="px-1.5 py-0.2 rounded bg-indigo-500/15 text-indigo-400 text-[10px] uppercase">
                  {user?.role}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {dropdownOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl py-1 text-xs z-50">
                  <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800">
                    <div className="font-semibold">{user?.username}</div>
                    <div className="text-slate-400 capitalize">Role: {user?.role}</div>
                  </div>
                  <button
                    onClick={() => {
                      setDropdownOpen(false);
                      setPwModalOpen(true);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
                  >
                    <KeyRound className="w-3.5 h-3.5" /> Change Password
                  </button>
                  {user?.role === 'admin' && (
                    <button
                      onClick={() => {
                        setDropdownOpen(false);
                        navigate('/audit');
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" /> Audit &amp; Users
                    </button>
                  )}
                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 px-3 py-2 text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 text-left border-t border-slate-200 dark:border-slate-800"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 min-h-0 p-4 sm:p-6 overflow-y-auto overflow-x-hidden">
          <Outlet context={{ range, liveTick }} />
        </main>

        {/* Footer */}
        <footer className="shrink-0 px-4 sm:px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
          <span>spit-ops-dashboard v2.0.0 · Netdata · Docker · CrowdSec · GoAccess · Uptime Kuma</span>
          <span>
            {liveTick?.ts ? `Last stream tick: ${new Date(liveTick.ts).toLocaleTimeString()}` : 'Stream initializing...'}
          </span>
        </footer>
      </div>

      {pwModalOpen && <ChangePasswordModal onClose={() => setPwModalOpen(false)} />}
    </div>
  );
}

function ChangePasswordModal({ onClose }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [msg, setMsg] = useState(null);
  const [err, setErr] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await res.json();
    if (!res.ok) return setErr(data.error || 'Failed to update password');
    setMsg('Password updated successfully.');
    setTimeout(onClose, 1000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <form
        onSubmit={submit}
        className="w-full max-w-sm rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-4 text-xs"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Change Password</h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
        {err && <div className="p-2 rounded bg-rose-950/60 border border-rose-800 text-rose-300">{err}</div>}
        {msg && <div className="p-2 rounded bg-emerald-950/60 border border-emerald-800 text-emerald-300">{msg}</div>}
        <div className="space-y-1">
          <label className="text-slate-400">Current Password</label>
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full px-3 py-2 rounded bg-slate-950 border border-slate-800"
          />
        </div>
        <div className="space-y-1">
          <label className="text-slate-400">New Password (8+ chars)</label>
          <input
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full px-3 py-2 rounded bg-slate-950 border border-slate-800"
          />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded border border-slate-700">
            Cancel
          </button>
          <button type="submit" className="px-3 py-1.5 rounded bg-indigo-600 text-white font-medium">
            Save
          </button>
        </div>
      </form>
    </div>
  );
}
