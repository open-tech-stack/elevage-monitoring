import type { Batch, Database, Membership, Role, User, Task, Notification, Plan, FeatureKey, OutboxMessage } from '@/types';
import { ApiError } from '../errors';
import { nowTime, today, uid } from '@/lib/date';

export interface Ctx { db: Database; userId: string | null; params: Record<string, string>; body: any; method: string }
export type Handler = (ctx: Ctx) => unknown;
export type Route = [method: 'GET' | 'POST' | 'PATCH' | 'DELETE', pattern: string, handler: Handler];

export function requireUser({ db, userId }: Ctx): User {
  const user = db.users.find((u) => u.id === userId);
  if (!user) throw new ApiError(401, 'Veuillez vous reconnecter.');
  if (!user.active) throw new ApiError(401, `Compte bloqué${user.blockedReason ? ` : ${user.blockedReason}` : ''}. Contactez Open Numeric.`);
  return user;
}

/** Formule effective d'une ferme et état de verrouillage (suspension, résiliation, échéance dépassée). */
export function planState(db: Database, farmId: string) {
  const farm = db.farms.find((f) => f.id === farmId);
  const sub = db.subscriptions.find((s) => s.farmId === farmId);
  const plan = db.plans.find((p) => p.id === (sub?.plan ?? 'discovery')) ?? db.plans[0];
  let lockReason: string | null = null;
  if (farm?.status === 'suspended') lockReason = 'Cette ferme est suspendue par Open Numeric. Contactez le support.';
  else if (sub?.status === 'suspended') lockReason = 'Abonnement suspendu. Contactez Open Numeric.';
  else if (sub?.status === 'terminated') lockReason = 'Abonnement résilié : consultation seulement.';
  else if (sub?.until && sub.until < today()) lockReason = 'Abonnement expiré : consultation seulement. Contactez Open Numeric pour le prolonger.';
  return { plan, sub, locked: !!lockReason, lockReason };
}

export function requireFeature(db: Database, farmId: string, feature: FeatureKey) {
  const { plan } = planState(db, farmId);
  if (!plan.features[feature]) throw new ApiError(402, `Cette fonction n’est pas incluse dans la formule ${plan.name}.`);
}

export const logActivity = (db: Database, userId: string, farmId: string | null, type: 'login' | 'task' | 'event' | 'ai') =>
  db.activity.push({ id: uid('ac'), at: stamp(), userId, farmId, type });

export const platformAudit = (db: Database, by: string, action: string, target: string) =>
  db.platformAudit.unshift({ id: uid('pa'), at: stamp(), by, action, target });

/** Envoi de message : simulé par défaut (le texte ne garde jamais un code en clair). */
export function sendMessage(db: Database, m: { to: string; userId?: string; text: string; kind: string; channel?: OutboxMessage['channel'] }) {
  const { sms } = db.config;
  if (!sms.enabled) return;
  db.outbox.unshift({ id: uid('sm'), at: stamp(), channel: m.channel ?? 'sms', to: m.to, userId: m.userId, text: m.text.replace(/\b\d{6}\b/g, '••••••'), kind: m.kind, status: sms.mode === 'live' ? 'queued' : 'simulated' });
  if (db.outbox.length > 300) db.outbox.length = 300;
}
export const planOf = (db: Database, farmId: string): Plan => planState(db, farmId).plan;

export function requireMember(ctx: Ctx, farmId: string, roles?: Role[]): { user: User; member: Membership } {
  const user = requireUser(ctx);
  const member = ctx.db.memberships.find((m) => m.userId === user.id && m.farmId === farmId && m.active);
  if (!member) throw new ApiError(403, 'Vous n’avez pas accès à cette ferme.');
  if (ctx.method !== 'GET') {
    const state = planState(ctx.db, farmId);
    if (state.locked) throw new ApiError(402, state.lockReason!);
  }
  if (roles && !roles.includes(member.role)) throw new ApiError(403, 'Action non autorisée pour votre rôle.');
  return { user, member };
}

export function requirePlatform(ctx: Ctx): User {
  const user = requireUser(ctx);
  if (!user.isPlatform) throw new ApiError(403, 'Réservé à Open Numeric.');
  return user;
}

export function inScope(member: Membership, batch: Batch) {
  if (member.role !== 'agent' || member.scopeType === 'farm') return true;
  return member.scopeType === 'species' ? member.scopeRefs.includes(batch.species) : member.scopeRefs.includes(batch.id);
}

export function find<T extends { id: string }>(list: T[], id: string, label = 'Élément'): T {
  const item = list.find((x) => x.id === id);
  if (!item) throw new ApiError(404, `${label} introuvable.`);
  return item;
}

export function batchFor(ctx: Ctx, batchId: string, roles?: Role[]) {
  const batch = find(ctx.db.batches, batchId, 'Lot');
  const { user, member } = requireMember(ctx, batch.farmId, roles);
  if (!inScope(member, batch)) throw new ApiError(403, 'Ce lot n’est pas dans votre périmètre.');
  return { batch, user, member };
}

export const stamp = () => `${today()} ${nowTime()}`;

export function notify(db: Database, farmId: string, userIds: (string | null)[], n: Pick<Notification, 'title' | 'body' | 'level' | 'href'>) {
  for (const userId of new Set(userIds)) {
    if (userId) db.notifications.unshift({ id: uid('n'), userId, farmId, at: nowTime(), read: false, ...n });
  }
}

export const managers = (db: Database, farmId: string) =>
  db.memberships.filter((m) => m.farmId === farmId && m.active && m.role !== 'agent').map((m) => m.userId);

export const audit = (db: Database, farmId: string, by: string, action: string) =>
  db.audit.unshift({ id: uid('au'), farmId, by, at: stamp(), action });

export const logTask = (task: Task, by: string, action: string) => task.history.push({ at: stamp(), by, action });

export function required(value: unknown, label: string): string {
  const text = String(value ?? '').trim();
  if (!text) throw new ApiError(422, `${label} est obligatoire.`);
  return text;
}

export function positive(value: unknown, label: string): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new ApiError(422, `${label} doit être un nombre positif.`);
  return n;
}
