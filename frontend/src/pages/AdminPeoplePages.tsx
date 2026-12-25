import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Download, Plus, Search, UserCheck, UserX, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import {
  ConfirmationModal,
  Modal,
  PageHeader,
  Pagination,
} from '@/components/ui/DashboardPrimitives';
import { InputField } from '@/components/ui/InputField';
import { SelectField } from '@/components/ui/SelectField';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/hooks/useToast';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { API_BASE_URL, apiClient, extractApiError } from '@/services/api';

interface AcademicRefs {
  departments: Array<{ id: string; code: string; name: string }>;
  semesters: Array<{ id: string; label: string }>;
  sections: Array<{ id: string; department_id: string; semester_id: string; name: string }>;
}

interface StudentRow {
  id: string;
  register_number: string;
  full_name: string;
  email: string;
  department_id: string;
  semester_id: string;
  section_id: string;
  department_code: string;
  semester_label: string;
  section_name: string;
  cgpa: number;
  is_elective_eligible: boolean;
  account_status: string;
  is_active: boolean;
}

export function AdminStudentsPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [accountStatus, setAccountStatus] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<StudentRow | null>(null);
  const [rejectTarget, setRejectTarget] = useState<StudentRow | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [cgpaValue, setCgpaValue] = useState('');
  const [eligibleValue, setEligibleValue] = useState(true);
  const [toggleTarget, setToggleTarget] = useState<StudentRow | null>(null);

  const [createForm, setCreateForm] = useState({
    fullName: '',
    email: '',
    registerNumber: '',
    password: '',
    departmentId: '',
    semesterId: '',
    sectionId: '',
    cgpa: '8.00',
  });

  const refsQuery = useQuery({
    queryKey: ['admin-academic-refs'],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: AcademicRefs }>('/admin/academic');
      return data.data;
    },
  });

  const studentsQuery = useQuery({
    queryKey: ['admin-students', page, search, departmentId, accountStatus],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        data: StudentRow[];
        meta: { page: number; totalPages: number; total: number };
      }>('/admin/students', {
        params: {
          page,
          limit: 10,
          search: search || undefined,
          departmentId: departmentId || undefined,
          accountStatus: accountStatus || undefined,
        },
      });
      return data;
    },
  });

  const refs = refsQuery.data;
  const matchingSections = (refs?.sections ?? []).filter(
    (s) => s.department_id === createForm.departmentId && s.semester_id === createForm.semesterId,
  );

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ['admin-students'] });
    await queryClient.invalidateQueries({ queryKey: ['dashboard-admin'] });
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    try {
      await apiClient.post('/admin/students', { ...createForm, cgpa: Number(createForm.cgpa) });
      showToast('Student account created.');
      setCreateOpen(false);
      await refresh();
    } catch (err) {
      showToast(extractApiError(err).message, 'error');
    }
  }

  async function handleUpdateCgpa(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    try {
      await apiClient.patch(`/admin/students/${editing.id}`, {
        cgpa: Number(cgpaValue),
        isElectiveEligible: eligibleValue,
      });
      showToast('Student academic details updated.');
      setEditing(null);
      await refresh();
    } catch (err) {
      showToast(extractApiError(err).message, 'error');
    }
  }

  async function handleApprove(s: StudentRow) {
    try {
      await apiClient.post(`/admin/students/${s.id}/approve`);
      showToast(`Approved ${s.full_name}.`);
      await refresh();
    } catch (err) {
      showToast(extractApiError(err).message, 'error');
    }
  }

  async function handleReject(e: FormEvent) {
    e.preventDefault();
    if (!rejectTarget) return;
    try {
      await apiClient.post(`/admin/students/${rejectTarget.id}/reject`, { reason: rejectReason });
      showToast(`Rejected ${rejectTarget.full_name}.`);
      setRejectTarget(null);
      setRejectReason('');
      await refresh();
    } catch (err) {
      showToast(extractApiError(err).message, 'error');
    }
  }

  async function handleToggleActive() {
    if (!toggleTarget) return;
    try {
      await apiClient.patch(`/admin/students/${toggleTarget.id}`, {
        isActive: !toggleTarget.is_active,
      });
      showToast(toggleTarget.is_active ? 'Account deactivated.' : 'Account activated.');
      setToggleTarget(null);
      await refresh();
    } catch (err) {
      showToast(extractApiError(err).message, 'error');
    }
  }

  return (
    <DashboardLayout>
      <PageHeader
        title="Student Management"
        subtitle="Verify registrations, manage academic CGPA, filter records, and export CSV."
        action={
          <>
            <a href={`${API_BASE_URL}/admin/students/export/csv`} target="_blank" rel="noreferrer">
              <Button variant="outline" size="sm">
                <Download className="h-4 w-4" /> Export CSV
              </Button>
            </a>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Add Student
            </Button>
          </>
        }
      />

      <Card className="mb-5 p-4">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="md:col-span-2">
            <InputField
              id="stu-search"
              label="Search"
              placeholder="Name, register no, or email..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              icon={<Search className="h-4 w-4" />}
            />
          </div>
          <SelectField
            id="stu-dept"
            label="Department"
            placeholder="All departments"
            value={departmentId}
            onChange={(e) => {
              setDepartmentId(e.target.value);
              setPage(1);
            }}
            options={(refs?.departments ?? []).map((d) => ({ value: d.id, label: d.code }))}
          />
          <SelectField
            id="stu-status"
            label="Account Status"
            placeholder="All statuses"
            value={accountStatus}
            onChange={(e) => {
              setAccountStatus(e.target.value);
              setPage(1);
            }}
            options={[
              { value: 'PENDING', label: 'Pending Approval' },
              { value: 'APPROVED', label: 'Approved' },
              { value: 'REJECTED', label: 'Rejected' },
            ]}
          />
        </div>
      </Card>

      {studentsQuery.isLoading ? (
        <Skeleton className="h-72 rounded-2xl" />
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="border-b border-line bg-surface-subtle text-xs text-ink-muted">
                <tr>
                  <th className="px-4 py-3">Reg No</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Dept / Sec</th>
                  <th className="px-4 py-3">CGPA</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(studentsQuery.data?.data ?? []).map((s) => (
                  <tr key={s.id} className="hover:bg-surface-subtle/40">
                    <td className="px-4 py-3 font-semibold text-brand-600 dark:text-brand-400">
                      {s.register_number}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink">{s.full_name}</p>
                      <p className="text-xs text-ink-muted">{s.email}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-muted">
                      {s.department_code}-{s.section_name} · {s.semester_label}
                    </td>
                    <td className="px-4 py-3 font-bold text-ink">{s.cgpa.toFixed(2)}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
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
                        {!s.is_active && <Badge variant="neutral">Inactive</Badge>}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        {s.account_status === 'PENDING' && (
                          <>
                            <Button size="sm" onClick={() => void handleApprove(s)}>
                              <Check className="h-3.5 w-3.5" /> Approve
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => setRejectTarget(s)}>
                              <X className="h-3.5 w-3.5" /> Reject
                            </Button>
                          </>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditing(s);
                            setCgpaValue(s.cgpa.toFixed(2));
                            setEligibleValue(s.is_elective_eligible);
                          }}
                        >
                          Edit CGPA
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setToggleTarget(s)}
                          title={s.is_active ? 'Deactivate' : 'Activate'}
                        >
                          {s.is_active ? (
                            <UserX className="h-4 w-4 text-rose-500" />
                          ) : (
                            <UserCheck className="h-4 w-4 text-emerald-600" />
                          )}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-line px-4 pb-4">
            <Pagination
              page={studentsQuery.data?.meta.page ?? 1}
              totalPages={studentsQuery.data?.meta.totalPages ?? 1}
              total={studentsQuery.data?.meta.total ?? 0}
              onPageChange={setPage}
            />
          </div>
        </Card>
      )}

      {/* Add Student Modal */}
      <Modal open={createOpen} title="Add New Student" onClose={() => setCreateOpen(false)} maxWidth="max-w-xl">
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <InputField id="cs-name" label="Full Name" value={createForm.fullName} onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })} required />
            <InputField id="cs-reg" label="Register Number" value={createForm.registerNumber} onChange={(e) => setCreateForm({ ...createForm, registerNumber: e.target.value.toUpperCase() })} required />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <InputField id="cs-email" label="Email" type="email" value={createForm.email} onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })} required />
            <InputField id="cs-pw" label="Temp Password" type="password" value={createForm.password} onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })} required />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <SelectField id="cs-dept" label="Dept" value={createForm.departmentId} onChange={(e) => setCreateForm({ ...createForm, departmentId: e.target.value, sectionId: '' })} options={(refs?.departments ?? []).map((d) => ({ value: d.id, label: d.code }))} required />
            <SelectField id="cs-sem" label="Semester" value={createForm.semesterId} onChange={(e) => setCreateForm({ ...createForm, semesterId: e.target.value, sectionId: '' })} options={(refs?.semesters ?? []).map((s) => ({ value: s.id, label: s.label }))} required />
            <SelectField id="cs-sec" label="Section" value={createForm.sectionId} onChange={(e) => setCreateForm({ ...createForm, sectionId: e.target.value })} options={matchingSections.map((s) => ({ value: s.id, label: s.name }))} required />
          </div>
          <InputField id="cs-cgpa" label="Initial CGPA" type="number" step="0.01" min={0} max={10} value={createForm.cgpa} onChange={(e) => setCreateForm({ ...createForm, cgpa: e.target.value })} required />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit">Create Student</Button>
          </div>
        </form>
      </Modal>

      {/* Edit CGPA Modal */}
      <Modal open={Boolean(editing)} title={`Update ${editing?.full_name ?? ''}`} onClose={() => setEditing(null)}>
        <form onSubmit={(e) => void handleUpdateCgpa(e)} className="space-y-4">
          <InputField id="edit-cgpa" label="CGPA (0.00 – 10.00)" type="number" step="0.01" min={0} max={10} value={cgpaValue} onChange={(e) => setCgpaValue(e.target.value)} required />
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={eligibleValue} onChange={(e) => setEligibleValue(e.target.checked)} className="h-4 w-4 rounded accent-brand-600" />
            Eligible for Elective Allocation
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button type="submit">Save Changes</Button>
          </div>
        </form>
      </Modal>

      {/* Reject Reason Modal */}
      <Modal open={Boolean(rejectTarget)} title="Reject Registration" onClose={() => setRejectTarget(null)}>
        <form onSubmit={(e) => void handleReject(e)} className="space-y-4">
          <p className="text-sm text-ink-muted">Provide a brief reason for rejecting <strong>{rejectTarget?.full_name}</strong>.</p>
          <InputField id="rej-reason" label="Reason" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} required />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRejectTarget(null)}>Cancel</Button>
            <Button type="submit" className="bg-rose-600 hover:bg-rose-700 text-white">Reject</Button>
          </div>
        </form>
      </Modal>

      <ConfirmationModal
        open={Boolean(toggleTarget)}
        title={toggleTarget?.is_active ? 'Deactivate Student Account?' : 'Activate Student Account?'}
        message={`Are you sure you want to ${toggleTarget?.is_active ? 'deactivate' : 'reactivate'} ${toggleTarget?.full_name ?? ''}?`}
        confirmLabel={toggleTarget?.is_active ? 'Deactivate' : 'Activate'}
        danger={toggleTarget?.is_active}
        onConfirm={() => void handleToggleActive()}
        onClose={() => setToggleTarget(null)}
      />
    </DashboardLayout>
  );
}

/* =========================================================================
 * ADMIN FACULTY PAGE
 * ========================================================================= */
interface FacultyRow {
  id: string;
  employee_code: string;
  full_name: string;
  email: string;
  department_id: string;
  department_code: string;
  designation: string;
  specialization: string | null;
  max_weekly_hours: number;
  assigned_hours: number;
  is_active: boolean;
}

export function AdminFacultyPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    employeeCode: '',
    departmentId: '',
    designation: 'Assistant Professor',
    specialization: '',
    maxWeeklyHours: '18',
  });

  const refsQuery = useQuery({
    queryKey: ['admin-academic-refs'],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: AcademicRefs }>('/admin/academic');
      return data.data;
    },
  });

  const facultyQuery = useQuery({
    queryKey: ['admin-faculty', search],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: FacultyRow[] }>('/admin/faculty', {
        params: { search: search || undefined, limit: 50 },
      });
      return data.data;
    },
  });

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    try {
      await apiClient.post('/admin/faculty', { ...form, maxWeeklyHours: Number(form.maxWeeklyHours) });
      showToast('Faculty account created.');
      setCreateOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['admin-faculty'] });
    } catch (err) {
      showToast(extractApiError(err).message, 'error');
    }
  }

  async function toggleActive(f: FacultyRow) {
    try {
      await apiClient.patch(`/admin/faculty/${f.id}`, { isActive: !f.is_active });
      showToast(f.is_active ? 'Faculty deactivated.' : 'Faculty activated.');
      await queryClient.invalidateQueries({ queryKey: ['admin-faculty'] });
    } catch (err) {
      showToast(extractApiError(err).message, 'error');
    }
  }

  return (
    <DashboardLayout>
      <PageHeader
        title="Faculty Management"
        subtitle="Create faculty accounts, manage departments, and monitor weekly teaching load."
        action={
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Add Faculty
          </Button>
        }
      />

      <div className="mb-4 max-w-sm">
        <InputField id="fac-search" label="Search Faculty" placeholder="Name or employee code..." value={search} onChange={(e) => setSearch(e.target.value)} icon={<Search className="h-4 w-4" />} />
      </div>

      {facultyQuery.isLoading ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-line bg-surface-subtle text-xs text-ink-muted">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Faculty</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Workload</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(facultyQuery.data ?? []).map((f) => (
                <tr key={f.id}>
                  <td className="px-4 py-3 font-semibold text-brand-600 dark:text-brand-400">{f.employee_code}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-ink">{f.full_name}</p>
                    <p className="text-xs text-ink-muted">{f.designation} · {f.email}</p>
                  </td>
                  <td className="px-4 py-3 text-ink-muted">{f.department_code}</td>
                  <td className="px-4 py-3 font-medium text-ink">{f.assigned_hours}/{f.max_weekly_hours} hrs</td>
                  <td className="px-4 py-3"><Badge variant={f.is_active ? 'success' : 'neutral'}>{f.is_active ? 'Active' : 'Inactive'}</Badge></td>
                  <td className="px-4 py-3 text-right">
                    <Button variant="outline" size="sm" onClick={() => void toggleActive(f)}>
                      {f.is_active ? 'Deactivate' : 'Activate'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Modal open={createOpen} title="Create Faculty Account" onClose={() => setCreateOpen(false)} maxWidth="max-w-xl">
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <InputField id="cf-name" label="Full Name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
            <InputField id="cf-code" label="Employee Code" value={form.employeeCode} onChange={(e) => setForm({ ...form, employeeCode: e.target.value.toUpperCase() })} required />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <InputField id="cf-email" label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
            <InputField id="cf-pw" label="Temp Password" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField id="cf-dept" label="Department" value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })} options={(refsQuery.data?.departments ?? []).map((d) => ({ value: d.id, label: d.code }))} required />
            <InputField id="cf-hrs" label="Max Weekly Hours" type="number" min={1} max={40} value={form.maxWeeklyHours} onChange={(e) => setForm({ ...form, maxWeeklyHours: e.target.value })} required />
          </div>
          <InputField id="cf-des" label="Designation" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} required />
          <InputField id="cf-spec" label="Specialization" value={form.specialization} onChange={(e) => setForm({ ...form, specialization: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit">Create Faculty</Button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
