import { AlertCircle, ArrowLeft, KeyRound, Loader2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CampusLogo } from '@/components/brand/CampusLogo';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PasswordField } from '@/components/ui/PasswordField';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { getDashboardPathForRole, useAuth } from '@/hooks/useAuth';
import { extractApiError } from '@/services/api';
import { changePasswordRequest } from '@/services/authService';

export function ChangePasswordPage() {
  const { user, clearLocalSession } = useAuth();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const backPath = user ? getDashboardPathForRole(user.role) : '/login';

  const checks = [
    { label: '8+ characters', met: newPassword.length >= 8 },
    { label: 'Uppercase', met: /[A-Z]/.test(newPassword) },
    { label: 'Lowercase', met: /[a-z]/.test(newPassword) },
    { label: 'Number', met: /[0-9]/.test(newPassword) },
    { label: 'Symbol', met: /[^A-Za-z0-9]/.test(newPassword) },
  ];

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError('');
    setFieldErrors({});

    const nextErrors: Record<string, string> = {};
    if (!currentPassword) nextErrors.currentPassword = 'Enter your current password.';
    if (!checks.every((c) => c.met)) {
      nextErrors.newPassword = 'New password must satisfy all strength rules.';
    }
    if (newPassword === currentPassword && newPassword.length > 0) {
      nextErrors.newPassword = 'New password must be different from your current password.';
    }
    if (newPassword !== confirmNewPassword) {
      nextErrors.confirmNewPassword = 'New passwords do not match.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const msg = await changePasswordRequest({
        currentPassword,
        newPassword,
        confirmNewPassword,
      });
      // Old session token_version is invalidated on backend, so clear local user & return to login.
      clearLocalSession();
      navigate('/login', { replace: true, state: { successMessage: msg } });
    } catch (error) {
      const parsed = extractApiError(error);
      setFormError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-line bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <CampusLogo size="sm" />
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link to={backPath}>
              <Button variant="outline" size="sm" className="h-9">
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-md flex-col justify-center px-4 py-12">
        <Card className="p-7">
          <div className="flex items-center gap-2.5 text-brand-600 dark:text-brand-400">
            <KeyRound className="h-5 w-5" />
            <h1 className="font-display text-xl font-bold text-ink">Change Password</h1>
          </div>
          <p className="mt-1.5 text-sm text-ink-muted">
            Updating your password automatically signs out all active sessions for your security.
          </p>

          {formError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-5 space-y-4">
            <PasswordField
              id="current-password"
              label="Current Password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              error={fieldErrors.currentPassword}
              required
            />

            <PasswordField
              id="new-password"
              label="New Password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              error={fieldErrors.newPassword}
              required
            />

            {newPassword.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {checks.map((c) => (
                  <span
                    key={c.label}
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      c.met
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                        : 'bg-surface-subtle text-ink-muted'
                    }`}
                  >
                    {c.met ? '✓ ' : ''}
                    {c.label}
                  </span>
                ))}
              </div>
            )}

            <PasswordField
              id="confirm-new-password"
              label="Confirm New Password"
              autoComplete="new-password"
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              error={fieldErrors.confirmNewPassword}
              required
            />

            <Button type="submit" size="lg" disabled={submitting} className="w-full">
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Updating Password...
                </>
              ) : (
                'Update Password'
              )}
            </Button>
          </form>
        </Card>
      </main>
    </div>
  );
}
