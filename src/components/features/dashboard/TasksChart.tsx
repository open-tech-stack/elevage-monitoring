'use client';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useFarm } from '@/context/FarmContext';
import { addDays, fmtDate, today } from '@/lib/date';

export const tooltipStyle = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, color: 'var(--fg)', fontSize: 12 };

export function TasksChart() {
  const { tasks } = useFarm();
  const data = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today(), i - 6);
    const day = tasks.filter((t) => t.date === date);
    const validated = day.filter((t) => t.status === 'done').length;
    return { jour: fmtDate(date, { weekday: 'short' }), Validées: validated, Autres: day.length - validated };
  });
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} margin={{ left: -25, right: 4 }}>
        <CartesianGrid vertical={false} /><XAxis dataKey="jour" tickLine={false} axisLine={false} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} />
        <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'var(--surface-2)' }} /><Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="Validées" stackId="a" fill="var(--primary)" /><Bar dataKey="Autres" stackId="a" fill="var(--accent)" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
