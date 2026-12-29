'use client';
import { useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useFarm } from '@/context/FarmContext';
import { useAction } from '@/hooks/useAction';
import { useToast } from '@/context/ToastContext';
import { operationService } from '@/services/operation.service';
import { Badge, Button, Card, Field, Modal, PageHeader, Stat, Table, Tabs } from '@/components/ui';
import { finance } from '@/lib/calc';
import { fmtDate, money, today } from '@/lib/date';
import { tooltipStyle } from '../dashboard/TasksChart';

export function Finance() {
  const { transactions, batches, farm, role, userName, seesMargin } = useFarm();
  const { run, pending } = useAction();
  const toast = useToast();
  const [tab, setTab] = useState<'all' | 'expense' | 'income'>('all');
  const [form, setForm] = useState<null | 'expense' | 'income'>(null);
  const blank = { label: '', amount: '', paid: '', category: 'Aliment', batchId: '', quantity: '', date: today() };
  const [v, setV] = useState(blank);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });
  const admin = role === 'admin';
  const f = finance(transactions);
  const pendingTx = transactions.filter((t) => t.status === 'pending');
  const list = transactions.filter((t) => tab === 'all' || t.type === tab).sort((a, b) => b.date.localeCompare(a.date));
  const byCategory = Object.entries(transactions.filter((t) => t.type === 'expense').reduce<Record<string, number>>((acc, t) => ({ ...acc, [t.category]: (acc[t.category] ?? 0) + t.amount }), {})).map(([name, Montant]) => ({ name, Montant })).sort((a, b) => b.Montant - a.Montant);

  return (
    <>
      <PageHeader title={admin ? 'Finances' : 'Dépenses'} subtitle="La plateforme note l’argent : aucun paiement ne passe par elle."
        actions={<><Button onClick={() => { setV(blank); setForm('expense'); }}><Plus className="size-4" />Dépense</Button>{admin && <Button variant="secondary" onClick={() => { setV({ ...blank, category: 'Vente' }); setForm('income'); }}><Plus className="size-4" />Vente</Button>}</>} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {seesMargin && <><Stat label="Encaissé" value={money(f.income)} tone="primary" /><Stat label="Solde de caisse" value={money(f.balance)} hint="Argent reçu − argent sorti" /><Stat label="À recevoir" value={money(f.receivable)} /></>}
        <Stat label="Décaissé" value={money(f.expense)} />
      </div>
      {admin && pendingTx.length > 0 && (
        <Card title="Dépenses du superviseur à valider" className="mt-4">
          <ul className="space-y-2">{pendingTx.map((t) => <li key={t.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-warn-soft p-3 text-sm"><span className="flex-1"><b>{t.label}</b> · {money(t.amount)} · {userName(t.by)}</span><Button size="sm" onClick={() => run(() => operationService.reviewMoney(t.id, 'approve'), 'Validée')}><Check className="size-3.5" />Valider</Button><Button size="sm" variant="danger" onClick={() => run(() => operationService.reviewMoney(t.id, 'reject'), 'Rejetée')}><X className="size-3.5" />Rejeter</Button></li>)}</ul>
        </Card>
      )}
      {byCategory.length > 0 && <Card title="Dépenses par poste" className="mt-4"><ResponsiveContainer width="100%" height={Math.max(160, byCategory.length * 38)}><BarChart data={byCategory} layout="vertical" margin={{ left: 20, right: 10 }}><CartesianGrid horizontal={false} /><XAxis type="number" tickLine={false} axisLine={false} tickFormatter={(x) => `${Math.round(x / 1000)}k`} /><YAxis type="category" dataKey="name" width={100} tickLine={false} axisLine={false} /><Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'var(--surface-2)' }} formatter={(x) => money(Number(x))} /><Bar dataKey="Montant" fill="var(--accent)" radius={[0, 6, 6, 0]} /></BarChart></ResponsiveContainer></Card>}
      <div className="mt-4">
        {seesMargin && <Tabs value={tab} onChange={setTab} items={[{ id: 'all', label: 'Tout' }, { id: 'expense', label: 'Dépenses' }, { id: 'income', label: 'Ventes' }]} />}
        <Card><Table head={['Date', 'Libellé', 'Poste', 'Lot', 'Montant', 'État']} rows={list.map((t) => [fmtDate(t.date, { day: '2-digit', month: 'short', year: '2-digit' }), t.label, t.category, batches.find((b) => b.id === t.batchId)?.code ?? '—',
          <b key="m" className={t.type === 'income' ? 'text-primary' : ''}>{t.type === 'income' ? '+' : '−'} {money(t.amount)}</b>,
          <Badge key="s" tone={t.status === 'pending' ? 'warn' : t.paid < t.amount ? 'accent' : 'primary'}>{t.status === 'pending' ? 'À valider' : t.paid < t.amount ? `Reste ${money(t.amount - t.paid)}` : 'Payé'}</Badge>])} /></Card>
      </div>
      <Modal open={!!form} onClose={() => setForm(null)} title={form === 'income' ? 'Noter une vente' : 'Noter une dépense'}>
        <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); const r = await run(() => operationService.addMoney(farm.id, { ...v, type: form }), 'Enregistré') as { warnings?: Array<{ productName: string; daysLeft: number }> } | undefined; if (r) { setForm(null); r.warnings?.forEach((w) => toast(`Attention : délai d’attente en cours pour ${w.productName} (encore ${w.daysLeft} j).`, 'error')); } }}>
          <Field label="Libellé"><input className="field" value={v.label} onChange={set('label')} required /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Montant (F)"><input type="number" min="1" className="field" value={v.amount} onChange={set('amount')} required /></Field>
            <Field label="Déjà payé (F)" hint="Vide = tout"><input type="number" min="0" className="field" value={v.paid} onChange={set('paid')} /></Field>
            <Field label="Date"><input type="date" className="field" value={v.date} max={today()} onChange={set('date')} /></Field>
            {form === 'expense' && <Field label="Poste"><select className="field" value={v.category} onChange={set('category')}>{['Aliment', 'Animaux', 'Santé', 'Matériel', 'Énergie et eau', 'Salaires', 'Transport', 'Divers'].map((c) => <option key={c}>{c}</option>)}</select></Field>}
          </div>
          <Field label="Lot"><select className="field" value={v.batchId} onChange={set('batchId')}><option value="">Charge générale</option>{batches.filter((b) => b.status === 'active').map((b) => <option key={b.id} value={b.id}>{b.code} · {b.building}</option>)}</select></Field>
          {form === 'income' && v.batchId && <Field label="Nombre de sujets vendus" hint="L’effectif du lot sera mis à jour."><input type="number" min="0" className="field" value={v.quantity} onChange={set('quantity')} /></Field>}
          <Button type="submit" className="w-full" loading={pending}>Enregistrer</Button>
        </form>
      </Modal>
    </>
  );
}
