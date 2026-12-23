'use client';
import { useAuth } from '@/context/AuthContext';
import { Farms } from '@/components/features/farms/Farms';
import { FarmsAdmin } from '@/components/features/platform/screens';

export default function Page() { return useAuth().role === 'platform' ? <FarmsAdmin /> : <Farms />; }
