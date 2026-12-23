import type { Batch, Farm, SpeciesCode, Database, User } from '@/types';
import type { Route } from '../core';
import { audit, batchFor, find, inScope, notify, managers, positive, required, requireMember, requireUser, planState, planOf, sendMessage } from '../core';
import { ApiError } from '../../errors';
import { endpoints as e } from '../../endpoints';
import { addDays, nowTime, today, uid } from '@/lib/date';
import { generateTasks } from '@/lib/schedule';
import { dayOfCycle, headcount } from '@/lib/calc';
import { applyEvent } from '../effects';
import { cleanPhone, newCode, publicUser } from './auth';

/** Vue de la ferme filtrée selon le rôle : c'est le serveur qui décide de ce qui est visible. */
function snapshot(db: Database, farmId: string, userId: string, role: string) {
  const farm = find(db.farms, farmId, 'Ferme');
  const member = db.memberships.find((m) => m.userId === userId && m.farmId === farmId)!;
  // Les tâches d'hier non faites deviennent « ratées ».
  db.tasks.forEach((t) => { if (t.farmId === farmId && t.date < today() && (t.status === 'todo' || t.status === 'rejected')) t.status = 'missed'; });
  const state = planState(db, farmId);
  const agent = role === 'agent', admin = role === 'admin';
  const seesMargin = admin || (role === 'supervisor' && farm.settings.supervisorSeesMargin);
  const batches = db.batches.filter((b) => b.farmId === farmId && inScope(member, b));
  const ids = new Set(batches.map((b) => b.id));
  const species = new Set(batches.map((b) => b.species));
  const members = db.memberships.filter((m) => m.farmId === farmId);
  return {
    farm,
    role,
    batches: agent ? batches.map((b) => ({ ...b, params: { ...b.params, priceYoung: 0, priceFeed: 0, salePrice: 0 }, summary: undefined })) : batches,
    events: db.events.filter((x) => ids.has(x.batchId)),
    tasks: db.tasks.filter((t) => t.farmId === farmId && (!agent || t.assigneeId === userId || (t.batchId && ids.has(t.batchId)))),
    transactions: agent || !state.plan.features.finance ? [] : db.transactions.filter((t) => t.farmId === farmId && (seesMargin || t.type === 'expense')),
    stock: db.stock.filter((s) => s.farmId === farmId && (!agent || species.has(s.species))).map((s) => (agent ? { ...s, unitCost: 0 } : s)),
    stockMoves: db.stockMoves.filter((m) => m.farmId === farmId),
    treatments: db.treatments.filter((t) => ids.has(t.batchId)),
    incidents: db.incidents.filter((i) => i.farmId === farmId && (!agent || (i.batchId && ids.has(i.batchId)))),
    notifications: db.notifications.filter((n) => n.userId === userId && n.farmId === farmId),
    payslips: db.payslips.filter((p) => p.farmId === farmId && (admin || p.userId === userId) && (state.plan.features.payroll || !admin)),
    members: members.map((m) => ({ ...m, user: publicUser(db.users.find((u) => u.id === m.userId) as User) })),
    templates: db.templates,
    guides: db.guides.filter((g) => g.published && (g.roles as string[]).includes(role)),
    progress: db.progress.filter((p) => (agent ? p.userId === userId : true)),
    partners: (admin || role === 'supervisor') && state.plan.features.partners ? db.partners.filter((p) => p.visible) : [],
    subscription: state.sub ?? null,
    aiMode: db.config.ai.mode, plan: state.plan, locked: state.locked, lockReason: state.lockReason,
    announcements: db.announcements.filter((a) => a.active && (a.audience === 'all' || a.audience === role)),
    aiMessages: db.aiMessages.filter((m) => m.userId === userId && m.farmId === farmId),
    audit: admin ? db.audit.filter((a) => a.farmId === farmId) : [],
    seesMargin,
  };
}
export type FarmSnapshot = ReturnType<typeof snapshot>;

function createBatch(db: Database, farm: Farm, input: any): Batch {
  const template = db.templates.find((t) => t.code === input.species);
  if (!template) throw new ApiError(422, 'Choisissez un type d’élevage.');
  const d = template.defaults;
  const plan = planOf(db, farm.id);
  if (db.batches.filter((b) => b.farmId === farm.id && b.status === 'active').length >= plan.limits.batches)
    throw new ApiError(402, `Limite atteinte : ${plan.limits.batches} lot(s) actif(s) avec la formule ${plan.name}.`);
  const initialCount = Math.round(positive(input.initialCount, 'L’effectif'));
  const prefix = template.code === 'broiler' ? 'C' : 'B';
  const rank = db.batches.filter((b) => b.farmId === farm.id && b.species === template.code).length + 1;
  const batch: Batch = {
    id: uid('b'), farmId: farm.id, species: template.code, code: `${prefix}-${String(rank).padStart(2, '0')}`,
    name: String(input.name || `Nouveau lot ${template.name}`), building: String(input.building || d.building),
    startDate: input.startDate || today(), initialCount, status: 'active',
    params: {
      priceYoung: Number(input.priceYoung ?? d.priceYoung), priceFeed: Number(input.priceFeed ?? d.priceFeed),
      salePrice: Number(input.salePrice ?? d.salePrice), saleDay: Number(input.saleDay ?? template.cycleDays),
    },
  };
  db.batches.push(batch);
  const from = dayOfCycle(batch);
  db.tasks.push(...generateTasks(batch, template, db.memberships, Math.min(-14, from), Math.max(from, 1) + 21));
  if (!farm.species.includes(batch.species)) farm.species.push(batch.species);
  if (!db.stock.some((s) => s.farmId === farm.id && s.species === batch.species)) {
    const fish = batch.species === 'catfish';
    db.stock.push({ id: uid('s'), farmId: farm.id, species: batch.species, name: fish ? 'Aliment poisson' : 'Aliment chair', unit: 'kg', qty: 0, dailyUse: fish ? initialCount * 0.003 : initialCount * 0.09, unitCost: batch.params.priceFeed });
  }
  return batch;
}

function addMember(db: Database, farmId: string, input: any) {
  const name = required(input.name, 'Le nom'), phone = cleanPhone(input.phone);
  if (phone.length < 8) throw new ApiError(422, 'Numéro de téléphone invalide.');
  if (!['supervisor', 'agent'].includes(input.role)) throw new ApiError(422, 'Rôle invalide.');
  const plan = planOf(db, farmId);
  const count = db.memberships.filter((m) => m.farmId === farmId && m.role === input.role && m.active).length;
  const max = input.role === 'agent' ? plan.limits.agents : plan.limits.supervisors;
  if (count >= max) throw new ApiError(402, `Limite atteinte : ${max} ${input.role === 'agent' ? 'agent(s)' : 'superviseur(s)'} avec la formule ${plan.name}.`);
  let user = db.users.find((u) => u.phone === phone);
  let code: string | null = null;
  if (!user) {
    code = newCode();
    user = { id: uid('u'), name, phone, code, language: 'fr', active: true };
    db.users.push(user);
  }
  if (db.memberships.some((m) => m.userId === user!.id && m.farmId === farmId)) throw new ApiError(409, 'Cette personne fait déjà partie de l’équipe.');
  const agent = input.role === 'agent';
  db.memberships.push({ id: uid('m'), userId: user.id, farmId, role: input.role, scopeType: agent ? input.scopeType || 'farm' : 'farm', scopeRefs: agent ? input.scopeRefs ?? [] : [], active: true });
  if (code) sendMessage(db, { to: phone, userId: user.id, kind: 'Accès', text: `Bonjour ${name}. Votre accès Élevage Manager est prêt. Téléphone ${phone}, code ${code}.` });
  if (input.salary) db.payslips.push({ id: uid('p'), farmId, userId: user.id, month: today().slice(0, 7), salary: Number(input.salary), advance: 0, bonus: 0, paid: false });
  return { name, phone, code };
}

export const farmRoutes: Route[] = [
  ['GET', e.snapshot(':farmId'), (ctx) => {
    const { user, member } = requireMember(ctx, ctx.params.farmId);
    return snapshot(ctx.db, ctx.params.farmId, user.id, member.role);
  }],
  ['GET', e.templates, (ctx) => { requireUser(ctx); return ctx.db.templates; }],
  ['POST', e.farms, (ctx) => {
    const user = requireUser(ctx);
    const owns = ctx.db.memberships.some((m) => m.userId === user.id && m.role === 'admin');
    const ownedFarms = ctx.db.memberships.filter((m) => m.userId === user.id && m.role === 'admin' && m.active);
    const maxFarms = Math.max(1, ...ownedFarms.map((m) => planOf(ctx.db, m.farmId).limits.farms));
    if (ownedFarms.length >= maxFarms) throw new ApiError(402, `Limite atteinte : ${maxFarms} ferme(s) avec votre formule. Contactez Open Numeric pour évoluer.`);
    const other = ctx.db.memberships.some((m) => m.userId === user.id);
    if (other && !owns) throw new ApiError(403, 'Seul un propriétaire peut créer une ferme.');
    const b = ctx.body;
    const farm: Farm = {
      id: uid('f'), name: required(b.name, 'Le nom de la ferme'), region: required(b.region, 'La localité'), water: b.water || 'Forage', power: b.power || 'Réseau',
      level: b.level || 'Débutant', species: [], ownerId: user.id,
      settings: { ...ctx.db.config.defaults }, status: 'active',
    };
    ctx.db.farms.push(farm);
    ctx.db.memberships.push({ id: uid('m'), userId: user.id, farmId: farm.id, role: 'admin', scopeType: 'farm', scopeRefs: [], active: true });
    ctx.db.subscriptions.push({ id: uid('su'), farmId: farm.id, plan: 'discovery', status: 'active', until: null, reference: '—', history: [{ at: `${today()} ${nowTime()}`, by: user.id, action: 'Formule Découverte (création de la ferme)' }] });
    const codes = (b.members ?? []).map((m: any) => addMember(ctx.db, farm.id, m));
    for (const input of b.batches ?? []) createBatch(ctx.db, farm, input);
    audit(ctx.db, farm.id, user.id, `Ferme « ${farm.name} » créée`);
    return { farmId: farm.id, codes };
  }],
  ['PATCH', e.farmSettings(':farmId'), (ctx) => {
    const { user } = requireMember(ctx, ctx.params.farmId, ['admin']);
    const farm = find(ctx.db.farms, ctx.params.farmId, 'Ferme');
    const { name, region, ...settings } = ctx.body;
    if (name !== undefined) farm.name = required(name, 'Le nom');
    if (region !== undefined) farm.region = required(region, 'La localité');
    Object.assign(farm.settings, settings);
    audit(ctx.db, farm.id, user.id, 'Paramètres de la ferme modifiés');
    return farm;
  }],
  ['POST', e.batches(':farmId'), (ctx) => {
    const { user } = requireMember(ctx, ctx.params.farmId, ['admin']);
    const batch = createBatch(ctx.db, find(ctx.db.farms, ctx.params.farmId), ctx.body);
    audit(ctx.db, batch.farmId, user.id, `Lot ${batch.code} créé (${batch.initialCount} sujets)`);
    notify(ctx.db, batch.farmId, managers(ctx.db, batch.farmId).filter((x) => x !== user.id), { title: `Nouveau lot ${batch.code}`, body: batch.name, level: 'info', href: `batches/${batch.id}` });
    return batch;
  }],
  /** Modifier des réglages ne recalcule que le futur. */
  ['PATCH', '/batches/:batchId', (ctx) => {
    const { batch, user } = batchFor(ctx, ctx.params.batchId, ['admin']);
    const { params, times } = ctx.body as { params?: Partial<Batch['params']>; times?: Record<string, string> };
    const future = ctx.db.tasks.filter((t) => t.batchId === batch.id && t.date >= today() && t.status === 'todo');
    if (params) {
      Object.assign(batch.params, params);
      if (params.saleDay) for (const t of ctx.db.tasks.filter((x) => x.batchId === batch.id && x.status === 'todo')) {
        if (t.key === 'sale' || t.key === 'harvest') t.date = addDays(batch.startDate, params.saleDay - 1);
        if (t.key === 'buyers') t.date = addDays(batch.startDate, params.saleDay - 6);
      }
    }
    for (const [key, time] of Object.entries(times ?? {})) future.filter((t) => t.key === key).forEach((t) => { t.time = time; });
    audit(ctx.db, batch.farmId, user.id, `Réglages du lot ${batch.code} modifiés`);
    return batch;
  }],
  ['POST', e.batchEvents(':batchId'), (ctx) => {
    const { batch, user, member } = batchFor(ctx, ctx.params.batchId);
    if (member.role === 'agent' && !['death', 'sick', 'weighing', 'feeding', 'water', 'note'].includes(ctx.body.type)) throw new ApiError(403, 'Saisie réservée au responsable.');
    const { type, quantity, note, data } = ctx.body;
    return applyEvent(ctx.db, batch, user, { type, quantity, note, data });
  }],
  ['POST', e.batchClose(':batchId'), (ctx) => {
    const { batch, user } = batchFor(ctx, ctx.params.batchId, ['admin']);
    if (batch.status === 'closed') throw new ApiError(409, 'Lot déjà clôturé.');
    const h = headcount(batch, ctx.db.events);
    const tx = ctx.db.transactions.filter((t) => t.batchId === batch.id);
    const margin = tx.reduce((a, t) => a + (t.type === 'income' ? t.amount : -t.amount), 0);
    const weight = ctx.db.events.filter((x) => x.batchId === batch.id && x.type === 'weighing').at(-1)?.data?.weightG ?? 0;
    const feed = ctx.db.events.filter((x) => x.batchId === batch.id && x.type === 'feeding').reduce((a, x) => a + x.quantity, 0);
    const gain = ((h.present + h.sold) * weight) / 1000;
    batch.status = 'closed';
    batch.summary = { mortalityPct: Math.round(h.mortalityPct * 10) / 10, finalWeightG: weight, fcr: gain ? Math.round((feed / gain) * 100) / 100 : 0, margin };
    ctx.db.tasks = ctx.db.tasks.filter((t) => !(t.batchId === batch.id && t.status === 'todo'));
    audit(ctx.db, batch.farmId, user.id, `Lot ${batch.code} clôturé`);
    return batch;
  }],
  ['POST', e.members(':farmId'), (ctx) => {
    const { user } = requireMember(ctx, ctx.params.farmId, ['admin']);
    const created = addMember(ctx.db, ctx.params.farmId, ctx.body);
    audit(ctx.db, ctx.params.farmId, user.id, `Ajout de ${created.name}`);
    return created;
  }],
  ['PATCH', e.member(':id'), (ctx) => {
    const m = find(ctx.db.memberships, ctx.params.id, 'Membre');
    const { user } = requireMember(ctx, m.farmId, ['admin']);
    if (m.role === 'admin') throw new ApiError(403, 'Le propriétaire ne peut pas être modifié.');
    const { role, scopeType, scopeRefs, active } = ctx.body;
    Object.assign(m, JSON.parse(JSON.stringify({ role, scopeType, scopeRefs, active })));
    // Les tâches à venir suivent le nouveau périmètre.
    for (const t of ctx.db.tasks.filter((x) => x.farmId === m.farmId && x.status === 'todo' && x.date >= today() && x.batchId)) {
      const batch = ctx.db.batches.find((b) => b.id === t.batchId)!;
      if (t.assigneeId === m.userId && (!m.active || !inScope(m, batch))) t.assigneeId = null;
      else if (!t.assigneeId && m.active && m.role === 'agent' && inScope(m, batch)) t.assigneeId = m.userId;
    }
    audit(ctx.db, m.farmId, user.id, `Droits modifiés : ${find(ctx.db.users, m.userId).name}`);
    return m;
  }],
  ['POST', e.memberCode(':id'), (ctx) => {
    const m = find(ctx.db.memberships, ctx.params.id, 'Membre');
    requireMember(ctx, m.farmId, ['admin']);
    if (m.role === 'admin') throw new ApiError(403, 'Action impossible sur le propriétaire.');
    const target = find(ctx.db.users, m.userId);
    target.code = newCode();
    sendMessage(ctx.db, { to: target.phone, userId: target.id, kind: 'Nouveau code', text: `Bonjour ${target.name}. Votre nouveau code Élevage Manager est ${target.code}.` });
    audit(ctx.db, m.farmId, requireUser(ctx).id, `Nouveau code pour ${target.name}`);
    return { name: target.name, phone: target.phone, code: target.code };
  }],
];
