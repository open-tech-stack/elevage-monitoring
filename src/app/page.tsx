'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { homeOf } from '@/config/navigation';
import { Skeleton } from '@/components/ui';

export default function Index() {
  const { ready, me, role, farmId } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (!ready) return;
    if (!me) router.replace('/login');
    else if (role !== 'platform' && !farmId) router.replace('/onboarding');
    else router.replace(homeOf(role!));
  }, [ready, me, role, farmId, router]);
  return <main className="mx-auto max-w-4xl p-6"><Skeleton /></main>;
}
