import { request } from '@/lib/api/client';
import { endpoints } from '@/lib/api/endpoints';
import type { PlatformSnapshot } from '@/lib/api/mock/routes/platform';

export type { PlatformSnapshot };
type Input = Record<string, unknown>;
export const platformService = {
  overview: () => request<PlatformSnapshot>('GET', endpoints.platform),
  setSubscription: (id: string, input: Input) => request('PATCH', endpoints.platformSubscription(id), input),
  addPartner: (input: Input) => request('POST', endpoints.platformPartners, input),
  updatePartner: (id: string, input: Input) => request('PATCH', endpoints.platformPartner(id), input),
  validateTemplate: (code: string, validatedBy: string) => request('POST', endpoints.platformTemplate(code), { validatedBy }),
  publishGuide: (id: string, published: boolean) => request('PATCH', endpoints.platformGuide(id), { published }),
  updateUser: (id: string, input: Input) => request<{ code?: string; name: string; phone: string }>('PATCH', endpoints.platformUser(id), input),
};
