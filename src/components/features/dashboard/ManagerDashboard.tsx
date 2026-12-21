'use client';
import Link from 'next/link';
import { AlertTriangle, ClipboardCheck, Layers, Skull, Package, Wallet } from 'lucide-react';
import { useFarm } from '@/context/FarmContext';
import { useAuth } from '@/context/AuthContext';
import { Card, LinkButton, PageHeader, Progress, ScoreRing, Stat } from '@/components/ui';
import { batchStats, farmScore, finance, forecast, stockDays } from '@/lib/calc';
import { fmtDate, money, num, today } from '@/lib/date';
import { TaskRow } from '../tasks/TaskRow';
import { BatchCard } from '../batches/BatchCard';
import { TasksChart } from './TasksChart';

export function ManagerDashboard() {
  const { farm, batches, events, tasks, stock, incidents, transactions, role, base, template } = useFarm();
  const { me } = useAuth();
  const active = batches.filter((b) => b.status === 'active');
  const stats = active.map((b) => ({ b, s: batchStats(b, events, template(b.species)) }));
  const score = farmScore(tasks, batches, events, stock);
  const todayTasks = tasks.filter((t) => t.date === today()).sort((a, b) => a.time.localeCompare(b.time));
  const done = todayTasks.filter((t) => t.status === 'done').length;
  const toReview = tasks.filter((t) => t.status === 'submitted' || t.status === 'postpone').length;
  const open = incidents.filter((i) => i.status !== 'closed');
  const low = stock.filter((s) => stockDays(s) < farm.settings.lowStockDays);
  const money_ = finance(transactions);
  const next = todayTasks.filter((t) => t.status !== 'done').slice(0, 5);

  return (
    <>
      <PageHeader title={`Bonjour ${me?.user.name.split(' ')[0]}`} subtitle={`${farm.name} · ${fmtDate(today(), { weekday: 'long', day: 'numeric', month: 'long' })}`}
        actions={<><LinkButton href={`${base}/validations`} variant={toReview ? 'primary' : 'secondary'}><ClipboardCheck className="size-4" />{toReview} à valider</LinkButton></>} />
      {(open.length > 0 || low.length > 0) && (
        <div className="mb-4 space-y-2">
          {open.map((i) => <Link key={i.id} href={`${base}/health`} className="animate-in flex items-center gap-3 rounded-xl border border-danger/40 bg-danger-soft p-3 text-sm font-semibold"><AlertTriangle className="size-4 shrink-0 text-danger" />Incident ouvert : {i.type} {batches.find((b) => b.id === i.batchId)?.code} ({i.time}) — voir</Link>)}
          {low.map((s) => <Link key={s.id} href={`${base}/stock`} className="animate-in flex items-center gap-3 rounded-xl border border-warn/40 bg-warn-soft p-3 text-sm font-semibold"><Package className="size-4 shrink-0 text-warn" />{s.name} : environ {stockDays(s)} jour(s) restants</Link>)}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Sujets présents" value={num(stats.reduce((a, x) => a + x.s.present, 0))} hint={`${active.length} lot(s) actif(s)`} icon={<Layers className="size-4" />} tone="primary" />
        <Stat label="Mortalité cumulée" value={num(stats.reduce((a, x) => a + x.s.deaths, 0))} hint={stats.map((x) => `${x.b.code} ${num(x.s.mortalityPct, 1)} %`).join(' · ')} icon={<Skull className="size-4" />} tone="danger" />
        <Stat label="Tâches du jour" value={`${done}/${todayTasks.length}`} hint={<Progress value={todayTasks.length ? (done / todayTasks.length) * 100 : 0} />} icon={<ClipboardCheck className="size-4" />} tone="info" />
        {role === 'admin'
          ? <Stat label="Solde de caisse" value={money(money_.balance)} hint={money_.receivable ? `${money(money_.receivable)} à recevoir` : 'Rien à recevoir'} icon={<Wallet className="size-4" />} tone="accent" />
          : <Stat label="Incidents ouverts" value={open.length} icon={<AlertTriangle className="size-4" />} tone="warn" />}
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="Score de la ferme">
          <div className="flex items-center gap-4"><ScoreRing value={score.total} />
            <ul className="flex-1 space-y-2 text-xs">{score.parts.map((p) => <li key={p.label}><div className="mb-0.5 flex justify-between"><span>{p.label}</span><b>{p.value}/{p.max}</b></div><Progress value={(p.value / p.max) * 100} tone={p.value / p.max < 0.6 ? 'warn' : 'primary'} /></li>)}</ul>
          </div>
        </Card>
        <Card title="Tâches des 7 derniers jours" className="lg:col-span-2"><TasksChart /></Card>
      </div>
      <h2 className="mb-2 mt-6 text-sm font-bold">Lots en cours</h2>
      <div className="grid gap-3 md:grid-cols-2">{active.map((b) => <BatchCard key={b.id} batch={b} />)}</div>
      {role === 'admin' && (
        <Card title="Marge prévue à la fin des cycles" className="mt-4" action={<Link href={`${base}/simulator`} className="text-xs font-semibold text-primary">Ouvrir le simulateur</Link>}>
          <div className="grid gap-3 sm:grid-cols-2">{active.map((b) => { const f = forecast(b); return <div key={b.id} className="rounded-xl bg-surface-2 p-3"><p className="text-xs text-muted">{b.code} · vente le {fmtDate(batchStats(b, events, template(b.species)).saleDate)}</p><p className={`text-lg font-extrabold ${f.margin >= 0 ? 'text-primary' : 'text-danger'}`}>{money(f.margin)}</p><p className="text-xs text-muted">Recettes {money(f.revenue)} − charges {money(f.costs)}</p></div>; })}</div>
          <p className="mt-2 text-xs text-muted">Estimation selon vos hypothèses, non garantie.</p>
        </Card>
      )}
      <div className="mt-4 flex items-center justify-between"><h2 className="text-sm font-bold">À faire aujourd’hui</h2><Link href={`${base}/tasks`} className="text-xs font-semibold text-primary">Tout voir</Link></div>
      <div className="mt-2 grid gap-2 lg:grid-cols-2">{next.length ? next.map((t) => <TaskRow key={t.id} task={t} />) : <p className="text-sm text-muted">Tout est fait.</p>}</div>
    </>
  );
}
