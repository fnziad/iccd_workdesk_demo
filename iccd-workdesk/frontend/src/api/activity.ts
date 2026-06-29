import { api } from '@/lib/api';

const mapLog = (log: any) => ({
  ...log,
  actorId: log.actor_id ?? log.actorId,
  actorName: log.actor_name ?? log.actorName,
  actorEmployeeId: log.actor_employee_id ?? log.actorEmployeeId,
  targetType: log.target_type ?? log.targetType,
  targetId: log.target_id ?? log.targetId,
  ipAddress: log.ip_address ?? log.ipAddress,
  createdAt: log.created_at ?? log.createdAt,
});

export const activityApi = {
  listLogs: async (params: any) => {
    const { data } = await api.get('/activity-logs', { params });
    return {
      ...data,
      logs: (data?.logs ?? []).map(mapLog),
      total: data?.meta?.total ?? data?.total ?? 0,
      page: data?.meta?.page ?? data?.page ?? 1,
      limit: data?.meta?.limit ?? data?.limit ?? 50,
      totalPages: data?.meta?.total_pages ?? data?.totalPages ?? 1,
    };
  }
};
