'use client';
import { useAuth } from '@/context/AuthContext';
import { Partners } from '@/components/features/misc/Partners';
import { PartnersAdmin } from '@/components/features/platform/screens';
export default function Page() { return useAuth().role === 'platform' ? <PartnersAdmin /> : <Partners />; }
