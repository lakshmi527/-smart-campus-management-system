import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  CalendarClock,
  CheckCheck,
  ChevronDown,
  ClipboardList,
  DoorOpen,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  Layers,
  ListChecks,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PartyPopper,
  Settings,
  User,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { CampusLogo } from '@/components/brand/CampusLogo';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useAuth } from '@/hooks/useAuth';
import { apiClient } from '@/services/api';
import type { UserRole } from '@/types/auth';
import { cn } from '@/utils/cn';

interface NavItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
}

const NAV_BY_ROLE: Record<UserRole, NavItem[]> = {
  STUDENT: [
    { label: 'Dashboard', to: '/student/dashboard', icon: LayoutDashboard },
    { label: 'My Timetable', to: '/student/timetable', icon: CalendarClock },
    { label: 'Elective Selection', to: '/student/electives', icon: ListChecks },
    { label: 'My Allocations', to: '/student/allocations', icon: Layers },
    { label: 'Campus Events', to: '/student/events', icon: PartyPopper },
    { label: 'My Registrations', to: '/student/registrations', icon: ClipboardList },
    { label: 'Clubs', to: '/student/clubs', icon: Users },
    { label: 'Notifications', to: '/notifications', icon: Bell },
    { label: 'My Profile', to: '/profile', icon: User },
    { label: 'Change Password', to: '/change-password', icon: KeyRound },
  ],
  FACULTY: [
    { label: 'Dashboard', to: '/faculty/dashboard', icon: LayoutDashboard },
    { label: 'My Schedule', to: '/faculty/schedule', icon: CalendarClock },
    { label: 'Assigned Subjects', to: '/faculty/subjects', icon: BookOpen },
    { label: 'My Students', to: '/faculty/students', icon: GraduationCap },
    { label: 'Elective Students', to: '/faculty/electives', icon: Layers },
    { label: 'Campus Events', to: '/faculty/events', icon: PartyPopper },
    { label: 'Clubs', to: '/faculty/clubs', icon: Users },
    { label: 'Notifications', to: '/notifications', icon: Bell },
    { label: 'My Profile', to: '/profile', icon: User },
    { label: 'Change Password', to: '/change-password', icon: KeyRound },
  ],
  ADMIN: [
    { label: 'Dashboard', to: '/admin/dashboard', icon: LayoutDashboard },
    { label: 'Student Management', to: '/admin/students', icon: GraduationCap },
    { label: 'Faculty Management', to: '/admin/faculty', icon: UserCog },
    { label: 'Departments', to: '/admin/departments', icon: Building2 },
    { label: 'Subjects', to: '/admin/subjects', icon: BookOpen },
    { label: 'Classrooms', to: '/admin/classrooms', icon: DoorOpen },
    { label: 'Timetable Generator', to: '/admin/timetables', icon: Calendar },
    { label: 'Elective Management', to: '/admin/electives', icon: ListChecks },
    { label: 'Elective Allocation', to: '/admin/allocations', icon: Layers },
    { label: 'Event Management', to: '/admin/events', icon: PartyPopper },
    { label: 'Club Management', to: '/admin/clubs', icon: Users },
    { label: 'Notifications', to: '/notifications', icon: Bell },
    { label: 'Reports & Analytics', to: '/admin/reports', icon: BarChart3 },
    { label: 'Settings', to: '/admin/settings', icon: Settings },
    { label: 'My Profile', to: '/profile', icon: User },
    { label: 'Change Password', to: '/change-password', icon: KeyRound },
  ],
};

interface NotificationSummary {
  items: Array<{
    id: string;
    title: string;
    message: string;
    is_read: boolean;
    related_url: string | null;
    created_at: string;
  }>;
  unreadCount: number;
}

export function DashboardLayout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const navItems = user ? NAV_BY_ROLE[user.role] : [];

  const notifQuery = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: NotificationSummary }>('/notifications');
      return data.data;
    },
    refetchInterval: 45_000,
    enabled: Boolean(user),
  });

  const unreadCount = notifQuery.data?.unreadCount ?? 0;

  async function handleMarkAllRead() {
    await apiClient.post('/notifications/read-all');
    await queryClient.invalidateQueries({ queryKey: ['notifications'] });
  }

  async function handleLogout() {
    await logout();
    navigate('/login', {
      replace: true,
      state: { successMessage: 'You have been signed out securely.' },
    });
  }

  const initials = (user?.fullName ?? 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  const activeNav = navItems.find((i) => location.pathname === i.to);

  function renderNavList(isMobile = false) {
    return (
      <nav aria-label="Sidebar" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => isMobile && setMobileOpen(false)}
              title={collapsed && !isMobile ? item.label : undefined}
              className={({ isActive }) =>
                cn(
                  'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'text-ink-muted hover:bg-lavender-100 hover:text-brand-700 dark:hover:bg-brand-500/15 dark:hover:text-brand-200',
                  collapsed && !isMobile && 'justify-center px-2',
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>
    );
  }

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={cn(
          'no-print sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line bg-surface transition-all duration-200 lg:flex',
          collapsed ? 'w-[74px]' : 'w-64',
        )}
      >
        <div
          className={cn(
            'flex h-16 items-center border-b border-line px-4',
            collapsed ? 'justify-center' : 'justify-between',
          )}
        >
          <CampusLogo size="sm" showText={!collapsed} />
          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse sidebar"
              className="cursor-pointer rounded-lg p-1.5 text-ink-muted hover:bg-surface-subtle hover:text-ink"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>

        {collapsed && (
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            aria-label="Expand sidebar"
            className="mx-auto mt-2 cursor-pointer rounded-lg p-1.5 text-ink-muted hover:bg-surface-subtle hover:text-ink"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        )}

        {renderNavList(false)}

        <div className="border-t border-line p-3">
          <button
            type="button"
            onClick={() => void handleLogout()}
            className={cn(
              'flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10',
              collapsed && 'justify-center px-2',
            )}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-surface shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-line px-4">
              <CampusLogo size="sm" />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="cursor-pointer rounded-lg p-1.5 text-ink-muted hover:bg-surface-subtle"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavList(true)}
            <div className="border-t border-line p-3">
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
              >
                <LogOut className="h-4 w-4" />
                <span>Logout</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="cursor-pointer rounded-lg p-2 text-ink-muted hover:bg-surface-subtle lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-ink-muted">
                Smart Campus Utility Hub /{' '}
                <span className="text-brand-600 dark:text-brand-400">
                  {activeNav?.label ?? 'Portal'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />

            {/* Notification Bell Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setProfileOpen(false);
                }}
                aria-label="Notifications"
                className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-line bg-surface text-ink-muted hover:bg-surface-subtle hover:text-ink"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-2xl border border-line bg-surface p-3 shadow-xl">
                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className="text-xs font-bold text-ink">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleMarkAllRead()}
                        className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-brand-600 hover:underline dark:text-brand-400"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 space-y-1.5 overflow-y-auto">
                    {(notifQuery.data?.items ?? []).slice(0, 6).map((n) => (
                      <Link
                        key={n.id}
                        to={n.related_url || '/notifications'}
                        onClick={() => setNotifOpen(false)}
                        className={cn(
                          'block rounded-xl p-2.5 text-left transition-colors hover:bg-surface-subtle',
                          !n.is_read && 'bg-brand-50/70 dark:bg-brand-500/10',
                        )}
                      >
                        <p className="text-xs font-semibold text-ink">{n.title}</p>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-ink-muted">{n.message}</p>
                      </Link>
                    ))}
                    {(notifQuery.data?.items ?? []).length === 0 && (
                      <p className="py-6 text-center text-xs text-ink-muted">No notifications yet.</p>
                    )}
                  </div>
                  <Link
                    to="/notifications"
                    onClick={() => setNotifOpen(false)}
                    className="mt-2 block rounded-lg border border-line py-1.5 text-center text-xs font-medium text-brand-600 hover:bg-surface-subtle dark:text-brand-400"
                  >
                    View all notifications
                  </Link>
                </div>
              )}
            </div>

            {/* User Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-line bg-surface px-2 pr-2.5 hover:bg-surface-subtle"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-brand-600 text-[11px] font-bold text-white">
                  {initials}
                </span>
                <span className="hidden max-w-[120px] truncate text-xs font-semibold text-ink sm:inline">
                  {user?.fullName}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-ink-muted" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-line bg-surface p-2 shadow-xl">
                  <div className="border-b border-line px-3 py-2">
                    <p className="truncate text-xs font-bold text-ink">{user?.fullName}</p>
                    <p className="truncate text-[11px] text-ink-muted">{user?.email}</p>
                    <span className="mt-1 inline-block rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-semibold text-brand-700 dark:bg-brand-500/20 dark:text-brand-200">
                      {user?.role}
                    </span>
                  </div>
                  <Link
                    to="/profile"
                    onClick={() => setProfileOpen(false)}
                    className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-ink hover:bg-surface-subtle"
                  >
                    <User className="h-3.5 w-3.5" />
                    My Profile
                  </Link>
                  <Link
                    to="/change-password"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-ink hover:bg-surface-subtle"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Change Password
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="print-container mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
