import { api } from '@/lib/api';

export const dashboardApi = {
  getStats: async (params?: any) => {
    const { data } = await api.get('/dashboard/stats', { params });
    return data;
  },
  getRecentTasks: async (params?: any) => {
    const { data } = await api.get('/dashboard/recent-tasks', { params });
    return data;
  },
  getEmployeeWorkload: async (params?: any) => {
    const { data } = await api.get('/dashboard/employee-workload', { params });
    return data;
  },
  getWingWorkload: async (params?: any) => {
    const { data } = await api.get('/dashboard/wing-workload', { params });
    return data;
  },
  getPriorityBreakdown: async (params?: any) => {
    const { data } = await api.get('/dashboard/priority-breakdown', { params });
    return data;
  },
  getPerformers: async (params?: any) => {
    const { data } = await api.get('/dashboard/performers', { params });
    return data;
  },
  getStorageStats: async () => {
    const { data } = await api.get('/dashboard/storage-stats');
    return data;
  },
  triggerManualBackup: async () => {
    const { data } = await api.post('/dashboard/backup/manual');
    return data;
  },
  runJob: async (jobName: string) => {
    const { data } = await api.post(`/dashboard/jobs/${jobName}/run`);
    return data;
  },
  listKpiSnapshots: async (params?: any) => {
    const { data } = await api.get('/dashboard/kpi-snapshots', { params });
    return data;
  },
  recalculateKpi: async (params?: any) => {
    const { data } = await api.post('/dashboard/kpi-recalculate', null, { params });
    return data;
  }
};
