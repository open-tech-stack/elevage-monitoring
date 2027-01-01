'use client';
import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { useAction } from '@/hooks/useAction';
import { platformService } from '@/services/platform.service';
import { Badge, Button, Card, Field, Modal, PageHeader, Table } from '@/components/ui';
import { featureLabel, limitLabel, planLabel } from '@/config/labels';
import { fmtDate, money } from '@/lib/date';
import type { FeatureKey, Plan } from '@/types';
import { Loaded, expiring, statusText, statusTone } from './common';

export function Subscriptions() {
  const { run, pending } = useAction();
  const [target, setTarget] = useState<{ id: string; farm: string; action: 'activate' | 'extend' | 'terminate' | 'suspend' | 'resume' | 'change' } | null>(null);
  const [v, setV] = useState({ plan: 'pro', months: '12', reference: '' });
  const [pay, setPay] = useState<{ id: string; owner: string; amount: string; reference: string; from: string } | null>(null);
  const titles = { activate: 'Activer une formule', change: 'Changer de formule', extend: 'Prolonger', terminate: 'Résilier', suspend: 'Suspendre', resume: 'Reprendre' };
  return <Loaded>{(d) => (
    <>
      <PageHeader title="Abonnements" subtitle="Paiement reçu en dehors de la plateforme, puis activation, prolongation ou résiliation ici." />
      {!!d.payments?.length && <Card title={`Paiements déclarés à vérifier (${d.payments.length})`} className="mb-4"><Table head={['Propriétaire', 'Formule', 'Attendu', 'Déclaré', 'Référence', '']} rows={d.payments.map((p) => [<b key="o">{p.owner}</b>, `${p.planId} · ${p.months} mois`, money(p.expected), p.declared ? money(p.declared) : '—', p.reference ?? '—',
        <span key="a" className="flex justify-end gap-1"><Button size="sm" onClick={() => setPay({ id: p.id, owner: p.owner, amount: String(p.declared ?? p.expected), reference: p.reference ?? '', from: p.from ?? '' })}>Vérifier</Button>
          <Button size="sm" variant="danger" onClick={() => { const reason = prompt(`Motif du rejet pour ${p.owner} ?`); if (reason && reason.trim().length >= 3) run(() => platformService.rejectPayment(p.id, reason.trim()), 'Déclaration rejetée'); }}>Rejeter</Button></span>])} /></Card>}
      <Card><Table head={['Ferme', 'Formule', 'État', 'Échéance', 'Référence', 'Actions']} rows={d.farms.map((f) => {
        const s = f.subscription!;
        const open = (action: NonNullable<typeof target>['action']) => { setTarget({ id: s.id, farm: f.name, action }); setV({ plan: s.plan === 'discovery' ? 'standard' : s.plan, months: '12', reference: '' }); };
        return [<b key="n">{f.name}<span className="block text-xs font-normal text-muted">{f.owner}</span></b>, f.plan.name, <Badge key="s" tone={statusTone[s.status]}>{statusText[s.status]}</Badge>,
          s.until ? <Badge key="u" tone={s.until < new Date().toISOString().slice(0, 10) ? 'danger' : expiring(s.until) ? 'warn' : 'neutral'}>{fmtDate(s.until, { day: '2-digit', month: 'short', year: 'numeric' })}</Badge> : '—', s.reference,
          <span key="a" className="flex flex-wrap justify-end gap-1">
            <Button size="sm" onClick={() => open(s.plan === 'discovery' ? 'activate' : 'change')}>{s.plan === 'discovery' ? 'Activer' : 'Changer'}</Button>
            {s.plan !== 'discovery' && s.status !== 'terminated' && <Button size="sm" variant={s.status === 'expired' ? 'primary' : 'secondary'} onClick={() => open('extend')}>{s.status === 'expired' ? 'Réactiver (prolonger)' : 'Prolonger'}</Button>}
            {s.status === 'active' && <Button size="sm" variant="secondary" onClick={() => open('suspend')}>Suspendre</Button>}
            {s.status === 'suspended' && <Button size="sm" variant="secondary" onClick={() => open('resume')}>Reprendre</Button>}
            {s.status !== 'terminated' && <Button size="sm" variant="danger" onClick={() => open('terminate')}>Résilier</Button>}
          </span>];
      })} /></Card>
      <Card title="Historique récent" className="mt-4"><ul className="space-y-1.5 text-xs">{d.farms.flatMap((f) => f.subscription!.history.map((h) => ({ ...h, farm: f.name }))).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12).map((h, i) => <li key={i} className="flex gap-3"><span className="shrink-0 tabular-nums text-muted">{h.at}</span><span><b>{h.farm}</b> · {h.action}</span></li>)}</ul></Card>
      <Modal open={!!pay} onClose={() => setPay(null)} title={pay ? `Vérifier le paiement de ${pay.owner}` : ''}>
        {pay && <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await run(() => platformService.verifyPayment(pay.id, { receivedAmount: pay.amount, receivedReference: pay.reference, receivedFrom: pay.from }), 'Paiement vérifié, abonnement activé')) setPay(null); }}>
          <p className="text-sm text-muted">Saisissez ce que vous voyez dans Orange Money : le montant doit être égal au prix et l’identifiant de transaction n’avoir jamais servi.</p>
          <Field label="Montant reçu (F)"><input type="number" min="1" className="field" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} required /></Field>
          <Field label="Identifiant de la transaction"><input className="field" value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} required /></Field>
          <Field label="Numéro de l’expéditeur" hint="Facultatif"><input className="field" value={pay.from} onChange={(e) => setPay({ ...pay, from: e.target.value })} /></Field>
          <Button type="submit" className="w-full" loading={pending}>Confirmer et activer</Button>
        </form>}
      </Modal>
      <Modal open={!!target} onClose={() => setTarget(null)} title={target ? `${titles[target.action]} : ${target.farm}` : ''}>
        {target && <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await run(() => platformService.subscription(target.id, { action: target.action, ...v, months: Number(v.months) }), 'Abonnement mis à jour')) setTarget(null); }}>
          {['activate', 'change'].includes(target.action) && <Field label="Formule"><select className="field" value={v.plan} onChange={(e) => setV({ ...v, plan: e.target.value })}>{d.plans.map((p) => <option key={p.id} value={p.id}>{p.name} · {money(p.priceMonthly)}/mois</option>)}</select></Field>}
          {['activate', 'change', 'extend'].includes(target.action) && v.plan !== 'discovery' && <>
            <Field label="Durée (mois)"><input type="number" min="1" max="36" className="field" value={v.months} onChange={(e) => setV({ ...v, months: e.target.value })} /></Field>
            <Field label="Référence du paiement reçu" hint="Ex. reçu mobile money, numéro de facture."><input className="field" value={v.reference} onChange={(e) => setV({ ...v, reference: e.target.value })} required /></Field></>}
          {target.action === 'terminate' && <p className="rounded-xl bg-danger-soft p-3 text-sm">La ferme passera en consultation seulement. Les données sont conservées.</p>}
          <Button type="submit" variant={target.action === 'terminate' ? 'danger' : 'primary'} className="w-full" loading={pending}>Confirmer</Button>
        </form>}
      </Modal>
    </>
  )}</Loaded>;
}

function PlanEditor({ plan }: { plan: Plan }) {
  const { run, pending } = useAction();
  const [price, setPrice] = useState(plan.priceMonthly);
  const [limits, setLimits] = useState(plan.limits);
  const [features, setFeatures] = useState(plan.features);
  return (
    <Card title={`${planLabel[plan.id]}`} action={<Badge tone="primary">{money(price)}/mois</Badge>}>
      <Field label="Prix mensuel (F)"><input type="number" min="0" className="field" value={price} onChange={(e) => setPrice(Number(e.target.value))} /></Field>
      <div className="mt-3 grid grid-cols-2 gap-2">{(Object.keys(limitLabel) as (keyof Plan['limits'])[]).map((k) => <Field key={k} label={limitLabel[k]}><input type="number" min="0" className="field" value={limits[k]} onChange={(e) => setLimits({ ...limits, [k]: Number(e.target.value) })} /></Field>)}</div>
      <ul className="mt-3 space-y-1.5">{(Object.keys(featureLabel) as FeatureKey[]).map((k) => <li key={k}><label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={features[k]} onChange={(e) => setFeatures({ ...features, [k]: e.target.checked })} />{featureLabel[k]}</label></li>)}</ul>
      <Button className="mt-3 w-full" loading={pending} onClick={() => run(() => platformService.updatePlan(plan.id, { priceMonthly: price, limits, features }), 'Formule enregistrée')}>Enregistrer</Button>
    </Card>
  );
}

export function Plans() {
  return <Loaded>{(d) => (
    <>
      <PageHeader title="Formules" subtitle="Limites et fonctions de chaque formule. Les changements s’appliquent tout de suite aux fermes concernées." />
      <Card title="Comparatif"><Table head={['', ...d.plans.map((p) => p.name)]} rows={[
        ['Prix mensuel', ...d.plans.map((p) => money(p.priceMonthly))],
        ...(Object.keys(limitLabel) as (keyof Plan['limits'])[]).map((k) => [limitLabel[k], ...d.plans.map((p) => p.limits[k])]),
        ...(Object.keys(featureLabel) as FeatureKey[]).map((k) => [featureLabel[k], ...d.plans.map((p) => (p.features[k] ? <Check key={p.id} className="size-4 text-primary" aria-label="Inclus" /> : <X key={p.id} className="size-4 text-muted" aria-label="Non inclus" />))]),
      ]} /></Card>
      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">{d.plans.map((p) => <PlanEditor key={p.id + JSON.stringify(p)} plan={p} />)}</div>
    </>
  )}</Loaded>;
}
