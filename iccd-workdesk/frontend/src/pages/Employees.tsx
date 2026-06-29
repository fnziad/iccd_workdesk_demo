import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { usersApi } from "@/api/users";
import { AlertCircle, Mail, Phone, Search, Users } from "lucide-react";

const DIVISION_OPTIONS = ["ALL", "AUDIT", "COMPLIANCE", "MONITORING", "ICCD"];
const STATUS_OPTIONS = ["ALL", "ACTIVE", "PENDING_APPROVAL", "LOCKED", "DISABLED", "REJECTED"];

const ROLE_COLORS: Record<string, string> = {
  SUPER_ADMIN: "bg-purple-50 text-purple-600",
  ICCD_HEAD: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300",
  AUDIT_HEAD: "bg-blue-50 text-blue-700",
  COMPLIANCE_HEAD: "bg-indigo-50 text-indigo-600",
  MONITORING_HEAD: "bg-cyan-50 text-cyan-600",
  WING_HEAD: "bg-amber-50 text-amber-700",
  EMPLOYEE: "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400",
};

export default function Employees() {
  const [search, setSearch] = useState("");
  const [division, setDivision] = useState("ALL");
  const [status, setStatus] = useState("ALL");

  const { data, isLoading, isError } = useQuery({
    queryKey: ['users', 'list', { search: search || undefined, division: division === "ALL" ? undefined : division, status: status === "ALL" ? undefined : status, limit: 100 }],
    queryFn: () => usersApi.listUsers({ search: search || undefined, division: division === "ALL" ? undefined : division, status: status === "ALL" ? undefined : status, limit: 100 })
  });

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="page-title">Employee Overview</h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{data?.total || 0} employees</p>
        </div>
      </div>

      <div className="minimal-card p-4">
        <div className="space-y-4">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-600 dark:text-slate-400" />
            <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or ID..." className="w-full h-10 pl-9 pr-4 rounded-sm border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400" />
          </div>
          <div className="flex flex-wrap gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div>
              <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-1.5 uppercase tracking-wider">Division</label>
              <div className="flex flex-wrap gap-1.5">
                {DIVISION_OPTIONS.map((d) => (
                  <button
                    key={d}
                    onClick={() => setDivision(d)}
                    className={`px-3 py-1.5 rounded-sm text-[11px] font-medium transition-colors border ${
                      division === d
                        ? "bg-slate-100 dark:bg-slate-800 border-teal-200 text-teal-300"
                        : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-teal-200"
                    }`}
                  >
                    {d === "ALL" ? "All Divisions" : d}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-1.5 uppercase tracking-wider">Status</label>
              <div className="flex flex-wrap gap-1.5">
                {STATUS_OPTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => setStatus(s)}
                    className={`px-3 py-1.5 rounded-sm text-[11px] font-medium transition-colors border ${
                      status === s
                        ? "bg-slate-100 dark:bg-slate-800 border-teal-200 text-teal-300"
                        : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-teal-200"
                    }`}
                  >
                    {s === "ALL" ? "All Statuses" : s.replace(/_/g, " ")}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-32 bg-slate-50 dark:bg-slate-950 rounded-sm animate-pulse" />)}
        </div>
      ) : isError ? (
        <div className="text-center py-16 minimal-card">
          <AlertCircle size={32} className="mx-auto text-red-300 mb-3" />
          <p className="text-sm text-red-500">Could not load employees</p>
        </div>
      ) : data?.users.length === 0 ? (
        <div className="text-center py-16 minimal-card"><Users size={32} className="mx-auto text-slate-700 dark:text-slate-300 mb-3" /><p className="text-sm text-slate-600 dark:text-slate-400">No employees found</p></div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {data?.users.map((emp) => (
            <Link to={`/employees/${emp.id}`} key={emp.id} className="minimal-card p-5 hover:translate-y-[-4px] hover:shadow-lg transition-all duration-300 group block">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-sm bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-teal-300 font-semibold text-sm shrink-0 group-hover:bg-teal-100 transition-colors">
                  {emp.name.split(" ").slice(-1)[0]?.charAt(0) || "U"}
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">{emp.name}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{emp.designation}</p>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <span className={`text-[10px] px-2 py-0.5 rounded-sm font-medium ${ROLE_COLORS[emp.role] || ""}`}>{emp.role.replace(/_/g, " ")}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-sm bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 font-medium">{emp.division}</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-sm font-medium ${emp.status === "ACTIVE" ? "bg-emerald-50 text-emerald-700" : emp.status === "PENDING_APPROVAL" ? "bg-amber-50 text-amber-700" : "bg-red-50 text-red-700"}`}>{emp.status.replace(/_/g, " ")}</span>
                  </div>
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800/60 space-y-1.5">
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400"><Users size={12} className="text-slate-600 dark:text-slate-400" /><span className="font-mono-data">{emp.employeeId}</span></div>
                {emp.phone && <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400"><Phone size={12} className="text-slate-600 dark:text-slate-400" /><span>{emp.phone}</span></div>}
                {emp.extNo && <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400"><Mail size={12} className="text-slate-600 dark:text-slate-400" /><span className="font-mono-data">Ext: {emp.extNo}</span></div>}
              </div>
              {emp.taskStats && (
                <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800/60 flex gap-3">
                  <div className="text-center flex-1"><p className="text-sm font-bold text-slate-700 dark:text-slate-300 font-mono-data">{emp.taskStats.total}</p><p className="text-[9px] text-slate-600 dark:text-slate-400 uppercase">Total</p></div>
                  <div className="text-center flex-1"><p className="text-sm font-bold text-blue-700 font-mono-data">{emp.taskStats.inProgress}</p><p className="text-[9px] text-slate-600 dark:text-slate-400 uppercase">Active</p></div>
                  <div className="text-center flex-1"><p className="text-sm font-bold text-emerald-700 font-mono-data">{emp.taskStats.completed}</p><p className="text-[9px] text-slate-600 dark:text-slate-400 uppercase">Done</p></div>
                  <div className="text-center flex-1"><p className="text-sm font-bold text-red-500 font-mono-data">{emp.taskStats.overdue}</p><p className="text-[9px] text-slate-600 dark:text-slate-400 uppercase">Overdue</p></div>
                </div>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
