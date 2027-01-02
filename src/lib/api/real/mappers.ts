import { http } from './http';
import templates from '@/data/templates.json';
import type { Batch, Farm, Membership, Role, SpeciesCode, SpeciesTemplate } from '@/types';

/** Formes renvoyées par le serveur (seulement ce que le frontend lit). */
export interface ApiUser { id: string; name: string; phone: string; platformRole: string; status: string; blockedReason: string | null; suspicious: boolean; lastLoginAt?: string | null }
export interface ApiFarm { id: string; ownerId: string; name: string; location: string | null; notes: string | null; myRole: string; settings?: { lateAfterHours: number; lowStockDays: number; mortalityAlertPct: number; supervisorSeesMargin: boolean }; suspended?: boolean; suspendedReason?: string | null; createdAt: string }
export interface ApiBatch { id: string; farmId: string; species: string; name: string; initialCount: number; startedOn: string; status: string; closedOn: string | null; ageDays: number; notes: string | null; building?: string | null; saleDay?: number | null; salePrice?: number | null; priceFeed?: number | null; priceYoung?: number | null }
export interface ApiMember { id: string; farmId: string; userId: string; name: string; phone: string; role: string; scopeSpecies: string[]; scopeBatchIds: string[]; active: boolean; remuneration?: { amount: number; period: string } }

export const staticTemplates = templates as unknown as SpeciesTemplate[];
export const speciesOf = (s: string): SpeciesCode => (s === 'CATFISH' ? 'catfish' : 'broiler');
export const speciesToApi = (s: unknown): string => (s === 'catfish' ? 'CATFISH' : 'BROILER');
export const roleOf = (myRole: string): Exclude<Role, 'platform'> => (myRole === 'OWNER' ? 'admin' : myRole === 'SUPERVISOR' ? 'supervisor' : 'agent');

export const defaultSettings: Farm['settings'] = { dayStart: '06:00', lateAfterHours: 2, lowStockDays: 3, mortalityAlertPct: 5, supervisorSeesMargin: false, gpsOnProof: false };

export function farmOf(f: ApiFarm, species: SpeciesCode[] = []): Farm {
  return { id: f.id, name: f.name, region: f.location ?? '', water: '', power: '', level: '', species, ownerId: f.ownerId, status: 'active', settings: { ...defaultSettings, ...(f.settings ?? {}) } };
}
export function membershipOf(userId: string, f: ApiFarm): Membership {
  return { id: `m-${f.id}`, userId, farmId: f.id, role: roleOf(f.myRole), scopeType: 'farm', scopeRefs: [], active: true };
}
/** Le code du lot (C-01, B-02…) n'existe pas côté serveur : on le déduit de l'ordre de démarrage. */
export function batchesOf(list: ApiBatch[]): Batch[] {
  const rank: Record<string, number> = {};
  return [...list].sort((a, b) => a.startedOn.localeCompare(b.startedOn)).map((b) => {
    const sp = speciesOf(b.species);
    rank[sp] = (rank[sp] ?? 0) + 1;
    const t = staticTemplates.find((x) => x.code === sp);
    return {
      id: b.id, farmId: b.farmId, species: sp, code: `${sp === 'broiler' ? 'C' : 'B'}-${String(rank[sp]).padStart(2, '0')}`, name: b.name, building: b.building ?? '',
      startDate: b.startedOn.slice(0, 10), initialCount: b.initialCount, status: b.status === 'ACTIVE' ? 'active' : 'closed',
      params: { priceYoung: b.priceYoung ?? t?.defaults.priceYoung ?? 0, priceFeed: b.priceFeed ?? t?.defaults.priceFeed ?? 0, salePrice: b.salePrice ?? t?.defaults.salePrice ?? 0, saleDay: b.saleDay ?? t?.cycleDays ?? 45 },
    } as Batch;
  });
}

/** Les protocoles de référence vivent dans l'application ; leur validation par Open Numeric vit sur le serveur. */
export async function templatesWithStatus(): Promise<SpeciesTemplate[]> {
  try {
    const status = await http<Array<{ code: string; version: number; validatedBy: string | null }>>('GET', '/production/template-status');
    return staticTemplates.map((t) => { const s = status.find((x) => x.code === t.code); return s ? { ...t, version: s.version, validatedBy: s.validatedBy } : t; });
  } catch { return staticTemplates; }
}
