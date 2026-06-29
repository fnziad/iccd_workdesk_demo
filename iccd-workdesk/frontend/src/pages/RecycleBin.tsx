import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { tasksApi } from "@/api/tasks";
import { Trash2, AlertTriangle, RotateCcw, X } from "lucide-react";

export default function RecycleBin() {
  const queryClient = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["tasks", "deleted"],
    queryFn: tasksApi.listDeleted,
  });

  const restore = useMutation({
    mutationFn: (id: number) => tasksApi.restoreTask(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["tasks", "deleted"] });
    },
  });

  const permanentDelete = useMutation({
    mutationFn: (id: number) => tasksApi.permanentlyDelete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks", "deleted"] });
      setConfirmDelete(null);
    },
  });

  const tasks: any[] = data?.tasks || [];

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="page-title">Recycle Bin</h1>
        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">Restore or permanently delete archived tasks</p>
      </div>

      <div className="minimal-card overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-6 h-6 border-2 border-teal-500/30 border-t-teal-500 rounded-sm animate-spin" />
          </div>
        ) : isError ? (
          <div className="flex items-center justify-center py-20">
            <div className="text-center">
              <AlertTriangle size={40} className="mx-auto text-red-300 mb-4" />
              <p className="text-sm text-red-500">Could not load deleted tasks</p>
            </div>
          </div>
        ) : tasks.length === 0 ? (
          <div className="flex items-center justify-center py-20">
            <div className="text-center">
              <Trash2 size={40} className="mx-auto text-zinc-200 mb-4" />
              <p className="text-sm text-slate-600 dark:text-slate-400">Recycle Bin is empty</p>
              <p className="text-xs text-slate-700 dark:text-slate-300 mt-1">Deleted tasks will appear here for 30 days</p>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full data-table">
              <thead>
                <tr>
                  <th>Task Name</th>
                  <th>Division</th>
                  <th>Assignee</th>
                  <th>Deleted At</th>
                  <th>Reason</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((task: any) => (
                  <tr key={task.id}>
                    <td className="text-sm font-medium text-slate-900 dark:text-slate-100 max-w-xs truncate">{task.title}</td>
                    <td>
                      <span className="text-xs px-2 py-0.5 rounded-sm bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 font-medium">{task.division}</span>
                    </td>
                    <td className="text-sm text-slate-500 dark:text-slate-400">{task.assigneeName || "—"}</td>
                    <td className="text-xs font-mono-data text-slate-600 dark:text-slate-400">
                      {task.deletedAt ? new Date(task.deletedAt).toLocaleDateString("en-GB") : "—"}
                    </td>
                    <td className="text-xs text-slate-500 dark:text-slate-400 max-w-xs truncate">{task.deleteReason || "—"}</td>
                    <td>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => restore.mutate(task.id)}
                          disabled={restore.isPending}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-teal-600 hover:bg-teal-700 text-white rounded-sm transition-colors disabled:opacity-50"
                        >
                          <RotateCcw size={12} /> Restore
                        </button>
                        <button
                          onClick={() => setConfirmDelete(task.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-red-50 hover:bg-red-100 text-red-700 rounded-sm transition-colors"
                        >
                          <X size={12} /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="flex items-start gap-3 p-4 rounded-sm bg-amber-50 border border-amber-100">
        <AlertTriangle size={16} className="text-amber-500 shrink-0 mt-0.5" />
        <p className="text-xs text-amber-700">Tasks in the recycle bin are retained for 30 days. After that period, they will be permanently deleted automatically.</p>
      </div>

      {/* Permanent Delete Confirmation Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-sm shadow-lg max-w-sm w-full p-6">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-2">Permanently Delete?</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">This action cannot be undone. The task and all its data will be irreversibly removed.</p>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setConfirmDelete(null)} className="px-4 py-2 text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:bg-slate-950 rounded-sm transition-colors">
                Cancel
              </button>
              <button
                onClick={() => permanentDelete.mutate(confirmDelete)}
                disabled={permanentDelete.isPending}
                className="px-4 py-2 text-sm bg-red-500 hover:bg-red-600 text-white rounded-sm transition-colors disabled:opacity-50"
              >
                {permanentDelete.isPending ? "Deleting..." : "Delete Forever"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
