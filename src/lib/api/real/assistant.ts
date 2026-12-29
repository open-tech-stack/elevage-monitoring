import type { AiMessage } from '@/types';
import { http } from './http';

/** Le serveur ne garde aucune conversation (confidentialité) : l'historique vit dans cet onglet seulement. */
const thread = new Map<string, AiMessage[]>();
let seq = 0;
const nowStamp = () => new Date().toISOString().replace('T', ' ').slice(0, 16);

export const messagesOf = (farmId: string, userId: string): AiMessage[] => (thread.get(farmId) ?? []).filter((m) => m.userId === userId);

interface Chat { answer: string; filtered: boolean }

export async function askAssistant(farmId: string, userId: string, text: string) {
  const list = thread.get(farmId) ?? [];
  const history = list.filter((m) => m.userId === userId).slice(-10).map((m) => ({ role: m.role, content: m.text }));
  const res = await http<Chat>('POST', '/ai/chat', { message: text, farmId, history });
  const reply = { text: res.answer, sources: res.filtered ? ['Règle de sécurité'] : ['Modèle IA, à partir des données de la ferme'] };
  list.push({ id: `ai-${++seq}`, userId, farmId, role: 'user', text, at: nowStamp() }, { id: `ai-${++seq}`, userId, farmId, role: 'assistant', at: nowStamp(), ...reply });
  thread.set(farmId, list);
  return { live: false, ...reply };
}

export function rateMessage(id: string, rating: 'up' | 'down') {
  for (const list of thread.values()) { const m = list.find((x) => x.id === id); if (m) m.rating = rating; }
  return { ok: true };
}
