import type { Batch, BatchEvent, Database, Task, User } from '@/types';
import { ApiError } from '../errors';
import { headcount, withdrawalFor } from '@/lib/calc';
import { fmtDate, nowTime, today, uid } from '@/lib/date';
import { managers, notify } from './core';

export type NewEvent = Pick<BatchEvent, 'type' | 'quantity'> & Partial<Pick<BatchEvent, 'note' | 'data' | 'date' | 'time'>>;

/** Point unique d'écriture d'un événement : effectif, stock, alertes et incidents restent cohérents. */
export function applyEvent(db: Database, batch: Batch, user: User, input: NewEvent) {
  if (batch.status === 'closed') throw new ApiError(409, 'Ce lot est clôturé.');
  const quantity = Number(input.quantity) || 0;
  const present = headcount(batch, db.events).present;
  if (['death', 'sale', 'loss'].includes(input.type)) {
    if (quantity <= 0) throw new ApiError(422, 'Indiquez un nombre.');
    if (quantity > present) throw new ApiError(422, `Il ne reste que ${present} sujets dans ce lot.`);
  }
  if (input.type === 'sale') {
    const until = withdrawalFor(batch.id, db.treatments);
    if (until) throw new ApiError(409, `Vente bloquée : délai d’attente jusqu’au ${fmtDate(until)}.`);
  }
  const event: BatchEvent = { id: uid('e'), farmId: batch.farmId, batchId: batch.id, date: today(), time: nowTime(), by: user.id, ...input, quantity };
  db.events.push(event);

  if (input.type === 'feeding' && quantity > 0) {
    const item = db.stock.find((s) => s.farmId === batch.farmId && s.species === batch.species);
    if (item) {
      item.qty = Math.max(0, Math.round((item.qty - quantity) * 10) / 10);
      db.stockMoves.unshift({ id: uid('mv'), farmId: batch.farmId, itemId: item.id, qty: -quantity, date: today(), label: `Distribution ${batch.code}` });
      const farm = db.farms.find((f) => f.id === batch.farmId)!;
      if (item.dailyUse && item.qty / item.dailyUse < farm.settings.lowStockDays) {
        notify(db, batch.farmId, managers(db, batch.farmId), { title: `Stock bas : ${item.name}`, body: `${item.qty} ${item.unit} restants.`, level: 'warning', href: 'stock' });
      }
    }
  }
  if (input.type === 'death' || input.type === 'sick') {
    const farm = db.farms.find((f) => f.id === batch.farmId)!;
    const dead = input.type === 'death';
    const serious = dead && (quantity / batch.initialCount) * 100 >= farm.settings.mortalityAlertPct;
    notify(db, batch.farmId, managers(db, batch.farmId).filter((id) => id !== user.id), {
      title: `${dead ? 'Mortalité' : 'Sujets malades'} sur ${batch.code}`, body: `${quantity} signalé(s) par ${user.name}.`,
      level: serious ? 'urgent' : 'warning', href: serious ? 'health' : `batches/${batch.id}`,
    });
    const open = db.incidents.find((i) => i.batchId === batch.id && i.status !== 'closed');
    if (open) open.messages.push({ by: user.id, at: nowTime(), text: `${quantity} ${dead ? 'mort(s)' : 'malade(s)'} signalé(s).` });
    else if (serious) {
      db.incidents.unshift({
        id: uid('i'), farmId: batch.farmId, batchId: batch.id, type: 'Mortalité', severity: 'urgent', status: 'open', openedBy: user.id,
        date: today(), time: nowTime(), messages: [{ by: user.id, at: nowTime(), text: input.note || `${quantity} morts signalés.` }],
        checklist: ['Isoler les sujets atteints', 'Retirer les morts avec des gants', 'Vérifier eau, aliment et température', 'Appeler le vétérinaire'].map((label) => ({ label, done: false })),
      });
    }
  }
  if (input.type === 'water' && input.data) {
    const ranges = db.templates.find((t) => t.code === batch.species)?.water;
    const { temp, ph, o2 } = input.data;
    const issues = ranges ? [
      o2 !== undefined && o2 < ranges.o2Min && `oxygène bas (${o2} mg/L)`,
      ph !== undefined && (ph < ranges.phMin || ph > ranges.phMax) && `pH hors plage (${ph})`,
      temp !== undefined && (temp < ranges.tempMin || temp > ranges.tempMax) && `température hors plage (${temp} °C)`,
    ].filter(Boolean) : [];
    if (issues.length) notify(db, batch.farmId, [...managers(db, batch.farmId), user.id], { title: `Eau à surveiller : ${batch.building}`, body: issues.join(', '), level: 'urgent', href: `batches/${batch.id}` });
  }
  return event;
}

/** Effets d'une tâche validée sur les données d'élevage. */
export function applyTask(db: Database, task: Task, author: User) {
  const batch = db.batches.find((b) => b.id === task.batchId);
  if (!batch || batch.status === 'closed') return;
  const p = task.proof ?? {};
  if (task.category === 'feeding') {
    const kg = p.kg ?? task.plannedKg;
    if (kg) applyEvent(db, batch, author, { type: 'feeding', quantity: kg });
  } else if (task.category === 'weighing' && p.count && p.totalKg) {
    applyEvent(db, batch, author, { type: 'weighing', quantity: p.count, data: { weightG: Math.round((p.totalKg * 1000) / p.count) } });
  } else if (task.category === 'water' && (p.temp !== undefined || p.ph !== undefined || p.o2 !== undefined)) {
    applyEvent(db, batch, author, { type: 'water', quantity: 0, data: { temp: p.temp, ph: p.ph, o2: p.o2 } });
  }
}
