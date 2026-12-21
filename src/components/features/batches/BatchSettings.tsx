'use client';
import { useState } from 'react';
import { useFarm } from '@/context/FarmContext';
import { useAction } from '@/hooks/useAction';
import { farmService } from '@/services/farm.service';
import { Button, Card, Field } from '@/components/ui';
import type { Batch } from '@/types';
import { today } from '@/lib/date';

export function BatchSettings({ batch }: { batch: Batch }) {
  const { template, tasks } = useFarm();
  const { run, pending } = useAction();
  const [params, setParams] = useState(batch.params);
  const upcoming = tasks.filter((t) => t.batchId === batch.id && t.date >= today() && t.status === 'todo');
  const routine = template(batch.species).schedule.filter((s) => s.everyDays === 1);
  const [times, setTimes] = useState<Record<string, string>>(Object.fromEntries(routine.map((s) => [s.key, upcoming.find((t) => t.key === s.key && t.date > today())?.time ?? s.time])));
  const field = (k: keyof Batch['params'], label: string) => <Field label={label}><input type="number" min="0" className="field" value={params[k]} onChange={(e) => setParams({ ...params, [k]: Number(e.target.value) })} /></Field>;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Hypothèses et date de vente">
        <div className="grid grid-cols-2 gap-3">{field('saleDay', 'Vente au jour')}{field('salePrice', batch.species === 'catfish' ? 'Prix de vente (F/kg)' : 'Prix de vente (F/sujet)')}{field('priceFeed', 'Aliment (F/kg)')}{field('priceYoung', 'Prix d’un jeune (F)')}</div>
        <Button className="mt-3" loading={pending} onClick={() => run(() => farmService.updateBatch(batch.id, { params }), 'Réglages enregistrés')}>Enregistrer</Button>
      </Card>
      <Card title="Heures des tâches quotidiennes">
        <div className="space-y-2">{routine.map((s) => <Field key={s.key} label={s.title}><input type="time" className="field" value={times[s.key]} onChange={(e) => setTimes({ ...times, [s.key]: e.target.value })} /></Field>)}</div>
        <Button className="mt-3" loading={pending} onClick={() => run(() => farmService.updateBatch(batch.id, { times }), 'Tâches futures recalculées')}>Appliquer aux jours à venir</Button>
        <p className="mt-2 text-xs text-muted">Seules les tâches à venir changent : l’historique reste intact.</p>
      </Card>
    </div>
  );
}
