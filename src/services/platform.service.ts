import { request } from '@/lib/api/client';
import { endpoints } from '@/lib/api/endpoints';
import type { PlatformSnapshot as MockSnapshot } from '@/lib/api/mock/routes/platform';
import type { PlatformConfig } from '@/types';

export type PlatformSnapshot = MockSnapshot & { ratingStats?: { up: number; down: number; total: number } | null; payments?: Array<{ id: string; owner: string; planId: string; months: number; expected: number; declared: number | null; from: string | null; reference: string | null }> };
type Input = Record<string, unknown>;
export const platformService = {
  overview: () => request<PlatformSnapshot>('GET', endpoints.platform),
  verifyPayment: (id: string, input: Input) => request('POST', endpoints.platformPayment(id), { decision: 'verify', ...input }),
  rejectPayment: (id: string, reason: string) => request('POST', endpoints.platformPayment(id), { decision: 'reject', reason }),
  subscription: (id: string, input: Input) => request('PATCH', endpoints.platformSubscription(id), input),
  updatePlan: (id: string, input: Input) => request('PATCH', endpoints.platformPlan(id), input),
  createOwner: (input: Input) => request<{ name: string; phone: string; code: string }>('POST', endpoints.platformOwners, input),
  updateUser: (id: string, input: Input) => request<{ code?: string; name: string; phone: string }>('PATCH', endpoints.platformUser(id), input),
  updateFarm: (id: string, input: Input) => request('PATCH', endpoints.platformFarm(id), input),
  addPartner: (input: Input) => request('POST', endpoints.platformPartners, input),
  updatePartner: (id: string, input: Input) => request('PATCH', endpoints.platformPartner(id), input),
  validateTemplate: (code: string, validatedBy: string) => request('POST', endpoints.platformTemplate(code), { validatedBy }),
  createGuide: (input: Input) => request('POST', endpoints.platformGuides, input),
  updateGuide: (id: string, input: Input) => request('PATCH', endpoints.platformGuide(id), input),
  publishGuide: (id: string, published: boolean) => request('PATCH', endpoints.platformGuide(id), { published }),
  verifyGuide: (id: string, input: Input) => request('PATCH', endpoints.platformGuideVerify(id), input),
  saveConfig: (input: Partial<{ [K in keyof PlatformConfig]: Partial<PlatformConfig[K]> | PlatformConfig[K] }>) => request('PATCH', endpoints.platformConfig, input),
  toggleAutomation: (id: string, enabled: boolean) => request('PATCH', endpoints.platformAutomation(id), { enabled }),
  runAutomation: (id: string) => request<{ result: string }>('POST', endpoints.platformAutomationRun(id)),
  announce: (input: Input) => request('POST', endpoints.platformAnnouncements, input),
  resolveAnnouncement: (id: string, active: boolean) => request('PATCH', endpoints.platformAnnouncement(id), { active }),
};
