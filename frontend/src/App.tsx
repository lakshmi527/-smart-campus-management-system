import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Skeleton } from '@/components/ui/Skeleton';
import { AuthProvider } from '@/context/AuthContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/context/ToastContext';
import { GuestOnlyRoute, ProtectedRoute, RootRedirect } from '@/routes/RouteGuards';

// Route-based lazy loading reduces initial JS bundle size.
const LoginPage = lazy(() => import('@/pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() =>
  import('@/pages/RegisterPage').then((m) => ({ default: m.RegisterPage })),
);
const ChangePasswordPage = lazy(() =>
  import('@/pages/ChangePasswordPage').then((m) => ({ default: m.ChangePasswordPage })),
);
const UnauthorizedPage = lazy(() =>
  import('@/pages/UnauthorizedPage').then((m) => ({ default: m.UnauthorizedPage })),
);
const NotFoundPage = lazy(() =>
  import('@/pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);
const WelcomePage = lazy(() =>
  import('@/pages/WelcomePage').then((m) => ({ default: m.WelcomePage })),
);

const StudentDashboardPage = lazy(() =>
  import('@/pages/StudentDashboardPage').then((m) => ({ default: m.StudentDashboardPage })),
);
const FacultyDashboardPage = lazy(() =>
  import('@/pages/FacultyDashboardPage').then((m) => ({ default: m.FacultyDashboardPage })),
);
const AdminDashboardPage = lazy(() =>
  import('@/pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })),
);

const NotificationsPage = lazy(() =>
  import('@/pages/SharedPages').then((m) => ({ default: m.NotificationsPage })),
);
const ProfilePage = lazy(() =>
  import('@/pages/SharedPages').then((m) => ({ default: m.ProfilePage })),
);
const EventsPage = lazy(() =>
  import('@/pages/SharedPages').then((m) => ({ default: m.EventsPage })),
);
const ClubsPage = lazy(() =>
  import('@/pages/SharedPages').then((m) => ({ default: m.ClubsPage })),
);

const StudentTimetablePage = lazy(() =>
  import('@/pages/StudentFeaturePages').then((m) => ({ default: m.StudentTimetablePage })),
);
const StudentElectivesPage = lazy(() =>
  import('@/pages/StudentFeaturePages').then((m) => ({ default: m.StudentElectivesPage })),
);
const StudentAllocationsPage = lazy(() =>
  import('@/pages/StudentFeaturePages').then((m) => ({ default: m.StudentAllocationsPage })),
);
const StudentRegistrationsPage = lazy(() =>
  import('@/pages/StudentFeaturePages').then((m) => ({ default: m.StudentRegistrationsPage })),
);

const FacultySchedulePage = lazy(() =>
  import('@/pages/FacultyFeaturePages').then((m) => ({ default: m.FacultySchedulePage })),
);
const FacultySubjectsPage = lazy(() =>
  import('@/pages/FacultyFeaturePages').then((m) => ({ default: m.FacultySubjectsPage })),
);
const FacultyStudentsPage = lazy(() =>
  import('@/pages/FacultyFeaturePages').then((m) => ({ default: m.FacultyStudentsPage })),
);
const FacultyElectivesPage = lazy(() =>
  import('@/pages/FacultyFeaturePages').then((m) => ({ default: m.FacultyElectivesPage })),
);

const AdminStudentsPage = lazy(() =>
  import('@/pages/AdminPeoplePages').then((m) => ({ default: m.AdminStudentsPage })),
);
const AdminFacultyPage = lazy(() =>
  import('@/pages/AdminPeoplePages').then((m) => ({ default: m.AdminFacultyPage })),
);
const AdminDepartmentsPage = lazy(() =>
  import('@/pages/AdminAcademicPages').then((m) => ({ default: m.AdminDepartmentsPage })),
);
const AdminSubjectsPage = lazy(() =>
  import('@/pages/AdminAcademicPages').then((m) => ({ default: m.AdminSubjectsPage })),
);
const AdminClassroomsPage = lazy(() =>
  import('@/pages/AdminAcademicPages').then((m) => ({ default: m.AdminClassroomsPage })),
);
const AdminSettingsPage = lazy(() =>
  import('@/pages/AdminAcademicPages').then((m) => ({ default: m.AdminSettingsPage })),
);
const AdminTimetablePage = lazy(() =>
  import('@/pages/AdminOperationsPages').then((m) => ({ default: m.AdminTimetablePage })),
);
const AdminElectivesPage = lazy(() =>
  import('@/pages/AdminOperationsPages').then((m) => ({ default: m.AdminElectivesPage })),
);
const AdminAllocationsPage = lazy(() =>
  import('@/pages/AdminOperationsPages').then((m) => ({ default: m.AdminAllocationsPage })),
);
const AdminReportsPage = lazy(() =>
  import('@/pages/AdminOperationsPages').then((m) => ({ default: m.AdminReportsPage })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function PageLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas p-6">
      <div className="w-full max-w-md space-y-3 rounded-2xl border border-line bg-surface p-6">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <Suspense fallback={<PageLoader />}>
                <Routes>
                  <Route path="/" element={<RootRedirect />} />

                  {/* Guest-only auth pages */}
                  <Route element={<GuestOnlyRoute />}>
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/register" element={<RegisterPage />} />
                  </Route>

                  {/* Shared authenticated pages */}
                  <Route element={<ProtectedRoute />}>
                    <Route path="/change-password" element={<ChangePasswordPage />} />
                    <Route path="/notifications" element={<NotificationsPage />} />
                    <Route path="/profile" element={<ProfilePage />} />
                  </Route>

                  {/* Student routes */}
                  <Route element={<ProtectedRoute allowedRoles={['STUDENT']} />}>
                    <Route path="/student/dashboard" element={<StudentDashboardPage />} />
                    <Route path="/student/timetable" element={<StudentTimetablePage />} />
                    <Route path="/student/electives" element={<StudentElectivesPage />} />
                    <Route path="/student/allocations" element={<StudentAllocationsPage />} />
                    <Route path="/student/events" element={<EventsPage />} />
                    <Route path="/student/registrations" element={<StudentRegistrationsPage />} />
                    <Route path="/student/clubs" element={<ClubsPage />} />
                  </Route>

                  {/* Faculty routes */}
                  <Route element={<ProtectedRoute allowedRoles={['FACULTY']} />}>
                    <Route path="/faculty/dashboard" element={<FacultyDashboardPage />} />
                    <Route path="/faculty/schedule" element={<FacultySchedulePage />} />
                    <Route path="/faculty/subjects" element={<FacultySubjectsPage />} />
                    <Route path="/faculty/students" element={<FacultyStudentsPage />} />
                    <Route path="/faculty/electives" element={<FacultyElectivesPage />} />
                    <Route path="/faculty/events" element={<EventsPage />} />
                    <Route path="/faculty/clubs" element={<ClubsPage />} />
                  </Route>

                  {/* Admin routes */}
                  <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
                    <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
                    <Route path="/admin/students" element={<AdminStudentsPage />} />
                    <Route path="/admin/faculty" element={<AdminFacultyPage />} />
                    <Route path="/admin/departments" element={<AdminDepartmentsPage />} />
                    <Route path="/admin/subjects" element={<AdminSubjectsPage />} />
                    <Route path="/admin/classrooms" element={<AdminClassroomsPage />} />
                    <Route path="/admin/timetables" element={<AdminTimetablePage />} />
                    <Route path="/admin/electives" element={<AdminElectivesPage />} />
                    <Route path="/admin/allocations" element={<AdminAllocationsPage />} />
                    <Route path="/admin/events" element={<EventsPage />} />
                    <Route path="/admin/clubs" element={<ClubsPage />} />
                    <Route path="/admin/reports" element={<AdminReportsPage />} />
                    <Route path="/admin/settings" element={<AdminSettingsPage />} />
                  </Route>

                  {/* Development-only system health dashboard */}
                  {import.meta.env.DEV && <Route path="/system-health" element={<WelcomePage />} />}

                  <Route path="/unauthorized" element={<UnauthorizedPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </Suspense>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
