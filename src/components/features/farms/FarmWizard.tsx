'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Download, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useApi } from '@/hooks/useApi';
import { useAction } from '@/hooks/useAction';
import { farmService, type Credentials } from '@/services/farm.service';
import { Button, Card, Field, PageHeader, Progress, Skeleton, cx } from '@/components/ui';
import { forecast } from '@/lib/calc';
import { money, num, today } from '@/lib/date';
import { downloadText } from '@/lib/files';
import type { Batch, SpeciesCode, SpeciesTemplate } from '@/types';
import { EquipmentIcon } from './equipment';
import { CredentialsModal } from '../team/CredentialsModal';

const steps = ['Ferme', 'Élevage', 'Effectif', 'Bâtiment', 'Matériel', 'Paramètres', 'Calendrier', 'Équipe'];
type Plan = { species: SpeciesCode; initialCount: number; startDate: string; building: string; saleDay: number; priceYoung: number; priceFeed: number; salePrice: number };
const planOf = (t: SpeciesTemplate): Plan => ({ species: t.code, initialCount: t.defaults.initialCount, startDate: today(), building: t.defaults.building, saleDay: t.cycleDays, priceYoung: t.defaults.priceYoung, priceFeed: t.defaults.priceFeed, salePrice: t.defaults.salePrice });
const estimate = (p: Plan) => forecast({ species: p.species, initialCount: p.initialCount || 1, params: p } as unknown as Batch);

function guideText(farmName: string, plans: Plan[], templates: SpeciesTemplate[]) {
  return [`GUIDE DE DÉMARRAGE — ${farmName}`, '', ...plans.flatMap((p) => {
    const t = templates.find((x) => x.code === p.species)!;
    return [`== ${t.name} : ${p.initialCount} sujets, ${p.building} ==`, 'Matériel :', ...t.equipment.map((e) => `- ${e.name} (${e.qty}) : ${e.use}`), '', 'Calendrier :', ...t.schedule.map((s) => `- J${s.day} ${s.time} ${s.title}${s.everyDays ? ` (tous les ${s.everyDays} j)` : ''}`), '', 'Règles :', ...t.rules.map((r) => `- ${r}`), ''];
  })].join('\n');
}

export function FarmWizard() {
  const { farmId, switchFarm } = useAuth();
  const router = useRouter();
  const { run, pending } = useAction();
  const { data: templates } = useApi('templates', farmService.templates);
  const [step, setStep] = useState(0);
  const [farm, setFarm] = useState({ name: '', region: '', water: 'Forage', power: 'Réseau', level: 'Débutant' });
  const [plans, setPlans] = useState<Plan[]>([]);
  const [members, setMembers] = useState<{ name: string; phone: string; role: string }[]>([]);
  const [person, setPerson] = useState({ name: '', phone: '', role: 'agent' });
  const [codes, setCodes] = useState<Credentials[]>([]);
  const [created, setCreated] = useState<string | null>(null);
  if (!templates) return <Skeleton />;
  const tpl = (s: SpeciesCode) => templates.find((t) => t.code === s)!;
  const patch = (i: number, p: Partial<Plan>) => setPlans(plans.map((x, j) => (i === j ? { ...x, ...p } : x)));
  const canNext = step === 0 ? farm.name.trim() && farm.region.trim() : step === 1 ? plans.length > 0 : true;
  const finishTo = (id: string) => { switchFarm(id); router.push('/'); };

  const create = async () => {
    const result = await run(() => farmService.create({ ...farm, batches: plans, members }), 'Ferme créée');
    if (!result) return;
    setCreated(result.farmId);
    if (result.codes.length) setCodes(result.codes); else finishTo(result.farmId);
  };
  const num_ = (i: number, k: keyof Plan, label: string) => <Field label={label}><input type="number" min="0" className="field" value={plans[i][k]} onChange={(e) => patch(i, { [k]: Number(e.target.value) })} /></Field>;
  const perPlan = (render: (p: Plan, i: number, t: SpeciesTemplate) => React.ReactNode) => (
    <div className="space-y-4">{plans.map((p, i) => <Card key={p.species} title={tpl(p.species).name}>{render(p, i, tpl(p.species))}</Card>)}</div>
  );

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Créer une ferme" subtitle={`Étape ${step + 1} sur ${steps.length} : ${steps[step]}. Vous pourrez tout modifier ensuite.`} />
      <Progress value={((step + 1) / steps.length) * 100} />
      <ol className="my-3 hidden justify-between text-[11px] font-semibold sm:flex">{steps.map((s, i) => <li key={s} className={i <= step ? 'text-primary' : 'text-muted'}>{i < step ? '✓ ' : ''}{s}</li>)}</ol>
      <div key={step} className="animate-in mt-3">
        {step === 0 && <Card><div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nom de la ferme"><input className="field" value={farm.name} onChange={(e) => setFarm({ ...farm, name: e.target.value })} autoFocus /></Field>
          <Field label="Localité"><input className="field" value={farm.region} onChange={(e) => setFarm({ ...farm, region: e.target.value })} /></Field>
          {([['water', 'Eau', ['Forage', 'Puits', 'Réseau', 'Barrage']], ['power', 'Électricité', ['Réseau', 'Solaire', 'Groupe', 'Aucune']], ['level', 'Votre expérience', ['Débutant', 'Intermédiaire', 'Expérimenté']]] as const).map(([k, l, o]) =>
            <Field key={k} label={l}><select className="field" value={farm[k]} onChange={(e) => setFarm({ ...farm, [k]: e.target.value })}>{o.map((x) => <option key={x}>{x}</option>)}</select></Field>)}
        </div></Card>}
        {step === 1 && <div className="grid gap-3 sm:grid-cols-2">{templates.map((t) => { const on = plans.some((p) => p.species === t.code); return (
          <button key={t.code} aria-pressed={on} onClick={() => setPlans(on ? plans.filter((p) => p.species !== t.code) : [...plans, planOf(t)])} className={cx('rounded-2xl border-2 p-5 text-left', on ? 'border-primary bg-primary-soft' : 'border-line bg-surface hover:border-primary')}>
            <span className="flex items-center justify-between"><b className="text-lg">{t.name}</b>{on && <Check className="size-5 text-primary" />}</span>
            <span className="mt-1 block text-sm text-muted">{t.family} · cycle d’environ {t.cycleDays} jours · objectif {t.targetWeightG} g</span>
          </button>); })}
          <p className="text-xs text-muted sm:col-span-2">Deux élevages complets pour démarrer. D’autres espèces viendront avec leurs modèles validés.</p></div>}
        {step === 2 && perPlan((p, i) => { const e = estimate(p); return <>
          <div className="grid gap-3 sm:grid-cols-3">{num_(i, 'initialCount', 'Nombre de sujets')}{num_(i, 'salePrice', p.species === 'catfish' ? 'Prix de vente (F/kg)' : 'Prix de vente (F/sujet)')}{num_(i, 'priceFeed', 'Aliment (F/kg)')}</div>
          <p className={cx('mt-3 rounded-xl p-3 text-sm', e.margin > 0 ? 'bg-primary-soft' : 'bg-danger-soft')}>Budget à réunir : <b>{money(e.costs * 1.1)}</b> (avec 10 % de réserve). Marge estimée : <b>{money(e.margin)}</b>. {e.margin > 0 ? 'Projet réalisable avec ces hypothèses.' : 'Attention : à ce prix, vous perdez de l’argent.'}</p>
        </>; })}
        {step === 3 && perPlan((p, i, t) => <>
          <Field label="Nom du bâtiment ou du bassin"><input className="field" value={p.building} onChange={(e) => patch(i, { building: e.target.value })} /></Field>
          <p className="my-2 text-sm text-muted">{p.species === 'catfish' ? `Surface conseillée : environ ${num(p.initialCount / 10)} m² d’eau.` : `Surface conseillée : environ ${num(p.initialCount / 10)} m² (10 sujets par m²).`}</p>
          <div className="grid grid-cols-6 gap-2">{t.zones.map((z) => <div key={z.name} style={{ gridColumn: `span ${Math.min(6, z.span)} / span ${Math.min(6, z.span)}` }} className={cx('rounded-xl border-2 border-dashed p-3 text-xs', { main: 'border-primary bg-primary-soft', water: 'border-info bg-info-soft', store: 'border-accent bg-accent-soft', alert: 'border-danger bg-danger-soft' }[z.tone])}><b className="block">{z.name}</b>{z.detail}</div>)}</div>
        </>)}
        {step === 4 && perPlan((_p, _i, t) => <div className="grid grid-cols-2 gap-3 md:grid-cols-3">{t.equipment.map((e) => <div key={e.name} className="rounded-xl border border-line p-3 text-center"><span className="mx-auto mb-2 grid size-20 place-items-center rounded-2xl bg-surface-2 text-primary"><EquipmentIcon name={e.icon} /></span><p className="text-sm font-bold">{e.name}</p><p className="text-xs text-muted">{e.use}</p><p className="mt-1 text-xs font-semibold">{e.qty} · ≈ {money(e.price)}</p></div>)}</div>)}
        {step === 5 && perPlan((_p, i, t) => <><div className="grid gap-3 sm:grid-cols-3">{num_(i, 'saleDay', 'Durée avant vente (jours)')}{num_(i, 'priceYoung', 'Prix d’un jeune (F)')}<Field label="Date de démarrage"><input type="date" className="field" value={plans[i].startDate} onChange={(e) => patch(i, { startDate: e.target.value })} /></Field></div>
          <ul className="mt-3 space-y-1 text-sm">{t.feeding.map((f) => <li key={f.label}><b>Dès J{f.fromDay} · {f.label} :</b> {f.detail}</li>)}</ul><p className="mt-2 text-xs text-muted">Valeurs préremplies, à confirmer avec votre technicien.</p></>)}
        {step === 6 && <>{perPlan((_p, _i, t) => <ol className="space-y-1.5 text-sm">{t.schedule.map((s) => <li key={s.key} className="flex gap-3"><b className="w-12 shrink-0 tabular-nums text-primary">J{s.day}</b><span className="w-12 shrink-0 text-muted">{s.time}</span><span>{s.title}{s.everyDays ? ` · tous les ${s.everyDays} j` : ''}</span></li>)}</ol>)}
          <Button variant="secondary" className="mt-3" onClick={() => downloadText('guide-demarrage.txt', guideText(farm.name || 'Ma ferme', plans, templates))}><Download className="size-4" />Télécharger le guide</Button></>}
        {step === 7 && <Card title="Inviter votre équipe (facultatif)">
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_10rem_auto]">
            <input className="field" placeholder="Nom" aria-label="Nom" value={person.name} onChange={(e) => setPerson({ ...person, name: e.target.value })} />
            <input className="field" placeholder="Téléphone" aria-label="Téléphone" inputMode="tel" value={person.phone} onChange={(e) => setPerson({ ...person, phone: e.target.value })} />
            <select className="field" aria-label="Rôle" value={person.role} onChange={(e) => setPerson({ ...person, role: e.target.value })}><option value="agent">Agent</option><option value="supervisor">Superviseur</option></select>
            <Button variant="secondary" disabled={!person.name || person.phone.replace(/\D/g, '').length < 8} onClick={() => { setMembers([...members, person]); setPerson({ name: '', phone: '', role: 'agent' }); }}><Plus className="size-4" />Ajouter</Button>
          </div>
          <ul className="mt-3 space-y-2">{members.map((m, i) => <li key={i} className="flex items-center justify-between rounded-xl bg-surface-2 p-2 text-sm">{m.name} · {m.phone} · {m.role === 'agent' ? 'Agent' : 'Superviseur'}<button aria-label="Retirer" onClick={() => setMembers(members.filter((_, j) => j !== i))} className="text-danger"><Trash2 className="size-4" /></button></li>)}</ul>
          <p className="mt-3 text-sm text-muted">Résumé : {farm.name} · {plans.map((p) => `${p.initialCount} ${tpl(p.species).name.toLowerCase()}`).join(' et ')}.</p>
        </Card>}
      </div>
      <div className="mt-4 flex justify-between gap-2">
        <Button variant="secondary" onClick={() => (step ? setStep(step - 1) : router.push(farmId ? '/' : '/login'))}><ArrowLeft className="size-4" />Retour</Button>
        <div className="flex items-center gap-2">
          {!canNext && <span className="text-xs text-muted">{step === 0 ? 'Indiquez le nom et la localité.' : 'Choisissez au moins un élevage.'}</span>}
          {step > 1 && step < steps.length - 1 && <Button variant="ghost" onClick={() => setStep(step + 1)}>Passer</Button>}
          {step < steps.length - 1 ? <Button disabled={!canNext} onClick={() => setStep(step + 1)}>Continuer<ArrowRight className="size-4" /></Button> : <Button loading={pending} disabled={!!created} onClick={create}><Check className="size-4" />Créer la ferme</Button>}
        </div>
      </div>
      <CredentialsModal list={codes} onClose={() => { setCodes([]); if (created) finishTo(created); }} />
    </div>
  );
}
