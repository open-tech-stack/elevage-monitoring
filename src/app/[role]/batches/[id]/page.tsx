'use client';
import { use } from 'react';
import { BatchDetail } from '@/components/features/batches/BatchDetail';
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <BatchDetail id={decodeURIComponent(id)} />;
}
