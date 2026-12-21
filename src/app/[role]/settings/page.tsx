'use client';
import { useAuth } from '@/context/AuthContext';
import { AccountCard, Settings } from '@/components/features/misc/Settings';
import { PageHeader } from '@/components/ui';
export default function Page() {
  return useAuth().role === 'platform' ? <><PageHeader title="Mon compte" /><div className="max-w-md"><AccountCard /></div></> : <Settings />;
}
