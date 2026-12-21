'use client';
import { useState } from 'react';
import { useFarm } from '@/context/FarmContext';
import { useAction } from '@/hooks/useAction';
import { taskService } from '@/services/task.service';
import { Button, Field, Modal } from '@/components/ui';
import { categoryLabel, roleLabel } from '@/config/labels';
import { today } from '@/lib/date';

export function NewTaskModal({ open, onClose, date = today() }: { open: boolean; onClose: () => void; date?: string }) {
  const { farm, batches, members } = useFarm();
  const { run, pending } = useAction();
  const blank = { title: '', description: '', category: 'control', date, time: '08:00', batchId: '', assigneeId: '', repeatDays: '0', repeatFor: '14', proofRequired: false, critical: false };
  const [form, setForm] = useState(blank);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await run(() => taskService.create(farm.id, form), 'Tâche créée')) { setForm(blank); onClose(); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Nouvelle tâche">
      <form onSubmit={submit} className="space-y-3">
        <Field label="Titre"><input className="field" value={form.title} onChange={set('title')} required /></Field>
        <Field label="Consigne"><textarea className="field" rows={2} value={form.description} onChange={set('description')} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Catégorie"><select className="field" value={form.category} onChange={set('category')}>{Object.entries(categoryLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="Lot"><select className="field" value={form.batchId} onChange={set('batchId')}><option value="">Toute la ferme</option>{batches.filter((b) => b.status === 'active').map((b) => <option key={b.id} value={b.id}>{b.code} · {b.building}</option>)}</select></Field>
          <Field label="Date"><input type="date" className="field" value={form.date} min={today()} onChange={set('date')} required /></Field>
          <Field label="Heure"><input type="time" className="field" value={form.time} onChange={set('time')} required /></Field>
          <Field label="Répéter"><select className="field" value={form.repeatDays} onChange={set('repeatDays')}><option value="0">Une fois</option><option value="1">Chaque jour</option><option value="7">Chaque semaine</option><option value="14">Toutes les 2 semaines</option></select></Field>
          {form.repeatDays !== '0' && <Field label="Pendant (jours)"><input type="number" min={1} max={180} className="field" value={form.repeatFor} onChange={set('repeatFor')} /></Field>}
        </div>
        <Field label="Responsable"><select className="field" value={form.assigneeId} onChange={set('assigneeId')}><option value="">Non assignée</option>{members.filter((m) => m.active).map((m) => <option key={m.id} value={m.userId}>{m.user.name} · {roleLabel[m.role]}</option>)}</select></Field>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={form.proofRequired} onChange={set('proofRequired')} />Preuve demandée</label>
          <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={form.critical} onChange={set('critical')} />Critique</label>
        </div>
        <Button type="submit" className="w-full" loading={pending}>Créer</Button>
      </form>
    </Modal>
  );
}
