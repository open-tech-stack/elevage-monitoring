import type { AiMessage } from '@/types';
import { http } from './http';

/** Historique personnel conservé par le serveur (visible par son seul auteur, 90 jours / 200 échanges au plus). */
interface Exchange { id: string; farmId: string | null; question: string; answer: string; filtered: boolean; rating: number | null; createdAt: string }
interface Chat { id: string; answer: string; filtered: boolean }

const stamp = (iso: string) => iso.replace('T', ' ').slice(0, 16);
const sourcesOf = (filtered: boolean) => [filtered ? 'Règle de sécurité' : 'Modèle IA, à partir des données de la ferme'];

/** Un échange serveur = une question + une réponse ; la note se porte sur la réponse (`<id>:a`). */
export async function loadMessages(farmId: string, userId: string): Promise<AiMessage[]> {
  let rows: Exchange[];
  try { rows = await http<Exchange[]>('GET', `/ai/history?farmId=${farmId}`); } catch { return []; }
  return rows.flatMap((x): AiMessage[] => [
    { id: `${x.id}:q`, userId, farmId, role: 'user', text: x.question, at: stamp(x.createdAt) },
    { id: `${x.id}:a`, userId, farmId, role: 'assistant', text: x.answer, at: stamp(x.createdAt), sources: sourcesOf(x.filtered), rating: x.rating === 1 ? 'up' : x.rating === -1 ? 'down' : undefined },
  ]);
}

export async function askAssistant(farmId: string, userId: string, text: string) {
  const past = (await loadMessages(farmId, userId)).slice(-10).map((m) => ({ role: m.role, content: m.text }));
  const res = await http<Chat>('POST', '/ai/chat', { message: text, farmId, history: past });
  return { live: false, text: res.answer, sources: sourcesOf(res.filtered) };
}

export async function rateMessage(id: string, rating: 'up' | 'down') {
  await http('PUT', `/ai/history/${id.replace(/:a$/, '')}/rating`, { rating: rating === 'up' ? 1 : -1 });
  return { ok: true };
}
