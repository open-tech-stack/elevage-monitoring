import { request } from '@/lib/api/client';
import { endpoints } from '@/lib/api/endpoints';

type Input = Record<string, unknown>;
export const operationService = {
  addMoney: (farmId: string, input: Input) => request('POST', endpoints.transactions(farmId), input),
  reviewMoney: (id: string, decision: 'approve' | 'reject') => request('POST', endpoints.transactionReview(id), { decision }),
  purchase: (farmId: string, input: Input) => request('POST', endpoints.purchases(farmId), input),
  addTreatment: (farmId: string, input: Input) => request('POST', endpoints.treatments(farmId), input),
  openIncident: (farmId: string, input: Input) => request('POST', endpoints.incidents(farmId), input),
  updateIncident: (id: string, input: Input) => request('PATCH', endpoints.incident(id), input),
  payslip: (id: string, input: Input) => request('POST', endpoints.payslip(id), input),
  readNotifications: (ids?: string[]) => request('POST', endpoints.notifications, { ids }),
  saveProgress: (guideId: string, score?: number) => request('POST', endpoints.progress, { guideId, score }),
  contactPartner: (id: string) => request('POST', endpoints.partnerContact(id)),
  ask: (farmId: string, text: string) => request('POST', endpoints.assistant(farmId), { text }),
  rate: (id: string, rating: 'up' | 'down') => request('PATCH', endpoints.aiRating(id), { rating }),
};
