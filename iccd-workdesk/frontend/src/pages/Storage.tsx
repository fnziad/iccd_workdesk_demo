import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { dashboardApi } from "@/api/dashboard";
import { AlertTriangle, Clock, Database, HardDrive, ShieldCheck } from "lucide-react";

export default function Storage() {
  const queryClient = useQueryClient();
  const { data, isLoading, isError } = useQuery({
    queryKey: ['storage-stats'],
    queryFn: dashboardApi.getStorageStats
  });
  const manualBackup = useMutation({
    mutationFn: dashboardApi.triggerManualBackup,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['storage-stats'] }),
  });
  const runJob = useMutation({
    mutationFn: dashboardApi.runJob,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['storage-stats'] }),
  });

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto flex items-center justify-center py-20">
        <div className="w-6 h-6 border-2 border-teal-500/30 border-t-teal-500 rounded-sm animate-spin" />
      </div>
    );
  }

  const stats = data || {};
  const counts = stats.counts || {};
  const warningThreshold = stats.storage_warning_threshold || 80;
  const blockThreshold = stats.upload_block_threshold || 95;
  const storagePercent = stats.storage_usage_percent || 0;
  const storageTone = storagePercent >= blockThreshold
    ? "bg-red-50 text-red-700 border-red-100"
    : storagePercent >= warningThreshold
      ? "bg-amber-50 text-amber-700 border-amber-100"
      : "bg-emerald-50 text-emerald-700 border-emerald-100";

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="page-title">Storage & Backup</h1>
        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">Monitor storage usage and manage backups</p>
      </div>

      {isError && (
        <div className="flex items-start gap-2 p-4 rounded-sm bg-red-50 text-red-700 text-sm border border-red-100">
          <AlertTriangle size={16} className="shrink-0 mt-0.5" />
          <span>Storage statistics are unavailable. Check backend database connectivity and permissions.</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="minimal-card p-5 text-center">
          <div className="w-10 h-10 rounded-sm bg-blue-50 flex items-center justify-center mx-auto mb-3">
            <Database size={18} className="text-blue-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono-data">{counts.users || 0}</p>
          <p className="text-[10px] text-slate-600 dark:text-slate-400 uppercase mt-1">Employees</p>
        </div>
        <div className="minimal-card p-5 text-center">
          <div className="w-10 h-10 rounded-sm bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto mb-3">
            <HardDrive size={18} className="text-teal-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono-data">{counts.tasks || 0}</p>
          <p className="text-[10px] text-slate-600 dark:text-slate-400 uppercase mt-1">Tasks</p>
        </div>
        <div className="minimal-card p-5 text-center">
          <div className="w-10 h-10 rounded-sm bg-purple-50 flex items-center justify-center mx-auto mb-3">
            <Clock size={18} className="text-purple-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono-data">Auto</p>
          <p className="text-[10px] text-slate-600 dark:text-slate-400 uppercase mt-1">Backup</p>
        </div>
      </div>

      <div className="minimal-card p-6">
        <h3 className="section-title mb-4">Storage Information</h3>
        <div className="space-y-3">
          <div className="flex justify-between py-2 border-b border-zinc-50">
            <span className="text-sm text-slate-500 dark:text-slate-400">Database Engine</span>
            <span className="text-sm font-medium text-slate-900 dark:text-slate-100">{stats.engine}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-zinc-50">
            <span className="text-sm text-slate-500 dark:text-slate-400">Current Size</span>
            <span className="text-sm font-medium text-slate-900 dark:text-slate-100">{stats.database_size_mb} MB</span>
          </div>
          <div className="flex justify-between py-2 border-b border-zinc-50">
            <span className="text-sm text-slate-500 dark:text-slate-400">Storage Path</span>
            <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate max-w-xs">{stats.storage_path || "—"}</span>
          </div>
          <div className="py-2 border-b border-zinc-50">
            <div className="flex justify-between mb-2">
              <span className="text-sm text-slate-500 dark:text-slate-400">Storage Guardrail</span>
              <span className={`text-xs px-2 py-1 rounded-sm border font-medium ${storageTone}`}>
                {storagePercent ? `${storagePercent}% used` : "Path pending"}
              </span>
            </div>
            <div className="h-2 rounded-sm bg-slate-50 dark:bg-slate-950 overflow-hidden">
              <div
                className={`h-full ${storagePercent >= blockThreshold ? "bg-red-500" : storagePercent >= warningThreshold ? "bg-amber-500" : "bg-emerald-500"}`}
                style={{ width: `${Math.min(storagePercent, 100)}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-2">
              Warn at {warningThreshold}% and block uploads at {blockThreshold}%.
            </p>
          </div>
          <div className="flex justify-between py-2 border-b border-zinc-50">
            <span className="text-sm text-slate-500 dark:text-slate-400">Backup Schedule</span>
            <span className="text-sm font-medium text-slate-900 dark:text-slate-100">{stats.backup_schedule}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-zinc-50">
            <span className="text-sm text-slate-500 dark:text-slate-400">Retention Period</span>
            <span className="text-sm font-medium text-slate-900 dark:text-slate-100">{stats.retention_period}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-zinc-50">
            <span className="text-sm text-slate-500 dark:text-slate-400">Activity Logs</span>
            <span className="text-sm font-medium text-slate-900 dark:text-slate-100 font-mono-data">{counts.activity_logs || 0} records</span>
          </div>
          <div className="flex justify-between py-2">
            <span className="text-sm text-slate-500 dark:text-slate-400">Notifications</span>
            <span className="text-sm font-medium text-slate-900 dark:text-slate-100 font-mono-data">{counts.notifications || 0} records</span>
          </div>
        </div>
      </div>

      <div className="minimal-card p-6">
        <h3 className="section-title mb-4">Manual Controls</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <button
            onClick={() => manualBackup.mutate()}
            disabled={manualBackup.isPending}
            className="h-11 rounded-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            {manualBackup.isPending ? "Creating Backup..." : "Trigger Manual Backup"}
          </button>
          <button
            onClick={() => runJob.mutate("kpi")}
            disabled={runJob.isPending}
            className="h-11 rounded-sm bg-teal-600 text-white text-sm font-medium hover:bg-teal-700 disabled:opacity-50"
          >
            {runJob.isPending ? "Running Job..." : "Recalculate KPI Snapshots"}
          </button>
        </div>
        {manualBackup.data && (
          <p className="text-xs text-emerald-700 mt-3">Backup manifest created: {manualBackup.data.manifest_path}</p>
        )}
        {(manualBackup.isError || runJob.isError) && (
          <p className="text-xs text-red-500 mt-3">Operation failed. Check backend logs and permissions.</p>
        )}
      </div>

      <div className="minimal-card p-6">
        <h3 className="section-title mb-4">Operations Readiness</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="p-4 rounded-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <ShieldCheck size={16} className="text-emerald-700 mb-2" />
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Access</p>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">Super Admin only</p>
          </div>
          <div className="p-4 rounded-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <Clock size={16} className="text-blue-700 mb-2" />
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Backup Window</p>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{stats.backup_schedule || "Daily at 02:00 AM"}</p>
          </div>
          <div className="p-4 rounded-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <AlertTriangle size={16} className="text-amber-700 mb-2" />
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Manual Backup</p>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">Manifest endpoint available</p>
          </div>
        </div>
      </div>
    </div>
  );
}
