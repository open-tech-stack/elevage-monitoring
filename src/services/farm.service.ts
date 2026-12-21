import { request } from '@/lib/api/client';
import { endpoints } from '@/lib/api/endpoints';
import type { FarmSnapshot } from '@/lib/api/mock/routes/farm';
import type { Batch, BatchEvent, SpeciesTemplate } from '@/types';

export type { FarmSnapshot };
export interface Credentials { name: string; phone: string; code: string | null }

export const farmService = {
  templates: () => request<SpeciesTemplate[]>('GET', endpoints.templates),
  snapshot: (farmId: string) => request<FarmSnapshot>('GET', endpoints.snapshot(farmId)),
  create: (input: Record<string, unknown>) => request<{ farmId: string; codes: Credentials[] }>('POST', endpoints.farms, input),
  saveSettings: (farmId: string, input: Record<string, unknown>) => request('PATCH', endpoints.farmSettings(farmId), input),
  createBatch: (farmId: string, input: Record<string, unknown>) => request<Batch>('POST', endpoints.batches(farmId), input),
  updateBatch: (batchId: string, input: { params?: Partial<Batch['params']>; times?: Record<string, string> }) => request('PATCH', `/batches/${batchId}`, input),
  addEvent: (batchId: string, input: Partial<BatchEvent>) => request('POST', endpoints.batchEvents(batchId), input),
  closeBatch: (batchId: string) => request('POST', endpoints.batchClose(batchId)),
  addMember: (farmId: string, input: Record<string, unknown>) => request<Credentials>('POST', endpoints.members(farmId), input),
  updateMember: (id: string, input: Record<string, unknown>) => request('PATCH', endpoints.member(id), input),
  newCode: (id: string) => request<Credentials>('POST', endpoints.memberCode(id)),
};
