import type { Route } from '../core';
import { requireUser, required, logActivity, stamp } from '../core';
import { ApiError } from '../../errors';
import { endpoints as e } from '../../endpoints';
import { uid } from '@/lib/date';
import type { User } from '@/types';

const LOCK_KEY = 'em-login-attempts';
const attempts = (): Record<string, { n: number; until: number }> => JSON.parse(localStorage.getItem(LOCK_KEY) ?? '{}');

export const publicUser = ({ code: _code, ...u }: User) => u;
export const maskCode = (text: string) => text.replace(/\b\d{6}\b/g, '••••••');
export const newCode = () => String(Math.floor(100000 + Math.random() * 900000));
export const cleanPhone = (p: unknown) => String(p ?? '').replace(/\D/g, '');

export const authRoutes: Route[] = [
  ['POST', e.login, ({ db, body }) => {
    const phone = cleanPhone(body.phone);
    const all = attempts();
    const state = all[phone] ?? { n: 0, until: 0 };
    if (state.until > Date.now()) throw new ApiError(429, `Compte verrouillé. Réessayez dans ${Math.ceil((state.until - Date.now()) / 60000)} min.`);
    const user = db.users.find((u) => u.phone === phone);
    if (!user || user.code !== String(body.code ?? '')) {
      state.n += 1;
      if (state.n >= 5) { state.until = Date.now() + 15 * 60000; state.n = 0; if (user) user.suspicious = true; }
      localStorage.setItem(LOCK_KEY, JSON.stringify({ ...all, [phone]: state }));
      throw new ApiError(401, state.until ? '5 essais erronés : compte verrouillé 15 minutes.' : `Numéro ou code incorrect. Essais restants : ${5 - state.n}.`);
    }
    if (!user.active) throw new ApiError(403, `Compte bloqué${user.blockedReason ? ` : ${user.blockedReason}` : ''}. Contactez Open Numeric.`);
    user.lastLoginAt = stamp();
    logActivity(db, user.id, null, 'login');
    delete all[phone];
    localStorage.setItem(LOCK_KEY, JSON.stringify(all));
    return { userId: user.id };
  }],
  ['POST', e.register, ({ db, body }) => {
    const name = required(body.name, 'Le nom'), phone = cleanPhone(body.phone), code = String(body.code ?? '');
    if (phone.length < 8) throw new ApiError(422, 'Numéro de téléphone invalide.');
    if (!/^\d{6}$/.test(code)) throw new ApiError(422, 'Le code doit contenir 6 chiffres.');
    if (db.users.some((u) => u.phone === phone)) throw new ApiError(409, 'Ce numéro a déjà un compte.');
    const user: User = { id: uid('u'), name, phone, code, language: 'fr', active: true };
    db.users.push(user);
    return { userId: user.id };
  }],
  ['GET', e.me, (ctx) => {
    const user = requireUser(ctx);
    const memberships = ctx.db.memberships.filter((m) => m.userId === user.id && m.active);
    return { user: publicUser(user), memberships, farms: ctx.db.farms.filter((f) => memberships.some((m) => m.farmId === f.id)) };
  }],
];
