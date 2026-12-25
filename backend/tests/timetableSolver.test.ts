import { describe, expect, it } from 'vitest';
import {
  generateTimetable,
  type SolverRoom,
  type SolverSubject,
  type SolverTimeSlot,
} from '../src/services/timetableSolver.js';

function makeSlots(): SolverTimeSlot[] {
  const slots: SolverTimeSlot[] = [];
  for (let day = 1; day <= 3; day += 1) {
    slots.push(
      { id: `d${day}-p1`, dayOfWeek: day, slotOrder: 1, periodNumber: 1, slotType: 'CLASS', label: 'P1', startTime: '09:00', endTime: '09:50' },
      { id: `d${day}-p2`, dayOfWeek: day, slotOrder: 2, periodNumber: 2, slotType: 'CLASS', label: 'P2', startTime: '09:50', endTime: '10:40' },
      { id: `d${day}-brk`, dayOfWeek: day, slotOrder: 3, periodNumber: 0, slotType: 'MORNING_BREAK', label: 'Break', startTime: '10:40', endTime: '10:55' },
      { id: `d${day}-p3`, dayOfWeek: day, slotOrder: 4, periodNumber: 3, slotType: 'CLASS', label: 'P3', startTime: '10:55', endTime: '11:45' },
      { id: `d${day}-p4`, dayOfWeek: day, slotOrder: 5, periodNumber: 4, slotType: 'CLASS', label: 'P4', startTime: '11:45', endTime: '12:35' },
    );
  }
  return slots;
}

const rooms: SolverRoom[] = [
  { id: 'r-lec-1', roomCode: 'CSBS-101', roomType: 'LECTURE', capacity: 60 },
  { id: 'r-lab-1', roomCode: 'LAB-01', roomType: 'LAB', capacity: 45 },
];

describe('Constraint-Based Timetable Solver', () => {
  it('generates a valid clash-free timetable placing LAB blocks consecutively without crossing breaks', () => {
    const subjects: SolverSubject[] = [
      { id: 's1', code: 'CB3501', name: 'DBMS', subjectType: 'THEORY', weeklyHours: 3, requiresConsecutivePeriods: false, consecutiveLength: 1, facultyId: 'f1', facultyName: 'Prof. A', facultyMaxWeeklyHours: 12 },
      { id: 's2', code: 'CB3502', name: 'SE', subjectType: 'THEORY', weeklyHours: 2, requiresConsecutivePeriods: false, consecutiveLength: 1, facultyId: 'f2', facultyName: 'Prof. B', facultyMaxWeeklyHours: 12 },
      { id: 's3', code: 'CB3511', name: 'DBMS Lab', subjectType: 'LAB', weeklyHours: 2, requiresConsecutivePeriods: true, consecutiveLength: 2, facultyId: 'f1', facultyName: 'Prof. A', facultyMaxWeeklyHours: 12 },
    ];

    const slots = makeSlots();
    const res = generateTimetable({
      sectionCapacity: 40,
      slots,
      subjects,
      rooms,
      unavailableFacultySlots: new Set(),
      lockedFacultySlots: new Set(),
      lockedRoomSlots: new Set(),
    });

    expect(res.feasible).toBe(true);
    expect(res.entries).toHaveLength(7);
    expect(res.conflicts).toHaveLength(0);

    // Confirm no slot is double-booked
    expect(new Set(res.entries.map((e) => e.timeSlotId)).size).toBe(7);

    // Confirm lab occupies 2 consecutive CLASS slots on the same day without break between
    const labEntries = res.entries.filter((e) => e.subjectId === 's3');
    expect(labEntries).toHaveLength(2);
    const labSlots = labEntries.map((e) => slots.find((s) => s.id === e.timeSlotId)!).sort((a, b) => a.slotOrder - b.slotOrder);
    expect(labSlots[0].dayOfWeek).toBe(labSlots[1].dayOfWeek);
    expect(labSlots[1].slotOrder - labSlots[0].slotOrder).toBe(1);
    expect(labEntries.every((e) => e.classroomId === 'r-lab-1')).toBe(true);
  });

  it('respects faculty workload limits and reports clear conflict', () => {
    const subjects: SolverSubject[] = [
      { id: 's1', code: 'CB3501', name: 'Heavy Course', subjectType: 'THEORY', weeklyHours: 6, requiresConsecutivePeriods: false, consecutiveLength: 1, facultyId: 'f1', facultyName: 'Prof. Overloaded', facultyMaxWeeklyHours: 4 },
    ];
    const res = generateTimetable({
      sectionCapacity: 30,
      slots: makeSlots(),
      subjects,
      rooms,
      unavailableFacultySlots: new Set(),
      lockedFacultySlots: new Set(),
      lockedRoomSlots: new Set(),
    });

    expect(res.feasible).toBe(false);
    expect(res.conflicts.some((c) => c.code === 'FACULTY_WORKLOAD_EXCEEDED')).toBe(true);
  });

  it('detects missing eligible room capacity for a section', () => {
    const subjects: SolverSubject[] = [
      { id: 's1', code: 'CB3511', name: 'Big Lab', subjectType: 'LAB', weeklyHours: 2, requiresConsecutivePeriods: true, consecutiveLength: 2, facultyId: 'f1', facultyName: 'Prof. A', facultyMaxWeeklyHours: 10 },
    ];
    const res = generateTimetable({
      sectionCapacity: 90,
      slots: makeSlots(),
      subjects,
      rooms,
      unavailableFacultySlots: new Set(),
      lockedFacultySlots: new Set(),
      lockedRoomSlots: new Set(),
    });

    expect(res.feasible).toBe(false);
    expect(res.conflicts.some((c) => c.code === 'NO_ELIGIBLE_ROOM')).toBe(true);
  });

  it('handles locked faculty/room conflicts cleanly when impossible', () => {
    const slots = makeSlots();
    const locked = new Set(slots.filter((s) => s.slotType === 'CLASS').map((s) => `f1|${s.id}`));
    const subjects: SolverSubject[] = [
      { id: 's1', code: 'CB3501', name: 'DBMS', subjectType: 'THEORY', weeklyHours: 2, requiresConsecutivePeriods: false, consecutiveLength: 1, facultyId: 'f1', facultyName: 'Prof. Busy', facultyMaxWeeklyHours: 10 },
    ];
    const res = generateTimetable({
      sectionCapacity: 30,
      slots,
      subjects,
      rooms,
      unavailableFacultySlots: new Set(),
      lockedFacultySlots: locked,
      lockedRoomSlots: new Set(),
    });
    expect(res.feasible).toBe(false);
    expect(res.conflicts[0].code).toBe('NO_VALID_SCHEDULE');
  });
});
