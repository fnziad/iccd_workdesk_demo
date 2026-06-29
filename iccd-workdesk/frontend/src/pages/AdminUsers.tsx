import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { usersApi } from "@/api/users";
import { useAuth } from "@/hooks/useAuth";
import { CheckCircle2, Lock, Shield, UserCheck, UserX, XCircle } from "lucide-react";

const ROLE_OPTIONS = [
  "SUPER_ADMIN", "ICCD_HEAD", "AUDIT_HEAD", "COMPLIANCE_HEAD",
  "MONITORING_HEAD", "WING_HEAD", "EMPLOYEE",
];

const STATUS_OPTIONS = [
  { value: "ACTIVE", label: "Active" },
  { value: "PENDING_APPROVAL", label: "Pending" },
  { value: "LOCKED", label: "Locked" },
  { value: "DISABLED", label: "Disabled" },
  { value: "REJECTED", label: "Rejected" },
];

const ROLE_COLORS: Record<string, string> = {
  SUPER_ADMIN: "bg-purple-50 text-purple-600",
  ICCD_HEAD: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300",
  AUDIT_HEAD: "bg-blue-50 text-blue-700",
  COMPLIANCE_HEAD: "bg-indigo-50 text-indigo-600",
  MONITORING_HEAD: "bg-cyan-50 text-cyan-600",
  WING_HEAD: "bg-amber-50 text-amber-700",
  EMPLOYEE: "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400",
};

export default function AdminUsers() {
  const { isAdmin } = useAuth();
  const [search, setSearch] = useState("");
  const [editingUser, setEditingUser] = useState<number | null>(null);
  const [editRole, setEditRole] = useState("");
  const [editStatus, setEditStatus] = useState("");
  const [tempPassword, setTempPassword] = useState("");

  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['users', 'list', { search: search || undefined, limit: 100 }],
    queryFn: () => usersApi.listUsers({ search: search || undefined, limit: 100 })
  });

  const { data: pendingData, isLoading: isPendingLoading, isError: isPendingError } = useQuery({
    queryKey: ['users', 'registration-requests'],
    queryFn: () => usersApi.listRegistrationRequests({ limit: 50 }),
  });

  const updateRole = useMutation({
    mutationFn: usersApi.updateRole,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setEditingUser(null);
    },
  });

  const decideRegistration = useMutation({
    mutationFn: usersApi.decideRegistration,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
  });

  const resetPassword = useMutation({
    mutationFn: usersApi.resetPassword,
    onSuccess: (data) => {
      setTempPassword(data.temp_password || data.tempPassword);
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
  });

  const updateStatus = useMutation({
    mutationFn: usersApi.updateStatus,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setEditingUser(null);
    },
  });

  const startEdit = (user: any) => {
    setEditingUser(user.id);
    setEditRole(user.role);
    setEditStatus(user.status);
  };

  const saveEdit = (userId: number) => {
    updateRole.mutate({ id: userId, role: editRole as any });
    updateStatus.mutate({ id: userId, status: editStatus as any });
  };

  const rejectRegistration = (userId: number) => {
    const reason = window.prompt("Reason for rejection");
    if (reason === null) return;
    decideRegistration.mutate({ id: userId, approved: false, reason });
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="page-title">User Review</h1>
        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">Review pending registrations and manage employee access</p>
      </div>

      <section className="minimal-card overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Registration Queue</h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">Approve valid employees before they can sign in</p>
          </div>
          <span className="text-xs px-2 py-1 rounded-sm bg-amber-50 text-amber-700 font-medium">
            {pendingData?.total ?? 0} pending
          </span>
        </div>

        <div className="divide-y divide-zinc-100">
          {isPendingLoading ? (
            Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="p-4">
                <div className="h-4 bg-slate-50 dark:bg-slate-950 rounded animate-pulse w-1/3" />
                <div className="h-3 bg-slate-50 dark:bg-slate-950 rounded animate-pulse w-1/2 mt-2" />
              </div>
            ))
          ) : isPendingError ? (
            <div className="p-6 text-sm text-red-500">Could not load registration requests.</div>
          ) : pendingData?.users.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-600 dark:text-slate-400">No registration requests are waiting for review</div>
          ) : (
            pendingData?.users.map((u) => (
              <div key={u.id} className="p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{u.name}</p>
                    <span className="font-mono-data text-xs text-slate-600 dark:text-slate-400">{u.employeeId}</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {u.designation || "Employee"} · {u.division}{u.wing ? ` · ${u.wing}` : ""}{u.email ? ` · ${u.email}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => decideRegistration.mutate({ id: u.id, approved: true })}
                    disabled={decideRegistration.isPending}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <CheckCircle2 size={14} />
                    Approve
                  </button>
                  <button
                    onClick={() => rejectRegistration(u.id)}
                    disabled={decideRegistration.isPending}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-red-500/30 text-red-700 text-xs font-medium hover:bg-red-50 disabled:opacity-60"
                  >
                    <XCircle size={14} />
                    Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {isAdmin && (
        <div className="minimal-card p-4">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search employees..."
            className="w-full h-10 px-4 rounded-sm border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400"
          />
        </div>
      )}

      {isAdmin && <div className="minimal-card overflow-hidden">
        {tempPassword && (
          <div className="m-4 p-3 rounded-sm bg-amber-50 border border-amber-100 text-amber-700 text-xs">
            Temporary password: <span className="font-mono-data font-semibold">{tempPassword}</span>
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="w-full data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>ID</th>
                <th>Division</th>
                <th>Role</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}><td colSpan={6} className="py-4"><div className="h-4 bg-slate-50 dark:bg-slate-950 rounded animate-pulse w-3/4" /></td></tr>
                ))
              ) : data?.users.length === 0 ? (
                <tr><td colSpan={6} className="py-12 text-center text-sm text-slate-600 dark:text-slate-400">No users found</td></tr>
              ) : (
                data?.users.map((u) => (
                  <tr key={u.id}>
                    <td className="text-sm font-medium text-slate-900 dark:text-slate-100">{u.name}</td>
                    <td className="font-mono-data text-xs text-slate-500 dark:text-slate-400">{u.employeeId}</td>
                    <td>
                      <span className="text-xs px-2 py-0.5 rounded-sm bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 font-medium">
                        {u.division}
                      </span>
                    </td>
                    <td>
                      {editingUser === u.id ? (
                        <select
                          value={editRole}
                          onChange={(e) => setEditRole(e.target.value)}
                          className="h-8 px-2 rounded border border-slate-200 dark:border-slate-800 text-xs bg-white dark:bg-slate-900"
                        >
                          {ROLE_OPTIONS.map((r) => (
                            <option key={r} value={r}>{r.replace(/_/g, " ")}</option>
                          ))}
                        </select>
                      ) : (
                        <span className={`text-xs px-2 py-0.5 rounded-sm font-medium ${ROLE_COLORS[u.role] || ""}`}>
                          {u.role.replace(/_/g, " ")}
                        </span>
                      )}
                    </td>
                    <td>
                      {editingUser === u.id ? (
                        <select
                          value={editStatus}
                          onChange={(e) => setEditStatus(e.target.value)}
                          className="h-8 px-2 rounded border border-slate-200 dark:border-slate-800 text-xs bg-white dark:bg-slate-900"
                        >
                          {STATUS_OPTIONS.map((s) => (
                            <option key={s.value} value={s.value}>{s.label}</option>
                          ))}
                        </select>
                      ) : (
                        <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-sm font-medium ${
                          u.status === "ACTIVE" ? "bg-emerald-50 text-emerald-700" :
                          u.status === "PENDING_APPROVAL" ? "bg-amber-50 text-amber-700" :
                          u.status === "LOCKED" ? "bg-orange-50 text-orange-600" :
                          "bg-red-50 text-red-700"
                        }`}>
                          {u.status === "ACTIVE" && <UserCheck size={10} />}
                          {u.status === "LOCKED" && <Lock size={10} />}
                          {u.status === "DISABLED" && <UserX size={10} />}
                          {u.status.replace(/_/g, " ")}
                        </span>
                      )}
                    </td>
                    <td>
                      {editingUser === u.id ? (
                        <div className="flex gap-2">
                          <button
                            onClick={() => saveEdit(u.id)}
                            className="text-xs px-3 py-1.5 bg-teal-600 text-white rounded-md hover:bg-teal-700 transition-colors"
                          >
                            Save
                          </button>
                          <button
                            onClick={() => setEditingUser(null)}
                            className="text-xs px-3 py-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:bg-slate-950 rounded-md transition-colors"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => startEdit(u)}
                          className="text-xs px-3 py-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:bg-slate-950 rounded-md transition-colors flex items-center gap-1"
                        >
                          <Shield size={10} />
                          Manage
                        </button>
                      )}
                      {editingUser !== u.id && (
                        <button
                          onClick={() => resetPassword.mutate(u.id)}
                          disabled={resetPassword.isPending}
                          className="ml-2 text-xs px-3 py-1.5 text-amber-700 hover:bg-amber-50 rounded-md transition-colors"
                        >
                          Reset Password
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>}
    </div>
  );
}
