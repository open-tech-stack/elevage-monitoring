'use client';
import { useState } from 'react';
import { ThumbsDown, ThumbsUp } from 'lucide-react';
import { useAction } from '@/hooks/useAction';
import { platformService } from '@/services/platform.service';
import { Badge, Button, Card, Empty, Field, PageHeader, Progress, Table } from '@/components/ui';
import type { PlatformConfig } from '@/types';
import { Loaded } from './common';

const modeNote = { simulated: 'Réponses simulées par des règles. Aucun appel externe, aucun coût.', live: 'Appelle le fournisseur configuré avec les données de la ferme comme contexte.' } as const;

function AiForm({ config }: { config: PlatformConfig['ai'] }) {
  const { run, pending } = useAction();
  const [c, setC] = useState(config);
  const set = <K extends keyof typeof c>(k: K, v: (typeof c)[K]) => setC({ ...c, [k]: v });
  return (
    <Card title="Connexion au modèle d’IA">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => platformService.saveConfig({ ai: c }), 'Configuration enregistrée'); }}>
        <Field label="Mode"><select className="field" value={c.mode} onChange={(e) => set('mode', e.target.value as typeof c.mode)}><option value="simulated">Simulé (démonstration)</option><option value="live">Réel (fournisseur configuré)</option></select></Field>
        <p className="text-xs text-muted">{modeNote[c.mode]}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Fournisseur"><input className="field" value={c.provider} onChange={(e) => set('provider', e.target.value)} /></Field>
          <Field label="Modèle"><input className="field" value={c.model} onChange={(e) => set('model', e.target.value)} /></Field>
          <Field label="Point d’accès (URL)"><input className="field" type="url" value={c.endpoint} onChange={(e) => set('endpoint', e.target.value)} /></Field>
          <Field label="Clé d’API" hint="Stockée côté serveur avec le vrai backend, jamais dans le navigateur."><input className="field" type="password" autoComplete="off" value={c.apiKey} onChange={(e) => set('apiKey', e.target.value)} /></Field>
          <Field label={`Créativité : ${c.temperature}`}><input type="range" min="0" max="1" step="0.1" className="w-full accent-[var(--primary)]" value={c.temperature} onChange={(e) => set('temperature', Number(e.target.value))} /></Field>
          <Field label="Longueur maximale de réponse"><input type="number" min="50" max="4000" className="field" value={c.maxTokens} onChange={(e) => set('maxTokens', Number(e.target.value))} /></Field>
        </div>
        <Field label="Consigne système" hint="Garde-fous : jamais de médicament ni de dose, renvoi vers le vétérinaire. Une réponse contenant une dose est de toute façon bloquée."><textarea className="field" rows={5} value={c.systemPrompt} onChange={(e) => set('systemPrompt', e.target.value)} /></Field>
        <Button type="submit" loading={pending}>Enregistrer</Button>
      </form>
    </Card>
  );
}

export function AiAdmin() {
  return <Loaded>{(d) => (
    <>
      <PageHeader title="Assistant IA" subtitle="Branchement au modèle, consommation et retours des utilisateurs." actions={<Badge tone={d.config.ai.mode === 'live' ? 'primary' : 'warn'}>{d.config.ai.mode === 'live' ? 'Mode réel' : 'Mode simulé'}</Badge>} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <AiForm key={JSON.stringify(d.config.ai)} config={d.config.ai} />
        <div className="space-y-4">
          <Card title="Quota du mois par ferme"><ul className="space-y-3 text-sm">{d.farms.map((f) => <li key={f.id}><div className="mb-1 flex justify-between"><span>{f.name} · {f.plan.name}</span><b className="tabular-nums">{f.aiUsed}/{f.aiQuota}</b></div><Progress value={(f.aiUsed / f.aiQuota) * 100} tone="accent" /></li>)}</ul></Card>
          <Card title="Avis sur les réponses">{d.ratingStats ? <p className="flex items-center gap-4 text-sm"><span className="flex items-center gap-1"><ThumbsUp className="size-4 text-primary" /><b className="tabular-nums">{d.ratingStats.up}</b> utiles</span><span className="flex items-center gap-1"><ThumbsDown className="size-4 text-danger" /><b className="tabular-nums">{d.ratingStats.down}</b> pas utiles</span><span className="text-muted">sur {d.ratingStats.total} échanges · le contenu reste privé</span></p> : d.ratings.length ? <ul className="space-y-2">{d.ratings.map((r) => <li key={r.id} className="flex gap-2 rounded-xl bg-surface-2 p-3 text-sm">{r.rating === 'up' ? <ThumbsUp className="size-4 shrink-0 text-primary" /> : <ThumbsDown className="size-4 shrink-0 text-danger" />}{r.text}</li>)}</ul> : <Empty title="Pas encore d’avis" />}</Card>
        </div>
      </div>
    </>
  )}</Loaded>;
}

function SmsForm({ config }: { config: PlatformConfig['sms'] }) {
  const { run, pending } = useAction();
  const [c, setC] = useState(config);
  const set = <K extends keyof typeof c>(k: K, v: (typeof c)[K]) => setC({ ...c, [k]: v });
  return (
    <Card title="Envoi de messages (SMS et WhatsApp)">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => platformService.saveConfig({ sms: c }), 'Configuration enregistrée'); }}>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={c.enabled} onChange={(e) => set('enabled', e.target.checked)} />Envoyer des messages (codes d’accès, rappels, alertes)</label>
        <Field label="Mode"><select className="field" value={c.mode} onChange={(e) => set('mode', e.target.value as typeof c.mode)}><option value="simulated">Simulé : messages gardés dans la boîte d’envoi, rien n’est facturé</option><option value="live">Réel : mis en file pour le fournisseur</option></select></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Fournisseur"><input className="field" value={c.provider} onChange={(e) => set('provider', e.target.value)} /></Field>
          <Field label="Nom d’expéditeur"><input className="field" maxLength={11} value={c.sender} onChange={(e) => set('sender', e.target.value)} /></Field>
          <Field label="Point d’accès (URL)"><input className="field" type="url" value={c.endpoint} onChange={(e) => set('endpoint', e.target.value)} /></Field>
          <Field label="Clé d’API"><input className="field" type="password" autoComplete="off" value={c.apiKey} onChange={(e) => set('apiKey', e.target.value)} /></Field>
        </div>
        <Button type="submit" loading={pending}>Enregistrer</Button>
      </form>
    </Card>
  );
}

export function Messages() {
  return <Loaded>{(d) => (
    <>
      <PageHeader title="Messages et SMS" subtitle="Les codes d’accès sont masqués dans cette boîte d’envoi." />
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_1.3fr]">
        <SmsForm key={JSON.stringify(d.config.sms)} config={d.config.sms} />
        <Card title="Boîte d’envoi"><Table head={['Date', 'Destinataire', 'Type', 'Message', 'État']} rows={d.outbox.map((m) => [m.at, m.to, m.kind, <span key="t" className="text-xs">{m.text}</span>, <Badge key="s" tone={m.status === 'simulated' ? 'warn' : m.status === 'queued' ? 'info' : m.status === 'failed' ? 'danger' : m.status === 'skipped' ? 'neutral' : 'primary'}>{({ simulated: 'Simulé', queued: 'En file', failed: 'Échec', skipped: 'Ignoré', sent: 'Envoyé' } as const)[m.status]}</Badge>])} empty="Aucun message pour le moment." /></Card>
      </div>
    </>
  )}</Loaded>;
}

export function SystemDefaults() {
  const { run, pending } = useAction();
  return <Loaded>{(d) => <DefaultsForm key={JSON.stringify(d.config.defaults) + JSON.stringify(d.config.status)} config={d.config} run={run} pending={pending} />}</Loaded>;
}
function DefaultsForm({ config, run, pending }: { config: PlatformConfig; run: ReturnType<typeof useAction>['run']; pending: boolean }) {
  const [v, setV] = useState(config.defaults);
  const [st, setSt] = useState(config.status);
  const num = (k: 'lateAfterHours' | 'lowStockDays' | 'mortalityAlertPct', l: string, step = 1) => <Field label={l}><input type="number" min="0" step={step} className="field" value={v[k]} onChange={(e) => setV({ ...v, [k]: Number(e.target.value) })} /></Field>;
  return (
    <>
      <PageHeader title="Réglages par défaut" subtitle="Appliqués aux nouvelles fermes. Les fermes existantes gardent leurs réglages." />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title="Nouvelles fermes"><div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">{num('lateAfterHours', 'Tâche en retard après (heures)')}{num('lowStockDays', 'Alerte stock sous (jours)')}{num('mortalityAlertPct', 'Alerte mortalité (% par saisie)', 0.1)}</div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={v.supervisorSeesMargin} onChange={(e) => setV({ ...v, supervisorSeesMargin: e.target.checked })} />Le superviseur voit les ventes et marges</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={v.gpsOnProof} onChange={(e) => setV({ ...v, gpsOnProof: e.target.checked })} />Demander la position avec les preuves</label>
          <Button loading={pending} onClick={() => run(() => platformService.saveConfig({ defaults: v }), 'Valeurs par défaut enregistrées')}>Enregistrer</Button>
        </div></Card>
        <Card title="État des services (affiché aux équipes d’Open Numeric)"><ul className="space-y-2">{st.map((s, i) => <li key={s.id} className="flex items-center justify-between gap-3 text-sm">{s.name}<select aria-label={s.name} className="field !w-44" value={s.state} onChange={(e) => setSt(st.map((x, j) => (j === i ? { ...x, state: e.target.value as typeof s.state } : x)))}><option value="ok">Opérationnel</option><option value="degraded">Dégradé</option><option value="down">Hors service</option></select></li>)}</ul>
          <Button className="mt-3" variant="secondary" loading={pending} onClick={() => run(() => platformService.saveConfig({ status: st }), 'États enregistrés')}>Enregistrer les états</Button>
          <p className="mt-2 text-xs text-muted">Avec le vrai backend, ces états viendront de sondes automatiques.</p></Card>
      </div>
    </>
  );
}
