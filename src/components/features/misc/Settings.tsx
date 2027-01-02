'use client';
import { realMode } from '@/lib/api/config';
import { useState } from 'react';
import { useFarm } from '@/context/FarmContext';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useAction } from '@/hooks/useAction';
import { farmService } from '@/services/farm.service';
import { Badge, Button, Card, Field, PageHeader } from '@/components/ui';
import { resetDb } from '@/lib/api/mock/db';
import { featureLabel, limitLabel, roleLabel } from '@/config/labels';
import { fmtDate } from '@/lib/date';

export function AccountCard() {
  const { me, role } = useAuth();
  const { theme, toggle } = useTheme();
  const { run } = useAction();
  return (
    <Card title="Mon compte">
      <p className="font-bold">{me?.user.name}</p><p className="text-sm text-muted">{me?.user.phone} · {role && roleLabel[role]}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="secondary" onClick={toggle}>{theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}</Button>
        {!realMode && <Button variant="danger" onClick={() => confirm('Réinitialiser toutes les données de démonstration ?') && run(async () => resetDb(), 'Données réinitialisées')}>Réinitialiser la démo</Button>}
      </div>
    </Card>
  );
}

function FarmSettings() {
  const { farm } = useFarm();
  const { run, pending } = useAction();
  const [v, setV] = useState({ name: farm.name, region: farm.region, ...farm.settings });
  const number = (k: 'lateAfterHours' | 'lowStockDays' | 'mortalityAlertPct', label: string, step = 1) => <Field label={label}><input type="number" min="0" step={step} className="field" value={v[k]} onChange={(e) => setV({ ...v, [k]: Number(e.target.value) })} /></Field>;
  const check = (k: 'supervisorSeesMargin' | 'gpsOnProof', label: string) => <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.checked })} />{label}</label>;
  return (
    <Card title="Réglages de la ferme">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => farmService.saveSettings(farm.id, v), 'Réglages enregistrés'); }}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nom"><input className="field" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
          <Field label="Localité"><input className="field" value={v.region} onChange={(e) => setV({ ...v, region: e.target.value })} /></Field>
          {number('lateAfterHours', 'Tâche en retard après (heures)')}{number('lowStockDays', 'Alerte stock sous (jours)')}{number('mortalityAlertPct', 'Alerte mortalité (% par saisie)', 0.1)}
        </div>
        {!realMode && <>{check('supervisorSeesMargin', 'Le superviseur voit les ventes et les marges')}
        {check('gpsOnProof', 'Demander la position avec les preuves (prévu avec le backend)')}</>}
        <Button type="submit" loading={pending}>Enregistrer</Button>
      </form>
    </Card>
  );
}

export function Settings() {
  const { role, subscription, plan } = useFarm();
  return (
    <>
      <PageHeader title={role === 'admin' ? 'Paramètres' : 'Mon compte'} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <AccountCard />
        {role === 'admin' && <>
          <FarmSettings />
          <Card title="Abonnement" action={<Badge tone="primary">{plan.name}</Badge>}>
            <p className="text-sm">{subscription?.until ? `Valable jusqu’au ${fmtDate(subscription.until, { day: 'numeric', month: 'long', year: 'numeric' })}.` : 'Formule gratuite de découverte.'}</p>
            <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">{(Object.keys(limitLabel) as (keyof typeof plan.limits)[]).map((k) => <li key={k} className="flex justify-between"><span className="text-muted">{limitLabel[k]}</span><b>{plan.limits[k]}</b></li>)}</ul>
            <ul className="mt-2 space-y-0.5 text-xs">{(Object.keys(featureLabel) as (keyof typeof plan.features)[]).map((k) => <li key={k} className={plan.features[k] ? '' : 'text-muted line-through'}>{plan.features[k] ? '✓' : '✕'} {featureLabel[k]}</li>)}</ul>
            <p className="mt-2 text-xs text-muted">Référence : {subscription?.reference}. Le règlement se fait en dehors de l’application ; Open Numeric active ensuite la formule.</p>
          </Card>
        </>}
      </div>
    </>
  );
}
