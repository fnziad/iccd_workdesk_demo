import { api } from '@/lib/api';

const mapNotification = (notification: any) => ({
  ...notification,
  relatedTaskId: notification.related_task_id ?? notification.relatedTaskId,
  isRead: notification.is_read ?? notification.isRead,
  createdAt: notification.created_at ?? notification.createdAt,
});

export const notificationsApi = {
  listNotifications: async (params: any) => {
    const { data } = await api.get('/notifications', { params });
    return {
      ...data,
      notifications: (data?.notifications ?? []).map(mapNotification),
      unreadCount: data?.unread_count ?? data?.unreadCount ?? 0,
    };
  },
  markRead: async (id: number) => {
    const { data } = await api.put(`/notifications/${id}/read`);
    return data;
  },
  markAllRead: async () => {
    const { data } = await api.put('/notifications/read-all');
    return data;
  }
};
