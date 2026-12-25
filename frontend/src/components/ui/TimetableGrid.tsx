import { useMemo } from 'react';
import { cn } from '@/utils/cn';

export interface GridSlot {
  id: string;
  day_of_week: number;
  slot_order: number;
  period_number: number | null;
  slot_type: 'CLASS' | 'MORNING_BREAK' | 'LUNCH_BREAK';
  label: string;
  start_time: string;
  end_time: string;
}

export interface GridEntry {
  id: string;
  time_slot_id: string;
  day_of_week: number;
  subject_code: string;
  subject_name: string;
  subject_type: string;
  faculty_name?: string;
  room_code?: string;
  section_name?: string;
  department_code?: string;
  is_lab_block?: boolean;
}

const DAY_NAMES = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Responsive weekly timetable grid highlighting today's day, breaks, theory vs lab blocks.
 */
export function TimetableGrid({
  slots,
  entries,
  onEntryClick,
}: {
  slots: GridSlot[];
  entries: GridEntry[];
  onEntryClick?: (entry: GridEntry) => void;
}) {
  const todayJs = new Date().getDay();
  const todayDow = todayJs === 0 ? 1 : todayJs;

  const { dayColumns, entryBySlot } = useMemo(() => {
    const orderSet = new Map<number, GridSlot>();
    for (const s of slots) {
      if (!orderSet.has(s.slot_order)) orderSet.set(s.slot_order, s);
    }
    const cols = Array.from(orderSet.values()).sort((a, b) => a.slot_order - b.slot_order);

    const bySlot = new Map<string, GridEntry>();
    for (const e of entries) {
      bySlot.set(e.time_slot_id, e);
    }
    return { dayColumns: cols, entryBySlot: bySlot };
  }, [slots, entries]);

  const slotIdByDayAndOrder = useMemo(() => {
    const m = new Map<string, GridSlot>();
    for (const s of slots) m.set(`${s.day_of_week}|${s.slot_order}`, s);
    return m;
  }, [slots]);

  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-[var(--shadow-card)]">
      <table className="w-full min-w-[820px] border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-line bg-surface-subtle">
            <th className="sticky left-0 z-10 bg-surface-subtle px-3 py-3 font-semibold text-ink">
              Day
            </th>
            {dayColumns.map((col) => (
              <th
                key={col.slot_order}
                className={cn(
                  'px-2.5 py-2.5 text-center font-semibold',
                  col.slot_type !== 'CLASS'
                    ? 'bg-lavender-100/70 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300'
                    : 'text-ink',
                )}
              >
                <div>{col.slot_type === 'CLASS' ? `P${col.period_number}` : col.slot_type === 'MORNING_BREAK' ? 'Break' : 'Lunch'}</div>
                <div className="mt-0.5 text-[10px] font-normal text-ink-muted">
                  {col.start_time}–{col.end_time}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {[1, 2, 3, 4, 5, 6].map((dow) => {
            const isToday = dow === todayDow;
            return (
              <tr
                key={dow}
                className={cn(isToday && 'bg-brand-50/50 dark:bg-brand-500/5')}
              >
                <td
                  className={cn(
                    'sticky left-0 z-10 border-r border-line px-3 py-3 font-bold',
                    isToday
                      ? 'bg-brand-100 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200'
                      : 'bg-surface text-ink',
                  )}
                >
                  {DAY_NAMES[dow]}
                  {isToday && <span className="block text-[9px] font-semibold uppercase">Today</span>}
                </td>
                {dayColumns.map((col) => {
                  const slot = slotIdByDayAndOrder.get(`${dow}|${col.slot_order}`);
                  if (!slot) {
                    return <td key={col.slot_order} className="px-2 py-2 text-center text-ink-muted">—</td>;
                  }
                  if (slot.slot_type !== 'CLASS') {
                    return (
                      <td
                        key={col.slot_order}
                        className="bg-lavender-50 px-1.5 py-2 text-center text-[10px] font-medium text-brand-600/80 dark:bg-brand-500/5 dark:text-brand-300/70"
                      >
                        {slot.slot_type === 'MORNING_BREAK' ? '☕' : '🍽'}
                      </td>
                    );
                  }
                  const entry = entryBySlot.get(slot.id);
                  if (!entry) {
                    return (
                      <td key={col.slot_order} className="px-2 py-3 text-center text-[10px] text-ink-muted/60">
                        Free
                      </td>
                    );
                  }
                  const isLab = entry.subject_type === 'LAB' || entry.is_lab_block;
                  return (
                    <td key={col.slot_order} className="p-1.5 align-top">
                      <button
                        type="button"
                        onClick={() => onEntryClick?.(entry)}
                        disabled={!onEntryClick}
                        className={cn(
                          'w-full rounded-xl border p-2 text-left transition-colors',
                          isLab
                            ? 'border-amber-200 bg-amber-50/90 text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-100'
                            : 'border-brand-200 bg-brand-50/80 text-ink dark:border-brand-500/30 dark:bg-brand-500/15',
                          onEntryClick && 'cursor-pointer hover:ring-2 hover:ring-brand-400',
                        )}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-brand-700 dark:text-brand-200">
                            {entry.subject_code}
                          </span>
                          {isLab && (
                            <span className="rounded bg-amber-200/80 px-1 text-[9px] font-bold uppercase text-amber-900 dark:bg-amber-500/30 dark:text-amber-100">
                              Lab
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 line-clamp-1 text-[10px] text-ink-muted">
                          {entry.subject_name}
                        </p>
                        <p className="mt-1 text-[10px] font-medium text-ink">
                          {entry.room_code ? `${entry.room_code}` : ''}
                          {entry.section_name ? ` · ${entry.department_code ?? ''}-${entry.section_name}` : ''}
                        </p>
                        {entry.faculty_name && (
                          <p className="line-clamp-1 text-[10px] text-ink-muted">
                            {entry.faculty_name}
                          </p>
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
