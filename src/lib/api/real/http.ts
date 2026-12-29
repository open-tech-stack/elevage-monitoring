import { API_URL } from '../config';
import { ApiError } from '../errors';
import { getTokens, setTokens } from './tokens';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
interface Options { auth?: boolean }

/** Les erreurs du serveur ont la forme { statusCode, code, message } : on garde le message lisible. */
async function toError(res: Response): Promise<ApiError> {
  let message = 'Une erreur est survenue. Réessayez.';
  try {
    const body = await res.json();
    if (Array.isArray(body.message)) message = body.message.join(' ');
    else if (typeof body.message === 'string') message = body.message;
  } catch { /* corps vide */ }
  return new ApiError(res.status, message);
}

let refreshing: Promise<boolean> | null = null;
/** Un seul renouvellement à la fois, même si plusieurs requêtes échouent en même temps. */
function refresh(): Promise<boolean> {
  refreshing ??= (async () => {
    const t = getTokens();
    if (!t) return false;
    try {
      const res = await fetch(`${API_URL}/auth/refresh`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ refreshToken: t.refreshToken }) });
      if (!res.ok) { setTokens(null); return false; }
      const next = await res.json();
      setTokens({ accessToken: next.accessToken, refreshToken: next.refreshToken });
      return true;
    } catch { return false; }
  })().finally(() => { refreshing = null; });
  return refreshing;
}

/** Requête authentifiée (jeton renouvelé au besoin). `body` peut être du JSON ou un FormData (envoi de fichier). */
export async function authedFetch(method: Method, path: string, body?: unknown, { auth = true }: Options = {}): Promise<Response> {
  const form = typeof FormData !== 'undefined' && body instanceof FormData;
  const send = () => {
    const headers: Record<string, string> = {};
    if (body !== undefined && !form) headers['content-type'] = 'application/json';
    const t = getTokens();
    if (auth && t) headers.authorization = `Bearer ${t.accessToken}`;
    return fetch(`${API_URL}${path}`, { method, headers, body: body === undefined ? undefined : form ? (body as FormData) : JSON.stringify(body) });
  };
  let res: Response;
  try { res = await send(); } catch { throw new ApiError(503, 'Le serveur est injoignable. Vérifiez votre connexion et réessayez.'); }
  if (res.status === 401 && auth && getTokens() && await refresh()) {
    try { res = await send(); } catch { throw new ApiError(503, 'Le serveur est injoignable. Vérifiez votre connexion et réessayez.'); }
  }
  if (!res.ok) throw await toError(res);
  return res;
}

export async function http<T>(method: Method, path: string, body?: unknown, options: Options = {}): Promise<T> {
  const res = await authedFetch(method, path, body, options);
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}
