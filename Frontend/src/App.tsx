import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ToastProvider } from './components/ui/ToastContext';
import { AuthProvider } from './context/AuthContext';
import { CrmProvider } from './context/CrmContext';

import { PublicLayout } from './components/public/PublicLayout';
import { HomePage } from './pages/public/HomePage';
import { ServicesPage } from './pages/public/ServicesPage';
import { CareerPage } from './pages/public/CareerPage';
import { ReachUsPage } from './pages/public/ReachUsPage';

import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminRegisterPage } from './pages/admin/AdminRegisterPage';
import { AdminResetPasswordPage } from './pages/admin/AdminResetPasswordPage';
import { AdminLayout } from './components/admin/AdminLayout';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { OrganisationsPage } from './pages/admin/OrganisationsPage';
import { MeetingsPage } from './pages/admin/MeetingsPage';
import { CallsPage } from './pages/admin/CallsPage';
import { EmailsPage } from './pages/admin/EmailsPage';
import { SettingsPage } from './pages/admin/SettingsPage';
import { CareersAdminPage } from './pages/admin/CareersAdminPage';
const OpportunitiesPage = lazy(() => import('./pages/admin/OpportunitiesPage').then((module) => ({ default: module.OpportunitiesPage })));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <CrmProvider>
          <BrowserRouter>
            <ScrollToTop />
            <Routes>
              {/* Public Website (No Authentication Required) */}
              <Route element={<PublicLayout />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/our-services" element={<ServicesPage />} />
                <Route path="/career" element={<CareerPage />} />
                <Route path="/reach-us" element={<ReachUsPage />} />
              </Route>

              {/* Separate Private Admin Auth */}
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route path="/admin/register" element={<AdminRegisterPage />} />
              <Route path="/admin/reset-password" element={<AdminResetPasswordPage />} />

              {/* Protected Private Admin Dashboard */}
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminDashboardPage />} />
                <Route path="organisations" element={<OrganisationsPage />} />
                <Route path="opportunities" element={<Suspense fallback={<div className="p-6 text-sm text-[#52584D]">Loading project opportunities...</div>}><OpportunitiesPage /></Suspense>} />
                <Route path="careers" element={<CareersAdminPage />} />
                <Route path="meetings" element={<MeetingsPage />} />
                <Route path="calls" element={<CallsPage />} />
                <Route path="emails" element={<EmailsPage />} />
                <Route path="settings" element={<SettingsPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </CrmProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
