import { Link } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { dashboardApi } from "@/api/dashboard";
import { useAuth } from "@/hooks/useAuth";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import {
  ClipboardList,
  PlayCircle,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Clock,
  Award,
  Building2,
  Flame,
  Users,
} from "lucide-react";

const STATUS_COLORS: Record<string, string> = {
  NOT_STARTED: "#a1a1aa",
  IN_PROGRESS: "#3b82f6",
  COMPLETED: "#10b981",
  OVERDUE: "#ef4444",
};

const PRIORITY_COLORS: Record<string, string> = {
  LOW: "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400",
  NORMAL: "bg-blue-50 text-blue-700",
  HIGH: "bg-amber-50 text-amber-700",
  URGENT: "bg-red-50 text-red-700",
};

const WINGS_BY_DIVISION: Record<string, string[]> = {
  AUDIT: [
    "Risk-Based Internal Audit (RBIA) Wing",
    "Online Monitoring and FX Audit Wing",
    "Special Investigation Wing",
    "IT Audit Wing",
    "Risk-Based Monitoring Wing",
  ],
  COMPLIANCE: ["RBIA Compliance", "External and Regulatory Compliance", "IT Audit Compliance"],
  MONITORING: ["Monitoring"],
};

const DIVISION_OPTIONS = ["ALL", "AUDIT", "COMPLIANCE", "MONITORING"];

export default function Dashboard() {
  const { user, isHead, isAdmin, isICCDHead, isDivisionHead, isWingHead, canCreateTasks } = useAuth();
  const canViewGlobalScope = isAdmin || isICCDHead;
  const fixedDivision = isDivisionHead || isWingHead ? user?.division || "ALL" : "ALL";
  const fixedWing = isWingHead ? user?.wing || "ALL" : "ALL";
  const [scopeDivision, setScopeDivision] = useState(canViewGlobalScope ? "ALL" : fixedDivision);
  const [scopeWing, setScopeWing] = useState(fixedWing);

  useEffect(() => {
    if (canViewGlobalScope) return;
    setScopeDivision(fixedDivision);
    setScopeWing(fixedWing);
  }, [canViewGlobalScope, fixedDivision, fixedWing]);

  const dashboardParams = useMemo(() => ({
    division: scopeDivision === "ALL" ? undefined : scopeDivision,
    wing: scopeWing === "ALL" ? undefined : scopeWing,
  }), [scopeDivision, scopeWing]);
  
  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['dashboard', 'stats', dashboardParams],
    queryFn: () => dashboardApi.getStats(dashboardParams)
  });
  
  const { data: recentTasks, isLoading: tasksLoading } = useQuery({
    queryKey: ['dashboard', 'recentTasks', dashboardParams],
    queryFn: () => dashboardApi.getRecentTasks(dashboardParams)
  });
  
  const { data: workload } = useQuery({
    queryKey: ['dashboard', 'workload', dashboardParams],
    queryFn: () => dashboardApi.getEmployeeWorkload(dashboardParams),
    enabled: isHead
  });

  const { data: performers } = useQuery({
    queryKey: ['dashboard', 'performers', dashboardParams],
    queryFn: () => dashboardApi.getPerformers(dashboardParams),
    enabled: isHead
  });

  const { data: wingWorkload } = useQuery({
    queryKey: ['dashboard', 'wingWorkload', dashboardParams],
    queryFn: () => dashboardApi.getWingWorkload(dashboardParams),
    enabled: isHead
  });

  const { data: priorityBreakdown } = useQuery({
    queryKey: ['dashboard', 'priorityBreakdown', dashboardParams],
    queryFn: () => dashboardApi.getPriorityBreakdown(dashboardParams),
    enabled: isHead
  });

  const overview = stats?.overview || { total: 0, not_started: 0, in_progress: 0, completed: 0, overdue: 0, urgent: 0 };
  const visibleDivisionOptions = canViewGlobalScope ? DIVISION_OPTIONS : [fixedDivision].filter(Boolean);
  const scopeTitle = canViewGlobalScope
    ? "Switch between ICCD, division, and wing views."
    : isDivisionHead
      ? `Showing only your ${fixedDivision} division.`
      : isWingHead
        ? `Showing only your ${fixedWing} wing.`
        : "Showing your assigned work.";

  const kpiCards = [
    { label: "Total Tasks", value: overview.total, icon: ClipboardList, color: "text-slate-700 dark:text-slate-300", bg: "bg-slate-50 dark:bg-slate-950" },
    { label: "In Progress", value: overview.in_progress, icon: PlayCircle, color: "text-blue-700", bg: "bg-blue-500/10", pulse: true },
    { label: "Completed", value: overview.completed, icon: CheckCircle2, color: "text-emerald-700", bg: "bg-emerald-500/10" },
    { label: "Overdue", value: overview.overdue, icon: AlertTriangle, color: "text-red-700", bg: "bg-red-500/10" },
  ];

  const wingData = (wingWorkload || []).map((item: any) => ({
    ...item,
    shortWing: (item.wing || item.division || "Unassigned")
      .replace("Risk-Based Internal Audit (RBIA) Wing", "RBIA")
      .replace("Online Monitoring and FX Audit Wing", "Online/FX")
      .replace("Special Investigation Wing", "Investigation")
      .replace("External and Regulatory Compliance", "Regulatory")
      .replace("Risk-Based Monitoring Wing", "RBM"),
  }));

  const priorityData = (priorityBreakdown || []).map((item: any) => ({
    name: item.priority,
    total: item.total || 0,
    open: item.open || 0,
    overdue: item.overdue || 0,
    color: item.priority === "URGENT" ? "#ef4444" : item.priority === "HIGH" ? "#f59e0b" : item.priority === "NORMAL" ? "#3b82f6" : "#64748b",
  }));

  const leadershipAlerts = [
    ...(wingData || [])
      .filter((wing: any) => wing.overdue > 0 || wing.urgent > 0)
      .slice(0, 4)
      .map((wing: any) => ({
        label: wing.shortWing,
        detail: `${wing.overdue} overdue, ${wing.urgent} urgent`,
        tone: wing.overdue > 0 ? "text-red-700 bg-red-50 border-red-100" : "text-amber-700 bg-amber-50 border-amber-100",
      })),
    ...((workload || [])
      .filter((person: any) => person.isBottleneck || person.isOverloaded)
      .slice(0, 3)
      .map((person: any) => ({
        label: person.name,
        detail: `${person.activeTasks} active, ${person.overdueTasks} overdue`,
        tone: person.isBottleneck ? "text-red-700 bg-red-50 border-red-100" : "text-amber-700 bg-amber-50 border-amber-100",
      }))),
  ].slice(0, 5);

  const pieData = [
    { name: "Not Started", value: overview.not_started || 0, color: STATUS_COLORS.NOT_STARTED },
    { name: "In Progress", value: overview.in_progress || 0, color: STATUS_COLORS.IN_PROGRESS },
    { name: "Completed", value: overview.completed || 0, color: STATUS_COLORS.COMPLETED },
    { name: "Overdue", value: overview.overdue || 0, color: STATUS_COLORS.OVERDUE },
  ].filter((d) => d.value > 0);

  const dueSoonTasks = (recentTasks || []).filter((task: any) => {
    if (!task.deadline || task.status === "COMPLETED") return false;
    const deadline = new Date(task.deadline).getTime();
    const now = Date.now();
    const twoDays = 2 * 24 * 60 * 60 * 1000;
    return deadline >= now && deadline <= now + twoDays;
  });
  const actionItems = [
    {
      label: "Overdue work",
      count: overview.overdue || 0,
      description: "Needs escalation or an immediate update",
      to: "/tasks?status=OVERDUE",
      icon: AlertTriangle,
      tone: "text-red-700 bg-red-500/10 border-red-500/20",
    },
    {
      label: "Due soon",
      count: dueSoonTasks.length,
      description: "Deadlines landing in the next 48 hours",
      to: "/tasks",
      icon: Clock,
      tone: "text-amber-700 bg-amber-500/10 border-amber-500/20",
    },
    {
      label: "Ready to start",
      count: overview.not_started || 0,
      description: "Assigned tasks with no progress yet",
      to: "/tasks?status=NOT_STARTED",
      icon: PlayCircle,
      tone: "text-blue-700 bg-blue-500/10 border-blue-500/20",
    },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Welcome back, {user?.name} — {user?.designation}
          </p>
        </div>
        {canCreateTasks && (
          <Link
            to="/tasks/create"
            className="btn-primary"
          >
            <ClipboardList size={16} />
            Create Task
          </Link>
        )}
      </div>

      {isHead && (
        <div className="minimal-card p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Building2 size={16} className="text-teal-600" />
            <div>
              <h3 className="section-title">Dashboard Scope</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">{scopeTitle}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {visibleDivisionOptions.map((division) => (
              <button
                key={division}
                onClick={() => {
                  if (!canViewGlobalScope) return;
                  setScopeDivision(division);
                  setScopeWing("ALL");
                }}
                disabled={!canViewGlobalScope}
                className={`px-3 py-2 rounded-sm border text-xs font-semibold ${
                  scopeDivision === division
                    ? "bg-teal-600 text-white border-teal-600"
                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-teal-300"
                }`}
              >
                {division === "ALL" ? "ICCD Overall" : division}
              </button>
            ))}
          </div>
          {scopeDivision !== "ALL" && (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                onClick={() => {
                  if (!isWingHead) setScopeWing("ALL");
                }}
                disabled={isWingHead}
                className={`px-3 py-1.5 rounded-sm border text-[11px] font-semibold ${scopeWing === "ALL" ? "bg-slate-800 text-white border-slate-800" : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400"}`}
              >
                All Wings
              </button>
              {(WINGS_BY_DIVISION[scopeDivision] || []).map((wing) => (
                <button
                  key={wing}
                  onClick={() => {
                    if (!isWingHead) setScopeWing(wing);
                  }}
                  disabled={isWingHead && wing !== fixedWing}
                  className={`px-3 py-1.5 rounded-sm border text-[11px] font-semibold ${scopeWing === wing ? "bg-slate-800 text-white border-slate-800" : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-teal-300"}`}
                >
                  {wing}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => (
          <div key={card.label} className="kpi-card">
            <div className="flex items-center justify-between mb-3">
              <div className={`p-2 rounded-sm ${card.bg}`}>
                <card.icon size={16} className={card.color} />
              </div>
              {card.pulse && (
                <span className="w-2 h-2 bg-teal-600 rounded-sm animate-pulse-dot" />
              )}
            </div>
            <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              {statsLoading ? "-" : card.value}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-400 uppercase tracking-wider font-medium mt-1">
              {card.label}
            </div>
          </div>
        ))}
      </div>

      <div className="minimal-card overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="section-title">Action Queue</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">The next work that needs attention</p>
          </div>
          <Link to="/tasks" className="inline-flex items-center gap-1 text-xs text-slate-700 dark:text-slate-300 hover:text-teal-300 font-medium">
            Open Inbox <ArrowRight size={12} />
          </Link>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-zinc-100">
          {actionItems.map((item) => (
            <Link key={item.label} to={item.to} className="p-5 hover:bg-white dark:bg-slate-900 transition-colors">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{item.label}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{item.description}</p>
                </div>
                <div className={`shrink-0 w-9 h-9 rounded-sm border flex items-center justify-center ${item.tone}`}>
                  <item.icon size={16} />
                </div>
              </div>
              <div className="mt-4 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {statsLoading || tasksLoading ? "-" : item.count}
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* Leadership Insight Row */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        <div className="minimal-card p-5 xl:col-span-3">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="section-title">Wing Workload</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">Active, completed, and overdue work by wing.</p>
            </div>
            <Users size={18} className="text-teal-600" />
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={wingData} margin={{ top: 8, right: 12, left: -18, bottom: 36 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="shortWing" tick={{ fontSize: 10, fill: "#64748b" }} interval={0} angle={-20} textAnchor="end" height={56} />
                <YAxis tick={{ fontSize: 10, fill: "#64748b" }} allowDecimals={false} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="notStarted" name="Not Started" stackId="work" fill="#94a3b8" />
                <Bar dataKey="inProgress" name="In Progress" stackId="work" fill="#3b82f6" />
                <Bar dataKey="completed" name="Completed" stackId="work" fill="#10b981" />
                <Bar dataKey="overdue" name="Overdue" stackId="work" fill="#ef4444" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="minimal-card p-5 xl:col-span-2">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="section-title">Leadership Attention</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">Wings and people needing review.</p>
            </div>
            <Flame size={18} className="text-red-600" />
          </div>
          <div className="space-y-2">
            {leadershipAlerts.length ? leadershipAlerts.map((alert) => (
              <div key={`${alert.label}-${alert.detail}`} className={`rounded-sm border px-3 py-2 ${alert.tone}`}>
                <p className="text-sm font-bold">{alert.label}</p>
                <p className="text-xs mt-0.5">{alert.detail}</p>
              </div>
            )) : (
              <div className="rounded-sm border border-emerald-100 bg-emerald-50 text-emerald-700 px-3 py-4">
                <p className="text-sm font-bold">No urgent leadership blockers</p>
                <p className="text-xs mt-1">No wing or employee is currently flagged from the selected scope.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="minimal-card p-5">
          <h3 className="section-title mb-4">Priority Risk Mix</h3>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={priorityData} margin={{ top: 8, right: 12, left: -18, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#64748b" }} />
                <YAxis tick={{ fontSize: 10, fill: "#64748b" }} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="open" name="Open" fill="#14b8a6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="overdue" name="Overdue" fill="#ef4444" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="minimal-card p-5">
          <h3 className="section-title mb-4">Task Status Distribution</h3>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={75}
                  paddingAngle={4}
                  dataKey="value"
                >
                  {pieData.map((entry, index) => (
                    <Cell key={index} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap gap-3 mt-2">
            {pieData.map((d) => (
              <div key={d.name} className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-sm" style={{ backgroundColor: d.color }} />
                <span className="text-[10px] text-slate-500 dark:text-slate-400">{d.name}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Tasks Table */}
      <div className="minimal-card overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="section-title">Recent Tasks</h3>
          <Link to="/tasks" className="inline-flex items-center gap-1 text-xs text-slate-700 dark:text-slate-300 hover:text-teal-300 font-medium">
            View All <ArrowRight size={12} />
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full data-table">
            <thead>
              <tr>
                <th>Task Name</th>
                <th>Division</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Assignee</th>
                <th>Deadline</th>
              </tr>
            </thead>
            <tbody>
              {tasksLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={6} className="py-4">
                      <div className="h-4 bg-slate-50 dark:bg-slate-950 rounded animate-pulse w-3/4" />
                    </td>
                  </tr>
                ))
              ) : recentTasks?.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-slate-600 dark:text-slate-400">
                    No tasks found
                  </td>
                </tr>
              ) : (
                recentTasks?.slice(0, 8).map((task) => (
                  <tr key={task.id}>
                    <td>
                      <Link to={`/tasks/${task.id}`} className="text-sm font-medium text-slate-900 dark:text-slate-100 hover:text-slate-700 dark:text-slate-300 transition-colors line-clamp-1 max-w-xs">
                        {task.trackingId && <span className="mr-2 text-[10px] font-mono-data text-teal-700">{task.trackingId}</span>}
                        {task.title}
                      </Link>
                    </td>
                    <td>
                      <span className="text-xs px-2 py-0.5 rounded-sm bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 font-medium">
                        {task.division}
                      </span>
                    </td>
                    <td>
                      <span className={`text-xs px-2 py-0.5 rounded-sm font-medium ${PRIORITY_COLORS[task.priority] || ""}`}>
                        {task.priority}
                      </span>
                    </td>
                    <td>
                      <span className={`status-badge ${
                        task.status === "COMPLETED" ? "status-completed" :
                        task.status === "IN_PROGRESS" ? "status-inprogress" :
                        task.status === "OVERDUE" ? "status-overdue" :
                        "status-notstarted"
                      }`}>
                        {task.status.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="text-sm text-slate-600 dark:text-slate-400">{task.assigneeName}</td>
                    <td className="font-mono-data text-xs text-slate-500 dark:text-slate-400">
                      {task.deadline ? new Date(task.deadline).toLocaleDateString("en-GB") : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Employee Workload */}
      {isHead && workload && workload.length > 0 && (
        <div className="minimal-card overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="section-title">Employee Workload Overview</h3>
            <Link to="/employees" className="inline-flex items-center gap-1 text-xs text-slate-700 dark:text-slate-300 hover:text-teal-300 font-medium">
              View All <ArrowRight size={12} />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Designation</th>
                  <th>Division</th>
                  <th className="text-right">Active Tasks</th>
                  <th className="text-right">Overdue</th>
                  <th>Flags</th>
                </tr>
              </thead>
              <tbody>
                {workload.slice(0, 8).map((emp) => (
                  <tr key={emp.id}>
                    <td className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      <Link to={`/employees/${emp.id}`} className="hover:text-teal-700">{emp.name}</Link>
                    </td>
                    <td className="text-xs text-slate-600 dark:text-slate-400">{emp.designation}</td>
                    <td>
                      <span className="text-xs px-2 py-0.5 rounded-sm bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 font-medium">
                        {emp.division}
                      </span>
                    </td>
                    <td className="text-right font-mono-data text-sm text-slate-700 dark:text-slate-300">{emp.activeTasks}</td>
                    <td className="text-right font-mono-data text-sm text-slate-700 dark:text-slate-300">{emp.overdueTasks}</td>
                    <td>
                      <div className="flex gap-1.5">
                        {emp.isBottleneck && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-50 text-red-700 font-medium">
                            Bottleneck
                          </span>
                        )}
                        {emp.isOverloaded && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 font-medium">
                            Overloaded
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {isHead && performers && performers.length > 0 && (
        <div className="minimal-card overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Award size={18} className="text-teal-600" />
              <h3 className="section-title">Performer Analytics</h3>
            </div>
            <span className="text-xs text-slate-600 dark:text-slate-400">Based on delivery, overdue load, and on-time completion</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 p-5">
            {performers.slice(0, 6).map((person: any) => (
              <div key={person.id} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Link to={`/employees/${person.id}`} className="text-sm font-bold text-slate-900 dark:text-slate-100 hover:text-teal-700">{person.name}</Link>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{person.designation}</p>
                    <p className="text-[10px] text-slate-500 mt-1 font-mono-data">{person.employeeId}</p>
                  </div>
                  <div className="text-center">
                    <div className="w-10 h-10 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center text-lg font-bold">
                      {person.band}
                    </div>
                    <p className="text-[10px] text-slate-500 mt-1">{person.performanceScore}%</p>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded bg-slate-50 dark:bg-slate-950 p-2">
                    <p className="text-base font-bold text-slate-900 dark:text-slate-100">{person.completedTasks}</p>
                    <p className="text-[10px] text-slate-500">Done</p>
                  </div>
                  <div className="rounded bg-emerald-50 p-2">
                    <p className="text-base font-bold text-emerald-700">{person.onTimeRate}%</p>
                    <p className="text-[10px] text-emerald-700">On Time</p>
                  </div>
                  <div className="rounded bg-red-50 p-2">
                    <p className="text-base font-bold text-red-700">{person.overdueTasks}</p>
                    <p className="text-[10px] text-red-700">Overdue</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Urgent Alert */}
      {overview.urgent > 0 && (
        <div className="flex items-center gap-3 p-4 rounded-sm bg-red-500/10 border-red-200 shadow-[0_0_15px_rgba(239,68,68,0.1)]">
          <AlertTriangle size={18} className="text-red-500 shrink-0" />
          <div>
            <p className="text-sm font-medium text-red-700">
              {overview.urgent} urgent {overview.urgent === 1 ? "task requires" : "tasks require"} immediate attention
            </p>
            <Link to="/tasks?priority=URGENT" className="text-xs text-red-500 hover:underline">
              View urgent tasks
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
