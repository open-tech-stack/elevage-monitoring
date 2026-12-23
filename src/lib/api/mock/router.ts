import { ApiError } from '../errors';
import { readDb, writeDb } from './db';
import type { Route } from './core';
import { authRoutes } from './routes/auth';
import { farmRoutes } from './routes/farm';
import { taskRoutes } from './routes/tasks';
import { operationRoutes } from './routes/operations';
import { assistantRoutes } from './routes/assistant';
import { platformRoutes } from './routes/platform';

const routes: Route[] = [...authRoutes, ...farmRoutes, ...taskRoutes, ...operationRoutes, ...assistantRoutes, ...platformRoutes];

function match(pattern: string, path: string) {
  const a = pattern.split('/'), b = path.split('/');
  if (a.length !== b.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(':')) params[a[i].slice(1)] = decodeURIComponent(b[i]);
    else if (a[i] !== b[i]) return null;
  }
  return params;
}

/** Faux serveur : même contrat que la future API. Une erreur n'enregistre rien (transaction). */
export function handle(method: string, path: string, body: unknown, userId: string | null): unknown {
  for (const [m, pattern, handler] of routes) {
    if (m !== method) continue;
    const params = match(pattern, path);
    if (!params) continue;
    const db = readDb();
    const before = JSON.stringify(db);
    const result = handler({ db, userId, params, body: body ?? {}, method });
    if (JSON.stringify(db) !== before) writeDb(db);
    return result === undefined ? null : JSON.parse(JSON.stringify(result));
  }
  throw new ApiError(404, `Route inconnue : ${method} ${path}`);
}
