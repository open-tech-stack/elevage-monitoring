import type { BatchEvent, StockItem, StockMove } from '@/types';
import { ApiError } from '../errors';
import { http } from './http';
import { speciesOf, speciesToApi } from './mappers';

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

// ───────────── Journal du lot (distribution, pesées, eau, notes, ajouts et pertes)
interface ApiEvent {
  id: string; farmId: string; batchId: string; type: string; count: number | null; kg: number | null; avgWeightG: number | null; sampleSize: number | null;
  temp: number | null; ph: number | null; o2: number | null; note: string | null; occurredOn: string; occurredAt: string; recordedBy: string;
}
const TYPE: Record<string, BatchEvent['type']> = { FEEDING: 'feeding', WEIGHING: 'weighing', WATER: 'water', NOTE: 'note', ADD: 'add', LOSS: 'loss' };
const API_TYPE: Record<string, string> = { feeding: 'FEEDING', weighing: 'WEIGHING', water: 'WATER', note: 'NOTE', add: 'ADD', loss: 'LOSS' };

const eventOf = (e: ApiEvent): BatchEvent => {
  const type = TYPE[e.type] ?? 'note';
  return {
    id: e.id, farmId: e.farmId, batchId: e.batchId, type, date: e.occurredOn.slice(0, 10), time: e.occurredAt, by: e.recordedBy, note: e.note ?? undefined,
    quantity: type === 'feeding' ? e.kg ?? 0 : type === 'weighing' ? e.sampleSize ?? 0 : type === 'add' || type === 'loss' ? e.count ?? 0 : 0,
    data: type === 'weighing' ? { weightG: e.avgWeightG ?? 0 } : type === 'water' ? { temp: e.temp ?? undefined, ph: e.ph ?? undefined, o2: e.o2 ?? undefined } : undefined,
  };
};
export const loadJournal = async (farmId: string) => (await all<ApiEvent>(`/production/events?farmId=${farmId}`)).map(eventOf);

// ───────────── Stock
interface ApiStock { id: string; farmId: string; species: string; name: string; unit: string; qty: number; dailyUse: number; unitCost: number }
interface ApiMove { id: string; itemId: string; farmId: string; delta: number; label: string; occurredOn: string }
const itemOf = (s: ApiStock): StockItem => ({ id: s.id, farmId: s.farmId, species: speciesOf(s.species), name: s.name, unit: s.unit, qty: s.qty, dailyUse: s.dailyUse, unitCost: s.unitCost });
export const loadStock = async (farmId: string): Promise<{ stock: StockItem[]; moves: StockMove[] }> => {
  const [items, moves] = await Promise.all([http<ApiStock[]>('GET', `/production/stock?farmId=${farmId}`).catch(() => []), all<ApiMove>(`/production/stock-moves?farmId=${farmId}`)]);
  return { stock: items.map(itemOf), moves: moves.map((m) => ({ id: m.id, farmId: m.farmId, itemId: m.itemId, qty: m.delta, date: m.occurredOn.slice(0, 10), label: m.label })) };
};

export async function createStockItem(farmId: string, b: Record<string, any>) {
  const num = (v: unknown) => (v === '' || v === undefined || v === null ? undefined : Number(v));
  return itemOf(await http<ApiStock>('POST', '/production/stock', {
    farmId, species: speciesToApi(b.species), name: String(b.name ?? '').trim(), unit: String(b.unit || 'kg').trim(), qty: num(b.qty), dailyUse: num(b.dailyUse), unitCost: num(b.unitCost),
  }));
}

/** Entrée de stock notée. Le montant n'est pas enregistré : la plateforme ne gère pas les paiements. */
export async function purchase(b: Record<string, any>) {
  const qty = Number(b.qty);
  if (!(qty > 0)) throw new ApiError(422, 'Indiquez une quantité.');
  return itemOf(await http<ApiStock>('POST', `/production/stock/${String(b.itemId)}/moves`, { kind: 'RECEIPT', qty, label: 'Achat noté' }));
}

// ───────────── Saisies sur un lot
/** Distribution : débite l'article d'aliment de l'espèce (en kg) s'il existe ; sinon la distribution est simplement notée. */
async function feedingItem(farmId: string, species: string): Promise<string | undefined> {
  const items = await http<ApiStock[]>('GET', `/production/stock?farmId=${farmId}`).catch(() => []);
  return items.find((i) => i.species === species && i.unit.toLowerCase() === 'kg')?.id;
}

export async function recordEvent(farmId: string, batchId: string, species: string, b: Record<string, any>) {
  const type = API_TYPE[String(b.type)];
  const base = { farmId, batchId, type, note: b.note || undefined };
  const n = Number(b.quantity);
  switch (b.type) {
    case 'feeding': {
      if (!(n > 0)) throw new ApiError(422, 'Indiquez la quantité distribuée.');
      await http('POST', '/production/events', { ...base, kg: n, stockItemId: await feedingItem(farmId, species) });
      break;
    }
    case 'weighing': {
      const g = Number(b.data?.weightG);
      if (!(g > 0)) throw new ApiError(422, 'Indiquez le poids moyen.');
      await http('POST', '/production/events', { ...base, avgWeightG: g, sampleSize: n >= 1 ? Math.round(n) : undefined });
      break;
    }
    case 'water': {
      const d = b.data ?? {};
      await http('POST', '/production/events', { ...base, temp: Number.isFinite(d.temp) ? d.temp : undefined, ph: Number.isFinite(d.ph) ? d.ph : undefined, o2: Number.isFinite(d.o2) ? d.o2 : undefined });
      break;
    }
    case 'note':
      if (!String(b.note ?? '').trim()) throw new ApiError(422, 'Écrivez la note.');
      await http('POST', '/production/events', base);
      break;
    case 'add': case 'loss':
      if (!(n >= 1)) throw new ApiError(422, 'Indiquez un nombre de sujets.');
      await http('POST', '/production/events', { ...base, count: Math.round(n) });
      break;
    default:
      throw new ApiError(501, 'Cette saisie n’est pas reliée au serveur.');
  }
  return { ok: true };
}

// ───────────── Protocole du lot
interface ApiMember { userId: string; role: string; active: boolean; scopeSpecies: string[]; scopeBatchIds: string[] }
/** Même règle que dans l'application : agent du lot, sinon agent de l'espèce, sinon agent de toute la ferme. */
async function assigneeFor(farmId: string, batchId: string, species: string): Promise<string | undefined> {
  const raw = await http<unknown>('GET', `/farms/${farmId}/members`).catch(() => []);
  const agents = (Array.isArray(raw) ? raw : ((raw as { items?: unknown[] })?.items ?? [])) as ApiMember[];
  const live = agents.filter((m) => m.role === 'AGENT' && m.active);
  return (live.find((m) => m.scopeBatchIds.includes(batchId)) ?? live.find((m) => m.scopeSpecies.includes(species)) ?? live.find((m) => !m.scopeBatchIds.length && !m.scopeSpecies.length))?.userId;
}

/** Crée les tâches du protocole de l'espèce pour ce lot. Une seule fois par lot ; une erreur est expliquée sans défaire le lot. */
export async function applyProtocol(farmId: string, batchId: string, species: string) {
  try {
    const assigneeId = await assigneeFor(farmId, batchId, species);
    return await http<{ tasksCreated: number }>('POST', `/production/batches/${batchId}/protocol`, { farmId, assigneeId });
  } catch (err) {
    throw new ApiError((err as ApiError).status ?? 500, `Le lot est créé, mais ses tâches n’ont pas pu l’être : ${(err as Error).message}`);
  }
}
