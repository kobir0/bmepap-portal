import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { Toaster } from 'sonner';
import { useAppStore } from './store/useAppStore';
import { ProtectedRoute } from './components/ProtectedRoute';
import { CommandPalette } from './components/CommandPalette';

import { LandingPage } from './pages/LandingPage';
import { VisitorHubPage } from './pages/VisitorHubPage';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { SurveyFormPage } from './pages/SurveyFormPage';
import { RecordsPage } from './pages/RecordsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { CrossTabPage } from './pages/CrossTabPage';
import { ThematicPage } from './pages/ThematicPage';
import { AIStudioPage } from './pages/AIStudioPage';
import { TeamTrackerPage } from './pages/TeamTrackerPage';
import { ProfilePage } from './pages/ProfilePage';
import { AdminOverviewPage } from './pages/AdminOverviewPage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { AdminAuditPage } from './pages/AdminAuditPage';
import { SyncHubPage } from './pages/SyncHubPage';

function LoadingFallback() {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
      BMEPAP লোড হচ্ছে…
    </div>
  );
}

export default function App() {
  const ready = useAppStore((s) => s.ready);
  const init = useAppStore((s) => s.init);
  const theme = useAppStore((s) => s.theme);

  useEffect(() => {
    init();
  }, [init]);

  if (!ready) return <LoadingFallback />;

  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <CommandPalette />
        <Toaster theme={theme} richColors position="top-center" />
        <Routes>
          {/* Public routes */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/visitor" element={<VisitorHubPage />} />
          <Route path="/auth/signin" element={<AuthPage mode="signin" />} />
          <Route path="/auth/signup" element={<AuthPage mode="signup" />} />

          {/* Protected Workspace routes */}
          <Route path="/app/dashboard" element={<ProtectedRoute allow={['executive', 'admin', 'supervisor', 'operator']}><DashboardPage /></ProtectedRoute>} />
          <Route path="/app/forms/student" element={<ProtectedRoute allow={['executive', 'admin', 'operator']}><SurveyFormPage key="student" kind="student" /></ProtectedRoute>} />
          <Route path="/app/forms/teacher" element={<ProtectedRoute allow={['executive', 'admin', 'operator']}><SurveyFormPage key="teacher" kind="teacher" /></ProtectedRoute>} />
          <Route path="/app/records" element={<ProtectedRoute allow={['executive', 'admin', 'supervisor', 'operator']}><RecordsPage /></ProtectedRoute>} />
          <Route path="/app/sync" element={<ProtectedRoute allow={['executive', 'admin', 'supervisor', 'operator']}><SyncHubPage /></ProtectedRoute>} />
          <Route path="/app/analytics" element={<ProtectedRoute allow={['executive', 'admin', 'supervisor', 'operator']}><AnalyticsPage /></ProtectedRoute>} />
          <Route path="/app/crosstab" element={<ProtectedRoute allow={['executive', 'admin', 'supervisor', 'operator']}><CrossTabPage /></ProtectedRoute>} />
          <Route path="/app/thematic" element={<ProtectedRoute allow={['executive', 'admin', 'supervisor', 'operator']}><ThematicPage /></ProtectedRoute>} />
          <Route path="/app/ai-studio" element={<ProtectedRoute allow={['executive', 'admin', 'supervisor', 'operator']}><AIStudioPage /></ProtectedRoute>} />
          <Route path="/app/team" element={<ProtectedRoute allow={['executive', 'admin', 'supervisor', 'operator']}><TeamTrackerPage /></ProtectedRoute>} />
          <Route path="/app/profile" element={<ProtectedRoute allow={['executive', 'admin', 'supervisor', 'operator', 'visitor']}><ProfilePage /></ProtectedRoute>} />

          {/* Admin & Executive control panel */}
          <Route path="/admin/overview" element={<ProtectedRoute allow={['executive', 'admin']}><AdminOverviewPage /></ProtectedRoute>} />
          <Route path="/admin/users" element={<ProtectedRoute allow={['executive', 'admin']}><AdminUsersPage /></ProtectedRoute>} />
          <Route path="/admin/sync" element={<Navigate to="/app/sync" replace />} />
          <Route path="/admin/audit" element={<ProtectedRoute allow={['executive', 'admin']}><AdminAuditPage /></ProtectedRoute>} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </MotionConfig>
  );
}
