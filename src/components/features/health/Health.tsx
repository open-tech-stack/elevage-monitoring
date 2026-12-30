'use client';
import { useState } from 'react';
import { Camera, Plus, Send, ShieldCheck, Syringe } from 'lucide-react';
import { useFarm } from '@/context/FarmContext';
import { useAuth } from '@/context/AuthContext';
import { useAction } from '@/hooks/useAction';
import { operationService } from '@/services/operation.service';
import { Badge, Button, Card, Empty, Field, Modal, PageHeader, Table, Tabs, cx } from '@/components/ui';
import { fmtDate, today } from '@/lib/date';
import { readPhoto } from '@/lib/files';
import { realMode } from '@/lib/api/config';
import { uploadFile } from '@/lib/api/real/media';
import { SecureImage } from '@/components/ui/SecureImage';
import type { Incident } from '@/types';
import { TaskRow } from '../tasks/TaskRow';
import { IncidentForm } from './IncidentForm';

export function IncidentCard({ incident }: { incident: Incident }) {
  const { batch, userName, role } = useFarm();
  const { me } = useAuth();
  const { run } = useAction();
  const [text, setText] = useState('');
  const [outcome, setOutcome] = useState('');
  const closed = incident.status === 'closed';
  const update = (input: Record<string, unknown>, ok?: string) => run(() => operationService.updateIncident(incident.id, input), ok);
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2"><Badge tone={closed ? 'neutral' : incident.severity === 'urgent' ? 'danger' : 'warn'}>{closed ? 'Clôturé' : incident.status === 'progress' ? 'En traitement' : 'Ouvert'}</Badge>
        <h3 className="font-bold">{incident.type} · {batch(incident.batchId)?.code ?? 'Ferme'}</h3><span className="text-xs text-muted">{fmtDate(incident.date)} {incident.time}</span></div>
      <ul className="mt-3 max-h-64 space-y-2 overflow-y-auto">
        {incident.messages.map((m, i) => (
          <li key={i} className={cx('w-fit max-w-[85%] rounded-2xl px-3 py-2 text-sm', m.by === me?.user.id ? 'ml-auto bg-primary-soft' : 'bg-surface-2')}>
            <p className="text-[10px] font-bold text-muted">{userName(m.by)} · {m.at}</p>{m.text}
            {m.photo && <SecureImage src={m.photo} alt="Photo jointe" className="mt-1 max-h-40 rounded-lg" />}
          </li>
        ))}
      </ul>
      {!closed && (
        <form className="mt-2 flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (text.trim() && await update({ message: text })) setText(''); }}>
          <label className="grid min-h-10 cursor-pointer place-items-center rounded-xl border border-line px-3 text-muted hover:text-primary" aria-label="Joindre une photo"><Camera className="size-4" /><input type="file" accept="image/*" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { const photo = await run(() => (realMode ? uploadFile(f, { farmId: incident.farmId, purpose: 'INCIDENT', refType: 'INCIDENT', refId: incident.id }) : readPhoto(f))); if (photo) update({ photo }, 'Photo envoyée'); } }} /></label>
          <input className="field" value={text} onChange={(e) => setText(e.target.value)} placeholder="Écrire un message…" aria-label="Message" />
          <Button type="submit" aria-label="Envoyer"><Send className="size-4" /></Button>
        </form>
      )}
      <ul className="mt-3 space-y-1">{incident.checklist.map((c, i) => <li key={c.label}><label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={c.done} disabled={closed} onChange={() => update({ toggle: i })} /><span className={c.done ? 'text-muted line-through' : ''}>{c.label}</span></label></li>)}</ul>
      {closed && incident.outcome && <p className="mt-2 rounded-lg bg-surface-2 p-2 text-sm"><b>Résultat :</b> {incident.outcome}</p>}
      {!closed && role !== 'agent' && (
        <div className="mt-3 flex flex-col gap-2 border-t border-line pt-3 sm:flex-row">
          {incident.status === 'open' && <Button variant="secondary" size="sm" onClick={() => update({ status: 'progress' }, 'Pris en charge')}>Prendre en charge</Button>}
          <input className="field sm:flex-1" placeholder="Résultat pour clôturer" value={outcome} onChange={(e) => setOutcome(e.target.value)} aria-label="Résultat" />
          <Button size="sm" onClick={() => update({ status: 'closed', outcome }, 'Incident clôturé')}>Clôturer</Button>
        </div>
      )}
    </Card>
  );
}

export function Health() {
  const { incidents, treatments, tasks, batches, batch, farm } = useFarm();
  const { run, pending } = useAction();
  const [tab, setTab] = useState<'incidents' | 'care' | 'treatments'>('incidents');
  const [creating, setCreating] = useState(false);
  const [treating, setTreating] = useState(false);
  const active = batches.filter((b) => b.status === 'active');
  const [t, setT] = useState({ batchId: '', product: '', prescriber: '', withdrawalDays: '7', note: '' });
  const set = (k: keyof typeof t) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setT({ ...t, [k]: e.target.value });
  const open = incidents.filter((i) => i.status !== 'closed');
  const care = tasks.filter((x) => x.category === 'health' && x.date >= today()).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 10);
  return (
    <>
      <PageHeader title="Santé et incidents" subtitle="L’application rappelle et trace. Elle ne prescrit jamais." actions={<><Button variant="danger" onClick={() => setCreating(true)}><Plus className="size-4" />Signaler</Button><Button onClick={() => setTreating(true)}><Syringe className="size-4" />Traitement</Button></>} />
      <Tabs value={tab} onChange={setTab} items={[{ id: 'incidents', label: 'Incidents', count: open.length }, { id: 'care', label: 'Soins prévus' }, { id: 'treatments', label: 'Traitements' }]} />
      {tab === 'incidents' && (incidents.length ? <div className="grid items-start gap-4 lg:grid-cols-2">{[...incidents].sort((a, b) => Number(a.status === 'closed') - Number(b.status === 'closed')).map((i) => <IncidentCard key={i.id} incident={i} />)}</div> : <Empty icon={<ShieldCheck className="size-8" />} title="Aucun incident" />)}
      {tab === 'care' && (care.length ? <div className="grid gap-2 lg:grid-cols-2">{care.map((x) => <TaskRow key={x.id} task={x} showDate />)}</div> : <Empty title="Aucun soin programmé dans les prochaines semaines" />)}
      {tab === 'treatments' && <Card><Table head={['Date', 'Lot', 'Produit', 'Prescripteur', 'Vente possible']} rows={treatments.map((x) => [fmtDate(x.date), batch(x.batchId)?.code, x.product, x.prescriber, <Badge key="b" tone={x.withdrawalUntil >= today() ? 'warn' : 'primary'}>{x.withdrawalUntil >= today() ? `après le ${fmtDate(x.withdrawalUntil)}` : 'Oui'}</Badge>])} empty="Aucun traitement enregistré." /></Card>}
      <Modal open={creating} onClose={() => setCreating(false)} title="Signaler un problème"><IncidentForm onDone={() => setCreating(false)} /></Modal>
      <Modal open={treating} onClose={() => setTreating(false)} title="Enregistrer un traitement">
        <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await run(() => operationService.addTreatment(farm.id, { ...t, batchId: t.batchId || active[0]?.id }), 'Traitement enregistré')) setTreating(false); }}>
          <Field label="Lot"><select className="field" value={t.batchId || active[0]?.id} onChange={set('batchId')}>{active.map((b) => <option key={b.id} value={b.id}>{b.code} · {b.building}</option>)}</select></Field>
          <Field label="Produit (selon l’ordonnance)"><input className="field" value={t.product} onChange={set('product')} required /></Field>
          <Field label="Prescripteur"><input className="field" value={t.prescriber} onChange={set('prescriber')} required /></Field>
          <Field label="Délai d’attente avant vente (jours)" hint="Indiqué sur l’ordonnance ou la notice."><input type="number" min="0" className="field" value={t.withdrawalDays} onChange={set('withdrawalDays')} /></Field>
          <Field label="Note"><input className="field" value={t.note} onChange={set('note')} /></Field>
          <Button type="submit" className="w-full" loading={pending}>Enregistrer</Button>
        </form>
      </Modal>
    </>
  );
}
