import { request } from '@/lib/api/client';
import { endpoints } from '@/lib/api/endpoints';
import type { TaskProof } from '@/types';

export const taskService = {
  create: (farmId: string, input: Record<string, unknown>) => request<{ count: number }>('POST', endpoints.tasks(farmId), input),
  update: (id: string, input: Record<string, unknown>) => request('PATCH', endpoints.task(id), input),
  remove: (id: string) => request('DELETE', endpoints.task(id)),
  submit: (id: string, proof: TaskProof) => request<{ status: string }>('POST', endpoints.taskSubmit(id), { proof }),
  postpone: (id: string, reason: string, newTime: string) => request('POST', endpoints.taskPostpone(id), { reason, newTime }),
  review: (id: string, decision: 'approve' | 'reject', comment = '') => request('POST', endpoints.taskReview(id), { decision, comment }),
};
