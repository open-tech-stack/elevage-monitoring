'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { FarmWizard } from '@/components/features/farms/FarmWizard';
import { Logo, ThemeToggle } from '@/components/layout/AppShell';
import { Skeleton } from '@/components/ui';

export default function Page() {
  const { ready, me } = useAuth();
  const router = useRouter();
  useEffect(() => { if (ready && !me) router.replace('/login'); }, [ready, me, router]);
  return (
    <main className="mx-auto max-w-3xl p-4">
      <div className="mb-6 flex items-center justify-between"><Logo /><ThemeToggle /></div>
      {ready && me ? <FarmWizard /> : <Skeleton />}
    </main>
  );
}
