'use client';
import { useState } from 'react';
import { Camera } from 'lucide-react';
import { useFarm } from '@/context/FarmContext';
import { useAction } from '@/hooks/useAction';
import { operationService } from '@/services/operation.service';
import { Button, Field } from '@/components/ui';
import { readPhoto } from '@/lib/files';
import { realMode } from '@/lib/api/config';
import { uploadFile } from '@/lib/api/real/media';

export function IncidentForm({ onDone }: { onDone: () => void }) {
  const { batches, farm } = useFarm();
  const { run, pending } = useAction();
  const active = batches.filter((b) => b.status === 'active');
  const [v, setV] = useState({ batchId: active[0]?.id ?? '', type: 'Maladie', severity: 'normal', text: '' });
  const [photo, setPhoto] = useState<string>();
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLSelectElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value });
  return (
    <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await run(() => operationService.openIncident(farm.id, { ...v, photo }), 'Signalement envoyé au responsable')) onDone(); }}>
      <Field label="Lot concerné"><select className="field" value={v.batchId} onChange={set('batchId')}><option value="">Toute la ferme</option>{active.map((b) => <option key={b.id} value={b.id}>{b.code} · {b.building}</option>)}</select></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Nature"><select className="field" value={v.type} onChange={set('type')}>{['Maladie', 'Mortalité', 'Panne d’eau', 'Panne électrique', 'Matériel cassé', 'Prédateur ou vol', 'Autre'].map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Gravité"><select className="field" value={v.severity} onChange={set('severity')}><option value="normal">Normale</option><option value="urgent">Urgente</option></select></Field>
      </div>
      <Field label="Que se passe-t-il ?"><textarea className="field" rows={3} value={v.text} onChange={set('text')} required /></Field>
      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-line p-3 text-sm font-semibold text-muted hover:border-primary"><Camera className="size-4" />{photo ? 'Photo ajoutée' : 'Ajouter une photo'}<input type="file" accept="image/*" capture="environment" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setPhoto(await run(() => (realMode ? uploadFile(f, { farmId: farm.id, purpose: 'INCIDENT' }) : readPhoto(f)))); }} /></label>
      <Button type="submit" variant="danger" size="lg" className="w-full" loading={pending}>Envoyer le signalement</Button>
    </form>
  );
}
