import { lazy, Suspense, type ReactNode } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import AppShell from "@/components/AppShell";

const Login = lazy(() => import("@/pages/Login"));
const Dashboard = lazy(() => import("@/pages/Dashboard"));
const TaskList = lazy(() => import("@/pages/TaskList"));
const TaskDetail = lazy(() => import("@/pages/TaskDetail"));
const CreateTask = lazy(() => import("@/pages/CreateTask"));
const Employees = lazy(() => import("@/pages/Employees"));
const EmployeeDetail = lazy(() => import("@/pages/EmployeeDetail"));
const Reports = lazy(() => import("@/pages/Reports"));
const ActivityLog = lazy(() => import("@/pages/ActivityLog"));
const Profile = lazy(() => import("@/pages/Profile"));
const Notifications = lazy(() => import("@/pages/Notifications"));
const AdminUsers = lazy(() => import("@/pages/AdminUsers"));
const RecycleBin = lazy(() => import("@/pages/RecycleBin"));
const Storage = lazy(() => import("@/pages/Storage"));

function PageFallback() {
  return (
    <div className="h-full min-h-64 flex items-center justify-center">
      <div className="h-8 w-8 rounded-full border-2 border-zinc-200 border-t-teal-500 animate-spin" />
    </div>
  );
}

function page(node: ReactNode) {
  return <Suspense fallback={<PageFallback />}>{node}</Suspense>;
}

function AuthGuard({ children }: { children: ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user?.forcePasswordChange && location.pathname !== "/profile") {
    return <Navigate to="/profile" replace />;
  }
  return <AppShell>{children}</AppShell>;
}

function AdminGuard({ children }: { children: ReactNode }) {
  const { isAuthenticated, isAdmin, user } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user?.forcePasswordChange) return <Navigate to="/profile" replace />;
  if (!isAdmin) return <Navigate to="/" replace />;
  return <AppShell>{children}</AppShell>;
}

function RegistrationReviewGuard({ children }: { children: ReactNode }) {
  const { isAuthenticated, isHead, user } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user?.forcePasswordChange) return <Navigate to="/profile" replace />;
  if (!isHead) return <Navigate to="/" replace />;
  return <AppShell>{children}</AppShell>;
}

function TaskCreateGuard({ children }: { children: ReactNode }) {
  const { isAuthenticated, canCreateTasks, user } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user?.forcePasswordChange) return <Navigate to="/profile" replace />;
  if (!canCreateTasks) return <Navigate to="/tasks" replace />;
  return <AppShell>{children}</AppShell>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={page(<Login />)} />
      <Route path="/" element={<AuthGuard>{page(<Dashboard />)}</AuthGuard>} />
      <Route path="/tasks" element={<AuthGuard>{page(<TaskList />)}</AuthGuard>} />
      <Route path="/tasks/create" element={<TaskCreateGuard>{page(<CreateTask />)}</TaskCreateGuard>} />
      <Route path="/tasks/:id" element={<AuthGuard>{page(<TaskDetail />)}</AuthGuard>} />
      <Route path="/employees" element={<AuthGuard>{page(<Employees />)}</AuthGuard>} />
      <Route path="/employees/:id" element={<AuthGuard>{page(<EmployeeDetail />)}</AuthGuard>} />
      <Route path="/reports" element={<AuthGuard>{page(<Reports />)}</AuthGuard>} />
      <Route path="/activity" element={<AuthGuard>{page(<ActivityLog />)}</AuthGuard>} />
      <Route path="/profile" element={<AuthGuard>{page(<Profile />)}</AuthGuard>} />
      <Route path="/notifications" element={<AuthGuard>{page(<Notifications />)}</AuthGuard>} />
      <Route path="/admin/users" element={<RegistrationReviewGuard>{page(<AdminUsers />)}</RegistrationReviewGuard>} />
      <Route path="/admin/recycle" element={<AdminGuard>{page(<RecycleBin />)}</AdminGuard>} />
      <Route path="/admin/storage" element={<AdminGuard>{page(<Storage />)}</AdminGuard>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
