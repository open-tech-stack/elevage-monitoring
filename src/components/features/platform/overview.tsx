'use client';
import Link from 'next/link';
import { AlertTriangle, Building2, Megaphone, ShieldAlert, Users, Activity } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Badge, Card, PageHeader, Progress, Stat, Table } from '@/components/ui';
import { fmtDate, money } from '@/lib/date';
import { Loaded, expiring } from './common';
import { tooltipStyle } from '../dashboard/TasksChart';

export function Overview() {
  return <Loaded>{(d) => {
    const done = d.farms.reduce((a, f) => a + f.tasksDone, 0), total = d.farms.reduce((a, f) => a + f.tasksTotal, 0);
    const suspicious = d.users.filter((u) => u.suspicious || !u.active);
    const due = d.partners.filter((p) => p.model === 'ad' && !p.paid && p.visible);
    const down = d.config.status.filter((s) => s.state !== 'ok');
    return (
      <>
        <PageHeader title="Vue d’ensemble" subtitle="Usage et santé de la plateforme. Les finances des fermes restent privées." />
        {(down.length > 0 || d.announcements.some((a) => a.active)) && (
          <Link href="/platform/announcements" className="mb-4 flex items-center gap-3 rounded-xl border border-warn/40 bg-warn-soft p-3 text-sm font-semibold"><Megaphone className="size-4" />{d.announcements.filter((a) => a.active).length} annonce(s) active(s){down.length ? ` · ${down.map((s) => s.name).join(', ')} : service dégradé` : ''}</Link>
        )}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Fermes" value={d.farms.length} hint={`${d.farms.filter((f) => f.status === 'suspended' || f.locked).length} verrouillée(s)`} icon={<Building2 className="size-4" />} tone="primary" />
          <Stat label="Utilisateurs actifs" value={d.users.filter((u) => u.active).length} hint={`${d.users.filter((u) => !u.active).length} bloqué(s)`} icon={<Users className="size-4" />} tone="info" />
          <Stat label="Tâches validées (7 j)" value={total ? `${Math.round((done / total) * 100)} %` : '—'} hint={`${done}/${total} sur toutes les fermes`} icon={<Activity className="size-4" />} tone="accent" />
          <Stat label="Comptes à surveiller" value={suspicious.length} hint={<Link href="/platform/users" className="underline">Voir</Link>} icon={<ShieldAlert className="size-4" />} tone="danger" />
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <Card title="Usage sur 14 jours" className="lg:col-span-2">
            <ResponsiveContainer width="100%" height={220}><AreaChart data={d.logins.map((l) => ({ ...l, jour: fmtDate(l.jour) }))} margin={{ left: -25, right: 8 }}><CartesianGrid vertical={false} /><XAxis dataKey="jour" tickLine={false} axisLine={false} interval={2} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} /><Tooltip contentStyle={tooltipStyle} /><Legend wrapperStyle={{ fontSize: 12 }} />
              <Area type="monotone" dataKey="connexions" name="Connexions" stroke="var(--primary)" fill="var(--primary-soft)" strokeWidth={2} /><Area type="monotone" dataKey="actions" name="Actions" stroke="var(--accent)" fill="var(--accent-soft)" strokeWidth={2} /></AreaChart></ResponsiveContainer>
          </Card>
          <Card title="État des services"><ul className="space-y-2 text-sm">{d.config.status.map((s) => <li key={s.id} className="flex items-center justify-between">{s.name}<Badge tone={s.state === 'ok' ? 'primary' : s.state === 'degraded' ? 'warn' : 'danger'}>{s.state === 'ok' ? 'Opérationnel' : s.state === 'degraded' ? 'Dégradé' : 'Hors service'}</Badge></li>)}</ul></Card>
        </div>
        <Card title="Progression par ferme (7 derniers jours)" className="mt-4" action={<Link href="/platform/farms" className="text-xs font-semibold text-primary">Toutes les fermes</Link>}>
          <Table head={['Ferme', 'Formule', 'Tâches validées', 'Dernière activité', 'Alertes']} rows={d.farms.map((f) => [<Link key="n" href={`/platform/farms/${f.id}`} className="font-bold hover:underline">{f.name}</Link>, f.plan.name,
            <div key="p" className="min-w-28"><Progress value={f.tasksTotal ? (f.tasksDone / f.tasksTotal) * 100 : 0} /><span className="text-xs text-muted">{f.tasksDone}/{f.tasksTotal}</span></div>, f.lastActivity ?? '—',
            <span key="a" className="flex gap-1">{f.openIncidents > 0 && <Badge tone="danger">{f.openIncidents} incident(s)</Badge>}{f.lowStock > 0 && <Badge tone="warn">Stock bas</Badge>}{expiring(f.subscription?.until ?? null) && <Badge tone="warn">Échéance proche</Badge>}</span>])} />
        </Card>
        <Card title="Revenus partenaires à encaisser" className="mt-4"><p className="text-sm"><b>{money(due.reduce((a, p) => a + p.fee, 0))}</b> de publicité en attente · {d.partners.reduce((a, p) => a + p.contacts, 0)} mises en relation au total.</p></Card>
      </>
    );
  }}</Loaded>;
}
