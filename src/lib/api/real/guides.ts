import type { CourseProgress, Guide, GuideVerification } from '@/types';
import { http } from './http';
import { speciesOf } from './mappers';

interface ApiVerification { status: string; method: string | null; verifierName: string | null; verifierContact: string | null; standardReference: string | null; note: string | null; verifiedAt: string | null }
interface ApiGuide { id: string; title: string; summary: string; topic: string; species: string | null; published: boolean; verification: ApiVerification; updatedAt: string; body?: string; attachments?: Array<{ name: string; url: string }> }

const TOPIC: Record<string, string> = { FEEDING: 'Alimentation', HOUSING: 'Bâtiment', WATER: 'Eau', BIOSECURITY: 'Biosécurité', HEALTH_PREVENTION: 'Prévention santé', MANAGEMENT: 'Gestion', FINANCE: 'Finances', OTHER: 'Général' };
const STATUS: Record<string, GuideVerification['status']> = { VERIFIED: 'verified', PENDING: 'pending', TO_REVIEW: 'to_check', UNVERIFIED: 'unverified' };

const verificationOf = (v: ApiVerification): GuideVerification => ({
  status: STATUS[v.status] ?? 'unverified', kind: v.method === 'VETERINARIAN' ? 'veterinarian' : v.method === 'STANDARD' ? 'open-numeric' : null,
  name: v.verifierName ?? undefined, contact: v.verifierContact ?? undefined, justification: v.standardReference ?? v.note ?? undefined, date: v.verifiedAt?.slice(0, 10),
});

/** Le texte du serveur est en Markdown : chaque titre « ## » devient une section, les puces deviennent des étapes. */
function sectionsOf(body: string): Guide['sections'] {
  const parts = body.split(/^##\s+/m);
  const intro = parts.shift()?.trim();
  const out: Guide['sections'] = parts.map((p) => {
    const [title, ...rest] = p.split('\n');
    const lines = rest.join('\n').trim().split('\n');
    const steps = lines.filter((l) => /^\s*(?:[-*]|\d+\.)\s+/.test(l)).map((l) => l.replace(/^\s*(?:[-*]|\d+\.)\s+/, '').trim());
    const text = lines.filter((l) => !/^\s*(?:[-*]|\d+\.)\s+/.test(l)).join('\n').trim();
    return { title: title.trim(), body: text, steps: steps.length ? steps : undefined };
  });
  return intro ? [{ title: 'Introduction', body: intro }, ...out] : out.length ? out : [{ title: 'Guide', body: body.trim() }];
}

export const guideOf = (g: ApiGuide): Guide => ({
  id: g.id, species: g.species ? speciesOf(g.species) : 'all', title: g.title, category: TOPIC[g.topic] ?? 'Général', minutes: Math.max(1, Math.round((g.body ?? g.summary).split(/\s+/).length / 180)), level: 'Tous niveaux', summary: g.summary,
  roles: ['admin', 'supervisor', 'agent', 'platform'], published: g.published, sources: [], verification: verificationOf(g.verification), attachments: [], updatedAt: g.updatedAt.slice(0, 10),
  sections: sectionsOf(g.body ?? g.summary), quiz: [],
});

/** Guides adaptés à la ferme (espèces et âge des lots), avec leur texte complet. */
export async function loadGuides(farmId: string): Promise<Guide[]> {
  const rec = await http<{ items: ApiGuide[] }>('GET', `/content/recommended?farmId=${farmId}`);
  const full = await Promise.all(rec.items.slice(0, 40).map((g) => http<ApiGuide>('GET', `/content/guides/${g.id}`).catch(() => g)));
  return full.map(guideOf);
}

// Progression : gardée côté serveur (guide lu, meilleur score de quiz), donc la même sur tous les appareils.
export const loadProgress = async (userId: string): Promise<CourseProgress[]> =>
  (await http<Array<{ guideId: string; score: number | null }>>('GET', '/content/progress').catch(() => [])).map((p) => ({ userId, guideId: p.guideId, read: true, score: p.score }));
export async function saveProgress(_userId: string, guideId: string, score?: number) {
  await http('POST', '/content/progress', { guideId, ...(score !== undefined && { score: Math.round(score) }) });
  return { ok: true };
}
