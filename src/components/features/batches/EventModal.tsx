'use client';
import { useState } from 'react';
import { useFarm } from '@/context/FarmContext';
import { useAction } from '@/hooks/useAction';
import { farmService } from '@/services/farm.service';
import { Button, Field, Modal } from '@/components/ui';
import { eventLabel } from '@/config/labels';
import { realMode } from '@/lib/api/config';
import type { Batch, EventType } from '@/types';

export function EventModal({ batch, open, onClose }: { batch: Batch; open: boolean; onClose: () => void }) {
  const { role } = useFarm();
  const { run, pending } = useAction();
  const fish = batch.species === 'catfish';
  const all: EventType[] = ['death', 'sick', 'feeding', 'weighing', ...(fish ? (['water'] as EventType[]) : []), 'note', ...(role === 'agent' ? [] : (['loss', 'add'] as EventType[]))];
  // Avec le vrai serveur, seuls les décès et les sujets malades sont reliés pour l’instant.
  const types = realMode ? all.filter((t) => t === 'death' || t === 'sick') : all;
  const [type, setType] = useState<EventType>('death');
  const [v, setV] = useState({ quantity: '', weightG: '', temp: '', ph: '', o2: '', note: '', cause: 'UNKNOWN' });
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });
  const input = (k: keyof typeof v, label: string, required = true) => <Field label={label}><input type="number" step="any" min="0" className="field" value={v[k]} onChange={set(k)} required={required} inputMode="decimal" /></Field>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const data = type === 'weighing' ? { weightG: Number(v.weightG) } : type === 'water' ? { temp: Number(v.temp), ph: Number(v.ph), o2: Number(v.o2) } : undefined;
    if (await run(() => farmService.addEvent(batch.id, { type, quantity: Number(v.quantity) || 0, note: v.note || undefined, data, ...(realMode && type === 'death' && { cause: v.cause }) } as never), 'Saisie enregistrée')) {
      setV({ quantity: '', weightG: '', temp: '', ph: '', o2: '', note: '', cause: 'UNKNOWN' }); onClose();
    }
  };
  return (
    <Modal open={open} onClose={onClose} title={`Saisie sur ${batch.code}`}>
      <form onSubmit={submit} className="space-y-3">
        <div className="flex flex-wrap gap-1.5">{types.map((t) => <Button key={t} size="sm" variant={t === type ? 'primary' : 'secondary'} onClick={() => setType(t)}>{eventLabel[t]}</Button>)}</div>
        {['death', 'sick', 'loss', 'add'].includes(type) && input('quantity', 'Nombre de sujets')}
        {realMode && type === 'death' && (
          <Field label="Cause probable"><select className="field" value={v.cause} onChange={set('cause')}>
            {[['UNKNOWN', 'Inconnue'], ['DISEASE', 'Maladie'], ['ACCIDENT', 'Accident'], ['PREDATION', 'Prédateur'], ['HEAT_COLD', 'Chaleur ou froid'], ['WATER_QUALITY', 'Qualité de l’eau'], ['OTHER', 'Autre']].map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select></Field>
        )}
        {type === 'feeding' && input('quantity', 'Quantité (kg)')}
        {type === 'weighing' && <div className="grid grid-cols-2 gap-3">{input('quantity', 'Nombre pesé')}{input('weightG', 'Poids moyen (g)')}</div>}
        {type === 'water' && <div className="grid grid-cols-3 gap-2">{input('temp', 'Temp. °C')}{input('ph', 'pH')}{input('o2', 'O₂ mg/L')}</div>}
        <Field label="Commentaire"><textarea className="field" rows={2} value={v.note} onChange={set('note')} required={type === 'note'} /></Field>
        <Button type="submit" className="w-full" loading={pending}>Enregistrer</Button>
      </form>
    </Modal>
  );
}
