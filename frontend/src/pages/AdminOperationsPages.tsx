import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Calendar,
  Download,
  Play,
  Plus,
  Printer,
  Send,
  Trash2,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChartCard, EmptyState, Modal, PageHeader } from '@/components/ui/DashboardPrimitives';
import { InputField } from '@/components/ui/InputField';
import { SelectField } from '@/components/ui/SelectField';
import { Skeleton } from '@/components/ui/Skeleton';
import { TimetableGrid, type GridEntry, type GridSlot } from '@/components/ui/TimetableGrid';
import { useToast } from '@/hooks/useToast';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { API_BASE_URL, apiClient, extractApiError } from '@/services/api';

/* =========================================================================
 * SMART TIMETABLE GENERATOR
 * ========================================================================= */
export function AdminTimetablePage() {
  const { showToast } = useToast();
  const qc = useQueryClient();

  const [departmentId, setDepartmentId] = useState('');
  const [semesterId, setSemesterId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [generating, setGenerating] = useState(false);
  const [conflicts, setConflicts] = useState<Array<{ code: string; message: string }>>([]);
  const [activeId, setActiveId] = useState<string | null>(null);

  const refs = useQuery({
    queryKey: ['admin-academic-refs'],
    queryFn: async () => (await apiClient.get<{ data: { departments: Array<{ id: string; code: string }>; semesters: Array<{ id: string; label: string }>; sections: Array<{ id: string; department_id: string; semester_id: string; name: string }> } }>('/admin/academic')).data.data,
  });

  const list = useQuery({
    queryKey: ['admin-timetables'],
    queryFn: async () => (await apiClient.get<{ data: Array<{ id: string; title: string; version_number: number; status: string; department_code: string; semester_label: string; section_name: string; entry_count: number }> }>('/timetables')).data.data,
  });

  const detail = useQuery({
    queryKey: ['timetable-detail', activeId],
    enabled: Boolean(activeId),
    queryFn: async () => (await apiClient.get<{ data: { timetable: { id: string; title: string; status: string }; slots: GridSlot[]; entries: GridEntry[] } }>(`/timetables/${activeId}`)).data.data,
  });

  const sections = (refs.data?.sections ?? []).filter(
    (s) => s.department_id === departmentId && s.semester_id === semesterId,
  );

  async function handleGenerate(e: FormEvent) {
    e.preventDefault();
    setConflicts([]);
    setGenerating(true);
    try {
      const res = await apiClient.post('/timetables/generate', {
        departmentId,
        semesterId,
        sectionId,
        saveAsDraft: true,
      });
      showToast(res.data.message);
      setActiveId(res.data.data.timetableId);
      await qc.invalidateQueries({ queryKey: ['admin-timetables'] });
    } catch (err) {
      const parsed = extractApiError(err);
      showToast(parsed.message, 'error');
      const rawData = (err as { response?: { data?: { data?: { conflicts?: Array<{ code: string; message: string }> } } } })?.response?.data?.data?.conflicts;
      if (Array.isArray(rawData)) setConflicts(rawData);
    } finally {
      setGenerating(false);
    }
  }

  async function handlePublish(id: string) {
    try {
      const res = await apiClient.post(`/timetables/${id}/publish`);
      showToast(res.data.message);
      await qc.invalidateQueries({ queryKey: ['admin-timetables'] });
      await qc.invalidateQueries({ queryKey: ['timetable-detail', id] });
    } catch (err) {
      showToast(extractApiError(err).message, 'error');
    }
  }

  async function handleDeleteDraft(id: string) {
    try {
      await apiClient.delete(`/timetables/${id}`);
      showToast('Draft deleted.');
      if (activeId === id) setActiveId(null);
      await qc.invalidateQueries({ queryKey: ['admin-timetables'] });
    } catch (err) {
      showToast(extractApiError(err).message, 'error');
    }
  }

  return (
    <DashboardLayout>
      <PageHeader
        title="Smart Timetable Generator"
        subtitle="Constraint-based backtracking solver (rule-based, conflict-checked, zero AI APIs required)."
      />

      <Card className="mb-6">
        <form onSubmit={(e) => void handleGenerate(e)} className="grid items-end gap-3 md:grid-cols-4">
          <SelectField id="tt-dept" label="Department" value={departmentId} onChange={(e) => { setDepartmentId(e.target.value); setSectionId(''); }} options={(refs.data?.departments ?? []).map((d) => ({ value: d.id, label: d.code }))} required />
          <SelectField id="tt-sem" label="Semester" value={semesterId} onChange={(e) => { setSemesterId(e.target.value); setSectionId(''); }} options={(refs.data?.semesters ?? []).map((s) => ({ value: s.id, label: s.label }))} required />
          <SelectField id="tt-sec" label="Section" value={sectionId} onChange={(e) => setSectionId(e.target.value)} options={sections.map((s) => ({ value: s.id, label: `Section ${s.name}` }))} required />
          <Button type="submit" disabled={generating}>
            <Play className="h-4 w-4" />
            {generating ? 'Solving...' : 'Generate Draft'}
          </Button>
        </form>

        {conflicts.length > 0 && (
          <div className="mt-4 space-y-1.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
            <p className="flex items-center gap-1.5 font-bold"><AlertTriangle className="h-4 w-4" /> Unsatisfied Constraints:</p>
            {conflicts.map((c, idx) => <p key={idx}>• {c.message}</p>)}
          </div>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="h-fit space-y-2.5 lg:col-span-4">
          <h3 className="font-display text-sm font-bold text-ink">Saved Versions</h3>
          {(list.data ?? []).length === 0 ? (
            <p className="text-xs text-ink-muted">No timetables generated yet.</p>
          ) : (
            (list.data ?? []).map((t) => (
              <div
                key={t.id}
                onClick={() => setActiveId(t.id)}
                className={`cursor-pointer rounded-xl border p-3 transition-colors ${activeId === t.id ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-500/15' : 'border-line hover:bg-surface-subtle'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-ink">{t.title}</span>
                  <Badge variant={t.status === 'PUBLISHED' ? 'success' : t.status === 'DRAFT' ? 'warning' : 'neutral'}>{t.status}</Badge>
                </div>
                <p className="mt-1 text-[11px] text-ink-muted">{t.entry_count} periods scheduled</p>
                <div className="mt-2 flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
                  {t.status === 'DRAFT' && (
                    <>
                      <Button size="sm" onClick={() => void handlePublish(t.id)}><Send className="h-3 w-3" /> Publish</Button>
                      <Button size="sm" variant="ghost" onClick={() => void handleDeleteDraft(t.id)}><Trash2 className="h-3.5 w-3.5 text-rose-500" /></Button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </Card>

        <div className="lg:col-span-8">
          {detail.isLoading ? (
            <Skeleton className="h-72 rounded-2xl" />
          ) : detail.data ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-lg font-bold text-ink">{detail.data.timetable.title}</h3>
                <div className="no-print flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print</Button>
                  <a href={`${API_BASE_URL}/timetables/${detail.data.timetable.id}/export/ics`} target="_blank" rel="noreferrer">
                    <Button variant="secondary" size="sm"><Download className="h-4 w-4" /> .ics</Button>
                  </a>
                </div>
              </div>
              <TimetableGrid slots={detail.data.slots} entries={detail.data.entries} />
            </div>
          ) : (
            <EmptyState title="Select or generate a timetable" description="Choose a department, semester, and section above to run the backtracking solver." />
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}

/* =========================================================================
 * ELECTIVE MANAGEMENT
 * ========================================================================= */
export function AdminElectivesPage() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ code: '', title: '', description: '', semesterId: '', seatCapacity: '10', minCgpa: '6.5', preferenceDeadline: '', maxPreferences: '3' });

  const refs = useQuery({
    queryKey: ['admin-academic-refs'],
    queryFn: async () => (await apiClient.get<{ data: { semesters: Array<{ id: string; label: string }> } }>('/admin/academic')).data.data,
  });
  const electives = useQuery({
    queryKey: ['electives-list'],
    queryFn: async () => (await apiClient.get<{ data: Array<{ id: string; code: string; title: string; seat_capacity: number; allocated_count: number; first_choice_count: number; min_cgpa: number; registration_status: string; faculty_name: string | null }> }>('/electives')).data.data,
  });

  async function createElective(e: FormEvent) {
    e.preventDefault();
    try {
      await apiClient.post('/electives', {
        ...form,
        seatCapacity: Number(form.seatCapacity),
        minCgpa: Number(form.minCgpa),
        maxPreferences: Number(form.maxPreferences),
        preferenceDeadline: new Date(form.preferenceDeadline).toISOString(),
        registrationStatus: 'OPEN',
      });
      showToast('Elective created and opened.');
      setOpen(false);
      await qc.invalidateQueries({ queryKey: ['electives-list'] });
    } catch (err) {
      showToast(extractApiError(err).message, 'error');
    }
  }

  async function setStatus(id: string, status: string) {
    try {
      await apiClient.patch(`/electives/${id}`, { registrationStatus: status });
      showToast(`Status updated to ${status}.`);
      await qc.invalidateQueries({ queryKey: ['electives-list'] });
    } catch (err) {
      showToast(extractApiError(err).message, 'error');
    }
  }

  return (
    <DashboardLayout>
      <PageHeader title="Elective Management" subtitle="Create elective subjects, manage seat capacities, and control registration windows." action={<Button size="sm" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Add Elective</Button>} />
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {(electives.data ?? []).map((el) => (
          <Card key={el.id} className="space-y-3">
            <div className="flex items-center justify-between">
              <Badge variant="brand">{el.code}</Badge>
              <Badge variant={el.registration_status === 'OPEN' ? 'success' : el.registration_status === 'PUBLISHED' ? 'brand' : 'neutral'}>{el.registration_status}</Badge>
            </div>
            <h3 className="font-display text-base font-bold text-ink">{el.title}</h3>
            <p className="text-xs text-ink-muted">Seats: {el.allocated_count}/{el.seat_capacity} · Min CGPA: {el.min_cgpa.toFixed(2)} · 1st choices: {el.first_choice_count}</p>
            <div className="flex flex-wrap gap-1.5 border-t border-line pt-3">
              <Button size="sm" variant="outline" onClick={() => void setStatus(el.id, 'OPEN')}>Open</Button>
              <Button size="sm" variant="outline" onClick={() => void setStatus(el.id, 'CLOSED')}>Close</Button>
            </div>
          </Card>
        ))}
      </div>
      <Modal open={open} title="Add Elective Subject" onClose={() => setOpen(false)}>
        <form onSubmit={(e) => void createElective(e)} className="space-y-3.5">
          <InputField id="el-code" label="Code" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} required />
          <InputField id="el-title" label="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          <textarea rows={2} required placeholder="Description..." value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full rounded-xl border border-line bg-surface p-2.5 text-sm text-ink" />
          <SelectField id="el-sem" label="Semester" value={form.semesterId} onChange={(e) => setForm({ ...form, semesterId: e.target.value })} options={(refs.data?.semesters ?? []).map((s) => ({ value: s.id, label: s.label }))} required />
          <div className="grid gap-3 sm:grid-cols-3">
            <InputField id="el-cap" label="Seats" type="number" min={1} value={form.seatCapacity} onChange={(e) => setForm({ ...form, seatCapacity: e.target.value })} required />
            <InputField id="el-cgpa" label="Min CGPA" type="number" step="0.1" min={0} max={10} value={form.minCgpa} onChange={(e) => setForm({ ...form, minCgpa: e.target.value })} required />
            <InputField id="el-max" label="Max Prefs" type="number" min={1} max={10} value={form.maxPreferences} onChange={(e) => setForm({ ...form, maxPreferences: e.target.value })} required />
          </div>
          <InputField id="el-dead" label="Preference Deadline" type="datetime-local" value={form.preferenceDeadline} onChange={(e) => setForm({ ...form, preferenceDeadline: e.target.value })} required />
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit">Create</Button></div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}

/* =========================================================================
 * ELECTIVE ALLOCATION & WAITLISTS
 * ========================================================================= */
export function AdminAllocationsPage() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [semesterId, setSemesterId] = useState('');

  const refs = useQuery({
    queryKey: ['admin-academic-refs'],
    queryFn: async () => {
      const data = (await apiClient.get<{ data: { semesters: Array<{ id: string; label: string; is_current: boolean }> } }>('/admin/academic')).data.data;
      if (!semesterId && data.semesters.length > 0) {
        const cur = data.semesters.find((s) => s.is_current) ?? data.semesters[0];
        setSemesterId(cur.id);
      }
      return data;
    },
  });

  const overview = useQuery({
    queryKey: ['admin-allocations', semesterId],
    enabled: Boolean(semesterId),
    queryFn: async () => (await apiClient.get<{ data: { allocations: Array<{ id: string; register_number: string; student_name: string; department_code: string; elective_code: string; elective_title: string; cgpa_snapshot: number; allocated_rank: number | null; allocation_status: string }>; waitlists: Array<{ id: string; register_number: string; student_name: string; elective_code: string; waitlist_position: number; status: string }> } }>(`/electives/admin/allocations?semesterId=${semesterId}`)).data.data,
  });

  async function runAllocation() {
    try {
      const res = await apiClient.post('/electives/admin/run', { semesterId });
      showToast(res.data.message);
      await qc.invalidateQueries({ queryKey: ['admin-allocations'] });
    } catch (e) {
      showToast(extractApiError(e).message, 'error');
    }
  }

  async function publishResults() {
    try {
      const res = await apiClient.post('/electives/admin/publish', { semesterId });
      showToast(res.data.message);
      await qc.invalidateQueries({ queryKey: ['admin-allocations'] });
    } catch (e) {
      showToast(extractApiError(e).message, 'error');
    }
  }

  async function cancelAllocation(id: string) {
    try {
      const res = await apiClient.post(`/electives/admin/allocations/${id}/cancel`);
      showToast(res.data.message);
      await qc.invalidateQueries({ queryKey: ['admin-allocations'] });
    } catch (e) {
      showToast(extractApiError(e).message, 'error');
    }
  }

  return (
    <DashboardLayout>
      <PageHeader
        title="Elective Allocation"
        subtitle="CGPA-descending fair allocation with deterministic tie-breaking & automatic waitlist promotion."
        action={
          <>
            <a href={`${API_BASE_URL}/electives/admin/export/csv`} target="_blank" rel="noreferrer">
              <Button variant="outline" size="sm"><Download className="h-4 w-4" /> CSV</Button>
            </a>
            <Button size="sm" onClick={() => void runAllocation()} disabled={!semesterId}>
              <Play className="h-4 w-4" /> Run Allocation
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void publishResults()} disabled={!semesterId}>
              <Send className="h-4 w-4" /> Publish Results
            </Button>
          </>
        }
      />

      <div className="mb-4 max-w-xs">
        <SelectField id="alloc-sem" label="Semester Round" value={semesterId} onChange={(e) => setSemesterId(e.target.value)} options={(refs.data?.semesters ?? []).map((s) => ({ value: s.id, label: s.label }))} />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="overflow-x-auto p-0 lg:col-span-8">
          <div className="border-b border-line px-4 py-3 font-display text-sm font-bold text-ink">
            Allocated Students ({overview.data?.allocations.length ?? 0})
          </div>
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead className="border-b border-line bg-surface-subtle text-xs text-ink-muted">
              <tr><th className="px-4 py-2.5">Reg No</th><th className="px-4 py-2.5">Student</th><th className="px-4 py-2.5">CGPA</th><th className="px-4 py-2.5">Elective</th><th className="px-4 py-2.5">Status</th><th className="px-4 py-2.5 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(overview.data?.allocations ?? []).map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-2.5 font-semibold text-brand-600 dark:text-brand-400">{a.register_number}</td>
                  <td className="px-4 py-2.5 text-ink">{a.student_name}</td>
                  <td className="px-4 py-2.5 font-semibold text-ink">{a.cgpa_snapshot.toFixed(2)}</td>
                  <td className="px-4 py-2.5 text-ink">{a.elective_code}</td>
                  <td className="px-4 py-2.5"><Badge variant={a.allocation_status === 'CANCELLED' ? 'danger' : 'success'}>{a.allocation_status}</Badge></td>
                  <td className="px-4 py-2.5 text-right">
                    {a.allocation_status !== 'CANCELLED' && (
                      <Button variant="ghost" size="sm" onClick={() => void cancelAllocation(a.id)}>Cancel</Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card className="h-fit space-y-2.5 lg:col-span-4">
          <h3 className="font-display text-sm font-bold text-ink">Waitlist Queue ({overview.data?.waitlists.length ?? 0})</h3>
          {(overview.data?.waitlists ?? []).length === 0 ? (
            <p className="text-xs text-ink-muted">No students currently waitlisted.</p>
          ) : (
            (overview.data?.waitlists ?? []).map((w) => (
              <div key={w.id} className="flex items-center justify-between rounded-xl border border-line p-2.5 text-xs">
                <div>
                  <p className="font-semibold text-ink">{w.student_name}</p>
                  <p className="text-ink-muted">{w.register_number} · {w.elective_code}</p>
                </div>
                <Badge variant={w.status === 'PROMOTED' ? 'success' : 'warning'}>#{w.waitlist_position} {w.status}</Badge>
              </div>
            ))
          )}
        </Card>
      </div>
    </DashboardLayout>
  );
}

/* =========================================================================
 * REPORTS & ANALYTICS
 * ========================================================================= */
export function AdminReportsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-reports'],
    queryFn: async () => (await apiClient.get<{
      data: {
        departmentSummary: Array<{ code: string; name: string; student_count: number; faculty_count: number; avg_cgpa: number }>;
        facultyWorkload: Array<{ full_name: string; assigned_hours: number; max_weekly_hours: number }>;
        electiveDemand: Array<{ code: string; seat_capacity: number; filled_seats: number; first_choice_demand: number }>;
        eventParticipation: Array<{ title: string; registered_count: number; max_participants: number }>;
        clubMembership: Array<{ name: string; members: number; pending: number }>;
      };
    }>('/reports/overview')).data.data,
  });

  return (
    <DashboardLayout>
      <PageHeader
        title="Reports & Analytics"
        subtitle="Real-time PostgreSQL analytics across departments, electives, faculty workload, and events."
        action={
          <>
            <Button variant="outline" size="sm" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print PDF</Button>
            <a href={`${API_BASE_URL}/reports/export/departments`} target="_blank" rel="noreferrer">
              <Button size="sm"><Download className="h-4 w-4" /> Export CSV</Button>
            </a>
          </>
        }
      />

      {isLoading || !data ? (
        <Skeleton className="h-80 rounded-2xl" />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard title="Department Student & Faculty Summary">
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.departmentSummary}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,116,139,0.2)" />
                    <XAxis dataKey="code" stroke="#64748B" fontSize={12} />
                    <YAxis stroke="#64748B" fontSize={12} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="student_count" name="Students" fill="#6D4AFF" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="faculty_count" name="Faculty" fill="#8B5CF6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard title="Elective Demand vs Filled Seats">
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.electiveDemand}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,116,139,0.2)" />
                    <XAxis dataKey="code" stroke="#64748B" fontSize={11} />
                    <YAxis stroke="#64748B" fontSize={12} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="seat_capacity" name="Capacity" fill="#DDD6FE" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="filled_seats" name="Filled" fill="#16A34A" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="first_choice_demand" name="1st Choice" fill="#6D4AFF" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>

          <Card className="overflow-x-auto p-0">
            <div className="flex items-center gap-2 border-b border-line px-4 py-3 font-display text-sm font-bold text-ink">
              <Calendar className="h-4 w-4 text-brand-600" /> Event Participation Breakdown
            </div>
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="border-b border-line bg-surface-subtle text-xs text-ink-muted">
                <tr><th className="px-4 py-2.5">Event</th><th className="px-4 py-2.5">Registered</th><th className="px-4 py-2.5">Capacity</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.eventParticipation.map((e, i) => (
                  <tr key={i}>
                    <td className="px-4 py-2.5 font-medium text-ink">{e.title}</td>
                    <td className="px-4 py-2.5 font-bold text-brand-600 dark:text-brand-400">{e.registered_count}</td>
                    <td className="px-4 py-2.5 text-ink-muted">{e.max_participants}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}
    </DashboardLayout>
  );
}
