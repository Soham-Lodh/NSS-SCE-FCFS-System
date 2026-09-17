import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './client/hooks/useAuth.tsx';
import { PublicRegistrationPage } from './client/pages/PublicRegistrationPage.tsx';
import { AdminLoginPage } from './client/pages/AdminLoginPage.tsx';
import { AdminDashboardPage } from './client/pages/AdminDashboardPage.tsx';
import { AdminVolunteersPage } from './client/pages/AdminVolunteersPage.tsx';
import { AdminCSVImportPage } from './client/pages/AdminCSVImportPage.tsx';
import { AdminEventsPage } from './client/pages/AdminEventsPage.tsx';
import { AdminEventCreatePage } from './client/pages/AdminEventCreatePage.tsx';
import { AdminRegistrationsPage } from './client/pages/AdminRegistrationsPage.tsx';
import { Loader2 } from 'lucide-react';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-[#2E3976] animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/admin/login" replace />;
  }

  return <>{children}</>;
};

function AppRoutes() {
  const { admin, logout } = useAuth();

  return (
    <Routes>
      {/* Public FCFS Registration Portal */}
      <Route path="/" element={<PublicRegistrationPage />} />

      {/* Admin Authentication */}
      <Route path="/admin/login" element={<AdminLoginPage />} />

      {/* Protected Admin Routes */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute>
            <AdminDashboardPage onLogout={logout} username={admin?.username} />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/volunteers"
        element={
          <ProtectedRoute>
            <AdminVolunteersPage onLogout={logout} username={admin?.username} />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/volunteers/import"
        element={
          <ProtectedRoute>
            <AdminCSVImportPage onLogout={logout} username={admin?.username} />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/events"
        element={
          <ProtectedRoute>
            <AdminEventsPage onLogout={logout} username={admin?.username} />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/events/new"
        element={
          <ProtectedRoute>
            <AdminEventCreatePage onLogout={logout} username={admin?.username} />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/events/:id/edit"
        element={
          <ProtectedRoute>
            <AdminEventCreatePage onLogout={logout} username={admin?.username} />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/registrations"
        element={
          <ProtectedRoute>
            <AdminRegistrationsPage onLogout={logout} username={admin?.username} />
          </ProtectedRoute>
        }
      />

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
