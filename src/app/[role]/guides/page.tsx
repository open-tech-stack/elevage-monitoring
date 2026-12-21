'use client';
import { useAuth } from '@/context/AuthContext';
import { GuideList } from '@/components/features/guides/GuideList';
import { GuidesAdmin } from '@/components/features/platform/screens';
export default function Page() { return useAuth().role === 'platform' ? <GuidesAdmin /> : <GuideList />; }
