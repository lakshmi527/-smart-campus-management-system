import { motion } from 'framer-motion';
import {
  Activity,
  ArrowDownRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Database,
  GraduationCap,
  Layers,
  MonitorCheck,
  Palette,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useDatabaseHealth } from '@/hooks/useDatabaseHealth';
import { useHealthCheck } from '@/hooks/useHealthCheck';
import { API_BASE_URL } from '@/services/api';

const DESIGN_SWATCHES = [
  { name: 'Deep Purple', token: 'brand-600', swatchClass: 'bg-brand-600' },
  { name: 'Royal Violet', token: 'brand-500', swatchClass: 'bg-brand-500' },
  {
    name: 'Soft Lavender',
    token: 'lavender-100',
    swatchClass: 'bg-lavender-100 border border-line',
  },
  { name: 'Canvas Surface', token: 'canvas', swatchClass: 'bg-canvas border border-line' },
];

const ROADMAP_PHASES = [
  { phase: 'Phase 1', title: 'Workspace, Design System & Health API', status: 'done' as const },
  {
    phase: 'Phase 2',
    title: 'PostgreSQL Schema, Migrations & Seed Data',
    status: 'active' as const,
  },
  { phase: 'Phase 3', title: 'Auth, HTTP-only Cookies & Role Guards', status: 'upcoming' as const },
  { phase: 'Phase 4', title: 'Student, Faculty & Admin Dashboards', status: 'upcoming' as const },
  { phase: 'Phase 5', title: 'Academic Entity CRUD Modules', status: 'upcoming' as const },
  { phase: 'Phase 6', title: 'Constraint-Based Timetable Generator', status: 'upcoming' as const },
  {
    phase: 'Phase 7',
    title: 'CGPA-Based Elective Allocation & Waitlist',
    status: 'upcoming' as const,
  },
  { phase: 'Phase 8', title: 'Events, Registrations & Club Hub', status: 'upcoming' as const },
];

export function WelcomePage() {
  const healthQuery = useHealthCheck();
  const dbQuery = useDatabaseHealth();
  const [copiedUrl, setCopiedUrl] = useState(false);

  const healthUrl = `${API_BASE_URL}/health`;
  const dbHealthUrl = `${API_BASE_URL}/health/database`;
  const healthData = healthQuery.data?.response.data;
  const dbData = dbQuery.data?.envelope.data;

  const isChecking = healthQuery.isFetching || dbQuery.isFetching;

  async function handleRefreshAll() {
    await Promise.all([healthQuery.refetch(), dbQuery.refetch()]);
  }

  async function handleCopyHealthUrl() {
    try {
      await navigator.clipboard.writeText(dbHealthUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      setCopiedUrl(false);
    }
  }

  function scrollToSection(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const dbBadge = dbQuery.isLoading
    ? { variant: 'neutral' as const, label: 'Checking' }
    : dbQuery.isError
      ? { variant: 'danger' as const, label: 'Unreachable' }
      : dbData?.status === 'connected'
        ? { variant: 'success' as const, label: 'Connected' }
        : dbData?.status === 'not_configured'
          ? { variant: 'warning' as const, label: 'Setup Needed' }
          : { variant: 'danger' as const, label: 'Unavailable' };

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-line/80 bg-surface/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-sm font-bold leading-tight tracking-tight text-ink">
                Smart Campus
              </p>
              <p className="text-[11px] font-medium text-ink-muted">Utility Hub · CSBS</p>
            </div>
          </div>

          <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
            <Button variant="ghost" size="sm" onClick={() => scrollToSection('status')}>
              System Status
            </Button>
            <Button variant="ghost" size="sm" onClick={() => scrollToSection('design-system')}>
              Design System
            </Button>
            <Button variant="ghost" size="sm" onClick={() => scrollToSection('roadmap')}>
              Roadmap
            </Button>
          </nav>

          <div className="flex items-center gap-2">
            <Badge variant="brand" className="hidden sm:inline-flex">
              Phase 2 Database
            </Badge>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-12 px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        {/* Hero Section */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          className="grid items-center gap-8 lg:grid-cols-12"
        >
          <div className="space-y-5 lg:col-span-7">
            <Badge variant="brand">
              <Sparkles className="h-3.5 w-3.5" />
              Original SaaS Campus Platform · v0.2.0
            </Badge>

            <h1 className="font-display text-3xl font-extrabold leading-tight text-ink sm:text-4xl lg:text-5xl">
              Smart Campus <span className="text-brand-600 dark:text-brand-400">Utility Hub</span>
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-ink-muted sm:text-lg">
              A centralized platform for students, faculty, and administrators to manage academic
              timetables, CGPA-based elective allocations, campus events, clubs, and notifications.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button size="lg" onClick={() => scrollToSection('status')}>
                <Activity className="h-4 w-4" />
                Inspect System Status
              </Button>
              <Button variant="outline" size="lg" onClick={() => scrollToSection('design-system')}>
                <Palette className="h-4 w-4" />
                Explore Design System
                <ArrowDownRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* 3-Layer Stack Health Summary */}
          <div className="lg:col-span-5">
            <Card>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                    Live Stack Health
                  </p>
                  <h2 className="mt-1 font-display text-xl font-bold text-ink">
                    Frontend, API &amp; Database
                  </h2>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleRefreshAll()}
                  disabled={isChecking}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isChecking ? 'animate-spin' : ''}`} />
                  {isChecking ? 'Checking...' : 'Re-check'}
                </Button>
              </div>

              <div className="mt-5 space-y-3">
                <div className="flex items-center justify-between rounded-xl border border-line bg-surface-subtle px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <MonitorCheck className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                    <span className="text-sm font-medium text-ink">Frontend (React + Vite)</span>
                  </div>
                  <Badge variant="success">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Ready
                  </Badge>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-line bg-surface-subtle px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <Server className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                    <span className="text-sm font-medium text-ink">Backend (Express 5 API)</span>
                  </div>
                  {healthQuery.isLoading ? (
                    <Badge variant="neutral">Checking</Badge>
                  ) : healthQuery.isError ? (
                    <Badge variant="danger">
                      <WifiOff className="h-3.5 w-3.5" />
                      Offline
                    </Badge>
                  ) : (
                    <Badge variant="success">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {healthQuery.data?.latencyMs ?? 0} ms
                    </Badge>
                  )}
                </div>

                <div className="flex items-center justify-between rounded-xl border border-line bg-surface-subtle px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <Database className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                    <span className="text-sm font-medium text-ink">Database (PostgreSQL 17)</span>
                  </div>
                  <Badge variant={dbBadge.variant}>{dbBadge.label}</Badge>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button variant="ghost" size="sm" onClick={() => void handleCopyHealthUrl()}>
                  {copiedUrl ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Copied DB Health URL
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy DB Health URL
                    </>
                  )}
                </Button>
              </div>
            </Card>
          </div>
        </motion.section>

        {/* Live System Status Details */}
        <section id="status" className="scroll-mt-24 space-y-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-ink">
              System Status &amp; Defaults
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Live checks against{' '}
              <code className="rounded bg-surface-subtle px-1.5 py-0.5 text-xs">{healthUrl}</code>{' '}
              and{' '}
              <code className="rounded bg-surface-subtle px-1.5 py-0.5 text-xs">{dbHealthUrl}</code>
            </p>
          </div>

          {healthQuery.isLoading || dbQuery.isLoading ? (
            <div className="grid gap-4 md:grid-cols-3">
              <Skeleton className="h-48 rounded-2xl" />
              <Skeleton className="h-48 rounded-2xl" />
              <Skeleton className="h-48 rounded-2xl" />
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-3">
              {/* Backend Card */}
              <Card interactive>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
                    <Server className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-sm font-bold text-ink">Express 5 API</h3>
                    <p className="text-xs text-ink-muted">
                      {healthQuery.isError
                        ? 'Backend unreachable'
                        : `Environment: ${healthData?.environment}`}
                    </p>
                  </div>
                </div>
                {healthQuery.isError ? (
                  <p className="mt-4 text-sm text-rose-700 dark:text-rose-300">
                    Start both servers using <code>npm run dev</code> from the project root.
                  </p>
                ) : (
                  <dl className="mt-4 space-y-2 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-ink-muted">Version</dt>
                      <dd className="font-medium text-ink">v{healthData?.version}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-ink-muted">Uptime</dt>
                      <dd className="font-medium text-ink">{healthData?.uptimeSeconds}s</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-ink-muted">Latency</dt>
                      <dd className="font-medium text-ink">{healthQuery.data?.latencyMs} ms</dd>
                    </div>
                  </dl>
                )}
              </Card>

              {/* Database Card */}
              <Card interactive>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                    <Database className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-sm font-bold text-ink">PostgreSQL 17</h3>
                    <p className="text-xs text-ink-muted">
                      {dbData ? `${dbData.host}:${dbData.port}` : 'Live DB probe'}
                    </p>
                  </div>
                </div>
                <dl className="mt-4 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-ink-muted">Database</dt>
                    <dd className="font-medium text-ink">
                      {dbData?.database ?? 'smart_campus_db'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-ink-muted">Status</dt>
                    <dd>
                      <Badge variant={dbBadge.variant}>{dbBadge.label}</Badge>
                    </dd>
                  </div>
                  {dbData?.status === 'connected' ? (
                    <>
                      <div className="flex justify-between">
                        <dt className="text-ink-muted">Tables</dt>
                        <dd className="font-medium text-ink">{dbData.tableCount ?? 0}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-ink-muted">Query Latency</dt>
                        <dd className="font-medium text-ink">{dbData.latencyMs} ms</dd>
                      </div>
                    </>
                  ) : (
                    <p className="pt-1 text-xs leading-relaxed text-ink-muted">
                      {dbData?.note ?? 'Backend must be running to verify PostgreSQL connectivity.'}
                    </p>
                  )}
                </dl>
              </Card>

              {/* Academic Defaults Card */}
              <Card interactive>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                    <CalendarClock className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-sm font-bold text-ink">Academic Defaults</h3>
                    <p className="text-xs text-ink-muted">Stored in campus_settings</p>
                  </div>
                </div>
                <dl className="mt-4 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-ink-muted">Department</dt>
                    <dd className="font-medium text-ink">
                      {healthData?.academicDefaults.department ?? 'CSBS'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-ink-muted">Schedule</dt>
                    <dd className="font-medium text-ink">
                      {healthData?.academicDefaults.workingDays ?? 'Monday-Saturday'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-ink-muted">Periods</dt>
                    <dd className="font-medium text-ink">
                      {healthData?.academicDefaults.periodsPerDay ?? 8} ×{' '}
                      {healthData?.academicDefaults.periodDurationMinutes ?? 50} min
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-ink-muted">Elective Choices</dt>
                    <dd className="font-medium text-ink">
                      Top {healthData?.academicDefaults.electivePreferenceLimit ?? 3}
                    </dd>
                  </div>
                </dl>
              </Card>
            </div>
          )}
        </section>

        {/* Design System Foundation Preview */}
        <section id="design-system" className="scroll-mt-24 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold text-ink">Design System Foundation</h2>
              <p className="mt-1 text-sm text-ink-muted">
                Reusable tokens, typography, badges, buttons, and full light/dark theme support.
              </p>
            </div>
            <ThemeToggle />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <div className="flex items-center gap-2">
                <Palette className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                <h3 className="font-display text-sm font-bold text-ink">Core Color Palette</h3>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {DESIGN_SWATCHES.map((swatch) => (
                  <div key={swatch.token} className="space-y-1.5">
                    <div className={`h-14 w-full rounded-xl ${swatch.swatchClass}`} />
                    <p className="text-xs font-semibold text-ink">{swatch.name}</p>
                    <p className="text-[11px] text-ink-muted">{swatch.token}</p>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                <h3 className="font-display text-sm font-bold text-ink">UI Primitives Preview</h3>
              </div>
              <div className="mt-4 space-y-4">
                <div className="flex flex-wrap gap-2">
                  <Badge variant="brand">CSBS Dept</Badge>
                  <Badge variant="success">Verified</Badge>
                  <Badge variant="warning">Draft</Badge>
                  <Badge variant="danger">Conflict</Badge>
                  <Badge variant="neutral">Archived</Badge>
                </div>
                <div className="space-y-1">
                  <p className="font-display text-lg font-bold text-ink">
                    Plus Jakarta Sans — Headings
                  </p>
                  <p className="text-sm text-ink-muted">
                    Inter — Clean, high-legibility body typography for dashboards and tables.
                  </p>
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-line bg-surface-subtle p-3 text-xs text-ink-muted">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-brand-600 dark:text-brand-400" />
                  <span>
                    Database credentials remain strictly on the backend — never exposed in browser
                    code.
                  </span>
                </div>
              </div>
            </Card>
          </div>
        </section>

        {/* Roadmap */}
        <section id="roadmap" className="scroll-mt-24 space-y-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-ink">Implementation Roadmap</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Built step by step with testing and beginner-friendly mentoring at every phase.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {ROADMAP_PHASES.map((item) => (
              <Card
                key={item.phase}
                className={
                  item.status === 'active'
                    ? 'border-brand-300 ring-1 ring-brand-200 dark:border-brand-500/50 dark:ring-brand-500/20'
                    : ''
                }
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                    {item.phase}
                  </span>
                  <Badge
                    variant={
                      item.status === 'done'
                        ? 'success'
                        : item.status === 'active'
                          ? 'brand'
                          : 'neutral'
                    }
                  >
                    {item.status === 'done'
                      ? 'Done'
                      : item.status === 'active'
                        ? 'In Progress'
                        : 'Planned'}
                  </Badge>
                </div>
                <p className="mt-3 text-sm font-medium leading-snug text-ink">{item.title}</p>
              </Card>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface/60">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-6 text-xs text-ink-muted sm:flex-row sm:px-6 lg:px-8">
          <p>Smart Campus Utility Hub · Project Owner: Lakshmi G (CSBS)</p>
          <p>Phase 2 Database Integration · React + TypeScript + Express 5 + PostgreSQL 17</p>
        </div>
      </footer>
    </div>
  );
}
