'use client';
import { useState } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useFarm } from '@/context/FarmContext';
import { Card, PageHeader, Stat } from '@/components/ui';
import { forecast } from '@/lib/calc';
import { money, num } from '@/lib/date';
import { tooltipStyle } from '../dashboard/TasksChart';
import type { Batch } from '@/types';

function Slider({ label, value, min, max, step, onChange, unit }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; unit: string }) {
  return (
    <label className="block"><span className="flex justify-between text-sm"><span className="font-semibold">{label}</span><b className="tabular-nums text-primary">{num(value)} {unit}</b></span>
      <input type="range" className="mt-1 w-full accent-[var(--primary)]" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} /></label>
  );
}

function Simulation({ batch, budgetScale }: { batch: Batch; budgetScale: number }) {
  const fish = batch.species === 'catfish';
  const [count, setCount] = useState(batch.initialCount);
  const [priceFeed, setFeed] = useState(batch.params.priceFeed);
  const [salePrice, setSale] = useState(batch.params.salePrice);
  const [mortalityPct, setMort] = useState(fish ? 30 : 5);
  const [saleDay, setDay] = useState(batch.params.saleDay);
  const scenario = { ...batch, initialCount: count };
  const options = { priceFeed, salePrice, mortalityPct, saleDay };
  const r = forecast(scenario, options);
  const base = batch.params.saleDay;
  const curve = Array.from({ length: 9 }, (_, i) => { const day = Math.round(base * (0.8 + i * 0.05)); return { jour: day, Marge: Math.round(forecast(scenario, { ...options, saleDay: day }).margin) }; });
  const unitCost = r.costs / count;
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
      <Card title="Vos hypothèses">
        <div className="space-y-4">
          <Slider label="Effectif de départ" value={count} min={Math.round(batch.initialCount * 0.2)} max={batch.initialCount * 3} step={fish ? 100 : 25} unit="" onChange={setCount} />
          <Slider label="Prix de l’aliment" value={priceFeed} min={200} max={1200} step={10} unit="F/kg" onChange={setFeed} />
          <Slider label="Prix de vente" value={salePrice} min={fish ? 800 : 1500} max={fish ? 3500 : 5000} step={50} unit={fish ? 'F/kg' : 'F/sujet'} onChange={setSale} />
          <Slider label="Mortalité" value={mortalityPct} min={0} max={60} step={1} unit="%" onChange={setMort} />
          <Slider label="Jour de vente" value={saleDay} min={Math.round(base * 0.7)} max={Math.round(base * 1.3)} step={1} unit="j" onChange={setDay} />
        </div>
      </Card>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3"><Stat label="Marge estimée" value={<span className={r.margin >= 0 ? 'text-primary' : 'text-danger'}>{money(r.margin)}</span>} /><Stat label="Budget à prévoir" value={money(unitCost * count * budgetScale)} hint="Charges du cycle + 10 % de réserve" /><Stat label="Recettes" value={money(r.revenue)} hint={`${num(r.sold)} sujets vendus`} /><Stat label="Charges" value={money(r.costs)} hint={`Aliment ${money(r.feed)}`} /></div>
        <Card title="Marge selon le jour de vente">
          <ResponsiveContainer width="100%" height={220}><LineChart data={curve} margin={{ left: 10, right: 10 }}><CartesianGrid vertical={false} /><XAxis dataKey="jour" tickLine={false} axisLine={false} /><YAxis tickLine={false} axisLine={false} tickFormatter={(x) => `${Math.round(x / 1000)}k`} /><Tooltip contentStyle={tooltipStyle} formatter={(x) => money(Number(x))} labelFormatter={(d) => `Jour ${d}`} /><ReferenceLine y={0} stroke="var(--danger)" /><Line type="monotone" dataKey="Marge" stroke="var(--primary)" strokeWidth={3} /></LineChart></ResponsiveContainer>
        </Card>
      </div>
    </div>
  );
}

export function Simulator() {
  const { batches } = useFarm();
  const active = batches.filter((b) => b.status === 'active');
  const [id, setId] = useState(active[0]?.id);
  const batch = active.find((b) => b.id === id) ?? active[0];
  if (!batch) return <><PageHeader title="Simulateur" /><p className="text-sm text-muted">Créez un lot pour simuler sa rentabilité.</p></>;
  return (
    <>
      <PageHeader title="Simulateur et faisabilité" subtitle="Faites varier les hypothèses. Modèle simplifié : ce n’est pas une promesse de résultat." />
      <select aria-label="Lot à simuler" className="field mb-4 sm:w-72" value={batch.id} onChange={(e) => setId(e.target.value)}>{active.map((b) => <option key={b.id} value={b.id}>{b.code} · {b.name}</option>)}</select>
      <Simulation key={batch.id} batch={batch} budgetScale={1.1} />
    </>
  );
}
