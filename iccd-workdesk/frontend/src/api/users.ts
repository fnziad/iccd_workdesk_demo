import { api } from '@/lib/api';

export const mapUser = (user: any) => {
  if (!user) return user;
  const taskStats = user.task_stats ?? user.taskStats;
  return {
    ...user,
    employeeId: user.employee_id ?? user.employeeId,
    extNo: user.ext_no ?? user.extNo,
    forcePasswordChange: user.force_password_change ?? user.forcePasswordChange,
    joiningDate: user.joining_date ?? user.joiningDate,
    lastSignInAt: user.last_sign_in_at ?? user.lastSignInAt,
    createdAt: user.created_at ?? user.createdAt,
    taskStats: taskStats ? {
      ...taskStats,
      inProgress: taskStats.in_progress ?? taskStats.inProgress,
      notStarted: taskStats.not_started ?? taskStats.notStarted,
    } : taskStats,
  };
};

const mapUserList = (data: any) => ({
  ...data,
  users: (data?.users ?? []).map(mapUser),
  total: data?.meta?.total ?? data?.total ?? 0,
  page: data?.meta?.page ?? data?.page ?? 1,
  limit: data?.meta?.limit ?? data?.limit ?? 50,
  totalPages: data?.meta?.total_pages ?? data?.totalPages ?? 1,
});

export const usersApi = {
  listUsers: async (params: any) => {
    const { data } = await api.get('/users', { params });
    return mapUserList(data);
  },
  getUser: async (id: number) => {
    const { data } = await api.get(`/users/${id}`);
    return mapUser(data);
  },
  getProfileOverview: async (id: number) => {
    const { data } = await api.get(`/users/${id}/profile-overview`);
    return {
      ...data,
      user: mapUser(data.user),
      taskStats: data.task_stats ?? data.taskStats,
      activeTasks: data.active_tasks ?? data.activeTasks ?? [],
      completedTasks: data.completed_tasks ?? data.completedTasks ?? [],
      overdueTasks: data.overdue_tasks ?? data.overdueTasks ?? [],
      monthlyTrend: data.monthly_trend ?? data.monthlyTrend ?? [],
      activityLogs: data.activity_logs ?? data.activityLogs ?? [],
    };
  },
  updateRole: async (params: { id: number, role: string }) => {
    const { data } = await api.put(`/users/${params.id}/role`, { role: params.role });
    return data;
  },
  updateStatus: async (params: { id: number, status: string }) => {
    const { data } = await api.put(`/users/${params.id}/status`, { status: params.status });
    return data;
  },
  listRegistrationRequests: async (params: any = {}) => {
    const { data } = await api.get('/users/registration-requests', { params });
    return mapUserList(data);
  },
  decideRegistration: async (params: { id: number, approved: boolean, reason?: string }) => {
    const { data } = await api.post(`/users/${params.id}/registration-decision`, {
      approved: params.approved,
      reason: params.reason,
    });
    return data;
  },
  resetPassword: async (id: number) => {
    const { data } = await api.post(`/users/${id}/reset-password`);
    return data;
  }
};
