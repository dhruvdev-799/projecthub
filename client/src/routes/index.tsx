import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';

import NotFound from 'components/NotFound';
import { AdminSettings } from 'features/admin-settings';
import {
  AcceptInvitationForm,
  ForgotPasswordForm,
  LoginForm,
  RegisterForm,
  RequireAuth,
  ResetPasswordForm,
} from 'features/auth';
import { JiraImportPage } from 'features/jira-import';
import { KanbanBoard } from 'features/kanban-board';
import { NotificationsPage } from 'features/notifications';
import { OverviewDashboard } from 'features/overview-dashboard';
import { ProjectDashboard } from 'features/project-dashboard';
import { ProjectManagement } from 'features/project-management';
import { Welcome } from 'features/user';

function AppRoutes() {
  return (
    <Routes>
      <Route path="/register" element={<RegisterForm />} />
      <Route path="/login" element={<LoginForm />} />
      <Route path="/forgot-password" element={<ForgotPasswordForm />} />
      <Route path="/reset-password" element={<ResetPasswordForm />} />
      <Route path="/invite" element={<AcceptInvitationForm />} />
      <Route path="/welcome" element={<Welcome />} />
      <Route element={<RequireAuth />}>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<OverviewDashboard />} />
        <Route path="/dashboard/:projectId" element={<ProjectDashboard />} />
        <Route path="/projects/:projectId" element={<KanbanBoard />} />
        <Route
          path="/projects/:projectId/import"
          element={<JiraImportPage />}
        />
        <Route path="/project-management" element={<ProjectManagement />} />
        <Route path="/admin-settings" element={<AdminSettings />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

export default AppRoutes;
