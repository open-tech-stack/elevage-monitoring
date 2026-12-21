import type { Database, Partner } from '@/types';
import type { Route } from '../core';
import { find, positive, required, requirePlatform } from '../core';
import { ApiError } from '../../errors';
import { endpoints as e } from '../../endpoints';
import { addDays, today, uid } from '@/lib/date';
import { AI_QUOTA } from './assistant';
import { newCode, publicUser } from './auth';

/** Open Numeric administre la plateforme sans lire les finances des fermes. */
function overview(db: Database) {
  const month = today().slice(0, 7);
  return {
    farms: db.farms.map((f) => {
      const subscription = db.subscriptions.find((s) => s.farmId === f.id) ?? null;
      const plan = subscription?.plan ?? 'discovery';
      return {
        id: f.id, name: f.name, region: f.region, species: f.species, subscription,
        owner: db.users.find((u) => u.id === f.ownerId)?.name ?? '—',
        members: db.memberships.filter((m) => m.farmId === f.id && m.active).length,
        activeBatches: db.batches.filter((b) => b.farmId === f.id && b.status === 'active').length,
        aiUsed: db.aiMessages.filter((m) => m.farmId === f.id && m.role === 'user' && m.at.startsWith(month)).length,
        aiQuota: AI_QUOTA[plan],
      };
    }),
    users: db.users.map((u) => ({ ...publicUser(u), roles: [...new Set(db.memberships.filter((m) => m.userId === u.id).map((m) => m.role))] })),
    partners: db.partners,
    templates: db.templates,
    guides: db.guides,
    ratings: db.aiMessages.filter((m) => m.rating).map((m) => ({ id: m.id, text: m.text, rating: m.rating! })),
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

export const platformRoutes: Route[] = [
  ['GET', e.platform, (ctx) => { requirePlatform(ctx); return overview(ctx.db); }],
  ['PATCH', e.platformSubscription(':id'), (ctx) => {
    requirePlatform(ctx);
    const sub = find(ctx.db.subscriptions, ctx.params.id, 'Abonnement');
    const { plan, months, reference } = ctx.body;
    if (!(plan in AI_QUOTA)) throw new ApiError(422, 'Formule inconnue.');
    sub.plan = plan;
    if (plan === 'discovery') { sub.until = null; sub.reference = '—'; return sub; }
    const base = sub.until && sub.until > today() ? sub.until : today();
    sub.until = addDays(base, Math.round(positive(months, 'La durée') * 30));
    sub.reference = required(reference, 'La référence du paiement');
    return sub;
  }],
  ['POST', e.platformPartners, (ctx) => {
    requirePlatform(ctx);
    ctx.db.partners.push({ id: uid('pa'), contacts: 0, ...cleanPartner(ctx.body) });
    return { ok: true };
  }],
  ['PATCH', e.platformPartner(':id'), (ctx) => {
    requirePlatform(ctx);
    const p = find(ctx.db.partners, ctx.params.id, 'Partenaire');
    Object.assign(p, cleanPartner({ ...p, ...ctx.body }));
    return p;
  }],
  ['POST', e.platformTemplate(':code'), (ctx) => {
    requirePlatform(ctx);
    const t = ctx.db.templates.find((x) => x.code === ctx.params.code);
    if (!t) throw new ApiError(404, 'Modèle introuvable.');
    t.validatedBy = required(ctx.body.validatedBy, 'Le nom du validateur');
    t.version += 1;
    return t;
  }],
  ['PATCH', e.platformGuide(':id'), (ctx) => {
    requirePlatform(ctx);
    const g = find(ctx.db.guides, ctx.params.id, 'Guide');
    g.published = !!ctx.body.published;
    return g;
  }],
  ['PATCH', e.platformUser(':id'), (ctx) => {
    const me = requirePlatform(ctx);
    const u = find(ctx.db.users, ctx.params.id, 'Utilisateur');
    if (u.id === me.id) throw new ApiError(409, 'Vous ne pouvez pas modifier votre propre compte.');
    if (ctx.body.resetCode) { u.code = newCode(); return { code: u.code, name: u.name, phone: u.phone }; }
    u.active = !!ctx.body.active;
    return publicUser(u);
  }],
];
