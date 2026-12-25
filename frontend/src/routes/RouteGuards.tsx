import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Skeleton } from '@/components/ui/Skeleton';
import { getDashboardPathForRole, useAuth } from '@/hooks/useAuth';
import type { UserRole } from '@/types/auth';

function SessionLoadingScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas p-6">
      <div className="w-full max-w-sm space-y-3 rounded-2xl border border-line bg-surface p-6 shadow-[var(--shadow-card)]">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    </div>
  );
}

/**
 * Blocks unauthenticated users and optionally checks database-verified role access.
 */
export function ProtectedRoute({ allowedRoles }: { allowedRoles?: UserRole[] }) {
  const { user, isLoading, isAuthenticated } = useAuth();
  const location = useLocation();

  if (isLoading) return <SessionLoadingScreen />;

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <Outlet />;
}

/**
 * Redirects already signed-in users away from /login or /register to their home dashboard.
 */
export function GuestOnlyRoute() {
  const { user, isLoading, isAuthenticated } = useAuth();

  if (isLoading) return <SessionLoadingScreen />;

  if (isAuthenticated && user) {
    return <Navigate to={getDashboardPathForRole(user.role)} replace />;
  }

  return <Outlet />;
}

/**
 * Default "/" handler: sends unauthenticated visitors to /login,
 * and authenticated users to their role dashboard.
 */
export function RootRedirect() {
  const { user, isLoading, isAuthenticated } = useAuth();

  if (isLoading) return <SessionLoadingScreen />;

  if (isAuthenticated && user) {
    return <Navigate to={getDashboardPathForRole(user.role)} replace />;
  }

  return <Navigate to="/login" replace />;
}
