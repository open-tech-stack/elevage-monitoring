'use client';
import { useState } from 'react';
import { Package, Plus } from 'lucide-react';
import { useFarm } from '@/context/FarmContext';
import { useAction } from '@/hooks/useAction';
import { operationService } from '@/services/operation.service';
import { Badge, Button, Card, Empty, Field, Modal, PageHeader, Progress, Table } from '@/components/ui';
import { stockDays } from '@/lib/calc';
import { fmtDate, money, num } from '@/lib/date';
import { realMode } from '@/lib/api/config';

export function Stock() {
  const { stock, stockMoves, farm, role } = useFarm();
  const { run, pending } = useAction();
  const [item, setItem] = useState<string | null>(null);
  const [qty, setQty] = useState('');
  const [amount, setAmount] = useState('');
  const current = stock.find((s) => s.id === item);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ name: '', species: 'broiler', unit: 'kg', qty: '', dailyUse: '', unitCost: '' });
  const canManage = role === 'admin' || role === 'supervisor';
  return (
    <>
      <PageHeader title="Stock" subtitle="Le stock baisse à chaque distribution validée." actions={realMode && canManage ? <Button size="sm" onClick={() => setAdding(true)}><Plus className="size-3.5" />Ajouter un article</Button> : undefined} />
      {!stock.length && <Empty icon={<Package className="size-8" />} title="Aucun article">{realMode && canManage ? 'Ajoutez votre aliment pour suivre le stock et prévoir les ruptures.' : undefined}</Empty>}
      <div className="grid gap-3 md:grid-cols-2">
        {stock.map((s) => {
          const days = stockDays(s), low = days < farm.settings.lowStockDays;
          return (
            <Card key={s.id} title={s.name} action={<Badge tone={low ? 'danger' : 'primary'}>{low ? 'Stock bas' : 'Correct'}</Badge>}>
              <p className="text-3xl font-extrabold tabular-nums">{num(s.qty, 1)} <span className="text-base text-muted">{s.unit}</span></p>
              <p className="mb-2 text-xs text-muted">Environ {days} jour(s) à {num(s.dailyUse, 1)} {s.unit}/jour · {money(s.unitCost)}/{s.unit}</p>
              <Progress value={(days / 20) * 100} tone={low ? 'danger' : 'primary'} />
              <Button size="sm" className="mt-3" onClick={() => { setItem(s.id); setQty(''); setAmount(''); }}><Plus className="size-3.5" />Noter un achat</Button>
            </Card>
          );
        })}
      </div>
      <Card title="Mouvements" className="mt-4">
        <Table head={['Date', 'Article', 'Libellé', 'Quantité']} rows={stockMoves.filter((m) => stock.some((s) => s.id === m.itemId)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30).map((m) => [fmtDate(m.date), stock.find((s) => s.id === m.itemId)?.name, m.label, <b key="q" className={m.qty > 0 ? 'text-primary' : ''}>{m.qty > 0 ? '+' : ''}{num(m.qty, 1)}</b>])} />
      </Card>
      <Modal open={!!current} onClose={() => setItem(null)} title={`Achat : ${current?.name}`}>
        <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await run(() => operationService.purchase(farm.id, { itemId: item, qty, amount }), role === 'admin' ? 'Achat noté' : 'Achat noté, dépense à valider')) setItem(null); }}>
          <Field label={`Quantité (${current?.unit})`}><input type="number" min="0.1" step="any" className="field" value={qty} onChange={(e) => setQty(e.target.value)} required autoFocus /></Field>
          {!realMode && <Field label="Montant payé (F)" hint="Laissez vide pour estimer avec le prix unitaire."><input type="number" min="0" className="field" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>}
          <p className="text-xs text-muted">L’application note l’achat ; le paiement se fait en dehors.</p>
          <Button type="submit" className="w-full" loading={pending}>Enregistrer</Button>
        </form>
      </Modal>
      <Modal open={adding} onClose={() => setAdding(false)} title="Ajouter un article">
        <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await run(() => operationService.addStockItem(farm.id, draft), 'Article ajouté')) { setAdding(false); setDraft({ ...draft, name: '', qty: '', dailyUse: '', unitCost: '' }); } }}>
          <Field label="Nom"><input className="field" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Aliment chair" required minLength={2} autoFocus /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Espèce"><select className="field" value={draft.species} onChange={(e) => setDraft({ ...draft, species: e.target.value })}><option value="broiler">Poulets de chair</option><option value="catfish">Poisson-chat</option></select></Field>
            <Field label="Unité" hint="« kg » pour être débité à chaque distribution."><input className="field" value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value })} required maxLength={12} /></Field>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Quantité"><input type="number" min="0" step="any" className="field" value={draft.qty} onChange={(e) => setDraft({ ...draft, qty: e.target.value })} /></Field>
            <Field label="Par jour"><input type="number" min="0" step="any" className="field" value={draft.dailyUse} onChange={(e) => setDraft({ ...draft, dailyUse: e.target.value })} /></Field>
            <Field label="Prix unitaire (F)"><input type="number" min="0" className="field" value={draft.unitCost} onChange={(e) => setDraft({ ...draft, unitCost: e.target.value })} /></Field>
          </div>
          <Button type="submit" className="w-full" loading={pending}>Enregistrer</Button>
        </form>
      </Modal>
    </>
  );
}
