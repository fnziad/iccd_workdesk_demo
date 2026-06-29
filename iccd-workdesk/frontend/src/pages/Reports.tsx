import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { dashboardApi } from "@/api/dashboard";
import { reportsApi } from "@/api/reports";
import { AlertCircle, Download, FileBarChart, FileText, Table2 } from "lucide-react";

export default function Reports() {
  const queryClient = useQueryClient();
  const [division, setDivision] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [exporting, setExporting] = useState<"pdf" | "excel" | null>(null);
  const [exportError, setExportError] = useState("");

  const { data: stats, isLoading: statsLoading, isError: statsError } = useQuery({
    queryKey: ['dashboard', 'stats', { division, status, startDate, endDate }],
    queryFn: () => dashboardApi.getStats({
      division: division !== "ALL" ? division : undefined,
      status: status !== "ALL" ? status : undefined,
      date_from: startDate ? new Date(startDate).toISOString() : undefined,
      date_to: endDate ? new Date(endDate).toISOString() : undefined,
    })
  });
  const { data: recentReports } = useQuery({
    queryKey: ['reports', 'recent'],
    queryFn: reportsApi.recent,
  });

  const handleExport = async (format: "pdf" | "excel") => {
    setExporting(format);
    setExportError("");
    try {
      const { blob, contentDisposition } = await reportsApi.generate({
        report_type: "SUMMARY",
        division: division !== "ALL" ? division : undefined,
        status: status !== "ALL" ? status : undefined,
        date_from: startDate ? new Date(startDate).toISOString() : undefined,
        date_to: endDate ? new Date(endDate).toISOString() : undefined,
        format,
      });
      const filenameMatch = contentDisposition?.match(/filename="?([^";]+)"?/);
      const filename = filenameMatch?.[1] || `iccd-report.${format === "excel" ? "xlsx" : "pdf"}`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      queryClient.invalidateQueries({ queryKey: ['reports', 'recent'] });
    } catch (err: any) {
      setExportError(err.response?.data?.detail?.message || "Report export failed. Please try again.");
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="page-title">Reports</h1>
        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">Generate task performance reports</p>
      </div>

      <div className="minimal-card p-6 space-y-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="p-2 rounded-sm bg-slate-100 dark:bg-slate-800">
            <FileBarChart size={20} className="text-slate-700 dark:text-slate-300" />
          </div>
          <div>
            <h3 className="section-title">Report Configuration</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">Select filters and export format</p>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-2 uppercase tracking-wider">Division</label>
            <div className="flex flex-wrap gap-2">
              {["ALL", "AUDIT", "COMPLIANCE", "MONITORING"].map((d) => (
                <button
                  key={d}
                  onClick={() => setDivision(d)}
                  className={`px-3 py-1.5 rounded-sm text-xs font-medium transition-colors border ${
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
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-2 uppercase tracking-wider">Status</label>
            <div className="flex flex-wrap gap-2">
              {[
                { value: "ALL", label: "All Statuses" },
                { value: "NOT_STARTED", label: "Not Started" },
                { value: "IN_PROGRESS", label: "In Progress" },
                { value: "COMPLETED", label: "Completed" },
                { value: "OVERDUE", label: "Overdue" }
              ].map((s) => (
                <button
                  key={s.value}
                  onClick={() => setStatus(s.value)}
                  className={`px-3 py-1.5 rounded-sm text-xs font-medium transition-colors border ${
                    status === s.value
                      ? "bg-slate-100 dark:bg-slate-800 border-teal-200 text-teal-300"
                      : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-teal-200"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-2 uppercase tracking-wider">From Date</label>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400" />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-2 uppercase tracking-wider">To Date</label>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400" />
            </div>
          </div>
        </div>

        {exportError && (
          <div className="flex items-start gap-2 p-3 rounded-sm bg-red-50 text-red-700 text-xs">
            <AlertCircle size={14} className="shrink-0 mt-0.5" />
            <span>{exportError}</span>
          </div>
        )}

        <div className="flex gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <button
            onClick={() => handleExport("pdf")}
            disabled={!!exporting}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-sm font-medium rounded-sm transition-colors disabled:opacity-60"
          >
            <FileText size={16} /> {exporting === "pdf" ? "Generating..." : "Generate PDF"}
          </button>
          <button
            onClick={() => handleExport("excel")}
            disabled={!!exporting}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium rounded-sm transition-colors disabled:opacity-60"
          >
            <Table2 size={16} /> {exporting === "excel" ? "Exporting..." : "Export Excel"}
          </button>
        </div>
      </div>

      <div className="minimal-card p-6">
        <h3 className="section-title mb-4">Current Summary</h3>
        {statsError ? (
          <div className="p-6 rounded-sm bg-red-50 text-sm text-red-700">Could not load report summary.</div>
        ) : <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="text-center p-4 bg-white dark:bg-slate-900 rounded-sm">
            <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono-data">{statsLoading ? "-" : stats?.overview?.total || 0}</p>
            <p className="text-[10px] text-slate-600 dark:text-slate-400 uppercase mt-1">Total Tasks</p>
          </div>
          <div className="text-center p-4 bg-blue-50 rounded-sm">
            <p className="text-2xl font-bold text-blue-700 font-mono-data">{statsLoading ? "-" : stats?.overview?.in_progress || 0}</p>
            <p className="text-[10px] text-slate-600 dark:text-slate-400 uppercase mt-1">In Progress</p>
          </div>
          <div className="text-center p-4 bg-emerald-50 rounded-sm">
            <p className="text-2xl font-bold text-emerald-700 font-mono-data">{statsLoading ? "-" : stats?.overview?.completed || 0}</p>
            <p className="text-[10px] text-slate-600 dark:text-slate-400 uppercase mt-1">Completed</p>
          </div>
          <div className="text-center p-4 bg-red-50 rounded-sm">
            <p className="text-2xl font-bold text-red-700 font-mono-data">{statsLoading ? "-" : stats?.overview?.overdue || 0}</p>
            <p className="text-[10px] text-slate-600 dark:text-slate-400 uppercase mt-1">Overdue</p>
          </div>
        </div>}
      </div>

      <div className="minimal-card p-6">
        <h3 className="section-title mb-4">Recent Exports</h3>
        {!recentReports || recentReports.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">No retained reports yet</p>
        ) : (
          <div className="space-y-2">
            {recentReports.slice(0, 6).map((report: any) => (
              <div key={report.filename} className="flex items-center justify-between gap-3 p-3 rounded-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{report.filename}</p>
                  <p className="text-[10px] text-slate-600 dark:text-slate-400 font-mono-data">
                    {new Date(report.created_at).toLocaleString("en-GB")} · {(report.size / 1024).toFixed(1)} KB
                  </p>
                </div>
                <a
                  href={reportsApi.downloadUrl(report.filename)}
                  className="shrink-0 inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md bg-slate-100 dark:bg-slate-800 text-teal-300 hover:bg-teal-100"
                >
                  <Download size={12} /> Download
                </a>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
