import type { Database, Batch, SpeciesTemplate } from '@/types';
import users from '@/data/users.json';
import farms from '@/data/farms.json';
import memberships from '@/data/memberships.json';
import templates from '@/data/templates.json';
import batches from '@/data/batches.json';
import events from '@/data/events.json';
import finance from '@/data/finance.json';
import stock from '@/data/stock.json';
import health from '@/data/health.json';
import people from '@/data/people.json';
import platform from '@/data/platform.json';
import guides from '@/data/guides.json';
import { addDays, nowTime, today } from './date';
import { generateTasks } from './schedule';
import { dayOfCycle } from './calc';

/** Les JSON utilisent des décalages en jours pour que la démo reste toujours « à aujourd'hui ». */
export function buildSeed(): Database {
  const t = today();
  const dated = <T extends { offset: number }>({ offset, ...rest }: T) => ({ ...rest, date: addDays(t, offset) });
  const db = {
    users, farms, memberships, templates, guides,
    batches: batches.map(({ startOffset, ...b }) => ({ ...b, startDate: addDays(t, startOffset) })),
    events: events.map(dated), transactions: finance.map(dated), stock: stock.items, stockMoves: stock.moves.map(dated),
    treatments: health.treatments.map(({ offset, withdrawalDays, ...r }) => ({ ...r, date: addDays(t, offset), withdrawalUntil: addDays(t, offset + withdrawalDays) })),
    incidents: health.incidents.map(dated), notifications: people.notifications, payslips: people.payslips.map((p) => ({ ...p, month: t.slice(0, 7) })),
    partners: platform.partners, subscriptions: platform.subscriptions.map(({ offsetUntil, ...s }) => ({ ...s, status: 'active', until: addDays(t, offsetUntil), history: [{ at: `${addDays(t, -30)} 09:00`, by: 'u-open', action: `Formule ${s.plan} activée` }] })),
    plans: platform.plans, config: platform.config, automations: platform.automations, announcements: platform.announcements, outbox: platform.outbox,
    activity: Array.from({ length: 14 }, (_, i) => Array.from({ length: 3 + ((i * 5) % 6) }, (_, j) => ({ id: `ac${i}-${j}`, at: `${addDays(t, -i)} ${String(6 + j).padStart(2, '0')}:10`, userId: ['u-admin', 'u-agent', 'u-sup', 'u-agent2'][j % 4], farmId: 'f-koubri', type: 'login' as const }))).flat(),
    platformAudit: [],
    progress: [{ userId: 'u-agent', guideId: 'g-app', read: true, score: 100 }], aiMessages: [],
    audit: [{ id: 'a1', farmId: 'f-koubri', by: 'u-admin', at: `${addDays(t, -1)} 18:02`, action: 'Heure du repas du soir fixée à 16:30' }],
    tasks: [],
  } as unknown as Database;

  const now = nowTime();
  for (const batch of db.batches.filter((b: Batch) => b.status === 'active')) {
    const template = db.templates.find((x: SpeciesTemplate) => x.code === batch.species)!;
    const day = dayOfCycle(batch);
    for (const task of generateTasks(batch, template, db.memberships, day - 7, day + 21)) {
      if (task.date < t) {
        task.status = 'done';
        task.history = [{ at: `${task.date} ${task.time}`, by: task.assigneeId ?? 'u-admin', action: 'Faite et validée' }];
      } else if (task.date === t && task.time <= '07:00') {
        task.status = task.category === 'feeding' ? 'submitted' : 'done';
        if (task.status === 'submitted') task.proof = { kg: task.plannedKg, note: 'Mangeoires remplies.' };
      } else if (task.date === t && task.time < now && task.time < '08:00') {
        task.status = 'todo';
      }
      db.tasks.push(task);
    }
  }
  return db;
}
