import { KeyRound, LogOut, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CampusLogo } from '@/components/brand/CampusLogo';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useAuth } from '@/hooks/useAuth';
import type { UserRole } from '@/types/auth';

const ROLE_LABELS: Record<UserRole, string> = {
  STUDENT: 'Student Portal',
  FACULTY: 'Faculty Portal',
  ADMIN: 'Administrator Portal',
};

export function RoleDashboardShell({
  roleTitle,
  subtitle,
  children,
}: {
  roleTitle: string;
  subtitle: string;
  children: ReactNode;
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login', {
      replace: true,
      state: { successMessage: 'You have been signed out securely.' },
    });
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="sticky top-0 z-20 border-b border-line bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <CampusLogo size="sm" />

          <div className="flex items-center gap-2">
            <Badge variant="brand" className="hidden sm:inline-flex">
              <ShieldCheck className="h-3.5 w-3.5" />
              {user ? ROLE_LABELS[user.role] : roleTitle}
            </Badge>
            <ThemeToggle />
            <Link to="/change-password">
              <Button variant="outline" size="sm" className="h-9">
                <KeyRound className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Password</span>
              </Button>
            </Link>
            <Button
              variant="secondary"
              size="sm"
              className="h-9"
              onClick={() => void handleLogout()}
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Logout</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
        <Card className="bg-gradient-to-br from-surface via-surface to-brand-50/70 p-7 dark:to-brand-900/20">
          <Badge variant="brand">{roleTitle}</Badge>
          <h1 className="mt-3 font-display text-2xl font-bold text-ink sm:text-3xl">
            Welcome, {user?.fullName ?? 'User'}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-muted">{subtitle}</p>
        </Card>

        {children}

        <Card className="border-dashed bg-surface-subtle/60 p-5">
          <p className="text-xs leading-relaxed text-ink-muted">
            <strong>Phase 3 preview portal:</strong> Authentication, HTTP-only session cookies, CSRF
            protection, password changes, and role-based route protection are active. Full
            interactive sidebars, charts, timetables, electives, events, and CRUD dashboards will be
            built starting in <strong>Phase 4</strong>.
          </p>
        </Card>
      </main>
    </div>
  );
}
