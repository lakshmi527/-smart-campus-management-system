/**
 * Pure Deterministic CGPA-Based Elective Allocation Algorithm.
 *
 * Documented Tie-Breaking Policy:
 *  1. Higher CGPA wins (descending)
 *  2. Earlier earliest-preference submission timestamp wins (ascending)
 *  3. Lexicographically smaller register_number wins (ascending — final deterministic rule)
 */

export interface AllocatableElective {
  id: string;
  code: string;
  title: string;
  seatCapacity: number;
  minCgpa: number;
  eligibleDepartmentCodes: string[];
}

export interface StudentPreferenceEntry {
  electiveId: string;
  preferenceRank: number;
  submittedAt: Date;
}

export interface AllocatableStudent {
  studentId: string;
  userId: string;
  registerNumber: string;
  fullName: string;
  departmentCode: string;
  cgpa: number;
  isElectiveEligible: boolean;
  preferences: StudentPreferenceEntry[];
}

export interface AllocationDecision {
  studentId: string;
  userId: string;
  registerNumber: string;
  fullName: string;
  electiveId: string;
  electiveCode: string;
  electiveTitle: string;
  allocatedRank: number;
  cgpaSnapshot: number;
}

export interface WaitlistDecision {
  studentId: string;
  userId: string;
  registerNumber: string;
  electiveId: string;
  electiveCode: string;
  waitlistPosition: number;
}

export interface UnallocatedStudent {
  studentId: string;
  registerNumber: string;
  reason: string;
}

export interface AllocationResult {
  allocations: AllocationDecision[];
  waitlists: WaitlistDecision[];
  unallocated: UnallocatedStudent[];
  remainingSeats: Record<string, number>;
}

export function runElectiveAllocationAlgorithm(
  electives: AllocatableElective[],
  students: AllocatableStudent[],
): AllocationResult {
  const electiveMap = new Map(electives.map((e) => [e.id, e]));
  const remaining = new Map(electives.map((e) => [e.id, Math.max(0, e.seatCapacity)]));
  const waitlistCounters = new Map<string, number>();

  const eligibleStudents: AllocatableStudent[] = [];
  const unallocated: UnallocatedStudent[] = [];

  for (const s of students) {
    if (!s.isElectiveEligible) {
      unallocated.push({
        studentId: s.studentId,
        registerNumber: s.registerNumber,
        reason: 'Student is not marked eligible for elective allocation.',
      });
      continue;
    }
    if (s.preferences.length === 0) {
      unallocated.push({
        studentId: s.studentId,
        registerNumber: s.registerNumber,
        reason: 'No elective preferences submitted.',
      });
      continue;
    }
    eligibleStudents.push(s);
  }

  // Sort strictly by CGPA DESC -> earliest submittedAt ASC -> registerNumber ASC.
  const sortedStudents = [...eligibleStudents].sort((a, b) => {
    if (b.cgpa !== a.cgpa) return b.cgpa - a.cgpa;

    const aEarliest = Math.min(...a.preferences.map((p) => p.submittedAt.getTime()));
    const bEarliest = Math.min(...b.preferences.map((p) => p.submittedAt.getTime()));
    if (aEarliest !== bEarliest) return aEarliest - bEarliest;

    return a.registerNumber.localeCompare(b.registerNumber);
  });

  const allocations: AllocationDecision[] = [];
  const waitlists: WaitlistDecision[] = [];

  for (const student of sortedStudents) {
    // Deduplicate preferences safely and evaluate in ascending rank order.
    const seen = new Set<string>();
    const orderedPrefs = [...student.preferences]
      .sort((a, b) => a.preferenceRank - b.preferenceRank)
      .filter((p) => {
        if (seen.has(p.electiveId)) return false;
        seen.add(p.electiveId);
        return true;
      });

    let allocated = false;
    let firstEligibleFullElective: AllocatableElective | null = null;

    for (const pref of orderedPrefs) {
      const elective = electiveMap.get(pref.electiveId);
      if (!elective) continue;

      const deptOk =
        elective.eligibleDepartmentCodes.length === 0 ||
        elective.eligibleDepartmentCodes.includes(student.departmentCode);
      const cgpaOk = student.cgpa >= elective.minCgpa;
      if (!deptOk || !cgpaOk) continue;

      const seatsLeft = remaining.get(elective.id) ?? 0;
      if (seatsLeft > 0) {
        remaining.set(elective.id, seatsLeft - 1);
        allocations.push({
          studentId: student.studentId,
          userId: student.userId,
          registerNumber: student.registerNumber,
          fullName: student.fullName,
          electiveId: elective.id,
          electiveCode: elective.code,
          electiveTitle: elective.title,
          allocatedRank: pref.preferenceRank,
          cgpaSnapshot: student.cgpa,
        });
        allocated = true;
        break;
      }

      if (!firstEligibleFullElective) {
        firstEligibleFullElective = elective;
      }
    }

    if (!allocated) {
      if (firstEligibleFullElective) {
        const nextPos = (waitlistCounters.get(firstEligibleFullElective.id) ?? 0) + 1;
        waitlistCounters.set(firstEligibleFullElective.id, nextPos);
        waitlists.push({
          studentId: student.studentId,
          userId: student.userId,
          registerNumber: student.registerNumber,
          electiveId: firstEligibleFullElective.id,
          electiveCode: firstEligibleFullElective.code,
          waitlistPosition: nextPos,
        });
      } else {
        unallocated.push({
          studentId: student.studentId,
          registerNumber: student.registerNumber,
          reason: 'Did not meet eligibility criteria for any selected elective.',
        });
      }
    }
  }

  const remainingSeats: Record<string, number> = {};
  for (const [id, left] of remaining.entries()) {
    remainingSeats[id] = left;
  }

  return { allocations, waitlists, unallocated, remainingSeats };
}
