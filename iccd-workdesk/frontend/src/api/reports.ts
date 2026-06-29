import { api } from '@/lib/api';

export const reportsApi = {
  generate: async (params: any) => {
    const { data, headers } = await api.post('/reports/generate', params, {
      responseType: 'blob',
    });
    return { blob: data as Blob, contentDisposition: headers['content-disposition'] as string | undefined };
  },
  recent: async () => {
    const { data } = await api.get('/reports/recent');
    return data;
  },
  downloadUrl: (filename: string) => `/api/v1/reports/download/${encodeURIComponent(filename)}`,
};
