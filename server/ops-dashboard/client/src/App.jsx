import React, { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import OverviewPage from './pages/OverviewPage';
import ServicesPage from './pages/ServicesPage';
import DatabasesPage from './pages/DatabasesPage';
import TrafficPage from './pages/TrafficPage';
import ApmPage from './pages/ApmPage';
import SecurityPage from './pages/SecurityPage';
import FirewallPage from './pages/FirewallPage';
import AlertsPage from './pages/AlertsPage';
import AuditPage from './pages/AuditPage';

function ProtectedRoute({ children, adminOnly = false }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-400 text-xs">Loading session...</div>;
  }
  if (!user) {
    return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  }
  if (adminOnly && user.role !== 'admin') {
    return <Navigate to="/" replace />;
  }
  return children;
}

export default function App() {
  const [range, setRange] = useState('15m');

  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            element={
              <ProtectedRoute>
                <Layout range={range} setRange={setRange} />
              </ProtectedRoute>
            }
          >
            <Route path="/" element={<OverviewPage />} />
            <Route path="/services" element={<ServicesPage />} />
            <Route path="/databases" element={<DatabasesPage />} />
            <Route path="/traffic" element={<TrafficPage />} />
            <Route path="/firewall" element={<FirewallPage />} />
            <Route path="/apm" element={<ApmPage />} />
            <Route path="/security" element={<SecurityPage />} />
            <Route path="/alerts" element={<AlertsPage />} />
            <Route
              path="/audit"
              element={
                <ProtectedRoute adminOnly>
                  <AuditPage />
                </ProtectedRoute>
              }
            />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
