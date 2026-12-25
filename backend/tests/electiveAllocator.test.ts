import { describe, expect, it } from 'vitest';
import {
  runElectiveAllocationAlgorithm,
  type AllocatableElective,
  type AllocatableStudent,
} from '../src/services/electiveAllocator.js';

const electives: AllocatableElective[] = [
  { id: 'ai', code: 'EL-AI', title: 'Artificial Intelligence', seatCapacity: 2, minCgpa: 7.5, eligibleDepartmentCodes: ['CSBS', 'CSE'] },
  { id: 'cc', code: 'EL-CC', title: 'Cloud Computing', seatCapacity: 1, minCgpa: 6.5, eligibleDepartmentCodes: ['CSBS', 'CSE', 'IT'] },
];

describe('CGPA-Based Elective Allocation Algorithm', () => {
  it('allocates strictly by CGPA DESC, resolves exact ties by timestamp then registerNumber, and waitlists overflow', () => {
    const students: AllocatableStudent[] = [
      {
        studentId: 's1',
        userId: 'u1',
        registerNumber: '24CSBS002',
        fullName: 'Tie Late',
        departmentCode: 'CSBS',
        cgpa: 9.1,
        isElectiveEligible: true,
        preferences: [{ electiveId: 'ai', preferenceRank: 1, submittedAt: new Date('2026-07-02T10:00:00Z') }],
      },
      {
        studentId: 's2',
        userId: 'u2',
        registerNumber: '24CSBS005',
        fullName: 'Tie Early',
        departmentCode: 'CSBS',
        cgpa: 9.1,
        isElectiveEligible: true,
        preferences: [{ electiveId: 'ai', preferenceRank: 1, submittedAt: new Date('2026-07-01T09:00:00Z') }],
      },
      {
        studentId: 's3',
        userId: 'u3',
        registerNumber: '24CSE001',
        fullName: 'Third AI -> Fallback Cloud',
        departmentCode: 'CSE',
        cgpa: 8.5,
        isElectiveEligible: true,
        preferences: [
          { electiveId: 'ai', preferenceRank: 1, submittedAt: new Date('2026-07-01T08:00:00Z') },
          { electiveId: 'cc', preferenceRank: 2, submittedAt: new Date('2026-07-01T08:00:00Z') },
        ],
      },
      {
        studentId: 's4',
        userId: 'u4',
        registerNumber: '24CSBS010',
        fullName: 'Waitlisted Student',
        departmentCode: 'CSBS',
        cgpa: 8.0,
        isElectiveEligible: true,
        preferences: [
          { electiveId: 'ai', preferenceRank: 1, submittedAt: new Date('2026-07-01T11:00:00Z') },
          { electiveId: 'cc', preferenceRank: 2, submittedAt: new Date('2026-07-01T11:00:00Z') },
        ],
      },
      {
        studentId: 's5',
        userId: 'u5',
        registerNumber: '24IT001',
        fullName: 'Ineligible Dept for AI',
        departmentCode: 'IT',
        cgpa: 9.8,
        isElectiveEligible: true,
        preferences: [{ electiveId: 'ai', preferenceRank: 1, submittedAt: new Date('2026-07-01T07:00:00Z') }],
      },
      {
        studentId: 's6',
        userId: 'u6',
        registerNumber: '24CSBS099',
        fullName: 'Ineligible Student',
        departmentCode: 'CSBS',
        cgpa: 9.9,
        isElectiveEligible: false,
        preferences: [{ electiveId: 'ai', preferenceRank: 1, submittedAt: new Date('2026-07-01T06:00:00Z') }],
      },
    ];

    const res = runElectiveAllocationAlgorithm(electives, students);

    // AI gets Tie Early first, then Tie Late (2 seats full)
    expect(res.allocations.slice(0, 2).map((a) => a.studentId)).toEqual(['s2', 's1']);
    // Third student falls back to Cloud Computing (rank 2)
    expect(res.allocations[2]).toMatchObject({ studentId: 's3', electiveId: 'cc', allocatedRank: 2 });
    // Fourth student is waitlisted on AI (first eligible full choice)
    expect(res.waitlists).toHaveLength(1);
    expect(res.waitlists[0]).toMatchObject({ studentId: 's4', electiveId: 'ai', waitlistPosition: 1 });
    // IT student & ineligible student remain unallocated
    expect(res.unallocated.map((u) => u.studentId).sort()).toEqual(['s5', 's6']);
    expect(res.remainingSeats).toEqual({ ai: 0, cc: 0 });
  });

  it('breaks identical CGPA + identical timestamp ties deterministically by registerNumber ASC', () => {
    const sameTime = new Date('2026-07-01T10:00:00Z');
    const res = runElectiveAllocationAlgorithm(
      [{ id: 'one', code: 'EL-1', title: 'Single Seat', seatCapacity: 1, minCgpa: 0, eligibleDepartmentCodes: [] }],
      [
        { studentId: 'b', userId: 'ub', registerNumber: '24CSBS020', fullName: 'B', departmentCode: 'CSBS', cgpa: 8.75, isElectiveEligible: true, preferences: [{ electiveId: 'one', preferenceRank: 1, submittedAt: sameTime }] },
        { studentId: 'a', userId: 'ua', registerNumber: '24CSBS005', fullName: 'A', departmentCode: 'CSBS', cgpa: 8.75, isElectiveEligible: true, preferences: [{ electiveId: 'one', preferenceRank: 1, submittedAt: sameTime }] },
      ],
    );
    expect(res.allocations[0].registerNumber).toBe('24CSBS005');
    expect(res.waitlists[0].registerNumber).toBe('24CSBS020');
  });

  it('prevents duplicate preferences from consuming multiple seats', () => {
    const res = runElectiveAllocationAlgorithm(electives, [
      {
        studentId: 'dup',
        userId: 'ud',
        registerNumber: '24CSBS001',
        fullName: 'Dup',
        departmentCode: 'CSBS',
        cgpa: 9.5,
        isElectiveEligible: true,
        preferences: [
          { electiveId: 'ai', preferenceRank: 1, submittedAt: new Date() },
          { electiveId: 'ai', preferenceRank: 2, submittedAt: new Date() },
        ],
      },
    ]);
    expect(res.allocations).toHaveLength(1);
    expect(res.remainingSeats.ai).toBe(1);
  });
});
