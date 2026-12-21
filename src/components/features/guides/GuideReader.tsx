'use client';
import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft, Check, Volume2 } from 'lucide-react';
import { useFarm } from '@/context/FarmContext';
import { useAction } from '@/hooks/useAction';
import { operationService } from '@/services/operation.service';
import { Badge, Button, Card, Empty, Tabs } from '@/components/ui';
import { Quiz } from './Quiz';
import { Simulation } from './Simulation';
import type { Guide } from '@/types';

function speak(guide: Guide) {
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(guide.sections.map((s) => [s.title, s.body, ...(s.steps ?? [])].join('. ')).join('. '));
  u.lang = 'fr-FR';
  speechSynthesis.speak(u);
}

export function GuideReader({ id }: { id: string }) {
  const { guides, base } = useFarm();
  const { run } = useAction();
  const [tab, setTab] = useState<'read' | 'sim' | 'quiz'>('read');
  const guide = guides.find((g) => g.id === id);
  if (!guide) return <Empty title="Guide indisponible"><Link href={`${base}/guides`} className="underline">Retour aux guides</Link></Empty>;
  return (
    <div className="mx-auto max-w-2xl">
      <Link href={`${base}/guides`} className="mb-3 flex items-center gap-1 text-sm font-semibold text-muted hover:text-fg"><ArrowLeft className="size-4" />Guides</Link>
      <div className="mb-4"><Badge tone="accent">{guide.category}</Badge><h1 className="mt-2 text-2xl font-extrabold tracking-tight">{guide.title}</h1><p className="text-sm text-muted">{guide.summary} · {guide.minutes} min</p></div>
      <Tabs value={tab} onChange={setTab} items={[{ id: 'read', label: 'Leçon' }, ...(guide.simulation ? [{ id: 'sim' as const, label: 'Mode simulation' }] : []), { id: 'quiz', label: 'Quiz' }]} />
      {tab === 'read' && (
        <div className="space-y-3">
          <Button variant="secondary" size="sm" onClick={() => speak(guide)}><Volume2 className="size-4" />Écouter la leçon</Button>
          {guide.sections.map((s, i) => (
            <Card key={s.title} title={<><span className="mr-2 inline-grid size-6 place-items-center rounded-full bg-primary text-xs text-primary-fg">{i + 1}</span>{s.title}</>}>
              {s.body && <p className="text-sm leading-relaxed">{s.body}</p>}
              {s.steps && <ol className="mt-2 space-y-2">{s.steps.map((x, j) => <li key={x} className="flex gap-3 text-sm"><span className="grid size-5 shrink-0 place-items-center rounded-md bg-surface-2 text-[11px] font-bold">{j + 1}</span>{x}</li>)}</ol>}
            </Card>
          ))}
          <Button className="w-full" size="lg" onClick={() => run(() => operationService.saveProgress(guide.id), 'Guide marqué comme lu').then(() => setTab(guide.simulation ? 'sim' : 'quiz'))}><Check className="size-5" />J’ai compris</Button>
        </div>
      )}
      {tab === 'sim' && guide.simulation && <Simulation simulation={guide.simulation} />}
      {tab === 'quiz' && <Quiz quiz={guide.quiz} onFinish={(score) => run(() => operationService.saveProgress(guide.id, score))} />}
    </div>
  );
}
