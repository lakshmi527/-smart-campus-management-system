import { ShieldX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CampusLogo } from '@/components/brand/CampusLogo';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { getDashboardPathForRole, useAuth } from '@/hooks/useAuth';

export function UnauthorizedPage() {
  const { user, isAuthenticated } = useAuth();
  const homePath = isAuthenticated && user ? getDashboardPathForRole(user.role) : '/login';

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12 text-ink">
      <CampusLogo size="md" className="mb-8" />
      <Card className="max-w-md space-y-4 p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
          <ShieldX className="h-6 w-6" />
        </div>
        <p className="text-xs font-bold uppercase tracking-widest text-rose-600 dark:text-rose-400">
          403 · Forbidden
        </p>
        <h1 className="font-display text-2xl font-bold text-ink">Access Denied</h1>
        <p className="text-sm leading-relaxed text-ink-muted">
          You do not have permission to open this page. Role-based access keeps student, faculty,
          and administrator data securely separated.
        </p>
        <Link to={homePath} className="inline-block pt-2">
          <Button size="lg">{isAuthenticated ? 'Return to My Dashboard' : 'Go to Sign In'}</Button>
        </Link>
      </Card>
    </div>
  );
}
