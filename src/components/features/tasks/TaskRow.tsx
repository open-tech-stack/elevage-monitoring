'use client';
import Link from 'next/link';
import { AlertTriangle, Check, ChevronRight, Droplets, Eraser, HeartPulse, Scale, ShoppingBag, Utensils, Eye, Circle } from 'lucide-react';
import type { Task, TaskCategory } from '@/types';
import { useFarm } from '@/context/FarmContext';
import { statusMeta } from '@/config/labels';
import { Badge, cx } from '@/components/ui';
import { fmtDate, nowTime, today } from '@/lib/date';

export const categoryIcon: Record<TaskCategory, typeof Circle> = { feeding: Utensils, water: Droplets, health: HeartPulse, cleaning: Eraser, weighing: Scale, control: Eye, sale: ShoppingBag, other: Circle };

export function isLate(task: Task, afterHours: number) {
  if (task.status !== 'todo') return false;
  if (task.date < today()) return true;
  if (task.date > today()) return false;
  const [h, m] = task.time.split(':').map(Number);
  const [nh, nm] = nowTime().split(':').map(Number);
  return nh * 60 + nm > h * 60 + m + afterHours * 60;
}

export function TaskRow({ task, showDate, showWho = true }: { task: Task; showDate?: boolean; showWho?: boolean }) {
  const { base, batch, userName, farm } = useFarm();
  const Icon = task.status === 'done' ? Check : categoryIcon[task.category];
  const late = isLate(task, farm.settings.lateAfterHours);
  const meta = statusMeta[task.status];
  return (
    <Link href={`${base}/tasks/${encodeURIComponent(task.id)}`} className="group flex items-center gap-3 rounded-xl border border-line bg-surface p-3 hover:border-primary hover:shadow-sm">
      <span className={cx('grid size-10 shrink-0 place-items-center rounded-xl', task.status === 'done' ? 'bg-primary-soft text-primary' : task.critical ? 'bg-danger-soft text-danger' : 'bg-surface-2 text-muted')}><Icon className="size-5" /></span>
      <span className="min-w-0 flex-1">
        <span className={cx('flex items-center gap-1.5 text-sm font-semibold', task.status === 'done' && 'text-muted')}>
          {task.critical && <AlertTriangle className="size-3.5 shrink-0 text-danger" aria-label="Critique" />}<span className="truncate">{task.title}</span>
        </span>
        <span className="block truncate text-xs text-muted">{showDate ? `${fmtDate(task.date)} · ` : ''}{task.time} · {batch(task.batchId)?.code ?? 'Ferme'}{showWho ? ` · ${userName(task.assigneeId)}` : ''}{task.plannedKg ? ` · ${task.plannedKg} kg` : ''}</span>
      </span>
      <Badge tone={late ? 'warn' : meta.tone}>{late ? 'En retard' : meta.label}</Badge>
      <ChevronRight className="hidden size-4 shrink-0 text-muted group-hover:translate-x-0.5 sm:block" />
    </Link>
  );
}
