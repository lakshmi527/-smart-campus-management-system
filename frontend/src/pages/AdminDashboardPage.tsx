import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Building2,
  Calendar,
  DoorOpen,
  GraduationCap,
  ListChecks,
  PartyPopper,
  ShieldAlert,
  UserCog,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChartCard, ErrorState, StatCard } from '@/components/ui/DashboardPrimitives';
import { Skeleton } from '@/components/ui/Skeleton';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { apiClient, extractApiError } from '@/services/api';

interface AdminDashboardData {
  user: { fullName: string; email: string };
  stats: {
    totalStudents: number;
    totalFaculty: number;
    totalDepartments: number;
    totalSubjects: number;
    totalClassrooms: number;
    totalElectives: number;
    totalEvents: number;
    totalClubs: number;
    pendingApprovals: number;
    unreadNotifications: number;
  };
  departmentDistribution: Array<{
    department: string;
    students: number;
    faculty: number;
  }>;
  electiveUtilization: Array<{
    code: string;
    title: string;
    capacity: number;
    allocated: number;
    first_choice_demand: number;
  }>;
  eventParticipation: Array<{
    title: string;
    category: string;
    capacity: number;
    registrations: number;
  }>;
  classroomUtilization: Array<{
    room_code: string;
    room_type: string;
    scheduled_periods: number;
  }>;
  timetableStatus: Array<{ status: string; count: number }>;
  recentRegistrations: Array<{
    id: string;
    full_name: string;
    register_number: string;
    department_code: string;
    account_status: string;
    created_at: string;
  }>;
  recentActivities: Array<{
    id: string;
    action: string;
    entity_type: string;
    actor_name: string | null;
    created_at: string;
  }>;
}

export function AdminDashboardPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['dashboard-admin'],
    queryFn: async () => {
      const res = await apiClient.get<{ data: AdminDashboardData }>('/dashboards/admin');
      return res.data.data;
    },
  });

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
              <div className="space-y-1">
                <span className="inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
                  Administrator Control Center
                </span>
                <h1 className="font-display text-2xl font-bold sm:text-3xl">
                  Welcome, {data.user.fullName}
                </h1>
                <p className="text-sm text-purple-100/90">
                  Real-time metrics from PostgreSQL across {data.stats.totalDepartments} departments.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to="/admin/timetables">
                  <Button variant="secondary" size="sm" className="bg-white text-brand-700 hover:bg-lavender-100">
                    <Calendar className="h-4 w-4" />
                    Generate Timetable
                  </Button>
                </Link>
                <Link to="/admin/allocations">
                  <Button variant="outline" size="sm" className="border-white/30 bg-white/10 text-white hover:bg-white/20">
                    <ListChecks className="h-4 w-4" />
                    Run Allocation
                  </Button>
                </Link>
              </div>
            </div>
          </Card>

          {/* Primary KPIs */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Total Students"
              value={data.stats.totalStudents}
              hint={`${data.stats.pendingApprovals} pending approval`}
              icon={<GraduationCap className="h-5 w-5" />}
            />
            <StatCard
              label="Total Faculty"
              value={data.stats.totalFaculty}
              hint={`${data.stats.totalDepartments} departments`}
              icon={<UserCog className="h-5 w-5" />}
              tone="success"
            />
            <StatCard
              label="Subjects & Rooms"
              value={`${data.stats.totalSubjects} / ${data.stats.totalClassrooms}`}
              hint="Active curriculum & spaces"
              icon={<BookOpen className="h-5 w-5" />}
            />
            <StatCard
              label="Pending Approvals"
              value={data.stats.pendingApprovals}
              hint={data.stats.pendingApprovals > 0 ? 'Review in Student Mgmt' : 'All verified'}
              icon={<ShieldAlert className="h-5 w-5" />}
              tone={data.stats.pendingApprovals > 0 ? 'warning' : 'success'}
            />
          </div>

          {/* Secondary Quick Stats */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Departments" value={data.stats.totalDepartments} icon={<Building2 className="h-5 w-5" />} tone="neutral" />
            <StatCard label="Classrooms & Labs" value={data.stats.totalClassrooms} icon={<DoorOpen className="h-5 w-5" />} tone="neutral" />
            <StatCard label="Electives" value={data.stats.totalElectives} icon={<ListChecks className="h-5 w-5" />} tone="neutral" />
            <StatCard label="Events / Clubs" value={`${data.stats.totalEvents} / ${data.stats.totalClubs}`} icon={<PartyPopper className="h-5 w-5" />} tone="neutral" />
          </div>

          {/* Charts */}
          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard
              title="Department Distribution"
              subtitle="Students and faculty count per department"
            >
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.departmentDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,116,139,0.2)" />
                    <XAxis dataKey="department" stroke="#64748B" fontSize={12} />
                    <YAxis allowDecimals={false} stroke="#64748B" fontSize={12} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="students" name="Students" fill="#6D4AFF" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="faculty" name="Faculty" fill="#8B5CF6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard
              title="Elective Capacity vs Demand"
              subtitle="Allocated seats vs first-choice student demand"
            >
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.electiveUtilization}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,116,139,0.2)" />
                    <XAxis dataKey="code" stroke="#64748B" fontSize={11} />
                    <YAxis allowDecimals={false} stroke="#64748B" fontSize={12} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="capacity" name="Capacity" fill="#C4B5FD" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="allocated" name="Allocated" fill="#16A34A" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="first_choice_demand" name="1st Choice" fill="#6D4AFF" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <ChartCard
                title="Recent Student Registrations"
                action={
                  <Link
                    to="/admin/students"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400"
                  >
                    Manage <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                }
              >
                <div className="space-y-2.5">
                  {data.recentRegistrations.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-line p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">{s.full_name}</p>
                        <p className="text-xs text-ink-muted">
                          {s.register_number} · {s.department_code}
                        </p>
                      </div>
                      <Badge
                        variant={
                          s.account_status === 'APPROVED'
                            ? 'success'
                            : s.account_status === 'PENDING'
                              ? 'warning'
                              : 'danger'
                        }
                      >
                        {s.account_status}
                      </Badge>
                    </div>
                  ))}
                </div>
              </ChartCard>
            </div>

            <div className="lg:col-span-6">
              <ChartCard title="Recent Administrative Activity">
                <div className="space-y-2">
                  {data.recentActivities.map((log) => (
                    <div
                      key={log.id}
                      className="flex items-start gap-2.5 rounded-xl bg-surface-subtle/60 p-2.5 text-xs"
                    >
                      <Activity className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-600 dark:text-brand-400" />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-ink">
                          {log.action.replace(/_/g, ' ')}
                        </p>
                        <p className="text-ink-muted">
                          {log.actor_name ?? 'System'} · {log.entity_type} ·{' '}
                          {new Date(log.created_at).toLocaleString()}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </ChartCard>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
