import type { Role, TaskCategory, TaskStatus, EventType, SpeciesCode } from '@/types';
export const roleLabel: Record<Role, string> = { admin: 'Propriétaire', supervisor: 'Superviseur', agent: 'Agent de terrain', platform: 'Open Numeric' };
export const speciesLabel: Record<SpeciesCode, string> = { broiler: 'Poulets de chair', catfish: 'Silures' };
export type Tone = 'neutral' | 'primary' | 'accent' | 'danger' | 'warn' | 'info';
export const statusMeta: Record<TaskStatus, { label: string; tone: Tone }> = {
  todo: { label: 'À faire', tone: 'neutral' }, submitted: { label: 'À valider', tone: 'info' }, done: { label: 'Validée', tone: 'primary' },
  rejected: { label: 'À refaire', tone: 'danger' }, postpone: { label: 'Report demandé', tone: 'warn' }, missed: { label: 'Ratée', tone: 'danger' },
};
export const categoryLabel: Record<TaskCategory, string> = { feeding: 'Alimentation', water: 'Eau', health: 'Santé', cleaning: 'Nettoyage', weighing: 'Pesée', control: 'Contrôle', sale: 'Vente', other: 'Autre' };
export const eventLabel: Record<EventType, string> = { death: 'Mortalité', sale: 'Vente', birth: 'Naissance', add: 'Ajout', loss: 'Perte', sick: 'Malades', weighing: 'Pesée', feeding: 'Alimentation', water: 'Relevé d’eau', note: 'Note' };
export const planLabel = { discovery: 'Découverte', pro: 'Pro', business: 'Business' } as const;
