'use client';
import Link from 'next/link';
import { Bird, Fish } from 'lucide-react';
import type { Batch } from '@/types';
import { useFarm } from '@/context/FarmContext';
import { batchStats } from '@/lib/calc';
import { num } from '@/lib/date';
import { Badge, Progress } from '@/components/ui';
import { speciesLabel } from '@/config/labels';

export function BatchCard({ batch }: { batch: Batch }) {
  const { events, template, base } = useFarm();
  const s = batchStats(batch, events, template(batch.species));
  const Icon = batch.species === 'catfish' ? Fish : Bird;
  const closed = batch.status === 'closed';
  return (
    <Link href={`${base}/batches/${batch.id}`} className="animate-in block rounded-2xl border border-line bg-surface p-4 hover:-translate-y-0.5 hover:border-primary hover:shadow-md">
      <div className="flex items-center gap-3">
        <span className={`grid size-11 place-items-center rounded-xl ${batch.species === 'catfish' ? 'bg-info-soft text-info' : 'bg-accent-soft text-accent'}`}><Icon className="size-6" /></span>
        <div className="min-w-0 flex-1"><p className="truncate font-bold">{batch.code} · {batch.name}</p><p className="truncate text-xs text-muted">{[speciesLabel[batch.species], batch.building].filter(Boolean).join(" · ")}</p></div>
        <Badge tone={closed ? 'neutral' : 'primary'}>{closed ? 'Clôturé' : `Jour ${s.day}`}</Badge>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
        {(closed
          ? [['Départ', num(batch.initialCount)], ['Mortalité', `${num(batch.summary?.mortalityPct ?? s.mortalityPct, 1)} %`], ['Poids final', `${num(s.weightG)} g`]]
          : [['Présents', num(s.present)], ['Mortalité', `${num(s.mortalityPct, 1)} %`], ['Poids moyen', `${num(s.weightG)} g`]]
        ).map(([k, v]) => <div key={k} className="rounded-lg bg-surface-2 py-1.5"><dt className="text-[10px] text-muted">{k}</dt><dd className="text-sm font-bold tabular-nums">{v}</dd></div>)}
      </dl>
      {!closed && <div className="mt-3"><div className="mb-1 flex justify-between text-[11px] text-muted"><span>Cycle</span><span>Vente au jour {batch.params.saleDay}</span></div><Progress value={s.progress} /></div>}
    </Link>
  );
}
