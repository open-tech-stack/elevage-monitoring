import { request } from '@/lib/api/client';
import { endpoints } from '@/lib/api/endpoints';
import type { Plan } from '@/types';

export interface Payment { id: string; planId: string; months: number; status: string; expectedAmount: number; declaredAmount: number | null; rejectionReason: string | null; submittedAt: string }
export interface MySubscription {
  state: 'NONE' | 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'TERMINATED' | 'EXPIRED'; locked: boolean;
  subscription: { plan: { id: string; name: string } | null; endsAt: string; daysLeft: number } | null;
  pendingPayment: Payment | null; lastRejectedPayment: Payment | null;
  next: 'choose-plan' | 'wait-verification' | 'create-farm' | 'renew' | 'contact-support';
}
export interface Quote { plan: Plan; months: number; amount: number; currency: string; method: { label: string; merchantNumber: string | null; instructions: string | null; ussd: string | null } }

export const billingService = {
  plans: () => request<Plan[]>('GET', endpoints.billingPlans),
  me: () => request<MySubscription>('GET', endpoints.billingMe),
  quote: (planId: string, months: number) => request<Quote>('GET', `${endpoints.billingQuote}?planId=${planId}&months=${months}`),
  declare: (input: { planId: string; months: number; payerNumber: string; amount: number; reference?: string }) => request('POST', endpoints.billingDeclare, input),
  activateFree: (planId: string) => request('POST', endpoints.billingFree, { planId }),
};
