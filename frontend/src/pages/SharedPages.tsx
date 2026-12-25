import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Calendar,
  Check,
  CheckCheck,
  Download,
  MapPin,
  Plus,
  Search,
  Send,
  User,
  Users,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState, Modal, PageHeader } from '@/components/ui/DashboardPrimitives';
import { InputField } from '@/components/ui/InputField';
import { SelectField } from '@/components/ui/SelectField';
import { Skeleton } from '@/components/ui/Skeleton';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { API_BASE_URL, apiClient, extractApiError } from '@/services/api';

/* =========================================================================
 * NOTIFICATIONS PAGE (All Roles + Admin Broadcast)
 * ========================================================================= */
interface NotificationRow {
  id: string;
  title: string;
  message: string;
  notification_type: string;
  related_url: string | null;
  is_read: boolean;
  created_at: string;
}

export function NotificationsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [targetRole, setTargetRole] = useState('ALL');

  const query = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        data: { items: NotificationRow[]; unreadCount: number };
      }>('/notifications');
      return data.data;
    },
  });

  async function markRead(id: string) {
    try {
      await apiClient.patch(`/notifications/${id}/read`);
      await queryClient.invalidateQueries({ queryKey: ['notifications'] });
    } catch (e) {
      showToast(extractApiError(e).message, 'error');
    }
  }

  async function markAll() {
    try {
      await apiClient.post('/notifications/read-all');
      await queryClient.invalidateQueries({ queryKey: ['notifications'] });
      showToast('All notifications marked as read.');
    } catch (e) {
      showToast(extractApiError(e).message, 'error');
    }
  }

  async function handleBroadcast(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await apiClient.post('/notifications/broadcast', { title, message, targetRole });
      showToast(res.data.message);
      setTitle('');
      setMessage('');
      setBroadcastOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['notifications'] });
    } catch (err) {
      showToast(extractApiError(err).message, 'error');
    }
  }

  return (
    <DashboardLayout>
      <PageHeader
        title="Notifications"
        subtitle={`${query.data?.unreadCount ?? 0} unread alerts`}
        action={
          <>
            {(query.data?.unreadCount ?? 0) > 0 && (
              <Button variant="outline" size="sm" onClick={() => void markAll()}>
                <CheckCheck className="h-4 w-4" />
                Mark all read
              </Button>
            )}
            {user?.role === 'ADMIN' && (
              <Button size="sm" onClick={() => setBroadcastOpen(true)}>
                <Send className="h-4 w-4" />
                Send Announcement
              </Button>
            )}
          </>
        }
      />

      {query.isLoading ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : query.isError ? (
        <ErrorState message={extractApiError(query.error).message} onRetry={() => void query.refetch()} />
      ) : (query.data?.items ?? []).length === 0 ? (
        <EmptyState title="No notifications yet" description="Important campus updates will appear here." />
      ) : (
        <div className="space-y-3">
          {(query.data?.items ?? []).map((n) => (
            <Card
              key={n.id}
              className={`p-4 ${!n.is_read ? 'border-brand-300 bg-brand-50/40 dark:border-brand-500/40 dark:bg-brand-500/10' : ''}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-600 dark:bg-brand-500/20 dark:text-brand-300">
                    <Bell className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-ink">{n.title}</h3>
                      <Badge variant="neutral">{n.notification_type}</Badge>
                      {!n.is_read && <Badge variant="brand">Unread</Badge>}
                    </div>
                    <p className="mt-1 text-sm text-ink-muted">{n.message}</p>
                    <p className="mt-1 text-[11px] text-ink-muted">
                      {new Date(n.created_at).toLocaleString()}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {n.related_url && (
                    <Link to={n.related_url}>
                      <Button variant="ghost" size="sm">Open</Button>
                    </Link>
                  )}
                  {!n.is_read && (
                    <Button variant="outline" size="sm" onClick={() => void markRead(n.id)}>
                      <Check className="h-3.5 w-3.5" />
                      Read
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={broadcastOpen} title="Send Campus Announcement" onClose={() => setBroadcastOpen(false)}>
        <form onSubmit={(e) => void handleBroadcast(e)} className="space-y-4">
          <InputField id="ann-title" label="Title" value={title} onChange={(e) => setTitle(e.target.value)} required />
          <div className="space-y-1.5">
            <label htmlFor="ann-msg" className="block text-sm font-medium text-ink">Message</label>
            <textarea
              id="ann-msg"
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              required
              className="w-full rounded-xl border border-line bg-surface p-3 text-sm text-ink focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
          <SelectField
            id="ann-target"
            label="Recipients"
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
            options={[
              { value: 'ALL', label: 'All Approved Users' },
              { value: 'STUDENT', label: 'All Students' },
              { value: 'FACULTY', label: 'All Faculty' },
            ]}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setBroadcastOpen(false)}>Cancel</Button>
            <Button type="submit">Send Notification</Button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}

/* =========================================================================
 * PROFILE PAGE (All Roles — safe personal details only)
 * ========================================================================= */
export function ProfilePage() {
  const { refreshSession } = useAuth();
  const { showToast } = useToast();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [initialized, setInitialized] = useState(false);

  const profileQuery = useQuery({
    queryKey: ['my-profile'],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        data: {
          user: {
            fullName: string;
            email: string;
            phone: string | null;
            role: string;
            studentProfile?: {
              registerNumber: string;
              departmentName: string;
              semesterLabel: string;
              sectionName: string;
              cgpa: number;
              isElectiveEligible: boolean;
            };
            facultyProfile?: {
              employeeCode: string;
              departmentName: string;
              designation: string;
              specialization: string | null;
            };
          };
          notificationPreferences: Record<string, boolean>;
        };
      }>('/profile');
      if (!initialized) {
        setFullName(data.data.user.fullName);
        setPhone(data.data.user.phone ?? '');
        setInitialized(true);
      }
      return data.data;
    },
  });

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    try {
      await apiClient.patch('/profile', { fullName: fullName.trim(), phone: phone.trim() || null });
      await refreshSession();
      await profileQuery.refetch();
      showToast('Profile updated successfully.');
    } catch (err) {
      showToast(extractApiError(err).message, 'error');
    }
  }

  const u = profileQuery.data?.user;

  return (
    <DashboardLayout>
      <PageHeader
        title="My Profile"
        subtitle="Update your permitted personal details. Academic records such as CGPA and role are read-only."
        action={<ThemeToggle />}
      />

      {profileQuery.isLoading || !u ? (
        <Skeleton className="h-72 rounded-2xl" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="space-y-4 lg:col-span-7">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-600 text-lg font-bold text-white">
                <User className="h-6 w-6" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-ink">{u.fullName}</h2>
                <p className="text-xs text-ink-muted">
                  {u.email} · {u.role}
                </p>
              </div>
            </div>

            <form onSubmit={(e) => void handleSave(e)} className="space-y-4 pt-2">
              <InputField id="prof-name" label="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
              <InputField id="prof-phone" label="Phone Number" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Optional" />
              <div className="flex flex-wrap gap-2">
                <Button type="submit">Save Changes</Button>
                <Link to="/change-password">
                  <Button variant="outline">Change Password</Button>
                </Link>
              </div>
            </form>
          </Card>

          <Card className="space-y-3 lg:col-span-5">
            <h3 className="font-display text-base font-bold text-ink">Academic Information</h3>
            <p className="text-xs text-ink-muted">Managed strictly by your campus administrator.</p>
            {u.studentProfile ? (
              <dl className="space-y-2.5 pt-2 text-sm">
                <div className="flex justify-between"><dt className="text-ink-muted">Register No</dt><dd className="font-semibold text-ink">{u.studentProfile.registerNumber}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-muted">Department</dt><dd className="font-semibold text-ink">{u.studentProfile.departmentName}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-muted">Semester</dt><dd className="font-semibold text-ink">{u.studentProfile.semesterLabel}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-muted">Section</dt><dd className="font-semibold text-ink">{u.studentProfile.sectionName}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-muted">CGPA</dt><dd className="font-bold text-brand-600 dark:text-brand-400">{u.studentProfile.cgpa.toFixed(2)}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-muted">Elective Eligibility</dt><dd><Badge variant={u.studentProfile.isElectiveEligible ? 'success' : 'warning'}>{u.studentProfile.isElectiveEligible ? 'Eligible' : 'Pending'}</Badge></dd></div>
              </dl>
            ) : u.facultyProfile ? (
              <dl className="space-y-2.5 pt-2 text-sm">
                <div className="flex justify-between"><dt className="text-ink-muted">Employee Code</dt><dd className="font-semibold text-ink">{u.facultyProfile.employeeCode}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-muted">Department</dt><dd className="font-semibold text-ink">{u.facultyProfile.departmentName}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-muted">Designation</dt><dd className="font-semibold text-ink">{u.facultyProfile.designation}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-muted">Specialization</dt><dd className="font-semibold text-ink">{u.facultyProfile.specialization ?? '—'}</dd></div>
              </dl>
            ) : (
              <p className="text-sm text-ink-muted">System Administrator Account</p>
            )}
          </Card>
        </div>
      )}
    </DashboardLayout>
  );
}

/* =========================================================================
 * EVENTS PAGE (Shared — Role-aware create, register, cancel, participants)
 * ========================================================================= */
interface EventRow {
  id: string;
  title: string;
  description: string;
  category: string;
  organizer_name: string;
  venue: string;
  start_at: string;
  end_at: string;
  registration_deadline: string;
  max_participants: number;
  status: string;
  registered_count: number;
  my_registration_status: string | null;
}

export function EventsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const canManage = user?.role === 'ADMIN' || user?.role === 'FACULTY';

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [participantsEvent, setParticipantsEvent] = useState<EventRow | null>(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'Workshop',
    organizerName: '',
    venue: '',
    startAt: '',
    endAt: '',
    registrationDeadline: '',
    maxParticipants: '60',
  });

  const eventsQuery = useQuery({
    queryKey: ['events', search, category],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: EventRow[] }>('/events', {
        params: { search: search || undefined, category: category || undefined },
      });
      return data.data;
    },
  });

  const participantsQuery = useQuery({
    queryKey: ['event-participants', participantsEvent?.id],
    enabled: Boolean(participantsEvent && canManage),
    queryFn: async () => {
      const { data } = await apiClient.get<{
        data: Array<{ id: string; full_name: string; email: string; register_number: string | null; status: string }>;
      }>(`/events/${participantsEvent!.id}/participants`);
      return data.data;
    },
  });

  async function handleRegister(eventId: string) {
    try {
      const res = await apiClient.post(`/events/${eventId}/register`);
      showToast(res.data.message);
      await queryClient.invalidateQueries({ queryKey: ['events'] });
    } catch (e) {
      showToast(extractApiError(e).message, 'error');
    }
  }

  async function handleCancel(eventId: string) {
    try {
      await apiClient.post(`/events/${eventId}/cancel`);
      showToast('Registration cancelled.');
      await queryClient.invalidateQueries({ queryKey: ['events'] });
    } catch (e) {
      showToast(extractApiError(e).message, 'error');
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    try {
      await apiClient.post('/events', {
        ...form,
        maxParticipants: Number(form.maxParticipants),
        startAt: new Date(form.startAt).toISOString(),
        endAt: new Date(form.endAt).toISOString(),
        registrationDeadline: new Date(form.registrationDeadline).toISOString(),
      });
      showToast('Event created successfully.');
      setCreateOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['events'] });
    } catch (err) {
      showToast(extractApiError(err).message, 'error');
    }
  }

  async function markAttendance(regId: string, status: string) {
    if (!participantsEvent) return;
    try {
      await apiClient.patch(`/events/${participantsEvent.id}/participants/${regId}`, { status });
      await participantsQuery.refetch();
      showToast('Attendance updated.');
    } catch (e) {
      showToast(extractApiError(e).message, 'error');
    }
  }

  return (
    <DashboardLayout>
      <PageHeader
        title="Campus Events"
        subtitle="Discover workshops, hackathons, seminars, and cultural activities."
        action={
          canManage && (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              Create Event
            </Button>
          )
        }
      />

      <div className="mb-5 flex flex-wrap gap-3">
        <div className="min-w-[220px] flex-1">
          <InputField
            id="event-search"
            label="Search Events"
            placeholder="Search by title or venue..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            icon={<Search className="h-4 w-4" />}
          />
        </div>
        <div className="w-52">
          <SelectField
            id="event-cat"
            label="Category"
            placeholder="All categories"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            options={['Technical', 'Cultural', 'Sports', 'Workshop', 'Hackathon', 'Seminar', 'Bootcamp', 'Competition'].map((c) => ({
              value: c,
              label: c,
            }))}
          />
        </div>
      </div>

      {eventsQuery.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2"><Skeleton className="h-48 rounded-2xl" /><Skeleton className="h-48 rounded-2xl" /></div>
      ) : (eventsQuery.data ?? []).length === 0 ? (
        <EmptyState title="No matching events" description="Try clearing your filters or check back later." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {(eventsQuery.data ?? []).map((ev) => {
            const full = ev.registered_count >= ev.max_participants;
            const isRegistered = ev.my_registration_status === 'REGISTERED';
            return (
              <Card key={ev.id} interactive className="flex flex-col justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="brand">{ev.category}</Badge>
                      <Badge variant={ev.status === 'UPCOMING' ? 'success' : ev.status === 'CANCELLED' ? 'danger' : 'neutral'}>
                        {ev.status}
                      </Badge>
                    </div>
                    <span className="text-xs font-medium text-ink-muted">
                      {ev.registered_count}/{ev.max_participants} seats
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-lg font-bold text-ink">{ev.title}</h3>
                  <p className="mt-1 text-sm text-ink-muted">{ev.description}</p>
                  <div className="mt-3 space-y-1 text-xs text-ink-muted">
                    <p className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-brand-600" />
                      {new Date(ev.start_at).toLocaleString()}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-brand-600" />
                      {ev.venue} · By {ev.organizer_name}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
                  {ev.status === 'UPCOMING' && !isRegistered && (
                    <Button size="sm" disabled={full} onClick={() => void handleRegister(ev.id)}>
                      {full ? 'Full' : 'Register Now'}
                    </Button>
                  )}
                  {isRegistered && ev.status === 'UPCOMING' && (
                    <>
                      <Badge variant="success">Registered</Badge>
                      <Button variant="outline" size="sm" onClick={() => void handleCancel(ev.id)}>
                        Cancel RSVP
                      </Button>
                    </>
                  )}
                  {canManage && (
                    <>
                      <Button variant="secondary" size="sm" onClick={() => setParticipantsEvent(ev)}>
                        <Users className="h-3.5 w-3.5" />
                        Participants
                      </Button>
                      <a
                        href={`${API_BASE_URL}/events/${ev.id}/participants/export/csv`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Button variant="ghost" size="sm">
                          <Download className="h-3.5 w-3.5" />
                          CSV
                        </Button>
                      </a>
                    </>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={createOpen} title="Create Campus Event" onClose={() => setCreateOpen(false)} maxWidth="max-w-xl">
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-3.5">
          <InputField id="ev-title" label="Event Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          <div className="space-y-1">
            <label htmlFor="ev-desc" className="block text-sm font-medium text-ink">Description</label>
            <textarea
              id="ev-desc"
              rows={3}
              required
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-xl border border-line bg-surface p-3 text-sm text-ink"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField
              id="ev-category"
              label="Category"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              options={['Technical', 'Cultural', 'Sports', 'Workshop', 'Hackathon', 'Seminar', 'Bootcamp', 'Competition'].map((c) => ({ value: c, label: c }))}
              required
            />
            <InputField id="ev-org" label="Organizer" value={form.organizerName} onChange={(e) => setForm({ ...form, organizerName: e.target.value })} required />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <InputField id="ev-venue" label="Venue" value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} required />
            <InputField id="ev-max" label="Max Participants" type="number" min={1} value={form.maxParticipants} onChange={(e) => setForm({ ...form, maxParticipants: e.target.value })} required />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <InputField id="ev-start" label="Start Time" type="datetime-local" value={form.startAt} onChange={(e) => setForm({ ...form, startAt: e.target.value })} required />
            <InputField id="ev-end" label="End Time" type="datetime-local" value={form.endAt} onChange={(e) => setForm({ ...form, endAt: e.target.value })} required />
            <InputField id="ev-dead" label="Deadline" type="datetime-local" value={form.registrationDeadline} onChange={(e) => setForm({ ...form, registrationDeadline: e.target.value })} required />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit">Publish Event</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(participantsEvent)} title={`Participants — ${participantsEvent?.title ?? ''}`} onClose={() => setParticipantsEvent(null)} maxWidth="max-w-2xl">
        {(participantsQuery.data ?? []).length === 0 ? (
          <p className="py-6 text-center text-sm text-ink-muted">No registrations yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-xs text-ink-muted">
                <tr><th className="py-2">Name</th><th>Reg No</th><th>Status</th><th className="text-right">Action</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(participantsQuery.data ?? []).map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 font-medium text-ink">{p.full_name}</td>
                    <td className="text-xs text-ink-muted">{p.register_number ?? 'Staff'}</td>
                    <td><Badge variant={p.status === 'ATTENDED' ? 'success' : p.status === 'CANCELLED' ? 'danger' : 'brand'}>{p.status}</Badge></td>
                    <td className="text-right">
                      {p.status !== 'ATTENDED' && (
                        <Button size="sm" variant="outline" onClick={() => void markAttendance(p.id, 'ATTENDED')}>
                          Mark Attended
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}

/* =========================================================================
 * CLUBS PAGE (Shared — Join/Leave, Member Approvals, Announcements)
 * ========================================================================= */
interface ClubRow {
  id: string;
  name: string;
  category: string;
  description: string;
  coordinator_name: string | null;
  meeting_schedule: string | null;
  member_count: number;
  my_status: string | null;
}

export function ClubsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const canManage = user?.role === 'ADMIN' || user?.role === 'FACULTY';

  const [createOpen, setCreateOpen] = useState(false);
  const [activeClub, setActiveClub] = useState<ClubRow | null>(null);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [clubForm, setClubForm] = useState({ name: '', category: 'Technical', description: '', meetingSchedule: '' });

  const clubsQuery = useQuery({
    queryKey: ['clubs'],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: ClubRow[] }>('/clubs');
      return data.data;
    },
  });

  const membersQuery = useQuery({
    queryKey: ['club-members', activeClub?.id],
    enabled: Boolean(activeClub && canManage),
    queryFn: async () => {
      const { data } = await apiClient.get<{
        data: Array<{ id: string; full_name: string; register_number: string | null; status: string }>;
      }>(`/clubs/${activeClub!.id}/members`);
      return data.data;
    },
  });

  const annQuery = useQuery({
    queryKey: ['club-ann', activeClub?.id],
    enabled: Boolean(activeClub),
    queryFn: async () => {
      const { data } = await apiClient.get<{
        data: Array<{ id: string; title: string; body: string; author_name: string | null; created_at: string }>;
      }>(`/clubs/${activeClub!.id}/announcements`);
      return data.data;
    },
  });

  async function joinClub(id: string) {
    try {
      const res = await apiClient.post(`/clubs/${id}/join`);
      showToast(res.data.message);
      await queryClient.invalidateQueries({ queryKey: ['clubs'] });
    } catch (e) {
      showToast(extractApiError(e).message, 'error');
    }
  }

  async function leaveClub(id: string) {
    try {
      await apiClient.delete(`/clubs/${id}/leave`);
      showToast('Left club.');
      await queryClient.invalidateQueries({ queryKey: ['clubs'] });
    } catch (e) {
      showToast(extractApiError(e).message, 'error');
    }
  }

  async function reviewMember(membershipId: string, status: 'APPROVED' | 'REJECTED') {
    if (!activeClub) return;
    try {
      await apiClient.patch(`/clubs/${activeClub.id}/members/${membershipId}`, { status });
      await membersQuery.refetch();
      await queryClient.invalidateQueries({ queryKey: ['clubs'] });
      showToast(`Membership ${status.toLowerCase()}.`);
    } catch (e) {
      showToast(extractApiError(e).message, 'error');
    }
  }

  async function postAnnouncement(e: FormEvent) {
    e.preventDefault();
    if (!activeClub) return;
    try {
      await apiClient.post(`/clubs/${activeClub.id}/announcements`, { title: annTitle, body: annBody });
      setAnnTitle('');
      setAnnBody('');
      await annQuery.refetch();
      showToast('Announcement posted.');
    } catch (err) {
      showToast(extractApiError(err).message, 'error');
    }
  }

  async function createClub(e: FormEvent) {
    e.preventDefault();
    try {
      await apiClient.post('/clubs', clubForm);
      setCreateOpen(false);
      setClubForm({ name: '', category: 'Technical', description: '', meetingSchedule: '' });
      await queryClient.invalidateQueries({ queryKey: ['clubs'] });
      showToast('Club created.');
    } catch (err) {
      showToast(extractApiError(err).message, 'error');
    }
  }

  return (
    <DashboardLayout>
      <PageHeader
        title="Campus Clubs"
        subtitle="Connect with student communities, workshops, and faculty coordinators."
        action={
          user?.role === 'ADMIN' && (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              Create Club
            </Button>
          )
        }
      />

      {clubsQuery.isLoading ? (
        <Skeleton className="h-56 rounded-2xl" />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {(clubsQuery.data ?? []).map((club) => (
            <Card key={club.id} interactive className="flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="brand">{club.category}</Badge>
                  <span className="text-xs text-ink-muted">{club.member_count} members</span>
                </div>
                <h3 className="mt-3 font-display text-lg font-bold text-ink">{club.name}</h3>
                <p className="mt-1 text-sm text-ink-muted">{club.description}</p>
                <p className="mt-3 text-xs text-ink-muted">
                  Coordinator: {club.coordinator_name ?? 'TBA'}
                </p>
                {club.meeting_schedule && (
                  <p className="text-xs text-ink-muted">Meets: {club.meeting_schedule}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
                {!club.my_status && (
                  <Button size="sm" onClick={() => void joinClub(club.id)}>Join Club</Button>
                )}
                {club.my_status === 'PENDING' && <Badge variant="warning">Pending</Badge>}
                {club.my_status === 'APPROVED' && (
                  <>
                    <Badge variant="success">Member</Badge>
                    <Button variant="ghost" size="sm" onClick={() => void leaveClub(club.id)}>Leave</Button>
                  </>
                )}
                <Button variant="outline" size="sm" onClick={() => setActiveClub(club)}>
                  {canManage ? 'Manage' : 'Updates'}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={createOpen} title="Create Campus Club" onClose={() => setCreateOpen(false)}>
        <form onSubmit={(e) => void createClub(e)} className="space-y-3.5">
          <InputField id="club-name" label="Club Name" value={clubForm.name} onChange={(e) => setClubForm({ ...clubForm, name: e.target.value })} required />
          <InputField id="club-cat" label="Category" value={clubForm.category} onChange={(e) => setClubForm({ ...clubForm, category: e.target.value })} required />
          <InputField id="club-sched" label="Meeting Schedule" value={clubForm.meetingSchedule} onChange={(e) => setClubForm({ ...clubForm, meetingSchedule: e.target.value })} />
          <textarea
            rows={3}
            required
            placeholder="Club mission and activities..."
            value={clubForm.description}
            onChange={(e) => setClubForm({ ...clubForm, description: e.target.value })}
            className="w-full rounded-xl border border-line bg-surface p-3 text-sm text-ink"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit">Create</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(activeClub)} title={activeClub?.name ?? 'Club'} onClose={() => setActiveClub(null)} maxWidth="max-w-2xl">
        <div className="space-y-6">
          <div>
            <h4 className="mb-2 text-sm font-bold text-ink">Announcements</h4>
            {canManage && (
              <form onSubmit={(e) => void postAnnouncement(e)} className="mb-4 space-y-2 rounded-xl bg-surface-subtle p-3">
                <InputField id="ca-title" label="Post Update" placeholder="Announcement title" value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} required />
                <textarea rows={2} placeholder="Details..." value={annBody} onChange={(e) => setAnnBody(e.target.value)} required className="w-full rounded-xl border border-line bg-surface p-2.5 text-sm text-ink" />
                <Button type="submit" size="sm">Post</Button>
              </form>
            )}
            <div className="space-y-2">
              {(annQuery.data ?? []).map((a) => (
                <div key={a.id} className="rounded-xl border border-line p-3">
                  <p className="text-sm font-semibold text-ink">{a.title}</p>
                  <p className="mt-1 text-xs text-ink-muted">{a.body}</p>
                </div>
              ))}
              {(annQuery.data ?? []).length === 0 && <p className="text-xs text-ink-muted">No announcements yet.</p>}
            </div>
          </div>

          {canManage && (
            <div>
              <h4 className="mb-2 text-sm font-bold text-ink">Members &amp; Requests</h4>
              <div className="space-y-2">
                {(membersQuery.data ?? []).map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-2 rounded-xl border border-line p-2.5 text-sm">
                    <div>
                      <p className="font-medium text-ink">{m.full_name}</p>
                      <p className="text-xs text-ink-muted">{m.register_number ?? 'Faculty'}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={m.status === 'APPROVED' ? 'success' : m.status === 'PENDING' ? 'warning' : 'danger'}>{m.status}</Badge>
                      {m.status === 'PENDING' && (
                        <>
                          <Button size="sm" onClick={() => void reviewMember(m.id, 'APPROVED')}>Approve</Button>
                          <Button size="sm" variant="outline" onClick={() => void reviewMember(m.id, 'REJECTED')}>Reject</Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </Modal>
    </DashboardLayout>
  );
}
