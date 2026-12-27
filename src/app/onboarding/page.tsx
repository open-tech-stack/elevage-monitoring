'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { FarmWizard } from '@/components/features/farms/FarmWizard';
import { Logo, ThemeToggle } from '@/components/layout/AppShell';
import { Skeleton } from '@/components/ui';
import { PlanStep } from '@/components/features/billing/PlanStep';
import { realMode } from '@/lib/api/config';

export default function Page() {
  const { ready, me } = useAuth();
  const router = useRouter();
  const [planReady, setPlanReady] = useState(!realMode);
  useEffect(() => { if (ready && !me) router.replace('/login'); }, [ready, me, router]);
  return (
    <main className={`mx-auto p-4 ${planReady ? 'max-w-3xl' : 'max-w-6xl'}`}>
      <div className="mb-6 flex items-center justify-between"><Logo /><ThemeToggle /></div>
      {ready && me ? (planReady ? <FarmWizard /> : <PlanStep onReady={() => setPlanReady(true)} />) : <Skeleton />}
    </main>
  );
}
