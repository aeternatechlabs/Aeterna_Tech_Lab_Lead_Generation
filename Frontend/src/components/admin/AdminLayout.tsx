import { useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Briefcase,
  Building2,
  BriefcaseBusiness,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Home,
  LogOut,
  Mail,
  Menu,
  Phone,
  Settings,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCrm } from '../../context/CrmContext';
import { BrandMark } from '../ui/BrandMark';
import { ConfirmDialog } from '../ui/ConfirmDialog';

const ADMIN_NAV = [
  { label: 'Home', to: '/admin', icon: Home, end: true },
  { label: 'Leads', to: '/admin/organisations', icon: Building2, end: false },
  { label: 'Opportunities', to: '/admin/opportunities', icon: BriefcaseBusiness, end: false },
  { label: 'Career Management', to: '/admin/careers', icon: Briefcase, end: false },
  { label: 'Meetings', to: '/admin/meetings', icon: Calendar, end: false },
  { label: 'Calls', to: '/admin/calls', icon: Phone, end: false },
  { label: 'Emails', to: '/admin/emails', icon: Mail, end: false },
  { label: 'Settings', to: '/admin/settings', icon: Settings, end: false },
];

export function AdminLayout() {
  const { adminUser, authLoading, logout } = useAuth();
  const { enquiries, meetings } = useCrm();
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  if (authLoading) {
    return (
      <div className="h-dvh w-full flex items-center justify-center bg-[#F7F5EF] text-[#181A17]">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 rounded-full border-2 border-[#D8D2C2] border-t-[#E8412C] animate-spin mx-auto" />
          <p className="text-sm text-[#52584D]">Checking your session...</p>
        </div>
      </div>
    );
  }

  if (!adminUser) {
    return <Navigate to="/admin/login" replace />;
  }

  const activeNav = ADMIN_NAV.find((item) =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
  );
  const currentSectionTitle = activeNav?.label || 'Home';

  const newEnquiriesCount = enquiries.filter((e) => e.status === 'New').length;
  const upcomingMeetingsCount = meetings.filter((m) => m.status === 'Upcoming').length;
  const totalAlerts = newEnquiriesCount + upcomingMeetingsCount;

  const confirmLogout = async () => {
    setLogoutConfirmOpen(false);
    await logout();
    navigate('/admin/login');
  };

  return (
    <div className="h-dvh w-full flex bg-[#F7F5EF] text-[#181A17] overflow-hidden">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-[#181A17] text-[#F7F5EF] border-r border-[#272B24] transition-all duration-200 ${
          collapsed ? 'w-[76px]' : 'w-60'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-[#272B24]">
          <Link
            to="/admin"
            className="overflow-hidden rounded-lg focus-visible:outline-2 focus-visible:outline-[#E8412C]"
          >
            <BrandMark compact={collapsed} tone="light" />
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#9CAF88] hover:bg-[#272B24] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#E8412C]"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 p-3 space-y-1 overflow-y-auto">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `min-h-[40px] flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#E8412C] ${
                    isActive
                      ? 'bg-[#9CAF88] text-[#181A17] font-semibold'
                      : 'text-[#F7F5EF]/85 hover:bg-[#272B24] hover:text-[#F7F5EF]'
                  } ${collapsed ? 'justify-center px-2' : ''}`
                }
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                {!collapsed && <span>{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#272B24]">
          <button
            type="button"
            onClick={() => setLogoutConfirmOpen(true)}
            className={`w-full min-h-[40px] flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-[#F7F5EF]/85 hover:bg-[#E8412C] hover:text-[#F7F5EF] transition-colors focus-visible:outline-2 focus-visible:outline-[#E8412C] ${
              collapsed ? 'justify-center px-2' : ''
            }`}
            aria-label="Log out"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            {!collapsed && <span>Log out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-[#181A17]/60"
          onClick={() => setMobileOpen(false)}
        >
          <aside
            className="w-68 max-w-[82vw] h-full bg-[#181A17] text-[#F7F5EF] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-16 px-4 flex items-center justify-between border-b border-[#272B24]">
              <BrandMark tone="light" />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#9CAF88] hover:bg-[#272B24]"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav aria-label="Mobile navigation" className="flex-1 p-3 space-y-1.5 overflow-y-auto">
              {ADMIN_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-[#9CAF88] text-[#181A17] font-semibold'
                          : 'text-[#F7F5EF]/85 hover:bg-[#272B24]'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
            <div className="p-3 border-t border-[#272B24]">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  setLogoutConfirmOpen(true);
                }}
                className="w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold text-[#F7F5EF] bg-[#E8412C]"
              >
                <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Log out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Right Main Area */}
      <div className="flex-1 min-w-0 flex flex-col h-full">
        {/* Top Bar: Breadcrumb left | Alerts + Profile menu right */}
        <header className="h-16 shrink-0 px-4 sm:px-6 lg:px-8 bg-[#FCFBF8] border-b border-[#D8D2C2] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg bg-[#E5ECD9] text-[#181A17]"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-[#52584D] hidden sm:inline">Aeterna CRM</span>
              <span className="text-[#52584D] hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-display text-base font-bold text-[#181A17] truncate">
                {currentSectionTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Alerts Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((n) => !n);
                  setProfileOpen(false);
                }}
                className="relative min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg border border-[#D8D2C2] bg-[#F7F5EF] text-[#181A17] hover:bg-[#E5ECD9] transition-colors focus-visible:outline-2 focus-visible:outline-[#E8412C]"
                aria-label="Open notifications"
              >
                <Bell className="w-4 h-4" />
                {totalAlerts > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E8412C] text-[#F7F5EF] text-[11px] font-bold flex items-center justify-center tabular-nums">
                    {totalAlerts}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] shadow-lg p-4 z-50 space-y-3">
                  <div className="flex items-center justify-between border-b border-[#D8D2C2] pb-2">
                    <span className="text-sm font-semibold text-[#181A17]">Needs attention</span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs font-medium text-[#52584D] hover:text-[#181A17]"
                    >
                      Close
                    </button>
                  </div>
                  <div className="space-y-2 text-sm">
                    <Link
                      to="/admin"
                      onClick={() => setNotifOpen(false)}
                      className="block p-3 rounded-lg bg-[#FDECE9] border border-[#E8412C]/30 text-[#181A17]"
                    >
                      <span className="font-bold text-[#C4301D]">{newEnquiriesCount} new</span>{' '}
                      enquiries waiting for review
                    </Link>
                    <Link
                      to="/admin/meetings"
                      onClick={() => setNotifOpen(false)}
                      className="block p-3 rounded-lg bg-[#E5ECD9] border border-[#9CAF88]/50 text-[#181A17]"
                    >
                      <span className="font-bold text-[#39462D]">
                        {upcomingMeetingsCount} upcoming
                      </span>{' '}
                      meetings on team calendars
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((p) => !p);
                  setNotifOpen(false);
                }}
                className="min-h-[40px] flex items-center gap-2 pl-2 pr-3 py-1 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] text-[#181A17] text-sm font-medium hover:bg-[#F7F5EF] transition-colors focus-visible:outline-2 focus-visible:outline-[#E8412C]"
                aria-label="Open account menu"
              >
                <span className="w-6 h-6 rounded-md bg-[#181A17] text-[#F7F5EF] flex items-center justify-center text-xs font-bold">
                  {adminUser.name.charAt(0)}
                </span>
                <span className="hidden md:inline">{adminUser.name}</span>
                <ChevronDown className="w-3.5 h-3.5 text-[#52584D]" aria-hidden="true" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] shadow-lg p-2 z-50 space-y-1 text-sm">
                  <div className="px-3 py-2 border-b border-[#D8D2C2]">
                    <p className="font-semibold text-[#181A17] truncate">{adminUser.name}</p>
                    <p className="text-xs text-[#52584D] truncate">{adminUser.role}</p>
                  </div>
                  <Link
                    to="/admin/settings"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg text-[#181A17] hover:bg-[#F7F5EF]"
                  >
                    <Settings className="w-4 h-4 text-[#52584D]" aria-hidden="true" />
                    <span>Settings</span>
                  </Link>
                  <Link
                    to="/"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg text-[#181A17] hover:bg-[#F7F5EF]"
                  >
                    <ExternalLink className="w-4 h-4 text-[#52584D]" aria-hidden="true" />
                    <span>View public site</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      setLogoutConfirmOpen(true);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-[#C4301D] hover:bg-[#FDECE9] font-medium"
                  >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                    <span>Log out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Content Viewport */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 bg-[#F7F5EF] pb-20 lg:pb-8">
          <Outlet />
        </main>

        {/* Mobile Bottom Navigation Bar */}
        <nav
          aria-label="Mobile quick navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#FCFBF8] border-t border-[#D8D2C2] grid grid-cols-5 h-14"
        >
          {ADMIN_NAV.slice(0, 5).map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                    isActive ? 'text-[#E8412C] font-semibold' : 'text-[#52584D]'
                  }`
                }
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <ConfirmDialog
        open={logoutConfirmOpen}
        title="Log out of Aeterna CRM?"
        description="You will need to sign in again to access leads, meetings, and settings."
        confirmLabel="Log out"
        destructive
        onConfirm={() => void confirmLogout()}
        onClose={() => setLogoutConfirmOpen(false)}
      />
    </div>
  );
}
