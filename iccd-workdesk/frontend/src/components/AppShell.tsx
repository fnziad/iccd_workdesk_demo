import { useState, useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { notificationsApi } from "@/api/notifications";
import {
  LayoutDashboard,
  ClipboardList,
  Users,
  FileBarChart,
  Activity,
  Bell,
  LogOut,
  Shield,
  Trash2,
  HardDrive,
  Settings,
  Menu,
} from "lucide-react";
import { ThemeToggle } from "./ThemeToggle";

interface NavItem {
  label: string;
  path: string;
  icon: React.ElementType;
  roles: string[];
}

const navItems: NavItem[] = [
  { label: "Dashboard", path: "/", icon: LayoutDashboard, roles: ["*"] },
  { label: "Tasks", path: "/tasks", icon: ClipboardList, roles: ["*"] },
  { label: "Create Task", path: "/tasks/create", icon: ClipboardList, roles: ["SUPER_ADMIN", "ICCD_HEAD", "AUDIT_HEAD", "COMPLIANCE_HEAD", "MONITORING_HEAD", "WING_HEAD"] },
  { label: "Employee Overview", path: "/employees", icon: Users, roles: ["SUPER_ADMIN", "ICCD_HEAD", "AUDIT_HEAD", "COMPLIANCE_HEAD", "MONITORING_HEAD", "WING_HEAD"] },
  { label: "Reports", path: "/reports", icon: FileBarChart, roles: ["SUPER_ADMIN", "ICCD_HEAD", "AUDIT_HEAD", "COMPLIANCE_HEAD", "MONITORING_HEAD", "WING_HEAD"] },
  { label: "Activity Log", path: "/activity", icon: Activity, roles: ["SUPER_ADMIN", "ICCD_HEAD", "AUDIT_HEAD", "COMPLIANCE_HEAD", "MONITORING_HEAD"] },
  { label: "User Review", path: "/admin/users", icon: Shield, roles: ["SUPER_ADMIN", "ICCD_HEAD", "AUDIT_HEAD", "COMPLIANCE_HEAD", "MONITORING_HEAD"] },
  { label: "Recycle Bin", path: "/admin/recycle", icon: Trash2, roles: ["SUPER_ADMIN"] },
  { label: "Storage & Backup", path: "/admin/storage", icon: HardDrive, roles: ["SUPER_ADMIN"] },
  { label: "Notifications", path: "/notifications", icon: Bell, roles: ["*"] },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showIdleWarning, setShowIdleWarning] = useState(false);
  const warningTimeoutRef = useRef<NodeJS.Timeout>();
  const idleTimeoutRef = useRef<NodeJS.Timeout>();

  const { data: notificationsData } = useQuery({
    queryKey: ['notifications', 'unreadCount'],
    queryFn: () => notificationsApi.listNotifications({ unreadOnly: true, limit: 1 }),
    refetchInterval: 60000, // Refresh every minute
  });

  const unreadCount = notificationsData?.unread_count || 0;

  useEffect(() => {
    const IDLE_WARNING_MS = 40 * 60 * 1000;
    const IDLE_TIMEOUT_MS = 45 * 60 * 1000;

    const resetIdleTimeout = () => {
      setShowIdleWarning(false);
      if (warningTimeoutRef.current) clearTimeout(warningTimeoutRef.current);
      if (idleTimeoutRef.current) clearTimeout(idleTimeoutRef.current);
      warningTimeoutRef.current = setTimeout(() => {
        setShowIdleWarning(true);
      }, IDLE_WARNING_MS);
      idleTimeoutRef.current = setTimeout(() => {
        logout();
      }, IDLE_TIMEOUT_MS);
    };

    const events = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart', 'iccd:session-continue'];
    events.forEach(event => document.addEventListener(event, resetIdleTimeout, true));

    resetIdleTimeout();

    return () => {
      if (warningTimeoutRef.current) clearTimeout(warningTimeoutRef.current);
      if (idleTimeoutRef.current) clearTimeout(idleTimeoutRef.current);
      events.forEach(event => document.removeEventListener(event, resetIdleTimeout, true));
    };
  }, [logout]);

  const userRole = user?.role || "EMPLOYEE";

  const filteredNav = navItems.filter((item) => {
    if (item.roles.includes("*")) return true;
    if (user?.role === "SUPER_ADMIN") return true;
    return item.roles.includes(userRole);
  });

  const isActive = (path: string) => {
    if (path === "/") return location.pathname === "/";
    return location.pathname.startsWith(path);
  };

  return (
    <div className="flex h-screen bg-slate-50">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 w-64 bg-slate-900 border-r border-slate-800 flex flex-col transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Logo */}
        <div className="h-14 px-5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-sm bg-[#0284c7] flex items-center justify-center">
              <span className="text-white text-xs font-bold tracking-wider">IC</span>
            </div>
            <div>
              <h1 className="text-sm font-semibold text-white leading-tight">ICCD WorkDesk</h1>
              <p className="text-[10px] text-slate-400 font-mono-data tracking-widest uppercase leading-tight">DEMO LAB</p>
            </div>
          </div>
        </div>

        {/* User Profile */}
        <div className="px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-sm bg-slate-800 flex items-center justify-center text-slate-300 text-xs font-semibold border border-slate-700">
              {user?.name?.charAt(0) || "U"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-white truncate">{user?.name}</p>
              <p className="text-[11px] text-slate-400 font-mono-data truncate">{user?.employeeId}</p>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
          {filteredNav.map((item) => {
            const active = isActive(item.path);
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setSidebarOpen(false)}
                className={`nav-link !text-slate-300 hover:!bg-slate-800 hover:!text-white ${active ? "!bg-slate-800 !text-white !border-[#0284c7]" : ""}`}
              >
                <item.icon size={16} strokeWidth={active ? 2 : 1.5} className={active ? "text-[#0284c7]" : "text-slate-400"} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Bottom actions */}
        <div className="p-3 border-t border-slate-800 space-y-0.5">
          <Link to="/profile" className="nav-link !text-slate-300 hover:!bg-slate-800 hover:!text-white">
            <Settings size={16} className="text-slate-400" />
            <span>Profile</span>
          </Link>
          <button
            onClick={logout}
            className="w-full flex items-center gap-3 px-3 py-2 text-sm font-medium text-red-400 rounded-sm hover:bg-slate-800 hover:text-red-300 transition-none"
          >
            <LogOut size={16} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-slate-50 dark:bg-slate-950 transition-colors">
        {/* Top Header */}
        <header className="h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between px-4 lg:px-8 shrink-0 z-30 transition-colors">
          <div className="flex items-center">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-sm hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
            >
              <Menu size={18} />
            </button>
          </div>
          
          <div className="flex items-center gap-4">
            <ThemeToggle />
            <Link
              to="/notifications"
              className="relative p-2 rounded-sm hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-none"
            >
              <Bell size={18} />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 flex h-2 w-2 items-center justify-center rounded-full bg-red-600 ring-2 ring-white dark:ring-slate-900">
                  <span className="sr-only">{unreadCount} unread notifications</span>
                </span>
              )}
            </Link>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto p-4 lg:p-8">
          <div className="max-w-7xl mx-auto">
            {children}
          </div>
        </main>
      </div>

      {showIdleWarning && (
        <div className="fixed inset-x-4 bottom-4 z-[60] sm:left-auto sm:right-4 sm:w-96 bg-white border border-slate-200 rounded-sm shadow-lg p-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 text-amber-600">
              <Shield size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900">Session expiring soon</p>
              <p className="mt-1 text-xs text-slate-500">
                Activity has been idle for 40 minutes. Any interaction keeps this session active.
              </p>
              <div className="mt-4 flex items-center gap-2">
                <button
                  onClick={() => {
                    setShowIdleWarning(false);
                    document.dispatchEvent(new Event("iccd:session-continue"));
                  }}
                  className="btn-primary h-8"
                >
                  Stay Signed In
                </button>
                <button
                  onClick={logout}
                  className="btn-secondary h-8"
                >
                  Sign Out
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
