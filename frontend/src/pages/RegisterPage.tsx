import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { AlertCircle, Hash, Info, Loader2, Mail, User, UserPlus } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { InputField } from '@/components/ui/InputField';
import { PasswordField } from '@/components/ui/PasswordField';
import { SelectField } from '@/components/ui/SelectField';
import { AuthSplitLayout } from '@/layouts/AuthSplitLayout';
import { extractApiError } from '@/services/api';
import { fetchRegistrationOptions, registerStudentRequest } from '@/services/authService';

const YEAR_OPTIONS = [
  { value: '1', label: '1st Year' },
  { value: '2', label: '2nd Year' },
  { value: '3', label: '3rd Year' },
  { value: '4', label: '4th Year' },
];

export function RegisterPage() {
  const navigate = useNavigate();

  const optionsQuery = useQuery({
    queryKey: ['registration-options'],
    queryFn: fetchRegistrationOptions,
    staleTime: 60_000,
  });

  const [fullName, setFullName] = useState('');
  const [registerNumber, setRegisterNumber] = useState('');
  const [email, setEmail] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [yearOfStudy, setYearOfStudy] = useState('3');
  const [semesterId, setSemesterId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const departments = optionsQuery.data?.departments ?? [];
  const semesters = useMemo(() => optionsQuery.data?.semesters ?? [], [optionsQuery.data]);
  const allSections = useMemo(() => optionsQuery.data?.sections ?? [], [optionsQuery.data]);

  const matchingSections = useMemo(
    () =>
      allSections.filter(
        (sec) => sec.departmentId === departmentId && sec.semesterId === semesterId,
      ),
    [allSections, departmentId, semesterId],
  );

  const passwordChecks = [
    { label: '8+ characters', met: password.length >= 8 },
    { label: 'Uppercase', met: /[A-Z]/.test(password) },
    { label: 'Lowercase', met: /[a-z]/.test(password) },
    { label: 'Number', met: /[0-9]/.test(password) },
    { label: 'Symbol', met: /[^A-Za-z0-9]/.test(password) },
  ];

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError('');
    setFieldErrors({});

    const nextErrors: Record<string, string> = {};
    if (fullName.trim().length < 2) nextErrors.fullName = 'Enter your full name.';
    if (!/^[A-Za-z0-9-]{4,30}$/.test(registerNumber.trim())) {
      nextErrors.registerNumber = 'Use 4–30 letters, numbers, or hyphens.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = 'Enter a valid college email address.';
    }
    if (!departmentId) nextErrors.departmentId = 'Select your department.';
    if (!yearOfStudy) nextErrors.yearOfStudy = 'Select your year of study.';
    if (!semesterId) nextErrors.semesterId = 'Select your semester.';
    if (!sectionId) nextErrors.sectionId = 'Select your section.';
    if (!passwordChecks.every((c) => c.met)) {
      nextErrors.password = 'Password does not meet all strength requirements.';
    }
    if (password !== confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const result = await registerStudentRequest({
        fullName: fullName.trim(),
        registerNumber: registerNumber.trim().toUpperCase(),
        email: email.trim().toLowerCase(),
        departmentId,
        semesterId,
        sectionId,
        yearOfStudy: Number(yearOfStudy),
        password,
        confirmPassword,
      });

      navigate('/login', {
        replace: true,
        state: {
          successMessage: `${result.message} (Reg No: ${result.registerNumber})`,
        },
      });
    } catch (error) {
      const parsed = extractApiError(error);
      setFormError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthSplitLayout>
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: 'easeOut' }}
      >
        <Card className="p-6 sm:p-7">
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl font-bold text-ink">Student Registration</h2>
            <p className="text-sm text-ink-muted">
              Request a student portal account. Faculty and administrator accounts are created by
              college administrators only.
            </p>
          </div>

          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-brand-200 bg-brand-50/70 p-3 text-xs leading-relaxed text-brand-800 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              New registrations enter <strong>pending verification</strong>. Your department admin
              assigns CGPA and approves access before your first sign-in.
            </span>
          </div>

          {formError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs leading-relaxed text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {optionsQuery.isError && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              Could not load departments and semesters from the server. Make sure the backend API
              and PostgreSQL are running.
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-5 space-y-3.5">
            <InputField
              id="reg-name"
              label="Full Name"
              placeholder="e.g., Priya Nair"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              error={fieldErrors.fullName}
              icon={<User className="h-4 w-4" />}
              required
            />

            <div className="grid gap-3.5 sm:grid-cols-2">
              <InputField
                id="reg-number"
                label="Register Number"
                placeholder="e.g., 24CSBS031"
                value={registerNumber}
                onChange={(e) => setRegisterNumber(e.target.value.toUpperCase())}
                error={fieldErrors.registerNumber}
                icon={<Hash className="h-4 w-4" />}
                required
              />

              <SelectField
                id="reg-year"
                label="Year of Study"
                options={YEAR_OPTIONS}
                value={yearOfStudy}
                onChange={(e) => setYearOfStudy(e.target.value)}
                error={fieldErrors.yearOfStudy}
                required
              />
            </div>

            <InputField
              id="reg-email"
              label="Email Address"
              type="email"
              autoComplete="email"
              placeholder="student@smartcampus.edu.in"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={fieldErrors.email}
              icon={<Mail className="h-4 w-4" />}
              required
            />

            <div className="grid gap-3.5 sm:grid-cols-2">
              <SelectField
                id="reg-dept"
                label="Department"
                placeholder={optionsQuery.isLoading ? 'Loading...' : 'Select department'}
                options={departments.map((d) => ({ value: d.id, label: `${d.code} — ${d.name}` }))}
                value={departmentId}
                onChange={(e) => {
                  setDepartmentId(e.target.value);
                  setSectionId('');
                }}
                error={fieldErrors.departmentId}
                disabled={optionsQuery.isLoading}
                required
              />

              <SelectField
                id="reg-semester"
                label="Semester"
                placeholder={optionsQuery.isLoading ? 'Loading...' : 'Select semester'}
                options={semesters.map((s) => ({
                  value: s.id,
                  label: s.label,
                }))}
                value={semesterId}
                onChange={(e) => {
                  setSemesterId(e.target.value);
                  setSectionId('');
                }}
                error={fieldErrors.semesterId}
                disabled={optionsQuery.isLoading}
                required
              />
            </div>

            <SelectField
              id="reg-section"
              label="Section"
              placeholder={
                !departmentId || !semesterId
                  ? 'Select department & semester first'
                  : matchingSections.length === 0
                    ? 'No sections available for this semester'
                    : 'Select section'
              }
              options={matchingSections.map((sec) => ({
                value: sec.id,
                label: `Section ${sec.name}`,
              }))}
              value={sectionId}
              onChange={(e) => setSectionId(e.target.value)}
              error={fieldErrors.sectionId}
              disabled={!departmentId || !semesterId || matchingSections.length === 0}
              required
            />

            <PasswordField
              id="reg-password"
              label="Password"
              autoComplete="new-password"
              placeholder="Create a strong password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={fieldErrors.password}
              required
            />

            {password.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {passwordChecks.map((check) => (
                  <span
                    key={check.label}
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      check.met
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                        : 'bg-surface-subtle text-ink-muted'
                    }`}
                  >
                    {check.met ? '✓ ' : ''}
                    {check.label}
                  </span>
                ))}
              </div>
            )}

            <PasswordField
              id="reg-confirm"
              label="Confirm Password"
              autoComplete="new-password"
              placeholder="Re-enter your password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              error={fieldErrors.confirmPassword}
              required
            />

            <Button type="submit" size="lg" disabled={submitting} className="mt-2 w-full">
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Submitting Registration...
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" />
                  Submit Student Registration
                </>
              )}
            </Button>
          </form>

          <div className="mt-5 border-t border-line pt-4 text-center text-sm text-ink-muted">
            Already have an approved account?{' '}
            <Link
              to="/login"
              className="font-semibold text-brand-600 hover:text-brand-700 hover:underline dark:text-brand-400"
            >
              Sign In
            </Link>
          </div>
        </Card>
      </motion.div>
    </AuthSplitLayout>
  );
}
