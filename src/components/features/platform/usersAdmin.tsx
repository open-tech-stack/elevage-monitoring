'use client';
import { useState } from 'react';
import { ShieldAlert, UserPlus } from 'lucide-react';
import { useAction } from '@/hooks/useAction';
import { platformService } from '@/services/platform.service';
import { Badge, Button, Card, Field, Modal, PageHeader, Table, Tabs } from '@/components/ui';
import { roleLabel } from '@/config/labels';
import { CredentialsModal } from '../team/CredentialsModal';
import type { Credentials } from '@/services/farm.service';
import { Loaded } from './common';

export function UsersAdmin() {
  const { run, pending } = useAction();
  const [codes, setCodes] = useState<Credentials[]>([]);
  const [filter, setFilter] = useState<'all' | 'watch'>('all');
  const [creating, setCreating] = useState(false);
  const [owner, setOwner] = useState({ name: '', phone: '' });
  const [blocking, setBlocking] = useState<{ id: string; name: string } | null>(null);
  const [reason, setReason] = useState('');
  return <Loaded>{(d) => {
    const list = d.users.filter((u) => filter === 'all' || u.suspicious || !u.active);
    return (
      <>
        <PageHeader title="Utilisateurs" subtitle="Créer des propriétaires, bloquer un compte suspect ou piraté, réactiver." actions={<Button onClick={() => { setOwner({ name: '', phone: '' }); setCreating(true); }}><UserPlus className="size-4" />Créer un propriétaire</Button>} />
        <Tabs value={filter} onChange={setFilter} items={[{ id: 'all', label: 'Tous' }, { id: 'watch', label: 'À surveiller', count: d.users.filter((u) => u.suspicious || !u.active).length }]} />
        <Card><Table head={['Nom', 'Téléphone', 'Rôle', 'Dernière connexion', 'État', '']} rows={list.map((u) => [<b key="n">{u.name}</b>, u.phone, u.isPlatform ? 'Open Numeric' : u.roles.map((r) => roleLabel[r]).join(', ') || 'Propriétaire sans ferme', u.lastLoginAt ?? '—',
          <span key="s" className="flex flex-col items-start gap-1"><Badge tone={u.active ? 'primary' : 'danger'}>{u.active ? 'Actif' : 'Bloqué'}</Badge>{u.suspicious && <Badge tone="warn"><ShieldAlert className="size-3" />Suspect</Badge>}{u.blockedReason && <span className="max-w-48 text-xs text-muted">{u.blockedReason}</span>}</span>,
          u.isPlatform ? '' : <span key="a" className="flex flex-wrap justify-end gap-1">
            <Button size="sm" variant="secondary" onClick={async () => { if (!confirm(`Nouveau code pour ${u.name} ?`)) return; const r = await run(() => platformService.updateUser(u.id, { resetCode: true })); if (r) setCodes([{ name: r.name, phone: r.phone, code: r.code! }]); }}>Nouveau code</Button>
            {u.active && <Button size="sm" variant="ghost" onClick={() => run(() => platformService.updateUser(u.id, { suspicious: !u.suspicious }), 'Mis à jour')}>{u.suspicious ? 'Lever le doute' : 'Marquer suspect'}</Button>}
            {u.active ? <Button size="sm" variant="danger" onClick={() => { setBlocking({ id: u.id, name: u.name }); setReason(u.suspicious ? 'Activité suspecte' : ''); }}>Bloquer</Button> : <Button size="sm" onClick={() => run(() => platformService.updateUser(u.id, { active: true }), 'Compte réactivé')}>Réactiver</Button>}
          </span>])} empty="Aucun compte à surveiller." /></Card>
        <Modal open={creating} onClose={() => setCreating(false)} title="Créer un compte propriétaire">
          <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); const c = await run(() => platformService.createOwner(owner), 'Compte créé'); if (c) { setCreating(false); setCodes([c]); } }}>
            <Field label="Nom complet"><input className="field" value={owner.name} onChange={(e) => setOwner({ ...owner, name: e.target.value })} required /></Field>
            <Field label="Téléphone" hint="Le propriétaire créera sa ferme à sa première connexion."><input className="field" inputMode="tel" value={owner.phone} onChange={(e) => setOwner({ ...owner, phone: e.target.value })} required /></Field>
            <Button type="submit" className="w-full" loading={pending}>Créer et générer le code</Button>
          </form>
        </Modal>
        <Modal open={!!blocking} onClose={() => setBlocking(null)} title={`Bloquer ${blocking?.name ?? ''}`}>
          <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await run(() => platformService.updateUser(blocking!.id, { active: false, reason }), 'Compte bloqué')) setBlocking(null); }}>
            <p className="text-sm text-muted">La personne est déconnectée à sa prochaine action et ne peut plus se reconnecter.</p>
            <Field label="Motif (conservé dans le journal)"><input className="field" value={reason} onChange={(e) => setReason(e.target.value)} required /></Field>
            <Button type="submit" variant="danger" className="w-full" loading={pending}>Bloquer le compte</Button>
          </form>
        </Modal>
        <CredentialsModal list={codes} onClose={() => setCodes([])} />
      </>
    );
  }}</Loaded>;
}
