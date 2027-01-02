'use client';
import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft, Lock, Plus } from 'lucide-react';
import { useFarm } from '@/context/FarmContext';
import { useAction } from '@/hooks/useAction';
import { farmService } from '@/services/farm.service';
import { Badge, Button, Card, Empty, PageHeader, Stat, Table, Tabs } from '@/components/ui';
import { batchStats, forecast, withdrawalFor } from '@/lib/calc';
import { addDays, fmtDate, money, num, today } from '@/lib/date';
import { eventLabel, speciesLabel } from '@/config/labels';
import { BatchCharts } from './BatchCharts';
import { BatchSettings } from './BatchSettings';
import { EventModal } from './EventModal';
import { TaskRow } from '../tasks/TaskRow';

type Tab = 'overview' | 'journal' | 'tasks' | 'protocol' | 'money' | 'settings';

export function BatchDetail({ id }: { id: string }) {
  const { batches, events, tasks, treatments, transactions, template, userName, role, base } = useFarm();
  const { run } = useAction();
  const [tab, setTab] = useState<Tab>('overview');
  const [adding, setAdding] = useState(false);
  const batch = batches.find((b) => b.id === id);
  if (!batch) return <Empty title="Lot introuvable dans votre périmètre"><Link href={`${base}/batches`} className="underline">Retour aux lots</Link></Empty>;
  const tpl = template(batch.species);
  const s = batchStats(batch, events, tpl);
  const closed = batch.status === 'closed';
  const until = withdrawalFor(batch.id, treatments);
  const own = events.filter((e) => e.batchId === batch.id).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  const tx = transactions.filter((t) => t.batchId === batch.id);
  const f = forecast(batch);
  const phase = [...tpl.feeding].reverse().find((p) => p.fromDay <= s.day) ?? tpl.feeding[0];

  return (
    <>
      <Link href={`${base}/batches`} className="mb-3 flex items-center gap-1 text-sm font-semibold text-muted hover:text-fg"><ArrowLeft className="size-4" />Lots</Link>
      <PageHeader title={`${batch.code} · ${batch.name}`} subtitle={`${[speciesLabel[batch.species], batch.building].filter(Boolean).join(' · ')} · démarré le ${fmtDate(batch.startDate, { day: 'numeric', month: 'long' })}`}
        actions={!closed && <>
          <Button onClick={() => setAdding(true)}><Plus className="size-4" />Saisir</Button>
          {role === 'admin' && <Button variant="secondary" onClick={() => confirm(`Clôturer ${batch.code} ? Les tâches à venir seront supprimées.`) && run(() => farmService.closeBatch(batch.id), 'Lot clôturé')}><Lock className="size-4" />Clôturer</Button>}
        </>} />
      {until && <p className="mb-4 rounded-xl border border-warn/40 bg-warn-soft p-3 text-sm font-semibold">Vente bloquée jusqu’au {fmtDate(until)} (délai d’attente d’un traitement).</p>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Présents" value={num(s.present)} hint={`${num(s.initial)} au départ · ${s.deaths} morts · ${s.sold} vendus`} />
        <Stat label="Mortalité" value={`${num(batch.summary?.mortalityPct ?? s.mortalityPct, 1)} %`} hint={`${s.sick} malade(s) signalé(s)`} />
        <Stat label="Poids moyen" value={`${num(s.weightG)} g`} hint={closed ? 'Poids final' : !s.weighed ? `Pas encore pesé · objectif ${num(s.targetG)} g` : `Objectif ${num(s.targetG)} g (${s.gapPct >= 0 ? '+' : ''}${num(s.gapPct, 1)} %)`} />
        {closed ? <Stat label="Indice de consommation" value={num(batch.summary?.fcr ?? 0, 2)} /> : <Stat label={`Jour ${s.day} sur ${batch.params.saleDay}`} value={fmtDate(s.saleDate)} hint="Sortie prévue" />}
      </div>
      <div className="mt-4">
        <Tabs value={tab} onChange={setTab} items={[{ id: 'overview', label: 'Courbes' }, { id: 'journal', label: 'Journal' }, { id: 'tasks', label: 'Tâches' }, { id: 'protocol', label: 'Protocole' },
          ...(role === 'admin' ? [{ id: 'money' as Tab, label: 'Argent' }, ...(closed ? [] : [{ id: 'settings' as Tab, label: 'Réglages' }])] : [])]} />
      </div>
      {tab === 'overview' && <BatchCharts batch={batch} />}
      {tab === 'journal' && <Card><Table head={['Date', 'Type', 'Détail', 'Par']} empty="Aucune saisie." rows={own.slice(0, 60).map((e) => [
        `${fmtDate(e.date)} ${e.time}`, <Badge key="t" tone={e.type === 'death' || e.type === 'sick' ? 'danger' : 'neutral'}>{eventLabel[e.type]}</Badge>,
        [e.type === 'feeding' ? `${e.quantity} kg` : e.type === 'weighing' ? `${e.data?.weightG} g (sur ${e.quantity})` : e.type === 'water' ? `${e.data?.temp} °C · pH ${e.data?.ph} · O₂ ${e.data?.o2}` : e.quantity || '', e.note].filter(Boolean).join(' · '), userName(e.by),
      ])} /></Card>}
      {tab === 'tasks' && <div className="grid gap-2 lg:grid-cols-2">{tasks.filter((t) => t.batchId === batch.id && t.date >= addDays(today(), -2) && t.date <= addDays(today(), 3)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).map((t) => <TaskRow key={t.id} task={t} showDate />)}</div>}
      {tab === 'protocol' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title={`Phase actuelle : ${phase.label}`}><p className="text-sm">{phase.detail}</p>{s.rationKg !== undefined && !closed && <p className="mt-3 rounded-xl bg-accent-soft p-3 text-sm font-semibold text-accent">Ration indicative : {num(s.rationKg, 1)} kg par jour pour {num(s.biomassKg)} kg de biomasse.</p>}
            <h3 className="mt-4 text-xs font-bold text-muted">Règles</h3><ul className="mt-1 list-disc space-y-1 pl-5 text-sm">{tpl.rules.map((r) => <li key={r}>{r}</li>)}</ul></Card>
          <Card title="Étapes du cycle"><ol className="space-y-2 border-l-2 border-line pl-4">{tpl.schedule.filter((x) => !x.everyDays).sort((a, b) => a.day - b.day).map((x) => <li key={x.key} className="relative text-sm"><i className={`absolute -left-[21px] top-1.5 size-2.5 rounded-full ${x.day <= s.day ? 'bg-primary' : 'bg-line'}`} /><b className="tabular-nums">J{x.day}</b> · {x.title}</li>)}</ol></Card>
        </div>
      )}
      {tab === 'money' && role === 'admin' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Dépensé" value={money(tx.filter((t) => t.type === 'expense').reduce((a, t) => a + t.amount, 0))} />
            <Stat label="Vendu" value={money(tx.filter((t) => t.type === 'income').reduce((a, t) => a + t.amount, 0))} />
            {!closed && <><Stat label="Marge prévue" value={money(f.margin)} /><Stat label="Seuil de prix" value={money(f.breakEven)} hint={batch.species === 'catfish' ? 'par kg' : 'par kg vif'} /></>}
            {closed && <Stat label="Marge réelle" value={money(batch.summary?.margin ?? 0)} />}
          </div>
          <Card><Table head={['Date', 'Libellé', 'Montant']} rows={tx.map((t) => [fmtDate(t.date), t.label, <b key="m" className={t.type === 'income' ? 'text-primary' : ''}>{t.type === 'income' ? '+' : '−'} {money(t.amount)}</b>])} empty="Aucune écriture liée à ce lot." /></Card>
        </div>
      )}
      {tab === 'settings' && role === 'admin' && !closed && <BatchSettings batch={batch} />}
      <EventModal batch={batch} open={adding} onClose={() => setAdding(false)} />
    </>
  );
}
