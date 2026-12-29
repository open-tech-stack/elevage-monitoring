'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowLeft, BookOpen, Camera, Check, Clock, Trash2, X } from 'lucide-react';
import { useFarm } from '@/context/FarmContext';
import { useAction } from '@/hooks/useAction';
import { taskService } from '@/services/task.service';
import { Badge, Button, Card, Empty, Field, Modal } from '@/components/ui';
import { categoryLabel, roleLabel, statusMeta } from '@/config/labels';
import { readPhoto } from '@/lib/files';
import { realMode } from '@/lib/api/config';
import { uploadFile } from '@/lib/api/real/media';
import { SecureImage } from '@/components/ui/SecureImage';
import { fmtDate, today } from '@/lib/date';
import type { TaskProof } from '@/types';

function ProofView({ proof }: { proof: TaskProof }) {
  const values = [
    proof.kg !== undefined && `Quantité : ${proof.kg} kg`, proof.count && `Nombre pesé : ${proof.count}`, proof.totalKg && `Poids total : ${proof.totalKg} kg`,
    proof.count && proof.totalKg && `Moyenne : ${Math.round((proof.totalKg * 1000) / proof.count)} g`,
    proof.temp !== undefined && `Température : ${proof.temp} °C`, proof.ph !== undefined && `pH : ${proof.ph}`, proof.o2 !== undefined && `Oxygène : ${proof.o2} mg/L`,
  ].filter(Boolean) as string[];
  return (
    <div className="space-y-2 text-sm">
      {values.map((v) => <p key={v} className="font-medium">{v}</p>)}
      {proof.note && <p className="rounded-xl bg-surface-2 p-3">{proof.note}</p>}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {proof.photo && <SecureImage src={proof.photo} alt="Preuve envoyée" className="max-h-72 rounded-xl border border-line" />}
    </div>
  );
}

function SubmitForm({ taskId }: { taskId: string }) {
  const { tasks } = useFarm();
  const task = tasks.find((t) => t.id === taskId)!;
  const { run, pending } = useAction();
  const [form, setForm] = useState({ note: '', kg: task.plannedKg?.toString() ?? '', count: '', totalKg: '', temp: '', ph: '', o2: '' });
  const [photo, setPhoto] = useState<string>();
  const [photoFile, setPhotoFile] = useState<File>();
  const [postpone, setPostpone] = useState(false);
  const [reason, setReason] = useState('');
  const [newTime, setNewTime] = useState('');
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });
  const numberField = (k: keyof typeof form, label: string) => <Field label={label}><input type="number" step="any" min="0" inputMode="decimal" className="field" value={form[k]} onChange={set(k)} /></Field>;
  const num = (v: string) => (v === '' ? undefined : Number(v));

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const proof: TaskProof = { note: form.note.trim() || undefined, photo };
    // Avec le vrai serveur, la photo part dans le stockage privé et la tâche n'en garde que la référence.
    if (realMode && photoFile) {
      const ref = await run(() => uploadFile(photoFile, { farmId: task.farmId, purpose: 'TASK_PROOF', refType: 'TASK', refId: task.id }));
      if (!ref) return;
      proof.photo = ref;
    }
    if (task.category === 'feeding') proof.kg = num(form.kg);
    if (task.category === 'weighing') { proof.count = num(form.count); proof.totalKg = num(form.totalKg); }
    if (task.category === 'water' && task.proofRequired) { proof.temp = num(form.temp); proof.ph = num(form.ph); proof.o2 = num(form.o2); }
    const result = await run(() => taskService.submit(task.id, proof));
    if (result) await run(async () => true, result.status === 'done' ? 'Tâche enregistrée' : 'Envoyée au responsable');
  };

  return (
    <Card title={task.status === 'rejected' ? 'Refaire et renvoyer' : 'Compte rendu'}>
      <form onSubmit={send} className="space-y-3">
        {task.category === 'feeding' && numberField('kg', 'Quantité distribuée (kg)')}
        {task.category === 'weighing' && <div className="grid grid-cols-2 gap-3">{numberField('count', 'Nombre pesé')}{numberField('totalKg', 'Poids total (kg)')}</div>}
        {task.category === 'water' && task.proofRequired && <div className="grid grid-cols-3 gap-2">{numberField('temp', 'Temp. °C')}{numberField('ph', 'pH')}{numberField('o2', 'O₂ mg/L')}</div>}
        <Field label="Commentaire"><textarea className="field" rows={2} value={form.note} onChange={set('note')} placeholder="Ce que vous avez vu ou fait" /></Field>
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-line p-3 text-sm font-semibold text-muted hover:border-primary hover:text-primary">
          <Camera className="size-4" />{photo ? 'Changer la photo' : 'Ajouter une photo'}
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; if (realMode) { setPhotoFile(f); setPhoto(URL.createObjectURL(f)); } else setPhoto(await run(() => readPhoto(f))); }} />
        </label>
        {photo && <SecureImage src={photo} alt="Aperçu" className="max-h-52 rounded-xl" />}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="submit" size="lg" className="flex-1" loading={pending}><Check className="size-5" />{task.proofRequired ? 'Envoyer à valider' : 'C’est fait'}</Button>
          <Button variant="secondary" size="lg" onClick={() => setPostpone(true)}><Clock className="size-4" />Demander un report</Button>
        </div>
      </form>
      <Modal open={postpone} onClose={() => setPostpone(false)} title="Demander un report">
        <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await run(() => taskService.postpone(task.id, reason, newTime), 'Demande envoyée')) setPostpone(false); }}>
          <Field label="Motif"><textarea className="field" value={reason} onChange={(e) => setReason(e.target.value)} required /></Field>
          <Field label="Nouvelle heure proposée"><input type="time" className="field" value={newTime} onChange={(e) => setNewTime(e.target.value)} required /></Field>
          <Button type="submit" className="w-full" loading={pending}>Envoyer</Button>
        </form>
      </Modal>
    </Card>
  );
}

export function TaskDetail({ id }: { id: string }) {
  const { tasks, batch, userName, role, base, members, guides } = useFarm();
  const { run, pending } = useAction();
  const router = useRouter();
  const [comment, setComment] = useState('');
  const task = tasks.find((t) => t.id === id);
  if (!task) return <Empty title="Tâche introuvable"><Link href={base} className="underline">Retour</Link></Empty>;
  const lot = batch(task.batchId);
  const manager = role !== 'agent';
  const open = ['todo', 'rejected', 'missed'].includes(task.status) && task.date <= today();
  const review = (decision: 'approve' | 'reject') => run(() => taskService.review(task.id, decision, comment), decision === 'approve' ? 'Validé' : 'Retour envoyé').then((ok) => ok && setComment(''));
  const guide = guides.find((g) => g.id === task.guideId);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <button onClick={() => router.back()} className="flex items-center gap-1 text-sm font-semibold text-muted hover:text-fg"><ArrowLeft className="size-4" />Retour</button>
      <Card>
        <div className="flex flex-wrap items-center gap-2"><Badge tone={statusMeta[task.status].tone}>{statusMeta[task.status].label}</Badge><Badge>{categoryLabel[task.category]}</Badge>{task.critical && <Badge tone="danger">Critique</Badge>}{task.proofRequired && <Badge tone="info">Preuve demandée</Badge>}</div>
        <h1 className="mt-3 text-xl font-extrabold">{task.title}</h1>
        <p className="mt-1 text-sm text-muted">{fmtDate(task.date, { weekday: 'long', day: 'numeric', month: 'long' })} à {task.time} · {lot ? `${lot.code} · ${lot.building}` : 'Ferme'} · {userName(task.assigneeId)}</p>
        {task.description && <p className="mt-3 text-sm">{task.description}</p>}
        {task.plannedKg && <p className="mt-3 rounded-xl bg-accent-soft p-3 text-sm font-semibold text-accent">Ration prévue : {task.plannedKg} kg</p>}
        {guide && <Link href={`${base}/guides/${guide.id}`} className="mt-3 flex items-center gap-2 text-sm font-semibold text-primary hover:underline"><BookOpen className="size-4" />Comment faire : {guide.title}</Link>}
      </Card>

      {task.status === 'rejected' && task.comment && <p className="rounded-xl border border-danger/40 bg-danger-soft p-3 text-sm"><b>À refaire :</b> {task.comment}</p>}
      {task.status === 'postpone' && <p className="rounded-xl border border-warn/40 bg-warn-soft p-3 text-sm"><b>Report demandé à {task.newTime} :</b> {task.comment}</p>}
      {task.proof && Object.values(task.proof).some((v) => v !== undefined) && <Card title="Compte rendu reçu"><ProofView proof={task.proof} /></Card>}
      {open && <SubmitForm key={task.id + task.status} taskId={task.id} />}
      {task.status === 'submitted' && !manager && <p className="rounded-xl bg-info-soft p-3 text-sm font-semibold text-info">En attente de validation par le responsable.</p>}

      {manager && (task.status === 'submitted' || task.status === 'postpone') && (
        <Card title="Votre décision">
          <Field label="Commentaire (obligatoire pour refuser un compte rendu)"><textarea className="field" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} /></Field>
          <div className="mt-3 flex gap-2">
            <Button className="flex-1" loading={pending} onClick={() => review('approve')}><Check className="size-4" />{task.status === 'postpone' ? 'Accepter le report' : 'Valider'}</Button>
            <Button className="flex-1" variant="danger" loading={pending} onClick={() => review('reject')}><X className="size-4" />Refuser</Button>
          </div>
        </Card>
      )}
      {manager && task.status !== 'done' && (
        <Card title="Modifier">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Date"><input type="date" className="field" value={task.date} min={today()} onChange={(e) => e.target.value && run(() => taskService.update(task.id, { date: e.target.value }), 'Date modifiée')} /></Field>
            <Field label="Heure"><input type="time" className="field" defaultValue={task.time} onBlur={(e) => e.target.value && e.target.value !== task.time && run(() => taskService.update(task.id, { time: e.target.value }), 'Heure modifiée')} /></Field>
            <Field label="Responsable"><select className="field" value={task.assigneeId ?? ''} onChange={(e) => run(() => taskService.update(task.id, { assigneeId: e.target.value || null }), 'Responsable modifié')}><option value="">Non assignée</option>{members.filter((m) => m.active).map((m) => <option key={m.id} value={m.userId}>{m.user.name} · {roleLabel[m.role]}</option>)}</select></Field>
          </div>
          <Button variant="danger" size="sm" className="mt-3" onClick={async () => { if (confirm('Supprimer cette tâche ?') && await run(() => taskService.remove(task.id), 'Tâche supprimée')) router.back(); }}><Trash2 className="size-3.5" />Supprimer</Button>
        </Card>
      )}
      {!!task.history.length && (
        <Card title="Journal">
          <ul className="space-y-2 text-xs">{task.history.map((h, i) => <li key={i} className="flex gap-2"><span className="shrink-0 tabular-nums text-muted">{h.at}</span><span><b>{userName(h.by)}</b> · {h.action}</span></li>)}</ul>
        </Card>
      )}
    </div>
  );
}
