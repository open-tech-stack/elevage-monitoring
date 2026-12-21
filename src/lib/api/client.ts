import { ApiError } from './errors';
import { handle } from './mock/router';
import { getSession } from '@/lib/session';

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

/**
 * Seul point de contact avec le « réseau ». Pour brancher le backend NestJS,
 * remplacez le corps de cette fonction par un fetch(`${NEXT_PUBLIC_API_URL}${path}`).
 */
export async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
  await new Promise((r) => setTimeout(r, method === 'GET' ? 80 : 180 + Math.random() * 150));
  try {
    return handle(method, path, body, getSession()?.userId ?? null) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error(error);
    throw new ApiError(500, 'Une erreur est survenue. Réessayez.');
  }
}
