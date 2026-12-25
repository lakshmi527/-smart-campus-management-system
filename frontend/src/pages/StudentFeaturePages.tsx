import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Calendar, Download, Printer } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, PageHeader } from '@/components/ui/DashboardPrimitives';
import { Skeleton } from '@/components/ui/Skeleton';
import { TimetableGrid, type GridEntry, type GridSlot } from '@/components/ui/TimetableGrid';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { API_BASE_URL, apiClient, extractApiError } from '@/services/api';

/* =========================================================================
 * STUDENT TIMETABLE PAGE
 * ========================================================================= */
export function StudentTimetablePage() {
  const { data, isLoading } = useQuery({
    queryKey: ['student-timetable'],
    queryFn: async () => {
      const res = await apiClient.get<{
        data: {
          timetable: { id: string; title: string; published_at: string } | null;
          slots: GridSlot[];
          entries: GridEntry[];
        };
      }>('/timetables/my-student');
      return res.data.data;
    },
  });

  return (
    <DashboardLayout>
      <PageHeader
        title="My Timetable"
        subtitle={data?.timetable?.title ?? 'Published weekly class schedule'}
        action={
          data?.timetable && (
            <>
              <Button variant="outline" size="sm" onClick={() => window.print()}>
                <Printer className="h-4 w-4" />
                Print / PDF
              </Button>
              <a href={`${API_BASE_URL}/timetables/${data.timetable.id}/export/ics`} target="_blank" rel="noreferrer">
                <Button size="sm">
                  <Download className="h-4 w-4" />
                  Export .ics
                </Button>
              </a>
            </>
          )
        }
      />

      {isLoading ? (
        <Skeleton className="h-80 rounded-2xl" />
      ) : !data?.timetable ? (
        <EmptyState
          title="No published timetable yet"
          description="Ask your department administrator to generate and publish your section timetable."
        />
      ) : (
        <TimetableGrid slots={data.slots} entries={data.entries} />
      )}
    </DashboardLayout>
  );
}

/* =========================================================================
 * STUDENT ELECTIVE SELECTION PAGE
 * ========================================================================= */
interface ElectiveCardRow {
  id: string;
  code: string;
  title: string;
  description: string;
  semester_id: string;
  faculty_name: string | null;
  seat_capacity: number;
  allocated_count: number;
  min_cgpa: number;
  registration_status: string;
  preference_deadline: string;
  max_preferences: number;
}

export function StudentElectivesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [seeded, setSeeded] = useState(false);

  const electivesQuery = useQuery({
    queryKey: ['electives-list'],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: ElectiveCardRow[] }>('/electives');
      return data.data;
    },
  });

  const myPrefsQuery = useQuery({
    queryKey: ['my-elective-prefs'],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        data: { preferences: Array<{ elective_id: string; preference_rank: number }> };
      }>('/electives/my-preferences');
      if (!seeded && data.data.preferences.length > 0) {
        setSelectedIds(data.data.preferences.map((p) => p.elective_id));
        setSeeded(true);
      }
      return data.data;
    },
  });

  const electives = electivesQuery.data ?? [];
  const maxLimit = electives[0]?.max_preferences ?? 3;
  const semesterId = electives[0]?.semester_id;

  function toggleElective(id: string) {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= maxLimit) {
        showToast(`You can rank at most ${maxLimit} preferences.`, 'info');
        return prev;
      }
      return [...prev, id];
    });
  }

  function move(index: number, delta: -1 | 1) {
    const next = index + delta;
    if (next < 0 || next >= selectedIds.length) return;
    const copy = [...selectedIds];
    [copy[index], copy[next]] = [copy[next], copy[index]];
    setSelectedIds(copy);
  }

  async function submitPreferences() {
    if (!semesterId || selectedIds.length === 0) return;
    try {
      const res = await apiClient.put('/electives/my-preferences', {
        semesterId,
        electiveIds: selectedIds,
      });
      showToast(res.data.message);
      await queryClient.invalidateQueries({ queryKey: ['my-elective-prefs'] });
    } catch (e) {
      showToast(extractApiError(e).message, 'error');
    }
  }

  return (
    <DashboardLayout>
      <PageHeader
        title="Elective Selection"
        subtitle={`Rank up to Top ${maxLimit} electives in priority order. Your CGPA: ${user?.studentProfile?.cgpa.toFixed(2) ?? '—'}`}
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-8">
          {electivesQuery.isLoading ? (
            <Skeleton className="h-52 rounded-2xl sm:col-span-2" />
          ) : (
            electives.map((el) => {
              const rankIdx = selectedIds.indexOf(el.id);
              const seatsLeft = Math.max(0, el.seat_capacity - el.allocated_count);
              const isOpen = el.registration_status === 'OPEN';
              return (
                <Card
                  key={el.id}
                  interactive
                  className={rankIdx >= 0 ? 'border-brand-500 ring-2 ring-brand-200 dark:ring-brand-500/30' : ''}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="brand">{el.code}</Badge>
                    <Badge variant={isOpen ? 'success' : 'neutral'}>{el.registration_status}</Badge>
                  </div>
                  <h3 className="mt-2 font-display text-base font-bold text-ink">{el.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">{el.description}</p>
                  <div className="mt-3 space-y-1 text-xs text-ink-muted">
                    <p>Faculty: {el.faculty_name ?? 'TBA'}</p>
                    <p>Seats available: {seatsLeft} / {el.seat_capacity} · Min CGPA: {el.min_cgpa.toFixed(2)}</p>
                    <p>Deadline: {new Date(el.preference_deadline).toLocaleDateString()}</p>
                  </div>
                  <div className="mt-4">
                    <Button
                      size="sm"
                      variant={rankIdx >= 0 ? 'secondary' : 'primary'}
                      disabled={!isOpen}
                      onClick={() => toggleElective(el.id)}
                    >
                      {rankIdx >= 0 ? `Selected (#${rankIdx + 1}) — Remove` : 'Add to Ranking'}
                    </Button>
                  </div>
                </Card>
              );
            })
          )}
        </div>

        <Card className="h-fit space-y-4 lg:col-span-4">
          <h3 className="font-display text-base font-bold text-ink">
            My Ranked Choices ({selectedIds.length}/{maxLimit})
          </h3>
          {selectedIds.length === 0 ? (
            <p className="text-xs text-ink-muted">Click "Add to Ranking" on any open elective card.</p>
          ) : (
            <div className="space-y-2">
              {selectedIds.map((id, idx) => {
                const el = electives.find((x) => x.id === id);
                if (!el) return null;
                return (
                  <div key={id} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-subtle p-2.5">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-brand-600 dark:text-brand-400">#{idx + 1} · {el.code}</p>
                      <p className="truncate text-xs text-ink">{el.title}</p>
                    </div>
                    <div className="flex gap-1">
                      <button type="button" onClick={() => move(idx, -1)} aria-label="Move up" className="cursor-pointer rounded p-1 hover:bg-surface">
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" onClick={() => move(idx, 1)} aria-label="Move down" className="cursor-pointer rounded p-1 hover:bg-surface">
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <Button
            className="w-full"
            disabled={selectedIds.length === 0 || myPrefsQuery.isLoading}
            onClick={() => void submitPreferences()}
          >
            Submit Preferences
          </Button>
        </Card>
      </div>
    </DashboardLayout>
  );
}

/* =========================================================================
 * STUDENT ALLOCATIONS PAGE
 * ========================================================================= */
export function StudentAllocationsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['my-elective-prefs'],
    queryFn: async () => {
      const res = await apiClient.get<{
        data: {
          allocation: {
            code: string;
            title: string;
            description: string;
            faculty_name: string | null;
            allocated_rank: number | null;
            allocation_status: string;
            cgpa_snapshot: number;
          } | null;
          waitlists: Array<{ id: string; code: string; title: string; waitlist_position: number }>;
        };
      }>('/electives/my-preferences');
      return res.data.data;
    },
  });

  return (
    <DashboardLayout>
      <PageHeader title="My Elective Allocation" subtitle="View your allocated subject or waitlist status." />
      {isLoading ? (
        <Skeleton className="h-44 rounded-2xl" />
      ) : data?.allocation ? (
        <Card className="border-emerald-200 bg-emerald-50/60 p-6 dark:border-emerald-500/30 dark:bg-emerald-500/10">
          <Badge variant="success">{data.allocation.allocation_status}</Badge>
          <h2 className="mt-3 font-display text-2xl font-bold text-ink">
            {data.allocation.code} — {data.allocation.title}
          </h2>
          <p className="mt-2 text-sm text-ink-muted">{data.allocation.description}</p>
          <div className="mt-4 flex flex-wrap gap-6 text-sm">
            <span><strong>Faculty:</strong> {data.allocation.faculty_name ?? 'TBA'}</span>
            <span><strong>Preference Rank:</strong> #{data.allocation.allocated_rank ?? 'Waitlist'}</span>
            <span><strong>CGPA Snapshot:</strong> {data.allocation.cgpa_snapshot.toFixed(2)}</span>
          </div>
        </Card>
      ) : (data?.waitlists ?? []).length > 0 ? (
        <div className="space-y-3">
          {data!.waitlists.map((w) => (
            <Card key={w.id} className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-ink">{w.code} — {w.title}</h3>
                <p className="text-xs text-ink-muted">You will be promoted automatically if a seat opens.</p>
              </div>
              <Badge variant="warning">Waitlist #{w.waitlist_position}</Badge>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState title="No allocation available yet" description="Submit your preferences and check back after the administrator publishes results." />
      )}
    </DashboardLayout>
  );
}

/* =========================================================================
 * STUDENT REGISTRATIONS PAGE
 * ========================================================================= */
export function StudentRegistrationsPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['my-registrations'],
    queryFn: async () => {
      const res = await apiClient.get<{
        data: Array<{
          id: string;
          event_id: string;
          title: string;
          category: string;
          venue: string;
          start_at: string;
          status: string;
          event_status: string;
        }>;
      }>('/events/my-registrations');
      return res.data.data;
    },
  });

  async function cancelReg(eventId: string) {
    try {
      await apiClient.post(`/events/${eventId}/cancel`);
      showToast('Registration cancelled.');
      await queryClient.invalidateQueries({ queryKey: ['my-registrations'] });
    } catch (e) {
      showToast(extractApiError(e).message, 'error');
    }
  }

  return (
    <DashboardLayout>
      <PageHeader title="My Event Registrations" subtitle="Manage your upcoming and past campus event RSVPs." />
      {isLoading ? (
        <Skeleton className="h-44 rounded-2xl" />
      ) : (data ?? []).length === 0 ? (
        <EmptyState title="No registrations yet" description="Explore Campus Events to RSVP for workshops and hackathons." />
      ) : (
        <div className="space-y-3">
          {(data ?? []).map((r) => (
            <Card key={r.id} className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Badge variant="brand">{r.category}</Badge>
                  <Badge variant={r.status === 'REGISTERED' ? 'success' : r.status === 'ATTENDED' ? 'brand' : 'danger'}>
                    {r.status}
                  </Badge>
                </div>
                <h3 className="mt-2 font-display text-base font-bold text-ink">{r.title}</h3>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-muted">
                  <Calendar className="h-3.5 w-3.5" /> {new Date(r.start_at).toLocaleString()} · {r.venue}
                </p>
              </div>
              {r.status === 'REGISTERED' && r.event_status === 'UPCOMING' && (
                <Button variant="outline" size="sm" onClick={() => void cancelReg(r.event_id)}>
                  Cancel
                </Button>
              )}
            </Card>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}
