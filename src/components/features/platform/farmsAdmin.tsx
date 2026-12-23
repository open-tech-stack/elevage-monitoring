'use client';
import Link from 'next/link';
import { use, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useAction } from '@/hooks/useAction';
import { platformService } from '@/services/platform.service';
import { Badge, Button, Card, Empty, Field, Modal, PageHeader, Progress, Stat, Table } from '@/components/ui';
import { roleLabel, speciesLabel } from '@/config/labels';
import { fmtDate } from '@/lib/date';
import { Loaded, statusText, statusTone } from './common';

export function FarmsAdmin() {
  return <Loaded>{(d) => (
    <>
      <PageHeader title="Fermes" subtitle="Détail d’usage et de progression. Aucune donnée financière n’est visible ici." />
      <Card><Table head={['Ferme', 'Propriétaire', 'Élevages', 'Formule', 'Équipe', 'Dernière activité', 'État']} rows={d.farms.map((f) => [<Link key="n" href={`/platform/farms/${f.id}`} className="font-bold hover:underline">{f.name}<span className="block text-xs font-normal text-muted">{f.region}</span></Link>, f.owner,
        f.species.map((s) => speciesLabel[s]).join(', '), f.plan.name, f.members.length, f.lastActivity ?? '—', <Badge key="s" tone={f.locked ? 'danger' : 'primary'}>{f.status === 'suspended' ? 'Suspendue' : f.locked ? 'Verrouillée' : 'Active'}</Badge>])} /></Card>
    </>
  )}</Loaded>;
}

export function FarmDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { run, pending } = useAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  return <Loaded>{(d) => {
    const f = d.farms.find((x) => x.id === id);
    if (!f) return <Empty title="Ferme introuvable" />;
    const suspended = f.status === 'suspended';
    return (
      <>
        <Link href="/platform/farms" className="mb-3 flex items-center gap-1 text-sm font-semibold text-muted hover:text-fg"><ArrowLeft className="size-4" />Fermes</Link>
        <PageHeader title={f.name} subtitle={`${f.region} · propriétaire : ${f.owner}`} actions={suspended ? <Button onClick={() => run(() => platformService.updateFarm(f.id, { status: 'active' }), 'Ferme réactivée')}>Réactiver la ferme</Button> : <Button variant="danger" onClick={() => { setReason(''); setOpen(true); }}>Suspendre la ferme</Button>} />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Formule" value={f.plan.name} hint={f.subscription ? statusText[f.subscription.status] : ''} />
          <Stat label="Tâches validées (7 j)" value={f.tasksTotal ? `${Math.round((f.tasksDone / f.tasksTotal) * 100)} %` : '—'} hint={`${f.tasksDone}/${f.tasksTotal}`} />
          <Stat label="Questions IA ce mois" value={`${f.aiUsed}/${f.aiQuota}`} hint={<Progress value={(f.aiUsed / f.aiQuota) * 100} tone="accent" />} />
          <Stat label="Alertes" value={f.openIncidents + f.lowStock} hint={`${f.openIncidents} incident(s) · ${f.lowStock} stock bas`} />
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card title="Équipe"><Table head={['Nom', 'Rôle']} rows={f.members.map((m) => [m.name, roleLabel[m.role]])} /></Card>
          <Card title="Lots"><Table head={['Lot', 'Élevage', 'État']} rows={f.batches.map((b) => [b.code, speciesLabel[b.species], <Badge key="s" tone={b.status === 'active' ? 'primary' : 'neutral'}>{b.status === 'active' ? 'En cours' : 'Clôturé'}</Badge>])} /></Card>
        </div>
        <p className="mt-3 text-xs text-muted">Dernière activité : {f.lastActivity ? fmtDate(f.lastActivity.slice(0, 10), { day: 'numeric', month: 'long' }) : 'aucune'}. Abonnement : <Link href="/platform/subscriptions" className="underline">gérer</Link>.</p>
        <Modal open={open} onClose={() => setOpen(false)} title="Suspendre la ferme">
          <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await run(() => platformService.updateFarm(f.id, { status: 'suspended', reason }), 'Ferme suspendue')) setOpen(false); }}>
            <p className="text-sm text-muted">Toute écriture est bloquée ; les données restent consultables.</p>
            <Field label="Motif"><input className="field" value={reason} onChange={(e) => setReason(e.target.value)} required /></Field>
            <Button type="submit" variant="danger" className="w-full" loading={pending}>Suspendre</Button>
          </form>
        </Modal>
      </>
    );
  }}</Loaded>;
}
