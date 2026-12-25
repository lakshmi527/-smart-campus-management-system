import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  Clock,
  GraduationCap,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChartCard, EmptyState, ErrorState, StatCard } from '@/components/ui/DashboardPrimitives';
import { Skeleton } from '@/components/ui/Skeleton';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { apiClient, extractApiError } from '@/services/api';

interface FacultyDashboardData {
  user: {
    fullName: string;
    email: string;
    facultyProfile?: {
      employeeCode: string;
      departmentCode: string;
      departmentName: string;
      designation: string;
      maxWeeklyHours: number;
    };
  };
  stats: {
    assignedSubjects: number;
    totalStudents: number;
    todayClasses: number;
    weeklyHours: number;
    maxWeeklyHours: number;
    unreadNotifications: number;
  };
  subjects: Array<{
    id: string;
    code: string;
    name: string;
    subject_type: string;
    weekly_hours: number;
    department_code: string;
    semester_label: string;
  }>;
  todayClasses: Array<{
    id: string;
    period_number: number;
    start_time: string;
    subject_code: string;
    subject_name: string;
    room_code: string;
    department_code: string;
    section_name: string;
  }>;
  workloadByDay: Array<{ day: string; periods: number }>;
  electives: Array<{
    id: string;
    code: string;
    title: string;
    seat_capacity: number;
    enrolled_count: number;
    preference_count: number;
  }>;
}

export function FacultyDashboardPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['dashboard-faculty'],
    queryFn: async () => {
      const res = await apiClient.get<{ data: FacultyDashboardData }>('/dashboards/faculty');
      return res.data.data;
    },
  });

  const fp = data?.user.facultyProfile;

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
          <Card className="border-brand-200 bg-gradient-to-br from-brand-600 via-brand-600 to-brand-800 p-6 text-white dark:border-brand-500/30">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1.5">
                <span className="inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
                  {fp ? `${fp.employeeCode} · ${fp.departmentCode}` : 'Faculty Portal'}
                </span>
                <h1 className="font-display text-2xl font-bold sm:text-3xl">
                  Welcome, {data.user.fullName}
                </h1>
                <p className="text-sm text-purple-100/90">
                  {fp ? `${fp.designation} · ${fp.departmentName}` : data.user.email}
                </p>
              </div>
              <Link to="/faculty/schedule">
                <Button variant="secondary" size="sm" className="bg-white text-brand-700 hover:bg-lavender-100">
                  <CalendarClock className="h-4 w-4" />
                  View Teaching Schedule
                </Button>
              </Link>
            </div>
          </Card>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Assigned Subjects"
              value={data.stats.assignedSubjects}
              icon={<BookOpen className="h-5 w-5" />}
            />
            <StatCard
              label="Assigned Students"
              value={data.stats.totalStudents}
              icon={<GraduationCap className="h-5 w-5" />}
              tone="success"
            />
            <StatCard
              label="Today's Classes"
              value={data.stats.todayClasses}
              icon={<CalendarClock className="h-5 w-5" />}
              tone="warning"
            />
            <StatCard
              label="Weekly Load"
              value={`${data.stats.weeklyHours}/${data.stats.maxWeeklyHours}`}
              hint="Assigned vs max hours"
              icon={<Clock className="h-5 w-5" />}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <ChartCard
                title="Weekly Teaching Workload"
                subtitle="Published timetable periods across Monday–Saturday"
              >
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.workloadByDay}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,116,139,0.2)" />
                      <XAxis dataKey="day" stroke="#64748B" fontSize={12} />
                      <YAxis allowDecimals={false} stroke="#64748B" fontSize={12} />
                      <Tooltip />
                      <Bar dataKey="periods" fill="#6D4AFF" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </ChartCard>
            </div>

            <div className="lg:col-span-5">
              <ChartCard
                title="Today's Classes"
                action={
                  <Link
                    to="/faculty/schedule"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400"
                  >
                    Schedule <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                }
              >
                {data.todayClasses.length === 0 ? (
                  <EmptyState
                    title="No classes scheduled today"
                    description="Published classes assigned to you will appear here automatically."
                  />
                ) : (
                  <div className="space-y-2.5">
                    {data.todayClasses.map((cls) => (
                      <div key={cls.id} className="rounded-xl border border-line bg-surface-subtle/60 p-3">
                        <p className="text-sm font-semibold text-ink">
                          P{cls.period_number} ({cls.start_time}) · {cls.subject_code}
                        </p>
                        <p className="text-xs text-ink-muted">
                          {cls.department_code}-{cls.section_name} · Room {cls.room_code}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </ChartCard>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard title="Assigned Subjects">
              {data.subjects.length === 0 ? (
                <EmptyState title="No subjects assigned" description="Contact the admin to assign courses." />
              ) : (
                <div className="space-y-2.5">
                  {data.subjects.map((s) => (
                    <div key={s.id} className="flex items-center justify-between rounded-xl border border-line p-3">
                      <div>
                        <p className="text-sm font-semibold text-ink">
                          {s.code} — {s.name}
                        </p>
                        <p className="text-xs text-ink-muted">
                          {s.department_code} · {s.semester_label} · {s.weekly_hours} hrs/wk
                        </p>
                      </div>
                      <Badge variant={s.subject_type === 'LAB' ? 'warning' : 'brand'}>
                        {s.subject_type}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </ChartCard>

            <ChartCard title="Elective Enrollments">
              {data.electives.length === 0 ? (
                <EmptyState title="No electives coordinated" description="Assigned elective courses will display seat counts here." />
              ) : (
                <div className="space-y-2.5">
                  {data.electives.map((el) => (
                    <div key={el.id} className="rounded-xl border border-line p-3">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-semibold text-ink">
                          {el.code} — {el.title}
                        </p>
                        <Badge variant="brand">
                          {el.enrolled_count}/{el.seat_capacity} seats
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-ink-muted">
                        First-choice preferences: {el.preference_count}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </ChartCard>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
