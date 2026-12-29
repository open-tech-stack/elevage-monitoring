import { request } from '@/lib/api/client';
import { endpoints } from '@/lib/api/endpoints';
import { httpProvider } from '@/lib/ai/providers';
import type { PlatformConfig } from '@/types';

type Input = Record<string, unknown>;
export const operationService = {
  addMoney: (farmId: string, input: Input) => request('POST', endpoints.transactions(farmId), input),
  reviewMoney: (id: string, decision: 'approve' | 'reject') => request('POST', endpoints.transactionReview(id), { decision }),
  purchase: (farmId: string, input: Input) => request('POST', endpoints.purchases(farmId), input),
  addStockItem: (farmId: string, input: Input) => request('POST', endpoints.stockItems(farmId), input),
  addTreatment: (farmId: string, input: Input) => request('POST', endpoints.treatments(farmId), input),
  openIncident: (farmId: string, input: Input) => request('POST', endpoints.incidents(farmId), input),
  updateIncident: (id: string, input: Input) => request('PATCH', endpoints.incident(id), input),
  generatePayslips: (farmId: string, month: string) => request('POST', endpoints.payslips(farmId), { month }),
  payslip: (id: string, input: Input) => request('POST', endpoints.payslip(id), input),
  readNotifications: (ids?: string[]) => request('POST', endpoints.notifications, { ids }),
  saveProgress: (guideId: string, score?: number) => request('POST', endpoints.progress, { guideId, score }),
  contactPartner: (id: string) => request('POST', endpoints.partnerContact(id)),
  /** Simulé : réponse du faux serveur. Réel : appel du fournisseur configuré, puis enregistrement de la réponse. */
  ask: async (farmId: string, text: string) => {
    const res = await request<{ live: boolean; config?: PlatformConfig['ai']; context?: string }>('POST', endpoints.assistant(farmId), { text });
    if (!res.live) return res;
    let reply: { text: string; sources: string[] };
    try { reply = await httpProvider(res.config!).ask(text, res.context!); }
    catch { reply = { text: 'Le service d’IA n’est pas joignable pour le moment. Réessayez plus tard.', sources: [] }; }
    await request('POST', endpoints.assistantReply(farmId), reply);
    return reply;
  },
  rate: (id: string, rating: 'up' | 'down') => request('PATCH', endpoints.aiRating(id), { rating }),
};
