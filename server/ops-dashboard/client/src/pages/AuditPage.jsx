import React, { useEffect, useState } from 'react';

export default function AuditPage() {
  const [logs, setLogs] = useState([]);
  const [users, setUsers] = useState([]);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('viewer');
  const [err, setErr] = useState('');

  const load = async () => {
    const [aRes, uRes] = await Promise.all([fetch('/api/audit'), fetch('/api/users')]);
    if (aRes.ok) setLogs((await aRes.json()).logs || []);
    if (uRes.ok) setUsers((await uRes.json()).users || []);
  };

  useEffect(() => {
    load();
  }, []);

  const createUser = async (e) => {
    e.preventDefault();
    setErr('');
    const res = await fetch('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, role }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return setErr(d.error || 'Failed to create user');
    setUsername('');
    setPassword('');
    load();
  };

  const deleteUser = async (id) => {
    await fetch(`/api/users/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <h2 className="text-sm font-semibold">User Management</h2>
        {err && <div className="p-2 rounded bg-rose-950/60 text-rose-300 text-xs">{err}</div>}
        <form onSubmit={createUser} className="flex flex-wrap gap-2 text-xs">
          <input
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Username"
            className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          />
          <input
            required
            minLength={8}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (8+ chars)"
            className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          >
            <option value="viewer">Viewer</option>
            <option value="admin">Admin</option>
          </select>
          <button type="submit" className="px-3 py-1.5 rounded bg-indigo-600 text-white font-medium">
            Add User
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2">Username</th>
                <th className="py-2">Role</th>
                <th className="py-2">Last Login</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2 font-medium">{u.username}</td>
                  <td className="py-2 uppercase text-indigo-400">{u.role}</td>
                  <td className="py-2 text-slate-400">{u.last_login_at || 'Never'}</td>
                  <td className="py-2 text-right">
                    <button onClick={() => deleteUser(u.id)} className="text-rose-400 hover:underline">
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <h2 className="text-sm font-semibold">Operator Audit Log</h2>
        <div className="overflow-x-auto max-h-96">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2">Time</th>
                <th className="py-2">Actor</th>
                <th className="py-2">Action</th>
                <th className="py-2">Target</th>
                <th className="py-2">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="py-1.5 text-slate-400">{l.created_at}</td>
                  <td className="py-1.5 font-medium">{l.actor}</td>
                  <td className="py-1.5 font-mono text-indigo-400">{l.action}</td>
                  <td className="py-1.5 font-mono">{l.target || '—'}</td>
                  <td className="py-1.5 font-mono text-slate-400">{l.ip || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
