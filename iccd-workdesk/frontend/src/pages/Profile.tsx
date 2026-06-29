import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { authApi } from "@/api/auth";
import { useAuth } from "@/hooks/useAuth";
import { User, Shield, Calendar, Phone, Mail, AlertCircle, CheckCircle2 } from "lucide-react";

export default function Profile() {
  const { user } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const { data: userData } = useQuery({
    queryKey: ['users', 'me'],
    queryFn: authApi.getMe
  });

  const me = userData || user;
  const changePassword = useMutation({
    mutationFn: authApi.changePassword,
    onSuccess: () => {
      const nextUser = { ...me, forcePasswordChange: false };
      localStorage.setItem("iccd_user", JSON.stringify(nextUser));
      setCurrentPassword("");
      setNewPassword("");
      setError("");
      setMessage("Password changed successfully.");
      window.location.href = "/";
    },
    onError: (err: any) => {
      const detail = err.response?.data?.detail;
      setError(detail?.message || (typeof detail === "string" ? detail : err.message) || "Password change failed");
      setMessage("");
    },
  });

  const submitPasswordChange = (event: React.FormEvent) => {
    event.preventDefault();
    changePassword.mutate({ currentPassword, newPassword });
  };

  if (!me) {
    return <div className="max-w-2xl mx-auto text-center py-16"><p className="text-slate-600 dark:text-slate-400">Loading profile...</p></div>;
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="page-title">My Profile</h1>
        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">View and manage your account information</p>
      </div>

      {me.forcePasswordChange && (
        <div className="flex items-start gap-2 p-4 rounded-sm bg-amber-50 border border-amber-100 text-amber-700 text-sm">
          <AlertCircle size={16} className="shrink-0 mt-0.5" />
          <span>Your account is using a temporary password. Change it before continuing.</span>
        </div>
      )}

      <div className="minimal-card overflow-hidden">
        <div className="px-6 py-6 bg-[#0284c7]">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-sm bg-white dark:bg-slate-900/20 flex items-center justify-center text-slate-900 dark:text-slate-100 text-xl font-bold">
              {me.name?.charAt(0) || "U"}
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">{me.name}</h2>
              <p className="text-sm text-teal-100">{me.designation}</p>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex items-center gap-3 p-3 rounded-sm bg-white dark:bg-slate-900">
              <User size={16} className="text-slate-600 dark:text-slate-400" />
              <div>
                <p className="text-[10px] text-slate-600 dark:text-slate-400 uppercase tracking-wider">Employee ID</p>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100 font-mono-data">{me.employeeId}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 p-3 rounded-sm bg-white dark:bg-slate-900">
              <Shield size={16} className="text-slate-600 dark:text-slate-400" />
              <div>
                <p className="text-[10px] text-slate-600 dark:text-slate-400 uppercase tracking-wider">Role</p>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{me.role?.replace(/_/g, " ")}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 p-3 rounded-sm bg-white dark:bg-slate-900">
              <Mail size={16} className="text-slate-600 dark:text-slate-400" />
              <div>
                <p className="text-[10px] text-slate-600 dark:text-slate-400 uppercase tracking-wider">Email</p>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{me.email || "—"}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 p-3 rounded-sm bg-white dark:bg-slate-900">
              <Phone size={16} className="text-slate-600 dark:text-slate-400" />
              <div>
                <p className="text-[10px] text-slate-600 dark:text-slate-400 uppercase tracking-wider">Phone</p>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{me.phone || "—"}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 p-3 rounded-sm bg-white dark:bg-slate-900">
              <User size={16} className="text-slate-600 dark:text-slate-400" />
              <div>
                <p className="text-[10px] text-slate-600 dark:text-slate-400 uppercase tracking-wider">Division</p>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{me.division}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 p-3 rounded-sm bg-white dark:bg-slate-900">
              <Calendar size={16} className="text-slate-600 dark:text-slate-400" />
              <div>
                <p className="text-[10px] text-slate-600 dark:text-slate-400 uppercase tracking-wider">Status</p>
                <span className={`inline-flex items-center text-xs px-2 py-0.5 rounded-sm font-medium ${
                  me.status === "ACTIVE" ? "bg-emerald-50 text-emerald-700" :
                  me.status === "PENDING_APPROVAL" ? "bg-amber-50 text-amber-700" :
                  "bg-red-50 text-red-700"
                }`}>{me.status?.replace(/_/g, " ")}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="minimal-card p-6">
        <h2 className="section-title mb-4">Change Password</h2>
        {error && (
          <div className="mb-4 flex items-start gap-2 p-3 rounded-sm bg-red-50 text-red-700 text-xs">
            <AlertCircle size={14} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
        {message && (
          <div className="mb-4 flex items-start gap-2 p-3 rounded-sm bg-emerald-50 text-emerald-700 text-xs">
            <CheckCircle2 size={14} className="shrink-0 mt-0.5" />
            <span>{message}</span>
          </div>
        )}
        <form onSubmit={submitPasswordChange} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Current Password</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">New Password</label>
            <input
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400"
              required
            />
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={changePassword.isPending}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium rounded-sm transition-colors disabled:opacity-50"
            >
              {changePassword.isPending ? "Updating..." : "Update Password"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
