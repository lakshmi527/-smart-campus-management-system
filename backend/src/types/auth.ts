export type UserRole = 'STUDENT' | 'FACULTY' | 'ADMIN';
export type AccountStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';

export interface AuthJwtPayload {
  sub: string;
  role: UserRole;
  tv: number;
  iat?: number;
  exp?: number;
}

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

export interface AuthenticatedUser {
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

export interface AuthUserRow {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  role: UserRole;
  phone: string | null;
  is_active: boolean;
  token_version: number;
  account_status: AccountStatus;
  last_login_at: Date | null;
  password_changed_at: Date | null;
}

export interface AcademicOptionItem {
  id: string;
  code?: string;
  name?: string;
  label?: string;
  semesterNumber?: number;
  departmentId?: string;
  semesterId?: string;
  academicYear?: string;
  isCurrent?: boolean;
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
