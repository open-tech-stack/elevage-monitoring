import type { Database } from '@/types';
import { buildSeed } from '@/lib/seed';

/** « Base de données » locale : localStorage, partagée entre tous les onglets. */
const KEY = 'em-db-v1';
export const DB_EVENT = 'em-db-changed';
let channel: BroadcastChannel | null = null;

export function readDb(): Database {
  const raw = localStorage.getItem(KEY);
  if (raw) {
    try {
      const db = JSON.parse(raw) as Database;
      // Données d'une version précédente (sans formules, configuration, journaux…) : on repart d'un jeu de démonstration neuf.
      const current = ['plans', 'config', 'automations', 'announcements', 'outbox', 'activity', 'platformAudit'].every((k) => k in db);
      if (current) return db;
    } catch { /* données illisibles */ }
    localStorage.removeItem(KEY);
  }
  const db = buildSeed();
  localStorage.setItem(KEY, JSON.stringify(db));
  return db;
}

export function writeDb(db: Database) {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    // Espace plein : on retire les photos les plus anciennes plutôt que de perdre la saisie.
    db.tasks.forEach((t) => { if (t.proof?.photo && t.status === 'done') delete t.proof.photo; });
    localStorage.setItem(KEY, JSON.stringify(db));
  }
  announce();
}

function announce() {
  window.dispatchEvent(new Event(DB_EVENT));
  getChannel()?.postMessage('changed');
}

function getChannel() {
  if (typeof BroadcastChannel === 'undefined') return null;
  channel ??= new BroadcastChannel('em-db');
  return channel;
}

/** S'abonner aux changements (même onglet et autres onglets). */
export function subscribeDb(listener: () => void) {
  const c = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('em-db');
  c?.addEventListener('message', listener);
  window.addEventListener(DB_EVENT, listener);
  return () => { c?.close(); window.removeEventListener(DB_EVENT, listener); };
}

export function resetDb() {
  localStorage.removeItem(KEY);
  readDb();
  announce();
}
