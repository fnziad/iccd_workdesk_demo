import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { activityApi } from "@/api/activity";
import { Activity, AlertCircle, Clock, Filter, RotateCcw, Search } from "lucide-react";

const ACTION_LABELS: Record<string, string> = {
  AUTH_LOGIN: "Login",
  AUTH_LOGOUT: "Logout",
  TASK_CREATED: "Task Created",
  TASK_UPDATED: "Task Updated",
  TASK_DELETED: "Task Deleted",
  TASK_FORWARDED: "Task Forwarded",
  TASK_REASSIGNED: "Task Reassigned",
  TASK_PROGRESS_UPDATED: "Progress Updated",
  SUBTASK_UPDATED: "Subtask Updated",
  FILE_UPLOADED: "File Uploaded",
  REPORT_GENERATED: "Report Generated",
  BACKUP_TRIGGERED: "Backup Triggered",
  USER_APPROVED: "User Approved",
  USER_REJECTED: "User Rejected",
  USER_DISABLED: "User Disabled",
  USER_ENABLED: "User Enabled",
};

const ACTION_COLORS: Record<string, string> = {
  AUTH_LOGIN: "bg-emerald-50 text-emerald-700",
  AUTH_LOGOUT: "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400",
  TASK_CREATED: "bg-blue-50 text-blue-700",
  TASK_UPDATED: "bg-blue-50 text-blue-700",
  TASK_DELETED: "bg-red-50 text-red-700",
  TASK_FORWARDED: "bg-amber-50 text-amber-700",
  TASK_REASSIGNED: "bg-amber-50 text-amber-700",
  TASK_PROGRESS_UPDATED: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300",
  REPORT_GENERATED: "bg-purple-50 text-purple-600",
  BACKUP_TRIGGERED: "bg-indigo-50 text-indigo-700",
  USER_APPROVED: "bg-emerald-50 text-emerald-700",
  USER_REJECTED: "bg-red-50 text-red-700",
  USER_DISABLED: "bg-red-50 text-red-700",
  USER_ENABLED: "bg-emerald-50 text-emerald-700",
};

const ACTION_OPTIONS = [
  "AUTH_LOGIN",
  "AUTH_LOGOUT",
  "AUTH_FAILED",
  "TASK_CREATED",
  "TASK_UPDATED",
  "TASK_DELETED",
  "TASK_RESTORED",
  "TASK_FORWARDED",
  "TASK_REASSIGNED",
  "TASK_PROGRESS_UPDATED",
  "TASK_DELEGATED",
  "SUBTASK_UPDATED",
  "FILE_UPLOADED",
  "FILE_DOWNLOADED",
  "REPORT_GENERATED",
  "BACKUP_TRIGGERED",
  "USER_APPROVED",
  "USER_REJECTED",
  "USER_DISABLED",
  "USER_ENABLED",
];

const DIVISION_OPTIONS = ["AUDIT", "COMPLIANCE", "MONITORING", "ICCD"];
const TARGET_OPTIONS = ["task", "subtask", "user", "report", "file", "auth", "system"];

export default function ActivityLog() {
  const [filters, setFilters] = useState({
    action: "",
    division: "",
    actorSearch: "",
    targetType: "",
    targetId: "",
    dateFrom: "",
    dateTo: "",
  });

  const queryParams = {
    limit: 100,
    action: filters.action || undefined,
    division: filters.division || undefined,
    actor_search: filters.actorSearch || undefined,
    target_type: filters.targetType || undefined,
    target_id: filters.targetId || undefined,
    date_from: filters.dateFrom ? `${filters.dateFrom}T00:00:00` : undefined,
    date_to: filters.dateTo ? `${filters.dateTo}T23:59:59` : undefined,
  };

  const { data, isLoading, isError } = useQuery({
    queryKey: ['activity', 'list', queryParams],
    queryFn: () => activityApi.listLogs(queryParams)
  });

  const hasFilters = Object.values(filters).some(Boolean);
  const resetFilters = () => setFilters({
    action: "",
    division: "",
    actorSearch: "",
    targetType: "",
    targetId: "",
    dateFrom: "",
    dateTo: "",
  });

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="page-title">Activity Log</h1>
        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
          {data?.total ?? 0} recorded activities. Super Admin can review all users and narrow the list by user, action, division, target, and date.
        </p>
      </div>

      <div className="minimal-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-sm bg-teal-50 text-teal-700 flex items-center justify-center">
              <Filter size={16} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Filtered Activity Review</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Use clear filters before investigating a user or task history.</p>
            </div>
          </div>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-sm border border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-900"
            >
              <RotateCcw size={14} />
              Clear
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">User name or employee ID</span>
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={filters.actorSearch}
                onChange={(event) => setFilters({ ...filters, actorSearch: event.target.value })}
                placeholder="Search user"
                className="w-full h-10 pl-9 pr-3 rounded-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Action</span>
            <select
              value={filters.action}
              onChange={(event) => setFilters({ ...filters, action: event.target.value })}
              className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
            >
              <option value="">All actions</option>
              {ACTION_OPTIONS.map((action) => (
                <option key={action} value={action}>{ACTION_LABELS[action] || action.replace(/_/g, " ")}</option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Division</span>
            <select
              value={filters.division}
              onChange={(event) => setFilters({ ...filters, division: event.target.value })}
              className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
            >
              <option value="">All divisions</option>
              {DIVISION_OPTIONS.map((division) => (
                <option key={division} value={division}>{division}</option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Target type</span>
            <select
              value={filters.targetType}
              onChange={(event) => setFilters({ ...filters, targetType: event.target.value })}
              className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
            >
              <option value="">All targets</option>
              {TARGET_OPTIONS.map((target) => (
                <option key={target} value={target}>{target}</option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Target ID</span>
            <input
              value={filters.targetId}
              onChange={(event) => setFilters({ ...filters, targetId: event.target.value })}
              placeholder="Task, file, user, report ID"
              className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">From</span>
              <input
                type="date"
                value={filters.dateFrom}
                onChange={(event) => setFilters({ ...filters, dateFrom: event.target.value })}
                className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">To</span>
              <input
                type="date"
                value={filters.dateTo}
                onChange={(event) => setFilters({ ...filters, dateTo: event.target.value })}
                className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
              />
            </label>
          </div>
        </div>
      </div>

      <div className="minimal-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full data-table">
            <thead>
              <tr>
                <th>Action</th>
                <th>User</th>
                <th>Type</th>
                <th>Target</th>
                <th>Division</th>
                <th>IP</th>
                <th>Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={7} className="py-4">
                      <div className="h-4 bg-slate-50 dark:bg-slate-950 rounded animate-pulse w-3/4" />
                    </td>
                  </tr>
                ))
              ) : isError ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center">
                    <AlertCircle size={32} className="mx-auto text-red-300 mb-3" />
                    <p className="text-sm text-red-500">Could not load activity logs</p>
                  </td>
                </tr>
              ) : data?.logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center">
                    <Activity size={32} className="mx-auto text-slate-700 dark:text-slate-300 mb-3" />
                    <p className="text-sm text-slate-600 dark:text-slate-400">No activity recorded yet</p>
                  </td>
                </tr>
              ) : (
                data?.logs.map((log) => (
                  <tr key={log.id}>
                    <td>
                      <span className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-sm font-medium ${ACTION_COLORS[log.action] || "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400"}`}>
                        <Activity size={10} />
                        {ACTION_LABELS[log.action] || log.action.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td>
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">{log.actorName || "Unknown"}</p>
                      <p className="text-[11px] font-mono-data text-slate-500">{log.actorEmployeeId || "—"}</p>
                    </td>
                    <td className="text-xs text-slate-500 dark:text-slate-400 capitalize">{log.targetType || "system"}</td>
                    <td className="font-mono-data text-xs text-slate-500 dark:text-slate-400">{log.targetId || "—"}</td>
                    <td>
                      {log.division && (
                        <span className="text-xs px-2 py-0.5 rounded-sm bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 font-medium">
                          {log.division}
                        </span>
                      )}
                    </td>
                    <td className="font-mono-data text-xs text-slate-500 dark:text-slate-400">{log.ipAddress || "—"}</td>
                    <td className="font-mono-data text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                      <Clock size={10} />
                      {new Date(log.createdAt).toLocaleString("en-GB")}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
