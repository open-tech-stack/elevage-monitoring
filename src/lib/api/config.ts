/**
 * Adresse de l'API (passerelle). Vide : le frontend utilise sa fausse API locale, comme avant.
 * Exemple : NEXT_PUBLIC_API_URL=http://localhost:3000/api/v1
 */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? '').replace(/\/+$/, '');
export const realMode = API_URL !== '';
