/** Jetons de connexion : propres à chaque onglet (comme la session), repris à la réouverture. */
export interface Tokens { accessToken: string; refreshToken: string }
const KEY = 'em-tokens';

export function getTokens(): Tokens | null {
  if (typeof window === 'undefined') return null;
  try {
    let raw = sessionStorage.getItem(KEY);
    if (raw === null) { raw = localStorage.getItem(KEY) ?? 'null'; sessionStorage.setItem(KEY, raw); }
    return JSON.parse(raw);
  } catch { return null; }
}
export function setTokens(t: Tokens | null) {
  try {
    if (t) { const v = JSON.stringify(t); sessionStorage.setItem(KEY, v); localStorage.setItem(KEY, v); }
    else { sessionStorage.setItem(KEY, 'null'); localStorage.removeItem(KEY); }
  } catch { /* navigation privée : la connexion ne durera que le temps de la page */ }
}
