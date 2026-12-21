'use client';
import { useState } from 'react';
import { Layers, Plus } from 'lucide-react';
import { useFarm } from '@/context/FarmContext';
import { Empty, LinkButton, PageHeader, Tabs } from '@/components/ui';
import { BatchCard } from './BatchCard';

export function BatchList() {
  const { batches, role, base } = useFarm();
  const [status, setStatus] = useState<'active' | 'closed'>('active');
  const [species, setSpecies] = useState('');
  const list = batches.filter((b) => b.status === status && (!species || b.species === species));
  return (
    <>
      <PageHeader title={role === 'agent' ? 'Mes lots' : 'Lots'} subtitle="Une bande de poulets ou un bassin de poissons = un lot."
        actions={role === 'admin' && <LinkButton href={`${base}/batches/new`}><Plus className="size-4" />Nouveau lot</LinkButton>} />
      <Tabs value={status} onChange={setStatus} items={[{ id: 'active', label: 'En cours' }, { id: 'closed', label: 'Clôturés' }]} />
      <select aria-label="Filtrer par élevage" className="field mb-4 sm:w-56" value={species} onChange={(e) => setSpecies(e.target.value)}><option value="">Tous les élevages</option><option value="broiler">Poulets de chair</option><option value="catfish">Silures</option></select>
      {list.length ? <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{list.map((b) => <BatchCard key={b.id} batch={b} />)}</div> : <Empty icon={<Layers className="size-8" />} title="Aucun lot" />}
    </>
  );
}
