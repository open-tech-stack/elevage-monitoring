'use client';
import { useState } from 'react';
import { KeyRound, UserPlus } from 'lucide-react';
import { useFarm } from '@/context/FarmContext';
import { useAction } from '@/hooks/useAction';
import { farmService, type Credentials } from '@/services/farm.service';
import { Badge, Button, Card, Field, Modal, PageHeader, Table } from '@/components/ui';
import { roleLabel, speciesLabel } from '@/config/labels';
import type { ScopeType, SpeciesCode } from '@/types';
import { CredentialsModal } from './CredentialsModal';

/** Choix du périmètre d'un agent : toute la ferme, un élevage ou des lots précis. */
function ScopePicker({ type, refs, onChange }: { type: ScopeType; refs: string[]; onChange: (type: ScopeType, refs: string[]) => void }) {
  const { batches, farm } = useFarm();
  const options = type === 'species' ? farm.species.map((s) => [s, speciesLabel[s as SpeciesCode]]) : batches.filter((b) => b.status === 'active').map((b) => [b.id, `${b.code} · ${b.building}`]);
  return (
    <div className="space-y-2">
      <Field label="Périmètre"><select className="field" value={type} onChange={(e) => onChange(e.target.value as ScopeType, [])}><option value="farm">Toute la ferme</option><option value="species">Un type d’élevage</option><option value="batch">Des lots précis</option></select></Field>
      {type !== 'farm' && <div className="flex flex-wrap gap-3">{options.map(([id, label]) => <label key={id} className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={refs.includes(id)} onChange={(e) => onChange(type, e.target.checked ? [...refs, id] : refs.filter((r) => r !== id))} />{label}</label>)}</div>}
    </div>
  );
}

export function Team() {
  const { members, farm, batches, audit, userName } = useFarm();
  const { run, pending } = useAction();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const blank = { name: '', phone: '', role: 'agent', salary: '', scopeType: 'farm' as ScopeType, scopeRefs: [] as string[] };
  const [v, setV] = useState(blank);
  const [codes, setCodes] = useState<Credentials[]>([]);
  const member = members.find((m) => m.id === editing);
  const scopeText = (type: ScopeType, refs: string[]) => type === 'farm' ? 'Toute la ferme' : refs.map((r) => (type === 'species' ? speciesLabel[r as SpeciesCode] : batches.find((b) => b.id === r)?.code)).join(', ') || 'Aucun';
  const update = (id: string, input: Record<string, unknown>) => run(() => farmService.updateMember(id, input), 'Droits mis à jour');
  return (
    <>
      <PageHeader title="Équipe" subtitle="Vous décidez qui voit quoi." actions={<Button onClick={() => { setV(blank); setAdding(true); }}><UserPlus className="size-4" />Ajouter</Button>} />
      <Card>
        <Table head={['Nom', 'Téléphone', 'Rôle', 'Périmètre', 'Accès', '']} rows={members.map((m) => [<b key="n">{m.user.name}</b>, m.user.phone, roleLabel[m.role], scopeText(m.scopeType, m.scopeRefs),
          <Badge key="a" tone={m.active ? 'primary' : 'danger'}>{m.active ? 'Actif' : 'Suspendu'}</Badge>,
          m.role === 'admin' ? '' : <span key="x" className="flex justify-end gap-1"><Button size="sm" variant="secondary" onClick={() => setEditing(m.id)}>Gérer</Button><Button size="sm" variant="ghost" aria-label={`Nouveau code pour ${m.user.name}`} onClick={async () => { if (!confirm(`Générer un nouveau code pour ${m.user.name} ? L’ancien ne marchera plus.`)) return; const c = await run(() => farmService.newCode(m.id)); if (c) setCodes([c]); }}><KeyRound className="size-4" /></Button></span>])} />
      </Card>
      <Card title="Journal des actions" className="mt-4"><ul className="space-y-1.5 text-xs">{audit.slice(0, 15).map((a) => <li key={a.id} className="flex gap-3"><span className="shrink-0 tabular-nums text-muted">{a.at}</span><span><b>{userName(a.by)}</b> · {a.action}</span></li>)}</ul></Card>
      <Modal open={adding} onClose={() => setAdding(false)} title="Ajouter un membre">
        <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); const c = await run(() => farmService.addMember(farm.id, v), 'Membre ajouté'); if (c) { setAdding(false); setCodes([c]); } }}>
          <Field label="Nom complet"><input className="field" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} required /></Field>
          <Field label="Téléphone"><input className="field" inputMode="tel" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} required /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Rôle"><select className="field" value={v.role} onChange={(e) => setV({ ...v, role: e.target.value })}><option value="agent">Agent de terrain</option><option value="supervisor">Superviseur</option></select></Field>
            <Field label="Salaire mensuel (F)"><input type="number" min="0" className="field" value={v.salary} onChange={(e) => setV({ ...v, salary: e.target.value })} /></Field>
          </div>
          {v.role === 'agent' && <ScopePicker type={v.scopeType} refs={v.scopeRefs} onChange={(scopeType, scopeRefs) => setV({ ...v, scopeType, scopeRefs })} />}
          <Button type="submit" className="w-full" loading={pending}>Créer et générer le code</Button>
        </form>
      </Modal>
      <Modal open={!!member} onClose={() => setEditing(null)} title={member?.user.name ?? ''}>
        {member && <div className="space-y-3">
          <Field label="Rôle"><select className="field" value={member.role} onChange={(e) => update(member.id, { role: e.target.value })}><option value="agent">Agent de terrain</option><option value="supervisor">Superviseur</option></select></Field>
          {member.role === 'agent' && <ScopePicker type={member.scopeType} refs={member.scopeRefs} onChange={(scopeType, scopeRefs) => update(member.id, { scopeType, scopeRefs })} />}
          <Button variant={member.active ? 'danger' : 'primary'} className="w-full" onClick={() => update(member.id, { active: !member.active })}>{member.active ? 'Suspendre l’accès' : 'Réactiver l’accès'}</Button>
        </div>}
      </Modal>
      <CredentialsModal list={codes} onClose={() => setCodes([])} />
    </>
  );
}
