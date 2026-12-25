import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, PageHeader } from '@/components/ui/DashboardPrimitives';
import { Skeleton } from '@/components/ui/Skeleton';
import { TimetableGrid, type GridEntry, type GridSlot } from '@/components/ui/TimetableGrid';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { apiClient } from '@/services/api';

export function FacultySchedulePage() {
  const { data, isLoading } = useQuery({
    queryKey: ['faculty-schedule'],
    queryFn: async () => {
      const res = await apiClient.get<{ data: { slots: GridSlot[]; entries: GridEntry[] } }>(
        '/timetables/my-faculty',
      );
      return res.data.data;
    },
  });

  return (
    <DashboardLayout>
      <PageHeader
        title="My Teaching Schedule"
        subtitle="Published classes across all departments and sections"
        action={
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print
          </Button>
        }
      />
      {isLoading ? (
        <Skeleton className="h-72 rounded-2xl" />
      ) : (data?.entries ?? []).length === 0 ? (
        <EmptyState title="No classes published yet" description="Once timetables are published, your teaching grid appears here." />
      ) : (
        <TimetableGrid slots={data!.slots} entries={data!.entries} />
      )}
    </DashboardLayout>
  );
}

export function FacultySubjectsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['faculty-subjects'],
    queryFn: async () => {
      const res = await apiClient.get<{
        data: Array<{
          id: string;
          code: string;
          name: string;
          subject_type: string;
          credits: number;
          weekly_hours: number;
          department_code: string;
          semester_label: string;
          student_count: number;
        }>;
      }>('/faculty/subjects');
      return res.data.data;
    },
  });

  return (
    <DashboardLayout>
      <PageHeader title="Assigned Subjects" subtitle="Courses you are teaching this semester." />
      {isLoading ? (
        <Skeleton className="h-48 rounded-2xl" />
      ) : (data ?? []).length === 0 ? (
        <EmptyState title="No subjects assigned" description="Contact the administrator to assign courses." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {(data ?? []).map((s) => (
            <Card key={s.id} interactive>
              <div className="flex items-center justify-between">
                <Badge variant="brand">{s.code}</Badge>
                <Badge variant={s.subject_type === 'LAB' ? 'warning' : 'neutral'}>{s.subject_type}</Badge>
              </div>
              <h3 className="mt-2 font-display text-lg font-bold text-ink">{s.name}</h3>
              <p className="mt-1 text-xs text-ink-muted">
                {s.department_code} · {s.semester_label}
              </p>
              <div className="mt-3 flex flex-wrap gap-4 text-xs text-ink-muted">
                <span>Credits: <strong className="text-ink">{s.credits}</strong></span>
                <span>Hours/wk: <strong className="text-ink">{s.weekly_hours}</strong></span>
                <span>Students: <strong className="text-ink">{s.student_count}</strong></span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}

export function FacultyStudentsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['faculty-students'],
    queryFn: async () => {
      const res = await apiClient.get<{
        data: Array<{
          id: string;
          register_number: string;
          full_name: string;
          email: string;
          department_code: string;
          semester_label: string;
          section_name: string;
          cgpa: number;
        }>;
      }>('/faculty/students');
      return res.data.data;
    },
  });

  return (
    <DashboardLayout>
      <PageHeader title="My Students" subtitle="Students enrolled in departments and semesters you teach." />
      {isLoading ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : (data ?? []).length === 0 ? (
        <EmptyState title="No students assigned" description="Students appear here once subjects are assigned to you." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-line bg-surface-subtle text-xs text-ink-muted">
              <tr>
                <th className="px-4 py-3">Reg No</th>
                <th className="px-4 py-3">Student Name</th>
                <th className="px-4 py-3">Dept / Section</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">CGPA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(data ?? []).map((s) => (
                <tr key={s.id} className="hover:bg-surface-subtle/40">
                  <td className="px-4 py-3 font-semibold text-brand-600 dark:text-brand-400">{s.register_number}</td>
                  <td className="px-4 py-3 font-medium text-ink">{s.full_name}</td>
                  <td className="px-4 py-3 text-ink-muted">{s.department_code}-{s.section_name}</td>
                  <td className="px-4 py-3 text-ink-muted">{s.email}</td>
                  <td className="px-4 py-3 font-semibold text-ink">{s.cgpa.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </DashboardLayout>
  );
}

export function FacultyElectivesPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['faculty-electives'],
    queryFn: async () => {
      const res = await apiClient.get<{
        data: Array<{
          elective_code: string;
          elective_title: string;
          register_number: string | null;
          student_name: string | null;
          department_code: string | null;
          cgpa: number | null;
          allocation_status: string | null;
        }>;
      }>('/faculty/elective-students');
      return res.data.data;
    },
  });

  return (
    <DashboardLayout>
      <PageHeader title="Elective Enrollments" subtitle="Students allocated to electives you coordinate." />
      {isLoading ? (
        <Skeleton className="h-56 rounded-2xl" />
      ) : (data ?? []).length === 0 ? (
        <EmptyState title="No elective allocations yet" description="Allocated students will appear here after allocation runs." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-line bg-surface-subtle text-xs text-ink-muted">
              <tr>
                <th className="px-4 py-3">Elective</th>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Reg No</th>
                <th className="px-4 py-3">Dept</th>
                <th className="px-4 py-3">CGPA</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(data ?? []).map((r, i) => (
                <tr key={i}>
                  <td className="px-4 py-3 font-medium text-ink">{r.elective_code} — {r.elective_title}</td>
                  <td className="px-4 py-3 text-ink">{r.student_name ?? 'No students allocated yet'}</td>
                  <td className="px-4 py-3 text-ink-muted">{r.register_number ?? '—'}</td>
                  <td className="px-4 py-3 text-ink-muted">{r.department_code ?? '—'}</td>
                  <td className="px-4 py-3 text-ink">{r.cgpa !== null ? r.cgpa.toFixed(2) : '—'}</td>
                  <td className="px-4 py-3">
                    {r.allocation_status ? <Badge variant="success">{r.allocation_status}</Badge> : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </DashboardLayout>
  );
}
