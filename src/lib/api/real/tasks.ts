import type { Task, TaskCategory, TaskProof, TaskStatus } from '@/types';
import { ApiError } from '../errors';
import { http } from './http';
import { today } from '@/lib/date';

/** Tâche telle que la renvoie le service « tasks ». */
export interface ApiTask {
  id: string; farmId: string; batchId: string | null; title: string; description: string | null; category: string; priority: string; status: string;
  assignee: { id: string; name: string | null } | null; dueAt: string; overdue: boolean; recurrence: string;
  completedAt: string | null; completedBy: string | null; completionNote: string | null;
  proofRequired: boolean; proof: Record<string, unknown> | null; reviewComment: string | null; postponeReason: string | null; requestedDueAt: string | null;
}

const toApiCategory: Record<TaskCategory, string> = {
  feeding: 'FEEDING', water: 'WATERING', health: 'HEALTH_CHECK', cleaning: 'CLEANING', weighing: 'WEIGHING', control: 'WATER_QUALITY', sale: 'OTHER', other: 'OTHER',
};
const fromApiCategory: Record<string, TaskCategory> = {
  FEEDING: 'feeding', WATERING: 'water', CLEANING: 'cleaning', HEALTH_CHECK: 'health', VACCINATION: 'health', WATER_QUALITY: 'control',
  WEIGHING: 'weighing', RECORD_KEEPING: 'other', MAINTENANCE: 'other', OTHER: 'other',
};

const dayOf = (iso: string) => iso.slice(0, 10);
const timeOf = (iso: string) => iso.slice(11, 16);
const toIso = (date: string, time: string) => `${date}T${time || '08:00'}:00.000Z`;

function statusOf(t: ApiTask): TaskStatus {
  switch (t.status) {
    case 'DONE': return 'done';
    case 'SUBMITTED': return 'submitted';
    case 'REJECTED': return 'rejected';
    case 'POSTPONE_REQUESTED': return 'postpone';
    // « Ratée » = jour passé. Une tâche du jour dont l'heure est dépassée reste à faire (l'écran la marque « en retard »).
    default: return t.overdue && dayOf(t.dueAt) < today() ? 'missed' : 'todo';
  }
}

export function taskOf(t: ApiTask): Task {
  const proof = t.proof ? (Object.fromEntries(Object.entries(t.proof).filter(([, v]) => v !== null && v !== undefined)) as TaskProof) : undefined;
  return {
    id: t.id, farmId: t.farmId, batchId: t.batchId, title: t.title, description: t.description ?? '', category: fromApiCategory[t.category] ?? 'other',
    date: dayOf(t.dueAt), time: timeOf(t.dueAt), status: statusOf(t), critical: t.priority === 'HIGH', proofRequired: t.proofRequired,
    assigneeId: t.assignee?.id ?? null, proof, comment: t.reviewComment ?? t.postponeReason ?? undefined,
    newTime: t.requestedDueAt ? timeOf(t.requestedDueAt) : undefined, history: [],
  };
}

/** Toutes les tâches d'une ferme (hors annulées), page après page. */
export async function loadTasks(farmId: string): Promise<Task[]> {
  const out: ApiTask[] = [];
  for (let page = 1; page <= 10; page++) {
    const r = await http<{ items: ApiTask[]; meta: { totalPages: number } }>('GET', `/tasks?farmId=${farmId}&pageSize=100&page=${page}`).catch(() => null);
    if (!r) break;
    out.push(...r.items);
    if (page >= r.meta.totalPages) break;
  }
  return out.filter((t) => t.status !== 'CANCELLED').map(taskOf);
}

const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export async function createTasks(farmId: string, b: Record<string, any>): Promise<{ count: number }> {
  const date = String(b.date ?? ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new ApiError(422, 'La date est obligatoire.');
  const time = String(b.time || '08:00');
  const step = Number(b.repeatDays) || 0;
  const base = {
    farmId, title: String(b.title ?? ''), description: b.description ? String(b.description) : undefined, category: toApiCategory[(b.category as TaskCategory) || 'other'] ?? 'OTHER',
    priority: b.critical ? 'HIGH' : 'NORMAL', batchId: b.batchId || undefined, assigneeId: b.assigneeId || undefined, proofRequired: !!b.proofRequired,
  };
  // Tous les jours / toutes les semaines : le serveur crée la suivante quand on termine.
  if (step === 1 || step === 7) {
    await http('POST', '/tasks', { ...base, dueAt: toIso(date, time), recurrence: step === 1 ? 'DAILY' : 'WEEKLY' });
    return { count: 1 };
  }
  const until = step ? addDays(date, Math.min(Number(b.repeatFor) || 30, 90)) : date;
  let count = 0;
  for (let d = date; d <= until && count < 30; d = addDays(d, step || 1)) {
    await http('POST', '/tasks', { ...base, dueAt: toIso(d, time) });
    count++;
    if (!step) break;
  }
  return { count };
}

export const updateTask = async (id: string, b: Record<string, any>) => {
  const cur = b.date || b.time ? await http<ApiTask>('GET', `/tasks/${id}`) : null;
  const dueAt = cur ? toIso(String(b.date ?? dayOf(cur.dueAt)), String(b.time ?? timeOf(cur.dueAt))) : undefined;
  const patch: Record<string, unknown> = { ...(b.title && { title: String(b.title) }), ...(dueAt && { dueAt }) };
  if ('assigneeId' in b) patch.assigneeId = b.assigneeId || null;
  return taskOf(await http<ApiTask>('PATCH', `/tasks/${id}`, patch));
};

export const removeTask = async (id: string) => { await http('DELETE', `/tasks/${id}`); return { ok: true }; };

export const submitTask = async (id: string, proof: TaskProof = {}) =>
  taskOf((await http<{ task: ApiTask }>('POST', `/tasks/${id}/complete`, { proof: Object.keys(proof).length ? proof : undefined })).task);

export const postponeTask = async (id: string, reason: string, newTime: string) => {
  const cur = await http<ApiTask>('GET', `/tasks/${id}`);
  return taskOf(await http<ApiTask>('POST', `/tasks/${id}/postpone`, { reason, newDueAt: toIso(dayOf(cur.dueAt), newTime) }));
};

export const reviewTask = async (id: string, decision: string, comment: string) =>
  taskOf((await http<{ task: ApiTask }>('POST', `/tasks/${id}/review`, { decision, comment: comment || undefined })).task);
