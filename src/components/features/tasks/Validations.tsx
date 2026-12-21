'use client';
import { Check, CheckCircle2, X } from 'lucide-react';
import { useState } from 'react';
import Link from 'next/link';
import { useFarm } from '@/context/FarmContext';
import { useAction } from '@/hooks/useAction';
import { taskService } from '@/services/task.service';
import { Badge, Button, Card, Empty, Field, Modal, PageHeader } from '@/components/ui';
import { fmtDate } from '@/lib/date';

export function Validations() {
  const { tasks, userName, batch, base } = useFarm();
  const { run, pending } = useAction();
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const queue = tasks.filter((t) => t.status === 'submitted' || t.status === 'postpone').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const target = tasks.find((t) => t.id === rejecting);
  return (
    <>
      <PageHeader title="Validations" subtitle="Comptes rendus et demandes de report envoyés par les agents. La liste se met à jour toute seule." />
      {!queue.length && <Empty icon={<CheckCircle2 className="size-8" />} title="Tout est à jour">Quand un agent envoie un compte rendu, il apparaît ici.</Empty>}
      <div className="grid gap-3 lg:grid-cols-2">
        {queue.map((t) => (
          <Card key={t.id}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0"><Link href={`${base}/tasks/${encodeURIComponent(t.id)}`} className="font-bold hover:underline">{t.title}</Link><p className="text-xs text-muted">{userName(t.assigneeId)} · {batch(t.batchId)?.code ?? 'Ferme'} · {fmtDate(t.date)} {t.time}</p></div>
              <Badge tone={t.status === 'postpone' ? 'warn' : 'info'}>{t.status === 'postpone' ? `Report → ${t.newTime}` : 'À valider'}</Badge>
            </div>
            <div className="mt-2 rounded-xl bg-surface-2 p-3 text-sm">
              {t.status === 'postpone' ? t.comment : [t.proof?.kg !== undefined && `${t.proof.kg} kg distribués`, t.proof?.totalKg && `${t.proof.count} pesés, ${t.proof.totalKg} kg`, t.proof?.o2 !== undefined && `O₂ ${t.proof.o2} mg/L`, t.proof?.ph !== undefined && `pH ${t.proof.ph}`, t.proof?.temp !== undefined && `${t.proof.temp} °C`, t.proof?.note].filter(Boolean).join(' · ') || 'Sans commentaire'}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {t.proof?.photo && <img src={t.proof.photo} alt="Preuve" className="mt-2 max-h-40 rounded-lg" />}
            </div>
            <div className="mt-3 flex gap-2">
              <Button size="sm" className="flex-1" loading={pending} onClick={() => run(() => taskService.review(t.id, 'approve'), 'Validé')}><Check className="size-3.5" />Valider</Button>
              <Button size="sm" variant="danger" className="flex-1" onClick={() => { setRejecting(t.id); setComment(''); }}><X className="size-3.5" />Refuser</Button>
            </div>
          </Card>
        ))}
      </div>
      <Modal open={!!target} onClose={() => setRejecting(null)} title="Refuser">
        <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await run(() => taskService.review(rejecting!, 'reject', comment), 'Retour envoyé à l’agent')) setRejecting(null); }}>
          <Field label="Expliquez à l’agent ce qu’il faut corriger"><textarea className="field" value={comment} onChange={(e) => setComment(e.target.value)} required={target?.status === 'submitted'} autoFocus /></Field>
          <Button type="submit" variant="danger" className="w-full" loading={pending}>Envoyer le refus</Button>
        </form>
      </Modal>
    </>
  );
}
