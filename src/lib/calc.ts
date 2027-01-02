import type { Batch, BatchEvent, SpeciesTemplate, Task, StockItem, Transaction, Treatment } from '@/types';
import { addDays, diffDays, today } from './date';

export const dayOfCycle = (batch: Batch, date = today()) => diffDays(date, batch.startDate) + 1;

export function headcount(batch: Batch, events: BatchEvent[]) {
  const sum = (t: BatchEvent['type']) => events.filter((e) => e.batchId === batch.id && e.type === t).reduce((a, e) => a + e.quantity, 0);
  const deaths = sum('death'), sold = sum('sale'), lost = sum('loss'), born = sum('birth'), added = sum('add');
  const present = batch.status === 'closed' ? 0 : batch.initialCount + born + added - deaths - sold - lost;
  return { initial: batch.initialCount, deaths, sold, lost, born, added, sick: sum('sick'), present, mortalityPct: (deaths / batch.initialCount) * 100 };
}

export function targetWeight(template: SpeciesTemplate, day: number) {
  const c = template.curve;
  if (day <= c[0].day) return c[0].weightG;
  for (let i = 1; i < c.length; i++) if (day <= c[i].day) {
    const a = c[i - 1], b = c[i];
    return Math.round(a.weightG + ((b.weightG - a.weightG) * (day - a.day)) / (b.day - a.day));
  }
  return c[c.length - 1].weightG;
}

export const lastWeight = (batchId: string, events: BatchEvent[]) =>
  events.filter((e) => e.batchId === batchId && e.type === 'weighing').sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.data?.weightG ?? 0;

export const feedTotal = (batchId: string, events: BatchEvent[]) =>
  events.filter((e) => e.batchId === batchId && e.type === 'feeding').reduce((a, e) => a + e.quantity, 0);

export function batchStats(batch: Batch, events: BatchEvent[], template: SpeciesTemplate) {
  const h = headcount(batch, events);
  const day = Math.min(dayOfCycle(batch), template.cycleDays);
  const weightG = batch.summary?.finalWeightG ?? (lastWeight(batch.id, events) || template.curve[0].weightG);
  const biomassKg = (h.present * weightG) / 1000;
  const lastWeighing = events.filter((e) => e.batchId === batch.id && e.type === 'weighing').sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  const targetG = targetWeight(template, lastWeighing ? dayOfCycle(batch, lastWeighing.date) : day);
  const rate = weightG < 45 ? 0.08 : weightG < 160 ? 0.03 : 0.022;
  return {
    ...h, day, weightG, targetG, biomassKg, weighed: !!lastWeighing || !!batch.summary,
    gapPct: targetG && (lastWeighing || batch.summary) ? ((weightG - targetG) / targetG) * 100 : 0,
    rationKg: batch.species === 'catfish' ? biomassKg * rate : undefined,
    saleDate: addDays(batch.startDate, batch.params.saleDay - 1),
    progress: batch.status === 'closed' ? 100 : Math.max(0, Math.min(100, (dayOfCycle(batch) / batch.params.saleDay) * 100)),
  };
}

/** Prévision de marge à la fin du cycle, à partir des hypothèses du lot. */
export function forecast(batch: Batch, o: { priceFeed?: number; mortalityPct?: number; salePrice?: number; saleDay?: number } = {}) {
  const priceFeed = o.priceFeed ?? batch.params.priceFeed, salePrice = o.salePrice ?? batch.params.salePrice;
  const saleDay = o.saleDay ?? batch.params.saleDay;
  const fish = batch.species === 'catfish';
  const mortalityPct = o.mortalityPct ?? (fish ? 30 : 5);
  const sold = Math.round(batch.initialCount * (1 - mortalityPct / 100));
  const ratio = saleDay / batch.params.saleDay;
  const weightKg = (fish ? 0.3 : 2) * Math.pow(ratio, fish ? 1.2 : 0.9);
  const fcr = (fish ? 1.5 : 2) * Math.pow(ratio, 0.6);
  const feedKg = sold * weightKg * fcr;
  const scale = batch.initialCount / (fish ? 2000 : 500);
  const fixed = (fish ? 170000 : 200000) * scale;
  const young = batch.initialCount * batch.params.priceYoung;
  const feed = feedKg * priceFeed;
  const revenue = sold * salePrice * (fish ? weightKg : weightKg / 2);
  const costs = young + feed + fixed;
  return { sold, weightKg, feedKg, young, feed, fixed, costs, revenue, margin: revenue - costs, breakEven: fish ? costs / (sold * weightKg) : costs / (sold * (weightKg / 2)) };
}

export const stockDays = (item: StockItem) => (item.dailyUse > 0 ? Math.floor(item.qty / item.dailyUse) : 99);

export function farmScore(tasks: Task[], batches: Batch[], events: BatchEvent[], stock: StockItem[]) {
  const week = addDays(today(), -7);
  const due = tasks.filter((t) => t.date >= week && t.date < today());
  const onTime = due.length ? due.filter((t) => t.status === 'done').length / due.length : 1;
  const active = batches.filter((b) => b.status === 'active');
  const mort = active.length ? active.reduce((a, b) => a + headcount(b, events).mortalityPct, 0) / active.length : 0;
  const critical = tasks.filter((t) => t.critical && t.date <= today() && t.status === 'missed').length;
  const low = stock.filter((s) => stockDays(s) < 5).length;
  // Un critère sans donnée (pas de stock, pas de saisie) n'est pas compté : le score se calcule sur ce qui existe.
  const parts = [
    { label: 'Tâches à temps', max: 35, value: Math.round(35 * onTime) },
    { label: 'Santé et soins', max: 30, value: Math.max(0, Math.round(30 - mort - critical * 10)) },
    ...(stock.length ? [{ label: 'Stocks', max: 20, value: Math.max(0, 20 - low * 8) }] : []),
    ...(events.length ? [{ label: 'Saisies', max: 15, value: 14 }] : []),
  ];
  const max = parts.reduce((a, p) => a + p.max, 0);
  return { total: Math.round((parts.reduce((a, p) => a + p.value, 0) / max) * 100), parts };
}

/** Les dépenses « à valider » ne comptent pas encore : le propriétaire ne les a pas acceptées. */
export const finance = (all: Transaction[]) => {
  const tx = all.filter((t) => t.status !== 'pending');
  const income = tx.filter((t) => t.type === 'income').reduce((a, t) => a + t.paid, 0);
  const expense = tx.filter((t) => t.type === 'expense').reduce((a, t) => a + t.paid, 0);
  const receivable = tx.filter((t) => t.type === 'income').reduce((a, t) => a + t.amount - t.paid, 0);
  return { income, expense, balance: income - expense, receivable };
};

export const withdrawalFor = (batchId: string, treatments: Treatment[]) =>
  treatments.filter((t) => t.batchId === batchId && t.withdrawalUntil >= today()).map((t) => t.withdrawalUntil).sort().at(-1) ?? null;
