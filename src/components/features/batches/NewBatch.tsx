'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useFarm } from '@/context/FarmContext';
import { useAction } from '@/hooks/useAction';
import { farmService } from '@/services/farm.service';
import { Button, Card, Empty, Field, PageHeader, cx } from '@/components/ui';
import { money, today } from '@/lib/date';
import { forecast } from '@/lib/calc';
import type { Batch, SpeciesCode } from '@/types';

export function NewBatch() {
  const { farm, templates, base, role } = useFarm();
  const { run, pending } = useAction();
  const router = useRouter();
  const defaults = (code: SpeciesCode) => {
    const t = templates.find((x) => x.code === code)!;
    return { species: code, name: '', building: t.defaults.building, initialCount: t.defaults.initialCount, startDate: today(), saleDay: t.cycleDays, priceYoung: t.defaults.priceYoung, priceFeed: t.defaults.priceFeed, salePrice: t.defaults.salePrice };
  };
  const [form, setForm] = useState(defaults('broiler'));
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.type === 'number' ? Number(e.target.value) : e.target.value });
  const preview = forecast({ species: form.species, initialCount: form.initialCount || 1, params: form } as unknown as Batch);
  if (role !== 'admin') return <Empty title="Réservé au propriétaire" />;
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Nouveau lot" subtitle="Les tâches du protocole seront créées et assignées automatiquement." />
      <form onSubmit={async (e) => { e.preventDefault(); const b = await run(() => farmService.createBatch(farm.id, form), 'Lot créé'); if (b) router.push(`${base}/batches/${b.id}`); }} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">{templates.map((t) => <button type="button" key={t.code} onClick={() => setForm(defaults(t.code))} className={cx('rounded-2xl border p-4 text-left', form.species === t.code ? 'border-primary bg-primary-soft' : 'border-line bg-surface hover:border-primary')}><b>{t.name}</b><span className="block text-xs text-muted">Cycle d’environ {t.cycleDays} jours</span></button>)}</div>
        <Card>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nom du lot"><input className="field" value={form.name} onChange={set('name')} placeholder="Ex. Bande de mars" /></Field>
            <Field label="Bâtiment ou bassin"><input className="field" value={form.building} onChange={set('building')} required /></Field>
            <Field label="Effectif"><input type="number" min={1} className="field" value={form.initialCount} onChange={set('initialCount')} required /></Field>
            <Field label="Date de mise en place"><input type="date" className="field" value={form.startDate} onChange={set('startDate')} required /></Field>
            <Field label="Vente au jour"><input type="number" min={1} className="field" value={form.saleDay} onChange={set('saleDay')} /></Field>
            <Field label="Prix d’un jeune (F)"><input type="number" min={0} className="field" value={form.priceYoung} onChange={set('priceYoung')} /></Field>
            <Field label="Aliment (F/kg)"><input type="number" min={0} className="field" value={form.priceFeed} onChange={set('priceFeed')} /></Field>
            <Field label={form.species === 'catfish' ? 'Vente (F/kg)' : 'Vente (F/sujet)'}><input type="number" min={0} className="field" value={form.salePrice} onChange={set('salePrice')} /></Field>
          </div>
        </Card>
        <Card title="Aperçu"><p className="text-sm">Charges estimées <b>{money(preview.costs)}</b> · recettes <b>{money(preview.revenue)}</b> · marge <b className={preview.margin >= 0 ? 'text-primary' : 'text-danger'}>{money(preview.margin)}</b></p></Card>
        <Button type="submit" size="lg" className="w-full" loading={pending}>Créer le lot</Button>
      </form>
    </div>
  );
}
