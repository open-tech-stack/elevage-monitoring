'use client';
import { use, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { FarmProvider } from '@/context/FarmContext';
import { farmService } from '@/services/farm.service';
import { useApi } from '@/hooks/useApi';
import { AppShell } from '@/components/layout/AppShell';
import { Empty, Skeleton } from '@/components/ui';
import { navigation, homeOf, canOpen, featureOfPath } from '@/config/navigation';

export default function RoleLayout({ children, params }: { children: React.ReactNode; params: Promise<{ role: string }> }) {
  const { role: segment } = use(params);
  const { ready, me, role, farmId } = useAuth();
  const router = useRouter();
  const section = usePathname().split('/')[2] ?? '';
  const allowed = !!me && role === segment;

  useEffect(() => {
    if (!ready) return;
    if (!me) router.replace('/login');
    else if (role !== 'platform' && !farmId) router.replace('/onboarding');
    else if (role !== segment) router.replace(homeOf(role!));
  }, [ready, me, role, segment, farmId, router]);

  const farm = useApi(allowed && role !== 'platform' && farmId ? `farm:${farmId}:${me.user.id}` : null, () => farmService.snapshot(farmId!));

  if (!ready || !allowed || !(segment in navigation)) return <main className="mx-auto max-w-4xl p-6"><Skeleton /></main>;
  if (role === 'platform') return <AppShell role="platform">{canOpen(role, section) ? children : <Empty title="Écran réservé">Votre rôle n’a pas accès à cet écran.</Empty>}</AppShell>;

  const data = farm.data;
  const unread = data?.notifications.filter((n) => !n.read).length ?? 0;
  const toReview = data?.tasks.filter((t) => t.status === 'submitted' || t.status === 'postpone').length ?? 0;
  const incidents = data?.incidents.filter((i) => i.status !== 'closed').length ?? 0;
  const feature = featureOfPath[section];
  const content = !canOpen(role!, section) ? <Empty title="Écran réservé">Votre rôle n’a pas accès à cet écran.</Empty>
    : feature && data && !data.plan.features[feature] ? <Empty title="Non inclus dans votre formule">La formule {data.plan.name} ne comprend pas cette fonction. Contactez Open Numeric pour évoluer.</Empty> : children;
  return (
    <AppShell role={role!} banners={data ? { announcements: data.announcements, lockReason: data.lockReason } : undefined} hidden={data ? Object.entries(featureOfPath).filter(([, f]) => !data.plan.features[f]).map(([path]) => path) : []} unread={unread} badges={role === 'agent' ? {} : { validations: toReview, health: incidents }}>
      {farm.error ? <Empty title="Impossible de charger la ferme">{farm.error}</Empty> : data ? <FarmProvider value={data}>{content}</FarmProvider> : <Skeleton />}
    </AppShell>
  );
}
