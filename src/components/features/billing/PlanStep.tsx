'use client';
import { useEffect, useState } from 'react';
import { Check, Clock, Copy, RefreshCw, ShieldAlert, Smartphone } from 'lucide-react';
import { billingService, type Quote } from '@/services/billing.service';
import { useApi } from '@/hooks/useApi';
import { useAction } from '@/hooks/useAction';
import { useToast } from '@/context/ToastContext';
import { Badge, Button, Card, Empty, Field, PageHeader, Skeleton, cx } from '@/components/ui';
import { money } from '@/lib/date';
import { featureLabel } from '@/config/labels';
import type { Plan } from '@/types';

const MONTHS = [1, 3, 6, 12];

/** Étape « choisir sa formule » du propriétaire : l'abonnement est lié à lui, pas à sa ferme. */
export function PlanStep({ onReady }: { onReady: () => void }) {
  const sub = useApi('billing:me', billingService.me);
  const plans = useApi('billing:plans', billingService.plans);
  const toast = useToast();
  const { run, pending } = useAction();
  const [planId, setPlanId] = useState<string | null>(null);
  const [months, setMonths] = useState(1);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [form, setForm] = useState({ payerNumber: '', amount: '', reference: '' });

  const next = sub.data?.next;
  useEffect(() => { if (next === 'create-farm') onReady(); }, [next, onReady]);
  useEffect(() => {
    if (!planId) return;
    let live = true;
    billingService.quote(planId, months).then((q) => { if (live) { setQuote(q); setForm((f) => ({ ...f, amount: '' })); } }, (e: Error) => toast(e.message, 'error'));
    return () => { live = false; setQuote(null); };
  }, [planId, months, toast]);

  if (sub.error) return <Empty title="Impossible de charger votre abonnement">{sub.error}</Empty>;
  if (!sub.data || !plans.data) return <Skeleton />;

  if (next === 'wait-verification') {
    const p = sub.data.pendingPayment;
    return (
      <Card className="mx-auto max-w-xl text-center">
        <Clock className="mx-auto size-10 text-accent" />
        <h2 className="mt-3 text-xl font-extrabold">Paiement en cours de vérification</h2>
        <p className="mt-2 text-sm text-muted">Open Numeric compare votre déclaration avec son relevé Orange Money{p ? ` (${money(p.declaredAmount ?? p.expectedAmount)})` : ''}. Vous serez prévenu dès l’activation, puis vous pourrez créer votre ferme.</p>
        <Button className="mt-4" variant="secondary" onClick={sub.reload}><RefreshCw className="size-4" />Actualiser</Button>
      </Card>
    );
  }
  if (next === 'contact-support') return <Empty icon={<ShieldAlert className="size-8" />} title="Abonnement à régulariser">Votre abonnement est suspendu ou résilié. Contactez Open Numeric pour le rétablir.</Empty>;

  const chosen = plans.data.find((p) => p.id === planId);
  const free = chosen?.priceMonthly === 0;
  const declare = () => run(async () => {
    await billingService.declare({ planId: planId!, months, payerNumber: form.payerNumber, amount: Number(form.amount), reference: form.reference || undefined });
    sub.reload();
  }, 'Déclaration envoyée');
  const activate = () => run(async () => { await billingService.activateFree(planId!); sub.reload(); }, 'Formule activée');
  const rejected = sub.data.lastRejectedPayment;

  return (
    <div>
      <PageHeader title={next === 'renew' ? 'Renouveler mon abonnement' : 'Choisissez votre formule'} subtitle="L’abonnement est lié à votre compte : il couvre toutes vos fermes." />
      {rejected && <div role="alert" className="mb-4 rounded-xl border border-danger/60 bg-danger-soft p-3 text-sm"><b>Votre dernière déclaration n’a pas été confirmée.</b> {rejected.rejectionReason ?? 'Motif non précisé.'} Vous pouvez la refaire.</div>}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {plans.data.map((p: Plan) => (
          <button key={p.id} type="button" onClick={() => setPlanId(p.id)} aria-pressed={planId === p.id}
            className={cx('card-shadow flex h-full flex-col items-stretch justify-start rounded-2xl border p-4 text-left', planId === p.id ? 'keep-solid border-primary bg-primary-soft' : 'border-line bg-surface hover:border-primary')}>
            <div className="flex items-center justify-between"><h3 className="font-extrabold">{p.name}</h3>{planId === p.id && <Check className="size-5 text-primary" />}</div>
            <p className="mt-1 text-2xl font-extrabold tabular-nums">{p.priceMonthly === 0 ? 'Gratuit' : <>{money(p.priceMonthly)}<span className="text-xs font-medium text-muted"> / mois</span></>}</p>
            <ul className="mt-3 space-y-1 text-xs text-muted">
              <li>{p.limits.farms} ferme(s) · {p.limits.batches} lot(s)</li><li>{p.limits.supervisors} superviseur(s) · {p.limits.agents} agent(s)</li><li>{p.limits.aiQuota} questions IA / mois</li>
            </ul>
            <div className="mt-3 flex flex-wrap gap-1">{(Object.keys(p.features) as (keyof Plan['features'])[]).filter((k) => p.features[k]).map((k) => <Badge key={k} tone="primary">{featureLabel[k] ?? k}</Badge>)}</div>
          </button>
        ))}
      </div>

      {chosen && free && <Card className="mt-4" title={`Formule ${chosen.name}`}><p className="mb-3 text-sm text-muted">Cette formule est gratuite : aucune déclaration de paiement.</p><Button onClick={activate} loading={pending}>Activer {chosen.name}</Button></Card>}

      {chosen && !free && (
        <Card className="mt-4" title={`Payer la formule ${chosen.name}`}>
          <Field label="Durée"><div className="flex flex-wrap gap-2">{MONTHS.map((m) => <Button key={m} size="sm" variant={m === months ? 'primary' : 'secondary'} onClick={() => setMonths(m)}>{m} mois</Button>)}</div></Field>
          {!quote ? <div className="skeleton mt-4 h-24 rounded-xl" /> : (
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-line bg-surface-2 p-4">
                <p className="flex items-center gap-2 text-sm font-bold"><Smartphone className="size-4" />1. Payez avec {quote.method.label}</p>
                <p className="mt-2 text-sm text-muted">Montant exact à envoyer : <b className="text-fg">{money(quote.amount)}</b></p>
                {quote.method.ussd && (
                  <button type="button" onClick={() => { void navigator.clipboard?.writeText(quote.method.ussd!); toast('Code copié'); }}
                    className="mt-3 flex w-full items-center justify-between gap-2 rounded-xl border border-dashed border-primary bg-surface px-4 py-3 font-mono text-lg font-bold tracking-wide text-primary">
                    {quote.method.ussd}<Copy className="size-4" />
                  </button>
                )}
                {quote.method.instructions && <p className="mt-2 text-xs text-muted">{quote.method.instructions}</p>}
              </div>
              <div className="space-y-3">
                <p className="text-sm font-bold">2. Déclarez votre paiement</p>
                <Field label="Numéro utilisé pour le dépôt"><input className="field" inputMode="tel" value={form.payerNumber} onChange={(e) => setForm({ ...form, payerNumber: e.target.value })} placeholder="70 00 00 01" /></Field>
                <Field label="Montant envoyé" hint={`Il doit être exactement ${money(quote.amount)}.`}><input className="field" inputMode="numeric" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value.replace(/\D/g, '') })} placeholder={String(quote.amount)} /></Field>
                <Field label="Référence de la transaction (facultatif)"><input className="field" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} /></Field>
                <Button onClick={declare} loading={pending} disabled={!form.payerNumber || Number(form.amount) !== quote.amount} className="w-full">Envoyer ma déclaration</Button>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
