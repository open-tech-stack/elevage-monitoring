import type { Batch, Database, Membership, Role, User, Task, Notification } from '@/types';
import { ApiError } from '../errors';
import { nowTime, today, uid } from '@/lib/date';

export interface Ctx { db: Database; userId: string | null; params: Record<string, string>; body: any }
export type Handler = (ctx: Ctx) => unknown;
export type Route = [method: 'GET' | 'POST' | 'PATCH' | 'DELETE', pattern: string, handler: Handler];

export function requireUser({ db, userId }: Ctx): User {
  const user = db.users.find((u) => u.id === userId && u.active);
  if (!user) throw new ApiError(401, 'Veuillez vous reconnecter.');
  return user;
}

export function requireMember(ctx: Ctx, farmId: string, roles?: Role[]): { user: User; member: Membership } {
  const user = requireUser(ctx);
  const member = ctx.db.memberships.find((m) => m.userId === user.id && m.farmId === farmId && m.active);
  if (!member) throw new ApiError(403, 'Vous n’avez pas accès à cette ferme.');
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
