import type { Payslip, Transaction } from '@/types';
import { ApiError } from '../errors';
import { http } from './http';

interface Page<T> { items: T[]; meta: { totalPages: number } }
async function all<T>(path: string): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; page <= 10; page++) {
    const r = await http<Page<T>>('GET', `${path}${path.includes('?') ? '&' : '?'}pageSize=100&page=${page}`).catch(() => null);
    if (!r) break;
    out.push(...r.items);
    if (page >= r.meta.totalPages) break;
  }
  return out;
}

/** Postes affichés ↔ catégories du serveur. */
const TO_API: Record<string, string> = { Aliment: 'FEED', Animaux: 'STOCK', Santé: 'HEALTH', Matériel: 'EQUIPMENT', 'Énergie et eau': 'UTILITIES', Salaires: 'LABOR', Transport: 'TRANSPORT', Divers: 'OTHER' };
const FROM_API = Object.fromEntries(Object.entries(TO_API).map(([k, v]) => [v, k]));

interface ApiExpense { id: string; farmId: string; batchId: string | null; category: string; label: string; amount: number; paid: number; spentOn: string; recordedBy: string; status: string }
interface ApiSale { id: string; farmId: string; batchId: string | null; label: string; total: number; soldOn: string; recordedBy: string }
interface ApiPayroll { id: string; farmId: string; memberUserId: string; memberName: string; month: string; amount: number; salary: number; advance: number; bonus: number; status: string; paidOn: string | null }

const expenseOf = (x: ApiExpense): Transaction => ({
  id: x.id, farmId: x.farmId, batchId: x.batchId, type: 'expense', category: FROM_API[x.category] ?? 'Divers', label: x.label, amount: x.amount, paid: x.paid, date: x.spentOn, by: x.recordedBy,
  status: x.status === 'PENDING' ? 'pending' : 'validated',
});

/** Dépenses, ventes (propriétaire) et salaires payés. Une dépense rejetée disparaît de la liste. */
export async function loadMoney(farmId: string, owner: boolean, ownerId: string): Promise<{ transactions: Transaction[]; payslips: Payslip[] }> {
  const [expenses, sales, payroll] = await Promise.all([
    all<ApiExpense>(`/finance/expenses?farmId=${farmId}`),
    owner ? all<ApiSale>(`/finance/sales?farmId=${farmId}`) : Promise.resolve([] as ApiSale[]),
    owner ? all<ApiPayroll>(`/finance/payroll?farmId=${farmId}`) : Promise.resolve([] as ApiPayroll[]),
  ]);
  const transactions: Transaction[] = [
    ...expenses.filter((x) => x.status !== 'REJECTED').map(expenseOf),
    ...sales.map((s): Transaction => ({ id: s.id, farmId: s.farmId, batchId: s.batchId, type: 'income', category: 'Vente', label: s.label, amount: s.total, paid: s.total, date: s.soldOn, by: s.recordedBy, status: 'validated' })),
    // Le serveur compte la paie à part : on la montre comme une dépense « Salaires » une fois payée.
    ...payroll.filter((p) => p.status === 'PAID').map((p): Transaction => ({ id: `pay-${p.id}`, farmId, batchId: null, type: 'expense', category: 'Salaires', label: `Salaire ${p.memberName}`, amount: p.amount, paid: p.amount, date: p.paidOn ?? p.month + '-28', by: ownerId, status: 'validated' })),
  ];
  const months = payroll.map((p) => p.month).sort();
  const last = months[months.length - 1];
  const payslips = payroll.filter((p) => p.month === last).map((p): Payslip => ({ id: p.id, farmId: p.farmId, userId: p.memberUserId, month: p.month, salary: p.salary, advance: p.advance, bonus: p.bonus, paid: p.status === 'PAID' }));
  return { transactions, payslips };
}

const num = (v: unknown) => (v === '' || v === undefined || v === null ? undefined : Number(v));

export async function addMoney(farmId: string, b: Record<string, any>) {
  const amount = Math.round(Number(b.amount));
  if (!(amount > 0)) throw new ApiError(422, 'Indiquez un montant.');
  const date = b.date ? String(b.date) : undefined;
  const batchId = b.batchId ? String(b.batchId) : undefined;
  if (b.type === 'income') {
    const qty = Math.round(Number(b.quantity));
    const sold = batchId && qty > 0;
    const r = await http<{ warnings?: Array<{ productName: string; daysLeft: number }> }>('POST', '/finance/sales', {
      farmId, kind: sold ? 'ANIMALS' : 'OTHER', label: String(b.label ?? '').trim(), quantity: sold ? qty : 1, unitPrice: sold ? Math.round(amount / qty) : amount, batchId, soldOn: date,
    });
    return { ok: true, warnings: r.warnings ?? [] };
  }
  const paid = num(b.paid);
  await http('POST', '/finance/expenses', { farmId, category: TO_API[String(b.category)] ?? 'OTHER', label: String(b.label ?? '').trim(), amount, paid: paid === undefined ? undefined : Math.min(Math.max(0, Math.round(paid)), amount), spentOn: date, batchId });
  return { ok: true, warnings: [] };
}

export const reviewMoney = (id: string, decision: string) => http('POST', `/finance/expenses/${id}/review`, { decision: decision === 'approve' ? 'approve' : 'reject' });

export async function updatePayslip(id: string, b: Record<string, any>) {
  const patch: Record<string, number> = {};
  if (b.advance !== undefined) patch.advance = Math.max(0, Math.round(Number(b.advance)));
  if (b.bonus !== undefined) patch.bonus = Math.max(0, Math.round(Number(b.bonus)));
  let slip: unknown = null;
  if (Object.keys(patch).length) slip = await http('PATCH', `/finance/payroll/${id}`, patch);
  if (b.pay) slip = await http('POST', `/finance/payroll/${id}/pay`, {});
  return slip;
}

/** Crée les fiches du mois depuis les salaires de l'équipe (celles qui existent déjà sont ignorées). */
export async function generatePayslips(farmId: string, month: string) {
  const p = await http<{ lines: Array<{ userId: string; suggestedAmount: number; alreadyCreated: boolean }> }>('GET', `/finance/payroll/proposal?farmId=${farmId}&month=${month}`);
  const entries = p.lines.filter((l) => !l.alreadyCreated && l.suggestedAmount > 0).map((l) => ({ userId: l.userId, amount: l.suggestedAmount }));
  if (!entries.length) throw new ApiError(422, 'Toutes les fiches de ce mois existent déjà, ou aucun salaire n’est saisi dans l’équipe.');
  await http('POST', '/finance/payroll', { farmId, month, entries });
  return { ok: true, created: entries.length };
}
