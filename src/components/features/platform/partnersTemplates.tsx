'use client';
import { useState } from 'react';
import { BadgeCheck, Plus } from 'lucide-react';
import { useAction } from '@/hooks/useAction';
import { platformService } from '@/services/platform.service';
import { Badge, Button, Card, Field, Modal, PageHeader, Table, Tabs } from '@/components/ui';
import { money } from '@/lib/date';
import { Loaded } from './common';
import type { Partner } from '@/types';

const commission = (p: Partner) => (p.model === 'ad' ? money(p.fee) : `${p.fee} %`);

export function PartnersAdmin() {
  const { run, pending } = useAction();
  const [creating, setCreating] = useState(false);
  const [kind, setKind] = useState<'vendor' | 'buyer'>('vendor');
  const blank = { kind: 'vendor', name: '', phone: '', region: '', description: '', model: 'ad', fee: '', visible: true };
  const [v, setV] = useState(blank);
  const set = (k: 'kind' | 'name' | 'phone' | 'region' | 'description' | 'model' | 'fee') => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });
  return <Loaded>{(d) => (
    <>
      <PageHeader title="Partenaires" subtitle="Répertoire montré aux fermes. Revenu : publicité ou commission." actions={<Button onClick={() => { setV(blank); setCreating(true); }}><Plus className="size-4" />Ajouter</Button>} />
      <Tabs value={kind} onChange={setKind} items={[{ id: 'vendor', label: 'Vendeurs' }, { id: 'buyer', label: 'Acheteurs' }]} />
      <Card><Table head={['Nom', 'Région', 'Modèle', 'Contacts', 'Payé', 'Visible']} rows={d.partners.filter((p) => p.kind === kind).map((p) => [<span key="n"><b>{p.name}</b><span className="block text-xs text-muted">{p.phone}</span></span>, p.region,
        `${p.model === 'ad' ? 'Publicité' : 'Commission'} · ${commission(p)}`, p.contacts,
        <input key="p" type="checkbox" className="size-4 accent-[var(--primary)]" aria-label={`Payé : ${p.name}`} checked={p.paid} onChange={(e) => run(() => platformService.updatePartner(p.id, { paid: e.target.checked }), 'Mis à jour')} />,
        <input key="v" type="checkbox" className="size-4 accent-[var(--primary)]" aria-label={`Visible : ${p.name}`} checked={p.visible} onChange={(e) => run(() => platformService.updatePartner(p.id, { visible: e.target.checked }), e.target.checked ? 'Visible par les fermes' : 'Masqué')} />])} /></Card>
      <Modal open={creating} onClose={() => setCreating(false)} title="Nouveau partenaire">
        <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await run(() => platformService.addPartner(v), 'Partenaire ajouté')) setCreating(false); }}>
          <Field label="Type"><select className="field" value={v.kind} onChange={set('kind')}><option value="vendor">Vendeur de matériel</option><option value="buyer">Acheteur</option></select></Field>
          <Field label="Nom"><input className="field" value={v.name} onChange={set('name')} required /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Téléphone"><input className="field" value={v.phone} onChange={set('phone')} required /></Field><Field label="Région"><input className="field" value={v.region} onChange={set('region')} /></Field></div>
          <Field label="Description"><input className="field" value={v.description} onChange={set('description')} /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Modèle"><select className="field" value={v.model} onChange={set('model')}><option value="ad">Publicité (forfait)</option><option value="commission">Commission (%)</option></select></Field><Field label={v.model === 'ad' ? 'Forfait (F)' : 'Taux (%)'}><input type="number" min="0" className="field" value={v.fee} onChange={set('fee')} /></Field></div>
          <Button type="submit" className="w-full" loading={pending}>Ajouter</Button>
        </form>
      </Modal>
    </>
  )}</Loaded>;
}

export function Templates() {
  const { run } = useAction();
  const [names, setNames] = useState<Record<string, string>>({});
  return <Loaded>{(d) => (
    <>
      <PageHeader title="Modèles d’élevage" subtitle="Courbes, protocoles et calendriers proposés aux fermes." />
      <div className="grid gap-4 lg:grid-cols-2">{d.templates.map((t) => (
        <Card key={t.code} title={`${t.name} · version ${t.version}`} action={<Badge tone={t.validatedBy ? 'primary' : 'warn'}>{t.validatedBy ? <><BadgeCheck className="size-3" />Validé</> : 'À valider'}</Badge>}>
          <p className="text-sm text-muted">{t.cycleDays} jours · objectif {t.targetWeightG} g · {t.schedule.length} étapes · {t.equipment.length} matériels</p>
          {t.validatedBy && <p className="mt-1 text-sm">Validé par {t.validatedBy}</p>}
          <details className="mt-3 text-sm"><summary className="cursor-pointer font-semibold text-primary">Voir le calendrier et la courbe</summary>
            <ul className="mt-2 space-y-1">{t.schedule.map((s) => <li key={s.key}><b>J{s.day}</b> {s.title}</li>)}</ul>
            <p className="mt-2 text-muted">{t.curve.map((c) => `J${c.day} : ${c.weightG} g`).join(' · ')}</p></details>
          <form className="mt-3 flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (await run(() => platformService.validateTemplate(t.code, names[t.code] ?? ''), 'Nouvelle version validée')) setNames({ ...names, [t.code]: '' }); }}>
            <input className="field" placeholder="Vétérinaire ou technicien" aria-label="Nom du validateur" value={names[t.code] ?? ''} onChange={(e) => setNames({ ...names, [t.code]: e.target.value })} required />
            <Button type="submit">Valider</Button>
          </form>
        </Card>
      ))}</div>
    </>
  )}</Loaded>;
}

