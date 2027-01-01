import type { Announcement, OutboxMessage, Plan, PlanId, FeatureKey, PlatformConfig, Subscription, SubscriptionStatus } from '@/types';
import { ApiError } from '../errors';
import { loadAdminPartners } from './partners';
import { http } from './http';
import { guideOf } from './guides';
import { defaultSettings, speciesOf, templatesWithStatus } from './mappers';

interface Page<T> { items: T[]; meta: { totalPages: number } }
async function all<T>(path: string): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; page <= 20; page++) {
    const r = await http<Page<T>>('GET', `${path}${path.includes('?') ? '&' : '?'}pageSize=100&page=${page}`).catch(() => null);
    if (!r) break;
    out.push(...r.items);
    if (page >= r.meta.totalPages) break;
  }
  return out;
}

interface ApiPlan { id: string; name: string; priceMonthly: number; limits: Plan['limits']; features: string[]; active: boolean; sortOrder: number }
interface ApiSub { id: string; ownerId: string; plan: ApiPlan | null; status: string; endsAt: string; history?: Array<{ type: string; planId: string | null; note: string | null; at: string }> }
interface ApiUser { id: string; name: string; phone: string; platformRole: string; status: string; blockedReason: string | null; suspicious: boolean; lastLoginAt: string | null }
interface ApiFarm { id: string; ownerId: string; name: string; location: string | null; suspended?: boolean; members: Array<{ name: string; role: string; active: boolean }>; batches: Array<{ name: string; species: string; status: string }> }
interface ApiAnn { id: string; title: string; body: string; level: string; kind?: string; audience?: string; startsAt: string; endsAt: string | null; active: boolean }
interface ApiPayment { id: string; ownerId: string; planId: string; months: number; status: string; expectedAmount: number; declaredAmount: number | null; payerNumber: string | null; declaredReference: string | null; createdAt?: string }

const FEATURES: FeatureKey[] = ['assistant', 'finance', 'simulator', 'payroll', 'reports', 'partners', 'exports'];
const planOf = (p: ApiPlan): Plan => ({ id: p.id as PlanId, name: p.name, priceMonthly: p.priceMonthly, limits: p.limits, features: Object.fromEntries(FEATURES.map((k) => [k, p.features.includes(k)])) as Record<FeatureKey, boolean> });
const STATUS: Record<string, SubscriptionStatus> = { ACTIVE: 'active', SUSPENDED: 'suspended', TERMINATED: 'terminated', EXPIRED: 'expired' };
const ACTION: Record<string, string> = { ACTIVATED: 'Activation', EXTENDED: 'Prolongation', PLAN_CHANGED: 'Changement de formule', SUSPENDED: 'Suspension', RESUMED: 'Reprise', TERMINATED: 'Résiliation' };

const defaultConfig: PlatformConfig = {
  ai: { mode: 'live', provider: 'OpenRouter', endpoint: '', model: '', apiKey: '', systemPrompt: '', temperature: 0.3, maxTokens: 600 },
  sms: { mode: 'simulated', enabled: false, provider: '', sender: 'Elevage', endpoint: '', apiKey: '' },
  defaults: defaultSettings, status: [],
};

/** Correspondance abonnement → propriétaire, pour les actions de la console. */
const ownerOfSub = new Map<string, string>();
let planCache: ApiPlan[] = [];
const dayOf = (iso: string) => iso.slice(0, 10);

export async function loadPlatform() {
  const [farms, users, subs, plans, anns, daily, audit, payments, guides, taskStats, healthStats, stockStats, partners, services, sms, ratingStats] = await Promise.all([
    http<ApiFarm[]>('GET', '/farms/platform/all').catch(() => []),
    all<ApiUser>('/users'),
    all<ApiSub>('/subscriptions'),
    http<ApiPlan[]>('GET', '/plans/all').catch(() => []),
    all<ApiAnn>('/notifications/admin/announcements'),
    http<{ days: Array<{ day: string; total: number; counts: Record<string, number> }> }>('GET', `/analytics/usage/daily?from=${new Date(Date.now() - 13 * 864e5).toISOString().slice(0, 10)}&to=${new Date().toISOString().slice(0, 10)}`).catch(() => ({ days: [] })),
    all<{ id: string; type: string; actorId: string | null; farmId: string | null; occurredAt: string }>('/analytics/audit').catch(() => []),
    all<ApiPayment>('/payments?status=SUBMITTED').catch(() => []),
    loadAdminGuides().catch(() => []),
    http<Array<{ farmId: string; tasksTotal: number; tasksDone: number; lastActivity: string | null }>>('GET', '/tasks/platform/farm-stats').catch(() => []),
    http<Array<{ farmId: string; openIncidents: number }>>('GET', '/health/platform/farm-stats').catch(() => []),
    http<Array<{ farmId: string; lowStock: number }>>('GET', '/production/platform/farm-stats').catch(() => []),
    loadAdminPartners().catch(() => []),
    http<{ services: Array<{ name: string; status: string }> }>('GET', '/gateway/services').then((r) => r.services).catch(() => []),
    all<{ id: string; userId: string; phone: string | null; kind: string; status: string; error: string | null; createdAt: string; text: string; provider: string }>('/notifications/admin/sms').catch(() => []),
    http<{ up: number; down: number; total: number }>('GET', '/ai/platform/ratings').catch(() => null),
  ]);
  const taskOf = new Map(taskStats.map((t) => [t.farmId, t])); const incOf = new Map(healthStats.map((t) => [t.farmId, t.openIncidents])); const lowOf = new Map(stockStats.map((t) => [t.farmId, t.lowStock]));
  planCache = plans;
  const nameOf = new Map(users.map((u) => [u.id, u.name]));
  const planList = plans.map(planOf);
  const planById = new Map(planList.map((p) => [p.id, p]));
  const fallback = planById.get('discovery') ?? planList[0];
  const subByOwner = new Map(subs.map((s) => [s.ownerId, s]));
  subs.forEach((s) => ownerOfSub.set(s.id, s.ownerId));

  const farmRows = farms.map((f) => {
    const s = subByOwner.get(f.ownerId);
    ownerOfSub.set(s?.id ?? f.ownerId, f.ownerId);
    const plan = s?.plan ? planOf(s.plan) : fallback;
    // Une échéance dépassée vaut « expiré » même si le serveur n'a pas encore basculé l'état.
    const status = s ? (s.status === 'ACTIVE' && s.endsAt && new Date(s.endsAt) < new Date() ? 'expired' : STATUS[s.status] ?? 'active') : 'active';
    const subscription: Subscription = {
      id: s?.id ?? f.ownerId, farmId: f.id, plan: plan.id, status, until: s ? dayOf(s.endsAt) : null, reference: '—',
      history: (s?.history ?? []).map((h) => ({ at: dayOf(h.at), by: 'Open Numeric', action: `${ACTION[h.type] ?? h.type}${h.planId ? ` (${h.planId})` : ''}` })),
    };
    return {
      id: f.id, name: f.name, region: f.location ?? '', species: [...new Set(f.batches.map((b) => speciesOf(b.species)))], status: (f.suspended ? 'suspended' : 'active') as 'active' | 'suspended', subscription, plan,
      locked: status !== 'active', owner: nameOf.get(f.ownerId) ?? '—',
      members: f.members.filter((m) => m.active).map((m) => ({ name: m.name, role: (m.role === 'SUPERVISOR' ? 'supervisor' : 'agent') as 'supervisor' | 'agent' })),
      batches: f.batches.map((b) => ({ code: b.name, species: speciesOf(b.species), status: b.status === 'ACTIVE' ? 'active' : 'closed' })),
      tasksTotal: taskOf.get(f.id)?.tasksTotal ?? 0, tasksDone: taskOf.get(f.id)?.tasksDone ?? 0, lowStock: lowOf.get(f.id) ?? 0, openIncidents: incOf.get(f.id) ?? 0, lastActivity: taskOf.get(f.id)?.lastActivity ? taskOf.get(f.id)!.lastActivity!.replace('T', ' ').slice(0, 16) : null, aiUsed: 0, aiQuota: plan.limits.aiQuota,
    };
  });
  const owners = new Set(farms.map((f) => f.ownerId));
  const pending = payments.map((p) => ({ id: p.id, owner: nameOf.get(p.ownerId) ?? '—', planId: p.planId, months: p.months, expected: p.expectedAmount, declared: p.declaredAmount, from: p.payerNumber, reference: p.declaredReference }));
  return {
    farms: farmRows,
    users: users.map((u) => ({ id: u.id, name: u.name, phone: u.phone, language: 'fr', active: u.status === 'ACTIVE', isPlatform: u.platformRole !== 'NONE', blockedReason: u.blockedReason ?? undefined, suspicious: u.suspicious, lastLoginAt: u.lastLoginAt ?? undefined, roles: owners.has(u.id) ? ['admin' as const] : [] })),
    partners, templates: await templatesWithStatus(), guides, plans: planList, config: { ...defaultConfig, status: services.map((x) => ({ id: x.name, name: x.name, state: x.status === 'up' ? 'ok' as const : 'down' as const })) }, automations: [],
    announcements: anns.map((a): Announcement => ({ id: a.id, title: a.title, body: a.body, level: a.level.toLowerCase() as Announcement['level'], kind: (a.kind ?? 'INFO').toLowerCase() as Announcement['kind'], audience: (a.audience ?? 'ALL').toLowerCase() as Announcement['audience'], active: a.active, at: dayOf(a.startsAt), by: 'Open Numeric' })),
    outbox: sms.slice(0, 100).map((m): OutboxMessage => ({ id: m.id, at: m.createdAt.replace('T', ' ').slice(0, 16), channel: 'sms', to: m.phone ?? '—', userId: m.userId, kind: m.kind, text: m.error ? `${m.text} (${m.error})` : m.text,
      status: m.status === 'FAILED' ? 'failed' : m.status === 'SKIPPED' ? 'skipped' : m.provider === 'simulated' ? 'simulated' : 'sent' })), audit: audit.slice(0, 80).map((a) => ({ id: a.id, at: a.occurredAt.replace('T', ' ').slice(0, 16), by: a.actorId ? nameOf.get(a.actorId) ?? '—' : 'Système', action: a.type, target: a.farmId ? farms.find((f) => f.id === a.farmId)?.name ?? '' : '' })),
    ratings: [], ratingStats,
    logins: daily.days.map((d) => ({ jour: d.day, connexions: Object.entries(d.counts).filter(([k]) => /login/i.test(k)).reduce((n, [, v]) => n + v, 0), actions: d.total })),
    payments: pending,
  };
}

export async function manageSubscription(id: string, b: Record<string, any>) {
  const ownerId = ownerOfSub.get(id);
  if (!ownerId) throw new ApiError(404, 'Abonnement introuvable. Rechargez la page.');
  const base = `/subscriptions/owners/${ownerId}`;
  const plan = String(b.plan ?? '');
  switch (b.action) {
    case 'activate': case 'change':
      if (plan === 'discovery') return http('POST', `${base}/change-plan`, { planId: plan });
      return http('POST', '/payments/manual', { ownerId, planId: plan, months: Number(b.months) || 1, method: 'CASH', reference: String(b.reference ?? '') || undefined });
    case 'extend': return http('POST', `${base}/extend`, { days: Math.min(366, (Number(b.months) || 1) * 30), note: String(b.reference ?? '') || undefined });
    case 'suspend': return http('POST', `${base}/suspend`, { reason: 'Suspendu depuis la console Open Numeric' });
    case 'resume': return http('POST', `${base}/resume`, {});
    case 'terminate': return http('POST', `${base}/terminate`, { reason: 'Résilié depuis la console Open Numeric' });
    default: throw new ApiError(422, 'Action inconnue.');
  }
}

export async function updatePlan(id: string, b: Record<string, any>) {
  const prev = planCache.find((p) => p.id === id);
  if (!prev) throw new ApiError(404, 'Formule introuvable. Rechargez la page.');
  const features = Object.entries(b.features ?? {}).filter(([, on]) => on).map(([k]) => k);
  return http('PUT', `/plans/${id}`, { name: prev.name, priceMonthly: Math.round(Number(b.priceMonthly)), limits: b.limits, features, active: prev.active, sortOrder: prev.sortOrder });
}

export async function updateUser(id: string, b: Record<string, any>) {
  if (b.resetCode) { const r = await http<{ user: ApiUser; code: string }>('POST', `/users/${id}/code`, {}); return { name: r.user.name, phone: r.user.phone, code: r.code }; }
  if (b.suspicious !== undefined) return http('POST', `/users/${id}/suspicious`, { suspicious: !!b.suspicious });
  if (b.active === false) return http('POST', `/users/${id}/block`, { reason: String(b.reason ?? '') });
  if (b.active === true) return http('POST', `/users/${id}/unblock`, {});
  throw new ApiError(422, 'Modification inconnue.');
}
export async function createOwner(b: Record<string, any>) {
  const r = await http<{ user: ApiUser; code: string }>('POST', '/users/owners', { name: String(b.name ?? '').trim(), phone: String(b.phone ?? '').trim() });
  return { name: r.user.name, phone: r.user.phone, code: r.code };
}

export const announce = (b: Record<string, any>) => http('POST', '/notifications/admin/announcements', { title: String(b.title ?? ''), body: String(b.body ?? ''), level: String(b.level ?? 'info').toUpperCase(), ...(b.kind && { kind: String(b.kind).toUpperCase() }), ...(b.audience && { audience: String(b.audience).toUpperCase() }) });
export const resolveAnnouncement = (id: string, active: boolean) => http('PATCH', `/notifications/admin/announcements/${id}`, { endsAt: active ? null : new Date().toISOString() });

export const verifyPayment = (id: string, b: Record<string, any>) => http('POST', `/payments/${id}/verify`, { receivedAmount: Math.round(Number(b.receivedAmount)), receivedReference: String(b.receivedReference ?? '').trim(), receivedFrom: b.receivedFrom ? String(b.receivedFrom) : undefined });
export const rejectPayment = (id: string, reason: string) => http('POST', `/payments/${id}/reject`, { reason });

// ───────────── Guides (Open Numeric)
const TOPIC_BY_LABEL: Record<string, string> = { Alimentation: 'FEEDING', Bâtiment: 'HOUSING', Eau: 'WATER', Biosécurité: 'BIOSECURITY', 'Prévention santé': 'HEALTH_PREVENTION', Gestion: 'MANAGEMENT', Finances: 'FINANCE' };
const bodyOf = (sections: Array<{ title: string; body: string; steps?: string[] }>) =>
  sections.filter((s) => s.title?.trim()).map((s) => `## ${s.title.trim()}\n${s.body ?? ''}${s.steps?.length ? `\n${s.steps.map((x) => `- ${x}`).join('\n')}` : ''}`).join('\n\n');

export async function loadAdminGuides() {
  const [pub, draft] = await Promise.all([all<{ id: string }>('/content/guides?published=true'), all<{ id: string }>('/content/guides?published=false')]);
  const full = await Promise.all([...pub, ...draft].slice(0, 80).map((g) => http<Parameters<typeof guideOf>[0]>('GET', `/content/guides/${g.id}`).catch(() => null)));
  return full.filter((g): g is NonNullable<typeof g> => !!g).map(guideOf);
}
const guideBody = (b: Record<string, any>) => ({
  title: String(b.title ?? '').trim(), summary: String(b.summary ?? '').trim(), body: bodyOf(b.sections ?? []), topic: TOPIC_BY_LABEL[String(b.category)] ?? 'OTHER',
  species: b.species === 'catfish' ? 'CATFISH' : b.species === 'broiler' ? 'BROILER' : null,
  attachments: (b.sources ?? []).filter((s: any) => s?.label?.trim() && /^https?:\/\//.test(s.url ?? '')).map((s: any) => ({ name: String(s.label).trim().slice(0, 80), url: String(s.url) })),
});
export const createGuide = (b: Record<string, any>) => http('POST', '/content/guides', { ...guideBody(b), species: guideBody(b).species ?? undefined });
export async function updateGuide(id: string, b: Record<string, any>) {
  if (b.published !== undefined && b.title === undefined) return http('POST', `/content/guides/${id}/${b.published ? 'publish' : 'unpublish'}`, {});
  return http('PATCH', `/content/guides/${id}`, guideBody(b));
}
export function verifyGuide(id: string, b: Record<string, any>) {
  const status = ({ verified: 'VERIFIED', pending: 'PENDING', to_check: 'TO_REVIEW', unverified: 'UNVERIFIED' } as Record<string, string>)[String(b.status)];
  if (!status) throw new ApiError(422, 'Statut inconnu.');
  const vet = b.kind === 'veterinarian';
  return http('PUT', `/content/guides/${id}/verification`, status === 'VERIFIED'
    ? { status, method: vet ? 'VETERINARIAN' : 'STANDARD', ...(vet ? { name: String(b.name ?? '').trim(), contact: String(b.contact ?? '').trim() } : { reference: String(b.justification ?? '').trim() }) }
    : { status });
}
