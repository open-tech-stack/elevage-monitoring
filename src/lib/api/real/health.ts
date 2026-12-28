import type { BatchEvent, Incident, Treatment } from '@/types';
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

export const incidentOf = (i: ApiIncident): Incident => ({
  id: i.id, farmId: i.farmId, batchId: i.batchId, type: i.title, severity: i.severity === 'HIGH' ? 'urgent' : 'normal', status: i.status === 'RESOLVED' ? 'closed' : 'open',
  openedBy: i.reportedBy, date: day(i.observedOn), time: hhmm(i.createdAt),
  messages: i.description ? [{ by: i.reportedBy, at: hhmm(i.createdAt), text: i.description }] : [], checklist: [], outcome: i.resolutionNote ?? undefined,
});

export const loadIncidents = async (farmId: string) => (await all<ApiIncident>(`/health/incidents?farmId=${farmId}`)).map(incidentOf);

export async function openIncident(farmId: string, b: Record<string, any>) {
  const type = String(b.type || 'Autre');
  const text = String(b.text ?? '').trim();
  if (!text) throw new ApiError(422, 'Décrivez ce qui se passe.');
  const created = await http<ApiIncident>('POST', '/health/incidents', {
    farmId, category: categoryOfType[type] ?? 'OTHER', severity: b.severity === 'urgent' ? 'HIGH' : 'MEDIUM', title: type, description: text, batchId: b.batchId || undefined,
  });
  return incidentOf(created);
}

export async function updateIncident(id: string, b: Record<string, any>) {
  if (b.status === 'closed') return incidentOf(await http<ApiIncident>('POST', `/health/incidents/${id}/resolve`, { note: b.outcome ? String(b.outcome) : undefined }));
  throw new ApiError(501, 'La discussion et la liste de contrôle d’un incident ne sont pas encore reliées au serveur. Vous pouvez le clôturer avec son résultat.');
}

// ───────────── Pertes (mortalité)
interface ApiMortality { id: string; farmId: string; batchId: string; count: number; cause: string; occurredOn: string; note: string | null; recordedBy: string; createdAt: string }
export const loadDeaths = async (farmId: string): Promise<BatchEvent[]> =>
  (await all<ApiMortality>(`/health/mortalities?farmId=${farmId}`)).map((m) => ({
    id: m.id, farmId: m.farmId, batchId: m.batchId, type: 'death' as const, quantity: m.count, date: day(m.occurredOn), time: hhmm(m.createdAt), by: m.recordedBy, note: m.note ?? undefined,
  }));

export async function addBatchEvent(farmId: string, batchId: string, b: Record<string, any>) {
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
  throw new ApiError(501, 'Cette saisie n’est pas encore reliée au serveur : seuls les décès et les sujets malades le sont pour l’instant.');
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
