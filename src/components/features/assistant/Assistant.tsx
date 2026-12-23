'use client';
import { useEffect, useRef, useState } from 'react';
import { Bot, Send, ThumbsDown, ThumbsUp } from 'lucide-react';
import { useFarm } from '@/context/FarmContext';
import { useAction } from '@/hooks/useAction';
import { operationService } from '@/services/operation.service';
import { Button, PageHeader, Badge, cx } from '@/components/ui';

export function Assistant() {
  const { aiMessages, farm, role, plan, aiMode } = useFarm();
  const { run, pending } = useAction();
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [aiMessages.length]);
  const ask = async (q: string) => { if (q.trim() && await run(() => operationService.ask(farm.id, q))) setText(''); };
  const suggestions = ['Que dois-je faire aujourd’hui ?', 'Mes poulets grossissent-ils bien ?', 'Combien de stock reste-t-il ?', role === 'admin' ? 'Quelle marge puis-je espérer ?' : 'Comment préparer le bassin ?'];
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Assistant IA" subtitle="Répond à partir des données de la ferme et des guides validés." actions={<Badge tone="info">Formule {plan.name}</Badge>} />
      <p className="mb-3 rounded-xl bg-warn-soft p-3 text-xs">{aiMode === 'live' ? 'Réponses générées par le modèle d’IA configuré, à partir des données de la ferme et des guides.' : 'Version de démonstration : réponses simulées par des règles, sans modèle d’IA connecté.'} Il ne modifie rien et ne donne ni médicament ni dose.</p>
      <div className="min-h-[40dvh] space-y-3">
        {!aiMessages.length && <div className="py-8 text-center"><Bot className="mx-auto size-10 text-primary" /><p className="mt-2 text-sm text-muted">Posez votre première question.</p></div>}
        {aiMessages.map((m) => (
          <div key={m.id} className={cx('animate-in w-fit max-w-[88%] rounded-2xl px-4 py-2.5 text-sm', m.role === 'user' ? 'ml-auto bg-primary text-primary-fg' : 'border border-line bg-surface')}>
            {m.text}
            {m.role === 'assistant' && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-line pt-2 text-[11px] text-muted">
                {m.sources?.map((s) => <Badge key={s}>{s}</Badge>)}
                <span className="ml-auto flex">{(['up', 'down'] as const).map((r) => { const I = r === 'up' ? ThumbsUp : ThumbsDown; return <button key={r} aria-label={r === 'up' ? 'Réponse utile' : 'Réponse inutile'} aria-pressed={m.rating === r} onClick={() => run(() => operationService.rate(m.id, r))} className={cx('rounded p-1.5', m.rating === r ? 'text-primary' : 'hover:text-fg')}><I className="size-3.5" /></button>; })}</span>
              </div>
            )}
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className="sticky bottom-16 mt-3 space-y-2 bg-bg py-2 lg:bottom-0">
        <div className="flex gap-2 overflow-x-auto pb-1">{suggestions.map((s) => <Button key={s} size="sm" variant="secondary" className="shrink-0" onClick={() => ask(s)}>{s}</Button>)}</div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
          <input className="field" value={text} onChange={(e) => setText(e.target.value)} placeholder="Votre question…" aria-label="Votre question" />
          <Button type="submit" loading={pending} aria-label="Envoyer"><Send className="size-4" /></Button>
        </form>
      </div>
    </div>
  );
}
