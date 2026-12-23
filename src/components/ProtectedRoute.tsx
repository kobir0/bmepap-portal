import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import type { UserRole } from '../types';
import { useAppStore } from '../store/useAppStore';

interface Props {
  allow: UserRole[];
  children: ReactNode;
}

export function ProtectedRoute({ allow, children }: Props) {
  const session = useAppStore((s) => s.session);
  const location = useLocation();

  if (!session) {
    return <Navigate to="/auth/signin" state={{ from: location.pathname }} replace />;
  }
  if (!allow.includes(session.role)) {
    const fallback = session.role === 'visitor' ? '/visitor' : '/app/dashboard';
    return <Navigate to={fallback} replace />;
  }
  return <>{children}</>;
}
