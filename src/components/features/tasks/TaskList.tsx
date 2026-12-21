'use client';
import { useState } from 'react';
import { Plus, ListChecks } from 'lucide-react';
import { useFarm } from '@/context/FarmContext';
import { Button, Empty, PageHeader, Tabs } from '@/components/ui';
import { addDays, fmtDate, today } from '@/lib/date';
import { TaskRow } from './TaskRow';
import { NewTaskModal } from './NewTaskModal';

type View = 'today' | 'tomorrow' | 'week' | 'problems' | 'history';

export function TaskList() {
  const { tasks, batches, members, role } = useFarm();
  const [view, setView] = useState<View>('today');
  const [batchId, setBatch] = useState('');
  const [who, setWho] = useState('');
  const [creating, setCreating] = useState(false);
  const t = today();
  const filters: Record<View, (d: string, s: string) => boolean> = {
    today: (d) => d === t, tomorrow: (d) => d === addDays(t, 1), week: (d) => d >= t && d <= addDays(t, 6),
    problems: (d, s) => ['rejected', 'missed', 'postpone'].includes(s) && d >= addDays(t, -7), history: (d) => d < t,
  };
  const list = tasks.filter((x) => filters[view](x.date, x.status) && (!batchId || x.batchId === batchId) && (!who || x.assigneeId === who))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time) * (view === 'history' ? -1 : 1)).slice(0, 80);
  const days = [...new Set(list.map((x) => x.date))];

  return (
    <>
      <PageHeader title="Tâches" subtitle="Programmées par le protocole ou ajoutées à la main." actions={role !== 'agent' && <Button onClick={() => setCreating(true)}><Plus className="size-4" />Nouvelle tâche</Button>} />
      <Tabs value={view} onChange={setView} items={[{ id: 'today', label: 'Aujourd’hui' }, { id: 'tomorrow', label: 'Demain' }, { id: 'week', label: '7 jours' }, { id: 'problems', label: 'À suivre', count: tasks.filter((x) => filters.problems(x.date, x.status)).length }, { id: 'history', label: 'Historique' }]} />
      <div className="mb-4 grid grid-cols-2 gap-2 sm:flex">
        <select aria-label="Filtrer par lot" className="field sm:w-48" value={batchId} onChange={(e) => setBatch(e.target.value)}><option value="">Tous les lots</option>{batches.map((b) => <option key={b.id} value={b.id}>{b.code}</option>)}</select>
        <select aria-label="Filtrer par personne" className="field sm:w-56" value={who} onChange={(e) => setWho(e.target.value)}><option value="">Toute l’équipe</option>{members.map((m) => <option key={m.id} value={m.userId}>{m.user.name}</option>)}</select>
      </div>
      {!list.length && <Empty icon={<ListChecks className="size-8" />} title="Aucune tâche ici" />}
      <div className="space-y-5">
        {days.map((d) => (
          <section key={d}>
            {view !== 'today' && view !== 'tomorrow' && <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">{fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>}
            <div className="grid gap-2 lg:grid-cols-2">{list.filter((x) => x.date === d).map((x) => <TaskRow key={x.id} task={x} />)}</div>
          </section>
        ))}
      </div>
      <NewTaskModal open={creating} onClose={() => setCreating(false)} />
    </>
  );
}
