'use client';
import { useState } from 'react';
import { RotateCcw, Trophy } from 'lucide-react';
import { Button, Card, Progress, cx } from '@/components/ui';
import type { Guide } from '@/types';

export function Simulation({ simulation }: { simulation: NonNullable<Guide['simulation']> }) {
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [good, setGood] = useState(0);
  const step = simulation.steps[index];
  const restart = () => { setIndex(0); setPicked(null); setGood(0); };
  if (!step) return (
    <Card><div className="py-6 text-center"><Trophy className="mx-auto size-10 text-accent" /><p className="mt-2 text-lg font-extrabold">{good} bonne(s) décision(s) sur {simulation.steps.length}</p><p className="text-sm text-muted">{good === simulation.steps.length ? 'Parfait, vous avez les bons réflexes.' : 'Relisez le guide puis réessayez.'}</p><Button className="mt-4" onClick={restart}><RotateCcw className="size-4" />Rejouer</Button></div></Card>
  );
  return (
    <Card title={simulation.title} action={<span className="text-xs text-muted">Situation {index + 1}/{simulation.steps.length}</span>}>
      <Progress value={(index / simulation.steps.length) * 100} tone="accent" />
      <p key={index} className="animate-in my-4 rounded-2xl bg-accent-soft p-4 text-sm font-semibold">{step.situation}</p>
      <div className="space-y-2">
        {step.choices.map((c, i) => (
          <div key={c.label}>
            <button disabled={picked !== null} onClick={() => { setPicked(i); if (c.good) setGood(good + 1); }}
              className={cx('w-full rounded-xl border p-3 text-left text-sm font-medium disabled:cursor-default', picked === null ? 'border-line hover:border-primary hover:bg-primary-soft' : c.good ? 'border-primary bg-primary-soft' : picked === i ? 'border-danger bg-danger-soft' : 'border-line opacity-60')}>{c.label}</button>
            {picked === i && <p className={cx('animate-in mt-1 px-1 text-sm', c.good ? 'text-primary' : 'text-danger')}>{c.feedback}</p>}
          </div>
        ))}
      </div>
      {picked !== null && <Button className="mt-4 w-full" onClick={() => { setIndex(index + 1); setPicked(null); }}>{index + 1 < simulation.steps.length ? 'Situation suivante' : 'Voir le résultat'}</Button>}
    </Card>
  );
}
