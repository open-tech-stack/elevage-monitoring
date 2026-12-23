'use client';
import { useState } from 'react';
import { Flame, Megaphone, Play, Server, Wrench } from 'lucide-react';
import { useAction } from '@/hooks/useAction';
import { platformService } from '@/services/platform.service';
import { Badge, Button, Card, Field, PageHeader, Table } from '@/components/ui';
import { Loaded } from './common';

export function Automations() {
  const { run, pending } = useAction();
  return <Loaded>{(d) => (
    <>
      <PageHeader title="Automatisations" subtitle="Règles qui préviennent les équipes. Ici, l’exécution se lance à la main ; avec le backend, elles tourneront seules." />
      <div className="grid gap-3 md:grid-cols-2">{d.automations.map((a) => (
        <Card key={a.id} title={a.name} action={<label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={a.enabled} onChange={(e) => run(() => platformService.toggleAutomation(a.id, e.target.checked), e.target.checked ? 'Activée' : 'Désactivée')} />Activée</label>}>
          <p className="text-sm">{a.description}</p>
          <p className="mt-2 text-xs text-muted">Déclenchement : {a.trigger} · Action : {a.action}</p>
          <p className="mt-1 text-xs text-muted">Dernière exécution : {a.lastRun ?? '—'} · {a.lastResult}</p>
          <Button size="sm" variant="secondary" className="mt-3" disabled={!a.enabled} loading={pending} onClick={() => run(() => platformService.runAutomation(a.id).then((r) => r.result), 'Exécutée')}><Play className="size-3.5" />Exécuter maintenant</Button>
        </Card>))}</div>
    </>
  )}</Loaded>;
}

const kinds = { info: ['Information', Megaphone], maintenance: ['Maintenance', Wrench], server: ['Panne de serveur', Server], incident: ['Incident', Megaphone], fire: ['Incendie', Flame] } as const;

export function Announcements() {
  const { run, pending } = useAction();
  const blank = { kind: 'maintenance', level: 'warning', audience: 'all', title: '', body: '', sms: false };
  const [v, setV] = useState(blank);
  const preset = (kind: keyof typeof kinds) => setV({ ...v, kind, level: kind === 'info' ? 'info' : kind === 'maintenance' ? 'warning' : 'critical' });
  return <Loaded>{(d) => (
    <>
      <PageHeader title="Annonces et alertes" subtitle="Message affiché en haut de l’écran de tous les utilisateurs concernés, avec notification." />
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_1.2fr]">
        <Card title="Nouvelle annonce">
          <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await run(() => platformService.announce(v), 'Annonce publiée')) setV(blank); }}>
            <div className="flex flex-wrap gap-1.5">{(Object.keys(kinds) as (keyof typeof kinds)[]).map((k) => { const [label, Icon] = kinds[k]; return <Button key={k} size="sm" variant={v.kind === k ? 'primary' : 'secondary'} onClick={() => preset(k)}><Icon className="size-3.5" />{label}</Button>; })}</div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Gravité"><select className="field" value={v.level} onChange={(e) => setV({ ...v, level: e.target.value })}><option value="info">Information</option><option value="warning">Avertissement</option><option value="critical">Critique</option></select></Field>
              <Field label="Destinataires"><select className="field" value={v.audience} onChange={(e) => setV({ ...v, audience: e.target.value })}><option value="all">Tous</option><option value="admin">Propriétaires</option><option value="supervisor">Superviseurs</option><option value="agent">Agents</option></select></Field>
            </div>
            <Field label="Titre"><input className="field" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} required /></Field>
            <Field label="Message"><textarea className="field" rows={3} value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} required /></Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={v.sms} onChange={(e) => setV({ ...v, sms: e.target.checked })} />Envoyer aussi par SMS (simulé tant que le mode réel est désactivé)</label>
            <Button type="submit" className="w-full" loading={pending}>Publier</Button>
          </form>
        </Card>
        <Card title="Annonces"><Table head={['Date', 'Annonce', 'Cible', 'État', '']} rows={d.announcements.map((a) => [a.at, <span key="t"><b>{a.title}</b><span className="block text-xs text-muted">{a.body}</span></span>, a.audience === 'all' ? 'Tous' : a.audience,
          <Badge key="s" tone={!a.active ? 'neutral' : a.level === 'critical' ? 'danger' : a.level === 'warning' ? 'warn' : 'info'}>{a.active ? 'En cours' : `Résolue ${a.resolvedAt ?? ''}`}</Badge>,
          <Button key="b" size="sm" variant="secondary" onClick={() => run(() => platformService.resolveAnnouncement(a.id, !a.active), a.active ? 'Marquée résolue' : 'Rouverte')}>{a.active ? 'Résoudre' : 'Rouvrir'}</Button>])} empty="Aucune annonce." /></Card>
      </div>
    </>
  )}</Loaded>;
}

export function AuditLog() {
  return <Loaded>{(d) => (
    <>
      <PageHeader title="Journal d’audit" subtitle="Actions des administrateurs de la plateforme." />
      <Card><Table head={['Date', 'Action', 'Cible']} rows={d.audit.map((a) => [a.at, a.action, a.target])} empty="Aucune action enregistrée." /></Card>
    </>
  )}</Loaded>;
}
