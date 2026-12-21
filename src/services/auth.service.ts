import { request } from '@/lib/api/client';
import { endpoints } from '@/lib/api/endpoints';
import type { Farm, Membership, User } from '@/types';

export interface Me { user: Omit<User, 'code'>; memberships: Membership[]; farms: Farm[] }

export const authService = {
  login: (phone: string, code: string) => request<{ userId: string }>('POST', endpoints.login, { phone, code }),
  register: (input: { name: string; phone: string; code: string }) => request<{ userId: string }>('POST', endpoints.register, input),
  me: () => request<Me>('GET', endpoints.me),
};
