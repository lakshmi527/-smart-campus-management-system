import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Bell,
  CalendarClock,
  GraduationCap,
  Layers,
  ListChecks,
  PartyPopper,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChartCard, EmptyState, ErrorState, StatCard } from '@/components/ui/DashboardPrimitives';
import { Skeleton } from '@/components/ui/Skeleton';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { apiClient, extractApiError } from '@/services/api';

interface StudentDashboardData {
  user: {
    fullName: string;
    email: string;
    studentProfile?: {
      registerNumber: string;
      departmentCode: string;
      departmentName: string;
      semesterNumber: number;
      semesterLabel: string;
      sectionName: string;
      cgpa: number;
      isElectiveEligible: boolean;
    };
  };
  stats: {
    cgpa: number;
    todayClassCount: number;
    weeklyClassCount: number;
    registeredEventsCount: number;
    clubCount: number;
    unreadNotifications: number;
  };
  todayClasses: Array<{
    id: string;
    period_number: number;
    start_time: string;
    end_time: string;
    subject_code: string;
    subject_name: string;
    subject_type: string;
    faculty_name: string;
    room_code: string;
  }>;
  availableElectives: Array<{
    id: string;
    code: string;
    title: string;
    seat_capacity: number;
    filled_seats: number;
    registration_status: string;
    faculty_name: string | null;
  }>;
  allocation: {
    elective_code: string;
    elective_title: string;
    allocation_status: string;
    faculty_name: string | null;
  } | null;
  waitlists: Array<{
    id: string;
    elective_code: string;
    elective_title: string;
    waitlist_position: number;
  }>;
  upcomingEvents: Array<{
    id: string;
    title: string;
    category: string;
    venue: string;
    start_at: string;
    is_registered: boolean;
  }>;
  clubs: Array<{ id: string; name: string; category: string; status: string }>;
  recentNotifications: Array<{ id: string; title: string; message: string; is_read: boolean }>;
}

export function StudentDashboardPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['dashboard-student'],
    queryFn: async () => {
      const res = await apiClient.get<{ data: StudentDashboardData }>('/dashboards/student');
      return res.data.data;
    },
  });

  const sp = data?.user.studentProfile;

  return (
    <DashboardLayout>
      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-32 rounded-2xl" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-28 rounded-2xl" />
          </div>
        </div>
      ) : isError || !data ? (
        <ErrorState message={extractApiError(error).message} onRetry={() => void refetch()} />
      ) : (
        <div className="space-y-6">
          {/* Welcome Banner */}
          <Card className="overflow-hidden border-brand-200 bg-gradient-to-br from-brand-600 via-brand-600 to-brand-800 p-6 text-white dark:border-brand-500/30">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1.5">
                <span className="inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
                  {sp ? `${sp.registerNumber} · ${sp.departmentCode}-${sp.sectionName}` : 'Student Portal'}
                </span>
                <h1 className="font-display text-2xl font-bold sm:text-3xl">
                  Welcome back, {data.user.fullName}
                </h1>
                <p className="text-sm text-purple-100/90">
                  {sp ? `${sp.departmentName} · ${sp.semesterLabel}` : data.user.email}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to="/student/timetable">
                  <Button variant="secondary" size="sm" className="bg-white text-brand-700 hover:bg-lavender-100">
                    <CalendarClock className="h-4 w-4" />
                    My Timetable
                  </Button>
                </Link>
                <Link to="/student/electives">
                  <Button variant="outline" size="sm" className="border-white/30 bg-white/10 text-white hover:bg-white/20">
                    <ListChecks className="h-4 w-4" />
                    Rank Electives
                  </Button>
                </Link>
              </div>
            </div>
          </Card>

          {/* KPI Grid */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Current CGPA"
              value={data.stats.cgpa.toFixed(2)}
              hint={sp?.isElectiveEligible ? 'Eligible for electives' : 'Pending verification'}
              icon={<GraduationCap className="h-5 w-5" />}
            />
            <StatCard
              label="Today's Classes"
              value={data.stats.todayClassCount}
              hint={`${data.stats.weeklyClassCount} weekly periods`}
              icon={<CalendarClock className="h-5 w-5" />}
              tone="success"
            />
            <StatCard
              label="Registered Events"
              value={data.stats.registeredEventsCount}
              hint="Upcoming campus RSVPs"
              icon={<PartyPopper className="h-5 w-5" />}
              tone="warning"
            />
            <StatCard
              label="Active Clubs"
              value={data.stats.clubCount}
              hint={`${data.stats.unreadNotifications} unread alerts`}
              icon={<Users className="h-5 w-5" />}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Today's Classes */}
            <div className="lg:col-span-7">
              <ChartCard
                title="Today's Classes"
                subtitle="Published timetable periods for your section"
                action={
                  <Link
                    to="/student/timetable"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400"
                  >
                    Full timetable <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                }
              >
                {data.todayClasses.length === 0 ? (
                  <EmptyState
                    title="No published classes for today"
                    description="Once your administrator publishes your section timetable, today's classes will appear here."
                  />
                ) : (
                  <div className="space-y-2.5">
                    {data.todayClasses.map((cls) => (
                      <div
                        key={cls.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-subtle/60 p-3.5"
                      >
                        <div className="flex items-center gap-3">
                          <div className="rounded-lg bg-brand-100 px-2.5 py-1.5 text-center text-xs font-bold text-brand-700 dark:bg-brand-500/20 dark:text-brand-200">
                            <div>P{cls.period_number}</div>
                            <div className="text-[10px] font-medium">{cls.start_time}</div>
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-ink">
                              {cls.subject_code} — {cls.subject_name}
                            </p>
                            <p className="text-xs text-ink-muted">
                              {cls.faculty_name} · Room {cls.room_code}
                            </p>
                          </div>
                        </div>
                        <Badge variant={cls.subject_type === 'LAB' ? 'warning' : 'brand'}>
                          {cls.subject_type}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </ChartCard>
            </div>

            {/* Elective Allocation & Waitlists */}
            <div className="space-y-6 lg:col-span-5">
              <ChartCard
                title="Elective Allocation Status"
                subtitle="Your latest semester allocation result"
                action={
                  <Link
                    to="/student/allocations"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400"
                  >
                    Details <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                }
              >
                {data.allocation ? (
                  <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="success">{data.allocation.allocation_status}</Badge>
                      <Layers className="h-4 w-4 text-emerald-600" />
                    </div>
                    <p className="font-display text-base font-bold text-ink">
                      {data.allocation.elective_code} — {data.allocation.elective_title}
                    </p>
                    <p className="text-xs text-ink-muted">
                      Faculty: {data.allocation.faculty_name ?? 'To be assigned'}
                    </p>
                  </div>
                ) : data.waitlists.length > 0 ? (
                  <div className="space-y-2">
                    {data.waitlists.map((w) => (
                      <div
                        key={w.id}
                        className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-500/30 dark:bg-amber-500/10"
                      >
                        <div>
                          <p className="text-sm font-semibold text-ink">{w.elective_code}</p>
                          <p className="text-xs text-ink-muted">{w.elective_title}</p>
                        </div>
                        <Badge variant="warning">Waitlist #{w.waitlist_position}</Badge>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    title="No allocation published yet"
                    description="Submit your Top 3 elective preferences before the deadline."
                    action={
                      <Link to="/student/electives">
                        <Button size="sm">Select Electives</Button>
                      </Link>
                    }
                  />
                )}
              </ChartCard>

              <ChartCard
                title="Recent Notifications"
                action={
                  <Link
                    to="/notifications"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400"
                  >
                    All <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                }
              >
                {data.recentNotifications.length === 0 ? (
                  <p className="py-4 text-center text-xs text-ink-muted">You are all caught up!</p>
                ) : (
                  <div className="space-y-2">
                    {data.recentNotifications.slice(0, 3).map((n) => (
                      <div
                        key={n.id}
                        className="flex items-start gap-2.5 rounded-xl bg-surface-subtle p-3"
                      >
                        <Bell className="mt-0.5 h-4 w-4 shrink-0 text-brand-600 dark:text-brand-400" />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-ink">{n.title}</p>
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-ink-muted">{n.message}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </ChartCard>
            </div>
          </div>

          {/* Upcoming Events & Clubs */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <ChartCard
                title="Upcoming Campus Events"
                action={
                  <Link
                    to="/student/events"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400"
                  >
                    Browse all <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                }
              >
                {data.upcomingEvents.length === 0 ? (
                  <EmptyState title="No upcoming events" description="Check back soon for new campus events." />
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {data.upcomingEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="rounded-xl border border-line bg-surface-subtle/50 p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="brand">{ev.category}</Badge>
                          {ev.is_registered && <Badge variant="success">Registered</Badge>}
                        </div>
                        <p className="mt-2 font-display text-sm font-bold text-ink">{ev.title}</p>
                        <p className="mt-1 text-xs text-ink-muted">
                          {ev.venue} · {new Date(ev.start_at).toLocaleDateString()}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </ChartCard>
            </div>

            <div className="lg:col-span-5">
              <ChartCard
                title="My Clubs"
                action={
                  <Link
                    to="/student/clubs"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400"
                  >
                    Explore <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                }
              >
                {data.clubs.length === 0 ? (
                  <EmptyState
                    title="No club memberships yet"
                    description="Join campus clubs to attend workshops and hackathons."
                    action={
                      <Link to="/student/clubs">
                        <Button variant="secondary" size="sm">Browse Clubs</Button>
                      </Link>
                    }
                  />
                ) : (
                  <div className="space-y-2.5">
                    {data.clubs.map((club) => (
                      <div
                        key={club.id}
                        className="flex items-center justify-between rounded-xl border border-line bg-surface-subtle/50 p-3"
                      >
                        <div>
                          <p className="text-sm font-semibold text-ink">{club.name}</p>
                          <p className="text-xs text-ink-muted">{club.category}</p>
                        </div>
                        <Badge variant={club.status === 'APPROVED' ? 'success' : 'warning'}>
                          {club.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </ChartCard>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
