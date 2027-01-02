import { ApiError } from '../errors';
import { match } from '../match';
import { endpoints as e } from '../endpoints';
import { http } from './http';
import { setTokens } from './tokens';
import { ApiBatch, ApiFarm, ApiMember, ApiUser, batchesOf, defaultSettings, farmOf, membershipOf, roleOf, speciesOf, speciesToApi, staticTemplates, templatesWithStatus } from './mappers';
import { addBatchEvent, addTreatment, loadDeaths, loadIncidents, loadTreatments, openIncident, updateIncident } from './health';
import { announce, createGuide, createOwner, updateGuide, verifyGuide, loadPlatform, manageSubscription, rejectPayment, resolveAnnouncement, updatePlan, updateUser, verifyPayment } from './platform';
import { loadFarmAudit } from './audit';
import { addPartner, contactPartner, loadPartners, updatePartner } from './partners';
import { loadGuides, loadProgress, saveProgress } from './guides';
import { askAssistant, loadMessages, rateMessage } from './assistant';
import { addMoney, generatePayslips, loadMoney, reviewMoney, updatePayslip } from './finance';
import { applyProtocol, createStockItem, loadJournal, loadStock, purchase } from './production';
import { createTasks, loadTasks, postponeTask, removeTask, reviewTask, submitTask, updateTask } from './tasks';
import type { Announcement, Farm, FeatureKey, Plan, Role, Subscription } from '@/types';

type Handler = (p: { params: Record<string, string>; body: Record<string, any>; query: URLSearchParams }) => Promise<unknown>;
type Route = [method: string, pattern: string, handler: Handler];

const list = <T,>(x: unknown): T[] => (Array.isArray(x) ? x : ((x as { items?: T[] })?.items ?? []));
const today = () => new Date().toISOString().slice(0, 10);

interface AuthResponse { accessToken: string; refreshToken: string; user: ApiUser }
/** Le serveur donne l'abonnement du propriétaire : on le retrouve pour chaque ferme. */
const batchFarm = new Map<string, string>();
const memberFarm = new Map<string, { farmId: string; name: string; phone: string }>();
const batchSpecies = new Map<string, string>();
const publicUser = (u: ApiUser) => ({ id: u.id, name: u.name, phone: u.phone, language: 'fr', active: u.status === 'ACTIVE', isPlatform: u.platformRole !== 'NONE', blockedReason: u.blockedReason ?? undefined, suspicious: u.suspicious });

const ALL_FEATURES: Record<FeatureKey, boolean> = { assistant: true, finance: true, simulator: true, payroll: true, reports: true, partners: true, exports: true };
const fallbackPlan: Plan = { id: 'discovery', name: 'Formule du propriétaire', priceMonthly: 0, limits: { farms: 1, supervisors: 1, agents: 3, batches: 3, aiQuota: 0 }, features: ALL_FEATURES };

interface ApiPlan { id: string; name: string; priceMonthly: number; limits: Plan['limits']; features: string[] }
interface MySub { state: string; locked: boolean; subscription: { id: string; plan: ApiPlan | null; status: string; startsAt: string; endsAt: string; daysLeft: number } | null; next: string }
const planOf = (p: ApiPlan): Plan => ({ id: p.id as Plan['id'], name: p.name, priceMonthly: p.priceMonthly, limits: p.limits, features: Object.fromEntries((Object.keys(ALL_FEATURES) as FeatureKey[]).map((k) => [k, p.features.includes(k)])) as Record<FeatureKey, boolean> });
const lockReasons: Record<string, string> = {
  SUSPENDED: 'Abonnement suspendu. Contactez Open Numeric.',
  TERMINATED: 'Abonnement résilié : consultation seulement.',
  EXPIRED: 'Abonnement expiré : consultation seulement. Renouvelez-le pour reprendre la saisie.',
  NONE: 'Aucune formule active : choisissez une formule pour reprendre la saisie.',
  PENDING: 'Paiement en attente de vérification par Open Numeric : consultation seulement.',
};

/** Ferme suspendue par Open Numeric : le serveur répond 423 à tout, on montre seulement la ferme et le motif. */
async function suspendedSnapshot(farmId: string, reason: string) {
  const [meUser, mine] = await Promise.all([http<ApiUser>('GET', '/auth/me'), http<ApiFarm[]>('GET', '/farms')]);
  const farm = mine.find((f) => f.id === farmId);
  if (!farm) throw new ApiError(404, 'Ferme introuvable');
  const role = roleOf(farm.myRole);
  return {
    farm: farmOf(farm, []), role, batches: [], events: [], tasks: [], transactions: [], stock: [], stockMoves: [], treatments: [], incidents: [], notifications: [], payslips: [],
    members: [{ id: `m-${farm.id}-owner`, userId: farm.ownerId, farmId, role: 'admin' as const, scopeType: 'farm' as const, scopeRefs: [] as string[], active: true, user: { id: meUser.id, name: meUser.name, phone: meUser.phone, language: 'fr', active: true } }],
    templates: staticTemplates, guides: [], progress: [], partners: [], subscription: null, aiMode: 'live' as const, plan: fallbackPlan, locked: true, lockReason: reason, announcements: [], aiMessages: [], audit: [], seesMargin: false,
  };
}

async function snapshot(farmId: string) {
  try { return await liveSnapshot(farmId); } catch (err) {
    if (err instanceof ApiError && err.status === 423) return suspendedSnapshot(farmId, err.message);
    throw err;
  }
}

async function liveSnapshot(farmId: string) {
  const [meUser, farm, batchesRaw, membersRaw, notifs, anns, tasks, incidents, deaths, treatments, journal, stockData, guides, partners] = await Promise.all([
    http<ApiUser>('GET', '/auth/me'),
    http<ApiFarm>('GET', `/farms/${farmId}`),
    http<unknown>('GET', `/farms/${farmId}/batches`),
    http<unknown>('GET', `/farms/${farmId}/members`).catch(() => []),
    http<unknown>('GET', '/notifications?pageSize=50').catch(() => ({ items: [] })),
    http<unknown[]>('GET', '/notifications/announcements').catch(() => []),
    loadTasks(farmId),
    loadIncidents(farmId),
    loadDeaths(farmId),
    loadTreatments(farmId),
    loadJournal(farmId).catch(() => []),
    loadStock(farmId).catch(() => ({ stock: [], moves: [] })),
    loadGuides(farmId).catch(() => []),
    loadPartners().catch(() => []),
  ]);
  const progress = await loadProgress(meUser.id);
  const audit = farm.myRole === 'OWNER' ? await loadFarmAudit(farmId).catch(() => []) : [];
  const money = farm.myRole === 'AGENT' ? { transactions: [], payslips: [] } : await loadMoney(farmId, farm.myRole === 'OWNER', farm.ownerId).catch(() => ({ transactions: [], payslips: [] }));
  // Les animaux vendus (service finance, quantités seules) réduisent l'effectif vivant du lot.
  const soldRows = await http<{ batches: Array<{ batchId: string; sold: number }> }>('GET', `/finance/sold-animals?farmId=${farmId}`).then((r) => r.batches ?? []).catch(() => []);
  const soldEvents = soldRows.filter((r) => r.sold > 0).map((r) => ({ id: `sold-${r.batchId}`, farmId, batchId: r.batchId, type: 'sale' as const, quantity: r.sold, date: today(), time: '00:00', by: farm.ownerId, note: 'Ventes enregistrées' }));
  const role = roleOf(farm.myRole);
  const batches = batchesOf(list<ApiBatch>(batchesRaw));
  batches.forEach((b) => { batchFarm.set(b.id, farmId); batchSpecies.set(b.id, speciesToApi(b.species)); });
  const owner = farm.myRole === 'OWNER';
  const sub = owner ? await http<MySub>('GET', '/subscriptions/me').catch(() => null) : null;
  const plan = sub?.subscription?.plan ? planOf(sub.subscription.plan) : fallbackPlan;
  const locked = owner ? (sub?.locked ?? false) || sub?.state === 'NONE' || sub?.state === 'PENDING' : false;
  const lockReason = owner && locked ? lockReasons[sub?.state ?? 'NONE'] ?? lockReasons.NONE : null;
  list<ApiMember>(membersRaw).forEach((m) => memberFarm.set(m.id, { farmId, name: m.name, phone: m.phone }));
  const members = [
    { id: `m-${farm.id}-owner`, userId: farm.ownerId, farmId, role: 'admin' as const, scopeType: 'farm' as const, scopeRefs: [] as string[], active: true,
      user: { id: farm.ownerId, name: owner ? meUser.name : 'Propriétaire', phone: owner ? meUser.phone : '', language: 'fr', active: true } },
    ...list<ApiMember>(membersRaw).map((m) => ({
      id: m.id, userId: m.userId, farmId, role: roleOf(m.role), scopeType: (m.scopeBatchIds.length ? 'batch' : m.scopeSpecies.length ? 'species' : 'farm') as 'farm' | 'species' | 'batch',
      scopeRefs: m.scopeBatchIds.length ? m.scopeBatchIds : m.scopeSpecies.map((s) => speciesOf(s) as string), active: m.active,
      user: { id: m.userId, name: m.name, phone: m.phone, language: 'fr', active: m.active }, salary: m.remuneration?.amount,
    })),
  ];
  const announcements: Announcement[] = (anns as Array<Record<string, any>>).map((a) => ({
    id: a.id, title: a.title, body: a.body, level: String(a.level).toLowerCase() as Announcement['level'], kind: String(a.kind ?? 'INFO').toLowerCase(), audience: String(a.audience ?? 'ALL').toLowerCase(), active: true, at: a.startsAt,
  } as Announcement)).filter((a) => a.audience === 'all' || a.audience === role);
  const notifications = list<Record<string, any>>(notifs).map((n) => ({
    id: n.id, userId: meUser.id, farmId, title: n.title, body: n.body, at: String(n.createdAt).replace('T', ' ').slice(0, 16), read: !!n.read,
    level: n.kind === 'INCIDENT_HIGH' || n.kind === 'PAYMENT_REJECTED' ? 'urgent' : n.kind === 'SUBSCRIPTION_EXPIRING' || n.kind === 'SUBSCRIPTION_EXPIRED' ? 'warning' : 'info',
  }));
  const subscription: Subscription | null = sub?.subscription ? {
    id: sub.subscription.id, farmId, plan: plan.id, status: sub.state === 'SUSPENDED' ? 'suspended' : sub.state === 'TERMINATED' ? 'terminated' : 'active', until: sub.subscription.endsAt.slice(0, 10), reference: '—', history: [],
  } : null;
  const species = [...new Set(batches.map((b) => b.species))];
  return {
    farm: farmOf(farm, species), role, batches,
    events: [...deaths, ...journal, ...soldEvents], tasks, transactions: money.transactions, stock: stockData.stock, stockMoves: stockData.moves, treatments, incidents, notifications, payslips: money.payslips,
    members, templates: await templatesWithStatus(), guides, progress, partners: partners.filter((p) => p.visible),
    subscription, aiMode: 'live', plan, locked, lockReason, announcements, aiMessages: await loadMessages(farmId, meUser.id), audit, seesMargin: owner,
  };
}

async function createBatch(farmId: string, b: Record<string, any>, { protocol = true } = {}) {
  const created = await http<ApiBatch>('POST', `/farms/${farmId}/batches`, { species: speciesToApi(b.species), name: String(b.name || 'Nouveau lot'), initialCount: Math.round(Number(b.initialCount)), startedOn: b.startDate || today() });
  batchFarm.set(created.id, farmId); batchSpecies.set(created.id, created.species);
  if (b.building || b.saleDay || b.salePrice || b.priceFeed || b.priceYoung) await updateBatch(created.id, { building: b.building, params: { saleDay: b.saleDay, salePrice: b.salePrice, priceFeed: b.priceFeed, priceYoung: b.priceYoung } }).catch(() => undefined);
  if (protocol) await applyProtocol(farmId, created.id, created.species);
  return batchesOf([{ ...created, building: b.building, saleDay: b.saleDay, salePrice: b.salePrice, priceFeed: b.priceFeed, priceYoung: b.priceYoung }])[0];
}
/** Hypothèses du lot (enregistrées sur le serveur) et heures des tâches quotidiennes à venir. */
async function updateBatch(id: string, b: Record<string, any>) {
  const farmId = batchFarm.get(id); if (!farmId) throw new ApiError(404, 'Lot introuvable. Rechargez la page.');
  if (b.building !== undefined) await http('PATCH', `/farms/${farmId}/batches/${id}`, { building: String(b.building ?? '') });
  if (b.params) {
    const n = (v: unknown) => Math.max(0, Math.round(Number(v) || 0));
    const p = b.params as Record<string, unknown>;
    await http('PATCH', `/farms/${farmId}/batches/${id}`, { saleDay: Math.max(1, n(p.saleDay)), salePrice: n(p.salePrice), priceFeed: n(p.priceFeed), priceYoung: n(p.priceYoung) });
  }
  if (b.times) {
    const species = speciesOf(batchSpecies.get(id) ?? 'BROILER');
    const titles = new Map((staticTemplates.find((t) => t.code === species)?.schedule ?? []).map((s) => [s.title, String((b.times as Record<string, string>)[s.key] ?? '')]));
    const day = today();
    for (const t of await loadTasks(farmId)) {
      const time = titles.get(t.title);
      if (t.batchId === id && t.date > day && t.status === 'todo' && time && time !== t.time) await updateTask(t.id, { time });
    }
  }
  return { ok: true };
}
const memberRef = (id: string) => { const m = memberFarm.get(id); if (!m) throw new ApiError(404, 'Membre introuvable'); return m; };
async function updateMember(id: string, b: Record<string, any>) {
  const { farmId } = memberRef(id);
  const refs = Array.isArray(b.scopeRefs) ? (b.scopeRefs as string[]) : [];
  await http('PATCH', `/farms/${farmId}/members/${id}`, {
    ...(b.role && { role: b.role === 'supervisor' ? 'SUPERVISOR' : 'AGENT' }),
    ...(b.scopeType === 'farm' && { scopeSpecies: [], scopeBatchIds: [] }),
    ...(b.scopeType === 'species' && { scopeSpecies: refs.map(speciesToApi), scopeBatchIds: [] }),
    ...(b.scopeType === 'batch' && { scopeSpecies: [], scopeBatchIds: refs }),
    ...(b.active !== undefined && { active: !!b.active }),
    ...(b.salary !== undefined && { remuneration: { amount: Math.round(Number(b.salary)), period: 'MONTHLY' } }),
  });
  return { ok: true };
}
async function memberCode(id: string) {
  const m = memberRef(id);
  const r = await http<{ accessCode: string }>('POST', `/farms/${m.farmId}/members/${id}/reset-code`);
  return { name: m.name, phone: m.phone, code: r.accessCode };
}
async function addMember(farmId: string, m: Record<string, any>) {
  const r = await http<{ member: ApiMember; accessCode: string | null }>('POST', `/farms/${farmId}/members`, {
    name: String(m.name), phone: String(m.phone), role: m.role === 'supervisor' ? 'SUPERVISOR' : 'AGENT', remuneration: { amount: Math.round(Number(m.salary ?? 0)), period: 'MONTHLY' },
  });
  return { name: r.member.name, phone: r.member.phone, code: r.accessCode };
}

const routes: Route[] = [
  ['POST', e.login, async ({ body }) => {
    const r = await http<AuthResponse>('POST', '/auth/login', { phone: String(body.phone ?? ''), code: String(body.code ?? '') }, { auth: false });
    setTokens({ accessToken: r.accessToken, refreshToken: r.refreshToken });
    return { userId: r.user.id };
  }],
  ['POST', e.register, async ({ body }) => {
    const input = { name: String(body.name ?? ''), phone: String(body.phone ?? ''), code: String(body.code ?? '') };
    const reg = await http<Partial<AuthResponse>>('POST', '/auth/register', input, { auth: false });
    const r = reg.accessToken && reg.user ? (reg as AuthResponse) : await http<AuthResponse>('POST', '/auth/login', { phone: input.phone, code: input.code }, { auth: false });
    setTokens({ accessToken: r.accessToken, refreshToken: r.refreshToken });
    return { userId: r.user.id };
  }],
  ['GET', e.me, async () => {
    const [user, farms] = await Promise.all([http<ApiUser>('GET', '/auth/me'), http<unknown>('GET', '/farms')]);
    const mine = list<ApiFarm>(farms);
    return { user: publicUser(user), memberships: mine.map((f) => membershipOf(user.id, f)), farms: mine.map((f) => farmOf(f)) };
  }],
  ['GET', e.snapshot(':farmId'), ({ params }) => snapshot(params.farmId)],
  ['GET', e.templates, async () => templatesWithStatus()],
  ['POST', e.platformTemplate(':code'), async ({ params, body }) => {
    await http('POST', `/production/platform/templates/${params.code}/validate`, { validatedBy: String(body.validatedBy ?? '') });
    return (await templatesWithStatus()).find((t) => t.code === params.code);
  }],
  ['POST', e.farms, async ({ body }) => {
    const farm = await http<ApiFarm>('POST', '/farms', { name: String(body.name ?? ''), location: body.region ? String(body.region) : undefined });
    try {
      const created = [];
      for (const b of body.batches ?? []) created.push(await createBatch(farm.id, b, { protocol: false }));
      const codes = [];
      for (const m of body.members ?? []) codes.push(await addMember(farm.id, m));
      // Les tâches se créent une fois l'équipe en place, pour que chaque tâche ait son responsable.
      for (const b of created) await applyProtocol(farm.id, b.id, speciesToApi(b.species));
      return { farmId: farm.id, codes };
    } catch (err) {
      throw new ApiError((err as ApiError).status ?? 500, `La ferme « ${farm.name} » est créée, mais la suite a échoué : ${(err as Error).message}`);
    }
  }],
  ['POST', e.batches(':farmId'), async ({ params, body }) => createBatch(params.farmId, body)],
  ['POST', e.batchClose(':batchId'), async ({ params }) => {
    const farmId = batchFarm.get(params.batchId);
    if (!farmId) throw new ApiError(404, 'Lot introuvable. Rechargez la page.');
    return http('POST', `/farms/${farmId}/batches/${params.batchId}/close`, {});
  }],
  ['POST', e.members(':farmId'), async ({ params, body }) => addMember(params.farmId, body)],
  // Tâches
  ['POST', e.tasks(':farmId'), ({ params, body }) => createTasks(params.farmId, body)],
  ['PATCH', e.task(':taskId'), ({ params, body }) => updateTask(params.taskId, body)],
  ['DELETE', e.task(':taskId'), ({ params }) => removeTask(params.taskId)],
  ['POST', e.taskSubmit(':taskId'), ({ params, body }) => submitTask(params.taskId, body.proof)],
  ['POST', e.taskPostpone(':taskId'), ({ params, body }) => postponeTask(params.taskId, String(body.reason ?? ''), String(body.newTime ?? ''))],
  ['POST', e.taskReview(':taskId'), ({ params, body }) => reviewTask(params.taskId, String(body.decision), String(body.comment ?? ''))],
  // Santé
  ['POST', e.incidents(':farmId'), ({ params, body }) => openIncident(params.farmId, body)],
  ['PATCH', e.incident(':id'), ({ params, body }) => updateIncident(params.id, body)],
  ['POST', e.treatments(':farmId'), ({ params, body }) => addTreatment(params.farmId, body)],
  ['POST', e.batchEvents(':batchId'), ({ params, body }) => {
    const farmId = batchFarm.get(params.batchId);
    if (!farmId) throw new ApiError(404, 'Lot introuvable. Rechargez la page.');
    return addBatchEvent(farmId, params.batchId, batchSpecies.get(params.batchId) ?? 'BROILER', body);
  }],
  // Stock
  ['POST', e.stockItems(':farmId'), ({ params, body }) => createStockItem(params.farmId, body)],
  ['POST', e.purchases(':farmId'), async ({ params, body }) => {
    const item = await purchase(body);
    // L'achat est aussi noté comme dépense si un montant est donné (sans montant, seul le stock bouge).
    const amount = Math.round(Number(body.amount));
    if (amount > 0) await addMoney(params.farmId, { type: 'expense', category: 'Aliment', label: `${Number(body.qty)} ${item.unit} · ${item.name}`, amount, batchId: '' }).catch(() => null);
    return item;
  }],
  // Argent et paie
  ['POST', e.transactions(':farmId'), ({ params, body }) => addMoney(params.farmId, body)],
  ['POST', e.transactionReview(':id'), ({ params, body }) => reviewMoney(params.id, String(body.decision))],
  ['POST', e.payslip(':id'), ({ params, body }) => updatePayslip(params.id, body)],
  ['POST', e.payslips(':farmId'), ({ params, body }) => generatePayslips(params.farmId, String(body.month))],
  // Console Open Numeric
  ['GET', e.platform, () => loadPlatform()],
  ['PATCH', e.platformSubscription(':id'), ({ params, body }) => manageSubscription(params.id, body)],
  ['POST', e.platformPayment(':id'), ({ params, body }) => (body.decision === 'reject' ? rejectPayment(params.id, String(body.reason ?? '')) : verifyPayment(params.id, body))],
  ['PATCH', e.platformPlan(':id'), ({ params, body }) => updatePlan(params.id, body)],
  ['POST', e.platformOwners, ({ body }) => createOwner(body)],
  ['PATCH', e.platformUser(':id'), ({ params, body }) => updateUser(params.id, body)],
  ['POST', e.platformAnnouncements, ({ body }) => announce(body)],
  ['PATCH', e.platformAnnouncement(':id'), ({ params, body }) => resolveAnnouncement(params.id, !!body.active)],
  ['PATCH', '/batches/:id', ({ params, body }) => updateBatch(params.id, body)],
  ['PATCH', e.farmSettings(':farmId'), async ({ params, body }) => {
    const n = (v: unknown, d: number) => (Number.isFinite(Number(v)) ? Number(v) : d);
    await http('PATCH', `/farms/${params.farmId}`, { name: body.name ? String(body.name) : undefined, location: body.region !== undefined ? String(body.region) : undefined,
      lateAfterHours: Math.round(n(body.lateAfterHours, 2)), lowStockDays: Math.max(1, Math.round(n(body.lowStockDays, 3))), mortalityAlertPct: Math.max(0.1, n(body.mortalityAlertPct, 5)), supervisorSeesMargin: !!body.supervisorSeesMargin });
    return { ok: true };
  }],
  ['PATCH', e.member(':id'), ({ params, body }) => updateMember(params.id, body)],
  ['POST', e.memberCode(':id'), ({ params }) => memberCode(params.id)],
  ['POST', e.partnerContact(':id'), ({ params }) => contactPartner(params.id)],
  ['POST', e.platformPartners, ({ body }) => addPartner(body)],
  ['PATCH', e.platformPartner(':id'), ({ params, body }) => updatePartner(params.id, body)],
  ['POST', e.platformGuides, ({ body }) => createGuide(body)],
  ['PATCH', e.platformGuide(':id'), ({ params, body }) => updateGuide(params.id, body)],
  ['PATCH', e.platformGuideVerify(':id'), ({ params, body }) => verifyGuide(params.id, body)],
  ['PATCH', e.platformFarm(':id'), async ({ params, body }) => {
    if (body.status === 'suspended') await http('POST', `/farms/platform/${params.id}/suspend`, { reason: String(body.reason ?? '') });
    else await http('POST', `/farms/platform/${params.id}/resume`);
    return { ok: true };
  }],
  ['POST', e.progress, async ({ body }) => saveProgress('', String(body.guideId), body.score === undefined ? undefined : Number(body.score))],
  // Assistant IA
  ['POST', e.assistant(':farmId'), async ({ params, body }) => askAssistant(params.farmId, (await http<ApiUser>('GET', '/auth/me')).id, String(body.text ?? ''))],
  ['PATCH', e.aiRating(':id'), async ({ params, body }) => rateMessage(params.id, body.rating === 'down' ? 'down' : 'up')],
  ['POST', e.notifications, async () => { await http('POST', '/notifications/read-all', {}); return null; }],
  // Abonnement et paiement (le propriétaire choisit sa formule avant de créer sa ferme)
  ['GET', e.billingPlans, async () => (await http<ApiPlan[]>('GET', '/plans', undefined, { auth: false })).map(planOf)],
  ['GET', e.billingMe, () => http('GET', '/subscriptions/me')],
  ['GET', e.billingQuote, ({ query }) => http('GET', `/payments/quote?planId=${encodeURIComponent(query.get('planId') ?? '')}&months=${Number(query.get('months') ?? 1)}`)],
  ['POST', e.billingDeclare, ({ body }) => http('POST', '/payments/declarations', body)],
  ['POST', e.billingFree, ({ body }) => http('POST', '/payments/free-plan', body)],
];

export async function handleReal(method: string, fullPath: string, body: unknown): Promise<unknown> {
  const [path, qs = ''] = fullPath.split('?');
  for (const [m, pattern, handler] of routes) {
    if (m !== method) continue;
    const params = match(pattern, path);
    if (params) return handler({ params, body: (body ?? {}) as Record<string, any>, query: new URLSearchParams(qs) });
  }
  throw new ApiError(501, 'Cet écran n’est pas encore relié au serveur : il le sera à une prochaine étape.');
}
export type { Farm, Role };
