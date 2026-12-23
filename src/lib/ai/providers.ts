import type { PlatformConfig } from '@/types';

/**
 * Fournisseur d'IA interchangeable. Le mode « simulé » est géré par le faux serveur ;
 * le mode « réel » passe par ce fournisseur HTTP (format de type chat-completions, configurable).
 * En production, cet appel se fait côté serveur (passerelle IA) pour ne pas exposer la clé.
 */
export interface AiProvider { ask(question: string, context: string): Promise<{ text: string; sources: string[] }> }

export function httpProvider(config: PlatformConfig['ai']): AiProvider {
  return {
    async ask(question, context) {
      const res = await fetch(config.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}) },
        body: JSON.stringify({
          model: config.model, temperature: config.temperature, max_tokens: config.maxTokens,
          messages: [{ role: 'system', content: `${config.systemPrompt}\n\n${context}` }, { role: 'user', content: question }],
        }),
      });
      if (!res.ok) throw new Error(`Fournisseur IA : erreur ${res.status}`);
      const json = await res.json();
      const text = json.choices?.[0]?.message?.content ?? json.text ?? json.output ?? '';
      if (!text) throw new Error('Réponse vide du fournisseur IA');
      return { text: String(text), sources: ['Modèle IA configuré', 'Données de la ferme'] };
    },
  };
}
