import { ApiError } from '../errors';
import { match } from '../match';
import { readDb, writeDb } from './db';
import type { Route } from './core';
import { authRoutes } from './routes/auth';
import { farmRoutes } from './routes/farm';
import { taskRoutes } from './routes/tasks';
import { operationRoutes } from './routes/operations';
import { assistantRoutes } from './routes/assistant';
import { platformRoutes } from './routes/platform';

const routes: Route[] = [...authRoutes, ...farmRoutes, ...taskRoutes, ...operationRoutes, ...assistantRoutes, ...platformRoutes];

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
