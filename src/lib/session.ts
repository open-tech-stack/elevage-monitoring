/** Session propre à chaque onglet : on peut ouvrir admin, superviseur et agent côte à côte. */
export interface Session { userId: string; farmId: string | null }
const KEY = 'em-session';

export function getSession(): Session | null {
  if (typeof window === 'undefined') return null;
  try {
    let raw = sessionStorage.getItem(KEY);
    if (raw === null) {
      // Nouvel onglet : on reprend la dernière session, puis l'onglet la garde pour lui.
      raw = localStorage.getItem(KEY) ?? 'null';
      sessionStorage.setItem(KEY, raw);
    }
    return JSON.parse(raw);
  } catch { return null; }
}
export function setSession(session: Session | null) {
  if (session) {
    const value = JSON.stringify(session);
    sessionStorage.setItem(KEY, value);
    localStorage.setItem(KEY, value); // dernière session, reprise à la réouverture du navigateur
  } else {
    // Déconnexion de cet onglet seulement, sans toucher aux autres.
    sessionStorage.setItem(KEY, 'null');
    localStorage.removeItem(KEY);
  }
}
