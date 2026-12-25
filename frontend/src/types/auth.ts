export type UserRole = 'STUDENT' | 'FACULTY' | 'ADMIN';
export type AccountStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';

export interface StudentProfileInfo {
  studentId: string;
  registerNumber: string;
  departmentCode: string;
  departmentName: string;
  semesterNumber: number;
  semesterLabel: string;
  sectionName: string;
  admissionYear: number;
  cgpa: number;
  isElectiveEligible: boolean;
}

export interface FacultyProfileInfo {
  facultyId: string;
  employeeCode: string;
  departmentCode: string;
  departmentName: string;
  designation: string;
  specialization: string | null;
  maxWeeklyHours: number;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  phone: string | null;
  accountStatus: AccountStatus;
  lastLoginAt: string | null;
  passwordChangedAt: string | null;
  studentProfile?: StudentProfileInfo;
  facultyProfile?: FacultyProfileInfo;
}

export interface RegistrationOptions {
  departments: Array<{ id: string; code: string; name: string }>;
  semesters: Array<{
    id: string;
    academicYear: string;
    semesterNumber: number;
    label: string;
    isCurrent: boolean;
  }>;
  sections: Array<{
    id: string;
    departmentId: string;
    semesterId: string;
    name: string;
  }>;
}

export interface StudentRegisterPayload {
  fullName: string;
  registerNumber: string;
  email: string;
  departmentId: string;
  semesterId: string;
  sectionId: string;
  yearOfStudy: number;
  password: string;
  confirmPassword: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
}

export interface AdminOverviewSummary {
  totalStudents: number;
  totalFaculty: number;
  pendingApprovals: number;
}
