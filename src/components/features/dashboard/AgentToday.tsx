'use client';
import Link from 'next/link';
import { Megaphone, PartyPopper } from 'lucide-react';
import { useFarm } from '@/context/FarmContext';
import { useAuth } from '@/context/AuthContext';
import { Card, Empty, LinkButton, PageHeader, Progress } from '@/components/ui';
import { fmtDate, today } from '@/lib/date';
import { TaskRow } from '../tasks/TaskRow';

export function AgentToday() {
  const { tasks, base, farm } = useFarm();
  const { me } = useAuth();
  const mine = tasks.filter((t) => t.assigneeId === me?.user.id);
  const day = mine.filter((t) => t.date === today()).sort((a, b) => a.time.localeCompare(b.time));
  const redo = mine.filter((t) => t.status === 'rejected');
  const todo = day.filter((t) => t.status === 'todo');
  const waiting = day.filter((t) => t.status === 'submitted' || t.status === 'postpone');
  const done = day.filter((t) => t.status === 'done');
  const sent = day.length - todo.length - day.filter((t) => t.status === 'rejected').length;
  const block = (title: string, list: typeof day) => list.length > 0 && (
    <section className="mt-5"><h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">{title} ({list.length})</h2><div className="space-y-2">{list.map((t) => <TaskRow key={t.id} task={t} showWho={false} />)}</div></section>
  );
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={`Bonjour ${me?.user.name.split(' ')[0]}`} subtitle={`${farm.name} · ${fmtDate(today(), { weekday: 'long', day: 'numeric', month: 'long' })}`} />
      <Card>
        <div className="flex items-end justify-between"><p className="text-sm font-semibold">Ma journée</p><p className="text-2xl font-extrabold tabular-nums">{sent}<span className="text-base text-muted">/{day.length}</span></p></div>
        <div className="mt-2"><Progress value={day.length ? (sent / day.length) * 100 : 0} /></div>
        <LinkButton href={`${base}/report`} variant="danger" className="mt-4 w-full" size="lg"><Megaphone className="size-5" />Signaler un problème</LinkButton>
      </Card>
      {block('À refaire', redo)}
      {block('À faire', todo)}
      {block('Envoyées, en attente', waiting)}
      {block('Validées', done)}
      {!todo.length && !redo.length && <div className="mt-5"><Empty icon={<PartyPopper className="size-8" />} title="Tout est fait pour le moment">Revenez plus tard ou consultez <Link href={`${base}/guides`} className="font-semibold text-primary underline">les guides</Link>.</Empty></div>}
    </div>
  );
}
