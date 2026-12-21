'use client';
import { use } from 'react';
import { GuideReader } from '@/components/features/guides/GuideReader';
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <GuideReader id={decodeURIComponent(id)} />;
}
