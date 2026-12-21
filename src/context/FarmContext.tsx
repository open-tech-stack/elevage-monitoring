'use client';
import { createContext, useContext } from 'react';
import type { FarmSnapshot } from '@/services/farm.service';

const FarmContext = createContext<FarmSnapshot | null>(null);
export const FarmProvider = FarmContext.Provider;

export function useFarm() {
  const data = useContext(FarmContext);
  if (!data) throw new Error('Aucune ferme active');
  const userName = (id: string | null | undefined) => data.members.find((m) => m.userId === id)?.user.name ?? (id ? '—' : 'Non assignée');
  const template = (species: string) => data.templates.find((t) => t.code === species)!;
  const batch = (id: string | null) => data.batches.find((b) => b.id === id);
  return { ...data, userName, template, batch, base: `/${data.role}` };
}
