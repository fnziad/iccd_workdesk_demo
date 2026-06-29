import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { tasksApi } from "@/api/tasks";
import { useAuth } from "@/hooks/useAuth";
import {
  Search,
  Filter,
  ClipboardList,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  User,
  Flag,
  AlertCircle
} from "lucide-react";

const STATUS_OPTIONS = ["ALL", "NOT_STARTED", "IN_PROGRESS", "COMPLETED", "OVERDUE", "ASSIGNEE_DISABLED", "REOPENED"];
const DIVISION_OPTIONS = ["ALL", "AUDIT", "COMPLIANCE", "MONITORING"];
const PRIORITY_OPTIONS = ["ALL", "LOW", "NORMAL", "HIGH", "URGENT"];
const INBOX_TABS = [
  { label: "All", status: "ALL" },
  { label: "To Start", status: "NOT_STARTED" },
  { label: "Active", status: "IN_PROGRESS" },
  { label: "Overdue", status: "OVERDUE" },
  { label: "Completed", status: "COMPLETED" },
];

const PRIORITY_COLORS: Record<string, string> = {
  LOW: "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800",
  NORMAL: "bg-blue-500/10 text-blue-700 border-blue-500/20",
  HIGH: "bg-amber-500/10 text-amber-700 border-amber-500/20",
  URGENT: "bg-red-500/10 text-red-700 border-red-500/20",
};

export default function TaskList() {
  const { canCreateTasks } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(searchParams.get("status") || "ALL");
  const [division, setDivision] = useState("ALL");
  const [priority, setPriority] = useState("ALL");
  const [page, setPage] = useState(1);
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    setStatus(searchParams.get("status") || "ALL");
    setPage(1);
  }, [searchParams]);

  const chooseStatus = (nextStatus: string) => {
    setStatus(nextStatus);
    setPage(1);
    if (nextStatus === "ALL") {
      setSearchParams({});
    } else {
      setSearchParams({ status: nextStatus });
    }
  };

  const { data, isLoading, isError } = useQuery({
    queryKey: ['tasks', 'list', { status: status === "ALL" ? undefined : status, division: division === "ALL" ? undefined : division, priority: priority === "ALL" ? undefined : priority, search: search || undefined, page, limit: 15 }],
    queryFn: () => tasksApi.listTasks({ status: status === "ALL" ? undefined : status, division: division === "ALL" ? undefined : division, priority: priority === "ALL" ? undefined : priority, search: search || undefined, page, limit: 15 })
  });

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="page-title">Tasks</h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            {data?.total || 0} tasks total
          </p>
        </div>
        {canCreateTasks && (
          <Link
            to="/tasks/create"
            className="btn-primary w-fit"
          >
            <ClipboardList size={16} />
            New Task
          </Link>
        )}
      </div>

      <div className="minimal-card p-1.5 flex flex-wrap gap-1">
        {INBOX_TABS.map((tab) => (
          <button
            key={tab.status}
            onClick={() => chooseStatus(tab.status)}
            className={`h-9 px-4 rounded-sm text-xs font-semibold transition-colors border ${
              status === tab.status
                ? "bg-teal-500/20 text-slate-700 dark:text-slate-300 border-teal-500/30"
                : "border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:bg-slate-950 hover:text-slate-700 dark:text-slate-300"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search & Filters */}
      <div className="minimal-card p-5 space-y-4">
        <div className="flex gap-3">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-600 dark:text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search tasks..."
              className="w-full h-11 pl-10 pr-4 rounded-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400 placeholder:text-slate-500 dark:text-slate-400 transition-all"
            />
          </div>
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`h-11 px-5 rounded-sm border text-sm font-semibold transition-colors flex items-center gap-2 ${
              showFilters ? "border-teal-500/30 bg-teal-500/10 text-slate-700 dark:text-slate-300" : "border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:bg-slate-950"
            }`}
          >
            <Filter size={16} />
            Filters
          </button>
        </div>

        {showFilters && (
          <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-2 uppercase tracking-wider">Division</label>
              <div className="flex flex-wrap gap-2">
                {DIVISION_OPTIONS.map((d) => (
                  <button
                    key={d}
                    onClick={() => { setDivision(d); setPage(1); }}
                    className={`px-4 py-2 rounded-sm text-xs font-semibold transition-colors border ${
                      division === d
                        ? "bg-teal-500/10 border-teal-500/30 text-slate-700 dark:text-slate-300"
                        : "bg-transparent border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-teal-500/30 hover:text-slate-900 dark:hover:text-slate-100"
                    }`}
                  >
                    {d === "ALL" ? "All Divisions" : d.replace(/_/g, " ")}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-2 uppercase tracking-wider">Priority</label>
              <div className="flex flex-wrap gap-2">
                {PRIORITY_OPTIONS.map((p) => (
                  <button
                    key={p}
                    onClick={() => { setPriority(p); setPage(1); }}
                    className={`px-4 py-2 rounded-sm text-xs font-semibold transition-colors border ${
                      priority === p
                        ? "bg-teal-500/10 border-teal-500/30 text-slate-700 dark:text-slate-300"
                        : "bg-transparent border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-teal-500/30 hover:text-slate-900 dark:hover:text-slate-100"
                    }`}
                  >
                    {p === "ALL" ? "All Priorities" : p}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Tasks Inbox */}
      <div className="minimal-card overflow-hidden divide-y divide-zinc-800/50">
        {isLoading ? (
          Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="p-5 flex gap-4">
              <div className="w-10 h-10 bg-slate-50 dark:bg-slate-950 rounded-sm animate-pulse shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 bg-slate-50 dark:bg-slate-950 rounded animate-pulse w-1/3" />
                <div className="h-3 bg-slate-50 dark:bg-slate-950 rounded animate-pulse w-1/4" />
              </div>
            </div>
          ))
        ) : isError ? (
          <div className="py-16 text-center">
            <AlertCircle size={32} className="mx-auto text-red-700 mb-3" />
            <p className="text-sm text-red-500">Could not load tasks.</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-4 text-xs px-4 py-2 rounded-sm border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:bg-slate-950 font-semibold"
            >
              Retry
            </button>
          </div>
        ) : data?.tasks.length === 0 ? (
          <div className="py-20 text-center px-4">
            <div className="w-16 h-16 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm flex items-center justify-center mx-auto mb-4">
              <ClipboardList size={32} className="text-slate-600 dark:text-slate-400" />
            </div>
            <p className="text-base font-bold text-slate-900 dark:text-slate-100">No tasks found</p>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-sm mx-auto">
              There are no tasks matching your current filters. Try adjusting them or clear your search.
            </p>
          </div>
        ) : (
          data?.tasks.map((task) => (
            <Link
              key={task.id}
              to={`/tasks/${task.id}`}
              className="block p-5 hover:bg-white dark:bg-slate-900 transition-colors group relative"
            >
              {task.status === "OVERDUE" && (
                <div className="absolute left-0 top-0 bottom-0 w-1 bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.8)]" />
              )}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-2 flex-wrap">
                    {task.trackingId && (
                      <span className="text-[10px] px-2 py-0.5 rounded-sm bg-teal-50 text-teal-700 font-mono-data font-bold border border-teal-100">
                        {task.trackingId}
                      </span>
                    )}
                    <span className={`text-[10px] px-2 py-0.5 rounded-sm font-bold tracking-wider uppercase border ${PRIORITY_COLORS[task.priority] || ""}`}>
                      {task.priority}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-sm bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 font-semibold border border-slate-200 dark:border-slate-800">
                      {task.division}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold">
                      {task.taskType.replace(/_/g, " ")}
                    </span>
                    {task.isCrossWing && (
                      <span className="text-[10px] px-2 py-0.5 rounded-sm bg-blue-50 text-blue-700 font-bold border border-blue-100">
                        CROSS-WING
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 group-hover:text-slate-700 dark:text-slate-300 transition-colors line-clamp-1 pr-4">
                    {task.title}
                  </h3>
                  <div className="flex items-center gap-4 mt-3 flex-wrap">
                    <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                      <User size={14} className="text-slate-500 dark:text-slate-400" />
                      <span className="truncate max-w-[150px]">{task.assigneeName}</span>
                    </div>
                    {task.deadline && (
                      <div className={`flex items-center gap-1.5 text-xs ${task.status === 'OVERDUE' ? 'text-red-700 font-semibold' : 'text-slate-500 dark:text-slate-400'}`}>
                        <Clock size={14} className={task.status === 'OVERDUE' ? 'text-red-700' : 'text-slate-500 dark:text-slate-400'} />
                        <span className="font-mono-data">{new Date(task.deadline).toLocaleDateString("en-GB")}</span>
                      </div>
                    )}
                  </div>
                </div>
                
                <div className="flex items-center gap-4 shrink-0 sm:flex-col sm:items-end sm:justify-center">
                  <span className={`status-badge ${
                    task.status === "COMPLETED" ? "status-completed" :
                    task.status === "IN_PROGRESS" ? "status-inprogress" :
                    task.status === "OVERDUE" ? "status-overdue" :
                    task.status === "ASSIGNEE_DISABLED" ? "status-overdue" :
                    task.status === "REOPENED" ? "status-pending" :
                    "status-notstarted"
                  }`}>
                    {task.status.replace(/_/g, " ")}
                  </span>
                  <div className="w-8 h-8 rounded-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-400 group-hover:border-teal-500/30 group-hover:text-slate-700 dark:text-slate-300 group-hover:bg-teal-500/10 transition-all shrink-0">
                    <ArrowRight size={14} />
                  </div>
                </div>
              </div>
            </Link>
          ))
        )}

        {/* Pagination */}
        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-between px-5 py-4 border-t border-slate-200 dark:border-slate-800">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Page {page} of {data.totalPages}
            </span>
            <div className="flex gap-2">
              <button
                onClick={() => setPage(Math.max(1, page - 1))}
                disabled={page <= 1}
                className="p-2 rounded-sm border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:bg-slate-950 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                onClick={() => setPage(Math.min(data.totalPages, page + 1))}
                disabled={page >= data.totalPages}
                className="p-2 rounded-sm border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:bg-slate-950 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
