import type { Batch, SpeciesTemplate, Task, Membership } from '@/types';
import { addDays } from './date';
import { targetWeight } from './calc';

/** Ration prévue (kg) pour une tâche de distribution. */
function plannedKg(batch: Batch, template: SpeciesTemplate, day: number) {
  const w = targetWeight(template, day);
  if (batch.species === 'broiler') return Math.round((batch.initialCount * (13 + Math.min(day, 45) * 1.45)) / 1000 / 2);
  const rate = w < 45 ? 0.08 : w < 160 ? 0.03 : 0.022;
  return Math.round(((batch.initialCount * 0.86 * w) / 1000) * rate * 5) / 10;
}

export function assigneeFor(batch: Batch, memberships: Membership[]) {
  const agents = memberships.filter((m) => m.farmId === batch.farmId && m.role === 'agent' && m.active);
  return (
    agents.find((m) => m.scopeType === 'batch' && m.scopeRefs.includes(batch.id)) ??
    agents.find((m) => m.scopeType === 'species' && m.scopeRefs.includes(batch.species)) ??
    agents.find((m) => m.scopeType === 'farm')
  )?.userId ?? null;
}

/** Génère les tâches d'un lot entre deux jours de cycle, comme le fera l'API. */
export function generateTasks(batch: Batch, template: SpeciesTemplate, memberships: Membership[], fromDay: number, toDay: number): Task[] {
  const out: Task[] = [];
  const assigneeId = assigneeFor(batch, memberships);
  for (const item of template.schedule) {
    const last = item.everyDays ? (item.untilDay ?? template.cycleDays) : item.day;
    for (let day = item.day; day <= last; day += item.everyDays ?? 1) {
      if (day >= fromDay && day <= toDay) {
        out.push({
          id: `${batch.id}:${item.key}:${day}`, farmId: batch.farmId, batchId: batch.id, key: item.key, title: item.title, description: item.description,
          category: item.category, date: addDays(batch.startDate, day < 0 ? day : day - 1), time: item.time, status: 'todo',
          critical: !!item.critical, proofRequired: !!item.proof, assigneeId, guideId: item.guideId,
          plannedKg: item.category === 'feeding' ? plannedKg(batch, template, day) : undefined, history: [],
        });
      }
      if (!item.everyDays) break;
    }
  }
  return out;
}
