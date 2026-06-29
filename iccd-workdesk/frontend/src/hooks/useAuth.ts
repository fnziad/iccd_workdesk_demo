import { useCallback, useMemo } from "react";

interface AuthUser {
  id: number;
  employeeId: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: string;
  division: string;
  wing: string | null;
  designation: string | null;
  status: string;
  forcePasswordChange?: boolean;
}

const STORAGE_KEY = "iccd_user";
const LEGACY_TOKEN_KEY = "iccd_token";

export function useAuth() {
  const userStr = localStorage.getItem(STORAGE_KEY);
  const user: AuthUser | null = userStr ? JSON.parse(userStr) : null;
  const isAuthenticated = !!user;

  const login = useCallback((data: { token: string; user: AuthUser }) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data.user));
    localStorage.removeItem(LEGACY_TOKEN_KEY);
    window.location.href = "/";
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/v1/users/logout", { method: "POST", credentials: "include" });
    } catch {
      // ignore
    }
    localStorage.removeItem(LEGACY_TOKEN_KEY);
    localStorage.removeItem(STORAGE_KEY);
    window.location.href = "/login";
  }, []);

  const isAdmin = user?.role === "SUPER_ADMIN";
  const isICCDHead = user?.role === "ICCD_HEAD";
  const isDivisionHead = ["AUDIT_HEAD", "COMPLIANCE_HEAD", "MONITORING_HEAD"].includes(user?.role || "");
  const isWingHead = user?.role === "WING_HEAD";
  const isHead = isAdmin || isICCDHead || isDivisionHead;
  const canCreateTasks = isHead || isWingHead;

  return useMemo(
    () => ({
      user,
      isAuthenticated,
      isAdmin,
      isICCDHead,
      isDivisionHead,
      isWingHead,
      isHead,
      canCreateTasks,
      login,
      logout,
    }),
    [user, isAuthenticated, isAdmin, isICCDHead, isDivisionHead, isWingHead, isHead, canCreateTasks, login, logout]
  );
}
