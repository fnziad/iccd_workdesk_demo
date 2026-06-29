import { api } from '@/lib/api';
import { mapUser } from './users';

export const authApi = {
  login: async (credentials: any) => {
    const { data } = await api.post('/users/login', credentials);
    return { ...data, user: mapUser(data.user) };
  },
  logout: async () => {
    const { data } = await api.post('/users/logout');
    return data;
  },
  getMe: async () => {
    const { data } = await api.get('/users/me');
    return mapUser(data);
  },
  register: async (registration: any) => {
    const { data } = await api.post('/users/register', registration);
    return data;
  },
  changePassword: async (payload: { currentPassword: string, newPassword: string }) => {
    const { data } = await api.post('/users/change-password', {
      current_password: payload.currentPassword,
      new_password: payload.newPassword,
    });
    return data;
  }
};
