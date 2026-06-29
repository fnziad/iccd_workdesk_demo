import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { usersApi } from "@/api/users";
import { Activity, AlertCircle, ArrowLeft, BarChart3, CheckCircle2, Clock, Mail, Phone, User } from "lucide-react";

const statusClass: Record<string, string> = {
  COMPLETED: "bg-emerald-50 text-emerald-700",
  IN_PROGRESS: "bg-blue-50 text-blue-700",
  OVERDUE: "bg-red-50 text-red-700",
  NOT_STARTED: "bg-slate-100 text-slate-600",
  REOPENED: "bg-amber-50 text-amber-700",
};

function TaskRow({ task }: { task: any }) {
  return (
    <Link to={`/tasks/${task.id}`} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 p-3 hover:bg-slate-50 dark:hover:bg-slate-900">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
          {task.tracking_id && <span className="mr-2 font-mono-data text-[10px] text-teal-700">{task.tracking_id}</span>}
          {task.title}
        </p>
        <p className="text-xs text-slate-500 mt-1">{task.division} · {task.wing || "No wing"} · {task.task_type?.replace(/_/g, " ")}</p>
      </div>
      <span className={`shrink-0 rounded px-2 py-1 text-[10px] font-semibold ${statusClass[task.status] || "bg-slate-100 text-slate-600"}`}>
        {task.status?.replace(/_/g, " ")}
      </span>
    </Link>
  );
}

export default function EmployeeDetail() {
  const { id } = useParams();
  const userId = Number(id);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["users", "profile-overview", userId],
    queryFn: () => usersApi.getProfileOverview(userId),
    enabled: Number.isFinite(userId),
  });

  if (isLoading) {
    return <div className="max-w-6xl mx-auto minimal-card p-8 text-sm text-slate-500">Loading employee profile...</div>;
  }

  if (isError || !data) {
    return (
      <div className="max-w-6xl mx-auto minimal-card p-8 text-center">
        <AlertCircle size={32} className="mx-auto text-red-400 mb-3" />
        <p className="text-sm text-red-600">Could not load employee profile.</p>
        <Link to="/employees" className="mt-3 inline-flex text-sm text-teal-700">Back to employees</Link>
      </div>
    );
  }

  const employee = data.user;
  const stats = data.taskStats || {};
  const kpi = data.kpi;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <Link to="/employees" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-700">
        <ArrowLeft size={16} /> Back to Employee Overview
      </Link>

      <div className="minimal-card p-6">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="w-16 h-16 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center text-xl font-bold">
              {employee.name?.charAt(0)}
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{employee.name}</h1>
              <p className="text-sm text-slate-500 mt-1">{employee.designation}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="rounded bg-slate-100 px-2 py-1 text-xs font-mono-data">{employee.employeeId}</span>
                <span className="rounded bg-blue-50 px-2 py-1 text-xs text-blue-700">{employee.role?.replace(/_/g, " ")}</span>
                <span className="rounded bg-teal-50 px-2 py-1 text-xs text-teal-700">{employee.division}</span>
                {employee.wing && <span className="rounded bg-slate-100 px-2 py-1 text-xs">{employee.wing}</span>}
                <span className="rounded bg-emerald-50 px-2 py-1 text-xs text-emerald-700">{employee.status?.replace(/_/g, " ")}</span>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-slate-600">
            {employee.phone && <div className="flex items-center gap-2"><Phone size={14} /> {employee.phone}</div>}
            {employee.email && <div className="flex items-center gap-2"><Mail size={14} /> {employee.email}</div>}
            {employee.extNo && <div className="flex items-center gap-2"><User size={14} /> Ext: {employee.extNo}</div>}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          ["Total", stats.total ?? 0, BarChart3, "text-slate-700 bg-slate-50"],
          ["Active", stats.in_progress ?? stats.inProgress ?? 0, Clock, "text-blue-700 bg-blue-50"],
          ["Completed", stats.completed ?? 0, CheckCircle2, "text-emerald-700 bg-emerald-50"],
          ["Overdue", stats.overdue ?? 0, AlertCircle, "text-red-700 bg-red-50"],
          ["KPI", kpi ? `${kpi.score}% ${kpi.band}` : "No snapshot", BarChart3, "text-teal-700 bg-teal-50"],
        ].map(([label, value, Icon, tone]: any) => (
          <div key={label} className="minimal-card p-4">
            <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${tone}`}><Icon size={16} /></div>
            <p className="mt-3 text-xl font-bold text-slate-900 dark:text-slate-100">{value}</p>
            <p className="text-xs text-slate-500 uppercase tracking-wider">{label}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="minimal-card p-5">
            <h2 className="section-title mb-4">Current Work</h2>
            <div className="space-y-2">
              {data.activeTasks.length ? data.activeTasks.map((task: any) => <TaskRow key={task.id} task={task} />) : <p className="text-sm text-slate-500">No active tasks.</p>}
            </div>
          </div>
          <div className="minimal-card p-5">
            <h2 className="section-title mb-4">Completed History</h2>
            <div className="space-y-2">
              {data.completedTasks.length ? data.completedTasks.map((task: any) => <TaskRow key={task.id} task={task} />) : <p className="text-sm text-slate-500">No completed tasks yet.</p>}
            </div>
          </div>
          <div className="minimal-card p-5">
            <h2 className="section-title mb-4">Overdue History</h2>
            <div className="space-y-2">
              {data.overdueTasks.length ? data.overdueTasks.map((task: any) => <TaskRow key={task.id} task={task} />) : <p className="text-sm text-slate-500">No overdue tasks.</p>}
            </div>
          </div>
        </div>

        <div className="minimal-card p-5">
          <div className="flex items-center gap-2 mb-4">
            <Activity size={16} className="text-teal-600" />
            <h2 className="section-title">User Activity History</h2>
          </div>
          <div className="space-y-3">
            {data.activityLogs.length ? data.activityLogs.map((log: any) => (
              <div key={log.id} className="border-l-2 border-slate-200 pl-3">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">{log.action?.replace(/_/g, " ")}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">{new Date(log.created_at).toLocaleString()}</p>
                {log.target_type && <p className="text-[11px] text-slate-500">{log.target_type} {log.target_id}</p>}
              </div>
            )) : <p className="text-sm text-slate-500">No activity recorded yet.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
