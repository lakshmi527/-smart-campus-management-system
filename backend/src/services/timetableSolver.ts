/**
 * Pure Constraint-Based Automatic Timetable Solver (Rule-Based Backtracking + Heuristics).
 * NOT machine learning / AI.
 *
 * Guarantees:
 * - No faculty double-booking (including external locked slots from other published sections)
 * - No classroom double-booking (including external locked slots)
 * - No overlapping section slots
 * - Respects faculty availability & max weekly hours
 * - Respects classroom capacity & room type (LAB vs LECTURE/SEMINAR_HALL)
 * - Places consecutive periods for LAB subjects strictly without crossing breaks
 * - Stops cleanly if time limit is reached (never hangs)
 * - Returns detailed conflict explanations when infeasible
 */

export interface SolverTimeSlot {
  id: string;
  dayOfWeek: number; // 1=Mon..6=Sat
  slotOrder: number;
  periodNumber: number; // 1..8 (breaks excluded)
  slotType: 'CLASS' | 'MORNING_BREAK' | 'LUNCH_BREAK';
  label: string;
  startTime: string;
  endTime: string;
}

export interface SolverSubject {
  id: string;
  code: string;
  name: string;
  subjectType: 'THEORY' | 'LAB' | 'ELECTIVE';
  weeklyHours: number;
  requiresConsecutivePeriods: boolean;
  consecutiveLength: number; // e.g. 2 for labs
  facultyId: string;
  facultyName: string;
  facultyMaxWeeklyHours: number;
}

export interface SolverRoom {
  id: string;
  roomCode: string;
  roomType: 'LECTURE' | 'LAB' | 'SEMINAR_HALL';
  capacity: number;
}

export interface SolverInput {
  sectionCapacity: number;
  slots: SolverTimeSlot[]; // ALL slots including breaks so break boundaries are respected
  subjects: SolverSubject[];
  rooms: SolverRoom[];
  unavailableFacultySlots: Set<string>; // `${facultyId}|${timeSlotId}`
  lockedFacultySlots: Set<string>; // `${facultyId}|${timeSlotId}` (from other sections)
  lockedRoomSlots: Set<string>; // `${roomId}|${timeSlotId}` (from other sections)
  timeLimitMs?: number;
}

export interface GeneratedEntry {
  timeSlotId: string;
  subjectId: string;
  facultyId: string;
  classroomId: string;
  isLabBlock: boolean;
}

export interface SolverConflict {
  code: string;
  subjectCode?: string;
  message: string;
}

export interface SolverResult {
  feasible: boolean;
  entries: GeneratedEntry[];
  conflicts: SolverConflict[];
  stats: {
    totalPeriodsRequired: number;
    totalPeriodsScheduled: number;
    backtracks: number;
    elapsedMs: number;
    timedOut: boolean;
  };
}

interface SessionBlock {
  subject: SolverSubject;
  length: number;
  isLabBlock: boolean;
}

function isRoomEligible(room: SolverRoom, subject: SolverSubject, sectionCapacity: number): boolean {
  if (room.capacity < sectionCapacity) return false;
  if (subject.subjectType === 'LAB') return room.roomType === 'LAB';
  return room.roomType === 'LECTURE' || room.roomType === 'SEMINAR_HALL';
}

export function generateTimetable(input: SolverInput): SolverResult {
  const startedAt = performance.now();
  const timeLimitMs = input.timeLimitMs ?? 2500;
  const conflicts: SolverConflict[] = [];

  // Group all slots by day and sort by slotOrder so breaks cleanly separate period runs.
  const slotsByDay = new Map<number, SolverTimeSlot[]>();
  for (const slot of input.slots) {
    const arr = slotsByDay.get(slot.dayOfWeek) ?? [];
    arr.push(slot);
    slotsByDay.set(slot.dayOfWeek, arr);
  }
  for (const arr of slotsByDay.values()) {
    arr.sort((a, b) => a.slotOrder - b.slotOrder);
  }

  const classSlots = input.slots.filter((s) => s.slotType === 'CLASS');

  // Pre-validate basic feasibility before backtracking.
  const blocks: SessionBlock[] = [];
  const facultyRequiredHours = new Map<string, { name: string; hours: number; max: number }>();

  for (const sub of input.subjects) {
    if (!sub.facultyId) {
      conflicts.push({
        code: 'MISSING_FACULTY',
        subjectCode: sub.code,
        message: `${sub.code} (${sub.name}) does not have an assigned faculty member.`,
      });
      continue;
    }

    const eligibleRooms = input.rooms.filter((r) =>
      isRoomEligible(r, sub, input.sectionCapacity),
    );
    if (eligibleRooms.length === 0) {
      conflicts.push({
        code: 'NO_ELIGIBLE_ROOM',
        subjectCode: sub.code,
        message: `No active ${sub.subjectType === 'LAB' ? 'LAB' : 'LECTURE'} room has capacity >= ${input.sectionCapacity} for ${sub.code}.`,
      });
    }

    const facEntry = facultyRequiredHours.get(sub.facultyId) ?? {
      name: sub.facultyName,
      hours: 0,
      max: sub.facultyMaxWeeklyHours,
    };
    facEntry.hours += sub.weeklyHours;
    facultyRequiredHours.set(sub.facultyId, facEntry);

    if (sub.requiresConsecutivePeriods || sub.subjectType === 'LAB') {
      const len = Math.max(2, sub.consecutiveLength);
      let remaining = sub.weeklyHours;
      while (remaining >= len) {
        blocks.push({ subject: sub, length: len, isLabBlock: true });
        remaining -= len;
      }
      while (remaining > 0) {
        blocks.push({ subject: sub, length: 1, isLabBlock: false });
        remaining -= 1;
      }
    } else {
      for (let i = 0; i < sub.weeklyHours; i += 1) {
        blocks.push({ subject: sub, length: 1, isLabBlock: false });
      }
    }
  }

  for (const fac of facultyRequiredHours.values()) {
    if (fac.hours > fac.max) {
      conflicts.push({
        code: 'FACULTY_WORKLOAD_EXCEEDED',
        message: `${fac.name} is assigned ${fac.hours} weekly hours, exceeding their limit of ${fac.max}.`,
      });
    }
  }

  const totalRequired = blocks.reduce((sum, b) => sum + b.length, 0);
  if (totalRequired > classSlots.length) {
    conflicts.push({
      code: 'INSUFFICIENT_SLOTS',
      message: `Subjects require ${totalRequired} weekly periods, but only ${classSlots.length} class slots exist.`,
    });
  }

  if (conflicts.length > 0) {
    return {
      feasible: false,
      entries: [],
      conflicts,
      stats: {
        totalPeriodsRequired: totalRequired,
        totalPeriodsScheduled: 0,
        backtracks: 0,
        elapsedMs: Math.round(performance.now() - startedAt),
        timedOut: false,
      },
    };
  }

  // Build candidate consecutive CLASS slot windows (never crossing morning/lunch breaks).
  function getWindowsForLength(length: number): SolverTimeSlot[][] {
    const windows: SolverTimeSlot[][] = [];
    for (const daySlots of slotsByDay.values()) {
      for (let i = 0; i <= daySlots.length - length; i += 1) {
        const slice = daySlots.slice(i, i + length);
        if (slice.every((s) => s.slotType === 'CLASS')) {
          windows.push(slice);
        }
      }
    }
    return windows;
  }

  const windowsByLength = new Map<number, SolverTimeSlot[][]>();
  for (const b of blocks) {
    if (!windowsByLength.has(b.length)) {
      windowsByLength.set(b.length, getWindowsForLength(b.length));
    }
  }

  // Sort most-constrained blocks first: lab consecutive blocks before single periods,
  // then subjects with higher total weekly hours.
  const hoursBySubject = new Map<string, number>();
  for (const s of input.subjects) hoursBySubject.set(s.id, s.weeklyHours);
  blocks.sort((a, b) => {
    if (b.length !== a.length) return b.length - a.length;
    return (hoursBySubject.get(b.subject.id) ?? 0) - (hoursBySubject.get(a.subject.id) ?? 0);
  });

  // Mutable tracking state for backtracking
  const sectionUsed = new Set<string>();
  const facultyUsed = new Set<string>(input.lockedFacultySlots);
  const roomUsed = new Set<string>(input.lockedRoomSlots);
  const subjectCountOnDay = new Map<string, number>(); // `${subjectId}|${day}`
  const facultyCountOnDay = new Map<string, number>(); // `${facultyId}|${day}`
  const roomUsageCount = new Map<string, number>();

  const assignments: GeneratedEntry[] = [];
  let backtracks = 0;
  let timedOut = false;

  function canPlace(block: SessionBlock, window: SolverTimeSlot[], room: SolverRoom): boolean {
    for (const slot of window) {
      if (sectionUsed.has(slot.id)) return false;
      const facKey = `${block.subject.facultyId}|${slot.id}`;
      if (input.unavailableFacultySlots.has(facKey)) return false;
      if (facultyUsed.has(facKey)) return false;
      if (roomUsed.has(`${room.id}|${slot.id}`)) return false;
    }
    return true;
  }

  function place(block: SessionBlock, window: SolverTimeSlot[], room: SolverRoom): void {
    const day = window[0].dayOfWeek;
    for (const slot of window) {
      sectionUsed.add(slot.id);
      facultyUsed.add(`${block.subject.facultyId}|${slot.id}`);
      roomUsed.add(`${room.id}|${slot.id}`);
      assignments.push({
        timeSlotId: slot.id,
        subjectId: block.subject.id,
        facultyId: block.subject.facultyId,
        classroomId: room.id,
        isLabBlock: block.isLabBlock,
      });
    }
    const subKey = `${block.subject.id}|${day}`;
    subjectCountOnDay.set(subKey, (subjectCountOnDay.get(subKey) ?? 0) + block.length);
    const facDayKey = `${block.subject.facultyId}|${day}`;
    facultyCountOnDay.set(facDayKey, (facultyCountOnDay.get(facDayKey) ?? 0) + block.length);
    roomUsageCount.set(room.id, (roomUsageCount.get(room.id) ?? 0) + block.length);
  }

  function unplace(block: SessionBlock, window: SolverTimeSlot[], room: SolverRoom): void {
    const day = window[0].dayOfWeek;
    for (const slot of window) {
      sectionUsed.delete(slot.id);
      facultyUsed.delete(`${block.subject.facultyId}|${slot.id}`);
      roomUsed.delete(`${room.id}|${slot.id}`);
      assignments.pop();
    }
    const subKey = `${block.subject.id}|${day}`;
    subjectCountOnDay.set(subKey, (subjectCountOnDay.get(subKey) ?? 0) - block.length);
    const facDayKey = `${block.subject.facultyId}|${day}`;
    facultyCountOnDay.set(facDayKey, (facultyCountOnDay.get(facDayKey) ?? 0) - block.length);
    roomUsageCount.set(room.id, (roomUsageCount.get(room.id) ?? 0) - block.length);
  }

  function backtrack(index: number): boolean {
    if (index === blocks.length) return true;
    if (performance.now() - startedAt > timeLimitMs) {
      timedOut = true;
      return false;
    }

    const block = blocks[index];
    const windows = windowsByLength.get(block.length) ?? [];
    const eligibleRooms = input.rooms.filter((r) =>
      isRoomEligible(r, block.subject, input.sectionCapacity),
    );

    // Score candidates to spread subjects across days, balance faculty load, and utilize rooms evenly.
    const candidates: Array<{ window: SolverTimeSlot[]; room: SolverRoom; score: number }> = [];
    for (const win of windows) {
      const day = win[0].dayOfWeek;
      const subDay = subjectCountOnDay.get(`${block.subject.id}|${day}`) ?? 0;
      const facDay = facultyCountOnDay.get(`${block.subject.facultyId}|${day}`) ?? 0;
      const isLatePeriod = win[0].periodNumber >= 7 ? 1 : 0;

      for (const room of eligibleRooms) {
        if (!canPlace(block, win, room)) continue;
        const rLoad = roomUsageCount.get(room.id) ?? 0;
        const score = subDay * 100 + facDay * 12 + rLoad * 2 + isLatePeriod;
        candidates.push({ window: win, room, score });
      }
    }

    candidates.sort((a, b) => a.score - b.score);

    for (const cand of candidates) {
      place(block, cand.window, cand.room);
      if (backtrack(index + 1)) return true;
      unplace(block, cand.window, cand.room);
      backtracks += 1;
      if (timedOut) return false;
    }

    return false;
  }

  const solved = backtrack(0);
  const elapsedMs = Math.round(performance.now() - startedAt);

  if (!solved) {
    return {
      feasible: false,
      entries: [],
      conflicts: [
        {
          code: timedOut ? 'TIMEOUT' : 'NO_VALID_SCHEDULE',
          message: timedOut
            ? 'Solver reached the time limit before finding a clash-free schedule. Relax faculty availability or add rooms.'
            : 'No conflict-free timetable satisfies all constraints (check faculty availability, lab slots, and room conflicts with other sections).',
        },
      ],
      stats: {
        totalPeriodsRequired: totalRequired,
        totalPeriodsScheduled: 0,
        backtracks,
        elapsedMs,
        timedOut,
      },
    };
  }

  return {
    feasible: true,
    entries: assignments,
    conflicts: [],
    stats: {
      totalPeriodsRequired: totalRequired,
      totalPeriodsScheduled: assignments.length,
      backtracks,
      elapsedMs,
      timedOut: false,
    },
  };
}
