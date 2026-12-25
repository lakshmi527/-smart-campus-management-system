import { Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CampusLogo } from '@/components/brand/CampusLogo';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { getDashboardPathForRole, useAuth } from '@/hooks/useAuth';

export function NotFoundPage() {
  const { user, isAuthenticated } = useAuth();
  const homePath = isAuthenticated && user ? getDashboardPathForRole(user.role) : '/login';

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12 text-ink">
      <CampusLogo size="md" className="mb-8" />
      <Card className="max-w-md space-y-4 p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
          <Compass className="h-6 w-6" />
        </div>
        <p className="text-xs font-bold uppercase tracking-widest text-brand-600 dark:text-brand-400">
          404 · Not Found
        </p>
        <h1 className="font-display text-2xl font-bold text-ink">Page Not Found</h1>
        <p className="text-sm leading-relaxed text-ink-muted">
          The page you are looking for does not exist or may have been moved.
        </p>
        <Link to={homePath} className="inline-block pt-2">
          <Button size="lg">{isAuthenticated ? 'Return to My Dashboard' : 'Go to Sign In'}</Button>
        </Link>
      </Card>
    </div>
  );
}
