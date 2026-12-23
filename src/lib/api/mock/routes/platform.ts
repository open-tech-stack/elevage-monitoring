import type { Database, Guide, Partner, Plan, PlanId } from '@/types';
import type { Route } from '../core';
import { find, planState, platformAudit, positive, required, requirePlatform, sendMessage, stamp, notify } from '../core';
import { ApiError } from '../../errors';
import { endpoints as e } from '../../endpoints';
import { addDays, nowTime, today, uid } from '@/lib/date';
import { newCode, publicUser, maskCode, cleanPhone } from './auth';
import { stockDays } from '@/lib/calc';

/** Open Numeric administre la plateforme sans lire les finances des fermes. */
function overview(db: Database) {
  const month = today().slice(0, 7);
  const week = addDays(today(), -7);
  return {
    farms: db.farms.map((f) => {
      const { sub, plan, locked } = planState(db, f.id);
      const tasks = db.tasks.filter((t) => t.farmId === f.id && t.date >= week && t.date < today());
      const act = db.activity.filter((a) => a.farmId === f.id).sort((a, b) => b.at.localeCompare(a.at))[0];
      return {
        id: f.id, name: f.name, region: f.region, species: f.species, status: f.status ?? 'active', subscription: sub ?? null, plan, locked,
        owner: db.users.find((u) => u.id === f.ownerId)?.name ?? '—',
        members: db.memberships.filter((m) => m.farmId === f.id && m.active).map((m) => ({ name: db.users.find((u) => u.id === m.userId)?.name ?? '—', role: m.role })),
        batches: db.batches.filter((b) => b.farmId === f.id).map((b) => ({ code: b.code, species: b.species, status: b.status })),
        tasksTotal: tasks.length, tasksDone: tasks.filter((t) => t.status === 'done').length,
        lowStock: db.stock.filter((s) => s.farmId === f.id && stockDays(s) < f.settings.lowStockDays).length,
        openIncidents: db.incidents.filter((i) => i.farmId === f.id && i.status !== 'closed').length,
        lastActivity: act?.at ?? null,
        aiUsed: db.aiMessages.filter((m) => m.farmId === f.id && m.role === 'user' && m.at.startsWith(month)).length,
        aiQuota: plan.limits.aiQuota,
      };
    }),
    users: db.users.map((u) => ({ ...publicUser(u), roles: [...new Set(db.memberships.filter((m) => m.userId === u.id).map((m) => m.role))] })),
    partners: db.partners, templates: db.templates, guides: db.guides, plans: db.plans, config: db.config, automations: db.automations,
    announcements: db.announcements, outbox: db.outbox.slice(0, 80), audit: db.platformAudit.slice(0, 80),
    ratings: db.aiMessages.filter((m) => m.rating).map((m) => ({ id: m.id, text: m.text, rating: m.rating! })),
    logins: Array.from({ length: 14 }, (_, i) => { const d = addDays(today(), i - 13); return { jour: d, connexions: db.activity.filter((a) => a.type === 'login' && a.at.startsWith(d)).length, actions: db.activity.filter((a) => a.type !== 'login' && a.at.startsWith(d)).length }; }),
  };
}
export type PlatformSnapshot = ReturnType<typeof overview>;

function cleanPartner(b: any): Omit<Partner, 'id' | 'contacts'> {
  return {
    kind: b.kind === 'buyer' ? 'buyer' : 'vendor', name: required(b.name, 'Le nom'), phone: required(b.phone, 'Le téléphone'), region: b.region ?? '',
    species: b.species?.length ? b.species : ['broiler', 'catfish'], description: b.description ?? '', model: b.model === 'commission' ? 'commission' : 'ad',
    fee: Number(b.fee) || 0, visible: !!b.visible, paid: !!b.paid,
  };
}

function cleanGuide(b: any, prev?: Guide): Guide {
  return {
    id: prev?.id ?? uid('g'), species: b.species ?? 'all', title: required(b.title, 'Le titre'), category: b.category || 'Général', minutes: Math.max(1, Number(b.minutes) || 5),
    level: b.level || 'Débutant', summary: required(b.summary, 'Le résumé'), roles: ['admin', 'supervisor', 'agent', 'platform'], published: prev?.published ?? false,
    sections: (b.sections ?? []).filter((s: any) => s.title?.trim()).map((s: any) => ({ title: s.title.trim(), body: s.body ?? '', steps: s.steps?.length ? s.steps : undefined })),
    quiz: b.quiz ?? prev?.quiz ?? [], simulation: b.simulation ?? prev?.simulation,
    sources: (b.sources ?? []).filter((s: any) => s.label?.trim()), attachments: b.attachments ?? prev?.attachments ?? [],
    verification: prev?.verification ?? { status: 'unverified', kind: null }, updatedAt: today(),
  };
}

function runAutomation(db: Database, id: string): string {
  const a = find(db.automations, id, 'Automatisation');
  let count = 0;
  const owners = (farmId: string) => db.memberships.filter((m) => m.farmId === farmId && m.role === 'admin' && m.active).map((m) => m.userId);
  for (const farm of db.farms) {
    const state = planState(db, farm.id);
    if (state.locked) continue;
    if (id === 'au1') {
      const late = db.tasks.filter((t) => t.farmId === farm.id && t.status === 'todo' && t.assigneeId && t.date === today() && t.time < nowTime());
      for (const t of late) { notify(db, farm.id, [t.assigneeId], { title: 'Tâche en retard', body: `${t.title} · prévue à ${t.time}`, level: 'warning', href: `tasks/${t.id}` }); count++; }
    } else if (id === 'au2') {
      for (const s of db.stock.filter((x) => x.farmId === farm.id && stockDays(x) < farm.settings.lowStockDays)) { notify(db, farm.id, owners(farm.id), { title: `Stock bas : ${s.name}`, body: `${stockDays(s)} jour(s) restants.`, level: 'warning', href: 'stock' }); count++; }
    } else if (id === 'au3' && state.sub?.until && state.sub.until <= addDays(today(), 15)) {
      notify(db, farm.id, owners(farm.id), { title: 'Abonnement bientôt expiré', body: `Échéance le ${state.sub.until}.`, level: 'warning', href: 'settings' });
      for (const uid_ of owners(farm.id)) { const u = db.users.find((x) => x.id === uid_)!; sendMessage(db, { to: u.phone, userId: u.id, kind: 'Abonnement', text: `Votre abonnement ${farm.name} expire le ${state.sub.until}. Contactez Open Numeric pour le prolonger.` }); }
      count++;
    } else if (id === 'au4') {
      for (const m of db.memberships.filter((x) => x.farmId === farm.id && x.role === 'agent' && x.active)) {
        const u = db.users.find((x) => x.id === m.userId)!;
        if (!u.lastLoginAt || u.lastLoginAt.slice(0, 10) < addDays(today(), -3)) { notify(db, farm.id, owners(farm.id), { title: `${u.name} est inactif`, body: 'Aucune connexion depuis 3 jours.', level: 'info', href: 'team' }); count++; }
      }
    }
  }
  a.lastRun = stamp(); a.lastResult = `${count} notification(s) envoyée(s)`;
  return a.lastResult;
}

export const platformRoutes: Route[] = [
  ['GET', e.platform, (ctx) => { requirePlatform(ctx); return overview(ctx.db); }],

  // Abonnements : activer, prolonger, changer de formule, suspendre, reprendre, résilier
  ['PATCH', e.platformSubscription(':id'), (ctx) => {
    const me = requirePlatform(ctx);
    const sub = find(ctx.db.subscriptions, ctx.params.id, 'Abonnement');
    const farm = find(ctx.db.farms, sub.farmId, 'Ferme');
    const { action, plan, months, reference } = ctx.body as { action: string; plan?: PlanId; months?: number; reference?: string };
    const log = (text: string) => { sub.history.unshift({ at: stamp(), by: me.id, action: text }); platformAudit(ctx.db, me.id, text, farm.name); };
    const notifyOwner = (title: string, body: string) => { notify(ctx.db, farm.id, [farm.ownerId], { title, body, level: 'info', href: 'settings' }); const o = ctx.db.users.find((u) => u.id === farm.ownerId)!; sendMessage(ctx.db, { to: o.phone, userId: o.id, kind: 'Abonnement', text: `${title}. ${body}` }); };
    const extend = () => { const base = sub.until && sub.until > today() ? sub.until : today(); sub.until = addDays(base, Math.round(positive(months, 'La durée') * 30)); };
    if (action === 'activate' || action === 'change') {
      const target = ctx.db.plans.find((p) => p.id === plan); if (!target) throw new ApiError(422, 'Formule inconnue.');
      sub.plan = target.id; sub.status = 'active';
      if (target.id === 'discovery') { sub.until = null; sub.reference = '—'; }
      else { extend(); sub.reference = required(reference, 'La référence du paiement'); }
      log(`Formule ${target.name} ${action === 'change' ? 'modifiée' : 'activée'}${sub.until ? ` jusqu’au ${sub.until}` : ''}`);
      notifyOwner(`Formule ${target.name} activée`, sub.until ? `Valable jusqu’au ${sub.until}.` : 'Formule gratuite.');
    } else if (action === 'extend') {
      if (sub.plan === 'discovery') throw new ApiError(409, 'La formule Découverte n’a pas d’échéance.');
      extend(); sub.status = 'active'; sub.reference = required(reference, 'La référence du paiement'); log(`Prolongé jusqu’au ${sub.until}`); notifyOwner('Abonnement prolongé', `Nouvelle échéance : ${sub.until}.`);
    } else if (action === 'suspend') { sub.status = 'suspended'; log('Abonnement suspendu'); notifyOwner('Abonnement suspendu', 'Contactez Open Numeric.'); }
    else if (action === 'resume') { sub.status = 'active'; log('Abonnement repris'); notifyOwner('Abonnement repris', 'Votre accès est rétabli.'); }
    else if (action === 'terminate') { sub.status = 'terminated'; log('Abonnement résilié'); notifyOwner('Abonnement résilié', 'Vos données restent consultables.'); }
    else throw new ApiError(422, 'Action inconnue.');
    return sub;
  }],
  ['PATCH', e.platformPlan(':id'), (ctx) => {
    const me = requirePlatform(ctx);
    const plan = find(ctx.db.plans as (Plan & { id: string })[], ctx.params.id, 'Formule');
    const { priceMonthly, limits, features } = ctx.body;
    if (priceMonthly !== undefined) plan.priceMonthly = Math.max(0, Number(priceMonthly));
    if (limits) for (const k of Object.keys(plan.limits) as (keyof Plan['limits'])[]) if (limits[k] !== undefined) plan.limits[k] = Math.max(0, Math.round(Number(limits[k])));
    if (features) Object.assign(plan.features, features);
    platformAudit(ctx.db, me.id, 'Formule modifiée', plan.name);
    return plan;
  }],

  // Comptes
  ['POST', e.platformOwners, (ctx) => {
    const me = requirePlatform(ctx);
    const name = required(ctx.body.name, 'Le nom'), phone = cleanPhone(ctx.body.phone);
    if (phone.length < 8) throw new ApiError(422, 'Numéro de téléphone invalide.');
    if (ctx.db.users.some((u) => u.phone === phone)) throw new ApiError(409, 'Ce numéro a déjà un compte.');
    const code = newCode();
    const user = { id: uid('u'), name, phone, code, language: 'fr', active: true, createdBy: me.id };
    ctx.db.users.push(user);
    sendMessage(ctx.db, { to: phone, userId: user.id, kind: 'Accès', text: `Bonjour ${name}. Votre compte propriétaire Élevage Manager est créé. Téléphone ${phone}, code ${code}.` });
    platformAudit(ctx.db, me.id, 'Compte propriétaire créé', name);
    return { name, phone, code };
  }],
  ['PATCH', e.platformUser(':id'), (ctx) => {
    const me = requirePlatform(ctx);
    const u = find(ctx.db.users, ctx.params.id, 'Utilisateur');
    if (u.id === me.id) throw new ApiError(409, 'Vous ne pouvez pas modifier votre propre compte.');
    if (ctx.body.resetCode) {
      u.code = newCode();
      sendMessage(ctx.db, { to: u.phone, userId: u.id, kind: 'Nouveau code', text: `Bonjour ${u.name}. Votre nouveau code Élevage Manager est ${u.code}.` });
      platformAudit(ctx.db, me.id, 'Code réinitialisé', u.name);
      return { code: u.code, name: u.name, phone: u.phone };
    }
    if (ctx.body.suspicious !== undefined) { u.suspicious = !!ctx.body.suspicious; platformAudit(ctx.db, me.id, u.suspicious ? 'Compte marqué suspect' : 'Marque suspect retirée', u.name); }
    if (ctx.body.active !== undefined) {
      u.active = !!ctx.body.active;
      if (!u.active) { u.blockedReason = required(ctx.body.reason, 'Le motif du blocage'); }
      else { u.blockedReason = undefined; u.suspicious = false; }
      platformAudit(ctx.db, me.id, u.active ? 'Compte réactivé' : `Compte bloqué : ${u.blockedReason}`, u.name);
    }
    return publicUser(u);
  }],
  ['PATCH', e.platformFarm(':id'), (ctx) => {
    const me = requirePlatform(ctx);
    const f = find(ctx.db.farms, ctx.params.id, 'Ferme');
    f.status = ctx.body.status === 'suspended' ? 'suspended' : 'active';
    platformAudit(ctx.db, me.id, f.status === 'suspended' ? `Ferme suspendue : ${ctx.body.reason ?? 'sans motif'}` : 'Ferme réactivée', f.name);
    notify(ctx.db, f.id, [f.ownerId], { title: f.status === 'suspended' ? 'Ferme suspendue' : 'Ferme réactivée', body: f.status === 'suspended' ? String(ctx.body.reason ?? 'Contactez Open Numeric.') : 'Votre accès est rétabli.', level: 'warning' });
    return f;
  }],

  // Partenaires, modèles
  ['POST', e.platformPartners, (ctx) => { requirePlatform(ctx); ctx.db.partners.push({ id: uid('pa'), contacts: 0, ...cleanPartner(ctx.body) }); return { ok: true }; }],
  ['PATCH', e.platformPartner(':id'), (ctx) => { requirePlatform(ctx); const p = find(ctx.db.partners, ctx.params.id, 'Partenaire'); Object.assign(p, cleanPartner({ ...p, ...ctx.body })); return p; }],
  ['POST', e.platformTemplate(':code'), (ctx) => {
    const me = requirePlatform(ctx);
    const t = ctx.db.templates.find((x) => x.code === ctx.params.code);
    if (!t) throw new ApiError(404, 'Modèle introuvable.');
    t.validatedBy = required(ctx.body.validatedBy, 'Le nom du validateur'); t.version += 1;
    platformAudit(ctx.db, me.id, `Modèle validé (v${t.version})`, t.name);
    return t;
  }],

  // Guides : création, édition, publication, vérification, pièces jointes
  ['POST', e.platformGuides, (ctx) => { const me = requirePlatform(ctx); const g = cleanGuide(ctx.body); ctx.db.guides.push(g); platformAudit(ctx.db, me.id, 'Guide créé', g.title); return g; }],
  ['PATCH', e.platformGuide(':id'), (ctx) => {
    const me = requirePlatform(ctx);
    const g = find(ctx.db.guides, ctx.params.id, 'Guide');
    if (ctx.body.published !== undefined && Object.keys(ctx.body).length === 1) { g.published = !!ctx.body.published; platformAudit(ctx.db, me.id, g.published ? 'Guide publié' : 'Guide retiré', g.title); return g; }
    const next = cleanGuide(ctx.body, g);
    Object.assign(g, next);
    platformAudit(ctx.db, me.id, 'Guide modifié', g.title);
    return g;
  }],
  ['PATCH', e.platformGuideVerify(':id'), (ctx) => {
    const me = requirePlatform(ctx);
    const g = find(ctx.db.guides, ctx.params.id, 'Guide');
    const { status, kind, name, contact, justification } = ctx.body;
    if (!['verified', 'pending', 'to_check', 'unverified'].includes(status)) throw new ApiError(422, 'Statut inconnu.');
    if (status === 'verified') {
      if (kind === 'veterinarian') { required(name, 'Le nom et prénom du vétérinaire'); required(contact, 'Le contact du vétérinaire'); }
      else if (kind === 'open-numeric') required(justification, 'Le justificatif (norme, loi, standard international)');
      else throw new ApiError(422, 'Indiquez qui a vérifié le guide.');
    }
    g.verification = status === 'verified' ? { status, kind, name: name?.trim(), contact: contact?.trim(), justification: justification?.trim(), date: today() } : { status, kind: null };
    platformAudit(ctx.db, me.id, `Vérification : ${status}`, g.title);
    return g;
  }],

  // Configuration : IA, messages, valeurs par défaut, état des services
  ['PATCH', e.platformConfig, (ctx) => {
    const me = requirePlatform(ctx);
    const { ai, sms, defaults, status } = ctx.body;
    if (ai) { if (ai.mode === 'live' && !String(ai.endpoint ?? ctx.db.config.ai.endpoint).startsWith('http')) throw new ApiError(422, 'Point d’accès invalide.'); Object.assign(ctx.db.config.ai, ai); }
    if (sms) Object.assign(ctx.db.config.sms, sms);
    if (defaults) Object.assign(ctx.db.config.defaults, defaults);
    if (status) ctx.db.config.status = status;
    platformAudit(ctx.db, me.id, 'Configuration modifiée', Object.keys(ctx.body).join(', '));
    return ctx.db.config;
  }],

  // Automatisations
  ['PATCH', e.platformAutomation(':id'), (ctx) => { const me = requirePlatform(ctx); const a = find(ctx.db.automations, ctx.params.id, 'Automatisation'); a.enabled = !!ctx.body.enabled; platformAudit(ctx.db, me.id, a.enabled ? 'Automatisation activée' : 'Automatisation désactivée', a.name); return a; }],
  ['POST', e.platformAutomationRun(':id'), (ctx) => { const me = requirePlatform(ctx); const r = runAutomation(ctx.db, ctx.params.id); platformAudit(ctx.db, me.id, 'Automatisation exécutée', r); return { result: r }; }],

  // Annonces : maintenance, incident, panne, incendie…
  ['POST', e.platformAnnouncements, (ctx) => {
    const me = requirePlatform(ctx);
    const a = { id: uid('an'), title: required(ctx.body.title, 'Le titre'), body: required(ctx.body.body, 'Le message'), level: ctx.body.level ?? 'info', kind: ctx.body.kind ?? 'info', audience: ctx.body.audience ?? 'all', active: true, at: stamp(), by: me.id };
    ctx.db.announcements.unshift(a);
    const targets = ctx.db.memberships.filter((m) => m.active && (a.audience === 'all' || m.role === a.audience));
    for (const m of targets) notify(ctx.db, m.farmId, [m.userId], { title: a.title, body: a.body, level: a.level === 'critical' ? 'urgent' : a.level === 'warning' ? 'warning' : 'info' });
    if (ctx.body.sms) for (const uId of new Set(targets.map((m) => m.userId))) { const u = ctx.db.users.find((x) => x.id === uId)!; sendMessage(ctx.db, { to: u.phone, userId: u.id, kind: 'Annonce', text: `${a.title} : ${a.body}` }); }
    platformAudit(ctx.db, me.id, `Annonce ${a.kind} publiée`, a.title);
    return a;
  }],
  ['PATCH', e.platformAnnouncement(':id'), (ctx) => {
    const me = requirePlatform(ctx);
    const a = find(ctx.db.announcements, ctx.params.id, 'Annonce');
    a.active = !!ctx.body.active; a.resolvedAt = a.active ? undefined : stamp();
    platformAudit(ctx.db, me.id, a.active ? 'Annonce rouverte' : 'Annonce résolue', a.title);
    return a;
  }],
];
export { maskCode };
