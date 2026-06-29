import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { notificationsApi } from "@/api/notifications";
import { Bell, Clock, CheckCircle, AlertTriangle, FileText, RefreshCw } from "lucide-react";

const TYPE_ICONS: Record<string, React.ElementType> = {
  TASK_ASSIGNED: FileText,
  TASK_FORWARDED: RefreshCw,
  DEADLINE_TOMORROW: Clock,
  TASK_OVERDUE: AlertTriangle,
  PROGRESS_UPDATE: CheckCircle,
  SYSTEM_WARNING: AlertTriangle,
};

const TYPE_COLORS: Record<string, string> = {
  TASK_ASSIGNED: "bg-blue-50 text-blue-700",
  TASK_FORWARDED: "bg-amber-50 text-amber-700",
  DEADLINE_TOMORROW: "bg-orange-50 text-orange-600",
  TASK_OVERDUE: "bg-red-50 text-red-700",
  PROGRESS_UPDATE: "bg-emerald-50 text-emerald-700",
  SYSTEM_WARNING: "bg-red-50 text-red-700",
};

export default function Notifications() {
  const queryClient = useQueryClient();
  const { data: notificationsData, isLoading, isError } = useQuery({
    queryKey: ['notifications', 'list', { unreadOnly: false, limit: 50 }],
    queryFn: () => notificationsApi.listNotifications({ unreadOnly: false, limit: 50 })
  });
  
  const notifications = notificationsData?.notifications || [];

  const markAllRead = useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markRead = useMutation({
    mutationFn: notificationsApi.markRead,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Notifications</h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{notifications?.length || 0} notifications</p>
        </div>
        <button
          onClick={() => markAllRead.mutate()}
          disabled={markAllRead.isPending || notificationsData?.unreadCount === 0}
          className="px-4 py-2 text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:bg-slate-950 rounded-sm transition-colors disabled:opacity-40"
        >
          Mark All Read
        </button>
      </div>

      <div className="minimal-card overflow-hidden">
        {isLoading ? (
          <div className="p-8 space-y-4">
            {Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-16 bg-slate-50 dark:bg-slate-950 rounded-sm animate-pulse" />)}
          </div>
        ) : isError ? (
          <div className="text-center py-16"><AlertTriangle size={32} className="mx-auto text-red-300 mb-3" /><p className="text-sm text-red-500">Could not load notifications</p></div>
        ) : notifications?.length === 0 ? (
          <div className="text-center py-16"><Bell size={32} className="mx-auto text-slate-700 dark:text-slate-300 mb-3" /><p className="text-sm text-slate-600 dark:text-slate-400">No notifications yet</p></div>
        ) : (
          <div className="divide-y divide-zinc-50">
            {notifications?.map((notif) => {
              const Icon = TYPE_ICONS[notif.type] || Bell;
              return (
                <button
                  key={notif.id}
                  type="button"
                  onClick={() => !notif.isRead && markRead.mutate(notif.id)}
                  className={`w-full text-left flex items-start gap-4 p-4 hover:bg-white dark:bg-slate-900 transition-colors ${!notif.isRead ? "bg-slate-100 dark:bg-slate-800/30" : ""}`}
                >
                  <div className={`p-2 rounded-sm ${TYPE_COLORS[notif.type] || "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400"} shrink-0`}><Icon size={14} /></div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <p className={`text-sm ${!notif.isRead ? "font-semibold text-slate-900 dark:text-slate-100" : "font-medium text-slate-700 dark:text-slate-300"}`}>{notif.title}</p>
                      {!notif.isRead && <span className="w-2 h-2 bg-teal-600 rounded-sm shrink-0" />}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{notif.message}</p>
                    <p className="text-[10px] text-slate-600 dark:text-slate-400 mt-1 font-mono-data">{new Date(notif.createdAt).toLocaleString("en-GB")}</p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
