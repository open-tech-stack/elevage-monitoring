'use client';
import { FarmDetail } from '@/components/features/platform/screens';

export default function Page({ params }: { params: Promise<{ id: string }> }) { return <FarmDetail params={params} />; }
