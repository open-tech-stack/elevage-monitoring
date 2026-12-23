'use client';
import { useState } from 'react';
import { ExternalLink, FileUp, Plus, Trash2 } from 'lucide-react';
import { useAction } from '@/hooks/useAction';
import { platformService } from '@/services/platform.service';
import { Badge, Button, Card, Field, Modal, PageHeader, Table, Tabs } from '@/components/ui';
import { speciesLabel, verificationMeta } from '@/config/labels';
import type { Attachment, Guide, VerificationStatus } from '@/types';
import { uid } from '@/lib/date';
import { Loaded } from './common';

export const VerificationBadge = ({ guide }: { guide: Guide }) => <Badge tone={verificationMeta[guide.verification.status].tone}>{verificationMeta[guide.verification.status].label}</Badge>;

const readFile = (file: File) => new Promise<Attachment>((resolve, reject) => {
  if (file.size > 400_000) return reject(new Error('Fichier trop lourd pour la démonstration (400 Ko maximum). Le backend utilisera un stockage dédié.'));
  const r = new FileReader();
  r.onload = () => resolve({ id: uid('f'), name: file.name, type: file.type, size: file.size, data: String(r.result) });
  r.onerror = () => reject(new Error('Fichier illisible.'));
  r.readAsDataURL(file);
});

type Draft = { id?: string; title: string; summary: string; category: string; species: string; level: string; minutes: number; sections: { title: string; body: string; steps: string }[]; sources: { label: string; url: string }[]; attachments: Attachment[] };
const blank: Draft = { title: '', summary: '', category: 'Général', species: 'all', level: 'Débutant', minutes: 5, sections: [{ title: '', body: '', steps: '' }], sources: [], attachments: [] };
const toDraft = (g: Guide): Draft => ({ id: g.id, title: g.title, summary: g.summary, category: g.category, species: g.species, level: g.level, minutes: g.minutes, sections: g.sections.map((s) => ({ title: s.title, body: s.body, steps: (s.steps ?? []).join('\n') })), sources: g.sources, attachments: g.attachments });

function Editor({ draft, onClose }: { draft: Draft; onClose: () => void }) {
  const { run, pending } = useAction();
  const [d, setD] = useState(draft);
  const setSection = (i: number, k: 'title' | 'body' | 'steps', v: string) => setD({ ...d, sections: d.sections.map((s, j) => (j === i ? { ...s, [k]: v } : s)) });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { ...d, sections: d.sections.map((s) => ({ title: s.title, body: s.body, steps: s.steps.split('\n').map((x) => x.trim()).filter(Boolean) })) };
    if (await run(() => (d.id ? platformService.updateGuide(d.id, payload) : platformService.createGuide(payload)), d.id ? 'Guide modifié' : 'Guide créé (non publié)')) onClose();
  };
  return (
    <form onSubmit={save} className="space-y-3">
      <Field label="Titre"><input className="field" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} required /></Field>
      <Field label="Résumé"><input className="field" value={d.summary} onChange={(e) => setD({ ...d, summary: e.target.value })} required /></Field>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="Catégorie"><input className="field" value={d.category} onChange={(e) => setD({ ...d, category: e.target.value })} /></Field>
        <Field label="Élevage"><select className="field" value={d.species} onChange={(e) => setD({ ...d, species: e.target.value })}><option value="all">Tous</option>{Object.entries(speciesLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label="Niveau"><select className="field" value={d.level} onChange={(e) => setD({ ...d, level: e.target.value })}>{['Débutant', 'Intermédiaire', 'Avancé'].map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Durée (min)"><input type="number" min="1" className="field" value={d.minutes} onChange={(e) => setD({ ...d, minutes: Number(e.target.value) })} /></Field>
      </div>
      <h3 className="text-sm font-bold">Parties</h3>
      {d.sections.map((s, i) => (
        <div key={i} className="space-y-2 rounded-xl border border-line p-3">
          <div className="flex gap-2"><input className="field" placeholder="Titre de la partie" aria-label="Titre de la partie" value={s.title} onChange={(e) => setSection(i, 'title', e.target.value)} /><Button variant="ghost" aria-label="Retirer la partie" onClick={() => setD({ ...d, sections: d.sections.filter((_, j) => j !== i) })}><Trash2 className="size-4" /></Button></div>
          <textarea className="field" rows={2} placeholder="Texte" aria-label="Texte" value={s.body} onChange={(e) => setSection(i, 'body', e.target.value)} />
          <textarea className="field" rows={2} placeholder="Étapes (une par ligne, facultatif)" aria-label="Étapes" value={s.steps} onChange={(e) => setSection(i, 'steps', e.target.value)} />
        </div>
      ))}
      <Button variant="secondary" size="sm" onClick={() => setD({ ...d, sections: [...d.sections, { title: '', body: '', steps: '' }] })}><Plus className="size-3.5" />Ajouter une partie</Button>
      <h3 className="text-sm font-bold">Sources</h3>
      {d.sources.map((s, i) => <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"><input className="field" placeholder="Intitulé" aria-label="Intitulé de la source" value={s.label} onChange={(e) => setD({ ...d, sources: d.sources.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} /><input className="field" placeholder="https://" aria-label="Lien de la source" value={s.url} onChange={(e) => setD({ ...d, sources: d.sources.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)) })} /><Button variant="ghost" aria-label="Retirer la source" onClick={() => setD({ ...d, sources: d.sources.filter((_, j) => j !== i) })}><Trash2 className="size-4" /></Button></div>)}
      <Button variant="secondary" size="sm" onClick={() => setD({ ...d, sources: [...d.sources, { label: '', url: '' }] })}><Plus className="size-3.5" />Ajouter une source</Button>
      <h3 className="text-sm font-bold">Pièces jointes</h3>
      <ul className="space-y-1">{d.attachments.map((a) => <li key={a.id} className="flex items-center justify-between rounded-lg bg-surface-2 px-3 py-1.5 text-sm">{a.name} <span className="text-xs text-muted">{Math.round(a.size / 1000)} Ko</span><button type="button" aria-label={`Retirer ${a.name}`} onClick={() => setD({ ...d, attachments: d.attachments.filter((x) => x.id !== a.id) })} className="text-danger"><Trash2 className="size-4" /></button></li>)}</ul>
      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-line p-3 text-sm font-semibold text-muted hover:border-primary hover:text-primary"><FileUp className="size-4" />Téléverser un fichier (PDF, image, audio…)
        <input type="file" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { const a = await run(() => readFile(f)); if (a) setD((cur) => ({ ...cur, attachments: [...cur.attachments, a] })); } }} /></label>
      <Button type="submit" className="w-full" loading={pending}>Enregistrer</Button>
    </form>
  );
}

function VerifyForm({ guide, onClose }: { guide: Guide; onClose: () => void }) {
  const { run, pending } = useAction();
  const v = guide.verification;
  const [f, setF] = useState({ status: v.status as VerificationStatus, kind: (v.kind ?? 'veterinarian') as 'veterinarian' | 'open-numeric', name: v.name ?? '', contact: v.contact ?? '', justification: v.justification ?? '' });
  return (
    <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await run(() => platformService.verifyGuide(guide.id, f), 'Statut enregistré')) onClose(); }}>
      <Field label="Statut"><select className="field" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as VerificationStatus })}>{Object.entries(verificationMeta).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}</select></Field>
      {f.status === 'verified' && <>
        <Field label="Vérifié par"><select className="field" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as typeof f.kind })}><option value="veterinarian">Un vétérinaire</option><option value="open-numeric">Open Numeric (norme, loi ou standard international)</option></select></Field>
        {f.kind === 'veterinarian' ? <div className="grid gap-3 sm:grid-cols-2"><Field label="Nom et prénom"><input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></Field><Field label="Contact"><input className="field" value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} required /></Field></div>
          : <Field label="Justificatif" hint="Nom de la norme, de la loi ou du standard, avec le chapitre ou le lien."><textarea className="field" rows={3} value={f.justification} onChange={(e) => setF({ ...f, justification: e.target.value })} required /></Field>}
      </>}
      <p className="text-xs text-muted">« En attente » : envoyé à un vétérinaire. « À vérifier » : sources réunies, contrôle à faire. « Non vérifié » : aucune source contrôlée.</p>
      <Button type="submit" className="w-full" loading={pending}>Enregistrer</Button>
    </form>
  );
}

export function GuidesAdmin() {
  const { run } = useAction();
  const [editing, setEditing] = useState<Draft | null>(null);
  const [verifying, setVerifying] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | VerificationStatus>('all');
  return <Loaded>{(d) => {
    const list = d.guides.filter((g) => filter === 'all' || g.verification.status === filter);
    const count = (s: VerificationStatus) => d.guides.filter((g) => g.verification.status === s).length;
    const verifyGuide = d.guides.find((g) => g.id === verifying);
    return (
      <>
        <PageHeader title="Guides et cours" subtitle="Seuls les guides publiés sont visibles. Le statut de vérification est montré aux utilisateurs." actions={<Button onClick={() => setEditing(blank)}><Plus className="size-4" />Nouveau guide</Button>} />
        <Tabs value={filter} onChange={setFilter} items={[{ id: 'all', label: 'Tous', count: d.guides.length }, { id: 'verified', label: 'Vérifiés', count: count('verified') }, { id: 'pending', label: 'En attente', count: count('pending') }, { id: 'to_check', label: 'À vérifier', count: count('to_check') }, { id: 'unverified', label: 'Non vérifiés', count: count('unverified') }]} />
        <Card><Table head={['Guide', 'Élevage', 'Vérification', 'Sources', 'Publié', '']} rows={list.map((g) => [<span key="t"><b>{g.title}</b><span className="block text-xs text-muted">{g.sections.length} parties · {g.quiz.length} question(s){g.simulation ? ' · simulation' : ''}{g.attachments.length ? ` · ${g.attachments.length} fichier(s)` : ''}</span></span>,
          g.species === 'all' ? 'Tous' : speciesLabel[g.species],
          <span key="v" className="flex flex-col items-start gap-1"><VerificationBadge guide={g} />{g.verification.status === 'verified' && <span className="max-w-56 text-xs text-muted">{g.verification.kind === 'veterinarian' ? `${g.verification.name} · ${g.verification.contact}` : g.verification.justification}</span>}</span>,
          <span key="s" className="flex flex-col gap-0.5 text-xs">{g.sources.length ? g.sources.map((s) => <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline"><ExternalLink className="size-3" />{s.label.slice(0, 34)}…</a>) : '—'}</span>,
          <input key="p" type="checkbox" className="size-4 accent-[var(--primary)]" aria-label={`Publié : ${g.title}`} checked={g.published} onChange={(e) => run(() => platformService.publishGuide(g.id, e.target.checked), e.target.checked ? 'Publié' : 'Retiré')} />,
          <span key="a" className="flex justify-end gap-1"><Button size="sm" variant="secondary" onClick={() => setEditing(toDraft(g))}>Modifier</Button><Button size="sm" onClick={() => setVerifying(g.id)}>Vérification</Button></span>])} /></Card>
        <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'Modifier le guide' : 'Nouveau guide'}>{editing && <Editor key={editing.id ?? 'new'} draft={editing} onClose={() => setEditing(null)} />}</Modal>
        <Modal open={!!verifyGuide} onClose={() => setVerifying(null)} title={`Vérification : ${verifyGuide?.title ?? ''}`}>{verifyGuide && <VerifyForm key={verifyGuide.id} guide={verifyGuide} onClose={() => setVerifying(null)} />}</Modal>
      </>
    );
  }}</Loaded>;
}
