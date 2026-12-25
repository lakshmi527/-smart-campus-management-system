import { CalendarClock, Layers3, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { CampusLogo } from '@/components/brand/CampusLogo';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

const HIGHLIGHTS = [
  {
    icon: CalendarClock,
    title: 'Smart Academic Timetables',
    desc: 'Conflict-checked schedules tailored for departments, faculty, and sections.',
  },
  {
    icon: Layers3,
    title: 'Fair Elective Allocation',
    desc: 'Transparent CGPA-based preference ranking with automatic waitlist handling.',
  },
  {
    icon: ShieldCheck,
    title: 'Role-Secured Campus Hub',
    desc: 'Dedicated portals for Students, Faculty, and Administrators.',
  },
];

export function AuthSplitLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-canvas text-ink lg:grid lg:grid-cols-12">
      {/* Left Brand Panel */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-brand-800 via-brand-700 to-brand-900 p-10 text-white lg:col-span-5 lg:flex xl:p-14">
        {/* Subtle geometric ambient rings */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/8 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 -left-20 h-80 w-80 rounded-full bg-brand-400/20 blur-3xl"
        />

        <div className="relative z-10">
          <CampusLogo size="lg" inverted />
        </div>

        <div className="relative z-10 my-10 space-y-6">
          {/* Calm original campus-network SVG illustration */}
          <div className="rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-sm">
            <svg
              viewBox="0 0 360 150"
              fill="none"
              aria-hidden="true"
              className="h-auto w-full"
              xmlns="http://www.w3.org/2000/svg"
            >
              <rect x="20" y="96" width="320" height="36" rx="10" fill="white" fillOpacity="0.12" />
              <rect x="44" y="54" width="60" height="78" rx="8" fill="white" fillOpacity="0.22" />
              <rect
                x="122"
                y="28"
                width="116"
                height="104"
                rx="10"
                fill="white"
                fillOpacity="0.28"
              />
              <path d="M112 36L180 8L248 36H112Z" fill="white" fillOpacity="0.34" />
              <rect x="256" y="60" width="60" height="72" rx="8" fill="white" fillOpacity="0.22" />
              <rect x="142" y="52" width="18" height="18" rx="4" fill="white" fillOpacity="0.45" />
              <rect x="171" y="52" width="18" height="18" rx="4" fill="white" fillOpacity="0.45" />
              <rect x="200" y="52" width="18" height="18" rx="4" fill="white" fillOpacity="0.45" />
              <rect x="166" y="90" width="28" height="42" rx="6" fill="white" fillOpacity="0.42" />
              <rect x="60" y="72" width="12" height="12" rx="3" fill="white" fillOpacity="0.4" />
              <rect x="78" y="72" width="12" height="12" rx="3" fill="white" fillOpacity="0.4" />
              <rect x="272" y="78" width="12" height="12" rx="3" fill="white" fillOpacity="0.4" />
              <rect x="290" y="78" width="12" height="12" rx="3" fill="white" fillOpacity="0.4" />
              <circle cx="308" cy="24" r="6" fill="#DDD6FE" />
              <circle cx="52" cy="30" r="4" fill="#C4B5FD" />
            </svg>
          </div>

          <div className="space-y-2">
            <h1 className="font-display text-3xl font-bold leading-tight text-white">
              One unified portal for campus excellence.
            </h1>
            <p className="text-sm leading-relaxed text-purple-100/85">
              Sign in to access your personalized academic schedule, elective choices, campus
              events, and notifications.
            </p>
          </div>

          <ul className="space-y-3.5 pt-2">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.title} className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15">
                    <Icon className="h-4 w-4 text-purple-100" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">{item.title}</p>
                    <p className="text-xs leading-relaxed text-purple-100/80">{item.desc}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <p className="relative z-10 text-xs text-purple-200/80">
          Smart Campus Utility Hub · Department of CSBS
        </p>
      </aside>

      {/* Right Form Panel */}
      <main className="flex min-h-screen flex-col lg:col-span-7">
        <header className="flex items-center justify-between px-6 py-5 sm:px-10">
          <div className="lg:hidden">
            <CampusLogo size="sm" />
          </div>
          <div className="ml-auto flex items-center gap-3">
            {import.meta.env.DEV && (
              <a
                href="/system-health"
                className="text-xs font-medium text-ink-muted underline-offset-4 hover:text-brand-600 hover:underline"
              >
                System Health
              </a>
            )}
            <ThemeToggle />
          </div>
        </header>

        <div className="flex flex-1 items-center justify-center px-6 pb-12 pt-4 sm:px-10">
          <div className="w-full max-w-md">{children}</div>
        </div>
      </main>
    </div>
  );
}
