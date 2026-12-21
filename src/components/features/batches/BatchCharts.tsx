'use client';
import { Area, AreaChart, CartesianGrid, Legend, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis, Bar, BarChart } from 'recharts';
import { useFarm } from '@/context/FarmContext';
import type { Batch } from '@/types';
import { dayOfCycle, targetWeight } from '@/lib/calc';
import { tooltipStyle } from '../dashboard/TasksChart';
import { Card } from '@/components/ui';

export function BatchCharts({ batch }: { batch: Batch }) {
  const { events, template } = useFarm();
  const tpl = template(batch.species);
  const own = events.filter((e) => e.batchId === batch.id).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const day = (date: string) => dayOfCycle(batch, date);

  const real = new Map(own.filter((e) => e.type === 'weighing').map((e) => [day(e.date), e.data?.weightG]));
  const days = [...new Set([...tpl.curve.map((c) => c.day), ...real.keys()])].sort((a, b) => a - b);
  const growth = days.map((d) => ({ jour: d, Objectif: targetWeight(tpl, d), Réel: real.get(d) }));

  const byDay = new Map<number, number>();
  let cumul = 0;
  own.filter((e) => e.type === 'death').forEach((e) => byDay.set(day(e.date), (cumul += e.quantity)));
  const deaths = [...byDay].map(([jour, Cumul]) => ({ jour, Cumul }));
  const feedMap = new Map<number, number>();
  own.filter((e) => e.type === 'feeding').forEach((e) => feedMap.set(day(e.date), (feedMap.get(day(e.date)) ?? 0) + e.quantity));
  const feed = [...feedMap].slice(-14).map(([jour, kg]) => ({ jour, kg: Math.round(kg * 10) / 10 }));
  const water = own.filter((e) => e.type === 'water').slice(-14).map((e) => ({ jour: day(e.date), 'O₂ (mg/L)': e.data?.o2, pH: e.data?.ph }));

  const axis = { tickLine: false, axisLine: false } as const;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Croissance (g) selon le jour du cycle">
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={growth} margin={{ left: -15, right: 8 }}><CartesianGrid vertical={false} /><XAxis dataKey="jour" type="number" domain={['dataMin', 'dataMax']} {...axis} /><YAxis {...axis} /><Tooltip contentStyle={tooltipStyle} /><Legend wrapperStyle={{ fontSize: 12 }} />
            <Line type="monotone" dataKey="Objectif" stroke="var(--muted)" strokeDasharray="5 4" dot={false} /><Line type="monotone" dataKey="Réel" stroke="var(--primary)" strokeWidth={3} connectNulls /></LineChart>
        </ResponsiveContainer>
      </Card>
      <Card title="Mortalité cumulée">
        {deaths.length ? <ResponsiveContainer width="100%" height={220}>
          <AreaChart data={deaths} margin={{ left: -25, right: 8 }}><CartesianGrid vertical={false} /><XAxis dataKey="jour" {...axis} /><YAxis {...axis} allowDecimals={false} /><Tooltip contentStyle={tooltipStyle} />
            <Area type="stepAfter" dataKey="Cumul" stroke="var(--danger)" fill="var(--danger-soft)" strokeWidth={2} /></AreaChart>
        </ResponsiveContainer> : <p className="py-10 text-center text-sm text-muted">Aucune mortalité enregistrée.</p>}
      </Card>
      <Card title="Aliment distribué (kg par jour)">
        {feed.length ? <ResponsiveContainer width="100%" height={200}>
          <BarChart data={feed} margin={{ left: -25, right: 8 }}><CartesianGrid vertical={false} /><XAxis dataKey="jour" {...axis} /><YAxis {...axis} /><Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'var(--surface-2)' }} /><Bar dataKey="kg" fill="var(--accent)" radius={[4, 4, 0, 0]} /></BarChart>
        </ResponsiveContainer> : <p className="py-10 text-center text-sm text-muted">Pas encore de distribution.</p>}
      </Card>
      {batch.species === 'catfish' && (
        <Card title="Qualité de l’eau">
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={water} margin={{ left: -25, right: 8 }}><CartesianGrid vertical={false} /><XAxis dataKey="jour" {...axis} /><YAxis {...axis} domain={[0, 10]} /><Tooltip contentStyle={tooltipStyle} /><Legend wrapperStyle={{ fontSize: 12 }} />
              <ReferenceArea y1={0} y2={tpl.water?.o2Min ?? 3} fill="var(--danger-soft)" /><Line dataKey="O₂ (mg/L)" stroke="var(--info)" strokeWidth={2} /><Line dataKey="pH" stroke="var(--primary)" strokeWidth={2} /></LineChart>
          </ResponsiveContainer>
        </Card>
      )}
    </div>
  );
}
