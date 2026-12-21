'use client';
import { useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useFarm } from '@/context/FarmContext';
import { Button, Card, PageHeader, cx } from '@/components/ui';
import { addDays, fmtDate, iso, today } from '@/lib/date';
import { TaskRow } from './TaskRow';
import { NewTaskModal } from './NewTaskModal';

export function CalendarView() {
  const { tasks } = useFarm();
  const t = today();
  const [selected, setSelected] = useState(t);
  const [month, setMonth] = useState(t.slice(0, 7));
  const [creating, setCreating] = useState(false);
  const first = new Date(`${month}-01T12:00:00`);
  const start = addDays(iso(first), -((first.getDay() + 6) % 7));
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const shift = (n: number) => { const d = new Date(first); d.setMonth(d.getMonth() + n); setMonth(iso(d).slice(0, 7)); };
  const list = tasks.filter((x) => x.date === selected).sort((a, b) => a.time.localeCompare(b.time));
  return (
    <>
      <PageHeader title="Calendrier" subtitle="Cliquez sur un jour pour voir son programme." actions={<Button onClick={() => setCreating(true)}><Plus className="size-4" />Ajouter</Button>} />
      <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
        <Card title={<span className="capitalize">{fmtDate(`${month}-15`, { month: 'long', year: 'numeric' })}</span>} action={<div className="flex gap-1"><Button size="sm" variant="secondary" onClick={() => shift(-1)} aria-label="Mois précédent"><ChevronLeft className="size-4" /></Button><Button size="sm" variant="secondary" onClick={() => shift(1)} aria-label="Mois suivant"><ChevronRight className="size-4" /></Button></div>}>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-muted">{['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <span key={i}>{d}</span>)}</div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {cells.map((d) => {
              const day = tasks.filter((x) => x.date === d);
              const dots = [day.some((x) => x.status === 'done') && 'bg-primary', day.some((x) => x.critical && x.status !== 'done') && 'bg-danger', day.some((x) => x.status === 'todo' || x.status === 'submitted') && 'bg-accent'].filter(Boolean) as string[];
              return (
                <button key={d} onClick={() => setSelected(d)} aria-pressed={d === selected} aria-label={`${fmtDate(d)} : ${day.length} tâches`}
                  className={cx('flex aspect-square flex-col items-center justify-center rounded-lg border text-sm sm:aspect-[5/4]', d === selected ? 'border-primary bg-primary-soft font-bold' : 'border-transparent hover:bg-surface-2', !d.startsWith(month) && 'opacity-35', d === t && 'ring-1 ring-primary')}>
                  {Number(d.slice(8))}
                  <span className="flex h-1.5 gap-0.5">{dots.map((c) => <i key={c} className={cx('size-1.5 rounded-full', c)} />)}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-muted">Vert : validé · Orange : prévu · Rouge : critique. Le protocole est généré environ 3 semaines à l’avance.</p>
        </Card>
        <div>
          <h2 className="mb-2 text-sm font-bold capitalize">{fmtDate(selected, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
          <div className="space-y-2">{list.length ? list.map((x) => <TaskRow key={x.id} task={x} />) : <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">Rien de prévu.</p>}</div>
        </div>
      </div>
      <NewTaskModal key={selected} open={creating} onClose={() => setCreating(false)} date={selected < t ? t : selected} />
    </>
  );
}
