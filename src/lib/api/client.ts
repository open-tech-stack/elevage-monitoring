import { ApiError } from './errors';
import { handle } from './mock/router';
import { realMode } from './config';
import { emitChange } from './changes';
import { handleReal } from './real/routes';
import { getSession } from '@/lib/session';

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

/**
 * Seul point de contact avec le « réseau ».
 * - NEXT_PUBLIC_API_URL défini : appels au vrai serveur (écrans déjà reliés ; les autres répondent « pas encore relié »).
 * - Sinon : fausse API locale, comme avant.
 */
export async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
  if (realMode) {
    try {
      const result = (await handleReal(method, path, body)) as T;
      if (method !== 'GET') emitChange();
      return result;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      console.error(error);
      throw new ApiError(500, 'Une erreur est survenue. Réessayez.');
    }
  }
  await new Promise((r) => setTimeout(r, method === 'GET' ? 80 : 180 + Math.random() * 150));
  try {
    return handle(method, path, body, getSession()?.userId ?? null) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error(error);
    throw new ApiError(500, 'Une erreur est survenue. Réessayez.');
  }
}
