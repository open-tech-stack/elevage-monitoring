'use client';
import { useState } from 'react';
import { BadgeCheck, Bot, Building2, Plus, Store, ThumbsDown, ThumbsUp, Users } from 'lucide-react';
import { usePlatform } from '@/context/PlatformContext';
import { useAction } from '@/hooks/useAction';
import { platformService, type PlatformSnapshot } from '@/services/platform.service';
import { Badge, Button, Card, Empty, Field, Modal, PageHeader, Progress, Skeleton, Stat, Table, Tabs, cx } from '@/components/ui';
import { planLabel, roleLabel, speciesLabel } from '@/config/labels';
import { fmtDate, money, today, addDays } from '@/lib/date';
import { CredentialsModal } from '../team/CredentialsModal';
import type { Credentials } from '@/services/farm.service';
import type { Partner } from '@/types';

function Loaded({ children }: { children: (data: PlatformSnapshot) => React.ReactNode }) {
  const { data, error } = usePlatform();
  if (error) return <Empty title={error} />;
  return data ? <>{children(data)}</> : <Skeleton />;
}
const expiring = (until: string | null) => !!until && until <= addDays(today(), 15);
const commission = (p: Partner) => (p.model === 'ad' ? money(p.fee) : `${p.fee} %`);

export function Overview() {
  return <Loaded>{(d) => {
    const due = d.partners.filter((p) => p.model === 'ad' && !p.paid);
    return (
      <>
        <PageHeader title="Vue d’ensemble" subtitle="Open Numeric ne consulte pas les finances des fermes." />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Fermes" value={d.farms.length} icon={<Building2 className="size-4" />} tone="primary" />
          <Stat label="Utilisateurs actifs" value={d.users.filter((u) => u.active).length} icon={<Users className="size-4" />} tone="info" />
          <Stat label="Partenaires visibles" value={d.partners.filter((p) => p.visible).length} hint={`${d.partners.reduce((a, p) => a + p.contacts, 0)} mises en relation`} icon={<Store className="size-4" />} tone="accent" />
          <Stat label="Publicité à encaisser" value={money(due.reduce((a, p) => a + p.fee, 0))} hint={`${due.length} partenaire(s)`} />
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card title="Abonnements à suivre"><ul className="space-y-2 text-sm">{d.farms.map((f) => <li key={f.id} className="flex items-center justify-between gap-2"><span><b>{f.name}</b><span className="block text-xs text-muted">{f.owner}</span></span><Badge tone={expiring(f.subscription?.until ?? null) ? 'warn' : 'primary'}>{planLabel[f.subscription?.plan ?? 'discovery']}{f.subscription?.until ? ` · ${fmtDate(f.subscription.until, { day: '2-digit', month: 'short', year: '2-digit' })}` : ''}</Badge></li>)}</ul></Card>
          <Card title="Usage de l’assistant ce mois"><ul className="space-y-3 text-sm">{d.farms.map((f) => <li key={f.id}><div className="mb-1 flex justify-between"><span>{f.name}</span><b className="tabular-nums">{f.aiUsed}/{f.aiQuota}</b></div><Progress value={(f.aiUsed / f.aiQuota) * 100} tone="accent" /></li>)}</ul></Card>
        </div>
      </>
    );
  }}</Loaded>;
}

export function Subscriptions() {
  const { run, pending } = useAction();
  const [editing, setEditing] = useState<string | null>(null);
  const [v, setV] = useState({ plan: 'pro', months: '12', reference: '' });
  return <Loaded>{(d) => (
    <>
      <PageHeader title="Abonnements" subtitle="Paiement reçu en dehors de la plateforme, puis activation ici." />
      <Card><Table head={['Ferme', 'Propriétaire', 'Formule', 'Échéance', 'Référence', '']} rows={d.farms.map((f) => [<b key="n">{f.name}</b>, f.owner, planLabel[f.subscription?.plan ?? 'discovery'],
        f.subscription?.until ? <Badge key="u" tone={expiring(f.subscription.until) ? 'warn' : 'neutral'}>{fmtDate(f.subscription.until, { day: '2-digit', month: 'short', year: 'numeric' })}</Badge> : '—', f.subscription?.reference ?? '—',
        f.subscription ? <Button key="b" size="sm" onClick={() => { setEditing(f.subscription!.id); setV({ plan: 'pro', months: '12', reference: '' }); }}>Activer</Button> : ''])} /></Card>
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Activer une formule">
        <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await run(() => platformService.setSubscription(editing!, v), 'Abonnement mis à jour')) setEditing(null); }}>
          <Field label="Formule"><select className="field" value={v.plan} onChange={(e) => setV({ ...v, plan: e.target.value })}>{Object.entries(planLabel).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          {v.plan !== 'discovery' && <><Field label="Durée (mois)"><input type="number" min="1" max="36" className="field" value={v.months} onChange={(e) => setV({ ...v, months: e.target.value })} /></Field><Field label="Référence du paiement reçu"><input className="field" value={v.reference} onChange={(e) => setV({ ...v, reference: e.target.value })} required placeholder="Ex. reçu mobile money" /></Field></>}
          <Button type="submit" className="w-full" loading={pending}>Confirmer</Button>
        </form>
      </Modal>
    </>
  )}</Loaded>;
}

export function PartnersAdmin() {
  const { run, pending } = useAction();
  const [creating, setCreating] = useState(false);
  const [kind, setKind] = useState<'vendor' | 'buyer'>('vendor');
  const blank = { kind: 'vendor', name: '', phone: '', region: '', description: '', model: 'ad', fee: '', visible: true };
  const [v, setV] = useState(blank);
  const set = (k: 'kind' | 'name' | 'phone' | 'region' | 'description' | 'model' | 'fee') => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });
  return <Loaded>{(d) => (
    <>
      <PageHeader title="Partenaires" subtitle="Répertoire montré aux fermes. Revenu : publicité ou commission." actions={<Button onClick={() => { setV(blank); setCreating(true); }}><Plus className="size-4" />Ajouter</Button>} />
      <Tabs value={kind} onChange={setKind} items={[{ id: 'vendor', label: 'Vendeurs' }, { id: 'buyer', label: 'Acheteurs' }]} />
      <Card><Table head={['Nom', 'Région', 'Modèle', 'Contacts', 'Payé', 'Visible']} rows={d.partners.filter((p) => p.kind === kind).map((p) => [<span key="n"><b>{p.name}</b><span className="block text-xs text-muted">{p.phone}</span></span>, p.region,
        `${p.model === 'ad' ? 'Publicité' : 'Commission'} · ${commission(p)}`, p.contacts,
        <input key="p" type="checkbox" className="size-4 accent-[var(--primary)]" aria-label={`Payé : ${p.name}`} checked={p.paid} onChange={(e) => run(() => platformService.updatePartner(p.id, { paid: e.target.checked }), 'Mis à jour')} />,
        <input key="v" type="checkbox" className="size-4 accent-[var(--primary)]" aria-label={`Visible : ${p.name}`} checked={p.visible} onChange={(e) => run(() => platformService.updatePartner(p.id, { visible: e.target.checked }), e.target.checked ? 'Visible par les fermes' : 'Masqué')} />])} /></Card>
      <Modal open={creating} onClose={() => setCreating(false)} title="Nouveau partenaire">
        <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await run(() => platformService.addPartner(v), 'Partenaire ajouté')) setCreating(false); }}>
          <Field label="Type"><select className="field" value={v.kind} onChange={set('kind')}><option value="vendor">Vendeur de matériel</option><option value="buyer">Acheteur</option></select></Field>
          <Field label="Nom"><input className="field" value={v.name} onChange={set('name')} required /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Téléphone"><input className="field" value={v.phone} onChange={set('phone')} required /></Field><Field label="Région"><input className="field" value={v.region} onChange={set('region')} /></Field></div>
          <Field label="Description"><input className="field" value={v.description} onChange={set('description')} /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Modèle"><select className="field" value={v.model} onChange={set('model')}><option value="ad">Publicité (forfait)</option><option value="commission">Commission (%)</option></select></Field><Field label={v.model === 'ad' ? 'Forfait (F)' : 'Taux (%)'}><input type="number" min="0" className="field" value={v.fee} onChange={set('fee')} /></Field></div>
          <Button type="submit" className="w-full" loading={pending}>Ajouter</Button>
        </form>
      </Modal>
    </>
  )}</Loaded>;
}

export function Templates() {
  const { run } = useAction();
  const [names, setNames] = useState<Record<string, string>>({});
  return <Loaded>{(d) => (
    <>
      <PageHeader title="Modèles d’élevage" subtitle="Courbes, protocoles et calendriers proposés aux fermes." />
      <div className="grid gap-4 lg:grid-cols-2">{d.templates.map((t) => (
        <Card key={t.code} title={`${t.name} · version ${t.version}`} action={<Badge tone={t.validatedBy ? 'primary' : 'warn'}>{t.validatedBy ? <><BadgeCheck className="size-3" />Validé</> : 'À valider'}</Badge>}>
          <p className="text-sm text-muted">{t.cycleDays} jours · objectif {t.targetWeightG} g · {t.schedule.length} étapes · {t.equipment.length} matériels</p>
          {t.validatedBy && <p className="mt-1 text-sm">Validé par {t.validatedBy}</p>}
          <details className="mt-3 text-sm"><summary className="cursor-pointer font-semibold text-primary">Voir le calendrier et la courbe</summary>
            <ul className="mt-2 space-y-1">{t.schedule.map((s) => <li key={s.key}><b>J{s.day}</b> {s.title}</li>)}</ul>
            <p className="mt-2 text-muted">{t.curve.map((c) => `J${c.day} : ${c.weightG} g`).join(' · ')}</p></details>
          <form className="mt-3 flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (await run(() => platformService.validateTemplate(t.code, names[t.code] ?? ''), 'Nouvelle version validée')) setNames({ ...names, [t.code]: '' }); }}>
            <input className="field" placeholder="Vétérinaire ou technicien" aria-label="Nom du validateur" value={names[t.code] ?? ''} onChange={(e) => setNames({ ...names, [t.code]: e.target.value })} required />
            <Button type="submit">Valider</Button>
          </form>
        </Card>
      ))}</div>
    </>
  )}</Loaded>;
}

export function GuidesAdmin() {
  const { run } = useAction();
  return <Loaded>{(d) => (
    <>
      <PageHeader title="Guides validés" subtitle="Seuls les guides publiés sont visibles des fermes et de l’assistant." />
      <Card><Table head={['Guide', 'Élevage', 'Contenu', 'Publié']} rows={d.guides.map((g) => [<b key="t">{g.title}</b>, g.species === 'all' ? 'Tous' : speciesLabel[g.species], `${g.sections.length} parties · ${g.quiz.length} question(s)${g.simulation ? ' · simulation' : ''}`,
        <input key="p" type="checkbox" className="size-4 accent-[var(--primary)]" aria-label={`Publié : ${g.title}`} checked={g.published} onChange={(e) => run(() => platformService.publishGuide(g.id, e.target.checked), e.target.checked ? 'Publié' : 'Retiré')} />])} /></Card>
    </>
  )}</Loaded>;
}

export function AiAdmin() {
  return <Loaded>{(d) => (
    <>
      <PageHeader title="Assistant IA" subtitle="Consommation et retours des utilisateurs." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Quota par ferme"><Table head={['Ferme', 'Formule', 'Utilisé']} rows={d.farms.map((f) => [f.name, planLabel[f.subscription?.plan ?? 'discovery'], `${f.aiUsed}/${f.aiQuota}`])} /></Card>
        <Card title="Avis sur les réponses">{d.ratings.length ? <ul className="space-y-2">{d.ratings.map((r) => <li key={r.id} className="flex gap-2 rounded-xl bg-surface-2 p-3 text-sm">{r.rating === 'up' ? <ThumbsUp className="size-4 shrink-0 text-primary" /> : <ThumbsDown className="size-4 shrink-0 text-danger" />}{r.text}</li>)}</ul> : <Empty icon={<Bot className="size-7" />} title="Pas encore d’avis" />}</Card>
      </div>
    </>
  )}</Loaded>;
}

export function UsersAdmin() {
  const { run } = useAction();
  const [codes, setCodes] = useState<Credentials[]>([]);
  return <Loaded>{(d) => (
    <>
      <PageHeader title="Utilisateurs" />
      <Card><Table head={['Nom', 'Téléphone', 'Rôle', 'État', '']} rows={d.users.map((u) => [<b key="n">{u.name}</b>, u.phone, u.isPlatform ? 'Open Numeric' : u.roles.map((r) => roleLabel[r]).join(', ') || '—',
        <span key="s" className={cx('text-xs font-bold', u.active ? 'text-primary' : 'text-danger')}>{u.active ? 'Actif' : 'Désactivé'}</span>,
        u.isPlatform ? '' : <span key="a" className="flex justify-end gap-1">
          <Button size="sm" variant="secondary" onClick={async () => { if (!confirm(`Nouveau code pour ${u.name} ?`)) return; const r = await run(() => platformService.updateUser(u.id, { resetCode: true })); if (r) setCodes([{ name: r.name, phone: r.phone, code: r.code! }]); }}>Nouveau code</Button>
          <Button size="sm" variant={u.active ? 'danger' : 'primary'} onClick={() => run(() => platformService.updateUser(u.id, { active: !u.active }), 'Mis à jour')}>{u.active ? 'Désactiver' : 'Activer'}</Button>
        </span>])} /></Card>
      <CredentialsModal list={codes} onClose={() => setCodes([])} />
    </>
  )}</Loaded>;
}
