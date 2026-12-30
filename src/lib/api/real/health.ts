import type { BatchEvent, Incident, Treatment } from '@/types';
import { ApiError } from '../errors';
import { http } from './http';
import { recordEvent } from './production';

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

const day = (d: string) => String(d).slice(0, 10);
const hhmm = (iso: string) => String(iso).slice(11, 16);

// ───────────── Incidents
interface ApiIncident {
  id: string; farmId: string; batchId: string | null; category: string; severity: string; status: string; title: string; description: string | null;
  affectedCount: number | null; observedOn: string; reportedBy: string; createdAt: string; resolvedOn: string | null; resolutionNote: string | null;
}
const categoryOfType: Record<string, string> = {
  'Maladie': 'DISEASE_SUSPECTED', 'Mortalité': 'SYMPTOM', 'Panne d’eau': 'ENVIRONMENT', 'Panne électrique': 'ENVIRONMENT', 'Matériel cassé': 'ENVIRONMENT', 'Prédateur ou vol': 'PREDATION',
};

interface ApiComment { id: string; incidentId: string; authorId: string; text: string | null; photo: string | null; createdAt: string }
type ApiIncidentFull = ApiIncident & { checklist?: Array<{ label: string; done: boolean }> };
const STATUS: Record<string, Incident['status']> = { OPEN: 'open', IN_PROGRESS: 'progress', RESOLVED: 'closed' };

export const incidentOf = (i: ApiIncidentFull, comments: ApiComment[] = []): Incident => ({
  id: i.id, farmId: i.farmId, batchId: i.batchId, type: i.title, severity: i.severity === 'HIGH' ? 'urgent' : 'normal', status: STATUS[i.status] ?? 'open',
  openedBy: i.reportedBy, date: day(i.observedOn), time: hhmm(i.createdAt),
  messages: [
    ...(i.description ? [{ by: i.reportedBy, at: hhmm(i.createdAt), text: i.description }] : []),
    ...comments.map((c) => ({ by: c.authorId, at: hhmm(c.createdAt), text: c.text ?? '', photo: c.photo ?? undefined })),
  ],
  checklist: i.checklist ?? [], outcome: i.resolutionNote ?? undefined,
});

export async function loadIncidents(farmId: string) {
  const [list, comments] = await Promise.all([all<ApiIncidentFull>(`/health/incidents?farmId=${farmId}`), http<ApiComment[]>('GET', `/health/incident-comments?farmId=${farmId}`).catch(() => [] as ApiComment[])]);
  return list.map((i) => incidentOf(i, comments.filter((c) => c.incidentId === i.id)));
}

const DEFAULT_STEPS = ['Constater sur place', 'Mettre en sécurité', 'Informer le responsable'];

export async function openIncident(farmId: string, b: Record<string, any>) {
  const type = String(b.type || 'Autre');
  const text = String(b.text ?? '').trim();
  if (!text) throw new ApiError(422, 'Décrivez ce qui se passe.');
  const created = await http<ApiIncident>('POST', '/health/incidents', {
    farmId, category: categoryOfType[type] ?? 'OTHER', severity: b.severity === 'urgent' ? 'HIGH' : 'MEDIUM', title: type, description: text, batchId: b.batchId || undefined,
  });
  const withList = await http<ApiIncidentFull>('PUT', `/health/incidents/${created.id}/checklist`, { items: DEFAULT_STEPS.map((label) => ({ label, done: false })) }).catch(() => created);
  if (b.photo) await http('POST', `/health/incidents/${created.id}/comments`, { photo: String(b.photo) }).catch(() => null);
  return incidentOf(withList);
}

/** Message, photo, case cochée, prise en charge ou clôture : chaque action a sa route côté serveur. */
export async function updateIncident(id: string, b: Record<string, any>) {
  if (b.message || b.photo) await http('POST', `/health/incidents/${id}/comments`, { text: b.message ? String(b.message) : undefined, photo: b.photo ? String(b.photo) : undefined });
  if (b.toggle !== undefined) {
    const cur = await http<ApiIncidentFull>('GET', `/health/incidents/${id}`);
    const items = (cur.checklist ?? []).map((c, i) => (i === Number(b.toggle) ? { ...c, done: !c.done } : c));
    await http('PUT', `/health/incidents/${id}/checklist`, { items });
  }
  if (b.status === 'progress') await http('POST', `/health/incidents/${id}/start`, {});
  if (b.status === 'closed') {
    const outcome = String(b.outcome ?? '').trim();
    if (!outcome) throw new ApiError(422, 'Indiquez le résultat pour clôturer.');
    await http('POST', `/health/incidents/${id}/resolve`, { note: outcome });
  }
  return { ok: true };
}

// ───────────── Pertes (mortalité)
interface ApiMortality { id: string; farmId: string; batchId: string; count: number; cause: string; occurredOn: string; note: string | null; recordedBy: string; createdAt: string }
export const loadDeaths = async (farmId: string): Promise<BatchEvent[]> =>
  (await all<ApiMortality>(`/health/mortalities?farmId=${farmId}`)).map((m) => ({
    id: m.id, farmId: m.farmId, batchId: m.batchId, type: 'death' as const, quantity: m.count, date: day(m.occurredOn), time: hhmm(m.createdAt), by: m.recordedBy, note: m.note ?? undefined,
  }));

export async function addBatchEvent(farmId: string, batchId: string, species: string, b: Record<string, any>) {
  if (b.type === 'death') {
    const count = Math.round(Number(b.quantity));
    if (!(count >= 1)) throw new ApiError(422, 'Indiquez le nombre de sujets.');
    await http('POST', '/health/mortalities', { farmId, batchId, count, cause: b.cause || 'UNKNOWN', note: b.note || undefined });
    return { ok: true };
  }
  if (b.type === 'sick') {
    const count = Math.round(Number(b.quantity));
    await http('POST', '/health/incidents', {
      farmId, batchId, category: 'SYMPTOM', severity: 'MEDIUM', title: 'Sujets malades', description: b.note || undefined, affectedCount: count >= 1 ? count : undefined,
    });
    return { ok: true };
  }
  return recordEvent(farmId, batchId, species, b);
}

// ───────────── Soins et traitements
interface ApiCare {
  id: string; farmId: string; batchId: string | null; kind: string; productName: string; administeredOn: string; withdrawalEndsOn: string | null; note: string | null;
}
const PRESC = /^Prescripteur : ([^\n]*?)(?: — ([\s\S]*))?$/;
export const treatmentOf = (c: ApiCare): Treatment => {
  const m = c.note ? PRESC.exec(c.note) : null;
  return {
    id: c.id, farmId: c.farmId, batchId: c.batchId ?? '', product: c.productName, prescriber: m ? m[1] : '—', date: day(c.administeredOn),
    withdrawalUntil: c.withdrawalEndsOn ? day(c.withdrawalEndsOn) : day(c.administeredOn), note: m ? (m[2] ?? '') : (c.note ?? ''),
  };
};
export const loadTreatments = async (farmId: string) => (await all<ApiCare>(`/health/care?farmId=${farmId}`)).filter((c) => c.kind !== 'VET_VISIT').map(treatmentOf);

export async function addTreatment(farmId: string, b: Record<string, any>) {
  const prescriber = String(b.prescriber ?? '').trim(); const note = String(b.note ?? '').trim();
  await http('POST', '/health/care', {
    farmId, kind: 'TREATMENT', productName: String(b.product ?? ''), batchId: b.batchId || undefined, withdrawalDays: Math.max(0, Math.round(Number(b.withdrawalDays) || 0)),
    note: prescriber ? `Prescripteur : ${prescriber}${note ? ` — ${note}` : ''}` : note || undefined,
  });
  return { ok: true };
}
