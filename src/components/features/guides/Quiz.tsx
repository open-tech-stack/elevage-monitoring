'use client';
import { useState } from 'react';
import { Button, Card, cx } from '@/components/ui';
import type { Guide } from '@/types';

export function Quiz({ quiz, onFinish }: { quiz: Guide['quiz']; onFinish: (score: number) => void }) {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [checked, setChecked] = useState(false);
  const score = Math.round((quiz.filter((q, i) => answers[i] === q.answer).length / quiz.length) * 100);
  return (
    <div className="space-y-3">
      {quiz.map((q, i) => (
        <Card key={q.question} title={`${i + 1}. ${q.question}`}>
          <div className="space-y-2">{q.options.map((o, j) => (
            <label key={o} className={cx('flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm', checked && j === q.answer ? 'border-primary bg-primary-soft' : checked && answers[i] === j ? 'border-danger bg-danger-soft' : answers[i] === j ? 'border-primary' : 'border-line hover:bg-surface-2')}>
              <input type="radio" name={`q${i}`} className="accent-[var(--primary)]" checked={answers[i] === j} disabled={checked} onChange={() => setAnswers({ ...answers, [i]: j })} />{o}
            </label>
          ))}</div>
          {checked && <p className="animate-in mt-2 text-sm text-muted">{q.explain}</p>}
        </Card>
      ))}
      {checked
        ? <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-extrabold">Score : {score} %</p><Button variant="secondary" onClick={() => { setAnswers({}); setChecked(false); }}>Recommencer</Button></div>
        : <Button className="w-full" disabled={Object.keys(answers).length < quiz.length} onClick={() => { setChecked(true); onFinish(score); }}>Corriger</Button>}
    </div>
  );
}
