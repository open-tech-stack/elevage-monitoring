'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import Link from 'next/link';
import { Bell, Bot, History as HistoryIcon, LogOut } from 'lucide-react';
import { useFarm } from '@/context/FarmContext';
import { useAuth } from '@/context/AuthContext';
import { Button, Card, Empty, PageHeader, Stat, Tabs } from '@/components/ui';
import { IncidentForm } from '../health/IncidentForm';
import { IncidentCard } from '../health/Health';
import { TaskRow } from '../tasks/TaskRow';
import { AccountCard } from './Settings';
import { fmtDate, money, today, addDays } from '@/lib/date';

export function Report() {
  const { incidents, base } = useFarm();
  const router = useRouter();
  const [tab, setTab] = useState<'new' | 'follow'>('new');
  const open = incidents.filter((i) => i.status !== 'closed');
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Signaler un problème" subtitle="Votre responsable est averti tout de suite." />
      <Tabs value={tab} onChange={setTab} items={[{ id: 'new', label: 'Nouveau' }, { id: 'follow', label: 'Suivi', count: open.length }]} />
      {tab === 'new' ? <Card><IncidentForm onDone={() => setTab('follow')} /></Card> : <div className="space-y-3">{incidents.length ? incidents.map((i) => <IncidentCard key={i.id} incident={i} />) : <Empty title="Aucun signalement" />}</div>}
      <button onClick={() => router.push(base)} className="mt-4 text-sm font-semibold text-muted underline">Retour à ma journée</button>
    </div>
  );
}
export function History() {
  const { tasks } = useFarm();
  const { me } = useAuth();
  const past = tasks.filter((t) => t.assigneeId === me?.user.id && t.date <= today() && t.status !== 'todo').sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)).slice(0, 60);
  const days = [...new Set(past.map((t) => t.date))];
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Historique" subtitle="Vos tâches passées." />
      {!past.length && <Empty title="Aucune tâche passée" />}
      {days.map((d) => <section key={d} className="mb-4"><h2 className="mb-2 text-xs font-bold uppercase text-muted">{fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' })}</h2><div className="space-y-2">{past.filter((t) => t.date === d).map((t) => <TaskRow key={t.id} task={t} showWho={false} />)}</div></section>)}
    </div>
  );
}

export function Me() {
  const { payslips, tasks, base } = useFarm();
  const { me, logout } = useAuth();
  const router = useRouter();
  const week = tasks.filter((t) => t.assigneeId === me?.user.id && t.date > addDays(today(), -7) && t.date <= today());
  const slip = payslips[0];
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="Moi" />
      <div className="grid grid-cols-2 gap-3"><Stat label="Tâches validées (7 j)" value={`${week.filter((t) => t.status === 'done').length}/${week.length}`} /><Stat label="Ratées (7 j)" value={week.filter((t) => t.status === 'missed').length} /></div>
      {slip && <Card title={`Ma paie · ${fmtDate(`${slip.month}-15`, { month: 'long' })}`}>
        <dl className="space-y-1 text-sm">{[['Salaire', slip.salary], ['Prime', slip.bonus], ['Avance déjà reçue', -slip.advance]].map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-muted">{k}</dt><dd>{money(v as number)}</dd></div>)}<div className="flex justify-between border-t border-line pt-2 font-extrabold"><dt>{slip.paid ? 'Payé' : 'À recevoir'}</dt><dd>{money(slip.salary + slip.bonus - slip.advance)}</dd></div></dl>
      </Card>}
      <nav className="grid grid-cols-3 gap-2">{[['history', 'Historique', HistoryIcon], ['assistant', 'Assistant', Bot], ['notifications', 'Alertes', Bell]].map(([path, label, Icon]) => { const I = Icon as typeof Bell; return <Link key={path as string} href={`${base}/${path}`} className="flex flex-col items-center gap-1 rounded-2xl border border-line bg-surface p-4 text-xs font-semibold hover:border-primary"><I className="size-5 text-primary" />{label as string}</Link>; })}</nav>
      <AccountCard />
      <Button variant="secondary" className="w-full" onClick={() => { logout(); router.replace('/login'); }}><LogOut className="size-4" />Se déconnecter</Button>
    </div>
  );
}
