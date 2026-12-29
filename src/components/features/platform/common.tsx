'use client';
import { usePlatform } from '@/context/PlatformContext';
import { Empty, Skeleton } from '@/components/ui';
import type { PlatformSnapshot } from '@/services/platform.service';
import { addDays, today } from '@/lib/date';

export function Loaded({ children }: { children: (data: PlatformSnapshot) => React.ReactNode }) {
  const { data, error } = usePlatform();
  if (error) return <Empty title={error} />;
  return data ? <>{children(data)}</> : <Skeleton />;
}
export const expiring = (until: string | null) => !!until && until <= addDays(today(), 15);
export const statusTone = { active: 'primary', suspended: 'warn', terminated: 'danger', expired: 'danger' } as const;
export const statusText = { active: 'Actif', suspended: 'Suspendu', terminated: 'Résilié', expired: 'Expiré' } as const;
