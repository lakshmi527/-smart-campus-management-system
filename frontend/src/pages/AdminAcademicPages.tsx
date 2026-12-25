import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmationModal, Modal, PageHeader } from '@/components/ui/DashboardPrimitives';
import { InputField } from '@/components/ui/InputField';
import { SelectField } from '@/components/ui/SelectField';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/hooks/useToast';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { apiClient, extractApiError } from '@/services/api';

/* =========================================================================
 * DEPARTMENTS
 * ========================================================================= */
export function AdminDepartmentsPage() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [form, setForm] = useState({ code: '', name: '', description: '' });

  const q = useQuery({
    queryKey: ['admin-departments'],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        data: Array<{
          id: string;
          code: string;
          name: string;
          description: string | null;
          hod_name: string | null;
          student_count: number;
          faculty_count: number;
          subject_count: number;
        }>;
      }>('/admin/departments');
      return data.data;
    },
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await apiClient.post('/admin/departments', form);
      showToast('Department added.');
      setOpen(false);
      setForm({ code: '', name: '', description: '' });
      await qc.invalidateQueries({ queryKey: ['admin-departments'] });
    } catch (err) {
      showToast(extractApiError(err).message, 'error');
    }
  }

  async function remove() {
    if (!deleteId) return;
    try {
      await apiClient.delete(`/admin/departments/${deleteId}`);
      showToast('Department removed.');
      setDeleteId(null);
      await qc.invalidateQueries({ queryKey: ['admin-departments'] });
    } catch (err) {
      showToast(extractApiError(err).message, 'error');
      setDeleteId(null);
    }
  }

  return (
    <DashboardLayout>
      <PageHeader
        title="Departments"
        subtitle="Manage academic departments with dependency-safe deletion."
        action={<Button size="sm" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Add Department</Button>}
      />
      {q.isLoading ? (
        <Skeleton className="h-48 rounded-2xl" />
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {(q.data ?? []).map((d) => (
            <Card key={d.id} interactive className="flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between">
                  <Badge variant="brand">{d.code}</Badge>
                  <button type="button" onClick={() => setDeleteId(d.id)} aria-label="Remove department" className="cursor-pointer rounded p-1 text-ink-muted hover:text-rose-600">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <h3 className="mt-3 font-display text-lg font-bold text-ink">{d.name}</h3>
                <p className="mt-1 text-xs text-ink-muted">{d.description ?? 'Academic department'}</p>
                <p className="mt-2 text-xs text-ink-muted">HOD: {d.hod_name ?? 'Unassigned'}</p>
              </div>
              <div className="flex gap-3 border-t border-line pt-3 text-xs text-ink-muted">
                <span><strong className="text-ink">{d.student_count}</strong> students</span>
                <span><strong className="text-ink">{d.faculty_count}</strong> faculty</span>
                <span><strong className="text-ink">{d.subject_count}</strong> subjects</span>
              </div>
            </Card>
          ))}
        </div>
      )}
      <Modal open={open} title="Add Department" onClose={() => setOpen(false)}>
        <form onSubmit={(e) => void submit(e)} className="space-y-3.5">
          <InputField id="d-code" label="Code" placeholder="e.g., ECE" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} required />
          <InputField id="d-name" label="Department Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <InputField id="d-desc" label="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit">Save</Button>
          </div>
        </form>
      </Modal>
      <ConfirmationModal
        open={Boolean(deleteId)}
        title="Remove Department?"
        message="Departments with enrolled students, faculty, or subjects are protected and cannot be deleted."
        confirmLabel="Remove"
        danger
        onConfirm={() => void remove()}
        onClose={() => setDeleteId(null)}
      />
    </DashboardLayout>
  );
}

/* =========================================================================
 * SUBJECTS
 * ========================================================================= */
export function AdminSubjectsPage() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    code: '',
    name: '',
    departmentId: '',
    semesterId: '',
    subjectType: 'THEORY',
    credits: '3',
    weeklyHours: '4',
    assignedFacultyId: '',
  });

  const refs = useQuery({
    queryKey: ['admin-academic-refs'],
    queryFn: async () => (await apiClient.get<{ data: { departments: Array<{ id: string; code: string }>; semesters: Array<{ id: string; label: string }> } }>('/admin/academic')).data.data,
  });
  const faculty = useQuery({
    queryKey: ['admin-faculty-list'],
    queryFn: async () => (await apiClient.get<{ data: Array<{ id: string; full_name: string; department_code: string }> }>('/admin/faculty?limit=100')).data.data,
  });
  const subjects = useQuery({
    queryKey: ['admin-subjects'],
    queryFn: async () => (await apiClient.get<{ data: Array<{ id: string; code: string; name: string; department_code: string; semester_label: string; subject_type: string; credits: number; weekly_hours: number; faculty_name: string | null }> }>('/admin/subjects')).data.data,
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await apiClient.post('/admin/subjects', {
        ...form,
        credits: Number(form.credits),
        weeklyHours: Number(form.weeklyHours),
        requiresConsecutivePeriods: form.subjectType === 'LAB',
        consecutiveLength: form.subjectType === 'LAB' ? 2 : 1,
        assignedFacultyId: form.assignedFacultyId || null,
      });
      showToast('Subject created.');
      setOpen(false);
      await qc.invalidateQueries({ queryKey: ['admin-subjects'] });
    } catch (err) {
      showToast(extractApiError(err).message, 'error');
    }
  }

  return (
    <DashboardLayout>
      <PageHeader title="Subjects" subtitle="Manage theory, laboratory, and elective subjects." action={<Button size="sm" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Add Subject</Button>} />
      {subjects.isLoading ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="border-b border-line bg-surface-subtle text-xs text-ink-muted">
              <tr><th className="px-4 py-3">Code</th><th className="px-4 py-3">Subject</th><th className="px-4 py-3">Dept</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Hours/wk</th><th className="px-4 py-3">Faculty</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(subjects.data ?? []).map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-semibold text-brand-600 dark:text-brand-400">{s.code}</td>
                  <td className="px-4 py-3 font-medium text-ink">{s.name}</td>
                  <td className="px-4 py-3 text-ink-muted">{s.department_code}</td>
                  <td className="px-4 py-3"><Badge variant={s.subject_type === 'LAB' ? 'warning' : 'brand'}>{s.subject_type}</Badge></td>
                  <td className="px-4 py-3 text-ink">{s.weekly_hours}</td>
                  <td className="px-4 py-3 text-ink-muted">{s.faculty_name ?? 'Unassigned'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <Modal open={open} title="Add Subject" onClose={() => setOpen(false)} maxWidth="max-w-xl">
        <form onSubmit={(e) => void submit(e)} className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <InputField id="sb-code" label="Subject Code" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} required />
            <SelectField id="sb-type" label="Type" value={form.subjectType} onChange={(e) => setForm({ ...form, subjectType: e.target.value })} options={[{ value: 'THEORY', label: 'Theory' }, { value: 'LAB', label: 'Laboratory (2 consecutive)' }, { value: 'ELECTIVE', label: 'Elective' }]} required />
          </div>
          <InputField id="sb-name" label="Subject Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField id="sb-dept" label="Department" value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })} options={(refs.data?.departments ?? []).map((d) => ({ value: d.id, label: d.code }))} required />
            <SelectField id="sb-sem" label="Semester" value={form.semesterId} onChange={(e) => setForm({ ...form, semesterId: e.target.value })} options={(refs.data?.semesters ?? []).map((s) => ({ value: s.id, label: s.label }))} required />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <InputField id="sb-cr" label="Credits" type="number" step="0.5" min={0.5} value={form.credits} onChange={(e) => setForm({ ...form, credits: e.target.value })} required />
            <InputField id="sb-hr" label="Weekly Hours" type="number" min={1} max={12} value={form.weeklyHours} onChange={(e) => setForm({ ...form, weeklyHours: e.target.value })} required />
            <SelectField id="sb-fac" label="Faculty" placeholder="Optional" value={form.assignedFacultyId} onChange={(e) => setForm({ ...form, assignedFacultyId: e.target.value })} options={(faculty.data ?? []).map((f) => ({ value: f.id, label: `${f.full_name} (${f.department_code})` }))} />
          </div>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit">Save Subject</Button></div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}

/* =========================================================================
 * CLASSROOMS
 * ========================================================================= */
export function AdminClassroomsPage() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ roomCode: '', building: 'Academic Block A', floorNumber: '1', roomType: 'LECTURE', capacity: '60' });

  const rooms = useQuery({
    queryKey: ['admin-classrooms'],
    queryFn: async () => (await apiClient.get<{ data: Array<{ id: string; room_code: string; building: string; room_type: string; capacity: number; is_active: boolean }> }>('/admin/classrooms')).data.data,
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await apiClient.post('/admin/classrooms', { ...form, floorNumber: Number(form.floorNumber), capacity: Number(form.capacity) });
      showToast('Classroom added.');
      setOpen(false);
      await qc.invalidateQueries({ queryKey: ['admin-classrooms'] });
    } catch (err) {
      showToast(extractApiError(err).message, 'error');
    }
  }

  return (
    <DashboardLayout>
      <PageHeader title="Classrooms & Labs" subtitle="Manage lecture halls, laboratories, and seating capacities." action={<Button size="sm" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Add Room</Button>} />
      {rooms.isLoading ? (
        <Skeleton className="h-48 rounded-2xl" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(rooms.data ?? []).map((r) => (
            <Card key={r.id} interactive>
              <div className="flex items-center justify-between">
                <Badge variant={r.room_type === 'LAB' ? 'warning' : 'brand'}>{r.room_type}</Badge>
                <Badge variant={r.is_active ? 'success' : 'neutral'}>{r.is_active ? 'Active' : 'Inactive'}</Badge>
              </div>
              <h3 className="mt-3 font-display text-lg font-bold text-ink">{r.room_code}</h3>
              <p className="text-xs text-ink-muted">{r.building}</p>
              <p className="mt-2 text-sm font-medium text-ink">Capacity: {r.capacity} seats</p>
            </Card>
          ))}
        </div>
      )}
      <Modal open={open} title="Add Classroom / Lab" onClose={() => setOpen(false)}>
        <form onSubmit={(e) => void submit(e)} className="space-y-3.5">
          <InputField id="rm-code" label="Room Code" value={form.roomCode} onChange={(e) => setForm({ ...form, roomCode: e.target.value.toUpperCase() })} required />
          <InputField id="rm-bld" label="Building" value={form.building} onChange={(e) => setForm({ ...form, building: e.target.value })} required />
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField id="rm-type" label="Type" value={form.roomType} onChange={(e) => setForm({ ...form, roomType: e.target.value })} options={[{ value: 'LECTURE', label: 'Lecture Hall' }, { value: 'LAB', label: 'Laboratory' }, { value: 'SEMINAR_HALL', label: 'Seminar Hall' }]} required />
            <InputField id="rm-cap" label="Capacity" type="number" min={1} value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} required />
          </div>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit">Save</Button></div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}

/* =========================================================================
 * SETTINGS & AUDIT LOGS
 * ========================================================================= */
export function AdminSettingsPage() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [prefLimit, setPrefLimit] = useState('3');
  const [periodsPerDay, setPeriodsPerDay] = useState('8');

  const academic = useQuery({
    queryKey: ['admin-academic-settings'],
    queryFn: async () => {
      const data = (await apiClient.get<{ data: { settings: Array<{ setting_key: string; setting_value: unknown; description: string | null }> } }>('/admin/academic')).data.data;
      const pLimit = data.settings.find((s) => s.setting_key === 'elective_preference_limit');
      const pDay = data.settings.find((s) => s.setting_key === 'periods_per_day');
      if (pLimit) setPrefLimit(String(pLimit.setting_value));
      if (pDay) setPeriodsPerDay(String(pDay.setting_value));
      return data.settings;
    },
  });

  const logs = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: async () => (await apiClient.get<{ data: Array<{ id: string; action: string; entity_type: string; actor_name: string | null; created_at: string }> }>('/admin/audit-logs')).data.data,
  });

  async function saveSetting(key: string, value: unknown) {
    try {
      await apiClient.put(`/admin/settings/${key}`, { settingValue: value });
      showToast(`Saved ${key}.`);
      await qc.invalidateQueries({ queryKey: ['admin-academic-settings'] });
    } catch (err) {
      showToast(extractApiError(err).message, 'error');
    }
  }

  return (
    <DashboardLayout>
      <PageHeader title="System Settings & Audit Logs" subtitle="Configure campus defaults without editing source code." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <h3 className="font-display text-base font-bold text-ink">Configurable Academic Defaults</h3>
          <div className="flex items-end gap-3">
            <div className="flex-1"><InputField id="st-pref" label="Elective Preference Limit" type="number" min={1} max={10} value={prefLimit} onChange={(e) => setPrefLimit(e.target.value)} /></div>
            <Button onClick={() => void saveSetting('elective_preference_limit', Number(prefLimit))}>Save</Button>
          </div>
          <div className="flex items-end gap-3">
            <div className="flex-1"><InputField id="st-per" label="Periods Per Day" type="number" min={4} max={12} value={periodsPerDay} onChange={(e) => setPeriodsPerDay(e.target.value)} /></div>
            <Button onClick={() => void saveSetting('periods_per_day', Number(periodsPerDay))}>Save</Button>
          </div>
          <div className="border-t border-line pt-3">
            <p className="mb-2 text-xs font-semibold text-ink-muted">All Stored Settings</p>
            <div className="space-y-1.5 text-xs">
              {(academic.data ?? []).map((s) => (
                <div key={s.setting_key} className="flex justify-between gap-2 rounded-lg bg-surface-subtle px-3 py-2">
                  <span className="font-semibold text-ink">{s.setting_key}</span>
                  <span className="truncate text-ink-muted">{JSON.stringify(s.setting_value)}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card className="space-y-3">
          <h3 className="font-display text-base font-bold text-ink">Recent Audit Logs</h3>
          <div className="max-h-96 space-y-2 overflow-y-auto">
            {(logs.data ?? []).map((l) => (
              <div key={l.id} className="rounded-xl bg-surface-subtle/70 p-3 text-xs">
                <p className="font-semibold text-ink">{l.action.replace(/_/g, ' ')}</p>
                <p className="text-ink-muted">{l.actor_name ?? 'System'} · {l.entity_type} · {new Date(l.created_at).toLocaleString()}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </DashboardLayout>
  );
}
